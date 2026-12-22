import ical from 'node-ical';
import { ImapFlow } from 'imapflow';
import { createHash } from 'node:crypto';

const DAY = 864e5;
const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 14);
const text = v => (v && typeof v === 'object' ? v.val : v) || '';
const plain = v => String(text(v)).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').trim().slice(0, 600);
const https = v => (/^https:\/\//.test(text(v)) ? text(v) : '');

/* ---------- calendar feeds (Google, Apple, Outlook, Schoology) ---------- */
/* Read side by side. One that fails keeps its last good answer and does not hold back the others; `warn` on the list says so. */
const good = new Map(), asked = new Map(); let turn = 0;
export async function readFeeds(urls, kind) {
  const from = new Date(Date.now() - (kind === 'school' ? 7 : 1) * DAY), to = new Date(Date.now() + 30 * DAY);
  const got = await Promise.allSettled(urls.map(async raw => { const mine = ++turn, key = `${kind} ${raw}`;
    const res = await fetch(raw.replace(/^webcal:/i, 'https:'), { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`The feed answered ${res.status}. Check that the link is still active.`);
    const body = await res.text();
    if (!body.includes('BEGIN:VCALENDAR')) throw new Error('That link is not a calendar feed. It should end in .ics.');
    const l = parseFeed(body, kind, from, to); if (mine > (asked.get(key) || 0)) { asked.set(key, mine); good.set(key, l); } return l; // a slow old read never replaces a newer one
  }));
  const bad = got.find(r => r.status === 'rejected'), out = got.flatMap((r, i) => (r.status === 'fulfilled' ? r.value : good.get(`${kind} ${urls[i]}`) || [])); if (bad && !got.some((r, i) => r.status === 'fulfilled' || good.has(`${kind} ${urls[i]}`))) throw bad.reason;
  const list = [...new Map(out.map(i => [i.id, i])).values()].sort((a, b) => a.at - b.at); if (bad) Object.defineProperty(list, 'warn', { value: bad.reason }); return list;
}

export function parseFeed(body, kind, from, to) {
  const out = [];
  for (const ev of Object.values(ical.sync.parseICS(body))) {
    if (ev?.type !== 'VEVENT' || ev.status === 'CANCELLED' || !ev.start) continue;
    let hits;
    try { hits = ical.expandRecurringEvent(ev, { from, to, expandOngoing: true }); } catch { continue; }
    for (const h of hits) {
      const start = new Date(h.start), allDay = !!h.isFullDay;
      // An assignment with a date but no time is due by the end of that day.
      const at = kind === 'school' && allDay ? new Date(start).setHours(23, 59, 0, 0) : +start;
      out.push({
        id: `${kind}-${hash((ev.uid || text(h.summary)) + '|' + +start)}`, kind, title: plain(h.summary) || 'Untitled', at, allDay,
        end: kind === 'event' && h.end ? +new Date(h.end) : null,
        where: plain(ev.location), detail: plain(ev.description), link: https(ev.url)
      });
    }
  }
  return out;
}

/* ---------- mail ---------- */
const PRESSING = /\b(due|deadline|urgent|asap|action required|reminder|overdue|expir\w*|final notice|respond|rsvp|interview|offer|accepted|decision|grade[ds]?|missing|payment|invoice|security alert|verify|schedule change|cancel+ed)\b/i;
const EXAMS = /\b(midterms?|finals?|exams?|tests?|quiz(zes)?|assignments?|homework|grades?)\b/i, HOME = /@(gmail|googlemail|icloud|me|mac|yahoo|outlook|hotmail|live|aol|comcast|verizon|msn|proton|protonmail)\.[a-z.]+$/i;
const BULK = /(no-?reply|newsletter|marketing|promo|deals|news@|offers@)/i;

export function scoreMail(m) {
  let score = 0; const why = [];
  const add = (n, w) => { score += n; w && why.push(w); };
  if (m.flagged) add(4, 'you starred it');
  if (m.important) add(3, 'Gmail marked it important');
  const hit = `${m.subject}`.match(PRESSING);
  if (hit) add(3, `the subject says “${hit[0].toLowerCase()}”`);
  const ad = m.promo || m.bulk || BULK.test(m.address), reply = /^(re|fwd?):/i.test(m.subject);
  if (/security alert/i.test(m.subject)) add(2);
  if (!ad && EXAMS.test(m.subject)) add(3, `the subject says “${m.subject.match(EXAMS)[0].toLowerCase()}”`);
  if (!ad && (reply || HOME.test(m.address))) add(m.unread ? 2 : 1, reply ? 'it is part of a conversation' : 'it is from a person'); if (!ad && reply && m.unread) add(1);
  if (!ad && /\.edu$|k12|schoology|school/i.test(m.address)) add(2, 'it came from school');
  if (m.unread) add(1, 'it is unread');
  if (m.bulk) add(-3); if (m.promo) add(-4);
  if (BULK.test(m.address)) add(-2);
  if (Date.now() - m.at > 3 * DAY) add(-1);
  return { score, why };
}

export async function readMail({ user, pass, host = 'imap.gmail.com', port = 993, secure = true }) {
  const client = new ImapFlow({ host, port, secure, auth: { user, pass }, logger: false, connectionTimeout: 15000, greetingTimeout: 10000 });
  client.on('error', () => {});
  try { await client.connect(); }
  catch (e) {
    throw new Error(e.authenticationFailed ? 'Gmail refused the sign-in. Use a 16-letter app password, not your normal one.' : 'Could not reach the mail server.');
  }
  try {
    await client.mailboxOpen('INBOX', { readOnly: true });
    const found = await client.search({ since: new Date(Date.now() - 7 * DAY) }, { uid: true }) || [];
    const uids = found.slice(-120), out = [], ads = new Set(/gmail/.test(host) ? await client.search({ gmraw: 'newer_than:8d (category:promotions OR category:social)' }, { uid: true }).catch(() => []) || [] : []); // what Gmail itself files as advertising
    if (uids.length) for await (const m of client.fetch(uids, { uid: true, flags: true, envelope: true, internalDate: true, labels: true, threadId: true, headers: ['list-unsubscribe'] }, { uid: true })) {
      const f = m.envelope?.from?.[0] || {}, labels = m.labels || new Set();
      const mail = {
        subject: m.envelope?.subject || 'No subject', address: f.address || '', from: f.name || f.address || 'Unknown sender', at: +new Date(m.internalDate || m.envelope?.date),
        unread: !m.flags.has('\\Seen'), flagged: m.flags.has('\\Flagged'), important: labels.has('\\Important'),
        promo: ads.has(m.uid), bulk: /list-unsubscribe/i.test(m.headers?.toString() || '')
      };
      if (mail.address.toLowerCase() === user.toLowerCase()) continue; // sent by you
      const { score, why } = scoreMail(mail);
      if (score < 4) continue;
      const mid = (m.envelope?.messageId || '').replace(/[<>]/g, '');
      out.push({
        id: `mail-${hash(mid || user + m.uid)}`, kind: 'mail', title: mail.subject, from: mail.from, addr: mail.address, mid, thread: m.threadId || '', bulk: mail.bulk || mail.promo, at: mail.at, unread: mail.unread, score, why,
        link: /gmail/.test(host) && mid ? `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(user)}#search/${encodeURIComponent('rfc822msgid:' + mid)}` : ''
      });
    }
    return out.sort((a, b) => b.score - a.score || b.at - a.at).slice(0, 12);
  } finally { await client.logout().catch(() => {}); }
}

/* Looking something up in the whole mailbox, read only. Gmail's own search words work, like from:amazon or newer_than:30d. */
async function mailbox(cfg, fn) {
  const { user, pass, host = 'imap.gmail.com', port = 993, secure = true } = cfg, client = new ImapFlow({ host, port, secure, auth: { user, pass }, logger: false, connectionTimeout: 15000, greetingTimeout: 10000 }); client.on('error', () => {});
  try { await client.connect(); } catch (e) { throw new Error(e.authenticationFailed ? 'Gmail refused the sign-in.' : 'Could not reach the mail server.'); }
  try { const all = /gmail/.test(host) ? (await client.list()).find(b => b.specialUse === '\\All')?.path : null; await client.mailboxOpen(all || 'INBOX', { readOnly: true }); return await fn(client, !!all); }
  finally { await client.logout().catch(() => {}); }
}
export const searchMail = (cfg, query, limit = 10) => mailbox(cfg, async (client, gmail) => {
  const q = String(query || '').slice(0, 300), found = (gmail ? await client.search({ gmraw: q }, { uid: true }) : await client.search({ text: q }, { uid: true })) || [], out = [];
  const uids = found.slice(-Math.min(25, limit)); if (uids.length) for await (const m of client.fetch(uids, { uid: true, flags: true, envelope: true, internalDate: true }, { uid: true })) { const f = m.envelope?.from?.[0] || {}; out.push({ uid: m.uid, subject: m.envelope?.subject || 'No subject', from: f.name || f.address || 'Unknown', address: f.address || '', at: +new Date(m.internalDate || m.envelope?.date), unread: !m.flags.has('\\Seen') }); }
  return { total: found.length, mails: out.sort((a, b) => b.at - a.at) };
});
const part = (n, want) => { if (!n) return null; if (!n.childNodes?.length) return n.type === want && !/attachment/i.test(n.disposition || '') ? n : null; for (const c of n.childNodes) { const x = part(c, want); if (x) return x; } return null; };
const unhtml = h => h.replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&#\d+;/g, ' ');
export const readOneMail = (cfg, uid) => mailbox(cfg, async client => {
  const m = await client.fetchOne(String(uid), { uid: true, envelope: true, internalDate: true, bodyStructure: true }, { uid: true }); if (!m) throw new Error('That email is gone.');
  const p = part(m.bodyStructure, 'text/plain') || part(m.bodyStructure, 'text/html'); let body = '';
  if (p) { const { content } = await client.download(String(uid), p.part || '1', { uid: true, maxBytes: 400000 }); const chunks = []; for await (const c of content) chunks.push(c); body = Buffer.concat(chunks).toString('utf8'); if (p.type === 'text/html') body = unhtml(body); }
  const f = m.envelope?.from?.[0] || {}; return { subject: m.envelope?.subject || '', from: f.name || f.address || '', at: +new Date(m.internalDate), body: body.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim().slice(0, 7000) };
});

/* One email by its Message-ID, with whether you have written in that conversation since it arrived. */
export const mailByMid = (cfg, mid) => mailbox(cfg, async client => {
  const [uid] = (await client.search({ header: { 'message-id': mid } }, { uid: true })) || []; if (!uid) return null;
  const m = await client.fetchOne(String(uid), { uid: true, envelope: true, internalDate: true, bodyStructure: true, threadId: true }, { uid: true });
  const p = part(m.bodyStructure, 'text/plain') || part(m.bodyStructure, 'text/html'); let body = '';
  if (p) { const { content } = await client.download(String(uid), p.part || '1', { uid: true, maxBytes: 300000 }); const chunks = []; for await (const c of content) chunks.push(c); body = Buffer.concat(chunks).toString('utf8'); if (p.type === 'text/html') body = unhtml(body); }
  let replied = false; if (m.threadId) { const l = (await client.search({ threadId: m.threadId }, { uid: true })) || []; if (l.length > 1) for await (const x of client.fetch(l, { envelope: true, internalDate: true }, { uid: true })) if ((x.envelope?.from?.[0]?.address || '').toLowerCase() === cfg.user.toLowerCase() && +new Date(x.internalDate) > +new Date(m.internalDate)) replied = true; }
  const own = body.replace(/^>.*$/gm, ''); return { body: (own.replace(/\s+/g, '').length > 150 ? own : body.replace(/^>\s?/gm, '')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim().slice(0, 5000), replied, refs: m.envelope?.inReplyTo || '' };
});
/* Puts a reply in Gmail's Drafts, threaded under the email it answers. Nothing is sent. */
const enc = t => (/^[\x20-\x7e]*$/.test(t) ? t : `=?UTF-8?B?${Buffer.from(t).toString('base64')}?=`);
export const saveDraft = (cfg, { to, toName, subject, mid, refs, body, id }) => mailbox(cfg, async client => {
  const box = (await client.list()).find(b => b.specialUse === '\\Drafts')?.path || 'Drafts';
  const raw = [`From: ${cfg.user}`, `To: ${toName ? `${enc(toName.replace(/"/g, ''))} ` : ''}<${to}>`, `Subject: ${enc(/^re:/i.test(subject) ? subject : `Re: ${subject}`)}`, `In-Reply-To: <${mid}>`, `References: ${refs ? `${refs} ` : ''}<${mid}>`, `Message-ID: <${id}>`, `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: 8bit', '', body.replace(/\r?\n/g, '\r\n')].join('\r\n');
  await client.append(box, raw, ['\\Draft']);
});
/* Whether a draft Jarvis wrote is still waiting in Drafts (it is gone once you send or delete it). */
export const draftThere = (cfg, id) => mailbox(cfg, async client => { const box = (await client.list()).find(b => b.specialUse === '\\Drafts')?.path || 'Drafts'; await client.mailboxOpen(box, { readOnly: true }); return ((await client.search({ header: { 'message-id': id } }, { uid: true })) || []).length > 0; });

/* ---------- markets ---------- */
const RANGES = { '1d': '5m', '1mo': '1d', '1y': '1wk' };
export async function quote(symbol, range = '1d') {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${RANGES[range]}`,
    { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
  const c = (await r.json().catch(() => null))?.chart?.result?.[0];
  if (!c?.meta?.regularMarketPrice) throw new Error(`No quote for ${symbol}`);
  const m = c.meta, close = c.indicators?.quote?.[0]?.close || [];
  const points = (c.timestamp || []).map((t, i) => [t * 1000, close[i]]).filter(p => p[1] != null);
  const base = m.chartPreviousClose ?? m.previousClose ?? points[0]?.[1], reg = m.currentTradingPeriod?.regular;
  return {
    symbol: m.symbol, name: m.shortName || m.longName || m.symbol, price: m.regularMarketPrice, currency: m.currency, base,
    change: m.regularMarketPrice - base, pct: (m.regularMarketPrice / base - 1) * 100, time: m.regularMarketTime * 1000,
    open: !!reg && Date.now() / 1000 >= reg.start && Date.now() / 1000 < reg.end, low: m.fiftyTwoWeekLow, high: m.fiftyTwoWeekHigh, points
  };
}


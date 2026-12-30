/* Schoology, read through the user's own sign-in.
   They sign in once in a separate browser window. After that a hidden one opens the home page, the calendar and each
   assignment page, and reads what is there. It only loads pages: it never clicks, types or submits, and never opens tests. */
import { spawn } from 'node:child_process';
import { readFile, writeFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';

import { SCHOOL } from './school.mjs';
import { findBrowser, NONE } from './browser.mjs';
export let BASE; export const aim = () => { BASE = new URL(process.env.SCHOOLOGY_URL || SCHOOL.schoology || 'https://app.schoology.com').origin; }; aim(); // again when the address is given on the welcome page
const DAY = 864e5, wait = ms => new Promise(r => setTimeout(r, ms));
/* Without the school's own address Schoology only has its general sign-in page, which asks for a Schoology password that most district accounts never had. */
const known = () => !!(process.env.SCHOOLOGY_URL || SCHOOL.schoology);
export const NEW_PASSWORD = 'Schoology asked for a new password. You don’t have to change anything: this usually means it isn’t the sign-in page your school uses. Check the address under School addresses, or add your calendar link here instead, which needs no sign-in.';

/* ---------- what counts as school work ---------- */
const TEST = /\b(tests?|quiz(zes)?|exams?|midterms?|finals|final (exam|test|assessment)|assessments?)\b/i, DRILL = /\b(fire|alarm|drill|lockdown|siren|covid|hearing|vision)\b/i;
const WORK = /\b(homework|hw|assignment|essay|worksheet|problem set|lab report|project|due)\b/i;
export const isTest = t => TEST.test(t) && !DRILL.test(t);
export const isTestItem = i => isTest(i.title) || (/assessment/.test(i.type || '') && !DRILL.test(i.title));
const ENT = { quot: '"', amp: '&', lt: '<', gt: '>', nbsp: ' ', apos: "'", rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };
const clean = t => String(t || '').replace(/<[^>]+>/g, ' ').replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, x, n) => (d || x ? String.fromCodePoint(d ? +d : parseInt(x, 16)) : ENT[n] ?? m)).replace(/\s+/g, ' ').trim();
const tidy = i => ({ ...i, title: clean(i.title).replace(/\s*\(\d{3,5} \d [^()]*\)$/, ''), where: clean(i.where).replace(/\s*:\s*\d{3,5} .*$/, '') }); // drops section codes such as "5134 1"
export const workId = link => String(link || '').match(/\/assignment\/(\d+)/)?.[1] || '';
/* Assignments and tests stay; every other calendar entry (games, meetings, spirit days) is dropped. */
export function keep(i) {
  const link = i.link || String(i.detail || '').match(/https:\/\/\S+/)?.[0] || '', test = isTestItem(i);
  if (i.type === 'folder') return false; if (/\/event\/\d+/.test(link) || i.type === 'event') return test;
  return test || /\/(assignment|assessments?|discussion)\/\d+/.test(link) || /^(assignment|external_tool)$/.test(i.type || '') || WORK.test(i.title);
}

/* ---------- Chrome, driven over a private pipe so no other program can reach it ---------- */
export async function launch(profile, visible, url = 'about:blank', who = 'Schoology') {
  const browser = await findBrowser(); if (!browser) throw new Error(NONE);
  const p = spawn(browser, ['--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', ...(visible ? ['--window-size=1100,820'] : ['--headless=new', '--mute-audio']), url], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const calls = new Map(), hear = new Set(); let n = 0, buf = '', closed = false;
  const ended = new Promise(r => { const end = () => { closed = true; for (const c of calls.values()) c.no(new Error('The browser window was closed.')); calls.clear(); r(); }; p.on('exit', end); p.on('error', end); });
  p.stdio[3].on('error', () => {}); p.stdio[4].on('error', () => {}); p.stdio[4].setEncoding('utf8');
  p.stdio[4].on('data', d => { buf += d; const parts = buf.split('\0'); buf = parts.pop(); for (const s of parts) { const m = JSON.parse(s); if (m.id) { const c = calls.get(m.id); calls.delete(m.id); if (c) m.error ? c.no(new Error(m.error.message)) : c.ok(m.result); } else for (const f of hear) f(m); } });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    if (closed) return no(new Error('The browser window was closed.')); const id = ++n, t = setTimeout(() => { calls.delete(id); no(new Error(`${who} took too long to answer.`)); }, 30000);
    calls.set(id, { ok: v => { clearTimeout(t); ok(v); }, no: e => { clearTimeout(t); no(e); } }); p.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
  return { send, hear, ended, get closed() { return closed; }, async close() { if (!closed) { send('Browser.close').catch(() => {}); await Promise.race([ended, wait(4000)]); if (!closed) p.kill(); } } };
}

/* ---------- runs inside the page ---------- */
const READ_LIST = `(() => [...document.querySelectorAll('.upcoming-event,[data-start]')].flatMap(e => { const a = [...e.querySelectorAll('a[href]')].find(a => /\\/(assignment|assessments?|discussion|event)\\/\\d+/.test(a.href)); if (!a) return []; const start = +(e.dataset.start || e.querySelector('[data-start]')?.dataset.start || 0), course = e.querySelector('.realm-title-course,.realm-title-course-title,.realm-main-titles')?.textContent.trim() || ''; return [{ title: a.textContent.trim(), link: a.href, at: start * 1000, where: course }]; }))()`;
/* Only the submission box and the buttons are read, so an assignment that merely talks about submitting is not misread. */
const READ_WORK = `(() => { const s = new Set(document.querySelectorAll('#right-column,#right-column-inner,[class*="submission"],[class*="dropbox"],.grading-grade')); const own = [...document.querySelectorAll('a,button,input[type=submit]')].map(b => b.value || b.textContent); return [...[...s].map(e => e.innerText), ...own].join('\\n').replace(/[ \\t]+/g, ' ').slice(0, 20000); })()`;
export function turnedIn(t) {
  if (/\b(not (yet )?(been )?(submitted|turned in)|haven.t (submitted|turned in)|no submissions?\b)/i.test(t)) return false;
  if (/\b(assignment|revision \d+) submitted\b|\bre-?submit( assignment)?\b|\bunsubmit\b|\bview (my |your )?submission\b|\b(you|your \w+ (was|has been)) (submitted|turned in)\b|\bsubmitted:? (on|at|today|yesterday|late|\d|(mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))|\bsubmission (received|complete)/i.test(t)) return true;
  if (+t.match(/\bGrade:\s*(\d+(?:\.\d+)?)\s*\/\s*\d/i)?.[1] > 0) return true; // marked, so it was handed in
  return /\bsubmit( an?)? assignment\b/i.test(t) ? false : null; // null: the page does not say
}
/* Calendar answers differ between schools, so any list of entries with a title and a start is accepted. */
function entries(v, out = []) {
  if (Array.isArray(v)) v.forEach(x => entries(x, out));
  else if (v && typeof v === 'object') {
    const title = [v.titleText, v.contentTitle, v.title].find(x => typeof x === 'string' && x), at = typeof v.start === 'number' ? v.start * (v.start < 1e11 ? 1000 : 1) : Date.parse(String(v.start || '').replace(' ', 'T'));
    if (title && at) {
      const type = String(v.e_type || v.type || v.content_type || ''), href = `${v.titleLink || ''} ${v.title || ''}`.match(/href="(\/[^"]+)"/)?.[1], id = v.content_id || v.assignment_id;
      const link = (typeof v.url === 'string' && v.url) || href || (id && type === 'assignment' ? `/assignment/${id}` : '');
      // Schoology stores 23:59 as 23:00 with an adjustment of -59 minutes.
      out.push({ title, at: at - (+v.minute_adjustment || 0) * 6e4, link: link ? new URL(link, BASE).href : '', type, where: v.realm_title || v.courseTitle || v.content_title || '', detail: clean(v.body).slice(0, 600) });
    }
    else Object.values(v).forEach(x => x && typeof x === 'object' && entries(x, out));
  }
  return out;
}

export class Schoology {
  /* moved: the school's Schoology turned out to live at another address. open is for tests. */
  constructor(dir, { moved = () => {}, open = launch, pace = 1200 } = {}) { Object.assign(this, { moved, open, pace, hint: '' }); this.profile = path.join(dir, 'schoology-chrome'); this.file = path.join(dir, 'schoology.json'); Object.assign(this, { cookies: null, work: {}, items: [], at: 0, tried: 0, error: '', busy: null, signing: false, checked: 0, unknown: 0 }); }
  async load() { try { const s = JSON.parse(await readFile(this.file, 'utf8')); this.cookies = s.cookies; this.work = s.work || {}; this.items = s.items || []; } catch (e) { if (e.code !== 'ENOENT') console.error('schoology.json could not be read'); } }
  async save() { await writeFile(this.file + '.tmp', JSON.stringify({ cookies: this.cookies, work: this.work, items: this.items }), { mode: 0o600 }); await rename(this.file + '.tmp', this.file); }
  get on() { return !!this.cookies; }
  status() { return { address: known(), hint: this.hint, signedIn: this.on, signing: this.signing, checking: !!this.busy, at: this.at, error: this.error, turnedIn: Object.values(this.work).filter(w => w === true).length, checked: this.checked, unknown: this.unknown }; }
  /* Turned in, or past due with nothing on the page to hand in (class work, outside tools), where "late" would be a guess. */
  isDone(i) { const w = this.work[workId(i.link)]; return w === true || (i.at < Date.now() && (w === null || (this.on && i.type === 'external_tool'))); }

  /* Opens a window for the user to sign in themselves, then keeps only Schoology's own cookies. */
  async signIn() {
    if (this.signing) return; this.signing = true; this.error = this.hint = ''; let b; const gen = this.gen ||= 0;
    try {
      await this.busy; b = await this.open(this.profile, true, BASE + '/home'); const until = Date.now() + 10 * 6e4, seen = new Map(); let ok = 0, at = '', gone = 0;
      while (ok < 2) {
        await wait(this.pace); if (b.closed) throw new Error(this.hint || 'The sign-in window was closed before you were signed in.'); if (Date.now() > until) throw new Error(this.hint || 'Sign-in timed out. Try again.');
        const { targetInfos } = await b.send('Target.getTargets'), mine = targetInfos.filter(t => t.type === 'page' && ours(t.url)); let stuck = false;
        gone = targetInfos.some(t => t.type === 'page') ? 0 : gone + 1; if (gone > 1) throw new Error(this.hint || 'The sign-in window was closed before you were signed in.'); // on a Mac the browser itself stays open after its last window is closed
        for (const t of mine) if (await newPassword(b, t, seen)) stuck = true; else if (inside(t.url, true)) at = t.url;
        if (mine.length) this.hint = stuck ? NEW_PASSWORD : ''; ok = !stuck && mine.some(t => inside(t.url, true)) ? ok + 1 : 0;
      }
      // Starting from a portal such as ClassLink or Clever can end at another Schoology address than the one that was typed.
      const there = new URL(at).origin; if (gen === this.gen && there !== BASE) { BASE = there; await this.moved(there); }
      const host = new URL(BASE).hostname, { cookies } = await b.send('Storage.getCookies');
      if (gen !== this.gen) return; // signed out while the window was still open
      this.cookies = cookies.filter(c => { const d = c.domain.replace(/^\./, ''); return host === d || host.endsWith('.' + d); }); await this.save();
    } catch (e) { this.error = this.hint || e.message; } finally { await b?.close(); this.signing = false; this.hint = ''; }
    if (this.on && !this.error) this.refresh([], true);
  }
  async signOut() { this.gen = (this.gen || 0) + 1; await this.busy; this.cookies = null; this.work = {}; this.items = []; this.at = this.tried = 0; this.error = ''; this.checked = this.unknown = 0; await rm(this.file, { force: true }); await rm(this.profile, { recursive: true, force: true }); }

  /* feed: assignments already known from the calendar link, so their pages are checked too. */
  refresh(feed, force) {
    if (!this.on || this.signing || this.busy || (!force && Date.now() - this.tried < 15 * 6e4)) return this.busy;
    this.tried = Date.now();
    return this.busy = this.read(feed).then(() => { this.at = Date.now(); this.error = ''; }, e => { this.error = e.message; }).finally(() => { this.busy = null; });
  }
  async read(feed) {
    const b = await this.open(this.profile, false);
    try {
      const { targetInfos } = await b.send('Target.getTargets'), { sessionId: s } = await b.send('Target.attachToTarget', { targetId: targetInfos.find(t => t.type === 'page').targetId, flatten: true });
      const go = async (url, settle = 900) => {
        let hear; const loaded = new Promise(r => { hear = m => m.sessionId === s && m.method === 'Page.loadEventFired' && r(); b.hear.add(hear); });
        await b.send('Page.navigate', { url }, s); await Promise.race([loaded, wait(15000)]); b.hear.delete(hear); await wait(settle);
        const at = (await b.send('Runtime.evaluate', { expression: 'location.href' }, s)).result.value; if (!inside(at)) throw new Error('Schoology signed you out. Sign in again.');
      };
      const read = async expression => (await b.send('Runtime.evaluate', { expression, returnByValue: true }, s)).result.value;
      await b.send('Page.enable', {}, s); await b.send('Network.enable', {}, s); await b.send('Storage.setCookies', { cookies: this.cookies.map(({ size, session, ...c }) => c) });

      await go(BASE + '/home', 2500); const found = await read(READ_LIST) || [];
      // Each month is read before the next is opened, because Chrome forgets a page's data once it leaves it.
      const month = async url => {
        const answers = [], hear = m => { if (m.sessionId !== s || m.method !== 'Network.responseReceived') return; const r = m.params; if (/json/.test(r.response.mimeType) && r.response.url.startsWith(BASE + '/calendar')) answers.push(r.requestId); };
        b.hear.add(hear); let got = 0;
        try { await go(url, 1500); for (let i = 0; i < 12 && !answers.length; i++) await wait(500); await wait(500); } finally { b.hear.delete(hear); }
        for (const requestId of answers) try { const r = await b.send('Network.getResponseBody', { requestId }, s), v = JSON.parse(r.base64Encoded ? Buffer.from(r.body, 'base64').toString() : r.body); entries(v, found); got++; } catch { /* counted below */ }
        if (!got) throw new Error('Your Schoology calendar could not be read. Showing the last good check.');
      };
      await month(BASE + '/calendar'); const m = (await read('location.pathname')).match(/^\/calendar\/(\d+)\/(\d{4})-(\d\d)/);
      if (m) { const d = new Date(+m[2], +m[3], 1); await month(`${BASE}/calendar/${m[1]}/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }

      const now = Date.now(), near = i => i.at > now - 14 * DAY && i.at < now + 30 * DAY, items = found.map(tidy).filter(i => near(i) && keep(i));
      const ids = [...new Set([...items, ...feed].filter(i => near(i) && !isTestItem(i)).sort((x, y) => Math.abs(x.at - now) - Math.abs(y.at - now)).map(i => workId(i.link)).filter(Boolean))].slice(0, 40), work = {}; let unknown = 0;
      for (const id of ids) { try { await go(`${BASE}/assignment/${id}`); work[id] = turnedIn(await read(READ_WORK) || ''); } catch (e) { if (/signed you out|closed/.test(e.message)) throw e; work[id] = this.work[id] ?? null; } if (work[id] == null) unknown++; }
      Object.assign(this, { items, work, checked: ids.length, unknown }); await this.save();
    } finally { await b.close(); }
  }
}
/* The school's own address, or any other school address at Schoology. Its public pages, such as help, don't count. */
const ours = u => { try { const x = new URL(u); return x.origin === BASE || (x.protocol === 'https:' && /^(?!(www|support|help|developers?|status|info)\.)[a-z0-9-]+\.schoology\.com$/i.test(x.hostname)); } catch { return false; } };
/* Signed in, and past every page about signing in. Only while signing in may it be another school address. */
export function inside(u, any) { try { const x = new URL(u); return (any ? ours(u) : x.origin === BASE) && !/^\/($|login|user\/login|sso|saml|register|logout)|passw|forgot|reset/i.test(x.pathname); } catch { return false; } }
/* Two boxes for a password on one Schoology page mean it wants a new one. They are only counted, never read. */
async function newPassword(b, t, seen) {
  if (/passw|reset/i.test(new URL(t.url).pathname)) return true;
  try {
    if (!seen.has(t.targetId)) seen.set(t.targetId, (await b.send('Target.attachToTarget', { targetId: t.targetId, flatten: true })).sessionId);
    return (await b.send('Runtime.evaluate', { expression: `[...document.querySelectorAll('input[type=password]')].filter(e => e.offsetParent).length`, returnByValue: true }, seen.get(t.targetId))).result.value > 1;
  } catch { seen.delete(t.targetId); return false; } // the page was changing just then
}

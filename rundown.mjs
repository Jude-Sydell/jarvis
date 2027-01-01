import { brief } from './grades.mjs';
/* What Jarvis says when you sign in to the Mac: everything the first time each day, and only what is new after that. */
const M = 6e4, H = 60 * M, DAY = 24 * H;
const mid = t => new Date(t).setHours(0, 0, 0, 0), gap = (t, now) => Math.round((mid(t) - mid(now)) / DAY);
const time = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '');
const join = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const N = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], num = n => N[n] || String(n), cap = t => t[0].toUpperCase() + t.slice(1);
const many = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
const st = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/* Titles are written to be read. Said aloud they lose the Re:, the quotes and anything that would sound like the end of a sentence. */
const name = t => { const s = String(t || '').replace(/^\s*((re|fwd?|fw)\s*:\s*)+/i, '').replace(/["“”]/g, '').replace(/[.!?]+(\s|$)/g, '$1').replace(/\s+-\s+/g, ' ').replace(/\s+/g, ' ').trim(); return s.length > 70 ? s.slice(0, 70).replace(/\s+\S*$/, '') : s; };
const firm = n => String(n || '').replace(/,?\s+(Inc|Corp|Corporation|Company|Co|Ltd|plc|N\.V|Holdings|Platforms)\b\.?/gi, '').replace(/\.$/, '').trim();
const within = ms => { const m = Math.max(1, Math.round(ms / M)); return m < 60 ? many(m, 'minute') : `about ${many(Math.round(m / 60), 'hour')}`; };
const late = t => { const d = new Date(t); return d.getHours() === 23 && d.getMinutes() >= 58; };
/* A day runs from four in the morning, so staying up late does not count as a new one. */
export const dayOf = now => { const d = new Date(now - 4 * H); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

const tell = (l, max = 4) => { const same = new Map(); for (const i of l) { const k = name(i.title); same.set(k, [...(same.get(k) || []), i]); } const all = [...same].map(([k, v]) => [k, v]); return all.length > max ? [...all.slice(0, max), null, all.length - max] : all; };
const titles = l => { const t = tell(l), i = t.indexOf(null), say = ([k, v]) => k + (v[0].at && !v[0].allDay && !late(v[0].at) && v[0].kind === 'school' && !v[0].test ? ` by ${time(v[0].at)}` : ''); return join(i < 0 ? t.map(say) : [...t.slice(0, i).map(say), `${num(t[i + 1])} more`]); };
const people = l => { const by = new Map(); for (const i of l) { const k = name(i.title); by.set(k, [...new Set([...(by.get(k) || []), i.from || 'someone'])]); } const all = [...by]; const l2 = [...all.slice(0, 4).map(([t, who]) => (/^security alert/i.test(t) ? `a security alert from ${join(who)}` : `${join(who)} about ${t}`)), ...(all.length > 4 ? [`${num(all.length - 4)} more`] : [])]; return l2.length > 1 && l2.some(x => / and /.test(x)) ? `${l2.slice(0, -1).join(', ')}, and ${l2.at(-1)}` : join(l2); };
const plan = (l, now) => join(l.slice(0, 6).map(i => (i.allDay ? `${name(i.title)}, all day` : i.at <= now ? `${name(i.title)}, which is on right now` : `${name(i.title)} at ${time(i.at)}`)));

export function rundown({ items, quotes = [], sees = {}, down = [], now = Date.now(), since = 0, grades = null, rain = null, hits = [] }) {
  const sky = rain && !rain.now && rain.at > now - 6e5 ? `${cap(rain.what)}${/s$/.test(rain.what) ? ' are' : ' is'} likely from around ${time(rain.at)}${rain.end ? ` to ${time(rain.end)}` : ''}.` : '', deals = hits.map(w => `The price you wanted is here: ${name(w.name)} is ${w.price.toLocaleString('en-US', { style: 'currency', currency: w.currency || 'USD', minimumFractionDigits: w.price % 1 ? 2 : 0 })}${w.store ? ` at ${w.store.replace(/\.(com|org|net)$/, '')}` : ''}.`);
  const real = items.filter(i => i.title).sort((a, b) => (a.at || 0) - (b.at || 0)), hour = new Date(now).getHours(), full = !since, out = [], on = n => i => i.at && gap(i.at, now) === n;
  const events = real.filter(i => i.kind === 'event' && (i.allDay ? gap(i.at, now) >= 0 || (i.end || 0) > now : (i.end || i.at + H) > now)), school = real.filter(i => i.kind === 'school' && i.at), mail = real.filter(i => i.kind === 'mail' && i.unread && now - i.at < 4 * DAY).sort((a, b) => b.at - a.at), notes = real.filter(i => i.kind === 'note' && i.at);
  const today = i => gap(i.at, now) <= 0;
  if (!full) {
    const fresh = mail.filter(i => i.at > since), soon = events.filter(i => !i.allDay && i.at > now && i.at - now <= 90 * M), due = school.filter(i => !i.test && i.at > now && i.at - now <= 4 * H);
    out.push('Welcome back, sir.');
    if (soon.length) out.push(`${name(soon[0].title)} is in ${within(soon[0].at - now)}.`);
    if (due.length) out.push(`Still due in ${within(due[0].at - now)}: ${titles(due)}.`);
    if (fresh.length) out.push(`${cap(many(fresh.length, 'new email'))}: ${people(fresh)}.`);
    if (sky && rain.at - now < 3 * H) out.push(sky); out.push(...deals, ...brief(grades, now, since)); return out;
  }
  const d = new Date(now); out.push(`Good ${hour < 4 || hour >= 18 ? 'evening' : hour < 12 ? 'morning' : 'afternoon'}, sir.`, `It’s ${time(now)} on ${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long' }).replace(/(\w+) (\w+)/, (_, a, b) => ([a, b].sort((x, y) => /day$/.test(y) - /day$/.test(x)).join(', ')))} ${st(d.getDate())}.`);
  if (sky) out.push(sky); out.push(...deals);
  if (sees.event) {
    const t = events.filter(today), next = events.filter(on(1));
    if (t.length) out.push(`On your calendar ${hour >= 17 ? 'tonight' : 'today'}, you’ve got ${plan(t, now)}.`); else out.push(hour >= 17 ? 'Nothing else on your calendar tonight.' : 'Your calendar’s clear today.');
    if (next.length && (hour >= 17 || !t.length)) out.push(`Tomorrow, you’ve got ${plan(next, now)}.`);
    else if (!t.length && !next.length && events[0]) { const n = gap(events[0].at, now); out.push(`Next up is ${name(events[0].title)} ${n < 7 ? 'on ' + new Date(events[0].at).toLocaleDateString('en-US', { weekday: 'long' }) : `in ${num(n)} days`}.`); }
  }
  if (sees.school) {
    const past = school.filter(i => i.at < now && !i.test), tests = school.filter(i => i.test && i.at >= mid(now)), work = school.filter(i => !i.test && i.at >= now), seven = i => gap(i.at, now) < 8, due = [0, 1].map(n => work.filter(on(n))), later = work.filter(i => gap(i.at, now) > 1 && seven(i));
    if (past.length) out.push(`${cap(many(past.length, 'assignment'))} ${past.length === 1 ? 'is' : 'are'} past due: ${titles(past)}.`);
    if (due[0].length) out.push(`Due today: ${titles(due[0])}.`); if (due[1].length) out.push(`Due tomorrow: ${titles(due[1])}.`);
    for (const n of [...new Set(later.map(i => gap(i.at, now)))].slice(0, 2)) { const l = later.filter(on(n)); out.push(`${out.some(x => /^Due /.test(x)) ? 'Then for' : 'For'} ${new Date(l[0].at).toLocaleDateString('en-US', { weekday: 'long' })}, ${titles(l)}.`); }
    for (const t of tests.filter(seven).slice(0, 3)) { const n = gap(t.at, now); out.push(`You have a test ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'on ' + new Date(t.at).toLocaleDateString('en-US', { weekday: 'long' })}: ${name(t.title)}.`); }
    if (!past.length && !work.some(seven) && !tests.some(seven)) out.push('Nothing due for school this week.');
  }
  out.push(...brief(grades, now)); const r = notes.filter(today); if (r.length) out.push(`You asked me to remind you: ${titles(r)}.`);
  if (sees.mail) out.push(mail.length ? `${cap(many(mail.length, 'unread email'))} worth a look: ${people(mail)}.` : 'No important unread emails.');
  if (down.length) out.push(`Heads up, I couldn’t reach your ${join(down)} just now, so that part may be out of date.`);
  const stocks = quotes.filter(q => !/-USD$/.test(q.symbol) && Number.isFinite(q.pct)); if (stocks.length) {
    const live = stocks.some(q => q.open), when = live ? 'so far today' : Math.max(...stocks.map(q => q.time)) >= mid(now) ? 'today' : 'at the last close', move = v => (Math.abs(v) < .05 ? 'flat' : `${v > 0 ? 'up' : 'down'} ${Math.abs(v).toFixed(1)} percent`);
    const fund = stocks.find(q => /^(SPY|VOO|IVV)$/.test(q.symbol)), own = stocks.filter(q => !/^(SPY|VOO|IVV|QQQ|DIA)$/.test(q.symbol)).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))[0];
    const a = fund && `the S&P 500 ${live ? 'is' : 'finished'} ${move(fund.pct)} ${when}`, b = own && `${a ? 'your biggest mover is ' : ''}${firm(own.name) || own.symbol}${a ? ',' : ' is'} ${move(own.pct)}${a ? '' : ' ' + when}`; if (a || b) out.push(cap([a, b].filter(Boolean).join(', and ')) + '.');
  }
  out.push('That’s everything, sir.'); return out;
}

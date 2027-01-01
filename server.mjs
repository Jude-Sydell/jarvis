import http from 'node:http';
import { readFile, writeFile, rename, mkdir, rm, chmod } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { Past } from './past.mjs';
import { rundown, dayOf } from './rundown.mjs';
import { readFeeds, readMail, searchMail, readOneMail, quote } from './sources.mjs';
import { Claude } from './claude.mjs';
import { Drafter } from './drafts.mjs';
import { Mouth } from './mouth.mjs';
import { Tab } from './tab.mjs';
import { TabTalk } from './tabtalk.mjs';
import { Hands } from './hands.mjs';
import * as web from './web.mjs';
import { DEFAULTS, BARE, clean, cleanPhrase, sameKeys, accentOf, atHour, address, outfit } from './public/look.js';
import { setup as earSetup, dropName } from './wake.mjs';
import { PACE, pace } from './pace.mjs';
import { Schoology, keep, isTest, isTestItem, workId, aim as aimSchoology } from './schoology.mjs';
import { SCHOOL } from './school.mjs';
import { FirstRun } from './firstrun.mjs';
import { Updater, QUIET } from './update.mjs';
import { OLLAMA, localLanded } from './local.mjs';
import { Campus, aim as aimCampus } from './campus.mjs';
import { answer as gradeAnswer } from './grades.mjs';
import { Twins } from './twins.mjs';
import { describe, read as readLook, tags, bare as bareLook } from './photos.mjs';
import { Helper } from './helper.mjs';
import { Jarvis } from './vesper.mjs';
import { Speaker, VOICES } from './voice.mjs';
import { Access } from './access.mjs';
import { spawn } from 'node:child_process';
import { Alerts, KINDS, newKeys, checkSub } from './alerts.mjs';
import { VoiceId, NEEDED } from './voiceid.mjs';
import { Timers, Rain, Prices, called, upLine, headline, detail } from './lookout.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const fullName = (() => { try { return execFileSync('/usr/bin/id', ['-F'], { encoding: 'utf8' }).trim(); } catch { return ''; } })() || 'me'; // whoever is signed in to this Mac
const PORT = +process.env.PORT || 4477, DATA = process.env.JARVIS_DATA || path.join(root, 'data');
await mkdir(DATA, { recursive: true, mode: 0o700 }); await chmod(DATA, 0o700).catch(() => {}); // yours alone, whoever made the folder
const APP = process.env.JARVIS_APP || '/Applications/Jarvis.app'; // the installer says where it went when the shared Applications folder could not be written
const load = (f, d) => {
  try { return { ...d, ...JSON.parse(readFileSync(path.join(DATA, f), 'utf8')) }; }
  catch (e) { if (e.code === 'ENOENT') return d; throw new Error(`${f} is damaged: ${e.message}`); }
};
const config = load('config.json', { watchlist: ['AAPL', 'NVDA', 'MSFT', 'TSLA', 'SPY', 'BTC-USD'], calendar: [], school: [], mail: null, mac: false });
const memory = load('memory.json', { notes: [], done: {}, snoozed: {} });
/* Every open page, on the Mac or a phone, hears at once that something changed and fetches it. */
const pages = new Map(); let soon = 0;
const changed = () => { clearTimeout(soon); soon = setTimeout(() => { for (const r of pages.keys()) r.write('data: changed\n\n'); }, 120); };
setInterval(() => { for (const r of pages.keys()) r.write(':\n\n'); }, 25000).unref();
let writing = Promise.resolve();
const save = (f, v, still) => (writing = writing.catch(() => {}).then(async () => {
  const p = path.join(DATA, f);
  await writeFile(p + '.tmp', JSON.stringify(v, null, 2), { mode: 0o600 }); await rename(p + '.tmp', p); if (!still) changed();
}));
const access = new Access({ port: PORT, config, save: () => save('config.json', config), dropped: id => { for (const [r, d] of pages) if (d === id) r.end(); vespers.delete(id); } });

/* Photos has a helper of its own, so its permission is separate. Pictures are only ever handed to this Mac's own page. */
const album = new Helper(root, 'mac/photos', 'Jarvis Photos.app'), lookThrough = () => config.photos && album.ask('look', { file: path.join(DATA, 'photos-seen.json') }).catch(e => console.error('photos:', e.message));
const twins = new Twins({ ask: (...a) => (config.photos ? album.ask(...a) : Promise.reject(new Error('Photos are not connected'))), file: path.join(DATA, 'photos-alike.json'), tool: path.join(root, 'mac/photos/jarvis-alike') }), lookAlike = () => config.photos && twins.look();
setTimeout(lookThrough, 20000).unref(); setInterval(lookThrough, 30 * 6e4).unref(); setTimeout(lookAlike, 25000).unref(); setInterval(lookAlike, 30 * 6e4).unref();
const helper = new Helper(root), speaker = new Speaker(root);
/* The Mac calendar can be changed as well as read. Subscribed and birthday calendars are left out. */
async function readMac() {
  const l = await helper.ask('events', { from: Date.now() - 864e5, to: Date.now() + 30 * 864e5 });
  return l.map(e => ({ id: `mac-${e.eid}-${e.at}`, kind: 'event', title: e.title, at: e.at, end: e.end, allDay: e.allDay, where: e.where, detail: e.detail, link: '', calendar: e.calendar, mac: { eid: e.eid, locked: e.locked, repeats: e.repeats } }));
}
async function readEvents() {
  const [m, f] = await Promise.allSettled([config.mac ? readMac() : [], config.calendar.length ? readFeeds(config.calendar, 'event') : []]), bad = m.reason || f.reason; if (bad && (m.reason || !config.mac)) throw bad; // links that fail do not hide the Mac's own calendar
  const a = m.value, b = f.value || sources.event.items.filter(i => !i.mac), have = new Set(a.map(i => i.title + i.at)), list = [...a, ...b.filter(i => !have.has(i.title + i.at))]; if (bad || b.warn) Object.defineProperty(list, 'warn', { value: bad || b.warn }); return list;
}
const portal = new Schoology(DATA, { moved: async at => { config.sites = { ...config.sites, schoology: at }; SCHOOL.schoology = at; await save('config.json', config); } }); await portal.load();
const campus = new Campus(DATA, changed); await campus.load(); setInterval(() => campus.refresh(), 6e4).unref();

/* Each source keeps its last good answer, so a dropped connection never blanks the page. */
const sources = {
  school: { ttl: 5 * 6e4, on: () => config.school.length, read: () => readFeeds(config.school, 'school') },
  event: { ttl: 5 * 6e4, on: () => config.mac || config.calendar.length, read: readEvents },
  mail: { ttl: 2 * 6e4, on: () => !!config.mail, read: () => readMail(config.mail) }
};
for (const s of Object.values(sources)) Object.assign(s, { items: [], at: 0, tried: 0, error: '', busy: null, gen: 0 });
function refresh(s, force) {
  if (!s.on() || (!force && (s.busy || Date.now() - s.tried < s.ttl))) return s.busy;
  if (!force && /^Gmail refused/.test(s.error)) return s.busy; // a wrong password stays wrong; asking again and again only worries Google
  const gen = ++s.gen; s.tried = Date.now();
  const why = e => (e.name === 'TimeoutError' ? 'The source took too long to answer.' : e.message === 'fetch failed' ? 'Could not reach that address.' : e.message);
  return s.busy = s.read().then(i => { if (gen === s.gen) { if (JSON.stringify(i) !== JSON.stringify(s.items)) changed(); s.items = i; s.at = Date.now(); s.error = i.warn ? why(i.warn) : ''; } },
    e => { if (gen === s.gen) s.error = why(e); })
    .finally(() => { if (gen === s.gen) s.busy = null; });
}
/* School: the calendar link and the signed-in pages, merged. Only assignments and tests, minus anything turned in or past. */
function schoolItems() {
  const seen = new Map();
  for (const i of [...(sources.school.on() ? sources.school.items : []), ...(portal.on ? portal.items : [])]) {
    if (!keep(i)) continue; const test = isTestItem(i), wid = workId(i.link), day = new Date(i.at).toDateString(), key = wid || `${i.title.toLowerCase()}|${day}`;
    if (portal.isDone(i) || (test && i.at < Date.now() - 36e5)) continue;
    const old = seen.get(key) || seen.get(`${i.title.toLowerCase()}|${day}`), item = { detail: '', where: '', link: '', allDay: false, ...old, ...Object.fromEntries(Object.entries(i).filter(([, v]) => v)), kind: 'school', test: test || !!old?.test, id: wid ? `work-${wid}` : old?.id || i.id || `school-${key}` };
    if (old) for (const [k, v] of seen) if (v === old) seen.delete(k); seen.set(key, item);
  }
  return [...seen.values()];
}
async function state(force, now1) { // now1: whatever is known this moment, waiting for nothing
  const going = Object.values(sources).map(s => { const p = refresh(s, force && !s.busy); return s.at && !force ? null : p; }); if (!now1) await Promise.all(going);
  portal.refresh(sources.school.items.filter(keep), force); // runs on its own; opening every page takes a while
  campus.refresh(force);
  const now = Date.now(), schoolOn = sources.school.on() || portal.on;
  const all = [...Object.entries(sources).flatMap(([k, s]) => (k === 'school' && schoolOn ? schoolItems() : s.on() ? s.items : [])), ...memory.notes].map(i => (i.kind === 'school' && i.test == null ? { ...i, test: isTest(i.title) } : i));
  return {
    items: [...all.filter(i => !(i.kind === 'mail' && drafts.waiting(i.id))), ...drafts.items()].filter(i => !memory.done[i.id] && !(memory.snoozed[i.id] > now)),
    sources: Object.fromEntries(Object.entries(sources).map(([k, s]) => [k, { on: !!s.on(), at: s.at, error: s.on() ? s.error : '' }])), portal: portal.status(), campus: campus.status(), version: updater.version,
    now, timers: timers.list, prices: prices.list, rain: config.rain?.on ? { town: config.rain.place.name, error: rain.error, next: rain.next && { ...rain.next, title: rain.next.now ? '' : headline(rain.next, now), detail: detail(rain.next, config.rain.place.name) } } : null,
    settings: { watchlist: config.watchlist, calendar: config.calendar.length, mac: config.mac, photos: !!config.photos, school: config.school.length, mail: config.mail?.user || '' }
  };
}

const quotes = new Map();
async function cachedQuote(sym, range) {
  const k = sym + range, c = quotes.get(k);
  if (c && Date.now() - c.at < 25e3) return c.q;
  try { const q = await quote(sym, range); quotes.set(k, { at: Date.now(), q }); return q; }
  catch (e) { if (c) return { ...c.q, stale: true }; throw e; }
}

const bad = m => Object.assign(new Error(m), { status: 400 });
const SYMBOL = /^[A-Z0-9.^=-]{1,15}$/;
const links = v => {
  const l = String(v).split(/\s+/).filter(Boolean);
  for (const u of l) if (!/^(https|webcal):\/\//i.test(u)) throw bad('Feed links start with https:// or webcal://');
  return l;
};
const api = {
  'POST /api/signin': () => {}, // answered in the request handler, which can set the cookie
  'GET /api/state': async (q, _, d) => ({ ...await state(q.get('force') === '1'), away: d !== 'mac' }),
  'GET /api/quotes': async () => {
    const r = await Promise.allSettled(config.watchlist.map(s => cachedQuote(s, '1d')));
    return { quotes: r.flatMap(x => (x.status === 'fulfilled' ? [x.value] : [])), missing: config.watchlist.filter((_, i) => r[i].status === 'rejected') };
  },
  'GET /api/quote': q => {
    const s = q.get('symbol') || '', r = q.get('range') || '1d';
    if (!SYMBOL.test(s) || !['1d', '1mo', '1y'].includes(r)) throw bad('Unknown symbol or range');
    return cachedQuote(s, r);
  },
  'POST /api/watch': async (_, b) => {
    const s = String(b.symbol || '').trim().toUpperCase();
    if (!SYMBOL.test(s)) throw bad('That does not look like a ticker symbol');
    if (b.remove) config.watchlist = config.watchlist.filter(x => x !== s);
    else if (!config.watchlist.includes(s)) {
      if (config.watchlist.length >= 20) throw bad('The watchlist holds 20 symbols. Remove one first.');
      await cachedQuote(s, '1d').catch(() => { throw bad(`No quote found for ${s}`); }); config.watchlist.push(s);
    }
    await save('config.json', config); return { ok: true };
  },
  'POST /api/capture': async (_, b) => {
    const title = String(b.title || '').trim().slice(0, 300); if (!title) throw bad('Write something first');
    const kind = ['note', 'school', 'event'].includes(b.kind) ? b.kind : 'note';
    const id = /^own-[0-9a-f-]{36}$/.test(b.id) ? b.id : 'own-' + randomUUID(), have = memory.notes.find(n => n.id === id); if (have) return have; // sent twice by a phone that lost its connection
    const item = { id, kind, title, at: Number.isFinite(b.at) ? b.at : null, allDay: !!b.allDay, made: Date.now(), own: true, detail: '', where: '', link: '' };
    memory.notes.push(item); await save('memory.json', memory); return item;
  },
  'POST /api/mark': async (_, b) => {
    const id = String(b.id || ''); if (!id) throw bad('Missing item');
    delete memory.done[id]; delete memory.snoozed[id];
    if (b.done) memory.done[id] = Date.now(); else if (Number.isFinite(b.until)) memory.snoozed[id] = b.until;
    await save('memory.json', memory); return { ok: true };
  },
  'POST /api/connect': async (_, b) => {
    if ('calendar' in b) { config.calendar = links(b.calendar); reset('event'); }
    if ('school' in b) { config.school = links(b.school); reset('school'); }
    if ('mail' in b) {
      config.mail = b.mail ? { user: String(b.mail.user || '').trim(), pass: String(b.mail.pass || '').replace(/\s/g, '') } : null;
      if (config.mail && !(config.mail.user && config.mail.pass)) { config.mail = null; throw bad('Enter both the address and the app password'); }
      reset('mail');
    }
    await save('config.json', config); return state();
  }
};
Object.assign(api, {
  'POST /api/schoology': async (_, b) => {
    if (b.action === 'signin') { if (!portal.status().address) throw bad('Add your school’s Schoology address first'); portal.signIn(); } else if (b.action === 'check') portal.refresh(sources.school.items.filter(keep), true); else if (b.action === 'signout') await portal.signOut(); else throw bad('Unknown action');
    return state();
  }
});
api['POST /api/campus'] = async (_, b) => {
  if (b.action === 'signin') { if (!campus.status().address) throw bad('Add your Infinite Campus address and district code first'); campus.signIn(); } else if (b.action === 'check') await campus.refresh(true); else if (b.action === 'signout') await campus.signOut(); else throw bad('Unknown action');
  return state();
};
api['POST /api/photos'] = async (_, b) => {
  if (b.on) { const r = await album.ask('allow', {}, 180000); if (!r.on) throw bad('Photos access is off. Turn it on in System Settings, Privacy & Security, Photos, for Jarvis Photos.'); config.photos = true; lookThrough(); lookAlike(); }
  else { config.photos = false; album.sock?.destroy(); await rm(path.join(DATA, 'photos-seen.json'), { force: true }); await rm(twins.file, { force: true }); twins.marks = twins.groups = null; }
  await save('config.json', config); return state();
};
api['GET /api/photo'] = async q => {
  if (!config.photos) throw bad('Photos are not connected'); const r = await album.ask('picture', { of: q.get('id') || '', size: +q.get('size') || 400 }, 60000); return Object.assign(Buffer.from(r.jpeg, 'base64'), { kind: 'image/jpeg' });
};
const COPIES = path.join(homedir(), 'Pictures', 'From Jarvis'), idsOf = v => { const l = [...new Set([v].flat().filter(x => typeof x === 'string' && x.length < 200))]; if (!config.photos) throw bad('Photos are not connected'); if (!l.length || l.length > 60) throw bad('Pick up to 60 photos at a time.'); return l; };
const photoDo = {
  save: async v => { const r = await album.ask('save', { ids: idsOf(v), folder: COPIES }, 300000); if (!r.files.length) throw bad('Those could not be saved, sir.'); spawn('/usr/bin/open', ['-R', r.files[0]], { stdio: 'ignore' }).on('error', () => {}); return { saved: r.files.length, missed: r.missed }; },
  delete: async v => { const { gone } = await album.ask('delete', { ids: idsOf(v) }, 300000); twins.drop(gone); return { gone }; }
};
/* What a cleanup would offer: extra copies, or screenshots over a month old, oldest first. Favorites are left out of both. */
const within = async o => (o.what || o.from != null || o.kind === 'screenshot' ? new Set((await album.ask('find', { ...o, kind: o.kind || 'photo', limit: 100000, ...(o.what ? { tags: tags(o.what, knows ||= await album.ask('labels')), sure: 50 } : {}) }, 120000)).photos.map(p => p.id)) : null);
const findTwins = async (o, most, seen) => {
  const run = twins.look(); await Promise.race([run, new Promise(r => setTimeout(r, 8000))]);
  if (!twins.groups) return { wait: twins.error ? 'I couldn’t compare your photos just now, sir. Try me again in a bit.' : `I’m still comparing your photos, sir${twins.done < twins.total ? `, ${twins.done.toLocaleString('en-US')} of ${twins.total.toLocaleString('en-US')} so far` : ', almost done'}. Ask me about duplicates again in a few minutes.` };
  return twins.next(most, await within(o), seen);
};
const oldShots = async (o, most, seen) => {
  const q = { ...o, kind: 'screenshot', to: o.to ?? Date.now() - 30 * 864e5, limit: 100000 }; delete q.what; const only = o.what ? await within({ ...o, kind: 'screenshot' }) : null, fav = new Set((await album.ask('find', { ...q, fav: true }, 60000)).photos.map(p => p.id));
  const l = (await album.ask('find', q, 60000)).photos.filter(p => !fav.has(p.id) && !seen.has(p.id) && (!only || only.has(p.id))).reverse(); return { total: l.length, photos: l.slice(0, most) };
};
api['POST /api/photo'] = (_, b) => { if (b.action === 'keep') { vesper('mac').hold1(String(b.id), !!b.on); return {}; } if (!Object.hasOwn(photoDo, b.action)) throw bad('Unknown action'); return photoDo[b.action](b.ids).then(r => { if (r.gone) vesper('mac').drop(r.gone); return r; }); };
let knows = null; const findPhotos = async (text, limit = 12) => {
  const o = readLook(bareLook(text)); if (o.who && !o.what && !o.from) return { say: 'I can’t tell people apart in photos, sir. Give me a thing, a place, an album or a date and I’ll find them.' };
  const r = await album.ask('find', { ...o, limit, ...(o.what ? { tags: tags(o.what, knows ||= await album.ask('labels')), sure: 50 } : {}) }, 60000); return { say: describe(o, r), total: r.total, ...(r.photos.length && !o.count ? { photos: r.photos } : {}) };
};
const reset = k => { const s = sources[k]; Object.assign(s, { items: [], at: 0, tried: 0, error: '', busy: null }); s.gen++; };

/* Small talk has its own little program, with no access to anything. */
const chat = o => new Promise((ok, no) => { const k = spawn(path.join(root, 'mac/jarvis-chat'), [], { stdio: ['pipe', 'pipe', 'ignore'], timeout: 20000 }); let t = ''; k.stdout.on('data', d => { t += d; }); k.on('error', no); k.on('close', c => (c ? no(new Error('chat')) : ok(t.trim().replace(/^["“]|["”]$/g, '')))); k.stdin.on('error', () => {}); k.stdin.end(JSON.stringify(o)); });
/* The spoken rundown. What is on hand is used if a source is slow to wake up with the Mac. */
async function briefing(since = 0) {
  const fresh = state(true).catch(() => state(false, true)), s = await Promise.race([fresh, new Promise(r => setTimeout(r, 7000)).then(() => state(false, true))]), q = await Promise.race([api['GET /api/quotes']().then(r => r.quotes).catch(() => []), new Promise(r => setTimeout(r, 4000, []))]);
  return rundown({ items: s.items, quotes: q, sees: brain.sees(), down: [['event', 'calendar'], ['mail', 'email']].filter(([k]) => sources[k].on() && sources[k].error).map(([, n]) => n), since, grades: campus.status(), rain: rain.next, hits: prices.list.filter(w => w.hit > Math.max(since, Date.now() - 864e5)) });
}
api['POST /api/hello'] = async (_, b, d) => {
  const now = Date.now(), last = memory.hello || {};
  if (b.said) { memory.hello = { day: dayOf(now), at: now }; await save('memory.json', memory); return { ok: true }; }
  const full = !!b.full || last.day !== dayOf(now); speaker.ready(); const say = await briefing(full ? 0 : last.at); vesper(d).shown = (await state()).items.filter(i => i.kind === 'mail' ? i.unread : i.at && i.at < now + 2 * 864e5).sort((a, b) => (a.kind === 'mail' ? b.at - a.at : a.at - b.at)); if (full) say.splice(-1, 1, 'That’s everything.', 'Anything I can help you with, sir?'); else say.push('Need anything?'); return { full, say };
};
const chats = load('chats.json', { chats: [] }), past = new Past(chats, () => save('chats.json', chats, true));
memory.facts ||= [];
const brain = { facts: () => memory.facts, remember: async text => { const f = { id: 'fact-' + randomUUID(), text, at: Date.now() }; memory.facts.push(f); await save('memory.json', memory); return f; }, unremember: async id => { memory.facts = memory.facts.filter(f => f.id !== id); await save('memory.json', memory); },
  chat, past, web, claude: new Claude(() => config.brain || 'local:qwen3.5:9b'), mail: { search: q => searchMail(config.mail, q), read: uid => readOneMail(config.mail, uid) }, rundown: () => briefing(), quotes: async () => (await api['GET /api/quotes']()).quotes,
  voices: VOICES, voice: () => speaker.voice, setVoice: async v => { speaker.voice = config.voice = v; await save('config.json', config); },
  helper, grades: () => campus.status(), gradeAnswer: t => gradeAnswer(t, campus.status()), photosOn: () => !!config.photos, findPhotos, photoDo, findTwins, oldShots, stillTwins: ids => twins.still(ids), items: async () => (await state()).items, macOn: () => config.mac, sees: () => ({ event: !!sources.event.on(), mail: !!sources.mail.on(), school: !!(sources.school.on() || portal.on) }),
  mark: (id, until) => api['POST /api/mark'](null, until ? { id, until } : { id, done: true }), unmark: id => api['POST /api/mark'](null, { id }),
  capture: b => api['POST /api/capture'](null, b), quote: s => cachedQuote(s, '1d'), watch: (symbol, remove) => api['POST /api/watch'](null, { symbol, remove }),
  edit: async (id, v) => { const n = memory.notes.find(n => n.id === id); if (n) { Object.assign(n, v); await save('memory.json', memory); } },
  forget: async id => { memory.notes = memory.notes.filter(n => n.id !== id); await save('memory.json', memory); },
  restore: async i => { const { test, ...n } = i; if (!memory.notes.some(x => x.id === n.id)) memory.notes.push(n); await save('memory.json', memory); },
  refresh: () => { state(true).catch(() => {}); }, reloadCalendar: () => refresh(sources.event, true)
};
/* Timers, rain and prices. Each is saved as it changes, so a restart loses nothing. What is ready is told to the phones, and on the Mac by the drop-down tab. */
const timerFile = load('timers.json', { list: [] }), priceFile = load('prices.json', { list: [] }), says = t => address(t, look().callme);
async function announce(kind, title, body, { id = '', url = '', aloud = false, ttl = 3600, phones = true } = {}) {
  if (phones && { ...KINDS, ...config.push?.kinds }[kind]) alerts.send({ title, body, id, ttl, keys: [`${kind}:${id}:${Date.now()}`] }).catch(e => console.error('alerts:', e.message));
  for (const r of pages.keys()) r.write(`data: ${JSON.stringify({ told: kind, title, body, id })}\n\n`);
  const text = aloud ? title : `${title}\n\n${body}${/^https:/.test(url) ? `\n\n[Open the store](${url.replace(/[()]/g, c => (c === '(' ? '%28' : '%29'))})` : ''}`;
  for (let i = 0; tab.up && i < 30; i++) { if (await tabTalk.tell(text, { aloud: aloud && !process.env.JARVIS_SILENT })) return; await new Promise(r => setTimeout(r, 4000)); } // after whatever he is in the middle of
}
const timers = new Timers({ list: timerFile.list, save: () => save('timers.json', timerFile), ring: t => { console.log('timer: done'); setTimeout(() => announce('timer', says(upLine(t)), `The ${called(t)} is done.`, { id: t.id, aloud: t.mac, ttl: 600 }).catch(e => console.error('timer:', e.message)), 0); } });
const rain = new Rain({ cfg: () => config.rain, forecast: p => web.rainAhead(p), tell: (title, body) => announce('rain', title, body, { id: 'rain' }), changed }); rain.start();
const prices = new Prices({ web, quote: s => cachedQuote(s, '1d'), save: () => save('prices.json', priceFile), changed, tell: (title, body, o) => announce('price', title, body, { ...o, ttl: 12 * 3600 }) }, priceFile.list); prices.start();
Object.assign(brain, { timers, prices, rain: {
  get: () => config.rain, off: async () => { config.rain = { ...config.rain, on: false }; rain.next = null; await save('config.json', config); },
  on: async place => { if (place) { const t = await web.findTown(place); config.rain = { on: true, place: { name: t.name, lat: t.latitude, lon: t.longitude } }; } else config.rain = { ...config.rain, on: true }; rain.until = 0; await save('config.json', config); rain.look().catch(() => {}); return config.rain.place; }
} });
api['POST /api/timer'] = async (_, b) => { const id = String(b.id || ''); if (b.stop) timers.stop(id); else if (b.more > 0 && b.more <= 24 * 36e5) timers.more(id, +b.more); else throw bad('Unknown action'); await timers.saved; return state(); };
api['POST /api/price'] = async (_, b) => { if (b.stop) await prices.stop(String(b.stop)); return state(); };
api['POST /api/rain'] = async (_, b) => { if (b.on === false) await brain.rain.off(); else if (config.rain?.place) await brain.rain.on(); return state(); };
/* The first run: a welcome, and his brain and voice downloading while everything else already works. Does nothing on a Mac that is already set up. */
const setup = new FirstRun({ dir: path.join(DATA, 'voice'), config, save: () => save('config.json', config), model: () => brain.claude.local(), ollama: OLLAMA, voiced: () => speaker.landed(), landed: () => { localLanded(brain.claude.local()); brain.claude.prime(brain).catch(() => {}); },
  sites: s => { for (const k of ['schoology', 'campus', 'district']) SCHOOL[k] = s[k] || ''; aimSchoology(); aimCampus(); } });
await setup.look(); speaker.waiting = setup.voice.state !== 'ready'; brain.missing = () => setup.line(); setup.run().catch(e => console.error('setup:', e.message));
/* New versions, put in by himself while nobody is using him. */
let used = Date.now(); const TOLD = new Set(['POST /api/tab/reply', 'POST /api/tab/event', 'POST /api/signin']); // these come from his own helpers
const updater = new Updater({ root, dir: DATA, config, save: () => save('config.json', config), idle: () => Date.now() - used > QUIET && !timers.running.length && !hearing && !tabTalk.on && !mouth.now && !voiceId.learning && !portal.signing && !portal.busy && !campus.signing && ![setup.brain, setup.voice].some(p => p.state === 'downloading') });
api['GET /api/update'] = () => updater.status(); api['POST /api/update'] = async (_, b) => { if (typeof b.auto === 'boolean') await updater.set({ auto: b.auto }); if (b.check) await updater.check(); if (b.now) await updater.start(); return updater.status(); };
updater.run();
api['GET /api/setup'] = () => setup.status(); api['POST /api/setup'] = (_, b) => setup.answer(b); api['POST /api/setup/retry'] = () => setup.retry();
/* Each device has its own conversation, so a yes on the phone never answers a question asked on the Mac. */
setTimeout(() => brain.claude.prime(brain).catch(() => {}), 3000).unref(); setInterval(() => brain.claude.prime(brain).catch(() => {}), 10 * 6e4).unref(); // the local brain reads your items before you ask anything
const draftStore = load('drafts.json', {}), drafts = new Drafter({ store: draftStore, save: () => save('drafts.json', draftStore), cfg: () => config.mail, model: () => brain.claude.local(), name: () => config.name || fullName, queue: fn => brain.claude.side(fn) });
const draftLook = () => (sources.mail.on() ? drafts.look(sources.mail.items).then(c => c && changed()).catch(e => console.error('drafts:', e.message)) : null); setTimeout(draftLook, 90000).unref(); setInterval(draftLook, 5 * 6e4).unref();
/* "Hey Jarvis": a small app of its own listens for his name on this Mac and calls /api/wake. Its key stays the same across restarts. */
const wakeFile = path.join(DATA, 'wake.key'); let wakeKey = ''; try { wakeKey = readFileSync(wakeFile, 'utf8').trim(); } catch {} if (!wakeKey) { wakeKey = randomUUID(); writeFile(wakeFile, wakeKey, { mode: 0o600 }).catch(() => {}); }
let hearing = false, woke = 0;
/* The listener is told the words and the pilot keys in a small file. It runs for the keys alone if the wake phrase is off. */
const earFile = path.join(path.dirname(wakeFile), 'ears.json'), ownKeys = () => !sameKeys(look().pilotkey, DEFAULTS.pilotkey);
const startEars = async () => { if (config.wake === false && !ownKeys()) return; await writeFile(earFile, JSON.stringify(earSetup(look(), config.wake !== false)), { mode: 0o600 }).catch(() => {}); spawn('/usr/bin/open', ['-g', '-a', path.join(root, 'mac/ears/Jarvis Ears.app'), '--args', String(PORT), wakeFile, earFile]).on('error', () => {}); };
const stopEars = () => spawn('/usr/bin/pkill', ['-f', `Jarvis Ears.app/Contents/MacOS/Ears ${PORT} `]).on('error', () => {});
let earTimer = 0; const againEars = () => { clearTimeout(earTimer); earTimer = setTimeout(() => { stopEars(); earTimer = setTimeout(startEars, 900); }, 500); };
setTimeout(againEars, 4000).unref(); setInterval(startEars, 10 * 6e4).unref(); // started again if it ever quits
brain.setWake = async on => { config.wake = !!on; await save('config.json', config); againEars(); };
const vespers = new Map(), vesper = d => { if (!vespers.has(d)) vespers.set(d, new Jarvis({ ...brain, onMac: d === 'mac' })); return vespers.get(d); };
if (VOICES[config.voice]) speaker.voice = config.voice;
setTimeout(() => speaker.ready(), 1500).unref(); setInterval(() => speaker.ready(), 6e4).unref(); // loaded from the start, and again if it ever stops
const fit = t => address(t, look().callme); // whatever you asked to be called
const mouth = new Mouth(root, { speaker, settings: () => ({ floor: config.sound?.floor ?? .3, device: config.sound?.device || '', rate: PACE[look().pace], fit }) });
/* Knows your voice: once a voiceprint is learned, "Hey Jarvis" only wakes him for that voice. All of it stays on this Mac. */
const voiceId = new VoiceId(path.join(DATA, 'voiceprint.json'), path.join(DATA, 'voiceid'));
voiceId.load().then(v => v.has && v.warm()); // the model is only loaded once there is a voiceprint to check against
const hum = t => mouth.make(t).then(l => mouth.play(l.id)).catch(e => console.error('voiceid:', e.message));
const learnVoice = clip => voiceId.learn(clip).then(n => { if (!n) return; console.log(`wake: learning your voice, ${n} of ${NEEDED}`); hum(n >= NEEDED ? 'Got it, sir. I’ll only answer to your voice now.' : ['One.', 'Two.', 'Three.', 'Four, once more.'][n - 1] || 'Again.'); },
  e => { console.error('wake: could not learn from that one:', e.message); hum('I didn’t catch that, sir. Once more.'); });
async function voiceAsk(text) {
  const t = String(text || '');
  if (/\bforget my voice\b|\banswer (to )?any ?(one|body)\b/i.test(t)) { await voiceId.forget(); return { say: 'Done, sir. I’ll answer to anyone again.' }; }
  if (/\b(learn|teach|remember)\b.{0,15}\bmy voice\b/i.test(t)) {
    voiceId.start(look().phrase); config.voiceOnly = true; await save('config.json', config);
    return { say: `Say “${look().phrase}” five times, sir, a second or two apart.`, speech: [look().phrase === DEFAULTS.phrase ? 'Say my name five times, sir, a second or two apart.' : 'Say the words that wake me five times, sir, a second or two apart.'] }; // spoken without the wake words, so he can't wake himself
  }
  return null;
}
/* The drop-down tab: a small app of its own (mac/tab) that shows it, takes pictures of the screen and presses things when told to. */
const tab = new Tab({ key: wakeKey, log: m => console.error('tab:', m) });
const hands = new Hands({ tab, web, model: () => brain.claude.local() || 'qwen3.5:9b', queue: fn => brain.claude.side(fn), missing: () => setup.line(), confirm: (q, o) => tabTalk.confirm(q, o), log: m => console.error('hands:', m) });
const tabTalk = new TabTalk({ idle: flew => { if (flew) brain.claude.side(async () => {}); }, fit, unname: t => dropName(t, look().phrase), tab, helper, mouth, hands, busy: () => hearing, ask: async (text, over) => { const v = await voiceAsk(text); if (v) return { ...v, take: id => vesper('mac').take(id) }; const j = vesper('mac'); j.over = over; try { const r = await j.ask(text); if (r.open || r.photos) spawn('/usr/bin/open', ['-a', APP]); if (r.changed) changed(); return { ...r, take: id => j.take(id) }; } finally { j.over = null; } } });
const startTab = () => spawn('/usr/bin/open', ['-g', '-a', path.join(root, 'mac/tab/Jarvis Tab.app'), '--args', String(PORT), wakeFile]).on('error', () => {});
brain.claude.hold = () => tabTalk.pilot; // in pilot mode the model stays on the job
setTimeout(() => hands.prime(), 90000).unref();
setTimeout(startTab, 3000).unref(); setInterval(() => tab.up || startTab(), 6e4).unref();
function look() { return clean(config.look || {}); }
const sendLook = () => { const l = look(); tab.send('look', { accent: accentOf(atHour(l)), anim: l.tabAnim, hotkey: l.hotkey }); };
/* Escape pressed twice anywhere on the Mac: stop everything, here and on every open page. */
tab.on('perms', p => console.log(`tab: permissions, accessibility ${p.access ? 'on' : 'OFF'}, screen recording ${p.screen ? 'on' : 'OFF'}`));
tab.on('panic', () => { console.log('panic: Escape pressed twice'); tabTalk.close(true); mouth.hush(); if (hearing) { hearing = false; helper.ask('hush', {}, 5000).catch(() => {}); } for (const r of pages.keys()) r.write('data: stop\n\n'); });
tab.on('up', sendLook); let lookHour = new Date().getHours(); setInterval(() => { const h = new Date().getHours(); if (h !== lookHour) { lookHour = h; sendLook(); } }, 30000).unref(); // the evening palette
brain.phrase = () => look().phrase;
brain.setLook = async l => { if (l?.phrase != null && !cleanPhrase(l.phrase)) throw bad('The wake phrase needs one to four words, letters only'); const was = look(); config.look = l ? clean({ ...look(), ...l }) : clean(DEFAULTS); await save('config.json', config); sendLook(); if (was.phrase !== look().phrase || !sameKeys(was.pilotkey, look().pilotkey)) againEars(); for (const r of pages.keys()) r.write('data: look\n\n'); return config.look; };
brain.replies = () => look().replies;
brain.looks = async ({ save: keep, use, drop, look: l } = {}) => {
  const all = config.looks ||= [], name = String(keep ?? use ?? drop ?? '').replace(/\s+/g, ' ').trim().slice(0, 24), at = all.findIndex(x => x.name.toLowerCase() === name.toLowerCase());
  if (use != null) { if (at < 0) throw bad(`There is no saved look called ${name}`); await brain.setLook({ ...BARE, ...all[at].look }); return all; }
  if (drop != null) { if (at >= 0) all.splice(at, 1); } else if (keep != null) { if (!name) throw bad('Give the look a name'); const one = { name, look: outfit(l || look()) }; if (at >= 0) all[at] = one; else { if (all.length >= 20) throw bad('That is twenty looks already. Delete one first'); all.push(one); } } else return all;
  await save('config.json', config); return all;
};
brain.setSound = async a => {
  const s = config.sound ||= {}, outs = await mouth.outputs(), own = outs.find(o => /Speaker/i.test(o.uid)), ear = outs.find(o => o !== own); let say = 'Done, sir.';
  if (a.output === 'speakers') { if (!own) return 'I can’t find this Mac’s own speakers, sir.'; s.device = own.uid; say = 'Done, sir. I’ll always use the Mac’s own speakers.'; } else if (a.output === 'headphones') { if (!ear) return 'Nothing is plugged in, sir.'; s.device = ear.uid; say = `Done, sir. I’ll use ${ear.name}.`; } else if (a.output === 'automatic') { s.device = ''; say = 'Done, sir. I’ll follow whatever your Mac is using.'; }
  if (a.louder || a.quieter) { s.floor = Math.min(.9, Math.max(.1, (s.floor ?? .3) + (a.louder ? .15 : -.15))); say = `Done, sir. How’s this?`; } await save('config.json', config); return say;
};
/* What the microphone hears, streamed to the page that is holding the globe. */
helper.on('final', () => { hearing = false; });
const ears = new Set(), tell = m => { for (const r of ears) r.write(`data: ${JSON.stringify(m)}\n\n`); };
for (const e of ['level', 'heard', 'final', 'word', 'spoken']) helper.on(e, tell);
helper.on('calendar', () => config.mac && refresh(sources.event, true));
Object.assign(api, {
  'POST /api/fresh': (_, b, d) => { vesper(d).fresh(); return { ok: true }; },
  'POST /api/ask': async (_, b, d) => { if (b.do) return vesper(d).take(String(b.do)); const text = dropName(b.text, look().phrase), v = await voiceAsk(text); if (v) return v; vesper(d).outLoud = !!b.aloud; const r = await vesper(d).ask(text); if (r.hands && d === 'mac') tabTalk.start(r.hands); return r; },
  'GET /api/look': () => look(),
  'POST /api/look': async (_, b) => brain.setLook(b),
  'GET /api/looks': () => brain.looks(),
  'POST /api/looks': (_, b) => brain.looks(b),
  'POST /api/tab/reply': (_, b) => { if (!tab.valid(b.key)) throw bad('Forbidden'); tab.reply(b); return { ok: true }; },
  'POST /api/tab/event': (_, b) => { if (!tab.valid(b.key)) throw bad('Forbidden'); tab.event(b); return { ok: true }; },
  'POST /api/wake': async (_, b) => {
    if (b.key !== wakeKey) throw bad('Forbidden'); console.log(`wake: heard his name${hearing ? ', page is listening' : ''}${tabTalk.on ? `, tab is ${tabTalk.state}` : ''}`);
    const clip = typeof b.clip === 'string' && b.clip ? Buffer.from(b.clip, 'base64') : null;
    // Learning comes before the other checks, since the tab is usually still open from "learn my voice". A clip heard while he is talking may be his own voice, so it is left out.
    if (voiceId.learning && clip) { if (!mouth.now) learnVoice(clip); return { ok: false }; }
    if (hearing || tabTalk.on || Date.now() - woke < 8000) return { ok: false };
    if (clip && voiceId.knows(look().phrase) && config.voiceOnly !== false) {
      try { const s = await voiceId.score(clip); if (!voiceId.passes(s)) { console.log(`wake: not your voice (${s.toFixed(2)})`); return { ok: false }; } console.log(`wake: your voice (${s.toFixed(2)})`); }
      catch (e) { console.error('wake: voice check failed, waking anyway:', e.message); } // a broken check never locks him out
      if (Date.now() - woke < 8000) return { ok: false };
    }
    woke = Date.now(); const page = () => { spawn('/usr/bin/open', ['-a', APP]).on('error', () => {}); for (const [r, d] of pages) if (d === 'mac') r.write('data: wake\n\n'); }; if (!tab.up) page(); else tab.ask('front', {}, 1500).catch(() => ({})).then(f => (f.bundle === 'local.vesper.app' ? page() : tabTalk.open(f))); return { ok: true };
  },
  /* Your own keys for pilot mode, caught by the listener app. Pressed again, they close it, like the tab's own. */
  'POST /api/pilot': async (_, b) => { if (b.key !== wakeKey) throw bad('Forbidden'); if (!tab.up) return { ok: false }; const f = await tab.ask('front', {}, 1500).catch(() => ({})); tabTalk.open({ ...f, pilot: true }); return { ok: true }; },
  'POST /api/listen': async (_, b) => { hearing = !!b.on; await helper.ask(b.on ? 'listen' : 'hush', {}, 120000); return { ok: true }; },
  'POST /api/speak': (_, b) => (b.text ? helper.ask('speak', { text: String(b.text).slice(0, 900) }) : helper.ask('quiet')),
  // The natural voice, as sound the page plays itself. With no text it just gets ready. /api/speak is the Mac's own voice, kept as a fallback.
  'POST /api/say': async (_, b) => { if (!b.text) { speaker.ready(); return { ok: true }; } const t = fit(String(b.text)).slice(0, 600); return pace(await speaker.say(t).catch(e => { if (e.waiting) return mouth.builtIn(t); throw e; }), PACE[look().pace]); },
  // On the Mac a line is made, then played by the Mac itself. The answer to /api/play comes once it has been heard.
  'POST /api/make': (_, b) => mouth.make(b.text || ''),
  'POST /api/play': (_, b) => mouth.play(String(b.id)),
  'POST /api/hush': () => { mouth.hush(); return { ok: true }; },
  'POST /api/mac': async (_, b) => {
    if (b.on) { const r = await helper.ask('allowCalendar', {}, 180000); if (!r.calendar) throw bad('Calendar access is off. Turn it on in System Settings, Privacy & Security, Calendars.'); }
    config.mac = !!b.on; reset('event'); await save('config.json', config); return state();
  }
});

Object.assign(api, {
  'GET /api/phone': () => phone(),
  'POST /api/phone': async (_, b) => { if (b.remove) await access.remove(String(b.remove)); else if ('password' in b) await access.setPassword(b.password); if ('on' in b) return phone(await access.turn(!!b.on)); return phone(); }
});
/* Notifications. The Mac looks every minute, with or without a page open, and sends what is due to the phones that asked for it. */
const sentLog = load('sent.json', { map: {} }), wait = ms => new Promise(r => setTimeout(r, ms).unref());
const alerts = new Alerts({
  devices: () => config.devices, keys: () => config.push.keys, site: () => config.push.site, since: () => config.push?.since || 0, kinds: () => ({ ...KINDS, ...config.push?.kinds }), save: () => save('config.json', config),
  items: async () => (await state()).items, notTurnedIn: id => portal.on && !portal.error && portal.work[id.replace('work-', '')] === false, checkWork: async () => { if (Date.now() - portal.at > 4 * 6e4) await Promise.race([portal.refresh(sources.school.items.filter(keep), true), wait(150000)]); }
}, { map: sentLog.map, save: () => save('sent.json', sentLog) });
Object.assign(api, {
  'GET /api/alerts': (_, b, d) => { const me = config.devices.find(x => x.id === d); return { on: !!me?.push, key: config.push?.keys.public || '', kinds: { ...KINDS, ...config.push?.kinds }, phones: config.devices.filter(x => x.push).map(x => x.name) }; },
  'POST /api/alerts': async (_, b, d, site) => {
    const me = config.devices.find(x => x.id === d); config.push ||= { keys: newKeys(), since: Date.now(), kinds: {} };
    if (b.sub) { const s = checkSub(b.sub); if (!me || !s) throw bad('This phone could not be set up for notifications.'); if (me.dead === s.endpoint) return { ...api['GET /api/alerts'](null, null, d), stale: true }; delete me.dead; me.push = s; config.push.site = site; }
    if (b.off && me) delete me.push;
    if (b.kinds) for (const k of Object.keys(KINDS)) if (typeof b.kinds[k] === 'boolean') config.push.kinds[k] = b.kinds[k];
    await save('config.json', config);
    if (b.test && !(await alerts.send({ title: 'Jarvis', body: 'Notifications are working.', ttl: 300 }, d))) throw bad('It could not be sent. Turn notifications off and on again, then retry.');
    return api['GET /api/alerts'](null, null, d);
  }
});
async function phone(s) { s ||= await access.status(); if (s.url) s.qr = await helper.ask('qr', { text: s.url }).catch(() => null); return s; }
/* These reach the Mac's own screen, microphone or speakers, so only the Mac may ask for them. */
const here = new Set(['GET /api/update', 'POST /api/update', 'GET /api/setup', 'POST /api/setup', 'POST /api/setup/retry', 'GET /api/tab', 'POST /api/tab/reply', 'POST /api/tab/event', 'POST /api/make', 'POST /api/play', 'POST /api/hush', 'POST /api/wake', 'POST /api/pilot', 'GET /api/phone', 'POST /api/phone', 'POST /api/listen', 'POST /api/speak', 'POST /api/mac', 'POST /api/schoology', 'POST /api/campus', 'POST /api/photos', 'GET /api/photo', 'POST /api/photo', 'POST /api/connect', 'POST /api/hello']);
/* Words spoken into a phone, turned to text on this Mac. The recording is deleted straight after. */
async function hearPhone(req) {
  const parts = []; let n = 0; for await (const c of req) { n += c.length; if (n > 25e5) throw bad('That was too long. Try a shorter one.'); parts.push(c); }
  const f = path.join(DATA, `heard-${randomUUID()}.wav`); try { await writeFile(f, Buffer.concat(parts), { mode: 0o600 }); return await helper.ask('hear', { file: f }, 60000); } finally { await rm(f, { force: true }); }
}

const types = { '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const serve = outside => http.createServer(async (req, res) => {
  const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', ...(outside ? { 'strict-transport-security': 'max-age=31536000' } : {}), ...(type === 'text/html' ? { 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" } : {}) }); res.end(body); };
  try {
    // This Mac's own page, or a signed-in device on the public link. Everything else is turned away.
    const who = access.from(req, outside); if (!who.ok) return send(403, '{"error":"Forbidden"}');
    const url = new URL(req.url, who.origin), key = `${req.method} ${url.pathname}`, fn = api[key], other = req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin';
    if (url.pathname.startsWith('/api/')) {
      const mine = who.local && [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`].includes(req.headers.origin); // Jarvis's own Mac apps use either name for this Mac
      if (req.method === 'POST' && req.headers.origin !== who.origin && !mine) return send(403, '{"error":"Forbidden"}');
      if (!who.device && key !== 'POST /api/signin') return send(401, '{"error":"Sign in first."}');
      if (!who.local && (here.has(key) || url.pathname === '/api/voice')) return send(400, '{"error":"Do that one on your Mac."}');
    }
    if (key === 'GET /api/voice' || key === 'GET /api/changes') {
      if (other) return send(403, '{"error":"Forbidden"}');
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(':\n\n');
      if (key === 'GET /api/changes') { pages.set(res, who.device.id); return req.on('close', () => pages.delete(res)); }
      ears.add(res); return req.on('close', () => { ears.delete(res); if (!ears.size && helper.sock) helper.ask('hush').catch(() => {}); }); // a closed page never leaves the microphone on
    }
    if (key === 'GET /api/tab') { if (other || !tab.valid(req.headers['x-jarvis-key'])) return send(403, '{"error":"Forbidden"}'); return tab.attach(res); }
    if (key === 'POST /api/hear') { if (req.headers['content-type'] !== 'audio/wav') return send(403, '{"error":"Forbidden"}'); return send(200, JSON.stringify(await hearPhone(req))); }
    if (key === 'GET /api/photo' && other) return send(403, '{"error":"Forbidden"}'); // another website open on this Mac may not ask
    if (fn) {
      if (req.method === 'POST' && !TOLD.has(key)) used = Date.now(); let body = {};
      if (req.method === 'POST') {
        if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(403, '{"error":"Forbidden"}');
        let raw = ''; for await (const c of req) { raw += c; if (raw.length > (key === 'POST /api/tab/reply' && who.local ? 4e6 : key === 'POST /api/wake' && who.local ? 4e5 : 2e4)) throw bad('Too long'); }
        try { body = JSON.parse(raw) || {}; } catch { throw bad('Unreadable request'); }
      }
      if (key === 'POST /api/signin') { res.setHeader('set-cookie', await access.signIn(body.password, req.headers['user-agent'] || '')); return send(200, '{"ok":true}'); }
      const out = await fn(url.searchParams, body, who.device.id, who.origin); if (Buffer.isBuffer(out)) { res.writeHead(200, { 'content-type': out.kind || 'audio/wav', 'cache-control': out.kind ? 'private, max-age=600' : 'no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin' }); return res.end(out); }
      return send(200, JSON.stringify(out));
    }
    const pub = path.join(root, 'public'), file = path.join(pub, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (req.method !== 'GET' || !file.startsWith(pub + path.sep)) return send(404, 'Not found', 'text/plain');
    send(200, await readFile(file), types[path.extname(file)] || 'application/octet-stream');
  } catch (e) {
    if (e.code === 'ENOENT') return send(404, 'Not found', 'text/plain');
    if (!e.status) console.error(e.message);
    send(e.status || 502, JSON.stringify({ error: e.status || /Jarvis/.test(e.message) ? e.message : 'That source did not answer. Try again in a moment.' }));
  }
});
serve(false).listen(PORT, '127.0.0.1', () => { console.log(`Jarvis is running at http://localhost:${PORT}`); if (config.password) access.status().catch(() => {}); });
alerts.start();
serve(true).listen(PORT + 1, '127.0.0.1'); // where the public link comes in

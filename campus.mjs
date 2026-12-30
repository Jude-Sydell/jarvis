/* Infinite Campus, read through the user's own sign-in. They sign in once in a separate browser window; only Infinite
   Campus's own cookies are kept, never the password. After that one address is read: the list of grades. Nothing is sent. */
import { readFile, writeFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { launch } from './schoology.mjs';

import { SCHOOL } from './school.mjs';
let SITE, LOGIN, GRADES; export let HOME;
export function aim() { // again when the address is given on the welcome page
  const district = process.env.CAMPUS_DISTRICT || SCHOOL.district || ''; SITE = new URL(process.env.CAMPUS_URL || SCHOOL.campus || 'https://campus.example.org').origin;
  LOGIN = `${SITE}/campus/portal/students/${district}.jsp`; GRADES = `${SITE}/campus/resources/portal/grades`; HOME = `${SITE}/campus/nav-wrapper/student/portal/student/grades?appName=${district}`;
}
aim();
const known = () => !!((process.env.CAMPUS_URL || SCHOOL.campus) && (process.env.CAMPUS_DISTRICT || SCHOOL.district)); // the sign-in page can't be found without both
const DAY = 864e5, OUT = 'Infinite Campus signed you out. Sign in again.', wait = ms => new Promise(r => setTimeout(r, ms));
const num = v => (v === '' || v == null || !Number.isFinite(+v) ? null : +v), text = v => String(v ?? '').replace(/\s+/g, ' ').trim();

/* Only marking period grades count. Semester, exam, final and progress-report lines are left out. */
export const isMarking = t => /\b(marking period|quarter(ly)?|mp ?\d?|q[1-4])\b/i.test(t) && !/\b(exams?|semester|final|year|midterm|conduct|effort|citizenship|comments?)\b/i.test(t);
const courseName = t => { const s = text(t).replace(/^\d[\w-]*\s+/, '').replace(/\bU S\b/g, 'U.S.'); return s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\b(Ap|Cp|Ii|Iii|Iv|Pe|Us|Ib)\b/g, x => x.toUpperCase()) : s; };
const when = (v, end) => { const t = Date.parse(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T${end ? '23:59:59' : '00:00:00'}` : v); return Number.isFinite(t) ? t : null; };

/* The newest marking period that has begun and has grades in it. */
export function marking(raw, now = Date.now()) {
  const by = new Map();
  for (const student of [raw].flat()) for (const t of student?.terms || []) {
    const term = { name: text(t.termName), seq: t.termSeq ?? 0, start: when(t.startDate), end: when(t.endDate, true) };
    for (const c of t.courses || []) {
      if (c.dropped) continue;
      for (const g of c.gradingTasks || []) {
        if (!isMarking(text(g.taskName))) continue;
        const own = g.termName && text(g.termName) !== term.name; if (own) continue; // the same task is repeated under other terms
        const final = text(g.score) || num(g.percent) != null, grade = text(g.score) || text(g.progressScore), percent = num(g.percent) ?? num(g.progressPercent); if (!grade && percent == null) continue;
        if (!by.has(term.name)) by.set(term.name, { ...term, courses: new Map() });
        by.get(term.name).courses.set(String(c.sectionID ?? c.courseName), { id: String(c.sectionID ?? c.courseName), name: courseName(c.courseName), teacher: text(c.teacherDisplay), grade, percent, final: !!final });
      }
    }
  }
  const l = [...by.values()].filter(t => t.start == null || t.start <= now).sort((a, b) => (a.start ?? a.seq) - (b.start ?? b.seq)), t = l.at(-1);
  return t ? { term: t.name, start: t.start, end: t.end, courses: [...t.courses.values()].sort((a, b) => a.name.localeCompare(b.name)) } : null;
}

export class Campus {
  constructor(dir, changed = () => {}) { this.profile = path.join(dir, 'campus-chrome'); this.file = path.join(dir, 'campus.json'); Object.assign(this, { changed, cookies: null, grades: null, at: 0, tried: 0, error: '', busy: null, signing: false, gen: 0 }); }
  async load() { try { const s = JSON.parse(await readFile(this.file, 'utf8')); Object.assign(this, { cookies: s.cookies, grades: s.grades || null, at: s.at || 0 }); } catch (e) { if (e.code !== 'ENOENT') console.error('campus.json could not be read'); } }
  async save() { await writeFile(this.file + '.tmp', JSON.stringify({ cookies: this.cookies, grades: this.grades, at: this.at }), { mode: 0o600 }); await rename(this.file + '.tmp', this.file); }
  get on() { return !!this.cookies; }
  status() { return { address: known(), signedIn: this.on, signing: this.signing, checking: !!this.busy, at: this.at, error: this.error, link: HOME, grades: this.grades }; }

  async get(cookies) {
    const r = await fetch(GRADES, { headers: { cookie: cookies.map(c => `${c.name}=${c.value}`).join('; '), accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(20000) });
    if (r.status === 401 || r.status === 403 || (r.status >= 300 && r.status < 400)) throw Object.assign(new Error(OUT), { out: true });
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Error('Infinite Campus did not answer properly. Showing the last good check.');
    const body = await r.json(); for (const s of r.headers.getSetCookie()) { const [, name, value] = s.match(/^([^=]+)=([^;]*)/) || [], c = cookies.find(c => c.name === name); if (c && value) c.value = value; }
    return body;
  }
  /* Opens a window for the user to sign in themselves. */
  async signIn() {
    if (this.signing) return; this.signing = true; this.error = ''; this.changed(); let b; const gen = this.gen;
    try {
      await this.busy; b = await launch(this.profile, true, LOGIN, 'Infinite Campus'); const until = Date.now() + 10 * 6e4, host = new URL(SITE).hostname; let gone = 0;
      for (;;) {
        await wait(1500); if (b.closed) throw new Error('The sign-in window was closed before you were signed in.'); if (Date.now() > until) throw new Error('Sign-in timed out. Try again.');
        const { targetInfos } = await b.send('Target.getTargets'); gone = targetInfos.some(t => t.type === 'page') ? 0 : gone + 1; if (gone > 1) throw new Error('The sign-in window was closed before you were signed in.'); if (!targetInfos.some(t => t.type === 'page' && t.url.startsWith(`${SITE}/campus/nav-wrapper/`))) continue;
        const { cookies } = await b.send('Storage.getCookies'), own = cookies.filter(c => { const d = c.domain.replace(/^\./, ''); return (host === d || host.endsWith('.' + d)) && '/campus/resources/portal'.startsWith(c.path.replace(/\/$/, '')); }).map(({ name, value }) => ({ name, value }));
        try { await this.get(own); } catch (e) { if (e.out) continue; throw e; } if (gen !== this.gen) return; this.cookies = own; await this.save(); break;
      }
    } catch (e) { this.error = e.message; } finally { await b?.close(); this.signing = false; this.changed(); }
    if (this.on && !this.error) this.refresh(true);
  }
  async signOut() { this.gen++; await this.busy; this.cookies = this.grades = null; this.at = this.tried = 0; this.error = ''; await rm(this.file, { force: true }); await rm(this.profile, { recursive: true, force: true }); }

  /* Looking every ten minutes also keeps the sign-in from going stale, the way an open tab would. */
  refresh(force) {
    if (!this.on || this.signing || this.busy || (!force && (this.error === OUT || Date.now() - this.tried < 10 * 6e4))) return this.busy;
    this.tried = Date.now(); const gen = this.gen;
    return this.busy = this.get(this.cookies).then(async raw => {
      if (gen !== this.gen) return; const now = Date.now(), g = marking(raw, now), old = this.grades, same = old && g && old.term === g.term;
      if (g) for (const c of g.courses) { const o = same && old.courses.find(x => x.id === c.id); if (!o) continue; if (o.grade !== c.grade || o.percent !== c.percent) c.was = { grade: o.grade, percent: o.percent, at: now }; else if (o.was && now - o.was.at < 7 * DAY) c.was = o.was; }
      const moved = JSON.stringify(g) !== JSON.stringify(old); this.grades = g; this.at = now; this.error = ''; await this.save(); if (moved) this.changed();
    }).catch(e => { const m = e.name === 'TimeoutError' || e.message === 'fetch failed' ? 'Infinite Campus could not be reached. Showing the last good check.' : e.message; if (m !== this.error) { this.error = m; this.changed(); } }).finally(() => { this.busy = null; });
  }
}

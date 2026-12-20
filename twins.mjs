/* Finds photos that are the same picture more than once. A rough sketch of each photo finds likely pairs, then the two are
   compared closely. Every extra has been compared with the copy that stays. Nothing is deleted here. */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFile, writeFile, rename } from 'node:fs/promises';

const SAME = { worst: 7, mean: 2, spread: 4 }; // how different two copies may be in their worst spot and overall, and how much must be in the picture at all
const breathe = () => new Promise(r => setImmediate(r));

/* The small comparing program, kept running while there is work. */
class Eye {
  constructor(tool) { this.p = spawn(tool, [], { stdio: ['pipe', 'pipe', 'ignore'] }); this.wait = []; this.p.stdin.on('error', () => {}); const end = () => { this.dead = true; for (const w of this.wait.splice(0)) w({}); }; this.p.on('error', end); this.p.on('close', end); createInterface({ input: this.p.stdout }).on('line', l => { let v = {}; try { v = JSON.parse(l); } catch { /* counted as no answer */ } this.wait.shift()?.(v); }); }
  ask(o) { return this.dead ? Promise.resolve({}) : new Promise(r => { this.wait.push(r); this.p.stdin.write(JSON.stringify(o) + '\n'); }); }
  close() { this.p.stdin.end(); }
}

export class Twins {
  constructor({ ask, file, tool }) { Object.assign(this, { ask, file, tool, marks: null, busy: null, done: 0, total: 0, groups: null, error: '', lost: new Set() }); }
  async all(more = {}) { return (await this.ask('find', { kind: 'photo', limit: 100000, ...more }, 120000)).photos; }
  picture(id, size) { return this.ask('picture', { of: id, size }, 60000).then(r => r.jpeg, () => null); }
  /* Looks at photos it has not seen before, then pairs them up. */
  look() { return this.busy ||= this.run().then(() => { this.error = ''; }, e => { this.error = e.message; console.error('twins:', e.message); }).finally(() => { this.busy = null; }); }
  async run() {
    if (!this.marks) { try { this.marks = JSON.parse(await readFile(this.file, 'utf8')); } catch { this.marks = {}; } }
    const l = await this.all(), ids = new Set(l.map(p => p.id)), fresh = l.filter(p => !this.marks[p.id]); let gone = 0; for (const id of Object.keys(this.marks)) if (!ids.has(id)) { delete this.marks[id]; gone++; }
    this.total = l.length; this.done = l.length - fresh.length; if (!fresh.length && !gone && this.groups) return;
    const eye = new Eye(this.tool);
    try {
      let n = 0; const work = async () => { while (n < fresh.length) { const p = fresh[n++], j = await this.picture(p.id, 240), s = j && (await eye.ask({ one: j })).sketch; if (s) this.marks[p.id] = s; this.done++; if (this.done % 500 === 0) await this.save(); } };
      await Promise.all([work(), work(), work(), work()]); await this.save();
      const fav = new Set((await this.all({ fav: true })).map(p => p.id)); this.groups = await this.pair(l, fav, eye); this.drop([...this.lost]); this.lost.clear();
    } finally { eye.close(); }
  }
  async save() { await writeFile(this.file + '.tmp', JSON.stringify(this.marks), { mode: 0o600 }); await rename(this.file + '.tmp', this.file); }
  /* Two pages of homework or two screens can look alike when small, so likely pairs get a much closer look. Anything doubtful is left out. */
  async sure(a, b, eye) { const x = await this.picture(a.id, 1600), y = x && await this.picture(b.id, 1600); if (!y) return false; const r = await eye.ask({ close: 1, a: x, b: y }), same = a.w === b.w && a.h === b.h; return r.worst <= (same ? 7 : 10) && r.detail >= .9; }
  async pair(l, fav, eye) {
    // The copy that stays: a favorite first, then the largest, then the oldest. Favorites are never offered for deleting.
    const c = l.filter(p => this.marks[p.id]).map(p => { const s = Buffer.from(this.marks[p.id], 'base64'); let m = 0; for (const v of s) m += v; return { ...p, s, m: m / s.length, shape: p.w / p.h, fav: fav.has(p.id) }; }).sort((a, b) => b.fav - a.fav || b.w * b.h - a.w * a.h || a.at - b.at);
    const by = new Map(); for (const p of c) { const k = Math.round(p.m / 3); (by.get(k) || by.set(k, []).get(k)).push(p); }
    const used = new Set(), out = []; let n = 0;
    for (const a of c) {
      if (++n % 50 === 0) await breathe(); if (used.has(a.id)) continue; const k = Math.round(a.m / 3), near = []; let big = null;
      for (const q of [k - 1, k, k + 1]) for (const b of by.get(q) || []) { if (b === a || b.fav || used.has(b.id) || Math.abs(a.shape / b.shape - 1) > .02) continue; let sum = 0, ok = true; for (let i = 0; i < 256; i++) { const d = Math.abs(a.s[i] - b.s[i]); sum += d; if (d > 12 || sum > 640) { ok = false; break; } } if (ok) near.push(b); }
      const extra = []; for (const b of near) { big ||= await this.picture(a.id, 640); const j = big && await this.picture(b.id, 640); if (!j) continue; const r = await eye.ask({ a: big, b: j }); if (r.worst <= SAME.worst && r.mean <= SAME.mean && r.spread >= SAME.spread && await this.sure(a, b, eye)) extra.push(b); }
      if (extra.length) { used.add(a.id); for (const b of extra) used.add(b.id); const bare = ({ s, m, shape, fav, ...p }) => p; out.push({ keep: bare(a), extra: extra.map(bare) }); }
    }
    return out.sort((a, b) => b.keep.at - a.keep.at);
  }
  /* The next batch, each kept copy followed by its extras. */
  next(most, only, seen = new Set()) {
    const g = (this.groups || []).map(x => ({ ...x, extra: x.extra.filter(p => (!only || only.has(p.id)) && !seen.has(p.id)) })).filter(x => x.extra.length), total = g.reduce((n, x) => n + x.extra.length, 0), photos = []; let n = 0;
    for (const x of g) { if (n >= most) break; const e = x.extra.slice(0, most - n); n += e.length; photos.push({ ...x.keep, keep: true }, ...e.map(p => ({ ...p, twin: true }))); } return { photos, total };
  }
  /* Which of these are still safe to delete: the copy that stays is still in the library, and this one is not a favorite. */
  async still(ids) { const all = new Set((await this.all()).map(p => p.id)), fav = new Set((await this.all({ fav: true })).map(p => p.id)), s = new Set(ids); return (this.groups || []).filter(g => all.has(g.keep.id) && !s.has(g.keep.id)).flatMap(g => g.extra.map(p => p.id)).filter(id => s.has(id) && all.has(id) && !fav.has(id)); }
  drop(ids) { const s = new Set(ids); if (this.busy) for (const id of ids) this.lost.add(id); if (this.groups) this.groups = this.groups.filter(g => !s.has(g.keep.id)).map(g => ({ ...g, extra: g.extra.filter(p => !s.has(p.id)) })).filter(g => g.extra.length); }
}

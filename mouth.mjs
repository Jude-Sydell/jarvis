/* Says lines out loud on this Mac through a small player of its own (mac/mouth), so his voice never depends on a web page being allowed to make sound. */
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { writeFile, rm, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pace } from './pace.mjs';

/* How loud the line is, 30 times a second, so the globe and the tab can move with it. */
export function shape(wav, fps = 30) {
  let at = 12, rate = 24000; for (let id; at + 8 < wav.length && (id = wav.toString('latin1', at, at + 4)) !== 'data';) { if (id === 'fmt ') rate = wav.readUInt32LE(at + 12); const l = wav.readUInt32LE(at + 4); at += 8 + l + (l & 1); } at += 8;
  const n = Math.floor((wav.length - at) / 2), step = Math.round(rate / fps), env = [];
  for (let i = 0; i < n; i += step) { let e = 0, k = 0; for (let j = i; j < Math.min(n, i + step); j += 4, k++) { const v = wav.readInt16LE(at + j * 2) / 32768; e += v * v; } env.push(Math.round(Math.min(1, Math.sqrt(e / Math.max(1, k)) * 5.5) * 100) / 100); }
  return { env, seconds: n / rate };
}
export class Mouth {
  constructor(root, { speaker, settings, spare, patience = 5500, log = console.error }) { Object.assign(this, { bin: path.join(root, 'mac/mouth/mouth'), dir: process.env.JARVIS_DATA || path.join(root, 'data'), speaker, settings, patience, log, slow: 0, spare: spare || (t => this.builtIn(t)) }); this.made = new Map(); this.now = null; this.run = 0; }
  async make(text) {
    const { rate, fit = t => t } = this.settings(); text = fit(String(text)).slice(0, 600); const own = this.speaker.say(text); own.catch(() => {}); let t;
    // Never a long silence: if his own voice is not ready in time, the Mac's British one says this line, and the next few while his catches up.
    const wav = pace(await Promise.race([own, new Promise((_, no) => { t = setTimeout(() => no(new Error('slow')), Date.now() < this.slow ? 1200 : this.speaker.loaded ? this.patience * 1.5 : this.patience); })]).catch(e => { if (!e.waiting) { this.slow = Date.now() + 15000; this.log(`mouth: backup voice (${e.message})`); } return this.spare(text); }).finally(() => clearTimeout(t)), rate), id = randomUUID(), s = shape(wav); this.made.set(id, { wav, s }); while (this.made.size > 40) this.made.delete(this.made.keys().next().value);
    return { id, ...s };
  }
  /* Resolves once the line has been heard to the end. Tries again if the output changed halfway, for example when headphones are pulled out. */
  async play(id) {
    const m = this.made.get(id); if (!m) throw Object.assign(new Error('Jarvis lost that line.'), { status: 410 }); this.made.delete(id); const run = ++this.run; this.now?.kill('SIGTERM');
    const file = path.join(this.dir, `line-${id}.wav`); await writeFile(file, m.wav, { mode: 0o600 });
    try { for (let go = 0; go < 3; go++) { const r = await this.once(file); if (run !== this.run || !r.code) return { ok: run === this.run, ...r.info }; this.log(`mouth: ${r.info.error || r.code}`); } throw new Error('Jarvis could not reach the speakers.'); }
    finally { rm(file, { force: true }).catch(() => {}); }
  }
  once(file) { return new Promise(ok => {
    const { floor = .3, device = '' } = this.settings(), k = this.now = spawn(this.bin, ['play', file, String(floor), device], { stdio: ['ignore', 'pipe', 'ignore'] }); let info = {}, buf = '';
    k.stdout.on('data', d => { buf += d; for (const l of buf.split('\n').slice(0, -1)) try { info = { ...info, ...JSON.parse(l) }; } catch {} buf = buf.slice(buf.lastIndexOf('\n') + 1); });
    const end = code => { if (this.now === k) this.now = null; ok({ code, info }); }; k.on('error', e => { info.error = e.message; end(9); }); k.on('close', c => end(c ?? 0));
  }); }
  async builtIn(text) { const f = path.join(this.dir, `line-${randomUUID()}.wav`); try { await new Promise((ok, no) => { const k = execFile('/usr/bin/say', ['-v', 'Daniel', '-o', f, '--data-format=LEI16@24000', '-f', '-'], { timeout: 15000 }, e => (e ? no(e) : ok())); k.stdin.end(text); }); return await readFile(f); } finally { rm(f, { force: true }).catch(() => {}); } }
  hush() { this.run++; this.now?.kill('SIGTERM'); }
  outputs() { return new Promise((ok, no) => execFile(this.bin, ['list'], { timeout: 5000 }, (e, out) => { try { e ? no(e) : ok(JSON.parse(out).outputs); } catch (x) { no(x); } })); }
}

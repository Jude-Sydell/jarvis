/* The first run: the few steps on the welcome page, and the two big downloads (his brain through Ollama, his voice from Hugging Face),
   made in the background while the rest of Jarvis already works. Both pick up where they left off after a restart or a lost connection.
   A Mac that was already set up is left exactly as it is. */
import path from 'node:path';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const MODEL = 'qwen3.5:9b', MODEL_SIZE = 7639229431; // shown until Ollama says how big its own copy is
/* The voice, at fixed versions, so what arrives is what was tested: where it goes in data/voice, where it comes from, size, sha256. Smallest first. */
const T = '/ResembleAI/chatterbox-turbo-ONNX/resolve/d21799bd0354adb85e348b8a0442a8405110a2cf/', K = '/kyutai/tts-voices/resolve/323332d33f997de8394f24a193e1a76df720e01a/vctk/';
export const FILES = [
  ['turbo/tokenizer_config.json', T + 'tokenizer_config.json', 414, '0d637373c70a54c3c7202c0c12b40ff4f346c329960283f5a88031717d73c66f'],
  ['turbo/config.json', T + 'config.json', 1188, '6b52ed838c3bc347ef519659d82fbd35b9ee805fc7a6da92fc46bc58dfa08770'],
  ['turbo/embed_tokens_q4.onnx', T + 'onnx/embed_tokens_q4.onnx', 2844, 'fd6ba1d22902e8f539d3dd6d7c1c44b98ebb4c84ebbb5e47fcb826ddcf667561'],
  ['turbo/language_model_q4.onnx', T + 'onnx/language_model_q4.onnx', 274572, 'b39d03d3f8b943b9e60c6fce3fb41191dbc1df4589f913291db1e214eef669b1'],
  ['clips/p254.wav', K + 'p254_023_enhanced.wav', 639272, '6b681a429198f16e378d53bccb08d06939da7b00144a7696111d4f8f76be7756'],
  ['clips/p287.wav', K + 'p287_023_enhanced.wav', 718024, '499d863c806fa58c3a38662a7cd78232dd446d67aaf6f4edd64a400ce2b478a4'],
  ['clips/p256.wav', K + 'p256_023_enhanced.wav', 794920, 'f9518f910a7596ae0537fabd7923a1916f99eb84532df5aa44051c170a4f71d0'],
  ['turbo/speech_encoder_q4.onnx', T + 'onnx/speech_encoder_q4.onnx', 1200346, '37956c20b67bed85a0da4bc83509d67b5969a1b257d1c546516a5236a17ad71e'],
  ['turbo/conditional_decoder_q4.onnx', T + 'onnx/conditional_decoder_q4.onnx', 2179022, 'dccb7a6cea3472dc7f7d070eeb70ade18e6327fb4ec61a3d62cf211bfed90ea2'],
  ['turbo/tokenizer.json', T + 'tokenizer.json', 3562272, '3f04e34bea22f9144d1a19151154095bc9ce0430bf421304f5797e716288a906'],
  ['turbo/embed_tokens_q4.onnx_data', T + 'onnx/embed_tokens_q4.onnx_data', 37286384, 'f54a51e234b509b64c3a03bb79e1149fba7e2eba6c2d9c222f18883379e1f5d8'],
  ['turbo/language_model_q4.onnx_data', T + 'onnx/language_model_q4.onnx_data', 204456572, '2c029dc0acf48752473d8c74c72b5ceaaad76b9886fe106eaf2022142d5b5d5e'],
  ['turbo/speech_encoder_q4.onnx_data', T + 'onnx/speech_encoder_q4.onnx_data', 229560112, '58956db217c6443e49c91bdd54d7cf76b4a243f225c748b7bf746459fc27bc7d'],
  ['turbo/conditional_decoder_q4.onnx_data', T + 'onnx/conditional_decoder_q4.onnx_data', 246397384, 'b5c5317e0b79a1a19dd3d5e2b2091ea06b15716716ab801a54eaeb906c6971ec']
].map(([to, from, size, sha]) => ({ to, from, size, sha }));

/* ---------- the questions ---------- */
const bad = m => Object.assign(new Error(m), { status: 400 });
const site = (v, what, like) => {
  if (!v) return ''; let u; try { u = new URL(v.includes('://') ? v : 'https://' + v); } catch {}
  if (!u || !/^https?:$/.test(u.protocol) || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/i.test(u.hostname)) throw bad(`That ${what} address doesn’t look right. It should look like ${like}.`);
  u.protocol = 'https:'; return u.origin;
};
/* What was typed, tidied. Only what was sent is in the answer, and an empty one clears it. */
export function clean(b) {
  const out = {}, said = Object.fromEntries(['name', 'schoology', 'campus', 'district'].filter(k => b[k] != null).map(k => { if (typeof b[k] !== 'string' || b[k].length > 500) throw bad('Unreadable request'); return [k, b[k].replace(/[\p{Cc}\s]+/gu, ' ').trim()]; }));
  if ('name' in said) out.name = said.name.slice(0, 80);
  if ('schoology' in said) out.schoology = site(said.schoology, 'Schoology', 'https://yourschool.schoology.com');
  if ('campus' in said) out.campus = site(said.campus, 'Infinite Campus', 'https://yourdistrict.infinitecampus.org');
  // People paste the whole sign-in address, which ends in the district code.
  const code = v => v?.match(/\/portal\/\w+\/([\w.-]+?)(?:\.jsp)?(?:[?#].*)?$/)?.[1], d = code(said.district) || said.district?.replace(/\.jsp$/i, '') || code(said.campus);
  if (d) { if (!/^[\w.-]{1,60}$/.test(d)) throw bad('That district code doesn’t look right. It is the one word after /portal/students/ in the sign-in address.'); out.district = d; } else if ('district' in said) out.district = '';
  return out;
}

/* ---------- the downloads ---------- */
const size = f => stat(f).then(s => s.size, () => 0), oops = (m, more) => Object.assign(new Error(m), more);
const shaOf = async f => { const h = createHash('sha256'); await pipeline(createReadStream(f), h); return h.digest('hex'); };
/* Anything already chosen or connected means this Mac was set up before. */
const used = c => !!(c.name || Object.values(c.sites || {}).some(Boolean) || c.mail || c.calendar?.length || c.school?.length || c.mac || c.photos || c.password || c.voice || c.look);
/* What went wrong, in a sentence a person can use. The slow ones won't fix themselves in a minute. */
function plain(e, what, need) {
  const m = `${e.code || ''} ${e.cause?.code || ''} ${e.message} ${e.cause?.message || ''}`;
  if (/ENOSPC|EDQUOT|no space left|disk (is )?full|not enough space/i.test(m)) return { slow: true, say: `There isn’t enough free space on this Mac for my ${what}. It needs about ${need}. Free some up, then try again.` };
  if (/newer version of ollama/i.test(m)) return { slow: true, say: 'Ollama on this Mac is too old for my brain. Update it from ollama.com, then try again.' };
  if (/EACCES|EPERM|EROFS|permission denied/i.test(m)) return { slow: true, say: `This Mac didn’t let me save my ${what}. Check that your disk isn’t locked, then try again.` };
  if (e.damaged) return { slow: false, say: `Part of my ${what} arrived damaged, so I’m getting it again.` };
  if (/fetch failed|ENOTFOUND|EAI_AGAIN|ECONN|ENET|EHOST|ETIMEDOUT|no such host|dial tcp|i\/o timeout|network is (down|unreachable)|connection re|lookup |stalled/i.test(m)) return { slow: false, say: 'I can’t reach the internet right now. I’ll carry on as soon as it’s back.' };
  return { slow: false, say: `My ${what} stopped downloading partway. I’ll keep trying.` };
}

export class FirstRun {
  /* dir: data/voice. model: () => the local model in use, '' for Claude. landed: the brain arrived. voiced: the voice arrived. sites: the school addresses changed.
     The rest is for tests: other addresses, other files, shorter waits (pace) and a disk that fills up (sink). */
  constructor({ dir, config, save, model = () => MODEL, landed = () => {}, voiced = () => {}, sites = () => {}, ollama = 'http://127.0.0.1:11434', hub = process.env.JARVIS_HUB || 'https://huggingface.co', files = FILES, log = m => console.error('setup:', m), pace = 1, sink = createWriteStream }) {
    Object.assign(this, { dir, config, save, model, landed, voiced, sites, ollama, hub, files, log, pace, sink }); this.naps = new Set(); this.told = {};
    const all = files.reduce((n, f) => n + f.size, 0); this.brain = { state: 'ready', done: MODEL_SIZE, total: MODEL_SIZE }; this.voice = { state: 'ready', done: all, total: all };
  }
  status() {
    const { name = '', sites = {}, setup } = this.config, { schoology = '', campus = '', district = '' } = sites;
    return { first: !!setup?.fresh && !setup.welcomed, name, sites: { schoology, campus, district }, brain: { ...this.brain }, voice: { ...this.voice } };
  }
  async answer(b) {
    const { name, ...s } = clean(b), c = this.config; if (name != null) c.name = name;
    if (Object.keys(s).length) { c.sites = { ...c.sites, ...s }; this.sites(c.sites); }
    await (b.more ? this.save() : this.note({ welcomed: Date.now() })); return this.status(); // more: there are steps to come, so a closed window starts the welcome again
  }
  note(v) { this.config.setup = { ...this.config.setup, ...v }; return this.save(); }
  /* For his own notes. A disk that is full must not keep him from starting. */
  jot(v) { return this.note(v).catch(e => { if (this.told.save !== e.code) this.log(`the settings could not be saved (${this.told.save = e.code})`); }); }

  /* What is missing, from this Mac's own disk alone. "fresh" is kept in the settings, so a download cut short by a restart goes on even once there is a name. */
  async look() {
    const c = this.config; this.old = !c.setup?.fresh && used(c); if (this.old) return;
    const have = (await Promise.all(this.files.map(f => size(path.join(this.dir, f.to))))).every(Boolean);
    if (!have) { this.set('voice', 'waiting'); await this.count(); }
    if (this.model() === MODEL && !c.setup?.brain && !(have && !c.setup?.fresh)) { this.set('brain', 'waiting'); this.brain.done = c.setup?.got || 0; } // with the voice here and no mark, it was set up by hand; Ollama is still asked, quietly
    if (!have && !c.setup?.fresh) await this.jot({ fresh: Date.now() });
  }
  /* The voice goes first: it is a tenth of the size, and the brain would take the whole connection. */
  run() { if (this.old) return Promise.resolve(); let go; const turn = new Promise(ok => { go = ok; }); return Promise.all([this.getVoice(go), this.getBrain(turn)]); }
  /* Try again now, instead of at the end of the wait. */
  retry() { for (const k of ['brain', 'voice']) if (this[k].state === 'error') this.set(k, 'waiting'); for (const wake of [...this.naps]) wake(); return this.status(); }

  set(k, state, error, why) { const p = this[k]; p.state = state; if (!error) { delete p.error; return; } p.error = error; if (this.told[k] !== error) this.log(`${k}: ${this.told[k] = error} (${why})`); } // the same trouble is logged once, not at every try
  nap(ms, early) { return new Promise(ok => { const wake = () => { clearTimeout(t); this.naps.delete(wake); ok(); }, t = setTimeout(wake, ms * this.pace); this.naps.add(wake); early?.then(wake); }); }
  /* Tries until it works, waiting longer each time, and from the start again whenever something did arrive. */
  async keepAt(k, what, need, step, failed = () => {}) {
    for (let n = 0, broken = 0; ;) {
      const was = this[k].done;
      try { return await step(); } catch (e) {
        const p = plain(e, what, need); if (this[k].done > was) n = 0; broken = e.damaged ? broken + 1 : 0; this.set(k, 'error', p.say, e.cause?.message || e.message); failed();
        await this.nap(p.slow || broken > 2 ? 10 * 6e4 : Math.min(6e4, 3000 * 2 ** n++));
      }
    }
  }

  /* ---------- voice ---------- */
  async count() { let n = 0; for (const f of this.files) { const at = path.join(this.dir, f.to); n += await size(at) ? f.size : Math.min(f.size, await size(at + '.part')); } this.voice.done = n; }
  async getVoice(done) {
    if (this.voice.state !== 'ready') { await this.keepAt('voice', 'voice', '1 GB', async () => { for (const f of this.files) if (!await size(path.join(this.dir, f.to))) await this.getFile(f); }, done); this.set('voice', 'ready'); this.voice.done = this.voice.total; this.voiced(); }
    done();
  }
  async getFile(f) {
    const file = path.join(this.dir, f.to), part = file + '.part'; await mkdir(path.dirname(file), { recursive: true, mode: 0o700 }); let at = await size(part);
    if (at > f.size) { await rm(part, { force: true }); at = 0; }
    if (at < f.size) {
      const stop = new AbortController(); let idle; const alive = () => { clearTimeout(idle); idle = setTimeout(() => stop.abort(oops('stalled')), 45000); };
      try {
        alive(); const r = await fetch(this.hub + f.from, { headers: { 'accept-encoding': 'identity', ...(at ? { range: `bytes=${at}-` } : {}) }, signal: stop.signal });
        if (!r.ok) { if (r.status === 416) await rm(part, { force: true }); throw oops(`the voice server said ${r.status}`); }
        const on = r.status === 206 && r.headers.get('content-range')?.startsWith(`bytes ${at}-`); if (r.status === 206 && !on) throw oops('the wrong piece came back'); if (!on) at = 0; // the server started over, so we do too
        const says = r.headers.get('content-length'); if (says != null && at + +says !== f.size) { stop.abort(); throw oops(`${f.to} is the wrong size`, { damaged: true }); }
        await this.count(); const before = this.voice.done - Math.min(f.size, await size(part)), me = this; this.set('voice', 'downloading'); this.voice.done = before + at;
        await pipeline(Readable.fromWeb(r.body), async function* (src) { for await (const c of src) { alive(); at += c.length; if (at > f.size) throw oops(`${f.to} is too long`, { damaged: true }); me.voice.done = before + at; yield c; } }, this.sink(part, { flags: on ? 'a' : 'w', mode: 0o600 }));
      } catch (e) { if (e.damaged) await rm(part, { force: true }); throw stop.signal.reason?.message === 'stalled' ? stop.signal.reason : e; } finally { clearTimeout(idle); await this.count(); }
    }
    if (await size(part) !== f.size) throw oops(`${f.to} was cut off`);
    if (await shaOf(part) !== f.sha) { await rm(part, { force: true }); await this.count(); throw oops(`${f.to} did not match`, { damaged: true }); }
    await rename(part, file);
  }

  /* ---------- brain ---------- */
  /* true or false, or null while Ollama is not answering. */
  async there() { try { const r = await fetch(`${this.ollama}/api/tags`, { signal: AbortSignal.timeout(3000) }); return r.ok ? !!(await r.json()).models?.some(m => m.name === MODEL || m.model === MODEL) : null; } catch { return null; } }
  async getBrain(turn) {
    if (this.model() !== MODEL) return; let asked = false;
    await this.keepAt('brain', 'brain', '8 GB', async () => {
      let there; for (let n = 0; (there = await this.there()) === null; n++) { if (this.brain.state !== 'ready') n < 20 ? this.set('brain', 'waiting') : this.set('brain', 'error', 'Ollama, which runs my brain, isn’t answering. Open it, or restart this Mac, and I’ll carry on.', 'no answer'); await this.nap(Math.min(30000, 2000 + 500 * n)); } // it starts at the same moment as Jarvis
      if (there) return;
      if (this.brain.state === 'ready') this.brain.done = 0; this.set('brain', 'waiting'); if (!this.config.setup?.fresh) await this.jot({ fresh: Date.now() });
      if (!asked) { asked = true; await this.nap(5 * 6e4, turn); }
      await this.pull(); if (!await this.there()) throw oops('Ollama finished but does not have it');
    });
    const was = this.brain.state; this.set('brain', 'ready'); this.brain.done = this.brain.total; if (this.config.setup?.fresh && !this.config.setup.brain) { delete this.config.setup.got; await this.jot({ brain: true }); } if (was !== 'ready') this.landed();
  }
  /* Ollama reports each piece on its own; what a person wants to know is the whole. */
  async pull() {
    const r = await fetch(`${this.ollama}/api/pull`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: MODEL, stream: true }) });
    if (!r.ok) throw oops((await r.json().catch(() => ({}))).error || `Ollama said ${r.status}`);
    const pieces = new Map(); let buf = '', ok = false;
    const line = l => {
      if (!l.trim()) return; const m = JSON.parse(l); if (m.error) throw oops(m.error); if (m.status === 'success') ok = true; if (!m.digest || !m.total) return;
      pieces.set(m.digest, { total: m.total, done: m.completed || 0 }); let total = 0, done = 0; for (const p of pieces.values()) { total += p.total; done += p.done; }
      this.brain.total = total > 5e9 ? total : Math.max(MODEL_SIZE, total); this.brain.done = Math.min(this.brain.total, Math.max(this.brain.done, done)); // after a break Ollama counts what it has again from the bottom, so the line waits for it
      if (this.brain.done - (this.config.setup?.got || 0) > 2e8) this.jot({ got: this.brain.done }); if (this.brain.state !== 'downloading') this.set('brain', 'downloading');
    };
    const words = new TextDecoder(); for await (const c of r.body) { buf += words.decode(c, { stream: true }); const l = buf.split('\n'); buf = l.pop(); l.forEach(line); } line(buf);
    if (!ok) throw oops('Ollama stopped partway');
  }

  /* What he says when something needs the brain and it isn't here yet. Empty once it is. */
  line() {
    const { state, done, total, error } = this.brain, can = 'I can already do your calendar and reminders.'; if (state === 'ready') return '';
    return state === 'error' ? `My brain hasn’t finished downloading yet, sir. ${error} ${can}` : done ? `Still downloading my brain, sir. ${Math.min(99, Math.floor(done / total * 100))} percent done. ${can}` : `My brain’s download is just getting started, sir. ${can}`;
  }
}

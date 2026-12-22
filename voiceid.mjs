/* Knows your voice. A few "Hey Jarvis" clips become a voiceprint, kept in data/voiceprint.json on this Mac, and each
   time his name is heard the clip is checked against it, so the TV or someone else in the room can't wake him.
   The model (WeSpeaker ResNet34, trained on VoxCeleb, Apache-2.0) is a 26 MB file that runs on this Mac through
   onnxruntime. It is fetched once from Hugging Face into data/voiceid. No audio is saved or sent anywhere. */
import { readFile, writeFile, rm, rename, mkdir, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const NEED = 5; // five clips average out how far you are from the mic
/* The same voice scores .42 to .49 through another mic (AirPods, say) than the one it was learned on, and .5 to .8 on that one. 43 made-up voices saying his name reached .30 at most.
   Between NEAR and BAR it takes a second try soon after, which you make anyway when he does not answer. */
const BAR = .4, NEAR = .34, AGAIN = 20e3;
const MODEL = { url: 'https://huggingface.co/Wespeaker/wespeaker-voxceleb-resnet34/resolve/main/voxceleb_resnet34.onnx', file: 'wespeaker/voxceleb_resnet34.onnx', sha: '9fea6516d7ad6bf0a76c7689f5a49b65d330fad6dde96c91bb4435ffbfe056a1' };
const unit = v => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return v.map(x => x / s); };
const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/* 16 kHz 16-bit mono PCM in; the loud part out, so silence before and after doesn't count. */
export function voiced(pcm) {
  const n = Math.floor(pcm.length / 2), f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = pcm.readInt16LE(i * 2) / 32768;
  const win = 320, e = []; for (let i = 0; i + win <= n; i += win) { let s = 0; for (let j = i; j < i + win; j++) s += f[j] * f[j]; e.push(Math.sqrt(s / win)); }
  const peak = Math.max(0, ...e), on = e.map(x => x > peak * .12), a = on.indexOf(true), b = on.lastIndexOf(true);
  if (a < 0 || peak < .003) return new Float32Array(0);
  return f.subarray(Math.max(0, (a - 5) * win), Math.min(n, (b + 6) * win));
}

/* Kaldi-style log-mel fbank, what the model was trained on: 25 ms frames every 10 ms, povey window, 80 bins, mean taken off each bin. */
const N = 512, L = 400, HOP = 160, BINS = 80, mel = f => 1127 * Math.log(1 + f / 700);
const WIN = Float32Array.from({ length: L }, (_, i) => Math.pow(.5 - .5 * Math.cos(2 * Math.PI * i / (L - 1)), .85));
const BANK = (() => { const lo = mel(20), d = (mel(8000) - lo) / (BINS + 1), out = []; for (let b = 0; b < BINS; b++) { const l = lo + b * d, c = l + d, r = c + d, w = new Float32Array(N / 2); let s = -1, e = -1; for (let i = 0; i < N / 2; i++) { const m = mel(i * 16000 / N); if (m > l && m < r) { w[i] = m <= c ? (m - l) / (c - l) : (r - m) / (r - c); if (s < 0) s = i; e = i; } } out.push({ w, s, e }); } return out; })();
const REV = Uint16Array.from({ length: N }, (_, i) => { let y = 0; for (let b = 0, x = i; b < 9; b++, x >>= 1) y = (y << 1) | (x & 1); return y; });
const COS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), SIN = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N));
function fft(re, im) {
  for (let i = 0; i < N; i++) { const j = REV[i]; if (j > i) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let size = 2; size <= N; size <<= 1) { const half = size >> 1, step = N / size; for (let i = 0; i < N; i += size) for (let k = 0; k < half; k++) { const c = COS[k * step], s = SIN[k * step], a = i + k, b = a + half, tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
}
export function fbank(f) {
  const T = f.length < L ? 0 : 1 + Math.floor((f.length - L) / HOP), out = new Float32Array(T * BINS), re = new Float64Array(N), im = new Float64Array(N);
  for (let t = 0; t < T; t++) {
    re.fill(0); im.fill(0); let mean = 0; for (let i = 0; i < L; i++) mean += f[t * HOP + i] * 32768; mean /= L;
    for (let i = 0; i < L; i++) re[i] = f[t * HOP + i] * 32768 - mean;
    for (let i = L - 1; i > 0; i--) re[i] -= .97 * re[i - 1]; re[0] -= .97 * re[0];
    for (let i = 0; i < L; i++) re[i] *= WIN[i];
    fft(re, im);
    for (let b = 0; b < BINS; b++) { const { w, s, e } = BANK[b]; let x = 0; for (let i = s; i <= e; i++) x += w[i] * (re[i] * re[i] + im[i] * im[i]); out[t * BINS + b] = Math.log(Math.max(x, 1.1920929e-7)); }
  }
  for (let b = 0; b < BINS; b++) { let m = 0; for (let t = 0; t < T; t++) m += out[t * BINS + b]; m /= T || 1; for (let t = 0; t < T; t++) out[t * BINS + b] -= m; }
  return { data: out, frames: T };
}

export class VoiceId {
  /* net, for tests: an async function from 16 kHz float samples to an embedding, in place of the model. */
  constructor(file, cache, { net, log = m => console.error('voiceid:', m) } = {}) { this.file = file; this.cache = cache; this.net = net; this.log = log; this.print = null; this.learning = null; this.bar = BAR; }
  async load() { try { const j = JSON.parse(await readFile(this.file, 'utf8')); if (j.model !== MODEL.file) return this; this.print = j.print; this.phrase = j.phrase || 'hey jarvis'; } catch {} return this; }
  get has() { return !!this.print; }
  /* A voice sounds different saying other words, so a voiceprint only counts for the phrase it was learned on. */
  knows(phrase) { return this.has && this.phrase === String(phrase).toLowerCase(); }
  model() {
    if (this.net) return Promise.resolve(this.net);
    return this.m ||= (async () => {
      const ort = await import('onnxruntime-node'), file = path.join(this.cache, MODEL.file);
      if (!(await access(file).then(() => true, () => false))) {
        this.log('fetching the voice model (26 MB)'); const r = await fetch(MODEL.url); if (!r.ok) throw new Error(`voice model: ${r.status}`);
        const b = Buffer.from(await r.arrayBuffer()); if (createHash('sha256').update(b).digest('hex') !== MODEL.sha) throw new Error('voice model: bad download');
        await mkdir(path.dirname(file), { recursive: true }); await writeFile(file + '.tmp', b); await rename(file + '.tmp', file);
      }
      const s = await ort.InferenceSession.create(file, { intraOpNumThreads: 2 });
      return async f => { const { data, frames } = fbank(f); const r = await s.run({ feats: new ort.Tensor('float32', data, [1, frames, BINS]) }); return Array.from(r.embs.data); };
    })().catch(e => { this.m = null; throw e; });
  }
  warm() { return this.model().then(() => this, e => { this.log(e.message); return this; }); }
  async embed(pcm) { const f = voiced(pcm); if (f.length < 16000 * .35) throw new Error('too short'); return unit(await (await this.model())(f)); }
  async score(pcm) { if (!this.print) return 1; return cos(await this.embed(pcm), this.print); }
  /* Is this score you? */
  passes(s, now = Date.now()) { const again = now - (this.near ?? -Infinity) < AGAIN; if (s >= this.bar || s >= NEAR && again) { this.near = undefined; return true; } if (s >= NEAR) this.near = now; return false; }
  start(phrase = 'Hey Jarvis') { this.words = String(phrase).toLowerCase(); this.learning = []; this.warm(); }
  /* Returns how many good clips it has so far; at NEED the voiceprint is saved and learning ends. */
  async learn(pcm) {
    const got = this.learning; if (!got) return 0; const e = await this.embed(pcm); if (this.learning !== got) return 0; got.push(e); if (got.length < NEED) return got.length;
    const avg = got[0].map((_, i) => got.reduce((s, v) => s + v[i], 0) / got.length); this.print = unit(avg); this.phrase = this.words; this.learning = null;
    await writeFile(this.file, JSON.stringify({ print: this.print, phrase: this.phrase, model: MODEL.file, made: new Date().toISOString() }), { mode: 0o600 }); return NEED;
  }
  async forget() { this.print = null; this.learning = null; await rm(this.file, { force: true }); }
}
export const NEEDED = NEED;

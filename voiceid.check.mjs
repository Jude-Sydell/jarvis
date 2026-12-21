// Silent check of the voiceprint: makes clips with several Kokoro voices (never played, only kept in memory) and compares them.
// Each voice learns from its first three lines; its other lines should score above the bar and every other voice below it.
import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { VoiceId } from './voiceid.mjs';
const root = path.dirname(fileURLToPath(import.meta.url));
const [{ env }, { KokoroTTS }] = await Promise.all([import('@huggingface/transformers'), import('kokoro-js')]); env.cacheDir = path.join(root, 'data', 'voice');
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
/* Kokoro speaks at 24 kHz; the ears send 16 kHz. Windowed-sinc resampling, so the high end doesn't fold back in. */
const resample = (x, from, to) => { const r = to / from, fc = Math.min(1, r) * .95, W = Math.ceil(12 / fc), n = Math.floor(x.length * r), y = new Float32Array(n); for (let m = 0; m < n; m++) { const t = m / r, c = Math.floor(t); let s = 0; for (let k = Math.max(0, c - W); k <= Math.min(x.length - 1, c + W); k++) { const d = t - k, a = Math.PI * fc * d; s += x[k] * fc * (d ? Math.sin(a) / a : 1) * (.5 + .5 * Math.cos(Math.PI * d / W)); } y[m] = s; } return y; };
const pcm = a => { const d = resample(a.audio, a.sampling_rate, 16000), b = Buffer.alloc(d.length * 2); for (let i = 0; i < d.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(d[i] * 32767))), i * 2); return b; };
const lines = ['Hey Jarvis.', 'Hey Jarvis, what is due this week?', 'Jarvis, add study time tomorrow.', 'Hey Jarvis, pilot mode.', 'Hey Jarvis, are you there?', 'Okay Jarvis, read my mail.'];
const v = new VoiceId(path.join(root, 'data', 'voiceprint.test.json'), path.join(root, 'data', 'voiceid'));
const voices = ['bm_george', 'bm_lewis', 'bm_daniel', 'am_adam', 'am_michael', 'am_liam', 'am_onyx', 'af_bella', 'af_heart', 'bf_emma'], E = {};
for (const who of voices) { E[who] = []; for (const l of lines) E[who].push(await v.embed(pcm(await tts.generate(l, { voice: who })))); }
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const avg = es => { const a = es[0].map((_, i) => es.reduce((s, e) => s + e[i], 0)); const n = Math.hypot(...a); return a.map(x => x / n); };
let self = 1, other = -1;
for (const who of ['bm_george', 'am_adam', 'af_bella']) {
  const p = avg(E[who].slice(0, 3)), mine = E[who].slice(3).map(e => cos(e, p)), them = voices.filter(x => x !== who).map(x => [x, Math.max(...E[x].map(e => cos(e, p)))]).sort((a, b) => b[1] - a[1]);
  self = Math.min(self, ...mine); other = Math.max(other, them[0][1]);
  console.log(`${who.padEnd(10)} own ${mine.map(x => x.toFixed(2)).join(' ')} | closest others ${them.slice(0, 3).map(([x, s]) => `${x} ${s.toFixed(2)}`).join(', ')}`);
}
console.log(`lowest own ${self.toFixed(2)}, highest other ${other.toFixed(2)}, bar ${v.bar}`);

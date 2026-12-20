/* Chatterbox Turbo (Resemble AI, MIT), run here with ONNX Runtime. A short clip sets whose voice it is; the words are then spoken in one breath. */
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import * as ort from 'onnxruntime-node';
import { AutoTokenizer, env } from '@huggingface/transformers';

const RATE = 24000, START = 6561, STOP = 6562, HUSH = 4299;
const ints = (a, dims) => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), dims);
export function wavIn(b) { // 16-bit mono or stereo, any rate, to 24 kHz
  let at = 12, rate = 0, ch = 1, bits = 16, fmt = 1; for (; at < b.length - 8;) { const id = b.toString('latin1', at, at + 4), n = b.readUInt32LE(at + 4); if (id === 'fmt ') { fmt = b.readUInt16LE(at + 8); ch = b.readUInt16LE(at + 10); rate = b.readUInt32LE(at + 12); bits = b.readUInt16LE(at + 22); } if (id === 'data') { at += 8; const step = ch * bits / 8, len = Math.floor(Math.min(n, b.length - at) / step), x = new Float32Array(len); for (let i = 0; i < len; i++) x[i] = fmt === 3 ? b.readFloatLE(at + i * step) : b.readInt16LE(at + i * step) / 32768; const r = rate / RATE, out = new Float32Array(Math.floor(len / r)); for (let i = 0; i < out.length; i++) { const p = i * r, k = Math.floor(p); if (r > 1.01) { let s = 0, w = 0; for (let j = Math.ceil(p - r * 4); j <= p + r * 4; j++) if (j >= 0 && j < len) { const d = (j - p) / r, g = d ? Math.sin(Math.PI * d) / (Math.PI * d) * (.5 + .5 * Math.cos(Math.PI * d / 4)) : 1; s += x[j] * g; w += g; } out[i] = s / w; } else out[i] = x[k] + ((x[k + 1] ?? x[k]) - x[k]) * (p - k); } return out; } at += 8 + n + (n & 1); }
  throw new Error('Unreadable clip');
}
export function wavOut(x) { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2); return b; }

/* Cut the silence off both ends, leaving a breath, and fade the edges so nothing clicks. */
export function trim(x, before = .02, after = .2) { const w = 240, loud = i => { let e = 0; for (let j = i; j < i + w; j++) e += x[j] ** 2; return Math.sqrt(e / w) > .006; }; let a = 0, b = x.length - w; while (a < b && !loud(a)) a += w; while (b > a && !loud(b)) b -= w; const y = x.slice(Math.max(0, a - before * RATE), Math.min(x.length, b + w + after * RATE)), f = 240; for (let i = 0; i < f && i < y.length; i++) { y[i] *= i / f; y[y.length - 1 - i] *= i / f; } return y; }
/* No pause longer than a natural one. */
export function tighten(x, most = .34) { const w = 240, keep = Math.round(most * RATE / w), out = []; let run = 0; for (let i = 0; i < x.length; i += w) { let e = 0; const b = x.subarray(i, i + w); for (const v of b) e += v * v; run = Math.sqrt(e / w) < .006 ? run + 1 : 0; if (run <= keep) out.push(b); } const y = new Float32Array(out.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of out) { y.set(b, at); at += b.length; } return y; }
/* The same loudness every time, never clipped. */
const level = x => { let e = 0, n = 0, p = 0; for (const v of x) { p = Math.max(p, Math.abs(v)); if (Math.abs(v) > .02) { e += v * v; n++; } } const g = Math.min(.12 / Math.sqrt(e / (n || 1)), .92 / (p || 1)); return x.map(v => v * g); };

/* The k likeliest, best first, without sorting all six thousand. */
export function best(v, k) { const cut = Float32Array.from(v).sort()[Math.max(0, v.length - k)], l = []; for (let i = 0; i < v.length; i++) if (v[i] >= cut) l.push(i); return l.sort((a, b) => v[b] - v[a]).slice(0, k); }
export class Turbo {
  static async load(dir) {
    const t = new Turbo(), open = (n, on = 'cpu') => ort.InferenceSession.create(path.join(dir, n + '_q4.onnx'), { executionProviders: [on], graphOptimizationLevel: 'all', logSeverityLevel: 3 }); env.localModelPath = path.dirname(dir) + path.sep; env.allowLocalModels = true;
    [t.tok, t.emb, t.lm, t.dec] = await Promise.all([AutoTokenizer.from_pretrained(path.basename(dir), { local_files_only: true }), open('embed_tokens'), open('language_model'), open('conditional_decoder', 'webgpu').catch(() => open('conditional_decoder'))]); t.keys = t.lm.inputNames.filter(n => n.startsWith('past_')); t.outs = t.lm.outputNames.slice(1); t.enc = () => open('speech_encoder'); t.who = new Map(); return t;
  }
  async meet(file) { // whose voice: worked out once for each clip
    if (!this.who.has(file)) { const s = await this.enc(), x = trim(wavIn(await readFile(file))).slice(0, RATE * 6.5), o = await s.run({ audio_values: new ort.Tensor('float32', x, [1, x.length]) }), [a, b, c, d] = s.outputNames.map(n => o[n]); await s.release();
      // Everything before the words is the same each time, so the speaking model reads it once.
      const n = a.dims[1], past = Object.fromEntries(this.keys.map(k => [k, new ort.Tensor('float32', new Float32Array(0), [1, 16, 0, 64])])), r = await this.lm.run({ inputs_embeds: a, attention_mask: ints(new Array(n).fill(1), [1, n]), position_ids: ints(Array.from({ length: n }, (_, i) => i), [1, n]), ...past });
      this.who.set(file, { n, past: Object.fromEntries(this.keys.map((k, j) => [k, r[this.outs[j]]])), prompt: Array.from(b.data, Number), spk: c, feat: d }); } return this.who.get(file);
  }
  async say(text, file, { temp = .7, topK = 80, penalty = 1.2, seed = 7, max = 900 } = {}) {
    const me = await this.meet(file), rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const { keys, outs } = this, said = [START]; let embeds = Object.values(await this.emb.run({ input_ids: (await this.tok(text)).input_ids }))[0], len = me.n + embeds.dims[1], pos = Array.from({ length: embeds.dims[1] }, (_, i) => me.n + i); const past = { ...me.past };
    for (let i = 0; i < max; i++) {
      const r = await this.lm.run({ inputs_embeds: embeds, attention_mask: ints(new Array(len).fill(1), [1, len]), position_ids: ints(pos, [1, pos.length]), ...past }), L = r[this.lm.outputNames[0]], v = L.dims.at(-1), lg = L.data.slice(-v);
      for (const t of new Set(said)) lg[t] = lg[t] < 0 ? lg[t] * penalty : lg[t] / penalty;
      const top = best(lg, topK), m = lg[top[0]], p = top.map(t => Math.exp((lg[t] - m) / temp)), sum = p.reduce((a, b) => a + b); let z = rnd() * sum, k = 0; while (k < p.length - 1 && (z -= p[k]) > 0) k++; const next = temp ? top[k] : top[0]; said.push(next); if (next === STOP) break;
      keys.forEach((k, j) => { past[k] = r[outs[j]]; }); embeds = Object.values(await this.emb.run({ input_ids: ints([next], [1, 1]) }))[0]; len++; pos = [len - 1];
    }
    const body = said.slice(1).filter(t => t < START), tokens = [...me.prompt, ...body, HUSH, HUSH, HUSH]; const o = await this.dec.run({ speech_tokens: ints(tokens, [1, tokens.length]), speaker_embeddings: me.spk, speaker_features: me.feat });
    return { wav: level(Float32Array.from(Object.values(o)[0].data)), tokens: body.length, ended: said.at(-1) === STOP };
  }
}

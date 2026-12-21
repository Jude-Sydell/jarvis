/* Jarvis's speaking voice, in a process of its own so the dashboard never stutters. Chatterbox Turbo first; the smaller Kokoro voice if that is missing. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { Turbo, trim, tighten, wavOut } from './turbo.mjs';

const dir = path.join(process.env.JARVIS_DATA || path.join(path.dirname(fileURLToPath(import.meta.url)), 'data'), 'voice'), clip = v => path.join(dir, 'clips', `${v}.wav`);
const kokoro = async () => { const [{ env }, { KokoroTTS }] = await Promise.all([import('@huggingface/transformers'), import('kokoro-js')]); env.cacheDir = dir; const t = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' }); return async text => (await t.generate(text, { voice: 'bm_george' })).audio; };
const turbo = Turbo.load(path.join(dir, 'turbo')).catch(e => { console.error('Voice engine:', e.message); return null; }); let spare = null;
async function make(text, voice) {
  const t = await turbo; if (t) try {
    for (let seed = 7; seed < 10; seed++) { const r = await t.say(text, clip(voice), { seed }), sec = r.wav.length / 24000; if (r.ended && sec > text.length * .032 && sec < 2.5 + text.length * .125) return r.wav; } // a take that rambles or stops short is done again
  } catch (e) { console.error('Voice engine:', e.message); }
  return (await (spare ||= kokoro()))(text);
}
/* Short lines he says over and over ("Done, sir.") are kept on disk from the second time, so they start at once, even after a restart. */
const said = path.join(dir, 'said'), times = new Map(), stock = t => t.length <= 60 && !/\d/.test(t), place = k => path.join(said, createHash('sha256').update(k).digest('hex').slice(0, 32) + '.wav');
async function keep(k, text, wav) { const n = (times.get(k) || 0) + 1; times.set(k, n); if (n !== 2 || !stock(text)) return; await mkdir(said, { recursive: true, mode: 0o700 }); if ((await readdir(said)).length < 150) await writeFile(place(k), wav, { mode: 0o600 }); }
const kept = new Map(); let line = Promise.resolve();
process.on('message', ({ id, text, voice }) => { line = line.then(async () => { try {
  if (!text) { const t = await turbo; if (t) await t.meet(clip(voice)); return process.send({ id, ready: true }); }
  const k = voice + text; let wav = kept.get(k) || (stock(text) && await readFile(place(k)).catch(() => null)); if (!wav) { wav = wavOut(tighten(trim(await make(text, voice)))); kept.set(k, wav); if (kept.size > 60) kept.delete(kept.keys().next().value); } process.send({ id, wav }); keep(k, text, wav).catch(() => {});
} catch (e) { process.send({ id, error: e.message }); } }); });
process.on('disconnect', () => process.exit());

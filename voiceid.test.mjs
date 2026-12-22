import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtemp, readFile, access, rm } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import path from 'node:path';
import { VoiceId, voiced, fbank, NEEDED } from './voiceid.mjs';
// 16 kHz 16-bit PCM: quiet, then a tone, then quiet. Never played.
const clip = (hz, s = 1, pad = .5, amp = .3) => { const n = Math.round((s + 2 * pad) * 16000), b = Buffer.alloc(n * 2), a = pad * 16000, z = a + s * 16000; for (let i = 0; i < n; i++) b.writeInt16LE(i >= a && i < z ? Math.round(amp * 32767 * Math.sin(2 * Math.PI * hz * i / 16000)) : 0, i * 2); return b; };
// Stands in for the model: the "voice" is the tone's pitch, counted from zero crossings.
const net = async f => { let z = 0; for (let i = 1; i < f.length; i++) if (f[i - 1] < 0 && f[i] >= 0) z++; const hz = z * 16000 / f.length; return [Math.cos(hz / 100), Math.sin(hz / 100)]; };
const make = async () => { const dir = await mkdtemp(path.join(tmpdir(), 'voiceid-')); return { dir, v: new VoiceId(path.join(dir, 'voiceprint.json'), dir, { net, log: () => {} }) }; };

test('keeps the voice and drops the silence around it', () => { const f = voiced(clip(200, 1, .5)); assert.ok(f.length > 16000 && f.length < 16000 * 1.3, `${f.length}`); assert.equal(voiced(clip(200, 1, .5, 0)).length, 0); assert.equal(voiced(Buffer.alloc(0)).length, 0); });
test('fbank: 100 frames a second, 80 bins, mean taken off', () => { const { data, frames } = fbank(voiced(clip(300, 1, 0))); assert.equal(frames, 98); assert.equal(data.length, 98 * 80); let m = 0; for (let t = 0; t < frames; t++) m += data[t * 80 + 10]; assert.ok(Math.abs(m / frames) < 1e-4); });
test('learns from five clips, then knows the voice and not another', async () => {
  const { dir, v } = await make(); assert.equal(v.has, false); assert.equal(await v.score(clip(600)), 1, 'with no voiceprint everyone passes');
  v.start(); assert.equal(await v.learn(clip(200)), 1); assert.equal(await v.learn(clip(205)), 2); assert.equal(await v.learn(clip(198)), 3); assert.equal(await v.learn(clip(202)), 4); assert.equal(v.has, false); assert.equal(await v.learn(clip(195)), NEEDED);
  assert.equal(v.learning, null); assert.ok(v.has); assert.ok(await v.score(clip(200)) > v.bar); assert.ok(await v.score(clip(600)) < v.bar);
  const back = await new VoiceId(v.file, dir, { net }).load(); assert.ok(back.has); assert.ok(await back.score(clip(200)) > back.bar, 'the voiceprint survives a restart');
  await v.forget(); assert.equal(v.has, false); await assert.rejects(access(v.file)); await rm(dir, { recursive: true });
});
test('a clip with no voice in it is refused, not learned', async () => { const { dir, v } = await make(); v.start(); await assert.rejects(v.learn(clip(200, .1))); assert.deepEqual(v.learning, []); await rm(dir, { recursive: true }); });
test('a voiceprint from another model is not used', async () => { const { dir, v } = await make(); v.start(); for (let i = 0; i < NEEDED; i++) await v.learn(clip(200)); const j = JSON.parse(await readFile(v.file, 'utf8')); assert.ok(j.model); const { writeFile } = await import('node:fs/promises'); await writeFile(v.file, JSON.stringify({ ...j, model: 'old' })); assert.equal((await new VoiceId(v.file, dir).load()).has, false); await rm(dir, { recursive: true }); });
test('the real model, if it is here, gives the same print for the same clip', { skip: await access(path.join(import.meta.dirname, 'data/voiceid/wespeaker/voxceleb_resnet34.onnx')).then(() => false, () => 'model not downloaded') }, async () => {
  const v = new VoiceId('/nonexistent', path.join(import.meta.dirname, 'data/voiceid')), a = await v.embed(clip(180, 1.5)), b = await v.embed(clip(180, 1.5)); assert.equal(a.length, 256); assert.ok(a.reduce((s, x, i) => s + x * b[i], 0) > .999);
});

test('your voice through another mic still counts, and a near miss counts the second time', async () => {
  const { dir, v } = await make(), { writeFile } = await import('node:fs/promises'); v.start(); for (let i = 0; i < NEEDED; i++) await v.learn(clip(200));
  await writeFile(v.file, JSON.stringify({ ...JSON.parse(await readFile(v.file, 'utf8')), bar: .5 })); const b = await new VoiceId(v.file, dir, { net }).load(); // a voiceprint saved before the bar came down
  for (const s of [.42, .43, .46, .49]) assert.ok(b.passes(s, 0), `${s}`); assert.equal(b.passes(.3, 0), false); assert.equal(b.passes(.3, 1000), false);
  assert.equal(b.passes(.36, 1000), false); assert.equal(b.passes(.36, 9000), true); assert.equal(b.passes(.36, 10000), false, 'each near miss is used once'); assert.equal(b.passes(.36, 60000), false, 'too long after'); await rm(dir, { recursive: true });
});

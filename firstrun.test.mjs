/* node --test firstrun.test.mjs   (pretend Ollama and pretend download site on this Mac, no internet) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile, stat } from 'node:fs/promises';
import { Writable } from 'node:stream';
import { FirstRun, FILES, MODEL, MODEL_SIZE, clean } from './firstrun.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 5000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(5)) if (await f()) return; assert.fail(`never happened: ${f}`); };
const BIG = Buffer.alloc(300000, 'voice'), SMALL = Buffer.from('{"a":1}'), file = (to, b) => ({ to, from: '/' + to, size: b.length, sha: createHash('sha256').update(b).digest('hex') });
const files = [file('turbo/config.json', SMALL), file('turbo/big.onnx_data', BIG)], bodies = { '/turbo/config.json': SMALL, '/turbo/big.onnx_data': BIG };
const listen = async (fn, port = 0) => { const s = http.createServer(fn); await new Promise(ok => s.listen(port, '127.0.0.1', ok)); return { s, port: s.address().port, url: `http://127.0.0.1:${s.address().port}`, stop: () => new Promise(ok => { s.close(ok); s.closeAllConnections(); }) }; };

/* A download site that understands "carry on from here", and an Ollama that has the model once a pull went well. */
async function rig(t, { config = {}, hub: odd, pull, has = false, ...more } = {}) {
  const dir = path.join(await mkdtemp(path.join(os.tmpdir(), 'firstrun-')), 'voice'), asked = [], logs = [], events = [], box = { has };
  const hub = await listen(async (q, s) => { asked.push({ url: q.url, range: q.headers.range || '' }); if (odd && await odd(q, s, asked.length)) return; const b = bodies[q.url], at = +(q.headers.range?.match(/bytes=(\d+)-/)?.[1] || 0); s.writeHead(at ? 206 : 200, { 'content-length': b.length - at, ...(at ? { 'content-range': `bytes ${at}-${b.length - 1}/${b.length}` } : {}) }); s.end(b.subarray(at)); });
  const ollama = await listen(async (q, s) => {
    if (q.url === '/api/tags') { box.tags = (box.tags || 0) + 1; return s.end(JSON.stringify({ models: box.has ? [{ name: MODEL }] : [] })); }
    let raw = ''; for await (const c of q) raw += c; box.pulls = (box.pulls || 0) + 1; assert.equal(q.url, '/api/pull'); assert.equal(JSON.parse(raw).model, MODEL); const say = o => s.write(JSON.stringify(o) + '\n');
    if (pull && await pull({ say, s, n: box.pulls, box })) return; say({ status: 'pulling manifest' }); say({ status: 'success' }); box.has = true; s.end();
  });
  const make = (o = {}) => new FirstRun({ dir, config, save: async () => { events.push('saved'); }, landed: () => events.push('landed'), voiced: () => events.push('voiced'), ollama: ollama.url, hub: hub.url, files, log: m => logs.push(m), pace: .005, ...more, ...o });
  t.after(async () => { await hub.stop(); await ollama.stop(); await rm(path.dirname(dir), { recursive: true, force: true }); });
  return { dir, config, asked, logs, events, box, hub, ollama, make, f: make() };
}
const fill = async dir => { for (const f of files) { const p = path.join(dir, f.to); await mkdir(path.dirname(p), { recursive: true }); await writeFile(p, bodies[f.from]); } };

test('a brand new Mac: welcome, both downloads, then ready', async t => {
  const r = await rig(t); await r.f.look(); let s = r.f.status();
  assert.equal(s.first, true); assert.deepEqual([s.brain.state, s.voice.state, s.voice.done, s.voice.total], ['waiting', 'waiting', 0, BIG.length + SMALL.length]); assert.match(r.f.line(), /just getting started, sir\./);
  await r.f.run(); s = r.f.status(); assert.deepEqual([s.brain.state, s.voice.state], ['ready', 'ready']); assert.equal(s.voice.done, s.voice.total); assert.equal(s.brain.done, s.brain.total); assert.equal(r.f.line(), '');
  assert.deepEqual(await readFile(path.join(r.dir, 'turbo/big.onnx_data')), BIG); assert.equal((await stat(path.join(r.dir, 'turbo/config.json'))).mode & 0o777, 0o600); await assert.rejects(stat(path.join(r.dir, 'turbo/big.onnx_data.part')));
  assert.deepEqual(r.events.filter(e => e !== 'saved'), ['voiced', 'landed']); assert.deepEqual(r.logs, []); assert.equal(s.first, true); // still waiting for the answers
  assert.equal((await r.f.answer({ name: '  Sam ' })).first, false); assert.equal(r.config.name, 'Sam');
});

test('progress adds up over every piece, against the whole size from the start', async t => {
  let go; const held = new Promise(ok => { go = ok; }), r = await rig(t, { pull: async ({ say, s, box }) => {
    say({ status: 'pulling a', digest: 'a', total: 921704832 }); say({ status: 'pulling a', digest: 'a', total: 921704832, completed: 921704832 }); say({ status: 'pulling b', digest: 'b', total: 5629109120, completed: 1310000000 });
    s.write('{"status":"pulling b","digest":"b","total":5629109120,'); await sleep(20); s.write('"completed":1310000000}\n'); await held; say({ status: 'verifying sha256 digest' }); say({ status: 'success' }); box.has = true; s.end(); return true; } });
  await r.f.look(); const all = r.f.run(); await until(() => r.f.brain.done > 2e9); const { brain } = r.f.status();
  assert.deepEqual(brain, { state: 'downloading', done: 921704832 + 1310000000, total: 921704832 + 5629109120 }); assert.equal(r.f.line(), 'Still downloading my brain, sir. 34 percent done. I can already do your calendar and reminders.'); go(); await all; assert.equal(r.f.line(), '');
});

test('a dropped voice download carries on where it stopped', async t => {
  const r = await rig(t, { has: true, hub: (q, s, n) => { if (!q.url.includes('big') || n > 2) return; s.writeHead(200, { 'content-length': BIG.length }); s.write(BIG.subarray(0, 100000), () => setTimeout(() => s.destroy(), 20)); return true; } });
  await r.f.look(); await r.f.run(); const big = r.asked.filter(a => a.url.includes('big')); assert.equal(big.length, 2); assert.match(big[1].range, /^bytes=[1-9]\d*-$/); assert.deepEqual(await readFile(path.join(r.dir, 'turbo/big.onnx_data')), BIG);
});

test('after a restart, a half-finished file and a named person both carry on', async t => {
  const r = await rig(t, { config: { name: 'Sam', setup: { fresh: 1, welcomed: 2 } } }); await mkdir(path.join(r.dir, 'turbo'), { recursive: true }); await writeFile(path.join(r.dir, 'turbo/config.json'), SMALL); await writeFile(path.join(r.dir, 'turbo/big.onnx_data.part'), BIG.subarray(0, 250000));
  await r.f.look(); assert.equal(r.f.status().first, false); assert.equal(r.f.voice.done, SMALL.length + 250000); await r.f.run(); assert.deepEqual(r.asked, [{ url: '/turbo/big.onnx_data', range: 'bytes=250000-' }]); assert.equal(r.box.pulls, 1);
});

test('a site that ignores "carry on" starts the file again, cleanly', async t => {
  const r = await rig(t, { has: true, hub: (q, s) => { const b = bodies[q.url]; s.writeHead(200, { 'content-length': b.length }); s.end(b); return true; } }); await mkdir(path.join(r.dir, 'turbo'), { recursive: true }); await writeFile(path.join(r.dir, 'turbo/big.onnx_data.part'), 'junk');
  await r.f.look(); await r.f.run(); assert.deepEqual(await readFile(path.join(r.dir, 'turbo/big.onnx_data')), BIG); assert.equal(r.f.voice.done, r.f.voice.total);
});

test('a damaged or wrong-sized file is never kept', async t => {
  let bad = 0; const r = await rig(t, { has: true, hub: (q, s) => { if (!q.url.includes('big') || bad > 1) return; const b = bad++ ? BIG.subarray(9) : Buffer.from(BIG).fill(0, 50, 60); s.writeHead(200, { 'content-length': b.length }); s.end(b); return true; } });
  await r.f.look(); await r.f.run(); assert.equal(bad, 2); assert.deepEqual(r.asked.filter(a => a.url.includes('big')).map(a => a.range), ['', '', '']); // nothing of the bad ones was built on
  assert.deepEqual(await readFile(path.join(r.dir, 'turbo/big.onnx_data')), BIG); assert.ok(r.logs.every(l => /damaged/.test(l)) && r.logs.length === 1);
});

test('no space left: a plain sentence for both, and the button tries again', async t => {
  let full = true; const r = await rig(t, { pace: 1, sink: (f, o) => (full ? new Writable({ write: (c, e, done) => done(Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' })) }) : createWriteStream(f, o)),
    pull: ({ say, s }) => { if (!full) return; say({ status: 'pulling a', digest: 'a', total: 100, completed: 50 }); say({ error: 'write /x/blobs/sha256-a-partial: no space left on device' }); s.end(); return true; } });
  await r.f.look(); const all = r.f.run(); await until(() => r.f.voice.state === 'error' && r.f.brain.state === 'error'); assert.match(r.f.voice.error, /^There isn’t enough free space on this Mac for my voice\. It needs about 1 GB/); assert.match(r.f.brain.error, /for my brain\. It needs about 8 GB/); assert.match(r.f.line(), /^My brain hasn’t finished downloading yet, sir\. There isn’t enough/);
  full = false; const s = r.f.retry(); assert.deepEqual([s.brain.state, s.voice.state, s.brain.error], ['waiting', 'waiting', undefined]); await all; assert.equal(r.f.line(), '');
});

test('offline, then back: it carries on by itself and logs the trouble once', async t => {
  const r = await rig(t, { pull: ({ say, s, n }) => { if (n > 3) return; say({ error: 'pull model manifest: Get "https://registry.ollama.ai/v2/": dial tcp: lookup registry.ollama.ai: no such host' }); s.end(); return true; } }); const { port } = r.hub; await r.hub.stop();
  await r.f.look(); const all = r.f.run(); await until(() => r.f.voice.error && r.f.brain.error); assert.match(r.f.voice.error, /can’t reach the internet/); assert.equal(r.f.voice.error, r.f.brain.error); await sleep(80);
  const back = await listen((q, s) => { const b = bodies[q.url]; s.setHeader('content-length', b.length); s.end(b); }, port); await all; await back.stop(); assert.equal(r.box.pulls, 4); assert.equal(r.logs.length, 2);
});

test('waits for an Ollama that starts later', async t => {
  const r = await rig(t), { port } = r.ollama; await r.ollama.stop(); await r.f.look(); const all = r.f.run(); await until(() => r.f.voice.state === 'ready'); await sleep(60); assert.deepEqual([r.f.brain.state, r.f.brain.error], ['waiting', undefined]);
  const late = await listen((q, s) => s.end(q.url === '/api/tags' ? JSON.stringify({ models: [{ name: MODEL }] }) : ''), port); await all; await late.stop(); assert.equal(r.f.brain.state, 'ready'); assert.ok(r.events.includes('landed'));
});

test('a pull that ends early or breaks off is tried again', async t => {
  const r = await rig(t, { pull: ({ say, s, n }) => { if (n > 2) return; say({ status: 'pulling a', digest: 'a', total: 100, completed: 40 }); n === 1 ? s.end() : setTimeout(() => s.destroy(), 10); return true; } }); await r.f.look(); await r.f.run(); assert.equal(r.box.pulls, 3); assert.equal(r.f.brain.state, 'ready');
});

test('a Mac that is already set up sees no change and no traffic', async t => {
  for (const config of [{ name: 'Sam' }, { sites: { schoology: 'https://a.schoology.com' } }, { mail: { user: 'a', pass: 'b' } }]) {
    const r = await rig(t, { config: structuredClone(config) }); await r.f.look(); const s = r.f.status(); assert.deepEqual([s.first, s.brain.state, s.voice.state], [false, 'ready', 'ready']); await r.f.run(); r.f.retry();
    assert.deepEqual([r.asked, r.box.tags, r.box.pulls, r.events, r.config], [[], undefined, undefined, [], config]); assert.equal(r.f.line(), '');
  }
  const r = await rig(t, { has: true }); await fill(r.dir); await r.f.look(); assert.deepEqual([r.f.status().first, r.f.status().brain.state], [false, 'ready']); await r.f.run(); assert.deepEqual([r.asked, r.box.pulls, r.events, r.config], [[], undefined, [], {}]); // no name, but the model and voice are here
});

test('progress never goes back after a break or a restart', async t => {
  const seen = []; let r; r = await rig(t, { config: { setup: { fresh: 1, got: 3e9 } }, has: false, pull: async ({ say, s, n, box }) => { say({ status: 'pulling a', digest: 'a', total: MODEL_SIZE, completed: 1e9 }); await sleep(20); seen.push(r.f.brain.done); say({ status: 'pulling a', digest: 'a', total: MODEL_SIZE, completed: 4e9 }); await sleep(20); seen.push(r.f.brain.done); if (n > 1) { say({ status: 'success' }); box.has = true; } s.end(); return true; } });
  await fill(r.dir); await r.f.look(); assert.equal(r.f.brain.done, 3e9); await r.f.run(); assert.deepEqual(seen, [3e9, 4e9, 4e9, 4e9]); assert.equal(r.config.setup.got, undefined); assert.equal(r.config.setup.brain, true);
});

test('settings that cannot be saved do not stop him', async t => {
  const r = await rig(t, { save: async () => { throw Object.assign(new Error('full'), { code: 'ENOSPC' }); } }); await r.f.look(); await r.f.run(); assert.equal(r.f.brain.state, 'ready'); assert.ok(r.events.includes('landed')); assert.equal(r.logs.length, 1); await assert.rejects(r.f.answer({ name: 'Sam' }));
});

test('an Ollama that never answers is said out loud', async t => {
  const r = await rig(t, { pace: .0005 }), { port } = r.ollama; await r.ollama.stop(); await r.f.look(); const all = r.f.run(); await until(() => r.f.brain.state === 'error'); assert.match(r.f.brain.error, /isn’t answering/);
  const late = await listen((q, s) => s.end(JSON.stringify({ models: [{ name: MODEL }] })), port); await all; await late.stop(); assert.equal(r.f.brain.state, 'ready'); assert.equal(r.f.brain.error, undefined);
});

test('another model or Claude means no pull', async t => { for (const m of ['llama3:8b', '']) { const r = await rig(t, { model: () => m }); await r.f.look(); assert.equal(r.f.brain.state, 'ready'); await r.f.run(); assert.equal(r.box.pulls, undefined); assert.equal(r.f.voice.state, 'ready'); } });

test('a finished brain is not called missing while Ollama wakes up, and is fetched again if it was removed', async t => {
  const r = await rig(t, { config: { setup: { fresh: 1, welcomed: 1, brain: true } } }); await fill(r.dir); await r.f.look(); assert.equal(r.f.line(), ''); await r.f.run(); assert.equal(r.box.pulls, 1); assert.deepEqual(r.asked, []);
});

test('answers are tidied, and a wrong address says so', () => {
  assert.deepEqual(clean({ name: ' Sam \n Lee ', schoology: 'myschool.schoology.com/home', campus: 'http://d.infinitecampus.org/campus/portal/students/oak.jsp?x=1' }), { name: 'Sam Lee', schoology: 'https://myschool.schoology.com', campus: 'https://d.infinitecampus.org', district: 'oak' });
  assert.deepEqual(clean({ district: ' elm.jsp' }), { district: 'elm' }); assert.deepEqual(clean({ name: '', schoology: '', campus: '', district: '' }), { name: '', schoology: '', campus: '', district: '' }); assert.deepEqual(clean({}), {});
  for (const v of ['my school', 'javascript://x.com', 'localhost', 'https://10.0.0.1', 'file:///etc/passwd']) assert.throws(() => clean({ schoology: v }), e => e.status === 400 && /Schoology address/.test(e.message), v);
  for (const b of [{ district: 'a b' }, { district: '../x' }, { name: 5 }, { name: 'x'.repeat(501) }]) assert.throws(() => clean(b), e => e.status === 400);
});

test('every voice file is pinned to a fixed version and a checksum', () => { assert.equal(FILES.length, 14); for (const f of FILES) { assert.match(f.from, /\/resolve\/[0-9a-f]{40}\//); assert.match(f.sha, /^[0-9a-f]{64}$/); assert.ok(f.size > 0); } });

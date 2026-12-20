import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Tab } from './tab.mjs';

class Res extends EventEmitter { out = ''; ended = false; writeHead(c, h) { this.code = c; this.head = h; } write(s) { this.out += s; return true; } end() { this.ended = true; this.emit('close'); }
  get sent() { return this.out.split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5))); } }
const make = () => { const tab = new Tab({ key: 'k1' }), res = new Res(); tab.attach(res); return { tab, res }; };

test('answers find their own question, in any order', async () => {
  const { tab, res } = make(), a = tab.ask('read', { max: 5 }), b = tab.ask('front'), [x, y] = res.sent;
  assert.equal(x.cmd, 'read'); assert.equal(x.max, 5); assert.notEqual(x.id, y.id);
  assert.equal(tab.reply({ key: 'k1', id: y.id, ok: true, app: 'Safari' }), true); tab.reply({ key: 'k1', id: x.id, ok: true, text: 'hi' });
  assert.deepEqual(await a, { text: 'hi' }); assert.deepEqual(await b, { app: 'Safari' }); assert.equal(tab.reply({ id: x.id, ok: true }), false);
});
test('a refusal rejects with the app\'s word for it', async () => {
  const { tab, res } = make(), p = tab.ask('press', { n: 1, gen: 1 }); tab.reply({ id: res.sent[0].id, ok: false, error: 'stopped' }); await assert.rejects(p, { message: 'stopped' });
});
test('times out, and a late answer is ignored', async () => {
  const { tab, res } = make(); await assert.rejects(tab.ask('screen', {}, 20), { message: 'timeout' }); assert.equal(tab.reply({ id: res.sent[0].id, ok: true }), false);
});
test('losing the app rejects what was waiting', async () => {
  const { tab, res } = make(); let down = 0; tab.on('down', () => down++); const p = tab.ask('read'); res.emit('close');
  await assert.rejects(p, { message: 'disconnected' }); assert.equal(tab.up, false); assert.equal(down, 1); assert.equal(tab.send('hide'), false); await assert.rejects(tab.ask('read'), { message: 'disconnected' });
});
test('only the newest connection is kept', async () => {
  const { tab, res } = make(), p = tab.ask('read'), next = new Res(); tab.attach(next); await assert.rejects(p, { message: 'disconnected' });
  assert.equal(res.ended, true); assert.equal(tab.up, true); res.emit('close'); assert.equal(tab.up, true); tab.send('level', { level: 0.5 }); assert.equal(res.sent.length, 1); assert.deepEqual(next.sent, [{ level: 0.5, cmd: 'level' }]);
});
test('key check', () => {
  const { tab } = make(); assert.equal(tab.valid('k1'), true); for (const k of ['k2', 'k', 'k11', '', undefined, null, 5, {}, ['k1']]) assert.equal(tab.valid(k), false); assert.throws(() => new Tab({ key: '' }));
});
test('events reach listeners without the key, and one failing does not stop the rest', () => {
  const said = [], tab = new Tab({ key: 'k1', log: (m) => said.push(m) }), got = []; tab.on('answer', () => { throw new Error('oops'); }); const off = tab.on('answer', (e) => got.push(e));
  assert.equal(tab.event({ key: 'k1', type: 'answer', value: 'yes' }), true); off(); tab.event({ key: 'k1', type: 'answer', value: 'no' }); assert.deepEqual(got, [{ value: 'yes' }]); assert.match(said[0], /oops/); assert.equal(tab.event({}), false);
});

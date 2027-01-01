import test from 'node:test'; import assert from 'node:assert/strict'; import { EventEmitter } from 'node:events'; import { TabTalk, pilotAsk } from './tabtalk.mjs';
const tick = (n = 5) => new Promise(r => setTimeout(r, n));
function rig(over = {}) {
  const sent = [], tab = new EventEmitter(); tab.send = (cmd, f = {}) => sent.push({ cmd, ...f }); tab.ask = async (cmd, f = {}) => { sent.push({ cmd, ...f }); return {}; }; const helper = new EventEmitter(); helper.asked = []; helper.ask = async c => { helper.asked.push(c); };
  const said = [], mouth = { make: async t => ({ id: t, env: [0, 1] }), play: async id => { said.push(id); return { ok: true }; }, hush: () => said.push('HUSH') };
  const t = new TabTalk({ tab, helper, mouth, ask: async x => ({ say: `You said ${x}.` }), hands: { run: async () => ({ said: 'Done, sir.' }) }, busy: () => false, log: () => {}, ...over });
  return { t, tab, helper, sent, said, speak: async x => { await tick(); helper.emit('final', { text: x }); await tick(20); } };
}
test('listens, answers, then closes when nothing more is said', async () => { const r = rig(); r.tab.emit('open', { app: 'Safari' }); await r.speak('hello'); assert.ok(r.said.includes('You said hello.')); await r.speak(''); assert.equal(r.t.on, false); assert.equal(r.sent.at(-1).cmd, 'hide'); });
test('screen work runs and long results stay up', async () => { const r = rig({ ask: async () => ({ hands: 'do it' }), hands: { run: async q => ({ said: `Finished ${q}.`, note: '1. x = 4' }) } }); r.tab.emit('open', {}); await r.speak('do this homework'); const n = r.sent.filter(x => x.state === 'note').at(-1); assert.match(n.text, /x = 4/); assert.equal(r.t.on, true); });
test('stop ends the task, the voice and any question at once, and nothing follows', async () => {
  let sig, ok; const r = rig({ ask: async () => ({ hands: 'x' }) }); r.t.hands = { run: (q, o) => { sig = o.signal; return r.t.confirm('Press “Send”?').then(v => { ok = v; return { said: 'Sent.' }; }); } };
  r.tab.emit('open', {}); await r.speak('send it'); assert.equal(r.sent.at(-1).state, 'ask'); r.tab.emit('stop'); await tick(20); assert.equal(sig.aborted, true); assert.equal(ok, false); assert.ok(!r.said.includes('Sent.')); assert.equal(r.t.on, false); });
test('overheard words never answer a question', async () => { const r = rig(); let v = 'none'; r.t.confirm('Delete it?').then(x => (v = x)); r.helper.emit('heard', { text: 'yes' }); r.helper.emit('final', { text: 'yes' }); await tick(); assert.equal(v, 'none'); r.tab.emit('answer', { value: 'yes' }); await tick(); assert.equal(v, true); });
test('pressing the shortcut again closes and turns the microphone off', async () => { const r = rig(); r.tab.emit('open', {}); await tick(); r.tab.emit('open', {}); await tick(); assert.equal(r.helper.asked.at(-1), 'hush'); assert.equal(r.t.on, false); });
test('a microphone problem is shown, not swallowed', async () => { const r = rig(); r.helper.ask = async () => { throw new Error('I need the microphone.'); }; r.tab.emit('open', {}); await tick(); assert.match(r.sent.at(-1).text, /microphone/); });
test('a missing permission brings up the Mac prompt', async () => { const r = rig({ ask: async () => ({ hands: 'x' }), hands: { run: async () => ({ said: 'I need Accessibility turned on for Jarvis before I can do that, sir.' }) } }); r.tab.emit('open', {}); await r.speak('do this'); assert.ok(r.sent.some(x => x.cmd === 'perms' && x.ask === 'access')); r.tab.emit('close'); });
const pilotRig = () => { const asked = [], ran = []; const r = rig({ ask: async x => { asked.push(x); return { say: `You said ${x}.` }; }, hands: { run: async (q, o) => { ran.push({ q, o }); return { said: `Did ${q}.` }; } } }); return { ...r, asked, ran }; };
test('"take over" on its own says so, then every request goes straight to the hands and he keeps listening', async () => {
  const r = pilotRig(); r.tab.emit('open', {}); await r.speak('Hey Jarvis, take over.');
  assert.match(r.said.join(" "), /Taking over, sir\..*Escape twice/); assert.equal(r.t.pilot, true); assert.equal(r.asked.length, 0); assert.match(r.sent.at(-1).text, /Pilot mode\. Anything else/);
  await r.speak('open safari'); await r.speak('make a new tab'); assert.deepEqual(r.ran.map(x => x.q), ['open safari', 'make a new tab']); assert.equal(r.asked.length, 0); assert.ok(r.sent.some(x => x.state === 'work' && x.text === 'Pilot mode'));
  assert.equal(r.t.on, true); assert.equal(r.t.state, 'listen'); r.tab.emit('close'); });
test('a task said with "take over" starts at once and he listens for the next', async () => {
  const r = pilotRig(); r.tab.emit('open', {}); await r.speak('Hey Jarvis, take over and rename these files.'); assert.deepEqual(r.ran.map(x => x.q), ['rename these files']); assert.ok(r.said.includes('Did rename these files.')); assert.equal(r.asked.length, 0); assert.equal(r.t.state, 'listen'); r.tab.emit('close'); });
test('in pilot mode a long result stays up while he listens on', async () => {
  const r = rig({ hands: { run: async () => ({ said: 'Done.', note: '1. x = 4' }) } }); r.tab.emit('open', {}); await r.speak('take over and do my homework'); assert.equal(r.t.state, 'listen'); assert.match(r.sent.at(-1).text, /Anything else[\s\S]*x = 4/); r.tab.emit('close'); });
for (const bye of ["that's all", 'exit pilot mode', 'stop', 'turn off autopilot', "I'll take it from here", 'give it back']) test(`"${bye}" ends pilot mode`, async () => {
  const r = pilotRig(); r.tab.emit('open', {}); await r.speak('take over'); await r.speak('open mail'); await r.speak(bye); assert.equal(r.t.on, false); assert.equal(r.t.pilot, false); assert.equal(r.ran.length, 1); assert.equal(r.asked.length, 0); });
test('closing the tab or a stop resets pilot mode, and the next conversation asks the brain again', async () => {
  const r = pilotRig(); r.tab.emit('open', {}); await r.speak('take over'); r.tab.emit('close'); assert.equal(r.t.pilot, false);
  r.tab.emit('open', {}); await r.speak('hello'); assert.deepEqual(r.asked, ['hello']); assert.equal(r.ran.length, 0);
  await r.speak('take over'); assert.equal(r.t.pilot, true); r.tab.emit('stop'); await tick(); assert.equal(r.t.pilot, false); assert.equal(r.t.on, false); });
test('pilot mode still never presses send without a click on the button', async () => {
  let ok; const r = rig(); r.t.hands = { run: () => r.t.confirm('Press “Send”?').then(v => { ok = v; return { said: v ? 'Sent.' : 'Left it.' }; }) };
  r.tab.emit('open', {}); await r.speak('take over, send it'); assert.equal(r.sent.at(-1).state, 'ask'); r.helper.emit('final', { text: 'yes' }); await tick(); assert.equal(ok, undefined); r.tab.emit('answer', { value: 'no' }); await tick(20); assert.equal(ok, false); r.tab.emit('close'); });
for (const q of ["What's on my screen?", 'what am I looking at', 'read my screen', 'what does this say', 'describe my screen']) test(`"${q}" only looks, skips the brain and answers out loud`, async () => {
  const r = pilotRig(); r.t.hands.run = async (x, o) => { r.ran.push({ q: x, o }); return { said: 'A recipe for pancakes, sir.' }; };
  r.tab.emit('open', {}); await r.speak(q); assert.equal(r.asked.length, 0); assert.equal(r.ran.length, 1); assert.equal(r.ran[0].o.look, true); assert.match(r.ran[0].q, /do not click, press or type/); assert.ok(r.said.includes('A recipe for pancakes, sir.')); r.tab.emit('close'); });
test('a screen request that asks for action still goes to the brain', async () => { const r = pilotRig(); r.tab.emit('open', {}); await r.speak('read my screen and reply to Tom'); assert.equal(r.asked.length, 1); assert.equal(r.ran.length, 0); r.tab.emit('close'); });

test('only "take over" starts pilot mode', () => {
  for (const [said, want] of [['Hey Jarvis, take over', ''], ['take over.', ''], ['Jarvis take over, open mail', 'open mail'], ['take over then reply to Sam', 'reply to Sam'], ['take over the meeting notes', null], ['pilot mode', null], ['autopilot', null], ['what is the takeover date', null]]) assert.equal(pilotAsk(said), want, said);
});

test('⌘⇧Return opens the tab straight into pilot mode', async () => {
  const r = pilotRig(); r.tab.emit('open', { app: 'Safari', pilot: true }); await tick(20);
  assert.equal(r.t.pilot, true); assert.match(r.said.join(' '), /Taking over, sir/);
  await r.speak('open a new tab'); assert.deepEqual(r.ran.map(x => x.q), ['open a new tab']); assert.equal(r.asked.length, 0); r.tab.emit('close'); assert.equal(r.t.pilot, false);
});
test('he can speak up by himself, closes again, and never talks over you', async () => {
  const r = rig(); assert.equal(await r.t.tell('Time’s up on the pasta, sir.', { stay: 30 }), true); const n = r.sent.filter(x => x.state === 'note').at(-1); assert.match(n.text, /pasta/); assert.equal(r.said.length, 0); await tick(80); assert.equal(r.sent.at(-1).cmd, 'hide');
  const b = rig({ busy: () => true }); assert.equal(await b.t.tell('Rain soon.'), false); assert.equal(b.sent.length, 0);
});
test('an alert he was asked to say is spoken, then stays on the tab to read', async () => { const r = rig(); assert.equal(await r.t.tell('Time’s up on the eggs, sir.', { aloud: true, stay: 30 }), true); await tick(20); assert.ok(r.said.some(x => /eggs/.test(x))); assert.ok(r.sent.some(x => x.state === 'note' && /eggs/.test(x.text))); });

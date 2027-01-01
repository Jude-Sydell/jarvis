import test from 'node:test'; import assert from 'node:assert/strict';
import { remindAsk, priceAsk, priceDo, hear, length, spoken, Timers, rainAsk, spell, Rain, headline, Prices, WAITING } from './lookout.mjs'; import { Jarvis } from './vesper.mjs'; import { forScreen } from './claude.mjs'; import { rundown } from './rundown.mjs';
const M = 6e4, H = 60 * M;
test('lengths are understood however they are said', () => {
  for (const [t, ms] of [['10 minutes', 10 * M], ['ten minutes', 10 * M], ['an hour and a half', 1.5 * H], ['1 hour 20 minutes', 80 * M], ['half an hour', 30 * M], ['ninety seconds', 1.5 * M], ['twenty five minutes', 25 * M], ['forty-five mins', 45 * M], ['two and a half hours', 0], ['5-minute', 5 * M], ['1.5 hours', 1.5 * H], ['two minutes and thirty seconds', 2.5 * M]]) if (ms) assert.equal(length(t)?.ms, ms, t);
  assert.equal(length('no time at all'), null); assert.equal(spoken(90000), '1 minute and 30 seconds'); assert.equal(spoken(3 * H), '3 hours');
});
test('setting a timer, with or without a name', () => {
  for (const [t, ms, label] of [['set a timer for 10 minutes', 10, ''], ['Hey Jarvis, set a 10 minute timer for the pasta please', 10, 'pasta'], ['ten minutes for the pasta', 10, 'pasta'], ['set a pasta timer for 8 minutes', 8, 'pasta'], ['timer 5 minutes', 5, ''], ['start a five minute timer', 5, ''], ['can you set a timer for an hour and a half', 90, ''], ['30 minute laundry timer', 30, 'laundry'], ['set another timer for 3 minutes for the eggs', 3, 'eggs']]) { const r = hear(t); assert.ok(r, t); assert.deepEqual([r.act, r.ms / M, r.label], ['set', ms, label], t); }
});
test('things that only sound like a timer are left alone', () => { for (const t of ['remind me in 10 minutes to call mom', 'how long is the drive, 20 minutes?', 'set a timer for 10 minutes and tell me a joke', 'how does a timer for 10 minutes work', 'add study time for 2 hours tomorrow', 'I walked for 30 minutes', 'move my haircut back 30 minutes', 'what is 20 minutes for the average runner', 'add 30 minutes to my meeting', 'stop', 'how long until class', 'ten minutes', 'what should I make in 20 minutes', 'in ten minutes for the meeting']) assert.equal(hear(t), null, t); });
test('a running timer can be asked about, stretched and stopped', () => {
  const l = [{ id: 'a', label: 'Pasta', ms: 1, at: 1 }, { id: 'b', label: '', ms: 1, at: 1 }];
  for (const t of ['how long is left?', 'how much time is left on the pasta', 'check my timer', "how's the pasta timer", 'how much longer on the pasta timer']) assert.equal(hear(t, l)?.act, 'left', t); assert.equal(hear('how much time is left on the pasta', l).which, 'pasta');
  for (const t of ['add 5 minutes', 'give it another five minutes', '5 more minutes', 'add 2 minutes to the pasta', 'put 5 more minutes on the pasta timer']) assert.equal(hear(t, l)?.act, 'more', t); assert.equal(hear('add 2 minutes to the pasta', l).which, 'pasta');
  for (const t of ['stop the timer', 'cancel the pasta timer', 'stop all timers', 'turn off my timers']) assert.equal(hear(t, l)?.act, 'stop', t); assert.equal(hear('cancel the pasta timer', l).which, 'pasta'); assert.equal(hear('stop', [{ ...l[0], rung: 5 }])?.act, 'stop'); assert.equal(hear('add 30 minutes to my meeting', l), null);
});
test('a timer rings once, survives a restart, and an old one stays quiet', () => {
  let now = 1e12; const rung = [], saved = [], go = list => new Timers({ list, now: () => now, ring: t => rung.push(t.label), save: () => saved.push(1) }), T = go([]), a = T.set(10 * M, 'pasta'); assert.equal(a.label, 'Pasta');
  const again = go(JSON.parse(JSON.stringify(T.list))); now += 10 * M; again.tick(); again.tick(); assert.deepEqual(rung, ['Pasta']); now += 11 * M; again.tick(); assert.equal(again.list.length, 0);
  go([{ id: 'x', label: 'Old', ms: M, at: now - 2 * H }]); assert.deepEqual(rung, ['Pasta']); assert.throws(() => T.set(25 * H)); clearInterval(T.beat);
});
const talker = more => new Jarvis({ items: async () => [], facts: () => [], sees: () => ({}), onMac: true, macOn: () => false, photosOn: () => false, replies: () => 'normal', past: { add() {}, find: () => [], lists: () => false }, ...more });
test('timers by voice, start to undo, with no AI', async () => {
  const T = new Timers({}), j = talker({ timers: T }), r = await j.ask('ten minutes for the pasta'); assert.match(r.say, /^10 minutes for the pasta, starting now\. I’ll call you at /); assert.equal(T.list.length, 1); assert.match((await j.ask('how long left?')).say, /left on pasta/);
  await j.ask('add five minutes'); assert.ok(T.list[0].at - Date.now() > 14.9 * M); await j.ask('set a 3 minute timer'); assert.match((await j.ask('stop the timer')).say, /Which one/); const s = await j.ask('stop the pasta timer'); assert.equal(T.list.length, 1); await j.take(s.buttons[0].do); assert.equal(T.list.length, 2); await j.ask('stop all timers'); assert.equal(T.list.length, 0);
});

test('a standing rain request is not a question about today', () => {
  for (const t of ['warn me before it rains', 'tell me when it’s going to rain', 'give me a heads up before it rains', 'let me know whenever it is about to rain', 'turn on rain alerts', 'rain warnings on']) assert.deepEqual(rainAsk(t), { on: true }, t);
  for (const t of ['stop rain warnings', 'turn off the rain alerts', 'stop telling me about the rain', "don't warn me about rain"]) assert.deepEqual(rainAsk(t), { on: false }, t);
  for (const t of ['will it rain tomorrow', 'tell me if it’s going to rain', 'why does it rain', 'when will it rain', 'do I need an umbrella', 'training starts when', 'tell me about the brain', 'remind me to buy an umbrella']) assert.equal(rainAsk(t), null, t);
});
test('the town is asked for once, then used', async () => {
  let cfg; const asked = [], rain = { get: () => cfg, on: async p => { asked.push(p); if (p === 'Nowhereville') throw Object.assign(new Error(), { code: 'not-found' }); return (cfg = { on: true, place: { name: p || cfg.place.name } }).place; }, off: async () => { cfg.on = false; } }, j = talker({ rain });
  assert.match((await j.ask('warn me before it rains')).say, /Which town/); assert.match((await j.ask('Nowhereville')).say, /couldn’t find/); assert.match((await j.ask('in Cedar Falls, Iowa')).say, /rains in Cedar Falls, Iowa/); assert.deepEqual(asked, ['Nowhereville', 'Cedar Falls, Iowa']);
  await j.ask('stop rain warnings'); assert.equal(cfg.on, false); assert.match((await j.ask('give me a heads up before it rains in Portland, Maine')).say, /Portland, Maine/);
  const k = talker({ rain: { ...rain, get: () => undefined }, facts: () => [{ text: 'He lives in Cedar Falls, Iowa.' }] }); await k.ask('warn me before it rains'); assert.equal(asked.at(-1), 'Cedar Falls, Iowa');
});
const day = h => new Date(2027, 2, 3, h).getTime(), hours = (from, l) => l.map(([chance, mm, code], i) => ({ at: day(from + 1 + i), chance, mm, code }));
test('only real rain counts, and its start and end are right', () => {
  assert.equal(spell(hours(12, [[30, .5, 61], [80, 0, 3], [50, .4, 61]]), day(12)), null);
  const s = spell(hours(12, [[10, 0, 1], [70, .8, 61], [90, 2, 63], [20, 0, 3]]), day(12)); assert.deepEqual([s.at, s.end, s.chance, s.what], [day(13), day(15), 90, 'rain']); assert.equal(headline(s, day(12)), 'Rain around 1 PM');
  assert.equal(spell(hours(12, [[90, 1, 73]]), day(12)).what, 'snow'); assert.equal(spell(hours(12, [[90, 9, 95]]), day(12)).what, 'thunderstorms'); assert.equal(spell(hours(12, [[90, 1, 81]]), day(12)).what, 'rain');
});
test('one heads-up for each spell, never at night, never once it is falling', async () => {
  const told = [], f = { wet: false, hours: hours(12, [[10, 0, 1], [70, .8, 61], [90, 2, 63], [20, 0, 3]]) }, make = () => new Rain({ cfg: () => ({ on: true, place: { name: 'Cedar Falls' } }), forecast: async () => f, tell: (...a) => told.push(a), changed() {} }), r = make();
  await r.look(day(11)); assert.equal(told.length, 0); await r.look(day(12)); await r.look(day(12) + 20 * M); assert.deepEqual(told, [['Rain around 1 PM', '90% chance in Cedar Falls, until about 3 PM.']]);
  f.wet = true; await make().look(day(12)); f.wet = false; f.hours = hours(3, [[10, 0, 1], [90, 2, 63]]); await make().look(day(3)); assert.equal(told.length, 1);
  assert.equal(await new Rain({ cfg: () => undefined, forecast: () => assert.fail('asked'), changed() {} }).look(), null);
});

const shop = (prices, more = {}) => { const told = [], at = { ...prices }, app = { save: async () => {}, changed() {}, tell: async (...a) => told.push(a), quote: async () => ({ name: 'Apple Inc.', price: at.stock, currency: 'USD' }), web: { findPrices: async () => ({ offers: Object.entries(prices).filter(([s]) => s !== 'stock').map(([store, price]) => ({ store, url: `https://${store}/x`, price, inStock: true, from: false })) }), priceAt: async (n, u) => { const p = at[new URL(u).hostname]; if (p == null) throw new Error('blocked'); return { price: p, inStock: !at.out }; } }, ...more }; return { P: new Prices(app), at, told }; };
test('a price is told once when it gets there, and again only after it has gone back up', async () => {
  const { P, at, told } = shop({ 'a.com': 248, 'b.com': 260 }), { w } = await P.add({ product: 'Acme Headphones K200', target: 200 }); assert.deepEqual([w.price, w.store], [248, 'a.com']);
  await P.look(Date.now(), true); assert.equal(told.length, 0); at['b.com'] = 189; await P.look(Date.now(), true); await P.look(Date.now(), true); assert.equal(told.length, 1); assert.equal(told[0][0], 'Acme Headphones K200 dropped to $189'); assert.match(told[0][1], /At b\.com\. It was \$248/); assert.equal(told[0][2].url, 'https://b.com/x');
  const t = Date.now() + 30 * H; at['b.com'] = 260; await P.look(t, true); at['b.com'] = 190; await P.look(t + H, true); assert.equal(told.length, 2);
});
test('a misread, sold-out or unreadable page never counts as a deal', async () => {
  const { P, at, told } = shop({ 'a.com': 248 }); await P.add({ product: 'Acme K200', target: 200 }); at['a.com'] = 19.99; await P.look(Date.now(), true); at['a.com'] = 150; at.out = true; await P.look(Date.now(), true); delete at['a.com']; await P.look(Date.now(), true); assert.equal(told.length, 0); assert.equal(P.list[0].price, 248); assert.ok(P.list[0].failed > 0);
  let n = 0; const flip = shop({ 'a.com': 248 }, {}); await flip.P.add({ product: 'Acme K200', target: 200 }); flip.P.app.web.priceAt = async () => ({ price: n++ ? 248 : 150, inStock: true }); await flip.P.look(Date.now(), true); assert.equal(flip.told.length, 0);
});
test('a target that is met already is said at once, and nothing is watched', async () => { const { P } = shop({ 'a.com': 150 }); assert.ok((await P.add({ product: 'Acme K200', target: 200 })).already); assert.equal(P.list.length, 0); await assert.rejects(shop({}).P.add({ product: 'Acme K200', target: 200 }), /couldn’t find a store/); });
test('stocks can be waited for in either direction', async () => { const { P, at, told } = shop({ stock: 210 }); await P.add({ symbol: 'AAPL', target: 250, above: true }); at.stock = 251; await P.look(Date.now(), true); assert.equal(told[0][0], 'Apple Inc. is up to $251'); });
test('stores are asked four times a day, not more', async () => { let n = 0; const { P } = shop({ 'a.com': 248 }); await P.add({ product: 'Acme K200', target: 200 }); P.app.web.priceAt = async () => { n++; return { price: 248, inStock: true }; }; const t = Date.now(); for (let m = 5; m <= 24 * 60; m += 5) await P.look(t + m * M); assert.equal(n, 4); });
test('waiting for a price is not a job for the screen', () => { for (const t of ['tell me when the Sony WH-1000XM5 drops below $200', 'let me know if the Switch goes under $250', 'watch the price of a Dyson V8', 'stop watching the headphones', 'alert me when Apple stock hits 250']) { assert.ok(WAITING.test(t), t); assert.ok(!forScreen(t, true), t); } for (const t of ['find this cheaper', 'watch a movie', 'tell me when my homework is due', 'remind me when class starts', 'what is the price of a Dyson V8']) assert.ok(!WAITING.test(t), t); assert.ok(forScreen('find this cheaper somewhere', true)); });
test('the morning rundown mentions rain and a price that got there', () => {
  const now = day(8), l = rundown({ items: [], now, rain: { at: day(15), end: day(18), what: 'rain' }, hits: [{ name: 'Acme K200', price: 189, store: 'shop.com', currency: 'USD' }] }).join(' '); assert.match(l, /Rain is likely from around 3 PM to 6 PM\./); assert.match(l, /Acme K200 is \$189 at shop\./); assert.doesNotMatch(rundown({ items: [], now }).join(' '), /likely|price you wanted/);
});
test('"remind me in 20 minutes" is worked out here, to the minute', async () => {
  for (const [t, ms, title] of [['remind me in 20 minutes to call mom', 20, 'Call mom'], ['Hey Jarvis, remind me to take the trash out in an hour please', 60, 'Take the trash out'], ['remind me in an hour and a half about the laundry', 90, 'The laundry']]) { const r = remindAsk(t); assert.deepEqual([r?.ms / M, r?.title], [ms, title], t); }
  for (const t of ['remind me to call mom tomorrow', 'remind me to do 20 minutes of reading', 'remind me every 20 minutes to drink', 'remind me 20 minutes before class', 'add a reminder in 20 minutes', 'remind me in 20 minutes to call mom and then tell me a joke']) assert.equal(remindAsk(t), null, t);
  const got = [], j = talker({ capture: async b => { got.push(b); return { id: 'n', ...b }; } }), r = await j.ask('remind me in 20 minutes to call mom'); assert.match(r.say, /^Got it, sir\. I’ll remind you .*at \d+:\d\d [AP]M: “Call mom”\.$/); assert.ok(Math.abs(got[0].at - Date.now() - 20 * M) < 2000);
});
test('the prices he is watching can be listed and stopped without the AI', async () => {
  const { P } = shop({ 'a.com': 248, stock: 210 }); await P.add({ product: 'Acme Headphones K200', target: 200 }); await P.add({ symbol: 'AAPL', target: 250, above: true }); const j = talker({ prices: P });
  const l = await j.ask('what prices are you watching?'); assert.equal(l.rows.length, 2); assert.equal(l.lines.length, 2); assert.equal(priceAsk('stop watching Tesla', P), null); assert.equal(priceAsk('what are you watching on TV', P), null);
  const w = await priceDo(j, { action: 'stop' }); assert.equal(w.buttons.length, 2); await j.take(w.buttons[1].do); assert.deepEqual(P.list.map(x => x.name), ['Acme Headphones K200']); await j.ask('stop watching the headphones'); assert.equal(P.list.length, 0);
});
test('a restored pair is never offered as a new one', async () => {
  const page = (body, title = 'Acme K200 Headphones - Shop') => async () => ({ status: 200, headers: { 'content-type': 'text/html' }, body: `<title>${title}</title><p>${body.join('</p><p>')}</p>${'<p>Free returns on everything you buy here today</p>'.repeat(40)}` }), { priceAt } = await import('./web.mjs');
  assert.equal(await priceAt('Acme K200 Headphones', 'https://shop.com/a', { get: page(['Hero image 0 of Restored Acme K200 Headphones, Blue', 'Restored Acme K200 Headphones, Blue', 'Now $147.26']) }), null);
  assert.equal((await priceAt('Acme K200 Headphones', 'https://shop.com/a', { get: page(['Acme K200 Headphones, Blue', 'Now $298.00', 'Condition New']) }))?.price, 298);
});
test('he answers only once the timer is saved', async () => { let saved = false; const T = new Timers({ save: () => new Promise(ok => setTimeout(() => { saved = true; ok(); }, 40)) }); await talker({ timers: T }).ask('set a 20 minute timer'); assert.ok(saved); T.stop(T.list[0].id); });

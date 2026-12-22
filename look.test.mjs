import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, OWN, BARE, LOOKS, PALETTES, GLOW, clean, colours, variables, contrast, mix, accentOf, atHour, address, outfit } from './public/look.js';

test('anything at all becomes a whole, valid look', () => {
  for (const bad of [undefined, null, 7, 'x', [], {}, { palette: 'constructor', globe: '__proto__', accent: 'red', size: 3, hotkey: 'cmd' }, { accent: '#12345' }, { hotkey: { key: 'J', mods: ['shift'] } }, { hotkey: { key: 'Nope', mods: ['cmd'] } }]) assert.deepEqual(clean(bad), DEFAULTS);
  assert.deepEqual(Object.keys(clean({ extra: 1 })), Object.keys(DEFAULTS));
  assert.deepEqual(clean({ hotkey: { key: 'j', mods: ['shift', 'option', 'junk'] } }).hotkey, { key: 'J', mods: ['option', 'shift'] });
  assert.equal(clean({ hotkey: { key: ' ', mods: ['ctrl'] } }).hotkey.key, 'Space'); assert.equal(clean({ hotkey: { key: 'f12', mods: ['ctrl'] } }).hotkey.key, 'F12');
  clean({}).hotkey.mods.push('ctrl'); assert.deepEqual(DEFAULTS.hotkey.mods, ['cmd', 'shift']);
});
test('every choice is kept as chosen', () => { for (const k of Object.keys(DEFAULTS)) if (![...OWN, 'phrase', 'hotkey', 'pilotkey', 'callme'].includes(k)) for (const v of Object.keys(LOOKS[k])) { assert.equal(clean({ [k]: v })[k], v); assert.ok(LOOKS[k][v].name && LOOKS[k][v].about); } assert.deepEqual(Object.keys(LOOKS.palette), Object.keys(PALETTES)); });
test('the default changes nothing on the page', () => assert.deepEqual(variables(DEFAULTS), {}));
test('text can be read in every palette, with any accent', () => {
  for (const palette of Object.keys(PALETTES)) for (const accent of ['', '#000000', '#ffffff', '#0000ff', '#ffff00', '#7f7f7f', '#ff2d2d', '#1c7a3e']) {
    const l = { palette, accent }, c = colours(l), v = variables(l), at = `${palette} ${accent}`, ok = (a, b, n, what) => assert.ok(contrast(a, b) >= n, `${at} ${what} ${contrast(a, b).toFixed(2)}`);
    for (const ground of [c.bg, mix(c.bg, c.ink, GLOW)]) for (const [k, t] of Object.entries({ ink: c.ink, dim: c.dim, accent: c.accent, hot: c.hot, ...Object.fromEntries(['--t1', '--t2', '--t3', '--t4', '--faint'].filter(k => v[k]).map(k => [k, v[k]])) })) ok(t, ground, 4.5, k);
    ok(v['--on'] || '#000000', v['--fill'] || '#ffffff', 4.5, 'button'); ok(v['--on'] || '#000000', v['--fill2'] || '#d4d4d4', 4.5, 'button under the pointer'); if (v['--rule']) ok(v['--rule'], c.bg, 3, 'field edge');
    ok(accentOf(l), '#000000', 4.5, 'tab');
  }
});
test('your own colors can always be read', () => {
  for (const palette of ['mono', 'daylight', 'dusk']) for (const ground of ['#000000', '#ffffff', '#808080', '#ff0000', '#0000ff', '#ffff00', '#00a050', '#ff88cc']) for (const grain of ['', '#808080', '#ff0000', '#ffffff', '#000000']) for (const accent of ['', '#7f7f7f']) {
    const l = { palette, ground, grain, accent }, c = colours(l), v = variables(l), at = JSON.stringify(l), ok = (a, b, n, what) => assert.ok(contrast(a, b) >= n, `${at} ${what} ${contrast(a, b).toFixed(2)}`);
    for (const g of [c.bg, mix(c.bg, c.ink, GLOW)]) { for (const [k, t] of Object.entries({ ink: c.ink, dim: c.dim, accent: c.accent, hot: c.hot, t4: v['--t4'] })) ok(t, g, 4.5, k); ok(c.dots, g, 2.9, 'globe'); } ok(v['--on'], v['--fill'], 4.5, 'button'); ok(v['--on'], v['--fill2'], 4.5, 'button2'); ok(v['--rule'], c.bg, 3, 'edge');
  }
});
test('the evening palette comes on at seven and goes at seven', () => { const l = clean({ palette: 'daylight', ground: '#ff0000', evening: 'darkroom' }); assert.equal(atHour(l, 12).palette, 'daylight'); for (const h of [19, 23, 0, 6]) { assert.equal(atHour(l, h).palette, 'darkroom'); assert.equal(atHour(l, h).ground, ''); } assert.equal(atHour(l, 7).ground, '#ff0000'); });
test('he calls you what you asked', () => {
  assert.equal(address('Done, sir.', 'boss'), 'Done, boss.'); assert.equal(address('Sorry sir, I missed that.', ''), 'Sorry, I missed that.'); assert.equal(address('Sure, sir, taking a look.', ''), 'Sure, taking a look.'); assert.equal(address('Dear Sir, the siren', 'boss'), 'Dear Sir, the siren'); assert.equal(address('Good morning, sir. Hey sir!', 'ma’am'), 'Good morning, ma’am. Hey ma’am!');
  assert.equal(clean({ callme: '<b>x' }).callme, 'sir'); assert.equal(clean({ callme: '' }).callme, ''); assert.equal(clean({ callme: ' Sam ' }).callme, 'Sam'); assert.ok(!('callme' in outfit({})));
});

test('text in any color can be read, on any ground', () => {
  for (const palette of ['mono', 'daylight', 'dusk']) for (const ground of ['', '#ffffff', '#808080', '#0000ff', '#ffff00']) for (const c0 of ['#ff0000', '#0000ff', '#000000', '#ffffff', '#7f7f7f', '#00c853']) for (const accent of ['', c0]) {
    const l = { palette, ground, accent, ...Object.fromEntries(OWN.filter(k => !['ground', 'accent'].includes(k)).map(k => [k, c0])) }, c = colours(l), v = variables(l), ok = (a, b, n, what) => assert.ok(contrast(a, b) >= n, `${JSON.stringify([palette, ground, c0, accent])} ${what} ${contrast(a, b).toFixed(2)}`);
    for (const g of [c.bg, c.top]) { for (const k of ['--ink', '--soft', '--faint', '--t0', '--t1', '--t2', '--t3', '--t4', '--names', '--his', '--mine', '--hot']) ok(v[k], g, 4.5, k); ok(v['--time'], g, 2.9, 'clock'); ok(c.line, g, 2.9, 'lines'); } ok(v['--on'], v['--fill'], 4.5, 'button'); ok(v['--on'], v['--fill2'], 4.5, 'button under the pointer'); ok(v['--rule'], c.bg, 2.9, 'edge');
  }
});
test('one text color changes only that text', () => { assert.deepEqual(variables({ time: '#ff8800' }), { '--time': '#ff8800' }); assert.deepEqual(variables({ his: '#88ccff', urgent: '#ffcc00' }), { '--his': '#88ccff', '--hot': '#ffcc00' }); assert.equal(variables({ words: '#ff8800' })['--ink'], '#ff8800'); assert.equal(colours({ words: '#ff8800' }).dots, '#ffffff'); assert.deepEqual(atHour(clean({ time: '#ff8800', evening: 'dusk' }), 22), { ...clean({ evening: 'dusk' }), ...BARE, palette: 'dusk' }); });
test('the wake phrase and the two shortcuts', () => {
  assert.equal(clean({ phrase: '  hey   Friday ' }).phrase, 'hey Friday'); for (const bad of ['', 'yo', 'a b c', 'one two three four five', 'hey 4u', '<b>hey', '.*', 7, 'x'.repeat(31)]) assert.equal(clean({ phrase: bad }).phrase, 'Hey Jarvis', String(bad)); assert.ok(!('phrase' in outfit({})) && !('pilotkey' in outfit({})));
  const k = { key: 'P', mods: ['ctrl', 'option'] }, d = DEFAULTS; assert.deepEqual(clean({ pilotkey: k }).pilotkey, k); assert.deepEqual(clean({ pilotkey: { key: 'P', mods: ['shift'] } }).pilotkey, d.pilotkey); assert.deepEqual(clean({ hotkey: k, pilotkey: k }), { ...d, hotkey: k }); assert.deepEqual(clean({ hotkey: d.pilotkey }), d); assert.deepEqual(clean({ pilotkey: d.hotkey }), d);
});

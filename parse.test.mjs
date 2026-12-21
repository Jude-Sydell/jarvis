/* node --test parse.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from './public/parse.js';

test('a time from now', () => {
  for (const [t, min, title] of [['stretch in an hour', 60, 'stretch'], ['call mom in 20 minutes', 20, 'call mom'], ['check the oven in half an hour', 30, 'check the oven'], ['leave in two and a half hours.', 150, 'leave .'], ['in 5 mins take the pizza out', 5, 'take the pizza out']]) {
    const p = parse(t); assert.ok(Math.abs(p.at - Date.now() - min * 6e4) < 2000, t); assert.equal(p.allDay, false); assert.equal(p.title, title);
  }
});
test('ordinary dates still work', () => {
  const p = parse('physics test tomorrow 8am'), d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); assert.equal(p.at, +d); assert.equal(p.title, 'physics test');
  assert.equal(parse('buy milk').at, null); assert.equal(parse('essay due in 3 days').allDay, true); assert.equal(parse('the 2 hour movie').at, null);
});

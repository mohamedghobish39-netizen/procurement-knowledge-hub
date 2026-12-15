import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dataAgeDays, isOld, change, decimals, sparkPoints, MAX_AGE_DAYS } from '../js/prices.js';

const now = new Date('2026-12-15T12:00:00Z');
test('prices: data age counts a month from its last day and a date from that day', () => {
  assert.equal(Math.round(dataAgeDays('2026-12-14', now)), 2);
  assert.equal(Math.round(dataAgeDays('2026-11', now)), 16);
  assert.equal(dataAgeDays('', now), Infinity);
  assert.equal(dataAgeDays('garbage', now), Infinity);
});
test('prices: old data is flagged per kind', () => {
  assert.equal(isOld('fx', '2026-12-14', now), false);
  assert.equal(isOld('fx', '2026-12-01', now), true);
  assert.equal(isOld('energy', '2026-12-08', now), false);
  assert.equal(isOld('monthly', '2026-11', now), false);
  assert.equal(isOld('monthly', '2026-09', now), true);
  assert.deepEqual(Object.keys(MAX_AGE_DAYS).sort(), ['energy', 'fx', 'monthly']);
});
test('prices: change needs a previous value', () => {
  assert.equal(change({ value: 1 }), null);
  assert.equal(change({ value: 1, prev: 0 }), null);
  const c = change({ value: 110, prev: 100 });
  assert.equal(c.abs, 10); assert.ok(Math.abs(c.pct - 10) < 1e-9);
});
test('prices: decimals and sparkline', () => {
  assert.equal(decimals(13109), 0); assert.equal(decimals(101.36), 2); assert.equal(decimals(54.2564), 3); assert.equal(decimals(0.069), 4);
  assert.equal(sparkPoints([1]), '');
  const pts = sparkPoints([1, 2, 3], 80, 22).split(' ');
  assert.equal(pts.length, 3); assert.equal(pts[0], '0.0,21.0'); assert.equal(pts[2], '80.0,1.0');
  assert.equal(sparkPoints([5, 5]).split(' ').length, 2);
});
test('prices: committed data, if any, always carries source dates', () => {
  let P; try { P = JSON.parse(readFileSync(new URL('../data/prices/prices.json', import.meta.url))); } catch { return; }
  for (const g of Object.values(P.fx || {})) for (const it of g.items) { assert.match(it.date, /^\d{4}-\d{2}-\d{2}$/); assert.ok(it.value > 0); assert.ok(g.fetched); }
  for (const it of P.energy?.items || []) assert.match(it.date, /^\d{4}-\d{2}-\d{2}$/);
  for (const it of P.monthly?.items || []) { assert.match(it.date, /^\d{4}-\d{2}$/); assert.ok(it.unit); }
});

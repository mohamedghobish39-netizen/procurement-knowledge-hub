import test from 'node:test';
import assert from 'node:assert/strict';
import { overdue, JOBS } from '../monitor/watchdog.mjs';

const run = (at, conclusion = 'success', status = 'completed') => ({ created_at: at, conclusion, status });

test('interval job: fresh, stale, failed, none', () => {
  const now = new Date('2026-12-17T04:00:00Z');
  assert.equal(overdue(JOBS['news.yml'], [run('2026-12-17T02:00:00Z')], now), false);
  assert.equal(overdue(JOBS['news.yml'], [run('2026-12-16T23:14:00Z')], now), true);
  assert.equal(overdue(JOBS['news.yml'], [run('2026-12-17T03:30:00Z', 'failure'), run('2026-12-16T23:00:00Z')], now), true);
  assert.equal(overdue(JOBS['news.yml'], [], now), true);
});

test('never double-starts while a run is queued or running', () => {
  const now = new Date('2026-12-17T04:00:00Z');
  assert.equal(overdue(JOBS['news.yml'], [run('2026-12-17T03:59:00Z', null, 'queued'), run('2026-12-16T20:00:00Z')], now), false);
});

test('daily report: due after 03:50 UTC plus grace', () => {
  const j = JOBS['digest.yml'];
  const yday = [run('2026-12-16T03:55:00Z')];
  assert.equal(overdue(j, yday, new Date('2026-12-17T03:10:00Z')), false); // before today's slot
  assert.equal(overdue(j, yday, new Date('2026-12-17T04:00:00Z')), false); // inside grace, scheduled run may still come
  assert.equal(overdue(j, yday, new Date('2026-12-17T04:20:00Z')), true);  // late: start it
  assert.equal(overdue(j, [run('2026-12-17T04:21:00Z')], new Date('2026-12-17T05:00:00Z')), false);
  assert.equal(overdue(j, [run('2026-12-15T03:55:00Z')], new Date('2026-12-17T03:10:00Z')), true); // missed yesterday
});

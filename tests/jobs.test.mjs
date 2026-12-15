// Fixtures below are SYNTHETIC test inputs shaped like each documented API response. They never reach the UI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { filterJobs, jobField, jobLevel, jobCity, jobMatches, isRelevant, classifyCerts, boardId, canonicalUrl, dedupeKey, adapters, parseAlertEmail, parseImport, merge, analytics, country } from '../js/jobs.js';
import { collect } from '../monitor/jobs.mjs';
const now = new Date('2026-12-14T12:00:00Z');

test('relevance: procurement/SC titles in EN and AR pass, unrelated fail', () => {
  assert.ok(isRelevant({ title: 'Senior Procurement Engineer' }));
  assert.ok(isRelevant({ title: 'أخصائي مشتريات' }));
  assert.ok(isRelevant({ title: 'Analyst', description: 'Supply chain team. CSCP preferred.' }));
  assert.ok(!isRelevant({ title: 'Frontend Developer', description: 'React' }));
});
test('cert classification: required / preferred / mentioned; generic phrase is related-skills-only', () => {
  const r = classifyCerts('MCIPS is required. CPSM or CSCP preferred. Experience with CPIM concepts.');
  assert.deepEqual(r.certs, { cips: 'required', cpsm: 'preferred', cscp: 'preferred', cpim: 'mentioned' });
  const g = classifyCerts('A recognised procurement certification is an advantage.');
  assert.deepEqual(g.certs, {}); assert.equal(g.relatedOnly, true);
  assert.deepEqual(classifyCerts('شهادة CIPS يفضل').certs, { cips: 'preferred' });
  assert.deepEqual(classifyCerts('principles of logistics').certs, {}, 'no false hit inside words');
});
test('board ids and URL canonicalisation for dedupe', () => {
  assert.equal(boardId('https://www.linkedin.com/comm/jobs/view/3912345678/?trackingId=abc'), 'linkedin:3912345678');
  assert.equal(boardId('https://www.bayt.com/en/saudi-arabia/jobs/procurement-manager-71234567/'), 'bayt:71234567');
  assert.equal(canonicalUrl('https://x.com/j/1?utm_source=a&id=5#top'), 'https://x.com/j/1?id=5');
  assert.equal(dedupeKey({ title: 'Buyer', company: 'ACME', city: 'Riyadh', url: 'https://acme.example/1' }), dedupeKey({ title: 'BUYER ', company: 'Acme', city: 'riyadh', url: 'https://other.example/2' }));
});
test('country detection for KSA and GCC', () => { assert.equal(country('Riyadh, KSA'), 'Saudi Arabia'); assert.equal(country('Dubai'), 'United Arab Emirates'); assert.equal(country('London'), null); });
test('adapters map documented response shapes', () => {
  const j = adapters.jooble({ jobs: [{ id: 1, title: 'Procurement Manager', company: 'X', location: 'Riyadh', link: 'https://jooble.org/desc/1', updated: '2026-12-01', snippet: 'CIPS required.' }] }, now)[0];
  assert.equal(j.country, 'Saudi Arabia'); assert.equal(j.certs.cips, 'required'); assert.equal(j.url, 'https://jooble.org/desc/1');
  const g = adapters.greenhouse({ jobs: [{ id: 9, title: 'Buyer', absolute_url: 'https://boards.greenhouse.io/x/jobs/9', location: { name: 'Jeddah' }, updated_at: '2026-12-02', content: '&lt;p&gt;CPSM preferred&lt;/p&gt;' }] }, now, 'x')[0];
  assert.equal(g.certs.cpsm, 'preferred'); assert.equal(g.source, 'greenhouse:x');
  const l = adapters.lever([{ id: 'a', text: 'Logistics Lead', hostedUrl: 'https://jobs.lever.co/y/a', categories: { location: 'Doha' }, createdAt: 1765000000000 }], now, 'y')[0];
  assert.equal(l.country, 'Qatar');
});
test('alert email parser extracts job links once, drops "View job" buttons and non-job links', () => {
  const html = `<a href="https://www.linkedin.com/comm/jobs/view/3912345678/?trk=x">Procurement Specialist</a>
    <a href="https://www.linkedin.com/comm/jobs/view/3912345678/?trk=y">View job</a>
    <a href="https://www.bayt.com/en/saudi-arabia/jobs/buyer-71234567/">Buyer &amp; Expeditor</a>
    <a href="https://www.linkedin.com/feed/">Home</a>`;
  const r = parseAlertEmail(html, { date: 'Mon' }, now);
  assert.deepEqual(r.map(x => [x.id, x.title]), [['linkedin:3912345678', 'Procurement Specialist'], ['bayt:71234567', 'Buyer & Expeditor']]);
  assert.equal(r[0].origin, 'email-alert'); assert.ok(!r[0].url.includes('trk'));
});
test('manual import: url-only, pipe and CSV lines; errors reported', () => {
  const { jobs, errors } = parseImport('https://www.bayt.com/en/x/jobs/a-71234567/\nProcurement Lead | ACME | Riyadh | https://acme.example/j/1\ntitle,company\nno link here');
  assert.equal(jobs.length, 2); assert.equal(jobs[1].company, 'ACME'); assert.equal(jobs[1].origin, 'manual-import'); assert.equal(errors.length, 1);
});
test('merge: keeps first-detected, records reposts, expires only for sources checked successfully', () => {
  const a = { id: 'k', source: 'jooble', firstDetected: '2026-11-01T00:00:00Z', lastVerified: '2026-11-01T00:00:00Z', status: 'active' };
  const b = { id: 'z', source: 'lever:y', firstDetected: '2026-11-01T00:00:00Z', lastVerified: '2026-11-01T00:00:00Z', status: 'active' };
  const m = merge([a, b], [{ id: 'k', source: 'manual' }], ['jooble'], now);
  const k = m.find(j => j.id === 'k'), z = m.find(j => j.id === 'z');
  assert.equal(k.firstDetected, '2026-11-01T00:00:00Z'); assert.deepEqual(k.alsoSeenOn, ['manual']); assert.equal(k.status, 'active');
  assert.equal(z.status, 'active', 'failed/unchecked source must not expire its jobs');
});
test('analytics: cert demand split by strength, related-only not counted as cert demand', () => {
  const s = analytics([{ status: 'active', source: 'jooble', country: 'Saudi Arabia', certs: { cips: 'required' } }, { status: 'active', source: 'manual', certs: {}, relatedOnly: true }, { status: 'expired', source: 'x', certs: { cips: 'required' } }]);
  assert.deepEqual(s.cert, { cips: { required: 1, preferred: 0, mentioned: 0 } }); assert.equal(s.relatedOnly, 1); assert.equal(s.expired, 1);
});
test('collector: missing key = not-configured (not zero demand); API error recorded; relevant jobs kept', async () => {
  const cfg = { keywords: ['procurement'], jooble: { enabled: true, keyEnv: 'K', locations: ['Riyadh'] }, lever: ['bad'], emailDir: 'x' };
  const r1 = await collect(cfg, {}, null, now, async () => []);
  assert.equal(r1.runs.find(r => r.source === 'jooble').result, 'not-configured');
  const fake = async url => url.includes('lever') ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => ({ jobs: [{ id: 1, title: 'Procurement Officer', link: 'https://jooble.org/1', location: 'Riyadh' }, { id: 2, title: 'Chef', link: 'https://jooble.org/2' }] }) };
  const r2 = await collect(cfg, { K: 'key' }, fake, now, async () => []);
  assert.equal(r2.batch.length, 1); assert.equal(r2.runs.find(r => r.source === 'lever:bad').result, 'error');
});

test('relevance: off-topic roles that only mention logistics are excluded', () => {
  for (const t of ['Warehouseman / MHE Operator (Kuwait)', 'Logistics Sales Executive', 'HR Operations Manager - Logistics', 'Assistant Professor of Supply Chain Management', 'Forklift Driver - Warehouse'])
    assert.ok(!isRelevant({ title: t }), t);
  for (const t of ['Warehouse Manager', 'Logistics Coordinator', 'Procurement Officer', 'Demand and Supply Planner']) assert.ok(isRelevant({ title: t }), t);
});

test('browse: field, level, city', () => {
  assert.equal(jobField({ title: 'Senior Procurement Specialist' }), 'procurement');
  assert.equal(jobField({ title: 'Demand & Supply Planner' }), 'planning');
  assert.equal(jobField({ title: 'Logistics Coordinator' }), 'logistics');
  assert.equal(jobField({ title: 'Warehouse Supervisor' }), 'warehouse');
  assert.equal(jobField({ title: 'Supply Chain Analyst' }), 'supplychain');
  assert.equal(jobLevel({ title: 'Head of Procurement' }), 'exec');
  assert.equal(jobLevel({ title: 'Procurement Manager' }), 'manager');
  assert.equal(jobLevel({ title: 'Logistics Intern' }), 'entry');
  assert.equal(jobLevel({ title: 'Senior Procurement buyer' }), 'senior');
  assert.equal(jobLevel({ title: 'Procurement Officer' }), 'mid');
  assert.equal(jobCity({ location: 'Cairo Governorate' }), 'Cairo');
  assert.equal(jobCity({ location: 'Kuwait' }), null);
  assert.equal(jobCity({ location: 'Riyadh, Saudi Arabia' }), 'Riyadh');
});

test('browse: Arabic and English search and filters', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  const jobs = [
    { title: 'Procurement Officer', company: 'A', location: 'Riyadh', country: 'Saudi Arabia', source: 'jooble', firstDetected: '2026-12-14T00:00:00Z', certs: { cips: 'preferred' } },
    { title: 'Logistics Manager', company: 'B', location: 'Dubai', country: 'United Arab Emirates', source: 'jooble', firstDetected: '2026-10-01T00:00:00Z', certs: {} },
    { title: 'Purchasing Specialist', company: 'C', location: 'Cairo', country: 'Egypt', source: 'manual', firstDetected: '2026-12-10T00:00:00Z', certs: {} }];
  assert.deepEqual(filterJobs(jobs, { q: 'مشتريات' }, now).map(j => j.company), ['A', 'C']);
  assert.deepEqual(filterJobs(jobs, { q: 'مشتريات الرياض' }, now).map(j => j.company), ['A']);
  assert.deepEqual(filterJobs(jobs, { q: 'logistics dubai' }, now).map(j => j.company), ['B']);
  assert.deepEqual(filterJobs(jobs, { q: 'مدير اللوجستيات' }, now).map(j => j.company), ['B']);
  assert.deepEqual(filterJobs(jobs, { country: 'Egypt' }, now).map(j => j.company), ['C']);
  assert.deepEqual(filterJobs(jobs, { cert: 'any' }, now).map(j => j.company), ['A']);
  assert.deepEqual(filterJobs(jobs, { days: '30' }, now).map(j => j.company), ['A', 'C']);
  assert.deepEqual(filterJobs(jobs, { field: 'procurement', level: 'mid', source: 'manual' }, now).map(j => j.company), ['C']);
  assert.ok(jobMatches(jobs[0], '') && !jobMatches(jobs[0], 'xyz'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { advise, detectAreas, CANDS } from '../js/advisor.js';

const codes = i => advise(i).picks.map(p => p.code);

test('entry-level buyer in MENA gets CIPS L2 first', () => { assert.equal(codes({ years: 0, title: 'Junior buyer', description: 'I issue RFQs and purchase orders', region: 'mena' })[0], 'CIPS L2'); });
test('mid-level procurement engineer (Arabic description) gets CIPS L4', () => { assert.equal(codes({ years: 5, title: 'Procurement Engineer', description: 'تفاوض مع الموردين وعقود مقاولي الباطن', region: 'mena' })[0], 'CIPS L4'); });
test('senior head of procurement: MCIPS in MENA, CPSM in USA', () => {
  assert.equal(codes({ years: 12, title: 'Head of procurement', description: 'category strategy', region: 'mena' })[0], 'CIPS L6 / MCIPS');
  assert.equal(codes({ years: 12, title: 'Head of procurement', description: 'category strategy', region: 'us' })[0], 'CPSM');
});
test('planner gets CPIM, warehouse (Arabic) gets CLTD, transformation gets CTSC', () => {
  assert.equal(codes({ years: 4, title: 'Inventory planner', description: 'forecast demand, MRP', region: 'global' })[0], 'CPIM');
  assert.equal(codes({ years: 3, title: 'مسؤول مستودعات', description: 'شحن وتوزيع ونقل', region: 'mena' })[0], 'CLTD');
  assert.equal(codes({ years: 8, title: 'Supply chain manager', description: 'digital transformation of end-to-end supply chain', region: 'global' })[0], 'CTSC');
});
test('public sector buyer in USA gets UPPCC CPPB', () => { assert.equal(codes({ years: 3, title: 'Purchasing officer', description: 'government agency tenders', region: 'us' })[0], 'CPPB'); });
test('only one CIPS level is listed, at most 3 picks, top match 100', () => {
  const r = advise({ years: 5, areas: ['purchasing', 'contracts'], region: 'mena' });
  assert.ok(r.picks.length <= 3); assert.equal(r.picks[0].match, 100);
  assert.ok(r.picks.filter(p => p.body === 'CIPS').length <= 1);
});
test('student-only APSM is hidden unless student is ticked', () => {
  assert.ok(!advise({ years: 0, areas: ['purchasing'], region: 'us' }).picks.some(p => p.code === 'APSM'));
});
test('"project procurement engineer" is not read as transformation; "important" is not import', () => {
  const d = detectAreas('Project procurement engineer, important packages');
  assert.ok(!d.transformation && !d.logistics && d.purchasing);
});
test('every candidate links only to existing certs/programmes and a listed body', () => {
  const certs = new Set(JSON.parse(readFileSync(new URL('../data/certifications.json', import.meta.url))).map(c => c.id));
  const progs = new Set(JSON.parse(readFileSync(new URL('../data/curricula.json', import.meta.url))).programmes.map(p => p.id));
  const bodies = JSON.parse(readFileSync(new URL('../data/bodies.json', import.meta.url))).bodies;
  for (const c of CANDS) {
    if (c.cert) assert.ok(certs.has(c.cert), c.cert);
    if (c.prog) assert.ok(progs.has(c.prog), c.prog);
    const b = bodies.find(x => x.short === c.body); assert.ok(b, c.body);
    assert.ok(b.offerings.some(o => o.code.startsWith(c.code.split(' ')[0]) || (c.body === 'CIPS')), `${c.code} not listed under ${c.body}`);
  }
});
test('a CIPS starting level is always given: by match, or by experience for non-procurement work', () => {
  assert.equal(advise({ years: 5, title: 'Procurement Engineer', region: 'mena' }).cips.code, 'CIPS L4');
  const r = advise({ years: 4, title: 'Inventory planner', description: 'forecast', region: 'global' });
  assert.equal(r.cips.basis, 'experience'); assert.equal(r.cips.code, 'CIPS L5');
  assert.equal(advise({ years: 0, title: 'warehouse' }).cips.code, 'CIPS L2');
});

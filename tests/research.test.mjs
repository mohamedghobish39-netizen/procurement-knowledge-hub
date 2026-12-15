import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildUrl, toPapers, collect } from '../monitor/research.mjs';
import { sectorsOf, SECTORS } from '../js/sectors.js';

const cfg = JSON.parse(readFileSync(new URL('../data/research-topics.json', import.meta.url)));
const now = new Date('2026-12-15T00:00:00Z');
const w = (o = {}) => ({ id: 'https://openalex.org/W1', doi: 'https://doi.org/10.1/x', display_name: 'Supplier selection in public procurement', publication_date: '2026-10-01',
  authorships: [1, 2, 3, 4].map(i => ({ author: { display_name: 'A' + i } })), primary_location: { source: { display_name: 'J Purch', is_core: true } }, open_access: { is_oa: true, oa_url: 'https://x/pdf' }, cited_by_count: 2, ...o });

test('research: URL has search, date window and article filter', () => {
  const u = new URL(buildUrl(cfg.topics[0], { now, windowDays: 365 }));
  assert.equal(u.hostname, 'api.openalex.org');
  assert.equal(u.searchParams.get('filter'), 'from_publication_date:2025-12-15,to_publication_date:2026-12-15,type:article,primary_location.source.type:journal');
  assert.ok(u.searchParams.get('search').includes('procurement'));
});
test('research: keeps on-topic recent papers with DOI and journal; drops off-topic, future, hijacked, duplicates', () => {
  const tp = cfg.topics.find(x => x.id === 'procurement');
  const r = toPapers(tp, [w(), w({ id: 'W2' }), w({ doi: 'https://doi.org/10.1/y', display_name: 'Protein assay method' }), w({ doi: 'https://doi.org/10.1/z', publication_date: '2027-11-26' }),
    w({ doi: 'https://doi.org/10.1/h', primary_location: { source: { display_name: 'Fake', is_suspected_hijacked: true } } }), w({ doi: null, display_name: 'Procurement no doi' }), w({ doi: 'https://doi.org/10.1/o', publication_date: '2024-01-01' })], { now });
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].authors, ['A1', 'A2', 'A3']); assert.equal(r[0].moreAuthors, 1); assert.equal(r[0].oa, true);
});
test('research: AI topic needs both AI and procurement/supply chain terms', () => {
  const tp = cfg.topics.find(x => x.id === 'ai-procurement');
  const r = toPapers(tp, [w({ display_name: 'Machine learning for supplier risk in procurement' }), w({ doi: 'https://doi.org/2', display_name: 'Machine learning for tumour detection' }), w({ doi: 'https://doi.org/3', display_name: 'Supply chain visibility' })], { now });
  assert.deepEqual(r.map(x => x.title), ['Machine learning for supplier risk in procurement']);
});
test('research: a failing topic is reported, not fatal', async () => {
  let n = 0;
  const f = async () => (++n === 1 ? { ok: false, status: 429 } : { ok: true, status: 200, json: async () => ({ meta: { count: 1 }, results: [w()] }) });
  const r = await collect({ topics: cfg.topics.slice(0, 2), perTopic: 5 }, f, now);
  assert.equal(r.runs[0].result, 'error'); assert.equal(r.runs[0].error, 'HTTP 429'); assert.equal(r.topics[0].items, null);
  assert.equal(r.runs[1].result, 'ok');
});
test('sectors: source defaults plus keyword rules, English and Arabic', () => {
  assert.deepEqual(sectorsOf({ title: 'Freight rates jump as Red Sea diversions continue' }, { sectors: [] }).sort(), ['logistics', 'risk']);
  assert.ok(sectorsOf({ title: 'Saudi Aramco awards supplier contracts' }, {}).includes('mena'));
  assert.ok(sectorsOf({ title: 'How AI is changing procurement' }, {}).includes('tech'));
  assert.ok(!sectorsOf({ title: 'Said the company' }, {}).includes('tech'));
  assert.ok(sectorsOf({ title: 'طرح مناقصة لتوريد معدات في الرياض', lang: 'ar' }, {}).includes('procurement'));
  assert.ok(sectorsOf({ title: 'x' }, { sectors: ['logistics'] }).includes('logistics'));
  const src = JSON.parse(readFileSync(new URL('../data/news-sources.json', import.meta.url))).sources;
  for (const s of src) { assert.ok(Array.isArray(s.sectors) && s.sectors.length, s.id); for (const x of s.sectors) assert.ok(SECTORS.includes(x), s.id + ' ' + x); assert.match(s.feed, /^https:\/\//); }
  assert.equal(new Set(src.map(s => s.id)).size, src.length);
});
test('case studies: every case is bilingual and has at least one https source', () => {
  const { cases } = JSON.parse(readFileSync(new URL('../data/cases.json', import.meta.url)));
  assert.ok(cases.length >= 20); assert.equal(new Set(cases.map(c => c.id)).size, cases.length);
  for (const c of cases) {
    assert.ok(c.title.en && c.title.ar && c.summary.en && c.summary.ar, c.id);
    assert.equal(c.facts.en.length, c.facts.ar.length, c.id); assert.equal(c.lessons.en.length, c.lessons.ar.length, c.id);
    assert.ok(c.sources.length >= 1, c.id); for (const s of c.sources) assert.match(s.url, /^https:\/\//);
    for (const tp of c.topics) assert.ok(SECTORS.includes(tp), c.id + ' ' + tp);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freshness, sourceHealth, rank, tco, savings, search, norm, parseFeed, fingerprintInput, diffItems } from '../js/core.js';
import { T } from '../js/i18n.js';
const now = new Date('2026-12-14T12:00:00Z');

test('freshness: never verified is under review, not current', () => {
  assert.equal(freshness({ lastVerified: null }, now), 'under-review');
});
test('freshness: verified inside period, overdue outside, recent change, archived, error, pending change', () => {
  assert.equal(freshness({ lastVerified: '2026-12-01', verifyEveryDays: 30 }, now), 'verified');
  assert.equal(freshness({ lastVerified: '2026-10-01', verifyEveryDays: 30 }, now), 'overdue');
  assert.equal(freshness({ lastVerified: '2026-12-10', lastChanged: '2026-12-12', verifyEveryDays: 30 }, now), 'recently-updated');
  assert.equal(freshness({ archived: true, lastVerified: '2026-12-10' }, now), 'archived');
  assert.equal(freshness({ sourceError: 'x', lastVerified: '2026-12-10' }, now), 'unavailable');
  assert.equal(freshness({ changePending: true, lastVerified: '2026-12-10' }, now), 'update-detected');
});
test('sourceHealth: inactive connections pass through; active source goes stale and reports errors', () => {
  assert.equal(sourceHealth({ connection: 'not-connected' }, null, now), 'not-connected');
  const s = { connection: 'active', frequencyHours: 3 };
  assert.equal(sourceHealth(s, null, now), 'never-checked');
  assert.equal(sourceHealth(s, { lastCheck: '2026-12-14T11:00:00Z', lastSuccess: '2026-12-14T11:00:00Z' }, now), 'active');
  assert.equal(sourceHealth(s, { lastCheck: '2026-12-10T11:00:00Z', lastSuccess: '2026-12-10T11:00:00Z' }, now), 'stale');
  assert.equal(sourceHealth(s, { lastCheck: '2026-12-14T11:00:00Z', lastError: 'HTTP 500' }, now), 'error');
});
test('rank: weighted average, null scores skipped not zeroed, zero weights ignored', () => {
  const c = [{ id: 'a', scores: { x: 5, y: 1 } }, { id: 'b', scores: { x: 3, y: null } }];
  const r = rank(c, { x: 1, y: 1 });
  assert.deepEqual(r.map(z => [z.id, z.score]), [['a', 3], ['b', 3]]);
  assert.deepEqual(rank(c, { x: 0, y: 1 }).map(z => [z.id, z.score]), [['a', 1], ['b', null]]);
});
test('tco: discounted running costs and end of life', () => {
  const r = tco({ price: 100, qty: 2, install: 0, freight: 10, operating: 10, maintenance: 0, years: 2, rate: 0, residual: 5, disposal: 0 });
  assert.deepEqual(r, { upfront: 210, running: 40, end: -10, total: 240 });
  const d = tco({ price: 0, operating: 110, years: 1, rate: 10 });
  assert.equal(d.running, 100);
});
test('tco: article example, pump B cheaper than pump A over 8 years at 8%', () => {
  const a = tco({ price: 40000, operating: 6000, years: 8, rate: 8 }), b = tco({ price: 52000, operating: 3500, years: 8, rate: 8 });
  assert.ok(b.total < a.total, `${b.total} < ${a.total}`);
});
test('savings', () => { assert.deepEqual(savings(120, 108, 500), { amount: 6000, pct: 10 }); assert.deepEqual(savings(0, 0, 0), { amount: 0, pct: 0 }); });
test('search: English, Arabic with normalisation, AND semantics, ranking by title', () => {
  const docs = [{ title: 'Total cost of ownership', text: 'TCO life cost' }, { title: 'Negotiation', text: 'BATNA cost' }, { title: 'التكلفة الإجمالية للملكية', text: 'تكلفة' }];
  assert.equal(search(docs, 'cost')[0].title, 'Total cost of ownership');
  assert.equal(search(docs, 'batna cost').length, 1);
  assert.equal(search(docs, 'الاجماليه').length, 1);
  assert.equal(search(docs, 'x').length, 0);
  assert.equal(norm('إدارة'), 'اداره');
});
test('feed parsing: RSS and Atom, CDATA and entities', () => {
  const rss = '<rss><channel><lastBuildDate>x</lastBuildDate><item><title><![CDATA[1.2 & co]]></title><link>https://e/1</link><pubDate>Mon, 01 Jan 2026 00:00:00 GMT</pubDate></item></channel></rss>';
  assert.deepEqual(parseFeed(rss), [{ title: '1.2 & co', link: 'https://e/1', published: 'Mon, 01 Jan 2026 00:00:00 GMT', guid: 'https://e/1' }]);
  const atom = '<feed><entry><title>A &amp; B</title><link href="https://e/a"/><id>tag:a</id><updated>2026-01-01</updated></entry></feed>';
  assert.equal(parseFeed(atom)[0].link, 'https://e/a'); assert.equal(parseFeed(atom)[0].guid, 'tag:a');
});
test('change detection: fingerprint ignores order, diff finds added and removed', () => {
  const a = [{ guid: '1', title: 'x' }, { guid: '2', title: 'y' }];
  assert.equal(fingerprintInput(a), fingerprintInput([...a].reverse()));
  const d = diffItems(a, [{ guid: '2', title: 'y' }, { guid: '3', title: 'z' }]);
  assert.deepEqual(d.added.map(i => i.guid), ['3']); assert.deepEqual(d.removed.map(i => i.guid), ['1']);
});
test('i18n: every English key has an Arabic translation and vice versa', () => {
  const en = Object.keys(T.en), ar = Object.keys(T.ar);
  assert.deepEqual(en.filter(k => !ar.includes(k)), []); assert.deepEqual(ar.filter(k => !en.includes(k)), []);
});
test('data integrity: no certification shows unverified fees; every record has an official URL; articles link to existing related ids', () => {
  const certs = JSON.parse(readFileSync(new URL('../data/certifications.json', import.meta.url)));
  for (const c of certs) { assert.equal(c.fees, null, c.id); if (c.urlPending) assert.equal(c.url, null); else assert.match(c.url, /^https:\/\//); assert.ok(c.name.en && c.name.ar); }
  const cur = JSON.parse(readFileSync(new URL('../data/curricula.json', import.meta.url)));
  const pids = new Set(cur.programmes.map(p => p.id));
  for (const c of certs) for (const id of c.curricula || []) assert.ok(pids.has(id), `${c.id} -> ${id}`);
  for (const p of cur.programmes) { assert.ok(['official-document','official-website','official-webpage-screenshot','owner-pasted-text','training-provider-outline'].includes(p.provenance.kind), p.id); if (p.provenance.kind === 'official-website') assert.match(p.provenance.url, /^https:\/\/www\.ipscmi\.org\//, p.id); assert.ok(p.modules.length, p.id); for (const m of p.modules) for (const l of m.los) assert.ok(l.text && l.text.length > 2, `${p.id} ${m.code} ${l.no}`); }
  const cips = cur.programmes.filter(p => p.cert === 'cips');
  assert.deepEqual(cips.map(p => p.level), [2, 3, 4, 5, 6]);
  for (const p of cips.filter(p => p.level < 6)) for (const m of p.modules) { assert.match(m.code, /^L\dM\d+$/); assert.ok(m.title && m.los.length, m.code); for (const l of m.los) for (const a of l.acs) assert.ok(a.text.length > 8 && a.text.length < 260, `${m.code} ${a.no}`); }
  const arts = JSON.parse(readFileSync(new URL('../data/articles.json', import.meta.url)));
  const ids = new Set(arts.map(a => a.id));
  for (const a of arts) for (const r of a.related) assert.ok(ids.has(r), `${a.id} -> ${r}`);
  const sources = JSON.parse(readFileSync(new URL('../data/sources.json', import.meta.url)));
  for (const s of sources.filter(s => s.category === 'jobs')) assert.notEqual(s.connection, 'active', 'no job source may be marked active without a permitted feed');
});

test('issuing bodies: every offering has a known track and status, and links resolve', async () => {
  const { readFile } = await import('node:fs/promises');
  const b = JSON.parse(await readFile(new URL('../data/bodies.json', import.meta.url)));
  const certs = new Set(JSON.parse(await readFile(new URL('../data/certifications.json', import.meta.url))).map(c => c.id));
  const progs = new Set(JSON.parse(await readFile(new URL('../data/curricula.json', import.meta.url))).programmes.map(p => p.id));
  for (const body of b.bodies) {
    assert.ok(body.url || body.urlPending, body.id + ' needs url or urlPending');
    for (const o of body.offerings) {
      assert.ok(['procurement', 'supply-chain'].includes(o.track), o.code);
      assert.ok(['verified-document', 'listed-official', 'owner-supplied', 'secondary'].includes(o.status), o.code);
      assert.ok(body.tracks.includes(o.track), `${body.id} ${o.code} track not declared on body`);
      if (o.cert) assert.ok(certs.has(o.cert), o.cert);
      if (o.prog) assert.ok(progs.has(o.prog), o.prog);
      assert.ok(!('fee' in o) && !('fees' in o), 'no fees in bodies.json until verified');
    }
  }
});

test('IPSCMI: every course shows its content from the official site, no pasted outlines remain', () => {
  const cur = JSON.parse(readFileSync(new URL('../data/curricula.json', import.meta.url)));
  const ip = cur.programmes.filter(p => p.org === 'IPSCMI');
  assert.equal(ip.length, 19);
  for (const p of ip) {
    assert.equal(p.provenance.kind, 'official-website', p.id);
    const topics = p.modules.reduce((a, m) => a + m.los.length, 0);
    const noSub = /without (further )?sub-topics/.test(p.provenance.note);
    assert.ok(topics > 0 || noSub, `${p.id} has no topics`);
  }
  assert.ok(!cur.programmes.some(p => p.provenance.kind === 'training-provider-outline'));
});

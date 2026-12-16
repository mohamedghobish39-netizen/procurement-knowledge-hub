import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildDigest, pickNews, change, esc } from '../monitor/digest.mjs';

const read = async f => JSON.parse(await readFile(new URL('../data/' + f, import.meta.url), 'utf8'));
const now = new Date('2026-12-16T05:00:00Z');
const n = (i, lang, pub, h) => ({ id: 'n' + i, title: `T${i} <b>`, link: 'https://example.com/' + i, publisher: pub, lang, published: new Date(now - h * 36e5).toISOString() });

test('pickNews prefers the reader language, last 24 hours, one per publisher first', () => {
  const news = [n(1, 'en', 'A', 1), n(2, 'en', 'A', 2), n(3, 'ar', 'B', 3), n(4, 'ar', 'C', 4), n(5, 'en', 'D', 30), n(6, 'ar', 'B', 5)];
  const ar = pickNews(news, 'ar', now, 4);
  assert.deepEqual(ar.map(x => x.id), ['n3', 'n4', 'n1', 'n6']);
  assert.ok(!pickNews(news, 'en', now).some(x => x.id === 'n5'), 'older than 24h left out when enough recent');
});

test('change is a percentage and null without a previous value', () => {
  assert.equal(change({ value: 110, prev: 100 }).toFixed(2), '10.00');
  assert.equal(change({ value: 1 }), null);
});

test('buildDigest renders real data in both languages with an unsubscribe placeholder and escaped titles', async () => {
  const [prices, sources] = await Promise.all([read('prices/prices.json'), read('price-sources.json')]);
  const news = [n(1, 'en', 'A', 1)];
  for (const lang of ['ar', 'en']) {
    const d = buildDigest(prices, sources, news, lang, now);
    assert.ok(d.subject.includes('2026-12-16'));
    assert.ok(d.html.includes('{{UNSUB_URL}}'));
    assert.ok(d.html.includes(lang === 'ar' ? 'dir="rtl"' : 'dir="ltr"'));
    assert.ok(d.html.includes('1 USD = '), 'exchange rates shown');
    assert.ok(d.html.includes(lang === 'ar' ? 'الذهب' : 'Gold'));
    assert.ok(d.html.includes('T1 &lt;b&gt;') && !d.html.includes('T1 <b>'));
  }
});

test('buildDigest survives missing data', () => {
  const d = buildDigest(null, null, [], 'en', now);
  assert.ok(d.html.includes('No new headlines'));
  assert.equal(esc('<a "x">'), '&lt;a &quot;x&quot;&gt;');
});

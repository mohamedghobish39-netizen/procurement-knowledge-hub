import test from 'node:test';
import assert from 'node:assert/strict';
import { toNews, mergeNews, collect, canonicalLink } from '../monitor/news.mjs';
import { parseFeed } from '../js/core.js';

const rss = (items) => `<?xml version="1.0"?><rss><channel><title>x</title>${items.map(i => `<item><title><![CDATA[${i.t}]]></title><link>${i.l}</link><pubDate>${i.d}</pubDate><description><![CDATA[<p>FULL ARTICLE TEXT</p>]]></description></item>`).join('')}</channel></rss>`;
const NOW = '2026-12-14T12:00:00.000Z';

test('toNews keeps headline, link, publisher, time only', () => {
  const n = toNews({ id: 'a', name: 'Pub A', lang: 'en' }, parseFeed(rss([{ t: 'Port delays <b>ease</b>', l: 'https://a.com/x?utm_source=rss&id=1', d: 'Sun, 13 Dec 2026 10:00:00 GMT' }])), NOW);
  assert.equal(n.length, 1);
  assert.deepEqual(Object.keys(n[0]).sort(), ['firstSeen', 'id', 'lang', 'link', 'published', 'publisher', 'source', 'title']);
  assert.equal(n[0].title, 'Port delays ease');
  assert.equal(n[0].link, 'https://a.com/x?id=1');
  assert.equal(n[0].published, '2026-12-13T10:00:00.000Z');
  assert.ok(!JSON.stringify(n).includes('FULL ARTICLE TEXT'));
});

test('aggregator titles split out the publisher', () => {
  const n = toNews({ id: 'g', name: 'Google News', lang: 'ar', aggregator: true }, parseFeed(rss([{ t: 'ارتفاع تكاليف الشحن - الاقتصادية', l: 'https://news.google.com/a', d: '' }])), NOW);
  assert.equal(n[0].title, 'ارتفاع تكاليف الشحن');
  assert.equal(n[0].publisher, 'الاقتصادية');
  assert.equal(n[0].published, null);
});

test('rejects non-http links', () => { assert.equal(canonicalLink('javascript:alert(1)'), ''); });

test('mergeNews dedupes by link and title, drops old, caps, keeps firstSeen', () => {
  const prev = [{ id: 'https://a/1', title: 'Same story', published: '2026-12-13T00:00:00Z', firstSeen: '2026-12-13T01:00:00Z' }];
  const fresh = [
    { id: 'https://a/1', title: 'Same story', published: '2026-12-13T00:00:00Z', firstSeen: NOW },
    { id: 'https://b/9', title: 'Same  STORY!', published: '2026-12-14T00:00:00Z', firstSeen: NOW },
    { id: 'https://c/2', title: 'Old', published: '2026-10-01T00:00:00Z', firstSeen: NOW },
    { id: 'https://d/3', title: 'New one', published: '2026-12-14T09:00:00Z', firstSeen: NOW }];
  const m = mergeNews(prev, fresh, { keep: 300, maxAgeDays: 30, now: NOW });
  assert.equal(m.added, 2);
  assert.deepEqual(m.items.map(i => i.id), ['https://d/3', 'https://a/1']);
  assert.equal(m.items[1].firstSeen, '2026-12-13T01:00:00Z');
  assert.equal(mergeNews([], fresh, { keep: 1, now: NOW }).items.length, 1);
});

test('collect logs per-source errors without losing stored news', async () => {
  const cfg = { keep: 300, maxAgeDays: 30, sources: [{ id: 'ok', name: 'OK', lang: 'en', feed: 'u1' }, { id: 'bad', name: 'Bad', lang: 'en', feed: 'u2' }, { id: 'empty', name: 'E', lang: 'en', feed: 'u3' }] };
  const f = async u => u === 'u1' ? new Response(rss([{ t: 'Hello', l: 'https://ok/1', d: 'Mon, 14 Dec 2026 08:00:00 GMT' }])) : u === 'u2' ? new Response('no', { status: 403 }) : new Response('<rss></rss>');
  const prev = [{ id: 'https://keep/1', title: 'Kept', published: '2026-12-12T00:00:00Z', firstSeen: '2026-12-12T00:00:00Z' }];
  const r = await collect(cfg, prev, f, new Date(NOW));
  assert.deepEqual(r.runs.map(x => x.result), ['ok', 'error', 'error']);
  assert.equal(r.runs[1].error, 'HTTP 403');
  assert.equal(r.items.length, 2);
});

test('aggregator title with a trailing dash still splits the publisher', () => {
  const n = toNews({ id: 'g', name: 'G', lang: 'ar', aggregator: true }, [{ title: 'قمة العشرين تبحث سلاسل الإمداد - Fana News -', link: 'https://news.google.com/x', published: '' }], NOW);
  assert.equal(n[0].title, 'قمة العشرين تبحث سلاسل الإمداد'); assert.equal(n[0].publisher, 'Fana News');
});
test('disabled sources are skipped', async () => {
  let called = 0; const r = await collect({ sources: [{ id: 'x', enabled: false, feed: 'u' }] }, [], async () => { called++; }, new Date(NOW));
  assert.equal(called, 0); assert.equal(r.runs.length, 0);
});
import { decodeEntities } from '../monitor/news.mjs';
test('news: leftover HTML entities in feed titles are decoded', () => {
  assert.equal(decodeEntities('Driegert&#8217;s M&#038;A radar&#8230; &amp; &#x2019; &bogus;'), 'Driegert’s M&A radar… & ’ &bogus;');
});

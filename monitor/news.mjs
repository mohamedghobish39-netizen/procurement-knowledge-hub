#!/usr/bin/env node
// News collector: reads public RSS feeds listed in data/news-sources.json and keeps
// headline + source + link + publish time only (no article text, no images).
// Every run is logged per source, so the site can show honest "last fetched" labels.
// Usage: node monitor/news.mjs [dataDir]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { parseFeed } from '../js/core.js';

const UA = 'KnowledgeHubNews/0.1 (+headlines only; links back to publisher)';
const MAX_RUNS = 400;

// Some feeds double-encode entities (e.g. &amp;#8217;), so titles arrive as "isn&#8217;t": decode what is left.
const NAMED = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—' };
export const decodeEntities = s => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(parseInt(e[1].toLowerCase() === 'x' ? e.slice(2) : e.slice(1), e[1].toLowerCase() === 'x' ? 16 : 10)) : NAMED[e.toLowerCase()] ?? m);
const clean = s => decodeEntities(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 300);
export const normTitle = s => clean(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function canonicalLink(u) {
  try {
    const x = new URL(u);
    if (!/^https?:$/.test(x.protocol)) return '';
    for (const k of [...x.searchParams.keys()]) if (/^utm_|^(fbclid|gclid|mc_cid|mc_eid)$/i.test(k)) x.searchParams.delete(k);
    x.hash = '';
    return x.toString();
  } catch { return ''; }
}

// Turn feed items into news records. Google News titles end with " - Publisher": keep the publisher separately.
export function toNews(src, items, now) {
  const out = [];
  for (const it of items) {
    let title = clean(it.title), publisher = src.name;
    if (src.aggregator) { title = title.replace(/\s+-\s*$/, ''); const m = /^(.*\S)\s+-\s+([^-]{2,80})$/.exec(title); if (m) { title = m[1]; publisher = m[2].trim(); } }
    const link = canonicalLink(it.link);
    if (!title || !link) continue;
    const t = Date.parse(it.published);
    out.push({ id: link, title, link, publisher, source: src.id, lang: src.lang, published: Number.isNaN(t) ? null : new Date(t).toISOString(), firstSeen: now });
  }
  return out;
}

// Merge new items into the stored list: dedupe by link and by normalised title, keep firstSeen,
// drop items older than maxAgeDays, newest first, cap at keep.
export function mergeNews(prev, fresh, { keep = 300, maxAgeDays = 30, now = new Date().toISOString() } = {}) {
  const byLink = new Map(), titles = new Set();
  for (const n of prev) { byLink.set(n.id, n); titles.add(normTitle(n.title)); }
  let added = 0;
  for (const n of fresh) {
    if (byLink.has(n.id)) continue;
    const k = normTitle(n.title);
    if (titles.has(k)) continue;
    byLink.set(n.id, n); titles.add(k); added++;
  }
  const cutoff = Date.parse(now) - maxAgeDays * 864e5;
  const when = n => Date.parse(n.published || n.firstSeen);
  const items = [...byLink.values()].filter(n => when(n) >= cutoff).sort((a, b) => when(b) - when(a)).slice(0, keep);
  return { items, added };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function collect(cfg, prev, fetchImpl = fetch, now = new Date(), pause = fetchImpl === fetch ? 2500 : 0) {
  const at = now.toISOString(), runs = [];
  let fresh = [];
  for (const src of cfg.sources.filter(s => s.enabled !== false)) {
    const run = { source: src.id, at, result: '', http: null, items: 0 };
    try {
      // Google News rate-limits bursts: space aggregator requests out and retry once on HTTP 429.
      if (src.aggregator && pause) await sleep(pause);
      let res = await fetchImpl(src.feed, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
      if (res.status === 429 && pause) { await sleep(pause * 4); res = await fetchImpl(src.feed, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) }); }
      run.http = res.status;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const n = toNews(src, parseFeed(await res.text()), at);
      if (!n.length) throw new Error('Feed parsed but contained no items');
      run.result = 'ok'; run.items = n.length; fresh = fresh.concat(n);
    } catch (e) { run.result = 'error'; run.error = String(e.message || e).slice(0, 200); }
    runs.push(run);
  }
  const m = mergeNews(prev, fresh, { keep: cfg.keep, maxAgeDays: cfg.maxAgeDays, now: at });
  return { items: m.items, added: m.added, runs };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dataDir = path.resolve(process.argv[2] || new URL('../data', import.meta.url).pathname);
  const rj = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };
  const cfg = await rj(path.join(dataDir, 'news-sources.json'), { sources: [] });
  const out = path.join(dataDir, 'news');
  await mkdir(out, { recursive: true });
  const prev = await rj(path.join(out, 'news.json'), []);
  const r = await collect(cfg, prev);
  const runs = (await rj(path.join(out, 'runs.json'), [])).concat(r.runs).slice(-MAX_RUNS);
  await writeFile(path.join(out, 'news.json'), JSON.stringify(r.items, null, 1));
  await writeFile(path.join(out, 'runs.json'), JSON.stringify(runs, null, 1));
  for (const x of r.runs) console.log(`${x.source}: ${x.result}${x.error ? ' (' + x.error + ')' : ''} items=${x.items}`);
  console.log(`news: +${r.added}, stored ${r.items.length}`);
}

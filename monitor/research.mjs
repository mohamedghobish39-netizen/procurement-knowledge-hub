#!/usr/bin/env node
// Research collector: recent peer-reviewed articles per topic from the OpenAlex API (free, open, no key).
// Stores metadata only (title, authors, journal, date, DOI, open-access link). No abstracts or full text.
// Usage: node monitor/research.mjs [dataDir]. Optional env OPENALEX_API_KEY (free key from openalex.org/settings/api) raises the daily quota.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const API = 'https://api.openalex.org/works';
const UA = 'ProcXpertKnowledgeHub/0.6 (research listing; metadata only)';
const SELECT = 'id,doi,display_name,publication_date,authorships,primary_location,open_access,cited_by_count,type';

export function buildUrl(topic, { windowDays = 365, now = new Date(), per = 200, key = '' } = {}) {
  const from = new Date(now.getTime() - windowDays * 864e5).toISOString().slice(0, 10);
  const to = now.toISOString().slice(0, 10);
  const u = new URL(API);
  u.searchParams.set('search', topic.query);
  u.searchParams.set('filter', `from_publication_date:${from},to_publication_date:${to},type:article,primary_location.source.type:journal`);
  u.searchParams.set('per_page', String(per));
  u.searchParams.set('select', SELECT);
  if (key) u.searchParams.set('api_key', key);
  return u.toString();
}

export function toPapers(topic, results, { now = new Date(), windowDays = 365 } = {}) {
  const must = new RegExp(topic.must, 'i');
  const min = now.getTime() - windowDays * 864e5;
  const out = [];
  for (const w of results || []) {
    const title = String(w.display_name || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const src = w.primary_location?.source;
    const t = Date.parse(w.publication_date);
    if (!title || !w.doi || !src?.display_name || src.is_suspected_hijacked || (src.type && src.type !== 'journal')) continue;
    if (Number.isNaN(t) || t < min || t > now.getTime() + 864e5) continue;
    if (!must.test(title)) continue;
    const authors = (w.authorships || []).map(a => a.author?.display_name).filter(Boolean);
    out.push({
      id: w.id, doi: w.doi, title, date: w.publication_date, journal: src.display_name, core: !!src.is_core,
      authors: authors.slice(0, 3), moreAuthors: Math.max(0, authors.length - 3),
      oa: !!w.open_access?.is_oa, oaUrl: w.open_access?.oa_url || null, cited: w.cited_by_count || 0
    });
  }
  const seen = new Set();
  // Core journals (CWTS core sources, the established peer-reviewed titles) first, newest first within each group.
  return out.filter(p => !seen.has(p.doi) && seen.add(p.doi)).sort((a, b) => (b.core - a.core) || b.date.localeCompare(a.date));
}

export async function collect(cfg, fetchImpl = fetch, now = new Date(), key = process.env.OPENALEX_API_KEY || '') {
  const at = now.toISOString(), topics = [], runs = [];
  for (const tp of cfg.topics) {
    const run = { topic: tp.id, at, result: '', http: null, items: 0 };
    try {
      const get = () => fetchImpl(buildUrl(tp, { windowDays: cfg.windowDays, now, key }), { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
      let res = await get();
      if (res.status === 429 && fetchImpl === fetch) { await new Promise(r => setTimeout(r, 15000)); res = await get(); }
      run.http = res.status;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      const items = toPapers(tp, j.results, { now, windowDays: cfg.windowDays }).slice(0, cfg.perTopic || 30);
      run.result = 'ok'; run.items = items.length; run.matched = j.meta?.count ?? null;
      topics.push({ id: tp.id, items });
    } catch (e) { run.result = 'error'; run.error = String(e.message || e).slice(0, 200); topics.push({ id: tp.id, items: null }); }
    runs.push(run);
    await new Promise(r => setTimeout(r, 300));
  }
  return { topics, runs, at };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dataDir = path.resolve(process.argv[2] || new URL('../data', import.meta.url).pathname);
  const rj = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };
  const cfg = await rj(path.join(dataDir, 'research-topics.json'), { topics: [] });
  const prev = await rj(path.join(dataDir, 'research', 'papers.json'), { topics: [] });
  const r = await collect(cfg);
  // Keep the previous list for a topic whose fetch failed this time.
  const topics = r.topics.map(tp => tp.items ? tp : (prev.topics.find(p => p.id === tp.id) || { id: tp.id, items: [] }));
  await mkdir(path.join(dataDir, 'research'), { recursive: true });
  const okAny = r.runs.some(x => x.result === 'ok');
  await writeFile(path.join(dataDir, 'research', 'papers.json'), JSON.stringify({ updated: okAny ? r.at : prev.updated || null, source: 'OpenAlex (openalex.org)', topics, runs: r.runs }, null, 1));
  console.log(r.runs.map(x => `${x.topic}: ${x.result} ${x.items}${x.error ? ' ' + x.error : ''}`).join('\n'));
}

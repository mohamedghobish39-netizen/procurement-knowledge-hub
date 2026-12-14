#!/usr/bin/env node
// Source monitor: checks every source whose connection is "active" and method is "rss".
// Uses conditional requests (ETag / Last-Modified), fingerprints the item list with SHA-256,
// records every check, keeps a change history and never overwrites earlier history.
// Usage: node monitor/monitor.mjs [dataDir]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { parseFeed, fingerprintInput, diffItems } from '../js/core.js';

const dataDir = path.resolve(process.argv[2] || new URL('../data', import.meta.url).pathname);
const outDir = path.join(dataDir, 'monitor');
const UA = 'KnowledgeHubMonitor/0.1 (+polite; respects caching headers)';
const MAX_CHECKS = 300, MAX_ITEMS = 25;

const readJson = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };

export async function checkSource(src, prev = {}, fetchImpl = fetch, now = new Date()) {
  const started = now.toISOString();
  const headers = { 'user-agent': UA };
  if (prev.etag) headers['if-none-match'] = prev.etag;
  if (prev.lastModified) headers['if-modified-since'] = prev.lastModified;
  const st = { ...prev, lastCheck: started };
  const check = { source: src.id, at: started, result: '', http: null, items: 0, added: 0 };
  let change = null;
  try {
    const res = await fetchImpl(src.feed, { headers, signal: AbortSignal.timeout(20000) });
    check.http = res.status;
    if (res.status === 304) {
      check.result = 'not-modified';
    } else if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    } else {
      const xml = await res.text();
      const items = parseFeed(xml).slice(0, MAX_ITEMS);
      if (!items.length) throw new Error('Feed parsed but contained no items');
      const hash = createHash('sha256').update(fingerprintInput(items)).digest('hex');
      check.items = items.length;
      st.etag = res.headers.get('etag') || undefined;
      st.lastModified = res.headers.get('last-modified') || undefined;
      if (!prev.hash) {
        check.result = 'baseline';
        st.firstSeen = started;
      } else if (prev.hash !== hash) {
        const d = diffItems(prev.items || [], items);
        check.result = 'changed'; check.added = d.added.length;
        change = { id: `${src.id}-${started}`, source: src.id, detectedAt: started, previousHash: prev.hash, newHash: hash,
          added: d.added, removed: d.removed.map(i => ({ guid: i.guid, title: i.title })), classification: 'release', review: 'pending' };
        st.lastChange = started;
      } else {
        check.result = 'unchanged';
      }
      st.hash = hash; st.items = items; st.contentVerified = started;
    }
    st.lastSuccess = started; st.lastError = null;
  } catch (e) {
    check.result = 'error'; check.error = String(e.message || e);
    st.lastError = check.error; st.lastErrorAt = started;
  }
  return { state: st, check, change };
}

async function main() {
  const sources = await readJson(path.join(dataDir, 'sources.json'), []);
  await mkdir(outDir, { recursive: true });
  const stateFile = path.join(outDir, 'state.json'), checksFile = path.join(outDir, 'checks.json'), changesFile = path.join(outDir, 'changes.json');
  const state = await readJson(stateFile, {}), checks = await readJson(checksFile, []), changes = await readJson(changesFile, []);
  const firstDetected = await readJson(path.join(outDir, 'first-detected.json'), {});
  for (const src of sources.filter(s => s.connection === 'active' && s.method === 'rss')) {
    const r = await checkSource(src, state[src.id]);
    state[src.id] = r.state; checks.unshift(r.check);
    if (r.change) changes.unshift(r.change);
    for (const it of r.state.items || []) firstDetected[it.guid] ??= r.check.at;
    console.log(`${src.id}: ${r.check.result}${r.check.error ? ' - ' + r.check.error : ''} (${r.check.items} items)`);
  }
  // Public "latest updates" list derived only from real fetched items.
  const updates = [];
  for (const src of sources) for (const it of state[src.id]?.items || [])
    updates.push({ source: src.id, sourceName: src.name, title: it.title, url: it.link, published: it.published || null, firstDetected: firstDetected[it.guid], lastChecked: state[src.id].lastSuccess });
  updates.sort((a, b) => new Date(b.published || b.firstDetected) - new Date(a.published || a.firstDetected));
  await writeFile(stateFile, JSON.stringify(state, null, 1));
  await writeFile(checksFile, JSON.stringify(checks.slice(0, MAX_CHECKS), null, 1));
  await writeFile(changesFile, JSON.stringify(changes, null, 1));
  await writeFile(path.join(outDir, 'first-detected.json'), JSON.stringify(firstDetected));
  await writeFile(path.join(outDir, 'updates.json'), JSON.stringify(updates.slice(0, 40), null, 1));
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });

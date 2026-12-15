#!/usr/bin/env node
// Job collector. Runs only permitted routes: official APIs (keys from env vars), public employer job boards,
// job-alert emails saved in ./inbox, and nothing else. No logins, no scraping of job sites.
// Usage: node monitor/jobs.mjs [dataDir]
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { adapters, isRelevant, merge, parseAlertEmail } from '../js/jobs.js';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const dataDir = path.resolve(process.argv[2] || path.join(root, 'data'));
const readJson = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function collect(cfg, env = process.env, fetchImpl = fetch, now = new Date(), readInbox = defaultInbox, log = []) {
  const runs = [], batch = [];
  const run = async (source, fn) => {
    const r = { source, at: now.toISOString(), result: 'ok', fetched: 0, relevant: 0 };
    try { const jobs = await fn(); r.fetched = jobs.length; const rel = jobs.filter(isRelevant); r.relevant = rel.length; batch.push(...rel); }
    catch (e) { r.result = e.code === 'NOKEY' ? 'not-configured' : 'error'; r.error = String(e.message || e); }
    runs.push(r);
  };
  const need = k => { if (!env[k]) { const e = new Error(`Set ${k} to enable`); e.code = 'NOKEY'; throw e; } return env[k]; };
  const getJson = async (url, opts = {}) => { const res = await fetchImpl(url, { ...opts, signal: AbortSignal.timeout(20000) }); if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); };

  // Jooble limits how many requests a key may send, so each Jooble site is queried at most every cfg.jooble.everyHours.
  const hostLast = {};
  for (const r of [...log].reverse()) if (r.source === 'jooble' && r.hostsOk) Object.assign(hostLast, r.hostsOk);
  const due = h => !cfg.jooble?.everyHours || !hostLast[h] || now - new Date(hostLast[h]) >= cfg.jooble.everyHours * 3600e3 - 600e3;
  const hostsOk = {};
  if (cfg.jooble?.enabled) await run('jooble', async () => {
    // Each location may name its Jooble country site (e.g. sa.jooble.org); the global jooble.org indexes few Gulf jobs.
    // A Jooble key works only on the site it was issued for, so a country site needs its own key (l.keyEnv); without it that site is skipped.
    const main = need(cfg.jooble.keyEnv), all = [], errs = [], per = {};
    let calls = 0;
    for (const l of cfg.jooble.locations) {
      const host = typeof l === 'string' ? 'jooble.org' : l.host || 'jooble.org', loc = typeof l === 'string' ? l : l.location || '';
      const key = typeof l === 'string' || !l.keyEnv ? main : env[l.keyEnv];
      if (!key) continue;
      if (!due(host)) { console.log(`jooble ${host}: skipped, last run ${hostLast[host]}`); continue; }
      for (const kw of cfg.jooble.keywords || cfg.keywords) {
        calls++;
        try {
          const r = await getJson(`https://${host}/api/${encodeURIComponent(key)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ keywords: kw, location: loc }) });
          const got = adapters.jooble(r, now, host); all.push(...got); per[host] = (per[host] || 0) + got.length; hostsOk[host] = now.toISOString();
        } catch (e) { errs.push(`${host}: ${e.message || e}`); }
        await sleep(fetchImpl === fetch ? 1200 : 0);
      }
    }
    if (env.JOBS_VERBOSE !== '0') for (const [h, n] of Object.entries(per)) console.log(`jooble ${h}: ${n} results`);
    if (errs.length) console.log(`jooble: ${errs.length}/${calls} queries failed, e.g. ${[...new Set(errs)].slice(0, 3).join('; ')}`);
    // Fail the run when every site was blocked; a site that worked still counts (keys have separate limits).
    if (!calls) return all;
    if (!Object.keys(hostsOk).length) throw new Error(`${errs.length}/${calls} queries failed, e.g. ${errs[0]}`);
    return all;
  });
  if (runs.at(-1)?.source === 'jooble' && Object.keys(hostsOk).length) runs.at(-1).hostsOk = hostsOk;
  if (cfg.adzuna?.enabled) await run('adzuna', async () => {
    const id = need(cfg.adzuna.idEnv), key = need(cfg.adzuna.keyEnv), all = [];
    for (const c of cfg.adzuna.countries) for (const kw of cfg.keywords) {
      const r = await getJson(`https://api.adzuna.com/v1/api/jobs/${c}/search/1?app_id=${id}&app_key=${key}&results_per_page=50&what=${encodeURIComponent(kw)}`);
      all.push(...adapters.adzuna(r, now)); await sleep(300);
    }
    return all;
  });
  for (const b of cfg.greenhouse || []) await run('greenhouse:' + b, async () => adapters.greenhouse(await getJson(`https://boards-api.greenhouse.io/v1/boards/${b}/jobs?content=true`), now, b));
  for (const b of cfg.lever || []) await run('lever:' + b, async () => adapters.lever(await getJson(`https://api.lever.co/v0/postings/${b}?mode=json`), now, b));
  if (cfg.emailDir) await run('email-alerts', async () => {
    const mails = await readInbox(cfg.emailDir);
    if (!mails.length) { const e = new Error(`No alert emails in ${cfg.emailDir}/ yet (mailbox not connected)`); e.code = 'NOKEY'; throw e; }
    return mails.flatMap(m => parseAlertEmail(m.html, m, now));
  });
  return { runs, batch };
}

async function defaultInbox(dir) {
  const d = path.resolve(root, dir); const out = [];
  for (const f of await readdir(d).catch(() => [])) {
    if (!/\.(eml|html?)$/i.test(f)) continue;
    let raw = await readFile(path.join(d, f), 'utf8');
    if (/\.eml$/i.test(f) && /quoted-printable/i.test(raw)) raw = raw.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    out.push({ file: f, html: raw, date: (/^Date:\s*(.+)$/m.exec(raw) || [])[1] || null });
  }
  return out;
}

async function main() {
  const cfg = await readJson(path.join(dataDir, 'job-sources.json'), {});
  const out = path.join(dataDir, 'jobs'); await mkdir(out, { recursive: true });
  const store = await readJson(path.join(out, 'jobs.json'), []), log = await readJson(path.join(out, 'runs.json'), []);
  const { runs, batch } = await collect(cfg, process.env, fetch, new Date(), defaultInbox, log);
  const ok = runs.filter(r => r.result === 'ok').map(r => r.source);
  const merged = merge(store, batch, ok).filter(j => j.origin === 'manual-import' || isRelevant(j)); // drop old records the tightened relevance rule now excludes
  await writeFile(path.join(out, 'jobs.json'), JSON.stringify(merged, null, 1));
  await writeFile(path.join(out, 'runs.json'), JSON.stringify([...runs, ...log].slice(0, 300), null, 1));
  for (const r of runs) console.log(`${r.source}: ${r.result} fetched=${r.fetched} relevant=${r.relevant}${r.error ? ' - ' + r.error : ''}`);
  console.log(`store: ${merged.length} jobs`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });

// Watchdog: GitHub sometimes drops or delays scheduled runs for hours. Every hour this checks when each
// data job last succeeded and starts it by hand (workflow_dispatch) when it is overdue, unless a run is
// already queued or running. Uses only the built-in GITHUB_TOKEN.

// Workflow file -> hours allowed since the last successful run (schedule interval plus a margin).
export const JOBS = {
  'news.yml': { maxHours: 3 },          // every 2 h
  'prices.yml': { maxHours: 4 },        // every 3 h
  'monitor.yml': { maxHours: 4 },       // every 3 h (sources + jobs)
  'research.yml': { maxHours: 26 },     // daily 03:17 UTC
  'keepalive.yml': { maxHours: 26 },    // daily 06:07 UTC
  'digest.yml': { dailyAt: '03:50', graceMinutes: 25 }, // daily report must be rebuilt every morning before 7:00 Cairo
};

// runs: newest first, as the API returns them ({ status, conclusion, created_at }).
export function overdue(job, runs, now = new Date()) {
  if (runs.some(r => r.status !== 'completed')) return false; // one is already waiting or running
  const ok = runs.find(r => r.conclusion === 'success');
  const last = ok ? new Date(ok.created_at) : null;
  if (job.dailyAt) {
    const [h, m] = job.dailyAt.split(':').map(Number);
    let due = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), h, m);
    if (now < due) due -= 864e5; // before today's time: yesterday's run is the one that counts
    if (now - due < job.graceMinutes * 6e4) due -= 864e5;
    return !last || last < due;
  }
  return !last || now - last > job.maxHours * 36e5;
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN;
  const api = (p, opt = {}) => fetch(`https://api.github.com/repos/${repo}/${p}`, {
    ...opt, headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' },
  });
  const now = new Date();
  let failed = 0;
  for (const [file, job] of Object.entries(JOBS)) {
    const r = await api(`actions/workflows/${file}/runs?per_page=10&branch=main`);
    if (!r.ok) { console.log(`${file}: cannot read runs (HTTP ${r.status})`); failed++; continue; }
    const runs = (await r.json()).workflow_runs || [];
    const ok = runs.find(x => x.conclusion === 'success');
    if (!overdue(job, runs, now)) { console.log(`${file}: fine (last success ${ok?.created_at || 'none'})`); continue; }
    const d = await api(`actions/workflows/${file}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main' }) });
    console.log(`${file}: OVERDUE (last success ${ok?.created_at || 'none'}) -> started by hand: HTTP ${d.status}`);
    if (d.status !== 204) failed++;
  }
  if (failed) process.exitCode = 1; // red run in the Actions tab so a problem is visible
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

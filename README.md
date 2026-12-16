# ProcXpert · Procurement & Supply Chain Knowledge Hub

A ProcXpert initiative.
Independent platform, free for every user. Not affiliated with CIPS, ISM or ASCM.

## Run it (needs only Node.js 22+, zero npm dependencies)

```bash
npm start                 # http://localhost:8080
npm test                  # 17 unit tests (logic, monitor, i18n, data integrity)
npm run e2e               # 34 browser checks in Chrome (needs Playwright + Chrome, server running)
NODE_USE_ENV_PROXY=1 npm run monitor   # check live sources now (env var only needed behind a proxy)
JOOBLE_API_KEY=... node monitor/jobs.mjs  # collect jobs from permitted sources + ./inbox alert emails
```

Deploy free: push the folder to GitHub and enable GitHub Pages (or Cloudflare Pages, build command none, output `/`). Enable `.github/workflows/monitor.yml` to re-check sources every 3 hours.

## Folder structure

```
index.html  styles.css          app shell and design system
js/app.js                       views, router (#hash), state, admin preview
js/core.js                      pure logic: freshness, source health, ranking, TCO, search, feed parsing, diff
js/i18n.js                      English and Arabic UI strings (parity tested)
js/jobs.js                      job pipeline logic (relevance, cert classification, dedupe, adapters, email/import parsing)
data/curricula.json             CIPS L2–L6, ASCM, IPSCMI, provider outlines, each with provenance
data/market-reference.json      cited CIPS Salary Guide 2026 facts
monitor/jobs.mjs                job collector (permitted sources only)
data/*.json                     certifications, CIPS tree, articles, glossary, source registry
data/monitor/*.json             REAL monitor output: state, checks log, change history, updates
monitor/monitor.mjs             source monitor (RSS/Atom, ETag/Last-Modified, SHA-256, diff, history)
tests/                          node:test unit tests + Playwright e2e
scripts/serve.mjs               zero-dependency static server
docs/schema.sql                 target PostgreSQL schema (27 tables)
docs/screenshots/               screenshots from the e2e run
.github/workflows/monitor.yml   scheduled monitor (inactive until pushed to GitHub)
```

## What is real, simulated or pending

| Item | Status |
|---|---|
| Two PyPI RSS feeds (Open Contracting Partnership: OCDS Kit, OCDS Extension Registry) | **Active and verified**: fetched for real, baseline stored, second run returned HTTP 304 (conditional request worked) |
| CIPS, ISM, ASCM official pages | **Not connected**: not reachable from this build environment; terms review needed before automated checks |
| LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf | **Not connected / Awaiting API**: no permitted open API; no scraping. No job data shown anywhere |
| Admin job import (paste links or `title \| company \| location \| link`) | **Working** in the preview (saved in your browser only); classifies CIPS/CPSM/CSCP/CPIM/CLTD as Required / Preferred / Mentioned, detects KSA/GCC country, de-duplicates |
| Jooble API (covers KSA + GCC) | Connector **built and tested** on documented response shapes; inactive until a free `JOOBLE_API_KEY` is set. Not reachable from this build environment |
| Adzuna API | Built and tested; disabled: Adzuna has no Saudi/GCC coverage (global tier only) |
| Greenhouse / Lever employer boards | Built and tested; add employer board names in `data/job-sources.json` |
| Job-alert email ingester | Parser **built and tested on synthetic samples**; needs a dedicated mailbox and real LinkedIn/Bayt/GulfTalent alert emails to confirm formats |
| Automated login to LinkedIn/Bayt/etc. with your account | **Not built, by design**: it breaks those sites' terms and risks your account being banned |
| Certification facts (fees, exams, renewal, duration) | Shown as "Not yet verified" until checked against the official site. Summaries are flagged as independent and pending verification |
| CIPS curriculum (L2–L6) | **Extracted from the official syllabus PDFs you supplied**: 40 modules, 102 learning outcomes, 325 assessment criteria, each with page reference; credits, learning hours and exam type per module. L6 has module table only (its spec has no learning outcomes). Indicative content deliberately not reproduced (copyright). Extraction is automatic: spot-check against the PDFs |
| ASCM CPIM, CSCP, CLTD, CTSC topics | From your screenshots of ASCM pages; topic headings only |
| IPSCMI CIPP, CIPM, CIPC, CISCP, CISCM, CISCC | From text you pasted; labelled "Owner-supplied, unverified"; official website not yet confirmed |
| Training-provider outlines (CIPP 16-module course, Arabic CIPM diploma) | Kept, but labelled as provider outlines, not official syllabuses |
| Prices page (`#prices`, open to visitors) | **Active**: `monitor/prices.py` every 3 hours (`.github/workflows/prices.yml`). Exchange rates from the Central Bank of Egypt, SAMA, the Central Bank of the UAE and the ECB via the free Frankfurter API (daily); Brent, WTI and Henry Hub spot prices from the EIA history files (daily, about a week late); daily gold, silver, platinum and palladium from the Central Bank of Azerbaijan (via Frankfurter). World Bank monthly averages are parked (owner: daily items only; `enabled: false` in data/price-sources.json). Every figure shows its source and the date it refers to; old data is flagged, never shown as current. LME prices are link-out only (licence needed to republish). Not live trading prices |
| CIPS Salary Guide 2026 | 6 cited facts with PDF page numbers (shown on CIPS page and Jobs page) |
| Library articles | Original author drafts, labelled "pending SME review" |
| Comparison scores | Author's editorial estimates (1–5), labelled as not official. Market demand, cost, duration show "No data yet" and are excluded from ranking |
| Scheduled checks | Workflow written, **not running** (needs a GitHub repo). The preview shows the last real run; it does not re-check by itself |
| Admin | Preview only: no sign-in; reviews/verification marks saved in the browser |
| Accounts, registration, dashboards, notifications | Not built yet (schema ready) |

## Test results (run 2026-12-14)
- Unit: 27/27 pass (`npm test`), including 10 for the jobs pipeline and curriculum data integrity.
- Browser e2e: 46/46 pass (adds jobs, admin import, CIPS hub levels, curricula pages, provenance labels, salary-guide citations, curriculum search) — every route renders, Arabic RTL + persistence, search EN/AR, empty states, compare preset re-ranking, TCO recalculation, admin search analytics, mobile (390px) no horizontal overflow, mobile menu, zero console errors.

## Cost and dependency register

| Item | Cost | Limits / notes |
|---|---|---|
| Runtime code | Free, no npm dependencies | Node 22 built-ins only |
| Google Fonts (Archivo, IBM Plex Sans Arabic) | Free (OFL) | Can self-host to remove the external call |
| GitHub Pages hosting | Free | Public repo on Free plan (private needs paid plan); 1 GB site, ~100 GB/month soft bandwidth |
| Cloudflare Pages (alternative) | Free tier | 500 builds/month; no card required |
| GitHub Actions monitor | Free | Public repos free; private 2,000 min/month on Free. Cron can be delayed |
| Frankfurter API, EIA history files, World Bank Pink Sheet | Free, no key | Prices collector; needs Python packages `xlrd` and `openpyxl` in the workflow only |
| PyPI RSS | Free, public | Be polite; conditional requests used |
| Claude artifact preview | Included | Private to you; static snapshot |
| Domain | Not purchased | Use the free provider subdomain unless you approve one |
| Next stage DB/auth (proposed: self-hosted PostgreSQL or Supabase free tier) | Free tier has pause-after-inactivity and size limits | Not activated; needs your approval |

## Security considerations
- No secrets exist in the code; the monitor needs no keys. Future keys go in server env vars only.
- All dynamic text is HTML-escaped before rendering (feed titles are untrusted).
- Static server blocks path traversal and dotfiles.
- No tracking, no cookies; local storage only for preferences.
- Not yet done: real authentication, server-side RBAC, rate limiting, audit log, backups. The admin preview must not be exposed as a real admin.

## Recommended next stage
1. Create a GitHub repo, enable Pages + the monitor workflow (real scheduled checks).
2. Verify certification facts against official pages and fill fees/exams with check dates.
3. Upload CIPS documents to populate modules/topics with source references.
4. Add back end: PostgreSQL + auth (registration, dashboard, consent, PDPL data rights), real admin with roles and audit log.
5. Job data via permitted routes only: employer public job-board APIs (Greenhouse/Lever) and reviewed manual imports.
6. Arabic translation of full article bodies; self-hosted Umami for privacy-friendly analytics.

## v0.4 (2026-12-14)
- **Registration (live backend):** Supabase free project `sxwfgxwqzitklpuulswo` (ProcXpert org, Frankfurt). Schema in `supabase/migrations/001_registration.sql`, RLS checked with a rolled-back SQL test (user B sees 0 of user A's rows; non-admin `is_admin()` = false). Account page: sign up/in, profile, three separate consents (privacy required; contact and marketing optional), data download, account deletion, password reset. Admin > Users lists registrations with CSV export (formula-injection safe). supabase-js 2.120.0 vendored in `js/vendor` (MIT).
- **News:** `monitor/news.mjs` + `data/news-sources.json` (8 public RSS feeds, all *unverified* until the first GitHub Actions run because this build environment cannot reach them). Stores headline, publisher, link, time only.
- **Certifications by issuing body:** `data/bodies.json` — 7 bodies (CIPS, ISM, ASCM, IPSCMI, CSCMP, UPPCC, ISCEA), 46 credentials, procurement / supply chain tracks, each with a source label.
- **Schedules:** `news.yml` (2h), `monitor.yml` (3h), `keepalive.yml` (daily DB ping), `backup.yml` (weekly, encrypted, needs secrets).
- **Tests:** 40/40 unit, 63/63 browser (account flow tested against a mocked Supabase API; the real API is unreachable from the build environment).
- **Go-live steps for the owner:** `docs/GO_LIVE.md`.

## CV review (2026-12-15, menu tab `#cv-review`, members only)
- Upload a CV (PDF or .docx) or paste text; get a score out of 100, a score per CV section (contact, summary, experience, education, skills, certifications) and per criterion (A–I), strengths, weaknesses, whole-CV fixes, and line-by-line red marks with a suggested rewrite built from the user's own words. Numbers are never invented: they are left as `[placeholders]`.
- One click applies a suggestion; the user can edit the text, re-check, and export the edited CV (Word .docx, plain text) or print the marked-up report to PDF.
- Everything runs in the browser: the file is never uploaded or stored. English and Arabic CVs (including Arabic PDFs stored in visual order) and two-column PDFs are handled.
- Code: `js/cv.js` (rule engine, sources, DOCX writer), `js/cv-parse.js` (PDF.js / mammoth, vendored under `js/vendor/`), `js/cv-view.js`, `js/cv-i18n.js`. Tests: `tests/cv.test.mjs`.
- Standards and sources: `/mnt/project-files/knowledge-hub/cv-review/CV_STANDARDS.md` (project files). The weights are ProcXpert's own design.
- Licences: PDF.js 6.5.438 (Apache-2.0), mammoth 1.13.1 (BSD-2-Clause).

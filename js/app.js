import { T } from './i18n.js';
import { freshness, sourceHealth, rank, tco, savings, search } from './core.js';
import { parseImport, merge, analytics, isRelevant, filterJobs, jobField, jobLevel, jobCity } from './jobs.js';
import { SUPABASE, POLICY_VERSION, ACCESS, FOUNDER } from './config.js';
import { validateProfile, validPassword, toCSV, EMAIL_RE } from './account.js';
import { advise, AREAS } from './advisor.js';
import { SECTORS, sectorsOf } from './sectors.js';
import { isOld, change, decimals, sparkPoints } from './prices.js';
import { cvView, drawCV } from './cv-view.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k, d) { try { const v = localStorage.getItem('pkh:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pkh:' + k, JSON.stringify(v)); } catch {} }
};

let L = store.get('lang', 'en');
const t = k => T[L][k] ?? T.en[k] ?? k;
const tx = o => (o && typeof o === 'object') ? (o[L] ?? o.en) : o;
const fmtDate = d => d ? new Date(d).toLocaleString(L === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : t('never');
const fmtDay = d => d ? new Date(d).toLocaleDateString(L === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { dateStyle: 'medium' }) : t('never');
const num = (n, dp = 0) => Number(n).toLocaleString(L === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { maximumFractionDigits: dp, minimumFractionDigits: dp });

const STATUS_CLASS = { verified: 'p-ok', active: 'p-ok', 'recently-updated': 'p-info', 'under-review': 'p-warn', 'update-detected': 'p-info', unavailable: 'p-bad', error: 'p-bad', overdue: 'p-bad', stale: 'p-bad', archived: 'p-mute', 'not-connected': 'p-mute', 'awaiting-api': 'p-warn', demo: 'p-info', manual: 'p-mute', 'never-checked': 'p-warn' };
const pill = (key, label) => `<span class="pill ${STATUS_CLASS[key] || 'p-mute'}">${esc(label)}</span>`;
const stPill = s => pill(s, t('st_' + s));
const cnPill = s => pill(s, t('cn_' + s));

// ---------- data ----------
const D = {};
async function load() {
  const get = async (f, d) => { try { const r = await fetch(f); if (!r.ok) throw 0; return await r.json(); } catch { return d; } };
  [D.certs, D.articles, D.glossary, D.sources, D.state, D.checks, D.changes, D.updates] = await Promise.all([
    get('data/certifications.json', []), get('data/articles.json', []), get('data/glossary.json', []),
    get('data/sources.json', []), get('data/monitor/state.json', {}), get('data/monitor/checks.json', []), get('data/monitor/changes.json', []), get('data/monitor/updates.json', [])]);
  [D.news, D.newsRuns, D.newsSrc, D.bodies] = await Promise.all([get('data/news/news.json', []), get('data/news/runs.json', []), get('data/news-sources.json', { sources: [] }), get('data/bodies.json', { bodies: [] })]);
  [D.cases, D.papers, D.rtopics] = await Promise.all([get('data/cases.json', { cases: [] }), get('data/research/papers.json', { topics: [] }), get('data/research-topics.json', { topics: [] })]);
  [D.jobs, D.jobRuns, D.cur, D.market] = await Promise.all([get('data/jobs/jobs.json', []), get('data/jobs/runs.json', []), get('data/curricula.json', { programmes: [] }), get('data/market-reference.json', null)]);
  [D.prices, D.priceSrc] = await Promise.all([get('data/prices/prices.json', null), get('data/price-sources.json', null)]);
  // Apply admin verification overrides saved in this browser (preview only).
  const ver = store.get('verified', {});
  for (const c of D.certs) if (ver[c.id]) c.lastVerified = ver[c.id];
}

function searchDocs() {
  const docs = [];
  for (const c of D.certs) docs.push({ type: 'cert', id: 'cert-' + c.id, title: `${c.short} ${tx(c.name)}`, text: [c.name.en, c.name.ar, c.org, c.summary.en, c.summary.ar, c.focus].join(' ') });
  for (const p of D.cur.programmes) {
    docs.push({ type: 'prog', id: 'prog-' + p.id, title: p.name, text: p.org + ' ' + p.cert });
    for (const m of p.modules) {
      docs.push({ type: 'module', id: 'prog-' + p.id, title: `${m.code} ${m.title}`, text: `${p.name} ${m.summary || ''}` });
      for (const l of m.los) docs.push({ type: 'lo', id: 'prog-' + p.id, title: `${m.code} ${l.no} ${l.text}`, text: `${p.name} ${m.title} ${(l.acs || []).map(a => a.text).join(' ')}` });
    }
  }
  for (const b of D.bodies.bodies || []) for (const o of b.offerings) docs.push({ type: 'cert', id: o.cert ? 'cert-' + o.cert : 'certifications', title: `${o.code} · ${o.name} (${b.short})`, text: [b.name.en, b.name.ar, o.details?.en, o.details?.ar].join(' ') });
  for (const a of D.articles) docs.push({ type: 'article', id: 'article-' + a.id, title: tx(a.title), text: [a.title.en, a.title.ar, a.summary.en, a.summary.ar, ...a.body, t('lcat_' + a.category)].join(' ') });
  for (const c of D.cases.cases || []) docs.push({ type: 'case', id: 'case-' + c.id, title: tx(c.title), text: [c.title.en, c.title.ar, c.summary.en, c.summary.ar, ...c.facts.en, ...c.lessons.en, ...c.facts.ar].join(' ') });
  for (const tp of D.papers.topics || []) for (const x of tp.items || []) docs.push({ type: 'paper', id: 'library', title: x.title, text: x.journal + ' ' + x.authors.join(' '), url: x.doi });
  return docs;
}

// ---------- views ----------
const V = {};
let searchQ = '';

V.home = () => {
  const offers = (D.bodies.bodies || []).reduce((n, b) => n + b.offerings.length, 0);
  const papers = (D.papers.topics || []).reduce((n, tp) => n + (tp.items || []).length, 0);
  const cases = (D.cases.cases || []).length;
  return `<div class="hero">
    <div><p class="eyebrow">${esc(t('hero_eyebrow'))}</p><h1>${esc(t('hero_title'))}</h1><p class="lead">${esc(t('hero_lead'))}</p>
      <div class="row"><a class="btn" href="#advisor">${esc(t('adv_cta'))}</a><a class="btn ghost" href="#certifications">${esc(t('nav_certs'))}</a><a class="btn ghost" href="#news">${esc(t('nav_news'))}</a></div>
      <div class="kpis"><div><b>${offers}</b><span>${esc(t('k_offers'))}</span></div><div><b>${(D.bodies.bodies || []).length}</b><span>${esc(t('k_bodies'))}</span></div><div><b>${D.news.length}</b><span>${esc(t('k_news'))}</span></div><div><b>${papers + cases}</b><span>${esc(t('k_research'))}</span></div></div>
    </div>
    <div class="brandcard"><picture><source srcset="assets/logo-dark.png" media="(prefers-color-scheme: dark)"><img src="assets/logo.png" alt="ProcXpert" width="420" height="154"></picture>
      <ul class="ticks">${['hero_b1', 'hero_b2', 'hero_b3', 'hero_b4', 'hero_b5'].map(k => `<li>${esc(t(k))}</li>`).join('')}</ul></div></div>
  ${digestBox('home')}
  <section><div class="row" style="justify-content:space-between"><h2>${esc(t('news_title'))}</h2><a href="#news">${esc(t('view_all'))}</a></div>${D.news.length ? `<ol class="news">${D.news.slice(0, 6).map(n => `<li><a href="${esc(n.link)}" target="_blank" rel="noopener nofollow" ${n.lang === 'ar' ? 'dir="rtl" lang="ar"' : 'dir="ltr" lang="en"'}>${esc(n.title)}</a><span class="meta">${esc(n.publisher)} · ${esc(fmtDate(n.published || n.firstSeen))}</span></li>`).join('')}</ol>` : `<p class="meta">${esc(t('news_never'))}</p>`}</section>
  <section><div class="row" style="justify-content:space-between"><h2>${esc(t('cases_title'))}</h2><a href="#library" data-libtab-link="cases">${esc(t('view_all'))}</a></div>${caseGrid((D.cases.cases || []).slice(0, 3))}</section>
  <section><h2>${esc(t('home_paths'))}</h2><div class="grid">${[['advisor', 'adv_title', 'home_p_adv'], ['cv-review', 'cv_title', 'home_p_cv'], ['certifications', 'certs_title', 'home_p_certs'], ['curricula', 'cur_title', 'home_p_cur'], ['library', 'lib_title', 'home_p_lib'], ['compare', 'cmp_title', 'home_p_cmp'], ['jobs', 'jobs_title', 'home_p_jobs']].map(([h, a, b]) => `<a class="card pathcard" href="#${h}"><h3>${esc(t(a))}</h3><p class="meta">${esc(t(b))}</p></a>`).join('')}</div></section>
  <section><div class="flag red">${esc(t('free_note'))} ${esc(t('independent'))}</div></section>`;
};

function lastCheckAll() { const d = Object.values(D.state).map(s => s.lastCheck).filter(Boolean).sort(); return d.at(-1); }

function updateCards(list) {
  if (!list.length) return `<div class="empty"><h3>${esc(t('no_data'))}</h3></div>`;
  return `<div class="grid">${list.map(u => `<article class="card"><span class="tag">${esc(u.sourceName)}</span><h3><a href="${esc(u.url)}" rel="noopener" target="_blank">${esc(u.title)}</a></h3>
    <div class="meta">${esc(t('published'))}: ${esc(fmtDay(u.published))}<br>${esc(t('first_detected'))}: ${esc(fmtDate(u.firstDetected))}<br>${esc(t('last_checked'))}: ${esc(fmtDate(u.lastChecked))}</div>
    <div>${stPill(freshness({ lastVerified: u.lastChecked, verifyEveryDays: 2 }))}</div></article>`).join('')}</div>`;
}

function certGrid() {
  return `<div class="grid">${D.certs.map(c => `<article class="card"><span class="tag">${esc(c.org)}</span><h3><a href="#cert-${esc(c.id)}">${esc(tx(c.name))}</a></h3><p class="meta">${esc(tx(c.summary))}</p>
    <div class="row">${stPill(freshness(c))}<span class="meta">${esc(t('last_verified'))}: ${esc(fmtDay(c.lastVerified))}</span></div>
    <div class="row"><a class="btn sm ghost" href="#cert-${esc(c.id)}">${esc(t('details'))}</a><button class="btn sm ghost" data-cmp="${esc(c.id)}">${esc(t('compare_add'))}</button></div></article>`).join('')}</div>`;
}

const BST = { 'verified-document': 'verified', 'listed-official': 'active', 'owner-supplied': 'under-review', 'secondary': 'awaiting-api' };
V.certifications = () => {
  const tr = store.get('track', 'all');
  const bodies = (D.bodies.bodies || []).map(b => ({ ...b, offerings: b.offerings.filter(o => tr === 'all' || o.track === tr) })).filter(b => b.offerings.length);
  const total = bodies.reduce((n, b) => n + b.offerings.length, 0);
  return `<h1 style="margin-top:36px">${esc(t('certs_title'))}</h1><p class="lead">${esc(t('bodies_lead'))}</p>
  <div class="chips" role="group" aria-label="${esc(t('track'))}">${['all', 'procurement', 'supply-chain'].map(x => `<button class="chip" data-track="${x}" aria-pressed="${x === tr}">${esc(t('track_' + x))}</button>`).join('')}</div>
  <p class="meta">${bodies.length} ${esc(t('bodies_n'))} · ${total} ${esc(t('offer_n'))} · ${esc(t('checked_on'))} ${esc(fmtDay(D.bodies.checked))}</p>
  <nav class="chips bodies-jump">${bodies.map(b => `<a class="chip" href="#certifications" data-jump="body-${esc(b.id)}">${esc(b.short)} <b>${b.offerings.length}</b></a>`).join('')}</nav>
  ${bodies.map(b => `<section class="body" id="body-${esc(b.id)}"><h2>${esc(b.short)} <span class="meta" style="font-weight:400">${esc(tx(b.name))}${b.country ? ' · ' + esc(b.country) : ''}</span></h2>
    <p>${esc(tx(b.about))}</p><p class="meta">${b.url ? `${esc(t('body_site'))}: <a href="${esc(b.url)}" target="_blank" rel="noopener" dir="ltr">${esc(b.url.replace(/^https:\/\//, ''))}</a>` : esc(t('body_url_pending'))} · ${b.tracks.map(x => esc(t('track_' + x))).join(' + ')}</p>
    <table class="stack offers"><thead><tr><th>${esc(t('offer_code'))}</th><th>${esc(t('offer_name'))}</th><th>${esc(t('track'))}</th><th>${esc(t('offer_details'))}</th><th>${esc(t('source'))}</th></tr></thead><tbody>
    ${b.offerings.map(o => `<tr><td><b>${esc(o.code)}</b></td><td dir="ltr" lang="en">${esc(o.name)}${o.cert || o.prog ? `<br><span class="meta">${o.cert ? `<a href="#cert-${esc(o.cert)}">${esc(t('offer_profile'))}</a>` : ''}${o.cert && o.prog ? ' · ' : ''}${o.prog ? `<a href="#prog-${esc(o.prog)}">${esc(t('offer_syllabus'))}</a>` : ''}</span>` : ''}</td><td>${esc(t('track_' + o.track))}</td><td>${o.details ? esc(tx(o.details)) : `<span class="nv">${esc(t('offer_nodetail'))}</span>`}</td><td>${pill(BST[o.status], t('bs_' + o.status))}</td></tr>`).join('')}</tbody></table></section>`).join('')}
  <div class="flag">${esc(t('bodies_note'))}</div>
  <h2 style="margin-top:32px">${esc(t('profiles_h'))}</h2>${certGrid()}`;
};

V.cert = id => {
  const c = D.certs.find(x => x.id === id); if (!c) return V.notfound();
  const f = (k, v) => `<dt>${esc(t(k))}</dt>${v == null ? `<dd class="nv">${esc(t('not_verified'))}</dd>` : `<dd>${v}</dd>`}`;
  return `<p style="margin-top:28px"><a href="#certifications">← ${esc(t('nav_certs'))}</a></p><h1>${esc(tx(c.name))}</h1>
  <div class="row" style="margin-bottom:12px">${stPill(freshness(c))}<span class="meta">${esc(t('last_verified'))}: ${esc(fmtDay(c.lastVerified))}</span></div>
  <p class="lead">${esc(tx(c.summary))}</p><div class="flag">${esc(c.factStatus === 'verified-document' ? t('verified_flag') + ' ' + (c.verifiedFrom || '') : c.factStatus === 'owner-supplied' ? t('owner_flag') : t('summary_flag'))}</div>
  <dl class="facts">${f('org', esc(c.org))}${f('official', c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url)}</a>` : null)}${f('audience', esc(tx(c.audience)))}${f('structure', esc(tx(c.structure)))}
  ${f('exams', c.exams)}${f('fees', c.fees)}${f('membership', c.membership)}${f('renewal', c.renewal)}${f('duration', c.duration)}</dl>
  ${(c.curricula || []).length ? `<h2 style="margin-top:28px">${esc(t('curriculum'))}</h2><div class="grid">${c.curricula.map(id => D.cur.programmes.find(p => p.id === id)).filter(Boolean).map(p => `<article class="card"><h3><a href="#prog-${esc(p.id)}">${esc(p.name)}</a></h3><div>${provPill(p)}</div><span class="meta">${p.modules.length} ${esc(t('modules'))}</span></article>`).join('')}</div>` : ''}
  ${c.id === 'cips' ? marketCard() : ''}
  <p style="margin-top:20px"><button class="btn" data-cmp="${esc(c.id)}">${esc(t('compare_add'))}</button></p>`;
};

const PROV = { 'official-document': 'p-ok', 'official-website': 'p-ok', 'official-webpage-screenshot': 'p-info', 'owner-pasted-text': 'p-warn', 'training-provider-outline': 'p-mute' };
const provPill = p => pill(PROV[p.provenance.kind] === 'p-ok' ? 'active' : PROV[p.provenance.kind] === 'p-info' ? 'demo' : PROV[p.provenance.kind] === 'p-warn' ? 'under-review' : 'archived', t('pv_' + p.provenance.kind));
const meta = m => [m.type, m.credits && `${m.credits} ${t('credits')}`, m.hours && `${m.hours} ${t('hours_learning')}`, m.exam, m.examHours && `${m.examHours}${t('hours')} ${t('exam')}`, m.passMark && `${t('pass')} ${m.passMark}`, m.loCount && `${m.loCount} ${t('los')}`].filter(Boolean).map(esc).join(' · ');
function progTree(p, openFirst) {
  const dir = p.lang === 'ar' ? 'rtl' : 'ltr';
  return `<div class="tree" dir="${dir}" lang="${p.lang || 'en'}">${p.modules.map((m, i) => `<details ${openFirst && (!i || p.org === 'IPSCMI') ? 'open' : ''}><summary><b>${esc(m.code.replace(/^.*-/, ''))}</b><span>${esc(m.title)}<br><span class="meta" style="font-weight:400">${meta(m)}${m.page && p.provenance.kind === 'official-document' ? ` · ${esc(t('page'))} ${m.page}` : ''}</span></span></summary>
    ${m.summary ? `<p class="sub">${esc(m.summary)}</p>` : ''}
    ${m.los.length ? `<ol class="los">${m.los.map(l => `<li><span class="no">${esc(l.no)}</span><div><b>${esc(l.text)}</b>${l.page ? ` <span class="meta">p.${l.page}</span>` : ''}
      ${l.acs && l.acs.length ? `<ul>${l.acs.map(a => `<li><span class="no">${esc(a.no)}</span>${esc(a.text)}</li>`).join('')}</ul>` : ''}</div></li>`).join('')}</ol>` : ''}</details>`).join('')}</div>`;
}
function progHead(p) {
  return `<div class="row" style="margin:6px 0">${provPill(p)}<span class="meta">${esc(t('version'))}: ${esc(p.version)}${p.ref ? ' · Ref ' + esc(p.ref) : ''}</span></div>
  <p class="meta" style="margin:0 0 6px">${esc(t('source'))}: ${p.provenance.url ? `<a href="${esc(p.provenance.url)}" target="_blank" rel="noopener" dir="ltr">${esc(p.provenance.document)}</a>` : esc(p.provenance.document)} · ${esc(t('received'))} ${esc(fmtDay(p.provenance.received))}</p>${p.provenance.note ? `<div class="flag">${esc(p.provenance.note)}</div>` : ''}
  ${p.facts ? `<ul>${p.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
  ${p.objectives || p.audience ? `<div class="grid" style="margin:14px 0">${p.objectives ? `<article class="card"><h3>${esc(t('prog_obj'))}</h3><ul class="ticks" dir="ltr" lang="en">${p.objectives.map(f => `<li>${esc(f)}</li>`).join('')}</ul></article>` : ''}${p.audience ? `<article class="card"><h3>${esc(t('prog_aud'))}</h3><ul dir="ltr" lang="en">${p.audience.map(f => `<li>${esc(f)}</li>`).join('')}</ul></article>` : ''}</div>` : ''}`;
}
const cipsProgs = () => D.cur.programmes.filter(p => p.cert === 'cips');
V.cips = () => {
  const ps = cipsProgs(); const counts = ps.reduce((a, p) => { a.m += p.modules.length; for (const m of p.modules) { a.l += m.los.length; for (const l of m.los) a.c += (l.acs || []).length; } return a; }, { m: 0, l: 0, c: 0 });
  const sel = store.get('cipslvl', 4); const p = ps.find(x => x.level === sel) || ps[0];
  return `<h1 style="margin-top:36px">${esc(t('cips_title'))}</h1><p class="lead">${esc(t('cips_lead'))}</p>
  <div class="stats"><div><span>${esc(t('levels'))}</span><b class="big">${ps.length}</b></div><div><span>${esc(t('modules'))}</span><b class="big">${counts.m}</b></div><div><span>${esc(t('los'))}</span><b class="big">${counts.l}</b></div><div><span>${esc(t('acs'))}</span><b class="big">${counts.c}</b></div></div>
  <div class="chips" role="group">${ps.map(x => `<button class="chip" data-lvl="${x.level}" aria-pressed="${x === p}">${esc(t('level'))} ${x.level}</button>`).join('')}</div>
  ${p ? `<h2>${esc(p.name)}</h2>${progHead(p)}${progTree(p, true)}` : `<div class="empty">${esc(t('modules_empty'))}</div>`}
  <div class="flag" style="margin-top:20px">${esc(t('cips_copy'))}</div>`;
};
const ORG_ORDER = ['CIPS', 'ASCM', 'IPSCMI', 'Training provider'];
V.curricula = () => `<h1 style="margin-top:36px">${esc(t('cur_title'))}</h1><p class="lead">${esc(t('cur_lead'))}</p>
  <div class="row" style="margin-bottom:12px">${Object.keys(PROV).filter(k => D.cur.programmes.some(p => p.provenance.kind === k)).map(k => provPill({ provenance: { kind: k } })).join('')}</div>
  ${ORG_ORDER.map(o => { const ps = D.cur.programmes.filter(p => p.org === o); return ps.length ? `<section><h2>${esc(o === 'Training provider' ? t('pv_training-provider-outline') : o)}</h2><div class="grid">${ps.map(p => `<article class="card"><span class="tag">${esc(p.cert.toUpperCase())}</span><h3><a href="#prog-${esc(p.id)}">${esc(p.name)}</a></h3>
    <div>${provPill(p)}</div><span class="meta">${p.modules.length} ${esc(t('modules'))} · ${p.modules.reduce((a, m) => a + m.los.length, 0)} ${esc(t('items'))}</span></article>`).join('')}</div></section>` : ''; }).join('')}`;
V.prog = id => {
  const p = D.cur.programmes.find(x => x.id === id); if (!p) return V.notfound();
  const c = D.certs.find(x => x.id === p.cert);
  return `<p style="margin-top:28px"><a href="#curricula">← ${esc(t('cur_title'))}</a>${c ? ` · <a href="#cert-${esc(c.id)}">${esc(c.short)}</a>` : ''}</p><h1>${esc(p.name)}</h1>${progHead(p)}${progTree(p, true)}`;
};
function marketCard() {
  const m = D.market; if (!m) return '';
  return `<section><h2>${esc(t('mkt_title'))}</h2><p class="meta">${esc(m.source.title)} · ${esc(m.source.note)}</p><ul class="facts-list">${m.facts.map(f => `<li>${esc(tx(f))} <span class="meta">(PDF p.${f.page})</span></li>`).join('')}</ul></section>`;
}

const LIBTABS = ['articles', 'research', 'cases'];
V.library = () => {
  const tab = store.get('libtab', 'articles');
  const head = `<h1 style="margin-top:36px">${esc(t('lib_title'))}</h1><p class="lead">${esc(t('lib_lead'))}</p>
  <div class="tabs" role="tablist">${LIBTABS.map(x => `<button class="tab" role="tab" data-libtab="${x}" aria-selected="${x === tab}">${esc(t('lib_t_' + x))}</button>`).join('')}</div>`;
  if (tab === 'research') return head + researchView();
  if (tab === 'cases') {
    const all = D.cases.cases || [], ct = store.get('casetopic', 'all');
    const tps = SECTORS.filter(x => all.some(c => c.topics.includes(x)));
    const list = ct === 'all' ? all : all.filter(c => c.topics.includes(ct));
    return head + `<p class="meta">${esc(t('cases_lead'))}</p><div class="chips sectors" role="group"><button class="chip" data-casetopic="all" aria-pressed="${ct === 'all'}">${esc(t('all'))} (${all.length})</button>${tps.map(x => `<button class="chip" data-casetopic="${x}" aria-pressed="${ct === x}">${esc(t('sec_' + x))} (${all.filter(c => c.topics.includes(x)).length})</button>`).join('')}</div>
    <label class="fld libsearch"><span>${esc(t('cases_find'))}</span><input id="cq" type="search" dir="auto" value="${esc(LQ.c)}" placeholder="${esc(t('cases_find_ph'))}"></label>
    <div id="caselist">${caseResults(list)}</div><div class="flag">${esc(t('cases_policy'))}</div>`;
  }
  const cats = [...new Set(D.articles.map(a => a.category))];
  const cur = store.get('libcat', 'all');
  const list = D.articles.filter(a => cur === 'all' || a.category === cur);
  return head + `<div class="chips" role="group">${['all', ...cats].map(c => `<button class="chip" data-libcat="${esc(c)}" aria-pressed="${c === cur}">${esc(c === 'all' ? t('all') : t('lcat_' + c))}</button>`).join('')}</div>
  <div class="grid">${list.map(a => `<article class="card"><span class="tag">${esc(t('lcat_' + a.category))}</span><h3><a href="#article-${esc(a.id)}">${esc(tx(a.title))}</a></h3><p class="meta">${esc(tx(a.summary))}</p>${pill('under-review', t('v_author_draft'))}</article>`).join('')}</div>`;
};
const scholarUrl = q => 'https://scholar.google.com/scholar?as_ylo=' + (new Date().getFullYear() - 1) + '&q=' + encodeURIComponent(q);
function researchView() {
  const topics = D.rtopics.topics || [];
  const cur = store.get('rtopic', topics[0]?.id || 'procurement');
  const tp = topics.find(x => x.id === cur) || topics[0];
  const data = (D.papers.topics || []).find(x => x.id === tp?.id);
  const items = data?.items || [];
  const run = (D.papers.runs || []).find(r => r.topic === tp?.id);
  return `<p class="meta">${esc(t('res_lead'))}</p>
  <div class="chips" role="group">${topics.map(x => `<button class="chip" data-rtopic="${esc(x.id)}" aria-pressed="${x === tp}">${esc(t('rt_' + x.id))}</button>`).join('')}</div>
  <form class="scholar row" id="schform" role="search"><input name="q" type="search" dir="auto" aria-label="${esc(t('res_scholar_ph'))}" placeholder="${esc(t('res_scholar_ph'))}"><button class="btn">${esc(t('res_scholar_btn'))}</button></form>
  ${tp ? `<p class="row"><a class="btn sm ghost" href="${esc(scholarUrl(tp.scholar))}" target="_blank" rel="noopener">${esc(t('res_scholar_topic'))}: ${esc(t('rt_' + tp.id))} ↗</a></p>` : ''}
  <p class="meta">${D.papers.updated ? `${esc(t('res_updated'))}: ${esc(fmtDate(D.papers.updated))} · ${esc(t('res_from'))} <a href="https://openalex.org" target="_blank" rel="noopener">OpenAlex</a>` : esc(t('res_never'))}${run && run.result !== 'ok' ? ' · ' + esc(t('res_failed')) : ''}</p>
  <label class="fld libsearch"><span>${esc(t('res_find'))}</span><input id="rq" type="search" dir="auto" value="${esc(LQ.r)}" placeholder="${esc(t('res_find_ph'))}"></label>
  <div id="paperlist">${paperList(items)}</div>
  <div class="flag">${esc(t('res_policy'))}</div>`;
}
// Keyword search inside the library (research papers and case studies). Arabic letters are normalised.
const LQ = { r: '', c: '' };
const normQ = x => String(x || '').toLowerCase().replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '');
// Latin words match at the start of a word ("erp" does not match "enterprise"); Arabic words match anywhere (prefixes like ال).
const matchAll = (q, text) => { const h = normQ(text); return normQ(q).split(/\s+/).filter(Boolean).every(w => /^[a-z0-9]/.test(w) ? new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(h) : h.includes(w)); };
function paperList(items) {
  if (LQ.r.trim()) {
    const seen = new Set(); items = [];
    for (const tp of D.papers.topics || []) for (const x of tp.items || []) if (!seen.has(x.doi) && matchAll(LQ.r, [x.title, x.journal, ...(x.authors || [])].join(' '))) { seen.add(x.doi); items.push(x); }
    if (!items.length) return `<div class="empty">${esc(t('lib_nomatch'))}</div>`;
    return `<p class="meta">${esc(t('lib_found').replace('{n}', items.length))}</p>` + paperList0(items);
  }
  return paperList0(items);
}
function paperList0(items) {
  return items.length ? `<ol class="papers">${items.map(x => `<li><a href="${esc(x.doi)}" target="_blank" rel="noopener" dir="ltr" lang="en"><b>${esc(x.title)}</b></a>
    <span class="meta" dir="ltr">${esc(x.authors.join(', '))}${x.moreAuthors ? ' et al.' : ''} · <i>${esc(x.journal)}</i> · ${esc(fmtDay(x.date))}${x.cited ? ' · ' + esc(t('res_cited')) + ' ' + x.cited : ''}</span>
    <span class="row">${x.core ? pill('verified', t('res_core')) : ''}${x.oa ? pill('active', t('res_oa')) : pill('archived', t('res_paywall'))}${x.oaUrl ? `<a class="meta" href="${esc(x.oaUrl)}" target="_blank" rel="noopener">${esc(t('res_read_free'))} ↗</a>` : ''}</span></li>`).join('')}</ol>`
    : `<div class="empty"><h3>${esc(t('res_empty'))}</h3><p>${esc(t('res_empty2'))}</p></div>`;
}
function caseText(c) { return [...(c.tags || []), c.title.en, c.title.ar, c.summary.en, c.summary.ar, ...c.facts.en, ...c.facts.ar, ...c.lessons.en, ...c.lessons.ar, ...c.sources.map(x => x.label), String(c.year)].join(' '); }
function caseResults(list) {
  if (!LQ.c.trim()) return caseGrid(list);
  const hit = list.filter(c => matchAll(LQ.c, caseText(c)));
  return hit.length ? `<p class="meta">${esc(t('lib_found').replace('{n}', hit.length))}</p>` + caseGrid(hit) : `<div class="empty">${esc(t('lib_nomatch'))}</div>`;
}
function caseGrid(list) {
  if (!list.length) return `<div class="empty">${esc(t('no_data'))}</div>`;
  return `<div class="grid">${list.map(c => `<article class="card"><span class="tag">${esc(c.year)} · ${c.topics.map(x => esc(t('sec_' + x))).join(' · ')}</span><h3><a href="#case-${esc(c.id)}">${esc(tx(c.title))}</a></h3><p class="meta">${esc(tx(c.summary))}</p>${pill('verified', t('case_sourced') + ' (' + c.sources.length + ')')}</article>`).join('')}</div>`;
}
V.case = id => {
  const c = (D.cases.cases || []).find(x => x.id === id); if (!c) return V.notfound();
  const L2 = L === 'ar' ? 'ar' : 'en';
  return `<div class="article"><p style="margin-top:28px"><a href="#library" data-libtab-link="cases">← ${esc(t('cases_title'))}</a></p><span class="tag" style="color:var(--redink);font-weight:700">${esc(t('case_label'))} · ${esc(c.year)}</span>
  <h1>${esc(tx(c.title))}</h1><p class="lead">${esc(tx(c.summary))}</p>
  <h3>${esc(t('case_facts'))}</h3><ul>${c.facts[L2].map(f => `<li>${esc(f)}</li>`).join('')}</ul>
  <h3>${esc(t('case_lessons'))}</h3><ul class="ticks">${c.lessons[L2].map(f => `<li>${esc(f)}</li>`).join('')}</ul>
  <h3>${esc(t('references'))}</h3><ol>${c.sources.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener" dir="ltr">${esc(r.label)}</a></li>`).join('')}</ol>
  <div class="flag">${esc(t('cases_policy'))}</div></div>`;
};

V.article = id => {
  const a = D.articles.find(x => x.id === id); if (!a) return V.notfound();
  const rel = a.related.map(r => D.articles.find(x => x.id === r)).filter(Boolean);
  return `<div class="article"><p style="margin-top:28px"><a href="#library">← ${esc(t('lib_title'))}</a></p><span class="tag" style="color:var(--redink);font-weight:700">${esc(t('lcat_' + a.category))}</span>
  <h1>${esc(tx(a.title))}</h1><p class="lead">${esc(tx(a.summary))}</p>
  <div class="row meta" style="margin-bottom:18px">${pill('under-review', t('v_author_draft'))}<span>${esc(t('published'))}: ${esc(fmtDay(a.published))} · ${esc(t('updated'))}: ${esc(fmtDay(a.updated))}</span></div>
  ${L === 'ar' ? `<div class="flag">${esc(t('ar_body_pending'))}</div>` : ''}
  <div dir="ltr" lang="en">${a.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
  <h3>${esc(t('examples'))}</h3><div dir="ltr" lang="en">${a.examples.map(e => `<p class="flag">${esc(e)}</p>`).join('')}</div>
  ${a.refs.length ? `<h3>${esc(t('references'))}</h3><ul>${a.refs.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.label)}</a></li>`).join('')}</ul>` : ''}
  ${rel.length ? `<h3>${esc(t('related'))}</h3><ul>${rel.map(r => `<li><a href="#article-${esc(r.id)}">${esc(tx(r.title))}</a></li>`).join('')}</ul>` : ''}</div>`;
};

// ---- compare ----
const CRIT = ['relevance', 'recognition', 'procurement', 'supplychain', 'logistics', 'development', 'difficulty'];
const NODATA = ['cost', 'duration', 'ksa', 'gcc', 'global'];
const PRESETS = {
  balanced: { relevance: 3, recognition: 3, procurement: 3, supplychain: 3, logistics: 3, development: 3, difficulty: 0 },
  proc: { relevance: 4, recognition: 3, procurement: 5, supplychain: 2, logistics: 0, development: 4, difficulty: 0 },
  sc: { relevance: 4, recognition: 4, procurement: 1, supplychain: 5, logistics: 2, development: 3, difficulty: 0 },
  log: { relevance: 4, recognition: 3, procurement: 0, supplychain: 2, logistics: 5, development: 3, difficulty: 0 }
};
let W = store.get('weights', PRESETS.balanced);
let SEL = store.get('cmpsel', ['cips', 'cpsm', 'cscp']);

V.compare = () => `<h1 style="margin-top:36px">${esc(t('cmp_title'))}</h1><p class="lead">${esc(t('cmp_lead'))}</p>
  <div class="chips" role="group">${D.certs.map(c => `<button class="chip" data-sel="${esc(c.id)}" aria-pressed="${SEL.includes(c.id)}">${esc(c.short)}</button>`).join('')}</div>
  <div class="cmp"><div><h3>${esc(t('weights'))}</h3>
    <label class="f">${esc(t('preset'))}<select id="preset"><option value="">—</option>${Object.keys(PRESETS).map(p => `<option value="${p}">${esc(t('p_' + p))}</option>`).join('')}</select></label>
    ${CRIT.map(k => `<div class="wt"><label for="w-${k}">${esc(t('c_' + k))}</label><output id="o-${k}">${W[k] ?? 0}</output><input type="range" id="w-${k}" data-w="${k}" min="0" max="5" step="1" value="${W[k] ?? 0}"></div>`).join('')}
    ${NODATA.map(k => `<div class="wt" style="color:var(--mute)"><span>${esc(t('c_' + k))}</span><span style="font-size:12px">${esc(t('no_data'))}</span></div>`).join('')}
  </div><div><h3>${esc(t('ranking'))}</h3><div id="rank"></div>
    <div class="scroll" style="margin-top:24px"><table class="matrix" id="matrix"></table></div>
    <details style="margin-top:20px" open><summary><b>${esc(t('cmp_method'))}</b></summary><p class="meta" style="margin-top:8px">${esc(t('cmp_method_text'))}</p></details></div></div>`;

function drawCompare() {
  const certs = D.certs.filter(c => SEL.includes(c.id));
  const r = rank(certs, W);
  $('#rank').innerHTML = r.length ? r.map((x, i) => { const c = D.certs.find(z => z.id === x.id); return `<div class="rank"><span class="no">${i + 1}</span><a href="#cert-${esc(c.id)}"><b>${esc(c.short)}</b> <span class="meta">${esc(c.org)}</span></a>
    <div class="row" style="gap:10px"><div class="bar-t" style="flex:1"><i style="width:${x.score ? x.score / 5 * 100 : 0}%"></i></div><b>${x.score == null ? esc(t('no_data')) : num(x.score, 2)}</b></div></div>`; }).join('') : `<div class="empty">${esc(t('no_data'))}</div>`;
  $('#matrix').innerHTML = `<caption>${esc(t('cmp_caption'))}</caption><thead><tr><th></th>${certs.map(c => `<th>${esc(c.short)}</th>`).join('')}</tr></thead><tbody>${CRIT.map(k => `<tr><th scope="row">${esc(t('c_' + k))}</th>${certs.map(c => c.scores[k] == null ? `<td class="na">${esc(t('no_data'))}</td>` : `<td>${c.scores[k]} / 5</td>`).join('')}</tr>`).join('')}
    ${NODATA.map(k => `<tr><th scope="row">${esc(t('c_' + k))}</th>${certs.map(() => `<td class="na">${esc(t('no_data'))}</td>`).join('')}</tr>`).join('')}</tbody>`;
}

V.updates = () => `<h1 style="margin-top:36px">${esc(t('upd_title'))}</h1><p class="lead">${esc(t('upd_lead'))}</p>${updateCards(D.updates)}`;

V.sources = () => `<h1 style="margin-top:36px">${esc(t('src_title'))}</h1><p class="lead">${esc(t('src_lead'))}</p>
  <table class="stack"><thead><tr><th>${esc(t('s_name'))}</th><th>${esc(t('s_cat'))}</th><th>${esc(t('s_status'))}</th><th>${esc(t('s_method'))}</th><th>${esc(t('s_freq'))}</th><th>${esc(t('s_success'))}</th><th>${esc(t('s_change'))}</th><th>${esc(t('s_verified'))}</th><th>${esc(t('s_error'))}</th></tr></thead>
  <tbody>${D.sources.map(s => { const st = D.state[s.id] || {}; return `<tr><td><b>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}</b><br><span class="meta" style="font-size:12px">${esc(s.access)}</span></td>
    <td>${esc(t('cat_' + s.category))}</td><td>${cnPill(sourceHealth(s, st))}</td><td>${esc(t('m_' + s.method))}</td><td>${s.frequencyHours ? esc(t('every')) + ' ' + s.frequencyHours + esc(t('hours')) : esc(t('on_demand'))}</td>
    <td>${st.lastSuccess ? esc(fmtDate(st.lastSuccess)) : '—'}</td><td>${st.lastChange ? esc(fmtDate(st.lastChange)) : (st.firstSeen ? esc(t('none')) : '—')}</td><td>${st.contentVerified ? esc(fmtDate(st.contentVerified)) : '—'}</td><td>${st.lastError ? esc(st.lastError) : '—'}</td></tr>`; }).join('')}</tbody></table>`;

const allJobs = () => merge(D.jobs.map(j => ({ ...j })), store.get('jobsLocal', []), []).filter(j => j.origin === 'manual-import' || isRelevant(j));
const JF = { q: '', country: '', city: '', field: '', level: '', cert: '', days: '', source: '' };
const CTRY_AR = { 'Saudi Arabia': 'السعودية', 'United Arab Emirates': 'الإمارات', 'Egypt': 'مصر', 'Qatar': 'قطر', 'Kuwait': 'الكويت', 'Oman': 'عُمان', 'Bahrain': 'البحرين' };
const ctryName = k => L === 'ar' && CTRY_AR[k] || k;
const jobRows = jobs => { const hit = filterJobs(jobs, JF); return `<p class="meta" id="jcount">${esc(t('j_showing').replace('{n}', hit.length).replace('{m}', jobs.length))}</p>
  ${hit.length ? `<table class="stack"><thead><tr><th>${esc(t('j_title'))}</th><th>${esc(t('j_company1'))}</th><th>${esc(t('j_loc'))}</th><th>${esc(t('j_certs'))}</th><th>${esc(t('source'))}</th><th>${esc(t('j_detected'))}</th><th>${esc(t('status'))}</th></tr></thead><tbody>
  ${hit.map(j => `<tr><td><a href="${esc(j.url)}" target="_blank" rel="noopener"><b>${esc(j.title)}</b></a><br><span class="meta">${esc(t('jf_' + jobField(j)))} · ${esc(t('jl_' + jobLevel(j)))}</span></td><td>${esc(j.company || '—')}</td><td>${esc([jobCity(j), ctryName(j.country)].filter(Boolean).join('، ') || j.location || '—')}</td>
   <td>${Object.entries(j.certs || {}).map(([c, l]) => `${esc(c.toUpperCase())} (${esc(t(l === 'required' ? 'j_req' : l === 'preferred' ? 'j_pref' : 'j_ment'))})`).join(', ') || '—'}</td><td>${esc(j.source)}${j.local ? ` · <i>${esc(t('j_local'))}</i>` : ''}</td><td>${esc(fmtDay(j.firstDetected))}</td><td>${pill(j.status === 'active' ? 'active' : 'archived', t('st_' + j.status))}</td></tr>`).join('')}</tbody></table>`
  : `<p class="meta">${esc(t('j_nomatch'))}</p>`}`; };
const jobFilters = jobs => {
  const uniq = f => [...new Set(jobs.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const sel = (k, opts) => `<label class="fld"><span>${esc(t('jff_' + k))}</span><select data-jf="${k}"><option value="">${esc(t('all'))}</option>${opts.map(([v, l]) => `<option value="${esc(v)}"${JF[k] === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const certs = uniq(j => Object.keys(j.certs || {}).join(' ')).join(' ').split(' ').filter(Boolean);
  return `<form id="jobf" class="jobf" onsubmit="return false"><label class="fld jq"><span>${esc(t('j_find'))}</span><input id="jq" type="search" dir="auto" value="${esc(JF.q)}" placeholder="${esc(t('j_find_ph'))}"></label>
  ${sel('country', uniq(j => j.country).map(c => [c, ctryName(c)]))}
  ${sel('city', uniq(j => (!JF.country || j.country === JF.country) ? jobCity(j) : null).map(c => [c, c]))}
  ${sel('field', ['procurement', 'supplychain', 'logistics', 'planning', 'warehouse'].map(k => [k, t('jf_' + k)]))}
  ${sel('level', ['entry', 'mid', 'senior', 'manager', 'exec'].map(k => [k, t('jl_' + k)]))}
  ${sel('cert', [['any', t('jff_anycert')], ...[...new Set(certs)].sort().map(c => [c, c.toUpperCase()])])}
  ${sel('days', [['7', t('jff_d7')], ['30', t('jff_d30')]])}
  ${sel('source', uniq(j => j.source.split(':')[0]).map(s => [s, s]))}
  <button type="button" class="btn ghost sm" id="jreset">${esc(t('jff_reset'))}</button></form>`;
};
V.jobs = () => {
  const jobs = allJobs(), A = analytics(jobs);
  const js = D.sources.filter(s => s.category === 'jobs');
  const ok = js.filter(s => s.connection === 'active' || (s.id === 'admin-import' && store.get('jobsLocal', []).length)).map(s => s.name);
  const no = js.filter(s => !ok.includes(s.name)).length;
  const bars = rows => rows.length ? rows.slice(0, 8).map(([k, n]) => `<div class="wt"><span>${esc(L === 'ar' && CTRY_AR[k] || k)}</span><output>${n}</output><div class="bar-t" style="grid-column:1/-1"><i style="width:${n / rows[0][1] * 100}%"></i></div></div>`).join('') : `<p class="meta">${esc(t('no_data'))}</p>`;
  const dates = jobs.map(j => j.firstDetected).filter(Boolean).sort();
  return `<h1 style="margin-top:36px">${esc(t('jobs_title'))}</h1><p class="lead">${esc(t('jobs_lead'))}</p>
  <div class="flag"><b>${esc(t('j_coverage'))}:</b> ${esc(t('j_cov_text').replace('{ok}', ok.length ? ok.join(', ') : t('none')).replace('{no}', no))}
   ${dates.length ? `<br>${esc(t('j_period'))}: ${esc(fmtDay(dates[0]))} – ${esc(fmtDay(dates.at(-1)))}` : ''}</div>
  ${jobs.length ? `<section><h2>${esc(t('j_browse'))}</h2>${jobFilters(jobs)}<div id="joblist">${jobRows(jobs)}</div></section>
  <h2>${esc(t('j_market'))}</h2><div class="stats"><div><span>${esc(t('jobs_live'))}</span><b class="big">${A.total}</b></div><div><span>${esc(t('j_active'))}</span><b class="big">${A.active}</b></div><div><span>${esc(t('j_expired'))}</span><b class="big">${A.expired}</b></div><div><span>${esc(t('j_reposted'))}</span><b class="big">${A.reposted}</b></div><div><span>${esc(t('j_manual'))}</span><b class="big">${A.manual}</b></div><div><span>${esc(t('j_email'))}</span><b class="big">${A.fromEmail}</b></div></div>
  <div class="calc"><div><h3>${esc(t('j_cert_demand'))}</h3>${Object.keys(A.cert).length ? `<table><thead><tr><th></th><th>${esc(t('j_req'))}</th><th>${esc(t('j_pref'))}</th><th>${esc(t('j_ment'))}</th></tr></thead><tbody>${Object.entries(A.cert).map(([c, v]) => `<tr><th scope="row">${esc(c.toUpperCase())}</th><td>${v.required}</td><td>${v.preferred}</td><td>${v.mentioned}</td></tr>`).join('')}</tbody></table>` : `<p class="meta">${esc(t('no_data'))}</p>`}
    <p class="meta">${esc(t('j_related'))}: ${A.relatedOnly}</p></div>
   <div><h3>${esc(t('j_country'))}</h3>${bars(A.byCountry)}<h3>${esc(t('j_source'))}</h3>${bars(A.bySource)}</div></div>`
  : `<div class="empty"><h3>${esc(t('jobs_empty'))}</h3><p>${esc(t('jobs_empty_text'))}</p><a class="btn ghost" href="#admin" data-goimport="1">${esc(t('a_import'))}</a></div>`}
  ${marketCard()}
  ${isAdmin() ? `<section><h2>${esc(t('nav_sources'))} <span class="meta">(${esc(t('admin_only'))})</span></h2><table class="stack"><thead><tr><th>${esc(t('s_name'))}</th><th>${esc(t('s_status'))}</th><th>${esc(t('s_access'))}</th></tr></thead><tbody>
  ${js.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${cnPill(sourceHealth(s, D.state[s.id]))}</td><td>${esc(s.access)}</td></tr>`).join('')}</tbody></table>
  ${D.jobRuns.length ? `<h3 style="margin-top:20px">${esc(t('j_runs'))}</h3><table class="stack"><thead><tr><th>${esc(t('source'))}</th><th>${esc(t('last_checked'))}</th><th>${esc(t('status'))}</th><th>${esc(t('s_error'))}</th></tr></thead><tbody>${D.jobRuns.slice(0, 8).map(r => `<tr><td>${esc(r.source)}</td><td>${esc(fmtDate(r.at))}</td><td>${esc(r.result)} (${r.relevant}/${r.fetched})</td><td>${esc(r.error || '—')}</td></tr>`).join('')}</tbody></table>` : ''}</section>` : ''}`;
};

// ---- tools ----
const TCO_F = ['price', 'qty', 'install', 'freight', 'operating', 'maintenance', 'years', 'rate', 'residual', 'disposal'];
let TCO_V = store.get('tco', { a: { price: 40000, qty: 1, install: 2000, freight: 1500, operating: 6000, maintenance: 1200, years: 8, rate: 8, residual: 3000, disposal: 500 }, b: { price: 52000, qty: 1, install: 2000, freight: 1500, operating: 3500, maintenance: 900, years: 8, rate: 8, residual: 5000, disposal: 500 } });
let SAV = store.get('sav', { baseline: 120, negotiated: 108, qty: 500 });
const RFQ = ['Specification, drawings and quantities approved', 'Budget and PR approval confirmed', 'Bidder list qualified and approved', 'Commercial terms, Incoterms and payment terms stated', 'Evaluation method and weights defined before issue', 'Submission deadline, format and single point of contact set', 'Clarification log shared with all bidders', 'Local content and regulatory requirements included'];

V.tools = () => `<h1 style="margin-top:36px">${esc(t('tools_title'))}</h1>
  <section style="border:0"><h2>${esc(t('tco_title'))}</h2><div class="calc">${['a', 'b'].map(o => `<fieldset><legend>${esc(t('option'))} ${o.toUpperCase()}</legend>
    <div class="calc" style="gap:0 14px">${TCO_F.map(f => `<label class="f">${esc(t(f))}<input type="number" inputmode="decimal" step="any" data-tco="${o}.${f}" value="${esc(TCO_V[o][f])}"></label>`).join('')}</div><div class="result" id="tco-${o}"></div></fieldset>`).join('')}</div><div class="verdict" id="tco-v" aria-live="polite"></div></section>
  <section><h2>${esc(t('sav_title'))}</h2><div class="calc"><div class="calc" style="gap:0 14px">${['baseline', 'negotiated', 'qty'].map(f => `<label class="f">${esc(t(f))}<input type="number" step="any" data-sav="${f}" value="${esc(SAV[f])}"></label>`).join('')}</div><div class="result" id="sav" aria-live="polite"></div></div></section>
  <section><h2>${esc(t('checklist_title'))}</h2><ul id="rfq" style="list-style:none;padding:0">${RFQ.map((x, i) => `<li style="border-bottom:1px solid var(--line);padding:6px 0"><label style="display:flex;gap:10px;align-items:center;min-height:36px"><input type="checkbox" data-rfq="${i}" style="width:20px;min-height:20px" ${store.get('rfq', [])[i] ? 'checked' : ''}><span dir="ltr">${esc(x)}</span></label></li>`).join('')}</ul>
    <button class="btn sm ghost" id="copyrfq">${esc(t('copy'))}</button></section>
  <section id="glossary"><h2>${esc(t('gloss_title'))}</h2><label class="f" style="max-width:420px">${esc(t('gloss_filter'))}<input id="gq" type="search"></label><div id="gl"></div></section>`;

function drawTools() {
  const r = { a: tco(TCO_V.a), b: tco(TCO_V.b) };
  for (const o of ['a', 'b']) $('#tco-' + o).innerHTML = `${esc(t('upfront'))}: ${num(r[o].upfront)}<br>${esc(t('running'))}: ${num(r[o].running)}<br>${esc(t('endlife'))}: ${num(r[o].end)}<br>${esc(t('total'))}: <b>${num(r[o].total)}</b>`;
  const diff = r.a.total - r.b.total;
  $('#tco-v').textContent = diff === 0 ? '=' : `${t('option')} ${diff > 0 ? 'B' : 'A'} ${t('cheaper')} ${num(Math.abs(diff))}`;
  const s = savings(SAV.baseline, SAV.negotiated, SAV.qty);
  $('#sav').innerHTML = `${esc(t('saving'))}: <b>${num(s.amount)}</b> (${num(s.pct, 1)}%)`;
  drawGlossary();
}
function drawGlossary() {
  const q = ($('#gq')?.value || '').toLowerCase();
  const list = D.glossary.filter(g => !q || (g.en + g.ar + g.def.en + g.def.ar).toLowerCase().includes(q));
  $('#gl').innerHTML = `<dl class="facts">${list.map(g => `<dt>${esc(L === 'ar' ? g.ar : g.en)}<br><span class="meta" style="font-weight:400">${esc(L === 'ar' ? g.en : g.ar)}</span></dt><dd>${esc(tx(g.def))}</dd>`).join('')}</dl>`;
}

V.glossary = () => { setTimeout(() => $('#glossary')?.scrollIntoView(), 0); return V.tools(); };

V.search = () => {
  const r = search(searchDocs(), searchQ);
  return `<h1 style="margin-top:36px">${esc(t('search_title'))}</h1><p class="lead">${r.length} ${esc(t('results_for'))} “${esc(searchQ)}”</p>
  ${r.length ? `<div class="grid">${r.map(x => `<article class="card"><span class="tag">${esc(t('type_' + x.type))}</span><h3><a href="#${esc(x.id)}">${esc(x.title)}</a></h3></article>`).join('')}</div>` : `<div class="empty">${esc(t('no_results'))}</div>`}`;
};

// ---- admin ----
let ATAB = 'users';
V.admin = () => {
  const review = store.get('review', {});
  const tabs = ['users', 'overview', 'import', 'review', 'content', 'sources', 'search'];
  const logs = store.get('searchlog', []);
  const counts = {}; const zero = {};
  for (const l of logs) { counts[l.q] = (counts[l.q] || 0) + 1; if (!l.n) zero[l.q] = (zero[l.q] || 0) + 1; }
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const body = {
    users: () => `<div id="ausers"><div class="skel"></div></div>`,
    overview: () => `<div class="stats"><div><span>${esc(t('k_certs'))}</span><b class="big">${D.certs.length}</b></div><div><span>${esc(t('k_articles'))}</span><b class="big">${D.articles.length}</b></div>
      <div><span>${esc(t('nav_sources'))}</span><b class="big">${D.sources.length}</b></div><div><span>${esc(t('cn_active'))}</span><b class="big">${D.sources.filter(s => s.connection === 'active').length}</b></div>
      <div><span>${esc(t('a_review'))}</span><b class="big">${D.changes.filter(c => !review[c.id]).length}</b></div><div><span>${esc(t('st_under-review'))}</span><b class="big">${D.certs.filter(c => freshness(c) !== 'verified').length}</b></div></div>
      <h3>${esc(t('a_checks'))}</h3>${checksTable(D.checks.slice(0, 12))}`,
    review: () => D.changes.length ? D.changes.map(c => `<div class="card"><b>${esc(c.source)}</b><span class="meta">${esc(fmtDate(c.detectedAt))} · +${c.added.length} / −${c.removed.length}</span><ul>${c.added.map(a => `<li><a href="${esc(a.link)}" target="_blank" rel="noopener">${esc(a.title)}</a></li>`).join('')}</ul>
      <div class="row">${review[c.id] ? pill('verified', t('reviewed') + ': ' + review[c.id]) : `<button class="btn sm" data-review="${esc(c.id)}" data-v="approved">${esc(t('approve'))}</button><button class="btn sm ghost" data-review="${esc(c.id)}" data-v="rejected">${esc(t('reject'))}</button>`}</div></div>`).join('')
      : `<div class="empty"><h3>${esc(t('a_review'))}: 0</h3><p>${esc(t('none'))}</p></div>`,
    content: () => `<table class="stack"><thead><tr><th>${esc(t('nav_certs'))}</th><th>${esc(t('status'))}</th><th>${esc(t('last_verified'))}</th><th></th></tr></thead><tbody>${D.certs.map(c => `<tr><td>${esc(c.short)}</td><td>${stPill(freshness(c))}</td><td>${esc(fmtDay(c.lastVerified))}</td><td><button class="btn sm ghost" data-verify="${esc(c.id)}">${esc(t('mark_verified'))}</button></td></tr>`).join('')}</tbody></table>`,
    import: () => `<p class="meta">${esc(t('imp_help'))}</p><textarea id="imp" rows="6" aria-label="Import" style="width:100%;font:16px/1.5 var(--f);padding:10px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink)" dir="ltr"></textarea>
      <p class="row"><button class="btn" id="impbtn">${esc(t('imp_btn'))}</button><span id="impmsg" class="meta" aria-live="polite"></span></p>
      <p class="meta">${esc(t('j_local'))}: ${store.get('jobsLocal', []).length} · <a href="#jobs">${esc(t('nav_jobs'))}</a> ${store.get('jobsLocal', []).length ? `<button class="btn sm ghost" id="impclr">${esc(t('clear'))}</button>` : ''}</p>`,
    sources: () => checksTable(D.checks),
    search: () => `<div class="calc"><div><h3>${esc(t('top_searches'))}</h3>${list(top(counts))}</div><div><h3>${esc(t('zero_results'))}</h3>${list(top(zero))}</div></div><button class="btn sm ghost" id="clrlog">${esc(t('clear'))}</button>`
  };
  const list = a => a.length ? `<table><tbody>${a.map(([q, n]) => `<tr><td>${esc(q)}</td><td style="text-align:end">${n}</td></tr>`).join('')}</tbody></table>` : `<p class="meta">${esc(t('none'))}</p>`;
  return `<h1 style="margin-top:36px">${esc(t('admin_title'))}</h1><div class="flag red">${esc(t('admin_warn'))}</div>
  <div class="chips admin-tabs">${tabs.map(x => `<button class="chip" data-atab="${x}" aria-pressed="${x === ATAB}">${esc(t('a_' + x))}</button>`).join('')}</div>${body[ATAB]()}`;
};
function checksTable(rows) {
  return `<table class="stack"><thead><tr><th>${esc(t('source'))}</th><th>${esc(t('last_checked'))}</th><th>${esc(t('status'))}</th><th>HTTP</th><th>Items</th></tr></thead><tbody>${rows.map(c => `<tr><td>${esc(c.source)}</td><td>${esc(fmtDate(c.at))}</td><td>${esc(c.result)}${c.error ? ' · ' + esc(c.error) : ''}</td><td>${esc(c.http ?? '—')}</td><td>${esc(c.items)}</td></tr>`).join('')}</tbody></table>`;
}

V.about = () => {
  const F = FOUNDER;
  return `<div class="article about"><picture><source srcset="assets/logo-dark.png" media="(prefers-color-scheme: dark)"><img class="about-logo" src="assets/logo.png" alt="ProcXpert" width="300" height="110"></picture>
  <h1>${esc(t('about_h'))}</h1><p class="lead">${esc(t('about_lead'))}</p>
  ${(T[L].about_body || T.en.about_body).map(p => `<p>${esc(p)}</p>`).join('')}
  <h2>${esc(t('about_offer_h'))}</h2><div class="grid">${(T[L].about_offer || T.en.about_offer).map(([h, d]) => `<div class="card"><h3>${esc(h)}</h3><p class="meta">${esc(d)}</p></div>`).join('')}</div>
  <h2>${esc(t('about_prin_h'))}</h2><ul class="ticks">${(T[L].about_prin || T.en.about_prin).map(p => `<li>${esc(p)}</li>`).join('')}</ul>
  ${F && F.name ? `<h2>${esc(t('about_founder_h'))}</h2><div class="founder">${F.photo ? `<img src="${esc(F.photo)}" alt="${esc(tx(F.name))}" width="160" height="160">` : ''}<div><h3>${esc(tx(F.name))}</h3><p class="meta">${esc(tx(F.role))}</p><p>${esc(tx(F.bio))}</p>${F.linkedin ? `<a class="btn sm ghost" href="${esc(F.linkedin)}" target="_blank" rel="noopener">LinkedIn ↗</a>` : ''}</div></div>` : ''}
  <h2>${esc(t('about_legal_h'))}</h2><p class="meta">${esc(t('independent'))} ${esc(t('about_legal'))}</p>
  <p class="row"><a class="btn" href="#account">${esc(t('a_signup'))}</a><a class="btn ghost" href="#privacy">${esc(t('privacy'))}</a></p></div>`;
};

V.notfound = () => `<div class="empty" style="margin-top:36px"><h3>404</h3><a href="#home">${esc(t('nav_home'))}</a></div>`;


// ---------- prices ----------
const spark = (vals, label) => { const p = sparkPoints(vals); return p ? `<svg class="spark" viewBox="0 0 80 22" width="80" height="22" role="img" aria-label="${esc(label)}"><polyline points="${p}" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>` : ''; };
const chgCell = it => { const c = change(it); if (!c) return `<span class="meta">${esc(t('px_noprev'))}</span>`; const cls = c.abs > 0 ? 'up' : c.abs < 0 ? 'down' : 'flat';
  return `<span class="chg ${cls}" dir="ltr">${c.abs > 0 ? '▲ +' : c.abs < 0 ? '▼ ' : '■ '}${num(c.abs, Math.abs(c.abs) >= 100 ? 0 : Math.abs(c.abs) >= 1 ? 2 : 3)} (${c.pct > 0 ? '+' : ''}${num(c.pct, 2)}%)</span>`; };
const pxDate = d => /^\d{4}-\d{2}$/.test(d) ? new Date(d + '-15T00:00:00Z').toLocaleDateString(L === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : fmtDay(d + 'T12:00:00Z');
const pxSrc = (name, site, extra, part) => `<p class="meta px-src">${esc(t('px_source'))}: <a href="${esc(site)}" target="_blank" rel="noopener">${esc(tx(name))}</a>${extra ? ' · ' + extra : ''}${part?.fetched ? ' · ' + esc(t('px_checked')) + ': ' + esc(fmtDate(part.fetched)) : ''}</p>`;
V.prices = () => {
  const P = D.prices, S = D.priceSrc;
  if (!P || !S) return `<h1 style="margin-top:36px">${esc(t('px_title'))}</h1><div class="empty"><h3>${esc(t('px_none'))}</h3></div>`;
  const now = new Date(), oldFlag = (kind, date) => isOld(kind, date, now) ? `<div class="flag red">${esc(t('px_old'))}</div>` : '';
  const groups = S.fx.filter(g => P.fx?.[g.id]?.items?.length);
  const sel = groups.find(g => g.id === store.get('pxfx', '')) || groups[0];
  let fx = `<div class="empty"><h3>${esc(t('px_none'))}</h3></div>`;
  if (sel) {
    const part = P.fx[sel.id], local = sel.local || sel.base, latest = part.items.map(i => i.date).sort().pop();
    fx = `<div class="chips" role="group" aria-label="${esc(t('px_fx'))}">${groups.map(g => `<button class="chip" data-pxfx="${g.id}" aria-pressed="${g === sel}">${esc(g.local || g.base)} · ${esc(t('cur_' + (g.local || g.base)))}</button>`).join('')}</div>
    ${oldFlag('fx', latest)}
    <table class="stack px"><thead><tr><th>${esc(t('px_cur'))}</th><th>${esc(t('px_rate'))}</th><th>${esc(t('px_chg_d'))}</th><th>${esc(t('px_trend15'))}</th><th>${esc(t('px_date'))}</th></tr></thead><tbody>
    ${part.items.map(it => { const [from, to] = sel.base ? [sel.base, it.code] : [it.code, local];
      return `<tr><td><b>${esc(it.code)}</b> <span class="meta">${esc(t('cur_' + it.code))}</span></td><td class="num" dir="ltr">${esc(t('px_one').replace('{c}', from))} <b>${num(it.value, decimals(it.value))}</b> ${esc(to)}</td><td>${chgCell(it)}</td><td>${spark(it.spark, t('px_trend15'))}</td><td>${esc(pxDate(it.date))}</td></tr>`; }).join('')}
    </tbody></table>${pxSrc(sel.name, sel.site, `${esc(tx(sel.rateType))}, ${esc(t('px_via'))}`, part)}`;
  }
  const PM = P.precious, PMs = S.precious;
  const precious = PM?.items?.length && PMs ? `${oldFlag('fx', PM.items.map(i => i.date).sort().pop())}<table class="stack px"><thead><tr><th>${esc(t('px_item'))}</th><th>${esc(t('px_price'))}</th><th>${esc(t('px_chg_d'))}</th><th>${esc(t('px_trend15'))}</th><th>${esc(t('px_date'))}</th></tr></thead><tbody>
    ${PM.items.map(it => { const s = PMs.series.find(x => x.id === it.id); return `<tr><td><b>${esc(tx(s?.label) || it.id)}</b></td><td class="num" dir="ltr"><b>${num(it.value, 2)}</b> ${esc(it.unit)}</td><td>${chgCell(it)}</td><td>${spark(it.spark, t('px_trend15'))}</td><td>${esc(pxDate(it.date))}</td></tr>`; }).join('')}
    </tbody></table>${pxSrc(PMs.name, PMs.site, `${esc(tx(PMs.rateType))}, ${esc(t('px_via'))}`, PM)}` : `<div class="empty"><h3>${esc(t('px_none'))}</h3></div>`;
  const E = P.energy, Es = S.energy;
  const energy = E?.items?.length ? `${oldFlag('energy', E.items.map(i => i.date).sort().pop())}<table class="stack px"><thead><tr><th>${esc(t('px_item'))}</th><th>${esc(t('px_price'))}</th><th>${esc(t('px_chg_d'))}</th><th>${esc(t('px_trend15'))}</th><th>${esc(t('px_date'))}</th></tr></thead><tbody>
    ${E.items.map(it => { const s = Es.series.find(x => x.id === it.id); return `<tr><td><b>${esc(tx(s?.label) || it.id)}</b></td><td class="num" dir="ltr"><b>${num(it.value, 2)}</b> ${esc(it.unit)}</td><td>${chgCell(it)}</td><td>${spark(it.spark, t('px_trend15'))}</td><td>${esc(pxDate(it.date))}</td></tr>`; }).join('')}
    </tbody></table>${pxSrc(Es.name, Es.site, '', E)}` : `<div class="empty"><h3>${esc(t('px_none'))}</h3></div>`;
  const M = P.monthly, Ms = S.monthly;
  const monthly = M?.items?.length ? `${oldFlag('monthly', M.items.map(i => i.date).sort().pop())}${['metals', 'precious', 'energy', 'agri', 'inputs'].map(g => { const rows = M.items.filter(i => i.group === g); return rows.length ? `<h3 class="px-g">${esc(t('px_g_' + g))}</h3>
    <table class="stack px"><thead><tr><th>${esc(t('px_item'))}</th><th>${esc(t('px_avg'))}</th><th>${esc(t('px_chg_m'))}</th><th>${esc(t('px_trend12'))}</th><th>${esc(t('px_month'))}</th></tr></thead><tbody>
    ${rows.map(it => { const s = Ms.series.find(x => x.id === it.id); return `<tr><td><b>${esc(tx(s?.label) || it.id)}</b></td><td class="num" dir="ltr"><b>${num(it.value, decimals(it.value))}</b> ${esc(it.unit)}</td><td>${chgCell(it)}</td><td>${spark(it.spark, t('px_trend12'))}</td><td>${esc(pxDate(it.date))}</td></tr>`; }).join('')}
    </tbody></table>` : ''; }).join('')}${pxSrc(Ms.name, Ms.page || Ms.site, M.published ? esc(t('px_published')) + ': ' + esc(fmtDay(M.published + 'T12:00:00Z')) : '', M)}` : `<div class="empty"><h3>${esc(t('px_none'))}</h3></div>`;
  const lme = (S.linkOut || []).map(l => `<div class="card"><h3>${esc(t('px_lme_h'))}</h3><p>${esc(tx(l.note))}</p><p><a class="btn ghost sm" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(t('px_lme_btn'))}</a></p></div>`).join('');
  return `<h1 style="margin-top:36px">${esc(t('px_title'))}</h1><p class="lead">${esc(t('px_lead'))}</p><div class="flag">${esc(t('px_notlive'))}</div>
  <section><h2>${esc(t('px_fx'))}</h2><p class="meta">${esc(t('px_fx_note'))}</p>${fx}</section>
  <section><h2>${esc(t('px_precious'))}</h2><p class="meta">${esc(t('px_precious_note'))}</p>${precious}</section>
  <section><h2>${esc(t('px_energy'))}</h2><p class="meta">${esc(t('px_energy_note'))}</p>${energy}</section>
  ${S.monthly?.enabled === false ? '' : `<section><h2>${esc(t('px_monthly'))}</h2><p class="meta">${esc(t('px_monthly_note'))}</p>${monthly}</section>`}
  <section>${lme}</section>${digestBox('prices')}<p class="meta">${esc(t('px_disclaimer'))}</p>`;
};

// ---------- news ----------
const NEWS_STALE_H = 6;
V.news = () => {
  const lang = store.get('newslang', 'all'), sec = store.get('newssec', 'all');
  const srcs = D.newsSrc.sources || [];
  const srcOf = id => srcs.find(s => s.id === id);
  const lastOk = {}, lastRun = {};
  for (const r of D.newsRuns) { lastRun[r.source] = r; if (r.result === 'ok') lastOk[r.source] = r.at; }
  const latestOk = Object.values(lastOk).sort().pop();
  const ageH = latestOk ? (Date.now() - Date.parse(latestOk)) / 36e5 : null;
  const head = !latestOk ? `<div class="flag">${esc(t('news_never'))}</div>`
    : ageH > NEWS_STALE_H ? `<div class="flag red">${esc(t('news_stale'))}: ${esc(fmtDate(latestOk))}</div>`
    : `<p class="meta">${pill('active', t('news_fresh'))} ${esc(t('news_last'))}: ${esc(fmtDate(latestOk))}</p>`;
  const tagged = D.news.map(n => ({ ...n, sectors: sectorsOf(n, srcOf(n.source)) }));
  const byLang = tagged.filter(n => lang === 'all' || n.lang === lang);
  const count = k => byLang.filter(n => k === 'all' || n.sectors.includes(k)).length;
  const items = byLang.filter(n => sec === 'all' || n.sectors.includes(sec)).slice(0, 150);
  const sname = id => srcOf(id)?.name || id;
  const okN = srcs.filter(s => s.enabled !== false && lastOk[s.id]).length;
  return `<h1 style="margin-top:36px">${esc(t('news_title'))}</h1><p class="lead">${esc(t('news_lead'))}</p>${head}
  <div class="chips sectors" role="group" aria-label="${esc(t('news_sector'))}">${['all', ...SECTORS].map(x => `<button class="chip" data-newssec="${x}" aria-pressed="${x === sec}">${esc(x === 'all' ? t('all') : t('sec_' + x))} <b>${count(x)}</b></button>`).join('')}</div>
  <div class="chips">${['all', 'en', 'ar'].map(x => `<button class="chip" data-newslang="${x}" aria-pressed="${x === lang}">${esc(t('news_l_' + x))}</button>`).join('')}</div>
  ${items.length ? `<ol class="news">${items.map(n => `<li><a href="${esc(n.link)}" target="_blank" rel="noopener nofollow" ${n.lang === 'ar' ? 'dir="rtl" lang="ar"' : 'dir="ltr" lang="en"'}>${esc(n.title)}</a><span class="meta">${esc(n.publisher)} · ${esc(fmtDate(n.published || n.firstSeen))}${n.publisher !== sname(n.source) ? ' · ' + esc(t('news_via')) + ' ' + esc(sname(n.source)) : ''}${n.sectors.length ? ' · ' + n.sectors.map(x => esc(t('sec_' + x))).join(', ') : ''}</span></li>`).join('')}</ol>`
    : `<div class="empty"><h3>${esc(t('news_empty'))}</h3><p>${esc(t('news_empty2'))}</p></div>`}
  <p class="meta">${esc(t('news_src_count').replace('{n}', okN))} ${esc(t('news_policy'))}</p>
  ${digestBox('news')}
  ${isAdmin() ? `<h2>${esc(t('news_sources'))} <span class="meta">(${esc(t('admin_only'))})</span></h2><table class="stack"><thead><tr><th>${esc(t('source'))}</th><th>${esc(t('last_checked'))}</th><th>${esc(t('status'))}</th><th>Items</th></tr></thead><tbody>${srcs.map(s => { const r = lastRun[s.id]; return `<tr><td><a href="${esc(s.site)}" target="_blank" rel="noopener">${esc(s.name)}</a></td><td>${esc(r ? fmtDate(r.at) : t('never'))}</td><td>${s.enabled === false ? pill('archived', t('news_paused') + (s.statusNote ? ': ' + s.statusNote : '')) : r ? (r.result === 'ok' ? pill('active', 'OK') : pill('error', r.error || 'error')) : pill('never-checked', t('news_unverified'))}</td><td>${esc(r ? r.items : '—')}</td></tr>`; }).join('')}</tbody></table>` : ''}`;
};

// ---------- account (Supabase) ----------
let SB = null, SBerr = null, AMODE = 'signup', RECOVER = false;
let SBP = null;
function sb() { return SBP || (SBP = sbInit()); }
async function sbInit() {
  if (SB || SBerr) return SB;
  if (!SUPABASE.url || !SUPABASE.anonKey) { SBerr = 'config'; return null; }
  try {
    if (!window.supabase) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/vendor/supabase-2.120.0.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    SB = window.supabase.createClient(SUPABASE.url, SUPABASE.anonKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
    SB.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') setTimeout(() => refreshAuth().then(gateReroute), 0); if (ev === 'PASSWORD_RECOVERY') { RECOVER = true; if (location.hash !== '#account') location.hash = 'account'; else setTimeout(drawAccount, 0); } });
    // Probe reachability (the Claude preview blocks outside connections).
    const r = await Promise.race([SB.rpc('ping'), new Promise(r => setTimeout(() => r({ error: { message: 'timeout' } }), 8000))]);
    if (r.error) throw new Error(r.error.message);
  } catch (e) { SB = null; SBerr = 'unreachable'; }
  return SB;
}
const field = (k, type = 'text', extra = '') => `<label class="fld"><span>${esc(t('f_' + k))}</span><input name="${k}" type="${type}" ${extra}><em class="err" data-err="${k}"></em></label>`;
const profileForm = (p = {}) => `<form id="pform" class="form" novalidate>
  ${field('full_name', 'text', 'required autocomplete="name"')}${field('email', 'email', 'required autocomplete="email" dir="ltr"')}
  <div class="row2">${field('mobile_country_code', 'text', 'required inputmode="tel" placeholder="+20" dir="ltr" style="max-width:110px"')}${field('mobile_number', 'tel', 'required inputmode="tel" autocomplete="tel-national" dir="ltr"')}</div>
  <div class="row2">${field('country', 'text', 'autocomplete="country-name"')}${field('city')}</div>
  <div class="row2">${field('job_title', 'text', 'autocomplete="organization-title"')}${field('industry')}</div>
  ${field('years_experience', 'number', 'min="0" max="60" inputmode="numeric"')}
  ${field('current_certs', 'text', 'placeholder="MCIPS, CPSM"')}${field('desired_certs', 'text', 'placeholder="CSCP"')}${field('interests')}
  <label class="fld"><span>${esc(t('f_career_goals'))}</span><textarea name="career_goals" rows="3" maxlength="1000"></textarea></label>
  <fieldset class="consent"><legend>${esc(t('consent_h'))}</legend>
  <label><input type="checkbox" name="privacy"> ${esc(t('c_privacy'))} <a href="#privacy">${esc(t('privacy'))}</a></label><em class="err" data-err="privacy"></em>
  <label><input type="checkbox" name="contact"> ${esc(t('c_contact'))}</label>
  <label><input type="checkbox" name="marketing"> ${esc(t('c_marketing'))}</label></fieldset>
  <p class="row"><button class="btn" type="submit">${esc(t('save'))}</button><span id="pmsg" class="meta" aria-live="polite"></span></p></form>`;
function fillForm(f, p) { for (const [k, v] of Object.entries(p || {})) { const el = f.elements[k]; if (!el) continue; if (el.type === 'checkbox') el.checked = !!v; else el.value = Array.isArray(v) ? v.join(', ') : v ?? ''; } }

V.account = () => `<h1 style="margin-top:36px">${esc(t('acct_title'))}</h1><p class="lead">${esc(t('acct_lead'))}</p><div id="acct"><div class="skel"></div></div>`;
async function drawAccount() {
  const box = $('#acct'); if (!box) return;
  const c = await sb();
  if (!c) { box.innerHTML = `<div class="flag">${esc(t(SBerr === 'config' ? 'acct_off' : 'acct_unreach'))}</div><fieldset disabled class="preview-off">${profileForm()}</fieldset>`; return; }
  const { data: { session } } = await c.auth.getSession();
  if (!box.isConnected) return;
  if (!session) {
    box.innerHTML = `<div class="chips">${['signup', 'signin'].map(m => `<button class="chip" data-amode="${m}" aria-pressed="${m === AMODE}">${esc(t('a_' + m))}</button>`).join('')}</div>
    <form id="aform" class="form" novalidate>${field('email', 'email', 'required autocomplete="email" dir="ltr"')}${field('password', 'password', `required minlength="8" autocomplete="${AMODE === 'signup' ? 'new-password' : 'current-password'}" dir="ltr"`)}
    <p class="row"><button class="btn" type="submit">${esc(t('a_' + AMODE))}</button> <button class="btn ghost sm" type="button" id="forgot">${esc(t('a_forgot'))}</button><span id="amsg" class="meta" aria-live="polite"></span></p></form><p class="meta">${esc(t('acct_free'))}</p>`;
    return;
  }
  if (RECOVER) { box.innerHTML = `<form id="rform" class="form">${field('password', 'password', 'required minlength="8" autocomplete="new-password" dir="ltr"')}<p class="row"><button class="btn" type="submit">${esc(t('a_newpw'))}</button><span id="rmsg" class="meta" aria-live="polite"></span></p></form>`; return; }
  const uid = session.user.id;
  const { data: prof } = await c.from('profiles').select('*').eq('id', uid).maybeSingle();
  const { data: cons } = await c.from('consents').select('purpose,granted,at').eq('user_id', uid).order('at', { ascending: false });
  const latest = {}; for (const x of cons || []) if (!(x.purpose in latest)) latest[x.purpose] = x.granted;
  if (!box.isConnected) return; // the page changed while we were loading
  box.innerHTML = `<p class="meta">${esc(t('signed_in_as'))} <b dir="ltr">${esc(session.user.email)}</b> · <button class="btn ghost sm" id="signout">${esc(t('a_signout'))}</button></p>
  ${prof ? `<div class="flag">${esc(t('acct_saved'))}</div>` : `<div class="flag red">${esc(t('acct_complete'))}</div>`}${profileForm()}
  <h2>${esc(t('acct_data'))}</h2><p class="row"><button class="btn ghost sm" id="export">${esc(t('a_export'))}</button><button class="btn ghost sm" id="delacct">${esc(t('a_delete'))}</button><span id="dmsg" class="meta" aria-live="polite"></span></p>`;
  if ($('#pform')) fillForm($('#pform'), { email: session.user.email, ...(prof || {}), ...latest });
}
async function saveProfile(f) {
  const fd = Object.fromEntries(new FormData(f)); for (const k of ['privacy', 'contact', 'marketing']) fd[k] = f.elements[k].checked;
  const { value, errors } = validateProfile(fd);
  f.querySelectorAll('[data-err]').forEach(e => { e.textContent = errors[e.dataset.err] ? t(errors[e.dataset.err]) : ''; });
  if (Object.keys(errors).length) { $('#pmsg').textContent = t('fix_errors'); return; }
  const c = await sb(); const { data: { session } } = await c.auth.getSession();
  const uid = session.user.id;
  const r = await c.from('profiles').upsert({ id: uid, ...value });
  if (r.error) { $('#pmsg').textContent = t('save_fail') + ': ' + r.error.message; return; }
  const { data: cons } = await c.from('consents').select('purpose,granted,at').eq('user_id', uid).order('at', { ascending: false });
  const latest = {}; for (const x of cons || []) if (!(x.purpose in latest)) latest[x.purpose] = x.granted;
  const rows = ['privacy', 'contact', 'marketing'].filter(p => latest[p] !== fd[p]).map(p => ({ user_id: uid, purpose: p, granted: fd[p], policy_version: POLICY_VERSION }));
  if (rows.length) { const r2 = await c.from('consents').insert(rows); if (r2.error) { $('#pmsg').textContent = t('save_fail') + ': ' + r2.error.message; return; } }
  await refreshAuth(); if (sessionStorage.getItem('pkh:after')) { gateReroute(); return; }
  await drawAccount(); $('#pmsg') && ($('#pmsg').textContent = t('saved'));
}
async function authSubmit(f) {
  const email = f.elements.email.value.trim(), pw = f.elements.password.value, msg = $('#amsg');
  if (!EMAIL_RE.test(email)) { msg.textContent = t('v_email'); return; }
  if (!validPassword(pw)) { msg.textContent = t('v_password'); return; }
  const c = await sb(); msg.textContent = '…';
  const redirect = location.origin + location.pathname + '#account';
  const r = AMODE === 'signup' ? await c.auth.signUp({ email, password: pw, options: { emailRedirectTo: redirect } }) : await c.auth.signInWithPassword({ email, password: pw });
  if (r.error) { msg.textContent = r.error.message; return; }
  if (AMODE === 'signup' && !r.data.session) { msg.textContent = t('check_email'); return; }
  drawAccount();
}
const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
async function exportMine() {
  const c = await sb(); const { data: { session } } = await c.auth.getSession(); const uid = session.user.id;
  const [p, k, adv] = await Promise.all([c.from('profiles').select('*').eq('id', uid).maybeSingle(), c.from('consents').select('*').eq('user_id', uid), c.from('advisor_results').select('*').eq('user_id', uid)]);
  download('my-knowledge-hub-data.json', JSON.stringify({ exportedAt: new Date().toISOString(), account: { id: uid, email: session.user.email, created_at: session.user.created_at }, profile: p.data, consents: k.data, advisor_results: adv.data }, null, 2), 'application/json');
}

// ---- admin users ----
const UCOLS = ['created_at', 'full_name', 'email', 'mobile', 'country', 'city', 'job_title', 'industry', 'years_experience', 'current_certs', 'desired_certs', 'interests', 'contact', 'marketing', 'advised_cips', 'advised_top', 'advised_at'];
let USERS = null;
async function drawUsers() {
  const box = $('#ausers'); if (!box) return;
  const c = await sb();
  if (!c) { box.innerHTML = `<div class="flag">${esc(t(SBerr === 'config' ? 'acct_off' : 'acct_unreach'))}</div>`; return; }
  const { data: { session } } = await c.auth.getSession();
  if (!session) { box.innerHTML = `<div class="flag">${esc(t('u_signin'))} <a href="#account">${esc(t('nav_account'))}</a></div>`; return; }
  const r = await c.rpc('admin_list_users');
  if (r.error) { box.innerHTML = `<div class="flag red">${esc(r.error.code === '42501' ? t('u_notadmin') : r.error.message)}</div>`; return; }
  USERS = r.data;
  box.innerHTML = `<p class="row"><b>${USERS.length}</b> ${esc(t('u_count'))} · ${USERS.filter(u => u.contact).length} ${esc(t('u_contactok'))} <button class="btn sm" id="ucsv">${esc(t('u_csv'))}</button></p>
  <div class="flag">${esc(t('u_note'))}</div>
  <table class="stack"><thead><tr><th>${esc(t('f_full_name'))}</th><th>${esc(t('f_email'))}</th><th>${esc(t('f_mobile_number'))}</th><th>${esc(t('f_country'))}</th><th>${esc(t('f_job_title'))}</th><th>${esc(t('u_advised'))}</th><th>${esc(t('c_contact_s'))}</th><th>${esc(t('u_joined'))}</th></tr></thead><tbody>
  ${USERS.map(u => `<tr><td>${esc(u.full_name)}</td><td dir="ltr">${esc(u.email)}</td><td dir="ltr">${esc(u.mobile)}</td><td>${esc([u.country, u.city].filter(Boolean).join(', '))}</td><td>${esc(u.job_title || '')}</td><td>${u.advised_cips ? `<b>${esc(u.advised_cips)}</b><br><span class="meta">${esc(u.advised_top || '')}</span>` : `<span class="meta">${esc(t('u_noadvice'))}</span>`}</td><td>${u.contact ? pill('active', t('yes')) : pill('archived', t('no'))}</td><td>${esc(fmtDay(u.created_at))}</td></tr>`).join('')}</tbody></table>`;
}

V.privacy = () => `<div class="article"><h1 style="margin-top:36px">${esc(t('privacy'))}</h1><p class="meta">${esc(t('policy_ver'))}: ${POLICY_VERSION}</p>${(T[L].privacy_body || T.en.privacy_body).map(p => `<p>${esc(p)}</p>`).join('')}</div>`;

// ---------- certification advisor ----------
V.advisor = () => {
  const a = store.get('adv', { years: '', title: '', description: '', areas: [], region: 'mena', student: false });
  return `<h1 style="margin-top:36px">${esc(t('adv_title'))}</h1><p class="lead">${esc(t('adv_lead'))}</p>
  <form id="advform" class="form" novalidate>
    <div class="row2"><label class="fld"><span>${esc(t('adv_years'))}</span><input name="years" type="number" min="0" max="50" inputmode="numeric" value="${esc(a.years)}"></label>
    <label class="fld"><span>${esc(t('adv_region'))}</span><select name="region">${['mena', 'africa', 'uk', 'us', 'global'].map(r => `<option value="${r}" ${a.region === r ? 'selected' : ''}>${esc(t('rg_' + r))}</option>`).join('')}</select></label></div>
    <label class="fld"><span>${esc(t('adv_jt'))}</span><input name="title" type="text" maxlength="120" value="${esc(a.title)}" placeholder="${esc(t('adv_jt_ph'))}"></label>
    <label class="fld"><span>${esc(t('adv_desc'))}</span><textarea name="description" rows="3" maxlength="1000" placeholder="${esc(t('adv_desc_ph'))}">${esc(a.description)}</textarea></label>
    <fieldset class="consent"><legend>${esc(t('adv_areas'))}</legend><div class="areas">${AREAS.map(x => `<label><input type="checkbox" name="areas" value="${x}" ${a.areas.includes(x) ? 'checked' : ''}> ${esc(t('ar_' + x))}</label>`).join('')}</div>
    <label><input type="checkbox" name="student" ${a.student ? 'checked' : ''}> ${esc(t('adv_student'))}</label></fieldset>
    <p class="row"><button class="btn" type="submit">${esc(t('adv_go'))}</button></p></form>
  <div id="advout" aria-live="polite">${a.done ? advResults(a) : ''}</div>`;
};
function advResults(a) {
  const r = advise(a);
  const det = Object.keys(r.detected);
  const why = w => w.k === 'spec' ? t('why_spec').replace('{a}', t('ar_' + w.a)) : w.k === 'area' ? t('why_area').replace('{a}', t('ar_' + w.a)) : w.k === 'later' ? t('why_later').replace('{y}', w.y) : w.k === 'rule' ? t('rule_' + w.r) : t('why_' + w.k);
  const bodyUrl = b => (D.bodies.bodies || []).find(x => x.short === b)?.url;
  return `<h2>${esc(t('adv_results'))}</h2>
  <p class="meta">${det.length ? `${esc(t('adv_detected'))}: ${det.map(x => `<span class="pill p-info">${esc(t('ar_' + x))}</span>`).join(' ')}` : esc(t('adv_none'))}</p>
  <div class="card cipsrec"><b>${esc(t('adv_cips_h'))}: <a href="#prog-${esc(r.cips.prog)}">${esc(r.cips.code)}</a></b><p class="meta">${esc(t('adv_cips_' + r.cips.basis))}</p></div>
  ${r.picks.length ? `<ol class="picks">${r.picks.map((c, i) => `<li class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${i + 1}. ${esc(c.code)} <span class="meta" style="font-weight:400">${esc(c.body)} · ${esc(t('track_' + c.track))}</span></h3><b class="match">${c.match}% ${esc(t('adv_match'))}</b></div>
    <ul>${c.why.map(w => `<li>${esc(why(w))}</li>`).join('')}</ul>
    <p class="row">${c.cert ? `<a class="btn sm ghost" href="#cert-${esc(c.cert)}">${esc(t('offer_profile'))}</a>` : ''}${c.prog ? `<a class="btn sm ghost" href="#prog-${esc(c.prog)}">${esc(t('offer_syllabus'))}</a>` : ''}${bodyUrl(c.body) ? `<a class="btn sm ghost" href="${esc(bodyUrl(c.body))}" target="_blank" rel="noopener">${esc(t('body_site'))}</a>` : ''}</p></li>`).join('')}</ol>`
    : `<div class="empty">${esc(t('adv_empty'))}</div>`}
  <p class="meta" id="advsaved"></p><div class="flag">${esc(t('adv_disclaimer'))}</div>`;
}
async function saveAdvice(a) {
  if (!AUTH.signedIn || AUTH.mode !== 'live') return;
  const r = advise(a); const c = await sb(); const { data: { session } } = await c.auth.getSession(); if (!session) return;
  const row = { user_id: session.user.id, years_experience: Math.max(0, Math.min(50, Number(a.years) || 0)), job_title: (a.title || '').slice(0, 120), description: (a.description || '').slice(0, 1000),
    region: a.region, areas: a.areas, picks: r.picks.map(p => ({ code: p.code, body: p.body, match: p.match })), cips_level: r.cips.code };
  const x = await c.from('advisor_results').insert(row);
  if ($('#advsaved')) $('#advsaved').textContent = x.error ? t('save_fail') + ': ' + x.error.message : t('adv_saved');
}


// ---------- CV review ----------
V['cv-review'] = () => cvView(L);

// ---------- daily email report (no account needed) ----------
const DIGEST_SAMPLE = l => `data/digest/${l}.html`;
function digestBox(where) {
  const done = store.get('digest', null);
  return `<section class="digest" id="digest-${where}"><div class="digest-in"><div><h2>${esc(t('dg_h'))}</h2><p>${esc(t('dg_lead'))}</p>
    <p class="meta"><a href="${DIGEST_SAMPLE(L)}" target="_blank" rel="noopener">${esc(t('dg_sample'))}</a></p></div>
    ${done ? `<p class="digest-ok" role="status">${esc(t('dg_ok').replace('{e}', done))}</p>` : ''}
    <form class="digest-form" data-digest="${esc(where)}" novalidate><label class="sr" for="dg-${esc(where)}">${esc(t('dg_email'))}</label>
      <div class="row"><input id="dg-${esc(where)}" name="email" type="email" autocomplete="email" inputmode="email" required maxlength="254" placeholder="${esc(t('dg_ph'))}" dir="ltr">
      <button class="btn" type="submit">${esc(t('dg_btn'))}</button></div>
      <label class="check"><input type="checkbox" name="consent" required> <span>${esc(t('dg_consent'))} <a href="#privacy">${esc(t('privacy'))}</a></span></label>
      <p class="meta dg-msg" aria-live="polite"></p></form></div></section>`;
}
async function digestSubmit(f) {
  const msg = f.querySelector('.dg-msg'), email = f.elements.email.value.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) { msg.textContent = t('dg_bad'); f.elements.email.focus(); return; }
  if (!f.elements.consent.checked) { msg.textContent = t('dg_need_consent'); return; }
  const c = await sb();
  if (!c) { msg.textContent = t('dg_off'); return; }
  const btn = f.querySelector('button'); btn.disabled = true; msg.textContent = t('dg_sending');
  const r = await c.rpc('digest_subscribe', { p_email: email, p_lang: L, p_policy: POLICY_VERSION, p_source: f.dataset.digest });
  btn.disabled = false;
  if (r.error) { msg.textContent = /invalid email/.test(r.error.message) ? t('dg_bad') : t('dg_fail'); return; }
  store.set('digest', email); f.reset(); msg.textContent = t('dg_ok').replace('{e}', email);
}
V.unsub = token => `<div class="empty" style="margin-top:36px" id="unsub" data-token="${esc(token)}"><h3>${esc(t('dg_unsub_wait'))}</h3></div>`;
async function drawUnsub(token) {
  const box = $('#unsub'); if (!box) return;
  const ok = /^[0-9a-f-]{36}$/i.test(token), c = ok ? await sb() : null;
  const r = c ? await c.rpc('digest_unsubscribe', { p_token: token }) : { error: true };
  box.innerHTML = r.error || r.data !== true ? `<h3>${esc(t('dg_unsub_bad'))}</h3><p><a href="#home">${esc(t('nav_home'))}</a></p>`
    : `<h3>${esc(t('dg_unsub_ok'))}</h3><p>${esc(t('dg_unsub_back'))}</p><p><a class="btn ghost" href="#home">${esc(t('nav_home'))}</a></p>`;
  if (!r.error && r.data === true) store.set('digest', null);
}

// ---------- access gate ----------
// Which sections are open without an account is set in js/config.js (ACCESS.publicRoutes).
// This is a convenience gate in the browser: the content files themselves are public on GitHub Pages.
const AUTH = { checked: false, mode: 'pending', signedIn: false, hasProfile: false, isAdmin: false };
// Admin-only sections (sources, admin tools). With no backend configured (local copy, tests) they stay visible.
const isAdmin = () => AUTH.isAdmin || AUTH.mode === 'config';
async function refreshAuth() {
  const c = await sb();
  if (!c) { Object.assign(AUTH, { checked: true, mode: SBerr, signedIn: false, hasProfile: false, isAdmin: false }); return AUTH; }
  const { data: { session } } = await c.auth.getSession();
  let hasProfile = false, admin = false;
  if (session) { const [r, a] = await Promise.all([c.from('profiles').select('id').eq('id', session.user.id).maybeSingle(), c.rpc('is_admin')]); hasProfile = !!r.data; admin = a.data === true; }
  Object.assign(AUTH, { checked: true, mode: 'live', signedIn: !!session, hasProfile, isAdmin: admin });
  return AUTH;
}
const sectionOf = h => h.startsWith('cert-') ? 'certifications' : h.startsWith('article-') || h.startsWith('case-') ? 'library' : h.startsWith('prog-') ? 'curricula' : h === 'glossary' ? 'tools' : h;
const isOpen = h => !!ACCESS.openAll || ACCESS.publicRoutes.includes(sectionOf(h)) || !V[sectionOf(h)] && !/^(cert|article|prog|case)-/.test(h);
// 'config' (no backend in this copy) and 'unreachable' (e.g. the Claude preview) leave the site open and say so.
const gateActive = () => AUTH.mode === 'live' || (AUTH.mode === 'pending' && !!SUPABASE.url);
const allowed = h => isOpen(h) || !gateActive() || (AUTH.signedIn && (!ACCESS.requireProfile || AUTH.hasProfile));
function gateReroute() {
  const after = sessionStorage.getItem('pkh:after');
  if (after && allowed(after)) { sessionStorage.removeItem('pkh:after'); if (location.hash.slice(1) !== after) { location.hash = after; return; } }
  route();
}
V.gate = h => {
  sessionStorage.setItem('pkh:after', h);
  const need = AUTH.signedIn ? 'gate_profile' : 'gate_signin';
  return `<div class="gate"><h1 style="margin-top:36px">${esc(t(need + '_h'))}</h1><p class="lead">${esc(t(need))}</p>
  <p class="row"><a class="btn" href="#account">${esc(t(AUTH.signedIn ? 'gate_complete' : 'a_signup'))}</a>${AUTH.signedIn ? '' : `<a class="btn ghost" href="#account" data-amode-link="signin">${esc(t('a_signin'))}</a>`}</p>
  <ul class="gate-list">${['gate_b1', 'gate_b2', 'gate_b3', 'gate_b4'].map(k => `<li>${esc(t(k))}</li>`).join('')}</ul>
  <p class="meta">${esc(t('acct_free'))} <a href="#news">${esc(t('gate_news'))}</a></p></div>`;
};
const GATE_WAIT = () => `<div class="skel"></div><div class="skel"></div>`;

// ---------- shell ----------
const NAV = ['home', 'news', 'prices', 'advisor', 'cv-review', 'certifications', 'cips', 'curricula', 'library', 'compare', 'jobs', 'account', 'about', 'sources', 'admin'];
const ADMIN_ONLY = ['sources', 'admin'];
// Parked for later (owner's request): the views stay in the code but are not reachable.
const PARKED = ['updates', 'tools', 'glossary'];
const NAVKEY = { prices: 'nav_prices', advisor: 'nav_adv', news: 'nav_news', account: 'nav_account', privacy: 'privacy', home: 'nav_home', certifications: 'nav_certs', cips: 'nav_cips', curricula: 'nav_cur', library: 'nav_library', compare: 'nav_compare', updates: 'nav_updates', sources: 'nav_sources', jobs: 'nav_jobs', tools: 'nav_tools', admin: 'nav_admin', about: 'nav_about', 'cv-review': 'nav_cv' };

function shell() {
  document.documentElement.lang = L; document.documentElement.dir = L === 'ar' ? 'rtl' : 'ltr';
  $('#brand').textContent = t('brandSub'); $('#brand2').textContent = t('brandShort'); $('#q').placeholder = t('search_ph'); $('#q').setAttribute('aria-label', t('search'));
  $('#sbtn').textContent = t('search'); $('#lang').textContent = t('lang'); $('#burger').textContent = t('menu');
  $('#foot').innerHTML = `<p><b>${esc(t('brand'))}</b></p><p>${esc(t('designed'))}</p><p>${esc(t('free_note'))} ${esc(t('independent'))}</p>`;
}

function route() {
  const h = (location.hash || '#home').slice(1);
  let html, key = h;
  const gated = !isOpen(h) && !allowed(h);
  if (PARKED.includes(h)) html = V.notfound();
  else if (ADMIN_ONLY.includes(h) && !isAdmin()) html = AUTH.checked ? V.notfound() : GATE_WAIT();
  else if (gated) { html = AUTH.checked ? V.gate(h) : GATE_WAIT(); key = sectionOf(h); }
  else if (h.startsWith('cert-')) { html = V.cert(h.slice(5)); key = 'certifications'; }
  else if (h.startsWith('article-')) { html = V.article(h.slice(8)); key = 'library'; }
  else if (h.startsWith('case-')) { html = V.case(h.slice(5)); key = 'library'; }
  else if (h.startsWith('prog-')) { html = V.prog(h.slice(5)); key = 'curricula'; }
  else if (h.startsWith('unsub-')) { html = V.unsub(h.slice(6)); key = 'home'; }
  else if (h === 'search') html = V.search();
  else html = (V[h] || V.notfound)();
  if (h === 'glossary') key = 'tools';
  const lock = n => gateActive() && !allowed(n) ? ' <span class="lock" aria-label="' + esc(t('gate_locked')) + '">🔒</span>' : '';
  $('#nav').innerHTML = NAV.filter(n => !ADMIN_ONLY.includes(n) || isAdmin()).map(n => `<a href="#${n}" class="${n === key ? 'on' : ''}" ${n === key ? 'aria-current="page"' : ''}>${esc(t(NAVKEY[n]))}${lock(n)}</a>`).join('');
  $('#app').innerHTML = html;
  document.title = `${t(NAVKEY[key] || 'nav_home')} · ${t('brand')}`;
  if (gated) { $('#nav').classList.remove('open'); return; }
  if (h === 'compare') drawCompare();
  if (h === 'account') drawAccount();
  if (h === 'cv-review') drawCV(L);
  if (h.startsWith('unsub-')) drawUnsub(h.slice(6));
  if (h === 'admin' && ATAB === 'users' && isAdmin()) drawUsers();
  if (h === 'privacy') key = 'account';
  $('#nav').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false');
}

function bind() {
  window.addEventListener('hashchange', () => { route(); if (!location.hash.startsWith('#glossary')) window.scrollTo(0, 0); });
  $('#lang').onclick = () => { L = L === 'en' ? 'ar' : 'en'; store.set('lang', L); shell(); route(); };
  $('#burger').onclick = () => { const o = $('#nav').classList.toggle('open'); $('#burger').setAttribute('aria-expanded', o); };
  $('#sform').onsubmit = e => {
    e.preventDefault(); searchQ = $('#q').value.trim(); if (!searchQ) return;
    const n = search(searchDocs(), searchQ).length;
    const log = store.get('searchlog', []); log.unshift({ q: searchQ.toLowerCase(), n, at: new Date().toISOString() }); store.set('searchlog', log.slice(0, 500));
    if (location.hash === '#search') route(); else location.hash = 'search';
  };
  document.addEventListener('click', e => {
    const al = e.target.closest('[data-amode-link]'); if (al) AMODE = al.dataset.amodeLink;
    const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); document.getElementById(j.dataset.jump)?.scrollIntoView({ behavior: 'smooth' }); return; }
    if (e.target.closest('[data-goimport]')) ATAB = 'import';
    const lt = e.target.closest('[data-libtab-link]'); if (lt) store.set('libtab', lt.dataset.libtabLink);
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.cmp) { if (!SEL.includes(d.cmp)) SEL.push(d.cmp); store.set('cmpsel', SEL); location.hash = 'compare'; }
    else if (d.sel) { SEL = SEL.includes(d.sel) ? SEL.filter(x => x !== d.sel) : [...SEL, d.sel]; store.set('cmpsel', SEL); b.setAttribute('aria-pressed', SEL.includes(d.sel)); drawCompare(); }
    else if (d.lvl) { store.set('cipslvl', +d.lvl); route(); }
    else if (d.libcat) { store.set('libcat', d.libcat); route(); }
    else if (d.libtab) { store.set('libtab', d.libtab); route(); }
    else if (d.rtopic) { store.set('rtopic', d.rtopic); route(); }
    else if (d.casetopic) { store.set('casetopic', d.casetopic); route(); }
    else if (d.newssec) { store.set('newssec', d.newssec); route(); }
    else if (d.atab) { ATAB = d.atab; route(); }
    else if (d.track) { store.set('track', d.track); route(); }
    else if (d.pxfx) { store.set('pxfx', d.pxfx); route(); }
    else if (d.newslang) { store.set('newslang', d.newslang); route(); }
    else if (d.amode) { AMODE = d.amode; drawAccount(); }
    else if (b.id === 'signout') { sb().then(c => c.auth.signOut()).then(drawAccount); }
    else if (b.id === 'export') exportMine();
    else if (b.id === 'delacct') { if (b.dataset.sure) { sb().then(c => c.rpc('delete_my_account').then(r => { if (r.error) { $('#dmsg').textContent = r.error.message; return; } return c.auth.signOut({ scope: 'local' }).then(() => { drawAccount(); }); })); } else { b.dataset.sure = 1; b.textContent = t('a_delete_sure'); b.classList.remove('ghost'); } }
    else if (b.id === 'forgot') { const em = $('#aform').elements.email.value.trim(); if (!EMAIL_RE.test(em)) { $('#amsg').textContent = t('v_email'); return; } sb().then(c => c.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname + '#account' })).then(() => $('#amsg').textContent = t('check_email')); }
    else if (b.id === 'ucsv' && USERS) download(`knowledge-hub-users-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(USERS, UCOLS), 'text/csv;charset=utf-8');
    else if (d.review) { const r = store.get('review', {}); r[d.review] = d.v; store.set('review', r); route(); }
    else if (d.verify) { const v = store.get('verified', {}); v[d.verify] = new Date().toISOString(); store.set('verified', v); D.certs.find(c => c.id === d.verify).lastVerified = v[d.verify]; route(); }
    else if (b.id === 'impbtn') { const r = parseImport($('#imp').value); const cur = store.get('jobsLocal', []); const ids = new Set(cur.map(j => j.id)); const add = r.jobs.filter(j => !ids.has(j.id)).map(j => ({ ...j, local: true })); store.set('jobsLocal', [...cur, ...add]); route(); $('#impmsg').textContent = `${t('imp_done')}: ${add.length} · ${t('imp_err')}: ${r.errors.length + r.jobs.length - add.length}${r.errors.length ? ' (' + r.errors.join('; ') + ')' : ''}`; }
    else if (b.id === 'jreset') { Object.keys(JF).forEach(k => JF[k] = ''); route(); }
    else if (b.id === 'impclr') { store.set('jobsLocal', []); route(); }
    else if (b.id === 'clrlog') { store.set('searchlog', []); route(); }
    else if (b.id === 'copyrfq') { const txt = RFQ.map((x, i) => `[${store.get('rfq', [])[i] ? 'x' : ' '}] ${x}`).join('\n'); navigator.clipboard?.writeText(txt).then(() => b.textContent = t('copied')).catch(() => {}); }
  });
  document.addEventListener('submit', e => {
    if (e.target.dataset.digest) { e.preventDefault(); digestSubmit(e.target); }
    else if (e.target.id === 'pform') { e.preventDefault(); saveProfile(e.target); }
    else if (e.target.id === 'schform') { e.preventDefault(); const q = e.target.elements.q.value.trim(); if (q) window.open(scholarUrl(q), '_blank', 'noopener'); }
    else if (e.target.id === 'advform') { e.preventDefault(); const f = e.target; const a = { years: f.elements.years.value, title: f.elements.title.value.trim(), description: f.elements.description.value.trim(), region: f.elements.region.value, student: f.elements.student.checked, areas: [...f.querySelectorAll('[name=areas]:checked')].map(x => x.value), done: true }; store.set('adv', a); $('#advout').innerHTML = advResults(a); saveAdvice(a); $('#advout').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (e.target.id === 'aform') { e.preventDefault(); authSubmit(e.target); }
    else if (e.target.id === 'rform') { e.preventDefault(); const pw = e.target.elements.password.value; if (!validPassword(pw)) { $('#rmsg').textContent = t('v_password'); return; } sb().then(c => c.auth.updateUser({ password: pw })).then(r => { if (r.error) { $('#rmsg').textContent = r.error.message; return; } RECOVER = false; drawAccount(); }); }
  });
  document.addEventListener('input', e => {
    const el = e.target, d = el.dataset;
    if (d.w) { W[d.w] = +el.value; $('#o-' + d.w).textContent = el.value; store.set('weights', W); drawCompare(); }
    else if (d.tco) { const [o, f] = d.tco.split('.'); TCO_V[o][f] = el.value; store.set('tco', TCO_V); drawTools(); }
    else if (d.sav) { SAV[d.sav] = el.value; store.set('sav', SAV); drawTools(); }
    else if (el.id === 'gq') drawGlossary();
    else if (el.id === 'rq') { LQ.r = el.value; const tps = D.rtopics.topics || []; const cur = store.get('rtopic', tps[0]?.id); $('#paperlist').innerHTML = paperList(((D.papers.topics || []).find(x => x.id === cur) || {}).items || []); }
    else if (el.id === 'jq') { JF.q = el.value; $('#joblist').innerHTML = jobRows(allJobs()); }
    else if (el.id === 'cq') { LQ.c = el.value; const all = D.cases.cases || [], ct = store.get('casetopic', 'all'); $('#caselist').innerHTML = caseResults(ct === 'all' ? all : all.filter(c => c.topics.includes(ct))); }
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'preset' && PRESETS[el.value]) { W = { ...PRESETS[el.value] }; store.set('weights', W); route(); }
    if (el.dataset.jf) { JF[el.dataset.jf] = el.value; if (el.dataset.jf === 'country') { JF.city = ''; route(); } else $('#joblist').innerHTML = jobRows(allJobs()); }
    if (el.dataset.rfq) { const r = store.get('rfq', []); r[el.dataset.rfq] = el.checked; store.set('rfq', r); }
  });
}

(async () => { shell(); bind(); await load(); route(); await refreshAuth(); route(); })();

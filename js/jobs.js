// Job pipeline logic (pure, no network). Shared by the collector, the browser app and tests.
// Every record keeps its source and original URL. Nothing here invents data.

const PROC_TERMS = ['procurement', 'purchasing', 'buyer', 'sourcing', 'supply chain', 'supply-chain', 'logistics', 'warehouse', 'inventory',
  'category manager', 'contracts', 'contract manager', 'expediter', 'expeditor', 'materials', 'tender', 'vendor', 'supplier', 'demand planner', 'supply planner',
  'مشتريات', 'المشتريات', 'مشتري', 'سلاسل الإمداد', 'سلسلة الإمداد', 'سلاسل الامداد', 'لوجستي', 'مستودع', 'مخزون', 'توريد', 'عقود', 'مناقصات'];

// Roles that mention logistics or supply chain but are not procurement / supply-chain work (manual labour, HR, finance, sales, teaching).
const OFF_TOPIC = /\b(mhe|forklift|warehouseman|storeman|driver|labou?rer|helper|picker|packer|hr|human resources|talent|fp&a|faculty|professor|lecturer|travel|business development|customer service|sales (executive|representative|rep))\b/i;
export function isRelevant(job) {
  if (OFF_TOPIC.test(job.title || '')) return false;
  const t = `${job.title || ''} ${job.department || ''}`.toLowerCase();
  if (PROC_TERMS.some(k => t.includes(k))) return true;
  const d = (job.description || '').toLowerCase();
  return /\b(cips|mcips|cpsm|cscp|cpim|cltd)\b/.test(d) && /(procure|supply|logistic|purchas)/.test(d);
}

const CERTS = { cips: /\b(m?cips)\b/i, cpsm: /\bcpsm\b/i, cpsd: /\bcpsd\b/i, cscp: /\bcscp\b/i, cpim: /\bcpim\b/i, cltd: /\bcltd\b/i };
const REQ = /(required|must have|mandatory|essential|is a must|مطلوب|إلزامي|يشترط)/i;
const PREF = /(preferred|desirable|advantage|a plus|nice to have|beneficial|ideally|يفضل|ميزة)/i;
const RELATED = /(procurement|supply chain|logistics|sourcing)\s+(certification|qualification)/i;

// Classify per certification: required | preferred | mentioned. Looks at the sentence that contains the mention.
// A generic "procurement certification" with no named cert is returned as related-skills-only and is NOT counted as cert demand.
export function classifyCerts(text) {
  const out = {};
  const sentences = String(text || '').replace(/<[^>]+>/g, ' ').split(/(?<=[.;!?\n•])\s+|\n/);
  for (const s of sentences) for (const [id, re] of Object.entries(CERTS)) {
    if (!re.test(s)) continue;
    const level = REQ.test(s) ? 'required' : PREF.test(s) ? 'preferred' : 'mentioned';
    const rankOf = { required: 3, preferred: 2, mentioned: 1 };
    if (!out[id] || rankOf[level] > rankOf[out[id]]) out[id] = level;
  }
  const relatedOnly = !Object.keys(out).length && RELATED.test(text || '');
  return { certs: out, relatedOnly };
}

export function canonicalUrl(u) {
  try {
    const x = new URL(u);
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|trk|refId|trackingId|lipi|midToken|midSig|eid|otpToken|ref|src)/i.test(k)) x.searchParams.delete(k);
    x.hash = '';
    return x.toString().replace(/\?$/, '');
  } catch { return u; }
}

// Board-specific id extraction from public job URLs (used for dedupe across email alerts and imports).
export function boardId(url) {
  const u = String(url);
  let m;
  if ((m = /linkedin\.com\/(?:comm\/)?jobs\/view\/(?:[^/]*-)?(\d{6,})/.exec(u))) return 'linkedin:' + m[1];
  if ((m = /bayt\.com\/.*?jobs\/.*?-(\d{5,})\/?/.exec(u))) return 'bayt:' + m[1];
  if ((m = /gulftalent\.com\/.*?jobs\/.*?-(\d{5,})/.exec(u))) return 'gulftalent:' + m[1];
  if ((m = /naukrigulf\.com\/.*?-(\d{6,})/.exec(u))) return 'naukrigulf:' + m[1];
  if ((m = /indeed\.com\/.*?[?&]jk=([a-f0-9]{8,})/i.exec(u))) return 'indeed:' + m[1];
  return null;
}

const norm = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Same title + company + city = likely repost of the same vacancy.
export function dedupeKey(j) { return boardId(j.url) || `${norm(j.title)}|${norm(j.company)}|${norm(j.city || j.location)}`; }

// ---- adapters: map documented public API shapes into one record shape ----
export const adapters = {
  jooble: (r, now, host = '') => (r.jobs || []).map(j => rec({ source: 'jooble', externalId: String(j.id), title: j.title, company: j.company, location: j.location, country: country(j.location) || HOSTC[host.split('.')[0]] || null,
    url: j.link, published: j.updated, salary: j.salary || null, description: j.snippet }, now)),
  adzuna: (r, now) => (r.results || []).map(j => rec({ source: 'adzuna', externalId: String(j.id), title: j.title, company: j.company?.display_name, location: j.location?.display_name,
    url: j.redirect_url, published: j.created, salary: j.salary_is_predicted === '1' ? null : (j.salary_min ? `${j.salary_min}-${j.salary_max}` : null), description: j.description }, now)),
  greenhouse: (r, now, board) => (r.jobs || []).map(j => rec({ source: 'greenhouse:' + board, externalId: String(j.id), title: j.title, company: board, location: j.location?.name,
    url: j.absolute_url, published: j.updated_at, description: decodeEntities(j.content || '') }, now)),
  lever: (r, now, board) => (Array.isArray(r) ? r : []).map(j => rec({ source: 'lever:' + board, externalId: j.id, title: j.text, company: board, location: j.categories?.location,
    department: j.categories?.team, url: j.hostedUrl, published: j.createdAt ? new Date(j.createdAt).toISOString() : null, description: j.descriptionPlain || '' }, now))
};
const decodeEntities = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

const GCC = { 'saudi': 'Saudi Arabia', 'ksa': 'Saudi Arabia', 'riyadh': 'Saudi Arabia', 'jeddah': 'Saudi Arabia', 'dammam': 'Saudi Arabia', 'khobar': 'Saudi Arabia', 'neom': 'Saudi Arabia',
  'uae': 'United Arab Emirates', 'dubai': 'United Arab Emirates', 'abu dhabi': 'United Arab Emirates', 'qatar': 'Qatar', 'doha': 'Qatar', 'kuwait': 'Kuwait', 'bahrain': 'Bahrain', 'manama': 'Bahrain', 'oman': 'Oman', 'muscat': 'Oman',
  'السعودية': 'Saudi Arabia', 'الرياض': 'Saudi Arabia', 'جدة': 'Saudi Arabia', 'الدمام': 'Saudi Arabia',
  'egypt': 'Egypt', 'cairo': 'Egypt', 'giza': 'Egypt', 'alexandria': 'Egypt', 'مصر': 'Egypt', 'القاهرة': 'Egypt' };
const HOSTC = { sa: 'Saudi Arabia', ae: 'United Arab Emirates', qa: 'Qatar', kw: 'Kuwait', om: 'Oman', bh: 'Bahrain', eg: 'Egypt' };
export function country(location) {
  const l = String(location || '').toLowerCase();
  for (const [k, v] of Object.entries(GCC)) if (l.includes(k)) return v;
  return null;
}

export function rec(j, now = new Date()) {
  const cls = classifyCerts(`${j.title || ''}\n${j.description || ''}`);
  return { id: dedupeKey(j), source: j.source, externalId: j.externalId || null, title: j.title || '', company: j.company || null,
    location: j.location || null, country: j.country || country(j.location), city: j.city || null, department: j.department || null,
    url: canonicalUrl(j.url || ''), published: j.published || null, firstDetected: now.toISOString(), lastVerified: now.toISOString(),
    status: 'active', salary: j.salary || null, certs: cls.certs, relatedOnly: cls.relatedOnly, origin: j.origin || 'collected', description: (j.description || '').slice(0, 2000) };
}

// ---- job-alert emails: pull job links out of alert email HTML (LinkedIn, Bayt, GulfTalent, Naukrigulf, Indeed) ----
export function parseAlertEmail(html, meta = {}, now = new Date()) {
  const out = new Map();
  const re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const href = decodeEntities(m[1]);
    const id = boardId(href);
    if (!id) continue;
    const title = decodeEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const cur = out.get(id);
    if (!cur || (title.length > (cur.title || '').length && title.length < 140)) out.set(id, { id, title, url: href });
  }
  return [...out.values()].filter(x => x.title && !/^(view|apply|see|عرض)\b/i.test(x.title)).map(x =>
    ({ ...rec({ source: 'email:' + x.id.split(':')[0], externalId: x.id.split(':')[1], title: x.title, url: x.url, origin: 'email-alert' }, now), id: x.id, alertDate: meta.date || null }));
}

// ---- manual import: one job per line, "url" or "title | company | location | url" or CSV with header ----
export function parseImport(text, now = new Date()) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const out = [], errors = [];
  for (const [i, line] of lines.entries()) {
    if (/^title\s*[,|]/i.test(line)) continue;
    const parts = line.split(line.includes('|') ? '|' : ',').map(s => s.trim());
    const url = parts.find(p => /^https?:\/\//i.test(p));
    if (!url) { errors.push(`Line ${i + 1}: no http(s) link`); continue; }
    const [title, company, location] = parts.filter(p => p !== url);
    out.push(rec({ source: 'manual', title: title || '(title to confirm)', company, location, url, origin: 'manual-import' }, now));
  }
  return { jobs: out, errors };
}

// Merge new batch into the store: keeps firstDetected, updates lastVerified, counts reposts. Missing jobs from a
// source that WAS checked successfully are marked expired after `expireDays`; jobs from failed sources are untouched.
export function merge(store, batch, okSources, now = new Date(), expireDays = 14) {
  const byId = new Map(store.map(j => [j.id, j]));
  const seen = new Set();
  for (const j of batch) {
    seen.add(j.id);
    const old = byId.get(j.id);
    if (old) { old.lastVerified = now.toISOString(); old.status = 'active'; if (old.source !== j.source && !(old.alsoSeenOn || []).includes(j.source)) (old.alsoSeenOn ||= []).push(j.source); }
    else byId.set(j.id, j);
  }
  for (const j of byId.values()) if (!seen.has(j.id) && okSources.includes(j.source) && (now - new Date(j.lastVerified)) / 864e5 > expireDays) j.status = 'expired';
  return [...byId.values()];
}

// Aggregates computed only from stored records. Returns counts plus coverage so a gap is never read as zero demand.
export function analytics(jobs) {
  const active = jobs.filter(j => j.status === 'active');
  const tally = f => { const o = {}; for (const j of active) { const k = f(j); if (k) o[k] = (o[k] || 0) + 1; } return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const cert = {};
  for (const j of active) for (const [c, lvl] of Object.entries(j.certs || {})) { cert[c] ||= { required: 0, preferred: 0, mentioned: 0 }; cert[c][lvl]++; }
  return { total: jobs.length, active: active.length, expired: jobs.filter(j => j.status === 'expired').length,
    reposted: jobs.filter(j => (j.alsoSeenOn || []).length).length, manual: jobs.filter(j => j.origin === 'manual-import').length,
    fromEmail: jobs.filter(j => j.origin === 'email-alert').length, relatedOnly: active.filter(j => j.relatedOnly).length,
    byCountry: tally(j => j.country), byCompany: tally(j => j.company), bySource: tally(j => j.source.split(':')[0]), cert };
}

// ---- browsing: field, level, city and keyword search (pure, used by the jobs page and tests) ----
const FIELDS = [['procurement', /(procure|purchas|buyer|sourcing|tender|category|contract|vendor|supplier|expedit|مشتريات|مشتري|توريد|عقود|مناقص)/i],
  ['planning', /(planner|planning|demand|inventory|تخطيط|مخزون)/i], ['warehouse', /(warehouse|fulfil|store ?keeper|\bdc\b|distribution cent|مستودع|مخازن)/i],
  ['logistics', /(logistic|freight|transport|dispatch|customs|shipping|fleet|لوجست|شحن|نقل)/i], ['supplychain', /(supply.?chain|scm|سلاسل|سلسلة)/i]];
export function jobField(j) { const t = j.title || ''; for (const [k, re] of FIELDS) if (re.test(t)) return k; return 'supplychain'; }
const LEVELS = [['exec', /\b(director|head|chief|vp|svp|cpo|president)\b|مدير عام|رئيس/i], ['manager', /\b(manager|mgr|lead|leader)\b|مدير/i],
  ['entry', /\b(intern|internship|trainee|tamheer|coop|co-op|undergrads?|graduate|junior|clerk|assistant)\b|متدرب|مساعد/i],
  ['senior', /\b(senior|sr\.?|principal|expert|supervisor)\b|أول|مشرف/i]];
export function jobLevel(j) { const t = j.title || ''; for (const [k, re] of LEVELS) if (re.test(t)) return k; return 'mid'; }
const COUNTRY_NAMES = ['saudi arabia', 'united arab emirates', 'uae', 'egypt', 'qatar', 'kuwait', 'oman', 'bahrain', 'ksa'];
export function jobCity(j) {
  if (j.city) return j.city;
  const first = String(j.location || '').split(',')[0].replace(/\(.*?\)/g, '').replace(/\s+(governorate|region|province)$/i, '').trim();
  return first && !COUNTRY_NAMES.includes(first.toLowerCase()) ? first.replace(/\b\w/g, c => c.toUpperCase()) : null;
}
const AR_NORM = x => String(x || '').toLowerCase().replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '');
// Arabic words a visitor may type, mapped to the English words used in the ads (most ads are in English).
const SYN = { 'مشتريات': ['procure', 'purchas', 'buyer'], 'المشتريات': ['procure', 'purchas', 'buyer'], 'مشتري': ['buyer', 'purchas'], 'توريد': ['sourcing', 'procure', 'supply'],
  'لوجستيات': ['logistic'], 'لوجستي': ['logistic'], 'اللوجستيات': ['logistic'], 'مستودع': ['warehouse'], 'مستودعات': ['warehouse'], 'مخازن': ['warehouse', 'store'], 'مخزون': ['inventory'],
  'تخطيط': ['plan'], 'سلاسل': ['supply chain'], 'الامداد': ['supply chain'], 'امداد': ['supply chain'], 'سلسله': ['supply chain'], 'عقود': ['contract'], 'مناقصات': ['tender'],
  'مدير': ['manager'], 'مهندس': ['engineer'], 'اخصائي': ['specialist'], 'مشرف': ['supervisor'], 'منسق': ['coordinator'], 'محلل': ['analyst'], 'تدريب': ['intern', 'trainee'],
  'السعوديه': ['saudi'], 'الامارات': ['emirates', 'uae'], 'مصر': ['egypt'], 'قطر': ['qatar'], 'الكويت': ['kuwait'], 'عمان': ['oman'], 'البحرين': ['bahrain'],
  'الرياض': ['riyadh'], 'جده': ['jeddah'], 'الدمام': ['dammam'], 'الخبر': ['khobar'], 'الجبيل': ['jubail'], 'دبي': ['dubai'], 'ابوظبي': ['abu dhabi'], 'الشارقه': ['sharjah'],
  'القاهره': ['cairo'], 'الجيزه': ['giza'], 'الاسكندريه': ['alex'], 'الدوحه': ['doha'], 'مسقط': ['muscat'] };
export function jobMatches(j, q) {
  const words = AR_NORM(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = AR_NORM([j.title, j.company, j.location, j.country, j.description, Object.keys(j.certs || {}).join(' ')].join(' '));
  const has = w => /^[a-z0-9]/.test(w) ? new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(hay) : hay.includes(w);
  return words.every(w => has(w) || (SYN[w] || SYN[w.replace(/^ال/, '')] || []).some(has));
}
// f: { q, country, city, field, level, cert ('any' or an id), days, source }; empty values mean "all".
export function filterJobs(jobs, f = {}, now = new Date()) {
  return jobs.filter(j => (!f.country || j.country === f.country) && (!f.city || jobCity(j) === f.city) && (!f.field || jobField(j) === f.field)
    && (!f.level || jobLevel(j) === f.level) && (!f.source || j.source.split(':')[0] === f.source)
    && (!f.cert || (f.cert === 'any' ? Object.keys(j.certs || {}).length > 0 : !!(j.certs || {})[f.cert]))
    && (!f.days || (now - new Date(j.published || j.firstDetected)) / 864e5 <= +f.days) && jobMatches(j, f.q || ''));
}

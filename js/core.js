// Pure logic shared by the browser app, the monitor and the tests. No DOM here.

const DAY = 864e5;

// Freshness of a content record (certification, article, update).
// Never reports "verified" unless a verification date exists inside the period.
export function freshness(rec, now = new Date()) {
  if (rec.archived) return 'archived';
  if (rec.sourceError) return 'unavailable';
  if (rec.changePending) return 'update-detected';
  if (rec.inReview || !rec.lastVerified) return 'under-review';
  const age = (now - new Date(rec.lastVerified)) / DAY;
  if (age > (rec.verifyEveryDays || 30)) return 'overdue';
  if (rec.lastChanged && (now - new Date(rec.lastChanged)) / DAY <= 7) return 'recently-updated';
  return 'verified';
}

// Health of a monitored source from its connection type and last check result.
export function sourceHealth(src, state, now = new Date()) {
  if (src.connection !== 'active') return src.connection; // not-connected | awaiting-api | demo | manual
  if (!state || !state.lastCheck) return 'never-checked';
  if (state.lastError) return 'error';
  const age = (now - new Date(state.lastSuccess)) / 36e5;
  if (age > Math.max(src.frequencyHours * 2, 24)) return 'stale';
  return 'active';
}

// Weighted ranking. scores: 1..5 or null. Null criteria are skipped, never treated as zero.
export function rank(certs, weights) {
  return certs.map(c => {
    let sum = 0, wsum = 0, used = [];
    for (const [k, w] of Object.entries(weights)) {
      const s = c.scores ? c.scores[k] : null;
      if (w > 0 && typeof s === 'number') { sum += s * w; wsum += w; used.push(k); }
    }
    return { id: c.id, score: wsum ? +(sum / wsum).toFixed(2) : null, used };
  }).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}

// Present-value total cost of ownership for one option.
export function tco(o) {
  const n = Math.max(0, Math.round(+o.years || 0));
  const r = (+o.rate || 0) / 100;
  const qty = +o.qty || 1;
  const upfront = ((+o.price || 0) + (+o.install || 0)) * qty + (+o.freight || 0);
  let running = 0;
  for (let y = 1; y <= n; y++) running += ((+o.operating || 0) + (+o.maintenance || 0)) * qty / (1 + r) ** y;
  const end = ((+o.disposal || 0) - (+o.residual || 0)) * qty / (1 + r) ** n;
  const total = upfront + running + end;
  return { upfront: round(upfront), running: round(running), end: round(end), total: round(total) };
}
const round = x => Math.round(x * 100) / 100;

// Savings vs a baseline price.
export function savings(baseline, negotiated, qty) {
  const b = +baseline || 0, p = +negotiated || 0, q = +qty || 0;
  const amount = (b - p) * q;
  return { amount: round(amount), pct: b ? round((b - p) / b * 100) : 0 };
}

// Normalise text for search: lowercase, strip Arabic diacritics and tatweel, unify alef/yaa/taa marbuta.
export function norm(s) {
  return String(s || '').toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Simple ranked search. docs: [{type,id,title,text}]
export function search(docs, q, limit = 30) {
  const terms = norm(q).split(' ').filter(t => t.length > 1);
  if (!terms.length) return [];
  const out = [];
  for (const d of docs) {
    const t = norm(d.title), x = norm(d.text);
    let score = 0, all = true;
    for (const term of terms) {
      const inT = t.includes(term), inX = x.includes(term);
      if (!inT && !inX) { all = false; break; }
      score += (inT ? 5 : 0) + (inX ? 1 : 0) + (t.startsWith(term) ? 2 : 0);
    }
    if (all) out.push({ ...d, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

// ---- Feed parsing and change detection (used by the monitor) ----
export function parseFeed(xml) {
  const items = [];
  const re = /<(item|entry)\b[\s\S]*?<\/\1>/g;
  let m;
  while ((m = re.exec(xml))) {
    const block = m[0];
    const get = tag => { const r = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`).exec(block); return r ? decode(r[1].trim()) : ''; };
    let link = get('link');
    if (!link) { const l = /<link\b[^>]*href="([^"]+)"/.exec(block); link = l ? l[1] : ''; }
    items.push({ title: get('title'), link, published: get('pubDate') || get('published') || get('updated'), guid: get('guid') || get('id') || link });
  }
  return items;
}
function decode(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

// Fingerprint only the meaningful content (item ids + titles), not volatile fields like lastBuildDate.
export function fingerprintInput(items) {
  return items.map(i => `${i.guid}|${i.title}`).sort().join('\n');
}

export function diffItems(prev = [], next = []) {
  const p = new Set(prev.map(i => i.guid)), n = new Set(next.map(i => i.guid));
  return { added: next.filter(i => !p.has(i.guid)), removed: prev.filter(i => !n.has(i.guid)) };
}

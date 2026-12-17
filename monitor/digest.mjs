#!/usr/bin/env node
// Daily email digest: builds today's report (exchange rates, precious metals, oil & gas, top headlines)
// from the data the site already collects, as email-safe HTML in Arabic and English.
// The Apps Script in integrations/google-sheet/Code.gs fetches these files and mails them to subscribers,
// replacing {{UNSUB_URL}} with each subscriber's own unsubscribe link.
// Usage: node monitor/digest.mjs [dataDir]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

export const SITE = 'https://mohamedghobish39-netizen.github.io/procurement-knowledge-hub/';
const BRAND = '#079F56', INK = '#343331', CREAM = '#F5F5E9';

const L = {
  en: {
    dir: 'ltr', title: 'ProcXpert daily procurement & supply chain report', hello: 'Your daily snapshot of prices and procurement news, from official and named sources.',
    fx: 'Exchange rates', fx_note: 'Official central-bank rates', metals: 'Gold, silver, platinum and palladium', metals_note: 'Official daily price, US$ per troy ounce',
    energy: 'Oil and gas (spot)', energy_note: 'EIA daily spot prices, usually published about a week after the trading day', news: 'Top procurement & supply chain news',
    item: 'Item', price: 'Price', chg: 'Change', date: 'Date', source: 'Source', more_prices: 'All prices on the site', more_news: 'All news on the site',
    not_live: 'Reference prices, not live trading prices. For information only, not investment or contract advice.',
    why: 'You receive this because you subscribed on the ProcXpert Knowledge Hub.', unsub: 'Unsubscribe', site: 'Open the Knowledge Hub', none: 'No new headlines in the last 24 hours.',
    subject: d => `ProcXpert daily report · ${d}`
  },
  ar: {
    dir: 'rtl', title: 'تقرير ProcXpert اليومي للمشتريات وسلاسل الإمداد', hello: 'ملخصك اليومي للأسعار وأخبار المشتريات، من مصادر رسمية ومعروفة.',
    fx: 'أسعار الصرف', fx_note: 'أسعار رسمية من البنوك المركزية', metals: 'الذهب والفضة والبلاتين والبلاديوم', metals_note: 'السعر الرسمي اليومي بالدولار للأوقية',
    energy: 'البترول والغاز (فوري)', energy_note: 'أسعار EIA الفورية، وتُنشر عادة بعد يوم التداول بحوالي أسبوع', news: 'أهم أخبار المشتريات وسلاسل الإمداد',
    item: 'البند', price: 'السعر', chg: 'التغير', date: 'التاريخ', source: 'المصدر', more_prices: 'كل الأسعار على الموقع', more_news: 'كل الأخبار على الموقع',
    not_live: 'أسعار مرجعية وليست أسعار تداول لحظية. للمعلومة فقط، وليست نصيحة استثمار أو تعاقد.',
    why: 'وصلتك هذه الرسالة لأنك اشتركت في التقرير اليومي على منصة ProcXpert للمعرفة.', unsub: 'إلغاء الاشتراك', site: 'افتح المنصة', none: 'لا توجد أخبار جديدة خلال آخر 24 ساعة.',
    subject: d => `تقرير ProcXpert اليومي · ${d}`
  }
};
const CUR = { en: { USD: 'US dollar', EUR: 'Euro', SAR: 'Saudi riyal', AED: 'UAE dirham', EGP: 'Egyptian pound' }, ar: { USD: 'الدولار', EUR: 'اليورو', SAR: 'الريال السعودي', AED: 'الدرهم الإماراتي', EGP: 'الجنيه المصري' } };
// Which rates go in the email (kept short on purpose): group id -> quote codes.
const FX_PICK = [['egp', ['USD', 'EUR', 'SAR', 'AED']], ['sar', ['USD', 'EUR']], ['aed', ['USD', 'EUR']]];

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tx = (o, lang) => (o && typeof o === 'object' ? o[lang] || o.en : o) || '';
const dec = v => (v >= 100 ? 2 : v >= 1 ? 3 : 4);
const fmt = (v, d) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

export function change(it) {
  if (it.prev == null || !it.prev) return null;
  return (it.value - it.prev) / it.prev * 100;
}
function chgCell(it) {
  const c = change(it);
  if (c == null) return '<span style="color:#888">–</span>';
  const col = Math.abs(c) < 0.005 ? '#666' : c > 0 ? '#0a7d3e' : '#b3261e';
  const arrow = Math.abs(c) < 0.005 ? '' : c > 0 ? '▲ ' : '▼ ';
  return `<span dir="ltr" style="color:${col};white-space:nowrap">${arrow}${c > 0 ? '+' : ''}${c.toFixed(2)}%</span>`;
}

// Headlines from the last 24 hours (falls back to the newest ones), reader's language first, one per publisher where possible.
export function pickNews(news, lang, now = new Date(), max = 8) {
  const recent = news.filter(n => now - new Date(n.published || n.firstSeen) < 864e5);
  const pool = (recent.length >= 3 ? recent : news.slice(0, 30)).slice().sort((a, b) => (b.lang === lang) - (a.lang === lang) || new Date(b.published || b.firstSeen) - new Date(a.published || a.firstSeen));
  const out = [], seen = new Set();
  for (const n of pool) { if (out.length >= max) break; if (seen.has(n.publisher)) continue; seen.add(n.publisher); out.push(n); }
  for (const n of pool) { if (out.length >= max) break; if (!out.includes(n)) out.push(n); }
  return out;
}

const th = (s, dir) => `<th style="text-align:${dir === 'rtl' ? 'right' : 'left'};padding:6px 8px;border-bottom:2px solid ${BRAND};font-size:12px;color:#555;font-weight:600">${esc(s)}</th>`;
const td = (s, extra = '') => `<td style="padding:6px 8px;border-bottom:1px solid #e6e6dc;font-size:14px;${extra}">${s}</td>`;
const h2 = s => `<h2 style="font-size:17px;color:${INK};margin:26px 0 4px">${esc(s)}</h2>`;
const note = s => `<p style="font-size:12px;color:#777;margin:0 0 8px">${esc(s)}</p>`;
const table = (head, rows, dir) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse"><tr>${head.map(h => th(h, dir)).join('')}</tr>${rows.join('')}</table>`;

export function buildDigest(prices, sources, news, lang, now = new Date()) {
  const T = L[lang], dir = T.dir, day = now.toISOString().slice(0, 10);
  const parts = [];
  // Exchange rates
  const fxRows = [];
  for (const [gid, codes] of FX_PICK) {
    const g = prices?.fx?.[gid], meta = (sources?.fx || []).find(x => x.id === gid);
    if (!g?.items?.length || !meta) continue;
    for (const code of codes) {
      const it = g.items.find(i => i.code === code); if (!it) continue;
      fxRows.push(`<tr>${td(`<b dir="ltr">1 ${esc(code)} = ${fmt(it.value, dec(it.value))} ${esc(meta.local)}</b><br><span style="font-size:12px;color:#777">${esc(CUR[lang][code] || code)} · ${esc(tx(meta.name, lang))}</span>`)}${td(chgCell(it))}${td(esc(it.date), 'white-space:nowrap;color:#555')}</tr>`);
    }
  }
  if (fxRows.length) parts.push(h2(T.fx) + note(T.fx_note) + table([T.price, T.chg, T.date], fxRows, dir));
  // Precious metals
  const pm = prices?.precious, pms = sources?.precious;
  if (pm?.items?.length && pms) {
    const rows = pm.items.map(it => `<tr>${td(`<b>${esc(tx(pms.series.find(s => s.id === it.id)?.label, lang) || it.id)}</b>`)}${td(`<b dir="ltr">${fmt(it.value, 2)}</b> <span dir="ltr" style="color:#777;font-size:12px">${esc(it.unit)}</span>`)}${td(chgCell(it))}${td(esc(it.date), 'white-space:nowrap;color:#555')}</tr>`);
    parts.push(h2(T.metals) + note(`${T.metals_note} · ${T.source}: ${tx(pms.name, lang)}`) + table([T.item, T.price, T.chg, T.date], rows, dir));
  }
  // Energy
  const en = prices?.energy, ens = sources?.energy;
  if (en?.items?.length && ens) {
    const rows = en.items.map(it => `<tr>${td(`<b>${esc(tx(ens.series.find(s => s.id === it.id)?.label, lang) || it.id)}</b>`)}${td(`<b dir="ltr">${fmt(it.value, 2)}</b> <span dir="ltr" style="color:#777;font-size:12px">${esc(it.unit)}</span>`)}${td(chgCell(it))}${td(esc(it.date), 'white-space:nowrap;color:#555')}</tr>`);
    parts.push(h2(T.energy) + note(T.energy_note) + table([T.item, T.price, T.chg, T.date], rows, dir));
  }
  parts.push(`<p style="margin:10px 0 0"><a href="${SITE}#prices" style="color:${BRAND};font-weight:600">${esc(T.more_prices)} ${dir === 'rtl' ? '←' : '→'}</a></p>`);
  // News
  const picked = pickNews(news || [], lang, now);
  parts.push(h2(T.news) + (picked.length ? `<ol style="padding-${dir === 'rtl' ? 'right' : 'left'}:20px;margin:6px 0">${picked.map(n => `<li style="margin:0 0 10px;font-size:14px"><a href="${esc(n.link)}" style="color:${INK};text-decoration:none;font-weight:600" dir="${n.lang === 'ar' ? 'rtl' : 'ltr'}">${esc(n.title)}</a><br><span style="font-size:12px;color:#777">${esc(n.publisher)}</span></li>`).join('')}</ol>` : note(T.none))
    + `<p style="margin:4px 0 0"><a href="${SITE}#news" style="color:${BRAND};font-weight:600">${esc(T.more_news)} ${dir === 'rtl' ? '←' : '→'}</a></p>`);

  const html = `<!DOCTYPE html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(T.title)}</title></head>
<body style="margin:0;background:${CREAM};font-family:Tahoma,Arial,sans-serif;color:${INK}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${CREAM}"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#fff;border-radius:10px;overflow:hidden" dir="${dir}">
<tr><td style="background:${BRAND};padding:18px 22px;color:#fff;text-align:${dir === 'rtl' ? 'right' : 'left'}"><div style="font-size:20px;font-weight:700">ProcXpert</div><div style="font-size:14px;opacity:.95">${esc(T.title)} · <span dir="ltr">${day}</span></div></td></tr>
<tr><td style="padding:8px 22px 22px;text-align:${dir === 'rtl' ? 'right' : 'left'}">
<p style="font-size:14px;color:#555;margin:14px 0 0">${esc(T.hello)}</p>
${parts.join('\n')}
<p style="font-size:12px;color:#777;margin:24px 0 0">${esc(T.not_live)}</p>
</td></tr>
<tr><td style="background:#f2f2ea;padding:14px 22px;font-size:12px;color:#666;text-align:${dir === 'rtl' ? 'right' : 'left'}">${esc(T.why)}<br>
<a href="${SITE}" style="color:${BRAND}">${esc(T.site)}</a> · <a href="{{UNSUB_URL}}" style="color:#666">${esc(T.unsub)}</a></td></tr>
</table></td></tr></table></body></html>`;
  return { subject: T.subject(day), html };
}

async function main() {
  const dir = path.resolve(process.argv[2] || 'data');
  const read = async (f, d) => { try { return JSON.parse(await readFile(path.join(dir, f), 'utf8')); } catch { return d; } };
  const [prices, sources, news] = await Promise.all([read('prices/prices.json', null), read('price-sources.json', null), read('news/news.json', [])]);
  const now = new Date(), out = path.join(dir, 'digest');
  await mkdir(out, { recursive: true });
  const meta = { generated: now.toISOString(), date: now.toISOString().slice(0, 10), pricesUpdated: prices?.updated || null, newsCount: news.length, subjects: {} };
  for (const lang of ['ar', 'en']) {
    const d = buildDigest(prices, sources, news, lang, now);
    meta.subjects[lang] = d.subject;
    await writeFile(path.join(out, lang + '.html'), d.html);
  }
  await writeFile(path.join(out, 'digest.json'), JSON.stringify(meta, null, 1) + '\n');
  console.log(`digest ${meta.date}: prices ${meta.pricesUpdated}, ${news.length} headlines available`);
}
if (import.meta.url === `file://${process.argv[1]}`) await main();

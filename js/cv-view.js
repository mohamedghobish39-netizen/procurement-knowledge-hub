// CV review page (route #cv-review). Members-only like the rest of the hub; not in the menu yet.
// State lives in memory only: no localStorage, no network, nothing saved.
import { analyze, toDocx, SOURCES, CRIT, GROUPS } from './cv.js';
import { CVT } from './cv-i18n.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const S = { text: '', orig: '', meta: null, opts: { market: 'gulf', years: '', jd: '' }, res: null, err: '', busy: false, note: '' };
let L = 'en';
const t = (k, a = {}) => String(CVT[L][k] ?? CVT.en[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => a[x] ?? '');
const $ = s => document.querySelector(s);
const SECS = ['contact', 'summary', 'experience', 'education', 'skills', 'certifications'];
const tone = p => p >= 80 ? 'ok' : p > 50 ? 'mid' : 'bad';

const srcLinks = crit => [...new Set((CRIT[crit] || []).slice(0, 4))].map(s => `<a href="${esc(SOURCES[s].u)}" target="_blank" rel="noopener" title="${esc(SOURCES[s].t)}">${esc(SOURCES[s].p)}</a>`).join(' · ');
const bar = (label, pct, extra = '') => `<div class="cvbar ${tone(pct)}"><div class="cvbar-h"><span>${esc(label)}</span><b>${pct}%${extra}</b></div><div class="cvbar-t"><i style="width:${Math.max(2, pct)}%"></i></div></div>`;

export function cvView(lang) {
  L = lang;
  const o = S.opts;
  return `<div class="cvpage"><h1 style="margin-top:36px">${esc(t('title'))}</h1><p class="lead">${esc(t('lead'))}</p>
  <div class="flag cvpriv">🔒 ${esc(t('privacy'))}</div>
  <form id="cvform" class="form cvform no-print" novalidate>
    <label class="fld"><span>${esc(t('file'))}</span><input id="cvfile" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label>
    <details ${S.meta?.kind === 'text' ? 'open' : ''}><summary>${esc(t('or_paste'))}</summary><textarea id="cvpaste" rows="8" placeholder="${esc(t('paste_ph'))}">${S.meta?.kind === 'text' ? esc(S.orig) : ''}</textarea></details>
    <div class="row2"><label class="fld"><span>${esc(t('market'))}</span><select id="cvmarket"><option value="gulf" ${o.market === 'gulf' ? 'selected' : ''}>${esc(t('m_gulf'))}</option><option value="intl" ${o.market === 'intl' ? 'selected' : ''}>${esc(t('m_intl'))}</option></select></label>
    <label class="fld"><span>${esc(t('years'))}</span><select id="cvyears">${[['', 'y_auto'], ['1', 'y_0'], ['5', 'y_3'], ['12', 'y_10']].map(([v, k]) => `<option value="${v}" ${String(o.years) === v ? 'selected' : ''}>${esc(t(k))}</option>`).join('')}</select></label></div>
    <details ${o.jd ? 'open' : ''}><summary>${esc(t('jd'))}</summary><textarea id="cvjd" rows="5" placeholder="${esc(t('jd_ph'))}">${esc(o.jd)}</textarea></details>
    <p class="row"><button class="btn" type="submit" id="cvgo">${esc(S.busy ? t('reading') : t('go'))}</button></p>
    <p class="meta cverr" id="cverr" role="alert">${esc(S.err)}</p>
  </form>
  <div id="cvout" aria-live="polite">${S.res ? results() : ''}</div></div>`;
}

function results() {
  const r = S.res;
  const verdict = r.score >= 80 ? 'v_strong' : r.score >= 60 ? 'v_good' : 'v_weak';
  const gname = id => t('G_' + id);
  const docBy = g => r.docIssues.filter(d => d.g === g);
  const st = r.stats;
  const lineIdx = Object.keys(r.issues).map(Number).sort((a, b) => a - b);
  return `<section class="cvsum">
    <div class="cvscore ${tone(r.score)}" style="--p:${r.score}"><div><b id="cvscore">${r.score}%</b><span>${esc(t('score'))}</span></div></div>
    <div><h2>${esc(t(verdict))}</h2><p class="meta">${esc(t('stats', { s: st.statements, m: st.withMetric, w: st.words, p: st.pages, e: st.pagesEstimated ? t('est') : '' }))}</p>
    ${S.note ? `<p class="cvnote">${esc(S.note)}</p>` : ''}
    ${r.placeholders ? `<div class="flag">${esc(t('ph_left', { n: r.placeholders }))}</div>` : ''}</div>
  </section>
  <div class="cvgrid">
    <section><h3>${esc(t('by_section'))}</h3>${SECS.map(s => bar(t('S_' + s), r.sections[s])).join('')}</section>
    <section><h3>${esc(t('by_group'))}</h3>${r.groups.map(g => bar(`${g.id}. ${gname(g.id)}`, g.pct, ` · ${g.pts}/${g.w}`)).join('')}</section>
  </div>
  <div class="cvgrid">
    <section class="cvsw ok"><h3>${esc(t('strengths'))}</h3>${r.strengths.length ? `<ul>${r.strengths.map(id => `<li>${esc(gname(id))} <span class="meta">(${r.groups.find(g => g.id === id).pct}%)</span></li>`).join('')}</ul>` : `<p class="meta">${esc(t('none_s'))}</p>`}</section>
    <section class="cvsw bad"><h3>${esc(t('weaknesses'))}</h3>${r.weaknesses.length ? `<ul>${r.weaknesses.map(id => `<li>${esc(gname(id))} <span class="meta">(${r.groups.find(g => g.id === id).pct}%)</span></li>`).join('')}</ul>` : `<p class="meta">${esc(t('none_w'))}</p>`}</section>
  </div>
  <section><h2>${esc(t('fixes'))}</h2>
    ${GROUPS.map(g => docBy(g.id)).flat().concat(r.docIssues.filter(d => !d.g)).map(d => `<div class="cvfix"><p>${esc(t('d_' + d.code, { ...d, list: (d.list || []).join(', '), est: d.est ? t('est') : '' }))}</p><p class="meta">${d.g ? esc(gname(d.g)) + ' · ' : ''}${esc(t('standard'))}: ${srcLinks(d.crit)}</p></div>`).join('') || `<p class="meta">—</p>`}
    ${r.keywords.mode === 'jd' ? `<p class="meta"><b>${esc(t('kw_found'))}:</b> ${esc(r.keywords.found.join(', ') || '—')}</p>` : `<p class="meta">${esc(t('kw_general'))}</p>`}
    ${r.linkedin ? '' : `<p class="meta">${esc(t('li_tip'))}</p>`}
  </section>
  <section class="cvmarket"><h3>${esc(t('market_h'))}</h3><p>${esc(t(S.opts.market === 'gulf' ? 'market_gulf' : 'market_intl'))}</p>
    ${r.personal ? `<p class="meta">${esc(t('pers_found'))}</p>` : ''}${r.photo ? `<p class="meta">${esc(t('photo_found'))}</p>` : ''}
    <p class="meta">${srcLinks('C18')}</p></section>
  <section><h2>${esc(t('annotated'))}</h2><p class="meta">${esc(t('annotated_note'))}</p>
    <div class="cvdoc" dir="auto">${r.lines.map(x => lineHtml(x, r)).join('')}</div>
    ${lineIdx.length ? '' : `<p class="meta">${esc(t('no_issue_lines'))}</p>`}
  </section>
  <section class="cvedit no-print"><h2>${esc(t('edit'))}</h2><p class="meta">${esc(t('edit_note'))}</p>
    <textarea id="cvtext" rows="16" dir="auto">${esc(S.text)}</textarea>
    <p class="row"><button class="btn" type="button" id="cvrecheck">${esc(t('recheck'))}</button>
    <button class="btn ghost" type="button" id="cvdocx">${esc(t('dl_docx'))}</button>
    <button class="btn ghost" type="button" id="cvtxt">${esc(t('dl_txt'))}</button>
    <button class="btn ghost" type="button" id="cvprint">${esc(t('dl_report'))}</button>
    ${S.text !== S.orig ? `<button class="btn ghost" type="button" id="cvreset">${esc(t('reset'))}</button>` : ''}</p>
    <p class="meta">${esc(t('docx_note'))}</p></section>
  <section class="cvmethod"><h3>${esc(t('method'))}</h3><p>${esc(t('method_text'))}</p>
    <h3>${esc(t('disagree'))}</h3><p>${esc(t('disagree_text'))}</p>
    <h3>${esc(t('sources'))}</h3><ol class="cvsrc">${Object.entries(SOURCES).map(([k, s]) => `<li id="src-${k}"><a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t)}</a> <span class="meta">${esc(s.p)} · ${esc(s.d)}</span></li>`).join('')}</ol></section>`;
}

function markHits(text, iss) {
  let h = esc(text);
  for (const z of iss) if (z.hit) { const e = esc(z.hit); const k = h.indexOf(e); if (k >= 0) h = h.slice(0, k) + `<mark>${e}</mark>` + h.slice(k + e.length); }
  return h;
}
function lineHtml(x, r) {
  const iss = r.issues[x.i];
  if (x.kind === 'heading') return `<div class="cvl cvh">${esc(x.text)}</div>`;
  if (!iss) return `<div class="cvl ${x.kind === 'role' ? 'cvrole' : ''}">${esc(x.text)}</div>`;
  const sug = r.sugg[x.i];
  const wait = iss.every(z => z.code === 'placeholder');
  return `<div class="cvl ${wait ? 'cvwait' : 'cvbad'}" id="cvl-${x.i}"><div class="cvline">${markHits(x.text, iss).replace(/\[([^\]]{1,80})\]/g, '<span class="ph">[$1]</span>')}</div>
    <div class="cvwhy"><b>${esc(t('why'))}:</b><ul>${iss.map(z => `<li>${esc(t('i_' + z.code, z))} <span class="meta">${esc(t('standard'))}: ${srcLinks(z.crit)}</span></li>`).join('')}</ul>
    ${sug ? `<div class="cvsug"><b>${esc(t('suggestion'))}:</b> <span class="cvsugt" dir="auto">${esc(sug).replace(/\[([^\]]+)\]/g, '<span class="ph">[$1]</span>')}</span>
      <span class="row no-print"><button class="btn sm" type="button" data-cvuse="${x.i}">${esc(t('use'))}</button><button class="btn sm ghost" type="button" data-cvcopy="${x.i}">${esc(t('copy'))}</button></span></div>` : ''}</div></div>`;
}

function run(keepScroll) {
  const y = window.scrollY;
  S.res = analyze(S.text, S.meta || { kind: 'text' }, { jd: S.opts.jd, years: S.opts.years, market: S.opts.market });
  $('#cvout').innerHTML = results();
  if (keepScroll) window.scrollTo(0, y); else $('#cvout').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function readOpts() {
  S.opts.market = $('#cvmarket').value; S.opts.years = $('#cvyears').value; S.opts.jd = $('#cvjd').value;
}
function saveBlob(name, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
const baseName = () => ((S.meta?.name || 'cv').replace(/\.[^.]+$/, '') || 'cv') + '-edited';

export function drawCV(lang) {
  L = lang;
  const form = $('#cvform'); if (!form) return;
  form.onsubmit = async e => {
    e.preventDefault(); readOpts(); S.err = ''; $('#cverr').textContent = '';
    const f = $('#cvfile').files[0]; const pasted = $('#cvpaste').value.trim();
    const btn = $('#cvgo');
    try {
      if (f) {
        if (!/\.(pdf|docx)$/i.test(f.name)) throw new Error('type');
        btn.disabled = true; btn.textContent = t('reading');
        const { readFile } = await import('./cv-parse.js');
        const r = await readFile(f).catch(err => { throw new Error(err.message === 'unsupported' ? 'type' : 'read'); });
        S.meta = r.meta; S.text = S.orig = r.text;
      } else if (pasted) { S.meta = { kind: 'text', extracted: true }; S.text = S.orig = pasted; }
      else throw new Error('empty');
      S.note = ''; run(false);
    } catch (err) { S.err = t(err.message === 'type' ? 'err_type' : err.message === 'empty' ? 'err_empty' : 'err_read'); $('#cverr').textContent = S.err; }
    finally { btn.disabled = false; btn.textContent = t('go'); }
  };
  ['cvmarket', 'cvyears'].forEach(id => { $('#' + id).onchange = () => { readOpts(); if (S.res) run(true); }; });
  $('#cvout').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cvuse) {
      const i = +b.dataset.cvuse; const lines = S.text.replace(/\r/g, '').split('\n');
      const end = S.res.lines.find(x => x.i === i)?.end ?? i;
      const lead = (lines[i].match(/^\s*(?:[•●▪◦‣∙·■□◆◇►▶➢➤✓✔❖*\-–—])\s*/) || [''])[0];
      lines.splice(i, end - i + 1, (lead || '• ') + S.res.sugg[i]);
      S.text = lines.join('\n'); S.note = t('used'); run(true);
    } else if (b.dataset.cvcopy) {
      try { await navigator.clipboard.writeText(S.res.sugg[+b.dataset.cvcopy]); b.textContent = t('copied'); } catch { /* clipboard blocked */ }
    } else if (b.id === 'cvrecheck') { readOpts(); S.text = $('#cvtext').value; S.note = ''; run(true); }
    else if (b.id === 'cvreset') { S.text = S.orig; S.note = ''; run(true); }
    else if (b.id === 'cvdocx') { S.text = $('#cvtext').value; saveBlob(baseName() + '.docx', toDocx(S.text)); }
    else if (b.id === 'cvtxt') { S.text = $('#cvtext').value; saveBlob(baseName() + '.txt', new Blob(['﻿' + S.text], { type: 'text/plain;charset=utf-8' })); }
    else if (b.id === 'cvprint') {
      document.body.classList.add('print-cv');
      const off = () => { document.body.classList.remove('print-cv'); window.removeEventListener('afterprint', off); };
      window.addEventListener('afterprint', off); window.print(); setTimeout(off, 60000);
    }
  };
}

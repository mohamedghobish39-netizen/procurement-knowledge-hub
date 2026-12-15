// Reads a CV file inside the browser. Nothing is uploaded: the bytes stay on the user's device.
// PDF: Mozilla PDF.js (Apache-2.0). DOCX: mammoth (BSD-2-Clause). Both vendored under js/vendor/.

let pdfjs, mammothP;
async function loadPdf() {
  if (!pdfjs) {
    pdfjs = await import('./vendor/pdfjs/pdf.min.js');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.js', import.meta.url).href;
  }
  return pdfjs;
}
function loadMammoth() {
  if (window.mammoth) return Promise.resolve(window.mammoth);
  return mammothP ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/mammoth/mammoth.browser.min.js', import.meta.url).href;
    s.onload = () => ok(window.mammoth); s.onerror = () => no(new Error('mammoth failed to load'));
    document.head.appendChild(s);
  });
}

const AR = /[؀-ۿ]/;
// Some PDF writers store Arabic in visual (left-to-right glyph) order with presentation forms.
// We normalise the letters (NFKC) and, when the text is visual, reverse each line back to reading
// order while keeping Latin/number runs (emails, phones, "SAP", "12%") the right way round.
const LTR_RUN = /[A-Za-z0-9@#$%&+=._\/:-]+(?:[ ,]+[A-Za-z0-9@#$%&+=._\/:-]+)*/g;
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<' };
const flip = s => [...s].reverse().map(c => MIRROR[c] || c).join('');
function visualToLogical(line) {
  if (!AR.test(line)) return line;
  return flip(line).replace(LTR_RUN, m => flip(m));
}
function isVisual(strs) {
  let fwd = 0, back = 0;
  for (const s of strs) for (const w of s.split(/\s+/)) { if (/^ال[؀-ۿ]{2,}/.test(w)) fwd++; if (/[؀-ۿ]{2,}لا$/.test(w)) back++; }
  return back > fwd && back >= 3;
}

function linesFrom(items, rtl, visual) {
  // group items into visual lines by their baseline
  const rows = [];
  for (const it of items) {
    let r = rows.find(r => Math.abs(r.y - it.y) <= Math.max(2, it.h * 0.4));
    if (!r) rows.push(r = { y: it.y, items: [] });
    r.items.push(it);
  }
  rows.sort((a, b) => b.y - a.y);
  const desc = rtl && !visual;
  return rows.map(r => {
    const its = r.items.sort((a, b) => desc ? b.x - a.x : a.x - b.x);
    let s = '';
    its.forEach((it, k) => {
      if (k) { const prev = its[k - 1]; const gap = desc ? prev.x - (it.x + it.w) : it.x - (prev.x + prev.w); s += gap > Math.max(1.5, it.h * 0.15) && !/\s$/.test(s) && !/^\s/.test(it.s) ? ' ' : ''; }
      s += it.s;
    });
    s = s.trim();
    return visual ? visualToLogical(s) : s;
  }).filter(Boolean);
}

// A gutter is a vertical line that no text crosses, with text on both sides on many rows.
function findGutter(items, vw) {
  if (items.length < 20) return null;
  let best = null;
  for (let f = 0.2; f <= 0.8; f += 0.01) {
    const x = f * vw;
    let cross = 0, left = 0, right = 0;
    const rowsL = new Set(), rowsR = new Set();
    for (const i of items) {
      if (i.x < x - 2 && i.x + i.w > x + 2) cross++;
      else if (i.x + i.w <= x + 2) { left++; rowsL.add(Math.round(i.y / 4)); }
      else { right++; rowsR.add(Math.round(i.y / 4)); }
    }
    const both = [...rowsL].filter(r => rowsR.has(r));
    // the gutter must be real white space, not two halves of one line of text
    const gaps = both.map(r => {
      const row = items.filter(i => Math.round(i.y / 4) === r);
      const le = Math.max(...row.filter(i => i.x + i.w <= x + 2).map(i => i.x + i.w));
      const rs = Math.min(...row.filter(i => i.x + i.w > x + 2).map(i => i.x));
      return rs - le;
    }).sort((a, b) => a - b);
    const med = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
    if (med >= 12 && cross <= Math.max(1, items.length * 0.02) && left >= items.length * 0.15 && right >= items.length * 0.15 && both.length >= 5) {
      const sc = Math.min(left, right) - cross * 5;
      if (!best || sc > best.sc) best = { x, sc };
    }
  }
  return best ? best.x : null;
}

export async function readPdf(buf) {
  const lib = await loadPdf();
  const doc = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  const out = []; let colPages = 0;
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vw = page.getViewport({ scale: 1 }).width;
    const tc = await page.getTextContent();
    const items = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str.normalize('NFKC'), x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 10 }));
    const rtl = items.filter(i => AR.test(i.s)).length > items.length / 2;
    const visual = rtl && isVisual(items.map(i => i.s));
    const split = findGutter(items, vw);
    if (split) {
      colPages++;
      const left = items.filter(i => i.x + i.w / 2 < split), right = items.filter(i => i.x + i.w / 2 >= split);
      const first = rtl ? right : left, second = rtl ? left : right;
      out.push(...linesFrom(first, rtl, visual), ...linesFrom(second, rtl, visual));
    } else out.push(...linesFrom(items, rtl, visual));
    out.push('');
  }
  return { text: out.join('\n'), meta: { kind: 'pdf', pages: doc.numPages, multiColumn: colPages > 0 } };
}

export async function readDocx(buf) {
  const m = await loadMammoth();
  const r = await m.convertToHtml({ arrayBuffer: buf });
  const html = r.value || '';
  const dom = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const lines = [];
  dom.body.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td').forEach(el => {
    if (el.tagName === 'P' && el.closest('li, td')) return;
    const t = el.textContent.replace(/\s+/g, ' ').trim(); if (!t) return;
    lines.push(el.tagName === 'LI' ? '• ' + t : t);
  });
  return { text: lines.join('\n'), meta: { kind: 'docx', tables: /<table/i.test(html), images: /<img/i.test(html) } };
}

export async function readFile(file) {
  const buf = await file.arrayBuffer();
  const name = (file.name || '').toLowerCase();
  const head = new Uint8Array(buf.slice(0, 5));
  const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46; // %PDF
  const isZip = head[0] === 0x50 && head[1] === 0x4b; // PK
  let r;
  if (isPdf) r = await readPdf(buf);
  else if (isZip && name.endsWith('.docx')) r = await readDocx(buf);
  else throw new Error('unsupported');
  r.meta.size = file.size; r.meta.name = file.name;
  r.meta.extracted = r.text.replace(/\s/g, '').length >= 200;
  return r;
}

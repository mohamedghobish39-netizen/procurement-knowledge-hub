import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, suggest, structure, headingOf, toDocx, CRIT, SOURCES, GROUPS, normDigits } from '../js/cv.js';
import { CVT } from '../js/cv-i18n.js';

const CV = `Ahmed Hassan
Procurement Engineer | Riyadh, Saudi Arabia
ahmed@example.com | +966 55 123 4567

PROFESSIONAL SUMMARY
Procurement engineer with 7 years in construction and MEP procurement across Saudi Arabia and Egypt.

WORK EXPERIENCE
Senior Procurement Engineer, ABC Contracting – Riyadh
Jan 2021 - Present
• Responsible for purchasing MEP materials for the project
• Negotiated with suppliers and reduced cost by 12% on electrical cables
• I was handling RFQs and comparing quotations from vendors
Procurement Engineer, XYZ Co – Cairo
Mar 2017 - Dec 2020
• Developed a supplier evaluation template used by 3 departments

EDUCATION
B.Sc. Mechanical Engineering, Cairo University, 2016

SKILLS
SAP MM, negotiation, tendering, supplier evaluation, Excel, contract management

CERTIFICATIONS
CIPS Level 4 Diploma (in progress)`;

test('weights total 100 and every criterion has opened sources', () => {
  assert.equal(GROUPS.reduce((s, g) => s + g.w, 0), 100);
  for (const g of GROUPS) for (const c of g.crit) assert.ok(CRIT[c]?.length, c);
  for (const list of Object.values(CRIT)) for (const s of list) assert.ok(SOURCES[s]?.u.startsWith('https://'), s);
});

test('deterministic: same text, same score', () => {
  assert.deepEqual(analyze(CV, {}, { now: 2026 }).score, analyze(CV, {}, { now: 2026 }).score);
});

test('headings in English and Arabic', () => {
  assert.equal(headingOf('WORK EXPERIENCE'), 'experience');
  assert.equal(headingOf('الخبرات العملية:'), 'experience');
  assert.equal(headingOf('Skills'), 'skills');
  assert.equal(headingOf('Negotiated with suppliers and reduced cost'), null);
});

test('flags lines without numbers, weak openers and pronouns; keeps good lines clean', () => {
  const r = analyze(CV, {}, { now: 2026 });
  const by = txt => r.issues[r.lines.find(x => x.text.includes(txt)).i] || [];
  assert.deepEqual(by('Responsible for').map(z => z.code).sort(), ['no_metric', 'weak_opener']);
  assert.ok(by('I was handling').some(z => z.code === 'pronoun'));
  assert.equal(by('reduced cost by 12%').length, 0);
  assert.equal(by('3 departments').length, 0);
  // job title lines are not treated as achievement statements
  assert.equal(by('Senior Procurement Engineer, ABC').length, 0);
});

test('suggestions reuse the user words and never invent numbers', () => {
  const s = suggest('• Responsible for purchasing MEP materials for the project', { needVerb: false, needMetric: true });
  assert.match(s, /^Purchased MEP materials for the project/);
  assert.match(s, /\[[^\]]+\]/);
  assert.doesNotMatch(s.replace(/\[[^\]]*\]/g, ''), /\d/);
  const a = suggest('• مسؤول عن شراء المواد الكهربائية', { needVerb: true, needMetric: true });
  assert.ok(a.includes('المواد الكهربائية') && a.includes('['));
  assert.ok(!a.includes('مسؤول عن'));
});

test('section scores and per-criterion breakdown', () => {
  const r = analyze(CV, {}, { now: 2026 });
  for (const k of ['contact', 'summary', 'experience', 'education', 'skills', 'certifications']) assert.ok(r.sections[k] >= 0 && r.sections[k] <= 100, k);
  assert.equal(r.sections.contact, 100);
  assert.equal(r.groups.length, 9);
  assert.ok(r.score > 40 && r.score < 95);
});

test('image-only file scores zero and explains why', () => {
  const r = analyze('Ahmed', { kind: 'pdf', pages: 2, extracted: false });
  assert.equal(r.score, 0);
  assert.ok(r.docIssues.some(d => d.code === 'not_text'));
});

test('ATS penalties: columns, tables, big file', () => {
  const base = analyze(CV, { kind: 'pdf', pages: 1 }, { now: 2026 }).groups.find(g => g.id === 'C').pct;
  const bad = analyze(CV, { kind: 'pdf', pages: 1, multiColumn: true, size: 3e6 }, { now: 2026 }).groups.find(g => g.id === 'C').pct;
  assert.ok(bad < base);
});

test('job description keywords', () => {
  const r = analyze(CV, {}, { now: 2026, jd: 'We need a procurement engineer with SAP, Incoterms, Oracle and tendering experience for MEP packages in Riyadh.' });
  assert.equal(r.keywords.mode, 'jd');
  assert.ok(r.keywords.missing.includes('incoterms'));
  assert.ok(r.keywords.found.includes('sap'));
});

test('arabic digits are normalised', () => {
  assert.equal(normDigits('خفض ١٢٪'), 'خفض 12٪');
  const r = analyze('الخبرات العملية\n• خفض تكلفة الكابلات بنسبة ١٢٪ خلال عام', {}, {});
  assert.equal(r.stats.withMetric, 1);
});

test('length rule depends on experience', () => {
  const r = analyze(CV, { pages: 3 }, { now: 2026, years: 1 });
  assert.ok(r.docIssues.some(d => d.code === 'too_many_pages' && d.maxPages === 1));
});

test('every message code has English and Arabic text', () => {
  const r = analyze('x\n• i helped the the team', {}, {});
  const codes = [...Object.values(r.issues).flat().map(z => 'i_' + z.code), ...r.docIssues.map(d => 'd_' + d.code)];
  for (const c of codes) { assert.ok(CVT.en[c], c); assert.ok(CVT.ar[c], c); }
});

test('docx export is a valid zip with document.xml', async () => {
  const b = await toDocx(CV).arrayBuffer();
  const u = new Uint8Array(b);
  assert.equal(u[0], 0x50); assert.equal(u[1], 0x4b);
  assert.ok(new TextDecoder().decode(u).includes('word/document.xml'));
});

test('arabic CV: headings, weak openers and export keep the user digits', async () => {
  const ar = 'الخبرات العملية\n• مسؤول عن شراء المواد الكهربائية للمشروع\n• خفض تكلفة الكابلات بنسبة ١٢٪ خلال عام 2023\nالتعليم\nبكالوريوس تجارة، 2018\nالمهارات\nالتفاوض، المناقصات';
  const r = analyze(ar, {}, {});
  const bad = r.lines.find(x => x.text.includes('مسؤول عن'));
  assert.ok(r.issues[bad.i].some(z => z.code === 'weak_opener'));
  const xml = new TextDecoder().decode(new Uint8Array(await toDocx(ar).arrayBuffer()));
  assert.ok(xml.includes('١٢٪') && xml.includes('<w:bidi/>'));
});

// Pure helpers for registration: validation, normalisation and CSV export (unit-tested).
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normaliseMobile(code, num) {
  const c = '+' + String(code || '').replace(/\D/g, '');
  let n = String(num || '').replace(/\D/g, '');
  const cd = c.slice(1);
  if (cd && n.startsWith('00' + cd)) n = n.slice(2 + cd.length);
  else if (cd && n.startsWith(cd) && n.length > 10) n = n.slice(cd.length);
  n = n.replace(/^0+/, '');
  return { code: c, number: n };
}

const list = v => (Array.isArray(v) ? v : String(v || '').split(',')).map(s => String(s).trim()).filter(Boolean).slice(0, 20);

// Returns { value, errors } where errors maps field -> i18n key.
export function validateProfile(p) {
  const e = {};
  const m = normaliseMobile(p.mobile_country_code, p.mobile_number);
  const v = {
    full_name: String(p.full_name || '').trim(),
    email: String(p.email || '').trim().toLowerCase(),
    mobile_country_code: m.code, mobile_number: m.number,
    country: String(p.country || '').trim() || null, city: String(p.city || '').trim() || null,
    job_title: String(p.job_title || '').trim() || null, industry: String(p.industry || '').trim() || null,
    years_experience: p.years_experience === '' || p.years_experience == null ? null : Number(p.years_experience),
    interests: list(p.interests), current_certs: list(p.current_certs), desired_certs: list(p.desired_certs),
    career_goals: String(p.career_goals || '').trim() || null
  };
  if (v.full_name.length < 2 || v.full_name.length > 120) e.full_name = 'v_name';
  if (!EMAIL_RE.test(v.email) || v.email.length > 254) e.email = 'v_email';
  if (!/^\+[1-9][0-9]{0,3}$/.test(v.mobile_country_code)) e.mobile_country_code = 'v_code';
  if (!/^[0-9]{5,14}$/.test(v.mobile_number)) e.mobile_number = 'v_mobile';
  if (v.years_experience != null && !(Number.isInteger(v.years_experience) && v.years_experience >= 0 && v.years_experience <= 60)) e.years_experience = 'v_years';
  if (v.career_goals && v.career_goals.length > 1000) e.career_goals = 'v_long';
  for (const k of ['country', 'city']) if (v[k] && v[k].length > 80) e[k] = 'v_long';
  for (const k of ['job_title', 'industry']) if (v[k] && v[k].length > 120) e[k] = 'v_long';
  if (!p.privacy) e.privacy = 'v_privacy';
  return { value: v, errors: e };
}

export const validPassword = s => typeof s === 'string' && s.length >= 8 && s.length <= 72;

// CSV with quoting and a guard against spreadsheet formula injection.
export function toCSV(rows, cols) {
  const cell = x => {
    let s = Array.isArray(x) ? x.join('; ') : x == null ? '' : String(x);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
}

/**
 * Knowledge Hub → Google Sheet daily sync + summary email.
 * Paste into the spreadsheet's Extensions > Apps Script, save, then run setup() once.
 * Free: uses your own Google account (UrlFetchApp + MailApp, 100 emails/day limit).
 * The secret token is created here and kept in this script's private properties;
 * only its SHA-256 fingerprint is written to the sheet, and that is what the database checks.
 */
const SIGNUPS = 'Website sign-ups';
const SETTINGS = 'Hub sync settings';
const COLS = ['created_at', 'full_name', 'email', 'mobile', 'country', 'city', 'job_title', 'industry', 'years_experience',
  'current_certs', 'desired_certs', 'interests', 'career_goals', 'may_contact', 'newsletter', 'advised_cips', 'advised_top', 'advised_at'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Knowledge Hub').addItem('Sync now', 'dailySync').addToUi();
}

function setup() {
  const s = sheet_(SETTINGS);
  const props = PropertiesService.getScriptProperties();
  let token = props.getProperty('HUB_TOKEN');
  if (!token) {
    token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty('HUB_TOKEN', token);
  }
  s.getRange('B4').setValue(sha256Hex_(token));
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'dailySync').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('dailySync').timeBased().everyDays(1).atHour(8).create();
  status_('Set up. Waiting for activation: send the token fingerprint (B4) to Claude.');
}

function dailySync() {
  const s = sheet_(SETTINGS);
  const url = String(s.getRange('B2').getValue()).replace(/\/$/, '');
  const key = String(s.getRange('B3').getValue());
  const token = PropertiesService.getScriptProperties().getProperty('HUB_TOKEN');
  if (!token) { status_('Run setup() first.'); return; }
  const sinceCell = s.getRange('B5').getValue();
  const since = sinceCell instanceof Date ? sinceCell.toISOString() : String(sinceCell || '1970-01-01T00:00:00Z');
  const res = UrlFetchApp.fetch(url + '/rest/v1/rpc/export_registrations', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { apikey: key, Authorization: 'Bearer ' + key },
    payload: JSON.stringify({ p_token: token, p_since: since })
  });
  const code = res.getResponseCode();
  s.getRange('B7').setValue(new Date());
  if (code !== 200) {
    status_(code === 401 || code === 403 ? 'Not activated yet (or token revoked). HTTP ' + code : 'Error HTTP ' + code + ': ' + res.getContentText().slice(0, 200));
    if (code >= 500 || code === 0) sendSummary_([], 'The sync could not reach the database (HTTP ' + code + '). It will try again tomorrow.');
    return;
  }
  const rows = JSON.parse(res.getContentText());
  if (rows.length) {
    const sh = sheet_(SIGNUPS);
    const values = rows.map(r => COLS.map(c => {
      const v = r[c];
      if (c === 'may_contact' || c === 'newsletter') return v ? 'Yes' : 'No';
      if (c === 'created_at' || c === 'advised_at') return v ? String(v).replace('T', ' ').slice(0, 16) : '';
      return v == null ? '' : String(v);
    }));
    // Update the member's existing row (matched by email) or add a new one.
    const last = sh.getLastRow();
    const emails = last > 1 ? sh.getRange(2, 3, last - 1, 1).getValues().map(r => String(r[0]).toLowerCase()) : [];
    values.forEach(v => {
      const i = emails.indexOf(String(v[2]).toLowerCase());
      const row = i >= 0 ? i + 2 : sh.getLastRow() + 1;
      if (i < 0) emails.push(String(v[2]).toLowerCase());
      sh.getRange(row, 1, 1, COLS.length).setNumberFormat('@').setValues([v]);
    });
    s.getRange('B5').setNumberFormat('@').setValue(rows[rows.length - 1].changed_at);
  }
  const since0 = new Date(since).getTime();
  const fresh = rows.filter(r => new Date(r.created_at).getTime() > since0);
  status_('OK: ' + fresh.length + ' new sign-up(s), ' + (rows.length - fresh.length) + ' updated, on last run.');
  sendSummary_(rows.map(r => Object.assign({ isNew: new Date(r.created_at).getTime() > since0 }, r)), '');
}

function sendSummary_(rows, problem) {
  const s = sheet_(SETTINGS);
  const to = String(s.getRange('B6').getValue() || Session.getEffectiveUser().getEmail());
  const ss = SpreadsheetApp.getActive();
  const day = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const total = Math.max(0, sheet_(SIGNUPS).getLastRow() - 1);
  const esc = x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const table = rows.length ? '<table border="1" cellpadding="6" style="border-collapse:collapse;font-family:Arial;font-size:13px"><tr>' +
    ['', 'Name', 'Email', 'Mobile', 'Country', 'Job title', 'Years', 'Suggested CIPS level', 'Top suggestions', 'May contact'].map(h => '<th>' + h + '</th>').join('') + '</tr>' +
    rows.map(r => '<tr><td>' + [r.isNew ? 'New' : 'Updated', r.full_name, r.email, r.mobile, r.country, r.job_title, r.years_experience, r.advised_cips || '—', r.advised_top || '—', r.may_contact ? 'Yes' : 'No'].map(esc).join('</td><td>') + '</td></tr>').join('') + '</table>'
    : '<p>لا توجد تسجيلات أو تحديثات جديدة اليوم. No new sign-ups or updates today.</p>';
  const nNew = rows.filter(r => r.isNew).length;
  const html = '<div style="font-family:Arial"><h2>ProcXpert Knowledge Hub: ' + nNew + ' new sign-up(s), ' + (rows.length - nNew) + ' updated, ' + day + '</h2>' +
    (problem ? '<p style="color:#b00">' + esc(problem) + '</p>' : '') + table +
    '<p>Total in the sheet: ' + total + '. <a href="' + ss.getUrl() + '">Open the sheet</a></p>' +
    '<p style="color:#666;font-size:12px">Contact only people marked "May contact = Yes", and only for what they agreed to.</p></div>';
  MailApp.sendEmail({ to: to, subject: 'ProcXpert Knowledge Hub sign-ups ' + day + ': ' + rows.filter(r => r.isNew).length + ' new', htmlBody: html });
}

function sha256Hex_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}
function sheet_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Missing tab: ' + name);
  return sh;
}
function status_(msg) { sheet_(SETTINGS).getRange('B8').setValue(msg); Logger.log(msg); }

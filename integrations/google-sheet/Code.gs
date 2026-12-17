/**
 * Knowledge Hub → Google Sheet: hourly sync, welcome email to each new member, daily summary email to the owner,
 * and the daily report email ("digest") to everyone who subscribed on the site (tab "Daily report subscribers").
 * Paste into the spreadsheet's Extensions > Apps Script, save, then run setup() once.
 * Free: uses your own Google account (UrlFetchApp + MailApp, 100 emails/day limit).
 * The secret token is created here and kept in this script's private properties;
 * only its SHA-256 fingerprint is written to the sheet, and that is what the database checks.
 */
const SIGNUPS = 'Website sign-ups';
const SETTINGS = 'Hub sync settings';
const WELCOME_COL = 19; // column S: when the welcome email was sent
const DIGEST = 'Daily report subscribers';
const DIGEST_COLS = ['email', 'lang', 'subscribed_at', 'status', 'last_sent'];
const HUB = 'https://mohamedghobish39-netizen.github.io/procurement-knowledge-hub/';
const DIGEST_RESERVE = 10; // emails kept back each day for welcome emails and your own summary
const COLS = ['created_at', 'full_name', 'email', 'mobile', 'country', 'city', 'job_title', 'industry', 'years_experience',
  'current_certs', 'desired_certs', 'interests', 'career_goals', 'may_contact', 'newsletter', 'advised_cips', 'advised_top', 'advised_at'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Knowledge Hub').addItem('Sync now', 'hourlySync').addItem('Send me a test welcome email', 'testWelcome')
    .addItem("Send me today's daily report (test)", 'testDigest').addToUi();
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
  ScriptApp.getProjectTriggers().filter(t => ['dailySync', 'hourlySync', 'dailySummary', 'dailyDigest'].includes(t.getHandlerFunction())).forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('hourlySync').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('dailyDigest').timeBased().everyDays(1).atHour(7).create();
  ScriptApp.newTrigger('dailySummary').timeBased().everyDays(1).atHour(8).create();
  // Welcome email settings (rows 10-14). Existing values are kept.
  const labels = [['Welcome email on? (Yes/No)', 'No'], ['Webinar title', ''], ['Webinar date and time (with time zone)', ''], ['Webinar registration link', ''], ['LinkedIn link', 'https://www.linkedin.com/in/mohamed-ghebish-5a2695182/'], ['Stop the webinar invite after (date, e.g. 2026-12-19)', '']];
  labels.forEach((l, i) => { s.getRange(10 + i, 1).setValue(l[0]); if (s.getRange(10 + i, 2).getValue() === '') s.getRange(10 + i, 2).setValue(l[1]); });
  // Daily report settings (rows 16-17).
  s.getRange('A16').setValue('Daily report email on? (Yes/No)'); if (s.getRange('B16').getValue() === '') s.getRange('B16').setValue('Yes');
  s.getRange('A17').setValue('Daily report: last run');
  digestSheet_();
  const sh = sheet_(SIGNUPS); if (!sh.getRange(1, WELCOME_COL).getValue()) sh.getRange(1, WELCOME_COL).setValue('welcome_sent');
  status_(s.getRange('B4').getValue() ? 'Set up: hourly sync, daily report at 7, daily summary at 8.' : 'Set up. Waiting for activation: send the token fingerprint (B4) to Claude.');
}

// Old name kept so an existing daily trigger still works until setup() is run again.
function dailySync() { hourlySync(); }

function hourlySync() {
  try { retryDigest_(); } catch (e) { Logger.log('Daily report retry: ' + e); }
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
    PropertiesService.getScriptProperties().setProperty('LAST_PROBLEM', 'The sync could not reach the database (HTTP ' + code + ').');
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
    values.forEach((v, k) => {
      const i = emails.indexOf(String(v[2]).toLowerCase());
      const row = i >= 0 ? i + 2 : sh.getLastRow() + 1;
      if (i < 0) emails.push(String(v[2]).toLowerCase());
      sh.getRange(row, 1, 1, COLS.length).setNumberFormat('@').setValues([v]);
      // Welcome each member once, only if they signed up in the last 3 days (never back-fill old members).
      const r = rows[k];
      if (!sh.getRange(row, WELCOME_COL).getValue() && Date.now() - new Date(r.created_at).getTime() < 3 * 864e5) {
        const sent = sendWelcome_(r);
        if (sent) sh.getRange(row, WELCOME_COL).setNumberFormat('@').setValue(Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd HH:mm') + ' UTC' + (sent === 'invite' ? ' + webinar' : ''));
      }
    });
    s.getRange('B5').setNumberFormat('@').setValue(rows[rows.length - 1].changed_at);
  }
  try { syncDigestSubscribers_(); } catch (e) { Logger.log('Daily report subscribers: ' + e); }
  const since0 = new Date(since).getTime();
  const fresh = rows.filter(r => new Date(r.created_at).getTime() > since0);
  status_('OK: ' + fresh.length + ' new sign-up(s), ' + (rows.length - fresh.length) + ' updated, on last run.');
  if (rows.length) {
    const props = PropertiesService.getScriptProperties();
    const pend = JSON.parse(props.getProperty('PENDING') || '[]');
    rows.forEach(r => { const x = Object.assign({ isNew: new Date(r.created_at).getTime() > since0 }, r); const j = pend.findIndex(p => p.email === r.email); if (j >= 0) { x.isNew = x.isNew || pend[j].isNew; pend[j] = x; } else pend.push(x); });
    props.setProperty('PENDING', JSON.stringify(pend.slice(-30).map(r => ({ isNew: r.isNew, full_name: r.full_name, email: r.email, mobile: r.mobile, country: r.country, job_title: r.job_title, years_experience: r.years_experience, advised_cips: r.advised_cips, advised_top: r.advised_top, may_contact: r.may_contact }))));
  }
}

// Daily email to the owner with everything the hourly syncs collected since yesterday.
function dailySummary() {
  const props = PropertiesService.getScriptProperties();
  const pend = JSON.parse(props.getProperty('PENDING') || '[]');
  const problem = props.getProperty('LAST_PROBLEM') || '';
  sendSummary_(pend, problem);
  props.deleteProperty('PENDING'); props.deleteProperty('LAST_PROBLEM');
}

// Welcome email from the owner's own Gmail (free, MailApp). The webinar invite is added only for members who agreed to marketing messages.
// Returns 'welcome', 'invite', or '' when not sent.
function sendWelcome_(r) {
  const s = sheet_(SETTINGS);
  if (String(s.getRange('B10').getValue()).trim().toLowerCase() !== 'yes' || !r.email) return '';
  if (MailApp.getRemainingDailyQuota() < 5) return '';
  const esc = x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const title = String(s.getRange('B11').getValue()).trim(), when = String(s.getRange('B12').getValue()).trim(), link = String(s.getRange('B13').getValue()).trim();
  const li = String(s.getRange('B14').getValue()).trim();
  const endCell = s.getRange('B15').getValue();
  const ended = endCell && (endCell instanceof Date ? endCell.getTime() + 864e5 : new Date(String(endCell) + 'T23:59:59').getTime()) < Date.now();
  const invite = !!(r.newsletter && title && link && !ended);
  const first = String(r.full_name || '').trim().split(/\s+/)[0] || '';
  const hub = 'https://mohamedghobish39-netizen.github.io/procurement-knowledge-hub/';
  const img = hub + 'assets/founder.png';
  const feat = [
    ['#advisor', 'اختار شهادتي', 'اكتب خبرتك وطبيعة شغلك، وتطلعلك الشهادات الأنسب ليك (CIPS وISM وASCM وIPSCMI وغيرها) مع سبب كل ترشيح، ومنها مستوى CIPS اللي تبدأ منه.'],
    ['#certifications', 'الشهادات والمناهج', 'كل شهادة بجهتها ومتطلباتها، والمناهج بالوحدات والمواضيع، من المصادر الرسمية.'],
    ['#jobs', 'الوظايف', 'وظايف مشتريات وسلاسل إمداد في السعودية والإمارات ومصر، بتتحدث تلقائيًا، وكل وظيفة بلينك إعلانها الأصلي.'],
    ['#library', 'الأبحاث العلمية', 'أحدث الأبحاث المنشورة في مجلات علمية عن المشتريات وسلاسل الإمداد والذكاء الاصطناعي، مع بحث بالكلمات.'],
    ['#library', 'دراسات حالة حقيقية', 'أحداث حقيقية زي أزمة الرقائق والبحر الأحمر، بالأرقام والمصادر والدروس المستفادة للمشتريات.'],
    ['#news', 'الأخبار', 'أخبار المشتريات وسلاسل الإمداد من مصادر عالمية وعربية، متقسمة حسب القطاع.']
  ];
  const html = '<div dir="rtl" style="font-family:Arial,Tahoma;font-size:15px;line-height:1.7;color:#343331;max-width:600px">' +
    '<div style="border-top:4px solid #079F56;padding-top:12px"><b style="color:#079F56;font-size:18px">ProcXpert</b></div>' +
    '<p>أهلًا ' + esc(first) + '،</p>' +
    '<p>شكرًا إنك سجلت في <b>ProcXpert Knowledge Hub</b>، المنصة المجانية للمتخصصين في المشتريات وسلاسل الإمداد في العالم العربي. ده اللي مستنيك جوه:</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">' +
    feat.map(f => '<tr><td style="padding:8px 0;border-bottom:1px solid #e6e6dc;vertical-align:top;width:22px;color:#079F56;font-weight:bold">✓</td><td style="padding:8px 0;border-bottom:1px solid #e6e6dc"><a href="' + hub + f[0] + '" style="color:#079F56;font-weight:bold;text-decoration:none">' + f[1] + '</a><br><span style="font-size:14px">' + f[2] + '</span></td></tr>').join('') +
    '</table>' +
    '<p style="margin:16px 0"><a href="' + hub + '" style="background:#343331;color:#fff;padding:9px 18px;border-radius:6px;text-decoration:none">ادخل الموقع</a></p>' +
    (invite ? '<div style="background:#F5F5E9;padding:14px;border-radius:8px;margin:16px 0"><p style="margin:0 0 6px">وعشان تستفيد أكتر، يسعدني أعزمك على الويبينار الجاي:</p>' +
      '<p style="margin:0"><b>📌 ' + esc(title) + '</b></p>' + (when ? '<p style="margin:0">🗓️ ' + esc(when) + '</p>' : '') +
      '<p style="margin:10px 0 0"><a href="' + esc(link) + '" style="background:#079F56;color:#fff;padding:8px 16px;border-radius:6px;text-decoration:none">سجّل في الويبينار</a></p></div>' : '') +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:18px 0;border:1px solid #e6e6dc;border-radius:10px"><tr>' +
    '<td style="padding:14px;width:96px;vertical-align:top"><img src="' + img + '" width="88" height="88" alt="محمد غبيش" style="border-radius:50%;display:block"></td>' +
    '<td style="padding:14px 0 14px 14px;vertical-align:top"><b style="font-size:16px">محمد غبيش</b><br><span style="color:#079F56;font-size:13px">مهندس مشتريات · مدرّب CIPS · مؤسس ProcXpert</span>' +
    '<p style="margin:8px 0 0;font-size:14px">مهندس مشتريات بخبرة عملية أكتر من 9 سنين، ومدرّب CIPS بيجهّز المتخصصين لشهاداتهم. أسست قناة ProcXpert عشان أشرح المشتريات وسلاسل الإمداد بالعربي بشكل بسيط، بقصص حقيقية وأمثلة عملية. والمنصة دي طلعت من الأسئلة اللي بسمعها كل يوم: أختار أنهي شهادة؟ أبدأ منين؟ وأتابع الجديد إزاي؟</p>' +
    (li ? '<p style="margin:8px 0 0"><a href="' + esc(li) + '" style="color:#079F56">تابعني على لينكدإن</a></p>' : '') + '</td></tr></table>' +
    '<p>مع تحياتي،<br>محمد غبيش · ProcXpert</p>' +
    '<p style="color:#888;font-size:12px">وصلك الإيميل ده لأنك سجلت في ProcXpert Knowledge Hub. لو مش عايز رسائل تانية، رد على الإيميل ده بكلمة "إلغاء".</p></div>';
  MailApp.sendEmail({ to: r.email, subject: invite ? 'أهلًا بيك في ProcXpert 👋 ودعوة للويبينار الجاي' : 'أهلًا بيك في ProcXpert 👋', htmlBody: html, name: 'ProcXpert' });
  return invite ? 'invite' : 'welcome';
}

// Sends the welcome email (with the webinar part) to you, so you can see it before turning it on.
function testWelcome() {
  const me = Session.getEffectiveUser().getEmail();
  const s = sheet_(SETTINGS); const was = s.getRange('B10').getValue();
  s.getRange('B10').setValue('Yes');
  try { sendWelcome_({ email: me, full_name: 'Test', newsletter: true }); } finally { s.getRange('B10').setValue(was); }
  status_('Test welcome email sent to ' + me);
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
    (problem ? '<p style="color:#b00">' + esc(problem) + '</p>' : '') + table + digestLine_() +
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

// ---------- Daily report (digest) to site subscribers ----------
// The report itself is built every morning by the site (data/digest/ar.html and en.html); this only mails it,
// one email per subscriber in their language, each with their own one-click unsubscribe link.
function digestSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(DIGEST);
  if (!sh) { sh = ss.insertSheet(DIGEST); sh.getRange(1, 1, 1, DIGEST_COLS.length).setValues([DIGEST_COLS]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}

function fetchSubscribers_() {
  const s = sheet_(SETTINGS);
  const url = String(s.getRange('B2').getValue()).replace(/\/$/, ''), key = String(s.getRange('B3').getValue());
  const token = PropertiesService.getScriptProperties().getProperty('HUB_TOKEN');
  if (!token) throw new Error('Run setup() first.');
  const res = UrlFetchApp.fetch(url + '/rest/v1/rpc/export_digest_subscribers', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { apikey: key, Authorization: 'Bearer ' + key }, payload: JSON.stringify({ p_token: token })
  });
  if (res.getResponseCode() !== 200) throw new Error('Could not read subscribers (HTTP ' + res.getResponseCode() + '): ' + res.getContentText().slice(0, 150));
  return JSON.parse(res.getContentText());
}

// Copies the subscriber list into the tab, keeping each row's last_sent date. Returns the rows with their tokens.
function syncDigestSubscribers_() {
  const subs = fetchSubscribers_();
  const sh = digestSheet_();
  const last = sh.getLastRow();
  const prev = {};
  if (last > 1) sh.getRange(2, 1, last - 1, DIGEST_COLS.length).getValues().forEach(r => { prev[String(r[0]).toLowerCase()] = String(r[4] || ''); });
  const rows = subs.map(x => [x.email, x.lang, String(x.created_at).replace('T', ' ').slice(0, 16), x.unsubscribed_at ? 'Unsubscribed' : 'Active', prev[x.email] || '']);
  if (last > 1) sh.getRange(2, 1, last - 1, DIGEST_COLS.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, DIGEST_COLS.length).setNumberFormat('@').setValues(rows);
  return subs.map((x, i) => Object.assign({ row: i + 2, lastSent: rows[i][4] }, x));
}

function digestFiles_() {
  const get = f => UrlFetchApp.fetch(HUB + 'data/digest/' + f + '?t=' + Date.now(), { muteHttpExceptions: true });
  const m = get('digest.json');
  if (m.getResponseCode() !== 200) throw new Error('Report not found on the site (HTTP ' + m.getResponseCode() + ').');
  const meta = JSON.parse(m.getContentText());
  if (meta.date !== Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd')) { const e = new Error('Today\'s report is not on the site yet (latest: ' + meta.date + '). Will try again every hour until noon.'); e.notReady = true; throw e; }
  const html = {};
  ['ar', 'en'].forEach(l => { const r = get(l + '.html'); if (r.getResponseCode() === 200) html[l] = r.getContentText('UTF-8'); });
  if (!html.ar && !html.en) throw new Error('Report pages missing on the site.');
  return { meta: meta, html: html };
}

function sendDigest_(to, lang, token, f) {
  const l = f.html[lang] ? lang : (f.html.ar ? 'ar' : 'en');
  const unsub = HUB + '#unsub-' + token;
  MailApp.sendEmail({ to: to, subject: f.meta.subjects[l], htmlBody: f.html[l].split('{{UNSUB_URL}}').join(unsub), name: 'ProcXpert' });
}

function dailyDigest() {
  const s = sheet_(SETTINGS), props = PropertiesService.getScriptProperties();
  const mark = msg => { s.getRange('B17').setValue(Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd HH:mm') + ' UTC: ' + msg); props.setProperty('DIGEST_REPORT', msg); };
  if (String(s.getRange('B16').getValue()).trim().toLowerCase() !== 'yes') { mark('Off (B16 is not Yes).'); return; }
  let subs, f;
  try { subs = syncDigestSubscribers_(); f = digestFiles_(); }
  catch (e) { mark('Not sent: ' + e.message); if (!e.notReady || localHour_() >= 12) props.setProperty('LAST_PROBLEM', 'Daily report: ' + e.message); return; }
  const today = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
  // Oldest "last sent" first, so if the daily email limit runs out, tomorrow starts with whoever was skipped today.
  const todo = subs.filter(x => !x.unsubscribed_at && x.lastSent.slice(0, 10) !== today).sort((a, b) => a.lastSent < b.lastSent ? -1 : a.lastSent > b.lastSent ? 1 : 0);
  const active = subs.filter(x => !x.unsubscribed_at).length;
  const sh = digestSheet_();
  let sent = 0, failed = 0;
  for (const x of todo) {
    if (MailApp.getRemainingDailyQuota() <= DIGEST_RESERVE) break;
    try { sendDigest_(x.email, x.lang, x.unsub_token, f); sh.getRange(x.row, 5).setNumberFormat('@').setValue(Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd HH:mm')); sent++; }
    catch (e) { failed++; Logger.log('Daily report to ' + x.email + ' failed: ' + e); }
  }
  const left = todo.length - sent - failed;
  props.setProperty('DIGEST_DONE', today);
  mark('Sent ' + sent + ' of ' + active + ' active subscribers' + (failed ? ', ' + failed + ' failed' : '') + (left > 0 ? ', ' + left + ' not sent: Gmail daily email limit reached' : '') + '.');
  if (left > 0) props.setProperty('LAST_PROBLEM', 'Daily report: ' + left + ' subscriber(s) did not get today\'s report because the Gmail daily email limit was reached. They will be first tomorrow.');
}

// Called by the hourly sync: if the 7:00 run found no fresh report (the site build was late), try again each hour until noon.
function retryDigest_() {
  const done = PropertiesService.getScriptProperties().getProperty('DIGEST_DONE');
  const h = localHour_();
  if (h > 7 && h <= 12 && done !== Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd')) dailyDigest();
}

function localHour_() { return Number(Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'H')); }

// Sends today's report to you only, in Arabic and English, without touching the subscriber list.
function testDigest() {
  const me = Session.getEffectiveUser().getEmail(), f = digestFiles_();
  ['ar', 'en'].forEach(l => { if (f.html[l]) sendDigest_(me, l, '00000000-0000-0000-0000-000000000000', f); });
  status_('Test daily report sent to ' + me);
}

function digestLine_() {
  const props = PropertiesService.getScriptProperties();
  const rep = props.getProperty('DIGEST_REPORT') || '';
  let total = 0, active = 0, fresh = 0;
  try {
    const sh = digestSheet_(), last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, DIGEST_COLS.length).getValues().forEach(r => { total++; if (r[3] === 'Active') { active++; if (Date.now() - new Date(String(r[2]).replace(' ', 'T') + ':00Z').getTime() < 864e5) fresh++; } });
  } catch (e) { return ''; }
  return '<h3>Daily report subscribers</h3><p>' + active + ' active (' + fresh + ' new in the last 24 hours), ' + (total - active) + ' unsubscribed. ' + (rep ? 'Today: ' + rep.replace(/[<>&]/g, '') : '') +
    '<br>Gmail lets this script send about 100 emails a day; above roughly 90 subscribers you will need a free mailing service.</p>';
}

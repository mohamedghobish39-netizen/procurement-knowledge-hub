// End-to-end smoke test in real Chrome via Playwright. Usage: node tests/e2e.mjs [baseUrl]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const base = process.argv[2] || 'http://localhost:8080/';
const shots = new URL('../docs/screenshots/', import.meta.url).pathname;
const results = []; const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond, info }); console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${info ? ' - ' + info : ''}`); };

const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const errors = [];
async function page(vp) {
  const ctx = await browser.newContext({ viewport: vp });
  // Visitor checks run with the backend unreachable (offline fallback), whatever this machine's network allows; the account flow below uses a mock.
  await ctx.route(/supabase\.co/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => m.type() === 'error' && !/fonts\.g/.test(m.text()) && !/supabase\.co/.test(m.location()?.url || '') && errors.push(m.text()));
  return p;
}
const p = await page({ width: 1366, height: 900 });
const go = async h => { await p.goto(base + '#' + h); await p.waitForSelector('main#app h1, main#app .empty'); };

await go('home');
ok('home renders hero and KPIs', await p.isVisible('.hero h1') && (await p.$$('.kpis b')).length === 4);
ok('home shows the ProcXpert brand card, no source monitor strip', await p.isVisible('.brandcard img[alt=ProcXpert]') && !(await p.$('.board')) && !(await p.textContent('main')).includes('Source monitor'));
ok('home lists real case studies and header uses the logo', (await p.$$('main a[href^="#case-"]')).length === 3 && await p.isVisible('header .logo img'));
await p.screenshot({ path: shots + '01-home-en-desktop.png', fullPage: false });

await go('prices');
ok('prices page shows only daily tables (FX, precious metals, energy), each with a source line', (await p.$$('table.px')).length === 3 && (await p.$$('.px-src a')).length === 3 && !(await p.textContent('main')).includes('monthly averages') && (await p.textContent('main')).includes('Palladium') && (await p.textContent('main')).includes('Central Bank of Egypt'));
await p.click('button[data-pxfx="sar"]'); await p.waitForTimeout(100);
ok('prices: switching the currency group shows SAMA rates', (await p.textContent('main')).includes('Saudi Central Bank') && (await p.textContent('table.px')).includes('3.750'));
await p.screenshot({ path: shots + '18-prices.png', fullPage: true });
for (const r of ['prices', 'certifications', 'cert-cips', 'cips', 'curricula', 'prog-ipscmi-cipp-bok', 'prog-ipscmi-x-caipscm', 'prog-ipscmi-x-cicm', 'prog-ipscmi-x-cobafp', 'cert-cipp', 'library', 'article-tco', 'case-kfc-uk-2018', 'compare', 'jobs', 'about', 'news', 'account', 'privacy']) {
  await go(r); ok(`route #${r} renders`, (await p.textContent('main')).length > 100);
}
for (const r of ['updates', 'tools', 'glossary', 'sources', 'admin']) { await go(r); ok(`#${r} is hidden from visitors (parked or admin-only)`, (await p.textContent('main h3')) === '404'); }
ok('nav hides Updates, Tools, Sources and Admin from visitors', !(await p.$('nav.main a[href="#updates"], nav.main a[href="#tools"], nav.main a[href="#sources"], nav.main a[href="#admin"]')));
await go('prog-ipscmi-ciscm');
ok('IPSCMI syllabus cites the official website page', (await p.textContent('main')).includes('Official website') && !!(await p.$('main a[href="https://www.ipscmi.org/Supplychain/CISCM/"]')));
await go('cips');
ok('CIPS hub shows L4 modules with LOs and ACs', (await p.textContent('main')).includes('L4M1') && (await p.$$('ol.los li')).length > 10);
await p.click('[data-lvl="5"]'); await p.waitForTimeout(100);
ok('CIPS level switch to L5 shows Category Management', (await p.textContent('main')).includes('Category Management'));
await p.screenshot({ path: shots + '13-cips-hub.png', fullPage: false });
await go('prog-ipscmi-x-cicm');
ok('IPSCMI CICM shows module topics, objectives and audience from the official page', (await p.$$('ol.los li')).length > 40 && (await p.textContent('main')).includes('Opportunity analysis') && (await p.textContent('main')).includes('What you will be able to do'));
await go('curricula');
ok('curricula library has no training-provider outlines left', !(await p.textContent('main')).includes('preparation course outline') && (await p.textContent('main')).includes('CAIPSCM'));
await go('cert-cips');
ok('CIPS page cites salary guide facts with page refs', (await p.textContent('main')).includes('7,130') && (await p.textContent('main')).includes('PDF p.'));
await go('cert-cpsm');
ok('unverified fees show "Not yet verified"', (await p.textContent('dl.facts')).includes('Not yet verified'));
await p.screenshot({ path: shots + '02-cert-detail.png' });

await go('compare');
const first = await p.textContent('#rank .rank b');
await p.selectOption('#preset', 'log'); await p.waitForTimeout(100);
await p.click('[data-sel="cltd"]'); await p.waitForTimeout(100);
const top = await p.textContent('#rank .rank b');
ok('compare: logistics preset with CLTD selected ranks CLTD first', top === 'CLTD', `before=${first} after=${top}`);
ok('compare: no-data criteria shown as No data, not zero', (await p.$$('#matrix td.na')).length > 0);
await p.screenshot({ path: shots + '03-compare.png', fullPage: true });

await go('library');
ok('library has Articles, Research and Case studies tabs', (await p.$$('.tabs [data-libtab]')).length === 3);
await p.click('[data-libtab="research"]'); await p.waitForTimeout(100);
ok('research tab: topic chips and a Google Scholar link (no scraping)', (await p.$$('[data-rtopic]')).length === 7 && !!(await p.$('a[href^="https://scholar.google.com/scholar?"]')));
await p.fill('#rq', 'supplier'); await p.waitForTimeout(80);
ok('research search filters papers across all topics by keyword', (await p.$$('#paperlist ol.papers li')).length > 0 && (await p.$$eval('#paperlist ol.papers li b', bs => bs.every(b => /supplier/i.test(b.closest('li').textContent)))));
await p.fill('#rq', ''); await p.waitForTimeout(50);
await p.click('[data-libtab="cases"]'); await p.waitForTimeout(100);
ok('case studies tab lists sourced cases', (await p.$$('main a[href^="#case-"]')).length >= 24);
await p.click('[data-casetopic="mena"]'); await p.waitForTimeout(100);
ok('case studies filter by sector (MENA shows Abqaiq and the Red Sea)', !!(await p.$('a[href="#case-abqaiq-2019"]')) && !!(await p.$('a[href="#case-red-sea-2023"]')) && !(await p.$('a[href="#case-hershey-erp-1999"]')));
await p.click('[data-casetopic="all"]'); await p.waitForTimeout(50);
await p.fill('#cq', 'ERP'); await p.waitForTimeout(80);
ok('case search finds Hershey and Lidl for "ERP" and hides unrelated cases', !!(await p.$('#caselist a[href="#case-hershey-erp-1999"]')) && !(await p.$('#caselist a[href="#case-rana-plaza-2013"]')));
await p.fill('#cq', 'السعودية'); await p.waitForTimeout(80);
ok('case search works in Arabic', !!(await p.$('#caselist a[href="#case-abqaiq-2019"]')));
await p.fill('#cq', ''); await p.waitForTimeout(50);
await go('case-ever-given-2021');
ok('case page shows facts, lessons and external sources', (await p.textContent('main')).includes('Lessons for procurement') && (await p.$$('main ol li a[href^="https://"]')).length >= 2);
await p.screenshot({ path: shots + '04-case.png' });
await go('library'); await p.click('[data-libtab="articles"]');

await p.fill('#q', 'negotiation'); await p.press('#q', 'Enter'); await p.waitForSelector('main h1');
ok('global search finds the negotiation article', (await p.textContent('main')).includes('Preparing a negotiation'));
await p.fill('#q', 'whole-life costing'); await p.press('#q', 'Enter'); await p.waitForTimeout(100);
ok('search finds CIPS learning outcomes', (await p.textContent('main')).includes('L4M7'));
await p.fill('#q', 'zzzqqq'); await p.press('#q', 'Enter'); await p.waitForTimeout(100);
ok('search empty state', (await p.textContent('main')).includes('No results'));

// Arabic / RTL
await go('home'); await p.click('#lang'); await p.waitForTimeout(150);
ok('Arabic switches dir=rtl and lang=ar', await p.evaluate(() => document.documentElement.dir === 'rtl' && document.documentElement.lang === 'ar'));
ok('Arabic hero text shown', (await p.textContent('.hero h1')).includes('المشتريات'));
await p.screenshot({ path: shots + '07-home-ar.png' });
await p.fill('#q', 'التفاوض'); await p.press('#q', 'Enter'); await p.waitForTimeout(150);
ok('Arabic search finds results', (await p.$$('main .card')).length > 0);
await go('compare'); await p.screenshot({ path: shots + '08-compare-ar.png' });
ok('language persists after reload', await (async () => { await p.reload(); await p.waitForTimeout(200); return p.evaluate(() => document.documentElement.dir === 'rtl'); })());

// Mobile
const m = await page({ width: 390, height: 844 });
for (const [h, f] of [['home', '09-mobile-home.png'], ['news', '10-mobile-news.png'], ['compare', '11-mobile-compare.png'], ['prices', '19-mobile-prices.png']]) {
  await m.goto(base + '#' + h); await m.waitForSelector('main h1');
  const wide = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  ok(`mobile #${h} has no horizontal overflow`, !wide);
  await m.screenshot({ path: shots + f, fullPage: h !== 'home' });
}
await m.click('#burger'); ok('mobile menu opens', await m.isVisible('nav.main a[href="#library"]'));
await m.click('nav.main a[href="#library"]'); await m.waitForTimeout(100);
ok('mobile menu navigates and closes', (await m.textContent('main h1')).includes('Knowledge library') && !(await m.isVisible('nav.main a[href="#about"]')));

// Jobs: empty state is honest, then admin import shows the record (test-only input in this throwaway browser)
await go('jobs'); if (await p.evaluate(() => document.documentElement.dir === 'rtl')) { await p.click('#lang'); await p.waitForTimeout(150); }
ok('jobs page shows collected jobs (or an honest empty state) and coverage', ((await p.$$('main a[href^="https://jooble.org"], main a[href*=".jooble.org"]')).length > 0 || (await p.textContent('main')).includes('No job advertisements collected yet')) && (await p.textContent('main')).includes('Coverage'));
if (await p.$('#jq')) {
  const total = await p.$$eval('#joblist tbody tr', r => r.length);
  ok('jobs page has no off-topic warehouse labour roles', !(await p.textContent('#joblist')).includes('MHE Operator'));
  await p.fill('#jq', 'procurement'); await p.waitForTimeout(150);
  const n1 = await p.$$eval('#joblist tbody tr', r => r.length);
  ok('jobs keyword search narrows the list', n1 > 0 && n1 < total && (await p.textContent('#jcount')).includes(String(n1)));
  await p.fill('#jq', ''); await p.selectOption('select[data-jf="field"]', 'logistics'); await p.waitForTimeout(150);
  const t2 = await p.$$eval('#joblist tbody tr td:first-child .meta', r => r.map(x => x.textContent));
  ok('jobs field filter shows only that field', t2.length > 0 && t2.every(x => x.includes('Logistics')));
  await p.selectOption('select[data-jf="country"]', 'Egypt'); await p.waitForTimeout(250);
  const t3 = await p.$$eval('#joblist tbody tr td:nth-child(3)', r => r.map(x => x.textContent));
  ok('jobs country filter (with field kept) shows only Egypt', t3.length > 0 && t3.every(x => x.includes('Egypt')));
  await p.click('#jreset'); await p.waitForTimeout(250);
  ok('jobs clear filters restores the full list', (await p.$$eval('#joblist tbody tr', r => r.length)) === total);
  await p.click('#lang'); await p.waitForTimeout(250);
  await p.fill('#jq', 'مشتريات الرياض'); await p.waitForTimeout(150);
  const t4 = await p.$$eval('#joblist tbody tr', r => r.map(x => x.textContent));
  ok('jobs Arabic search finds Riyadh procurement roles', t4.length > 0 && t4.every(x => x.includes('Riyadh')));
  await p.fill('#jq', ''); await p.click('#lang'); await p.waitForTimeout(250);
}
ok('jobs page hides the sources table from visitors', !(await p.textContent('main')).includes('visible to admins only'));

// Certifications grouped by issuing body with track filter
await go('certifications');
ok('certifications grouped by issuing body (7 bodies)', (await p.$$('section.body')).length === 7 && (await p.textContent('main')).includes('Council of Supply Chain Management Professionals'));
await p.click('[data-track="procurement"]'); await p.waitForTimeout(100);
ok('procurement track hides supply-chain-only bodies', !(await p.$('#body-ascm')) && !!(await p.$('#body-ism')) && !(await p.textContent('#body-cips')).includes('CIPS supply chain qualifications'));
await p.click('[data-track="supply-chain"]'); await p.waitForTimeout(100);
ok('supply chain track shows ASCM and IPSCMI supply ladder only', !!(await p.$('#body-ascm')) && (await p.textContent('#body-ipscmi')).includes('CISCM') && !(await p.textContent('#body-ipscmi tbody')).includes('CIPP'));
await p.screenshot({ path: shots + '16-bodies.png', fullPage: false });
await p.click('[data-track="all"]');

// Certification advisor
await go('advisor');
await p.fill('#advform input[name=years]', '5'); await p.fill('#advform input[name=title]', 'Procurement Engineer');
await p.fill('#advform textarea[name=description]', 'I prepare RFQs, compare supplier offers and negotiate subcontracts');
await p.click('#advform button[type=submit]'); await p.waitForSelector('ol.picks li');
ok('advisor recommends CIPS L4 first for a 5-year procurement engineer, with reasons', (await p.textContent('ol.picks li:first-child h3')).includes('CIPS L4') && (await p.$$('ol.picks li:first-child ul li')).length >= 2);
await p.fill('#advform input[name=title]', 'Category manager'); await p.fill('#advform textarea[name=description]', 'category strategy and spend analysis');
await p.click('#advform button[type=submit]'); await p.waitForTimeout(150);
ok('advisor suggests the IPSCMI CICM course to a category manager, with a syllabus link', (await p.textContent('ol.picks li:first-child h3')).includes('CICM') && !!(await p.$('ol.picks li:first-child a[href="#prog-ipscmi-x-cicm"]')));
await p.fill('#advform input[name=title]', 'Procurement Engineer'); await p.fill('#advform textarea[name=description]', 'I prepare RFQs, compare supplier offers and negotiate subcontracts');
await p.click('#advform button[type=submit]'); await p.waitForTimeout(150);
ok('advisor shows detected areas and the disclaimer', (await p.textContent('#advout')).includes('we detected') && (await p.textContent('#advout')).includes('not official advice'));
await p.screenshot({ path: shots + '17-advisor.png', fullPage: true });
await p.click('#lang'); await p.waitForTimeout(150);
ok('advisor results survive language switch to Arabic', (await p.textContent('#advout')).includes('أنسب الشهادات لك'));
await p.click('#lang'); await p.waitForTimeout(150);

// News: honest empty state before the first scheduled run
await go('news');
ok('news page lists headlines with fetch time; sources table hidden from visitors', (await p.$$('ol.news li')).length > 50 && /Last successful fetch|behind schedule/.test(await p.textContent('main')) && !(await p.$('main table')));
ok('news sector chips (7 sectors + all)', (await p.$$('[data-newssec]')).length === 8);
const allN = (await p.$$('ol.news li')).length; await p.click('[data-newssec="logistics"]'); await p.waitForTimeout(100);
const logN = (await p.$$('ol.news li')).length;
ok('news logistics sector filters the list', logN > 0 && logN < allN && (await p.$$eval('ol.news li .meta', a => a.every(x => /Logistics/.test(x.textContent)))), `${logN}/${allN}`);
await p.click('[data-newssec="all"]'); await p.waitForTimeout(50);
await p.click('[data-newslang="ar"]'); await p.waitForTimeout(100);
ok('news Arabic filter shows only Arabic headlines', (await p.$$eval('ol.news li a', a => a.every(x => x.lang === 'ar'))) && (await p.$$('ol.news li')).length > 10);
await p.click('[data-newslang="all"]');
await p.screenshot({ path: shots + '14-news.png', fullPage: false });

// Account where Supabase cannot be reached: form is shown disabled, nothing is sent
await go('account'); await p.waitForSelector('#acct .flag', { timeout: 15000 });
ok('account page explains registration is not reachable here', (await p.textContent('#acct')).includes('cannot reach') && await p.isDisabled('#pform button[type=submit]'));
await go('privacy');
ok('privacy notice states no GPS and separate consents', (await p.textContent('main')).includes('do not use GPS') && (await p.textContent('main')).includes('recorded separately'));

// Account flow against a mocked Supabase API (no real data): sign up, validation, save profile + consents, admin list + CSV
{
  const SBURL = 'https://sxwfgxwqzitklpuulswo.supabase.co';
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'test@example.com', created_at: new Date().toISOString(), app_metadata: {}, user_metadata: {} };
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, role: 'authenticated', exp, email: user.email, aud: 'authenticated' })}.sig`;
  const sent = { profile: null, consents: [], advice: [], digest: [] };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const q = await ctx.newPage(); q.on('pageerror', e => errors.push(String(e)));
  await ctx.route(SBURL + '/**', async r => {
    const u = new URL(r.request().url()), m = r.request().method(), body = r.request().postData();
    const hdr = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (o, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: hdr, body: JSON.stringify(o) });
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: hdr });
    if (u.pathname === '/rest/v1/rpc/ping') return json('ok');
    if (u.pathname === '/rest/v1/rpc/is_admin') return json(!!sent.profile);
    if (u.pathname === '/auth/v1/signup') return json({ access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user });
    if (u.pathname === '/auth/v1/user') return json(user);
    if (u.pathname === '/rest/v1/profiles' && m === 'GET') return json(sent.profile ? [sent.profile] : []);
    if (u.pathname === '/rest/v1/profiles') { sent.profile = JSON.parse(body); return json([], 201); }
    if (u.pathname === '/rest/v1/consents' && m === 'GET') return json(sent.consents);
    if (u.pathname === '/rest/v1/consents') { sent.consents.push(...JSON.parse(body)); return json([], 201); }
    if (u.pathname === '/rest/v1/advisor_results') { sent.advice.push(JSON.parse(body)); return json([], 201); }
    if (u.pathname === '/rest/v1/rpc/admin_list_users') { const a = sent.advice.at(-1); return json([{ ...sent.profile, mobile: sent.profile.mobile_country_code + ' ' + sent.profile.mobile_number, contact: true, marketing: false, created_at: new Date().toISOString(), advised_cips: a?.cips_level, advised_top: a?.picks.map(p => `${p.code} (${p.match}%)`).join(', ') }]); }
    if (u.pathname === '/rest/v1/rpc/digest_subscribe') { sent.digest.push(JSON.parse(body)); return json('ok'); }
    if (u.pathname === '/rest/v1/rpc/digest_unsubscribe') return json(JSON.parse(body).p_token === '11111111-2222-3333-4444-555555555555');
    if (u.pathname === '/auth/v1/logout') return r.fulfill({ status: 204, headers: hdr });
    return json({ message: 'unmocked ' + u.pathname }, 404);
  });
  await q.goto(base + '#certifications'); await q.waitForFunction(() => document.querySelectorAll('section.body').length > 0, null, { timeout: 10000 }); await q.waitForTimeout(300);
  ok('open site: certifications open to visitors without an account, no locks, admin hidden', !(await q.$('.gate')) && (await q.$$('section.body')).length === 7 && (await q.$$('nav.main .lock')).length === 0 && !(await q.$('nav.main a[href="#admin"]')));
  for (const r of ['advisor', 'cv-review', 'library', 'jobs', 'compare', 'cips']) { await q.goto(base + '#' + r); await q.waitForSelector('main h1'); await q.waitForTimeout(150); ok(`open site: #${r} opens without an account`, !(await q.$('.gate'))); }
  await q.goto(base + '#home'); await q.waitForSelector('#digest-home form');
  await q.fill('#digest-home input[name=email]', 'not-an-email'); await q.click('#digest-home button[type=submit]'); await q.waitForTimeout(100);
  ok('daily report: invalid email is rejected before sending', (await q.textContent('#digest-home .dg-msg')).includes('valid email') && sent.digest.length === 0);
  await q.fill('#digest-home input[name=email]', 'Reader@Example.com'); await q.click('#digest-home button[type=submit]'); await q.waitForTimeout(100);
  ok('daily report: consent is required', (await q.textContent('#digest-home .dg-msg')).includes('tick the box') && sent.digest.length === 0);
  await q.check('#digest-home input[name=consent]'); await q.click('#digest-home button[type=submit]');
  await q.waitForFunction(() => document.querySelector('#digest-home .dg-msg')?.textContent.includes('Done'), null, { timeout: 10000 });
  ok('daily report: subscribing sends email, language, policy version and source', sent.digest.length === 1 && sent.digest[0].p_email === 'reader@example.com' && sent.digest[0].p_lang === 'en' && sent.digest[0].p_policy && sent.digest[0].p_source === 'home');
  await q.screenshot({ path: shots + '19-digest-signup.png', fullPage: false, clip: { x: 0, y: (await q.$eval('#digest-home', e => e.getBoundingClientRect().top + scrollY)) - 10, width: 1366, height: 260 } });
  ok('daily report box is also on news and prices', await (async () => { await q.goto(base + '#news'); await q.waitForSelector('ol.news li'); const a = !!(await q.$('#digest-news form')); await q.goto(base + '#prices'); await q.waitForSelector('main h1'); return a && !!(await q.$('#digest-prices form')); })());
  await q.goto(base + '#unsub-11111111-2222-3333-4444-555555555555'); await q.waitForFunction(() => document.querySelector('#unsub h3')?.textContent.includes('unsubscribed'), null, { timeout: 10000 });
  ok('daily report: unsubscribe link confirms', true);
  await q.goto(base + '#unsub-99999999-2222-3333-4444-555555555555'); await q.waitForFunction(() => document.querySelector('#unsub h3')?.textContent.includes('not valid'), null, { timeout: 10000 });
  ok('daily report: a wrong unsubscribe link says so', true);
  await q.goto(base + '#news'); await q.waitForSelector('ol.news li');
  ok('news page is open without an account', (await q.$$('ol.news li')).length > 10);
  await q.goto(base + '#account'); await q.waitForSelector('#aform', { timeout: 10000 });
  ok('account (mock) shows sign-up form when reachable', await q.isVisible('#aform input[name=password]'));
  await q.fill('#aform input[name=email]', 'test@example.com'); await q.fill('#aform input[name=password]', 'short');
  await q.click('#aform button[type=submit]'); await q.waitForTimeout(100);
  ok('short password is rejected before sending', (await q.textContent('#amsg')).includes('8 to 72'));
  await q.fill('#aform input[name=password]', 'a-long-password'); await q.click('#aform button[type=submit]');
  await q.waitForSelector('#pform', { timeout: 10000 });
  ok('after sign-up the profile form asks to complete profile', (await q.textContent('#acct')).includes('complete your profile') && (await q.inputValue('#pform input[name=email]')) === 'test@example.com');
  await q.fill('#pform input[name=full_name]', 'Test Person'); await q.fill('#pform input[name=mobile_country_code]', '+20'); await q.fill('#pform input[name=mobile_number]', '010 1234 5678');
  await q.click('#pform button[type=submit]'); await q.waitForTimeout(150);
  ok('saving without privacy consent is blocked', (await q.textContent('[data-err=privacy]')).includes('Required') && !sent.profile);
  await q.check('#pform input[name=privacy]'); await q.check('#pform input[name=contact]');
  await q.click('#pform button[type=submit]'); await q.waitForFunction(() => document.querySelector('#acct')?.textContent.includes('Your profile is saved'), null, { timeout: 10000 }).catch(() => {});
  await q.waitForTimeout(300);
  await q.goto(base + '#account'); await q.waitForFunction(() => document.querySelector('#acct')?.textContent.includes('Your profile is saved'), null, { timeout: 10000 });
  ok('profile saved with normalised mobile', sent.profile?.mobile_number === '1012345678' && sent.profile.full_name === 'Test Person');
  ok('three separate consents recorded with policy version', sent.consents.length === 3 && sent.consents.find(c => c.purpose === 'marketing').granted === false && sent.consents.every(c => c.policy_version));
  await q.screenshot({ path: shots + '15-account.png', fullPage: true });
  await q.goto(base + '#advisor'); await q.waitForSelector('#advform');
  await q.fill('#advform input[name=years]', '5'); await q.fill('#advform input[name=title]', 'Procurement Engineer'); await q.click('#advform button[type=submit]');
  await q.waitForFunction(() => document.querySelector('#advsaved')?.textContent.includes('Saved'), null, { timeout: 10000 });
  ok('signed-in advisor run is saved with the CIPS level and shown on screen', sent.advice.length === 1 && sent.advice[0].cips_level === 'CIPS L4' && sent.advice[0].picks.length >= 3 && sent.advice[0].picks.length <= 5 && (await q.textContent('.cipsrec')).includes('CIPS L4'));
  await q.goto(base + '#admin'); await q.waitForSelector('#ausers table', { timeout: 10000 });
  ok('admin users tab lists the registered user with contact consent', (await q.textContent('#ausers')).includes('Test Person') && (await q.textContent('#ausers')).includes('+20 1012345678') && (await q.textContent('#ausers')).includes('CIPS L4'));
  const [dl] = await Promise.all([q.waitForEvent('download'), q.click('#ucsv')]);
  const csv = await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8');
  ok('users CSV downloads with header and row', csv.includes('full_name,email') && csv.includes('Test Person') && csv.includes('advised_cips') && csv.includes('CIPS L4'));
  ok('admin (is_admin true) sees Sources and Admin in the menu', !!(await q.$('nav.main a[href="#sources"]')) && !!(await q.$('nav.main a[href="#admin"]')));
  await q.goto(base + '#admin'); await q.waitForSelector('[data-atab="import"]'); await q.click('[data-atab="import"]'); await q.waitForSelector('#imp');
  await q.fill('#imp', 'Procurement Lead | ACME Test | Riyadh | https://example.com/job/1\nno link');
  await q.click('#impbtn'); await q.waitForTimeout(100);
  ok('admin import reports imported and skipped lines', /Imported: 1.*Skipped: 1/.test(await q.textContent('#impmsg')));
  await q.goto(base + '#jobs'); await q.waitForSelector('main h1');
  ok('imported job appears with Saudi Arabia; admin sees job sources', (await q.textContent('main')).includes('Procurement Lead') && (await q.textContent('main')).includes('Saudi Arabia') && (await q.textContent('main')).includes('visible to admins only'));
  await q.goto(base + '#news'); await q.waitForSelector('ol.news li');
  ok('admin sees the news source status table', (await q.$$('main table tbody tr')).length >= 20);
  await q.goto(base + '#sources'); await q.waitForSelector('main h1');
  ok('admin can open Sources', (await q.$$('main table tbody tr')).length > 3);
  await q.screenshot({ path: shots + '06-sources.png', fullPage: false });
  await ctx.close();
}
ok('no JavaScript errors in console', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter(r => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);

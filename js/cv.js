// CV review engine: rule-based, deterministic, no AI and no network.
// The same text always gives the same score. Every check is tied to a criterion (C1..C18)
// and every criterion to sources that were opened and read (see SOURCES and
// /mnt/project-files/knowledge-hub/cv-review/CV_STANDARDS.md). The weights are our own design.
// Suggested rewrites reuse the user's own words; numbers are never invented, they are left
// as [placeholders] for the user to fill in.

export const SOURCES = {
  S1: { t: 'Eye-tracking study shows recruiters look at resumes for 7.4 seconds', p: 'HR Dive (Ladders 2018 study)', d: '2018-11-08', u: 'https://www.hrdive.com/news/eye-tracking-study-shows-recruiters-look-at-resumes-for-74-seconds/541582/' },
  S3: { t: 'Create a Strong Resume', p: 'Harvard FAS Career Services', d: '2024-07-11 (updated 2026-07-13)', u: 'https://careerservices.fas.harvard.edu/resources/create-a-strong-resume' },
  S4: { t: 'Resume checklist and worksheet', p: 'MIT CAPD', d: '2022-06-16 (updated 2026-04-23)', u: 'https://capd.mit.edu/resources/resume-checklist/' },
  S5: { t: 'Writing Impactful Resume Bullets', p: 'Yale Office of Career Strategy', d: '2022-07-28 (updated 2025-03-31)', u: 'https://ocs.yale.edu/resources/writing-impactful-resume-bullets/' },
  S6: { t: 'ATS-Friendly Résumés', p: 'University at Buffalo School of Management', d: 'n.d.', u: 'https://management.buffalo.edu/career-resource-center/students/preparation/tools/correspondence/resume/electronic.html' },
  S7: { t: 'Unsuccessful resume parse', p: 'Greenhouse (ATS vendor)', d: '2026-11-30', u: 'https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse' },
  S8: { t: 'Can ATS read tables and columns?', p: 'Jobscan', d: '2026-09-24', u: 'https://www.jobscan.co/blog/resume-tables-columns-ats/' },
  S9: { t: 'NextChat: Resume No-Nos', p: 'SHRM', d: '2020-08-03', u: 'https://www.shrm.org/mena/topics-tools/news/talent-acquisition/nextchat-resume-no-nos' },
  S10: { t: '3 resume red flags recruiters look out for', p: 'CNBC (Robert Half)', d: '2024-04-08', u: 'https://www.cnbc.com/2024/04/08/3-resume-red-flags-recruiters-look-out-for-and-how-to-avoid-them.html' },
  S11: { t: 'What to do (and what not to do) when you\'re looking for a new procurement role', p: 'CIPS Salary Guide (Hays)', d: 'n.d.', u: 'https://salaryguide.cips.org/thought-leadership/new-role-in-procurement-dos-and-donts/' },
  S12: { t: 'Writing an effective procurement CV', p: 'Robert Walters UAE', d: 'n.d.', u: 'https://www.robertwalters.ae/career-advice/great-procurement-cv.html' },
  S13: { t: 'The Top 5 Supply Chain Resume Tips', p: 'APICS Houston Chapter', d: '2020-08-03', u: 'https://apicshouston.starchapter.com/blog/id/12' },
  S14: { t: 'What do employers and recruiters look for in a CV', p: 'Michael Page UAE', d: 'n.d.', u: 'https://www.michaelpage.ae/advice/career-advice/cover-letter-and-cv-advice/what-do-employers-and-recruiters-look-cv' },
  S15: { t: 'Building your Profile (Dubai Jobs Guide)', p: 'GulfTalent', d: '© 2026', u: 'https://www.gulftalent.com/resources/dubai-jobs-guide/building-your-profile' },
  S16: { t: 'Should you put your photo on your CV in the GCC?', p: 'Bayt.com', d: 'n.d.', u: 'https://gamma.bayt.com/en/blog/32214/should-you-put-your-photo-on-your-cv-in-the-gcc' }
};

// Criterion -> sources that support it.
export const CRIT = {
  C1: ['S3', 'S4', 'S5', 'S11', 'S12', 'S13', 'S14', 'S9'], C2: ['S5', 'S4', 'S3', 'S14'], C3: ['S3', 'S4'],
  C4: ['S7', 'S6', 'S8', 'S14'], C5: ['S7'], C6: ['S6', 'S3', 'S4', 'S14'], C7: ['S4', 'S3', 'S6'], C8: ['S4', 'S6', 'S11'],
  C9: ['S6', 'S4', 'S12', 'S14'], C10: ['S1', 'S4', 'S12'], C11: ['S6', 'S12', 'S10'], C12: ['S15', 'S11', 'S4', 'S6'],
  C13: ['S11', 'S12'], C14: ['S11', 'S14'], C15: ['S12', 'S13', 'S6', 'S14'], C18: ['S15', 'S16', 'S3', 'S6'],
  C19: ['S14'], C20: ['S3', 'S4']
};

// Score groups (weights are our own design, total 100).
export const GROUPS = [
  { id: 'A', w: 20, crit: ['C1'] }, { id: 'B', w: 10, crit: ['C2', 'C3'] }, { id: 'C', w: 15, crit: ['C4', 'C5'] },
  { id: 'D', w: 12, crit: ['C6', 'C8'] }, { id: 'E', w: 8, crit: ['C7'] }, { id: 'F', w: 8, crit: ['C10', 'C12'] },
  { id: 'G', w: 12, crit: ['C9'] }, { id: 'H', w: 10, crit: ['C13', 'C14', 'C15'] }, { id: 'I', w: 5, crit: ['C11', 'C20'] }
];

// ---------- dictionaries ----------
const HEAD = {
  summary: ['summary', 'professional summary', 'career summary', 'profile', 'professional profile', 'personal profile', 'about me', 'objective', 'career objective', 'executive summary', 'الملخص', 'ملخص', 'ملخص مهني', 'الملخص المهني', 'نبذة', 'نبذة مختصرة', 'نبذة عني', 'الهدف الوظيفي', 'الملف الشخصي', 'الهدف المهني'],
  experience: ['experience', 'work experience', 'professional experience', 'employment history', 'employment', 'work history', 'career history', 'relevant experience', 'experience summary', 'الخبرات', 'الخبرة', 'الخبرة العملية', 'الخبرات العملية', 'الخبرات المهنية', 'الخبرة المهنية', 'التاريخ الوظيفي', 'الخبرات السابقة'],
  education: ['education', 'academic background', 'academic qualifications', 'qualifications', 'education and training', 'education & training', 'التعليم', 'المؤهلات', 'المؤهل العلمي', 'المؤهلات العلمية', 'التعليم الأكاديمي', 'المؤهلات الأكاديمية'],
  skills: ['skills', 'key skills', 'core skills', 'core competencies', 'competencies', 'technical skills', 'areas of expertise', 'expertise', 'skills summary', 'المهارات', 'المهارات الأساسية', 'الجدارات', 'المهارات التقنية', 'مجالات الخبرة', 'المهارات الشخصية'],
  certifications: ['certifications', 'certificates', 'certification', 'licenses', 'licences', 'professional certifications', 'certifications & training', 'certifications and training', 'training', 'courses', 'training & courses', 'professional development', 'الشهادات', 'الشهادات المهنية', 'الدورات', 'الدورات التدريبية', 'الشهادات والدورات', 'الشهادات الاحترافية'],
  languages: ['languages', 'language', 'اللغات', 'اللغة'],
  other: ['references', 'projects', 'key projects', 'achievements', 'key achievements', 'awards', 'interests', 'hobbies', 'personal details', 'personal information', 'personal data', 'volunteering', 'memberships', 'البيانات الشخصية', 'المعلومات الشخصية', 'المشاريع', 'الإنجازات', 'الهوايات', 'المراجع', 'العضويات']
};
const HEAD_LIST = Object.entries(HEAD).flatMap(([k, a]) => a.map(x => [x, k])).sort((a, b) => b[0].length - a[0].length);

const STRONG_EN = new Set(('achieved accelerated acquired administered analysed analyzed awarded audited automated benchmarked boosted built centralised centralized championed closed coached completed consolidated controlled converted coordinated created cut decreased defined delivered deployed designed developed digitised digitized directed doubled drafted drove eliminated enabled established evaluated executed expanded expedited forecasted forecast founded generated grew headed identified implemented improved increased initiated introduced launched led leveraged lowered maintained managed mapped maximised maximized mentored minimised minimized modernised modernized monitored negotiated onboarded optimised optimized orchestrated organised organized outperformed oversaw planned prepared prioritised prioritized procured produced qualified ran rationalised rationalized realised realized rebuilt recovered redesigned reduced renegotiated reorganised reorganized resolved restructured revamped reviewed saved scheduled secured selected shortened simplified sourced spearheaded standardised standardized streamlined strengthened supervised tendered trained transformed tripled won wrote awarded issued purchased ordered tracked processed contracted audited assessed authored budgeted chaired cleared collaborated compiled conducted cultivated delegated diversified enforced engineered ensured exceeded facilitated formulated handled hired influenced inspected integrated investigated localised localized measured merged modelled modeled navigated obtained operated overhauled partnered piloted presented proposed raised recruited replaced reported represented restored retained revised scaled solved stabilised stabilized structured surpassed systematised tested trimmed unified upgraded validated verified').split(' '));
const WEAK_EN = /^(?:(?:i|we)\s+(?:was|were|am|have been|had been)?\s*)?(?:responsible for|responsibilities include[ds]?:?|main responsibilities:?|duties include[ds]?:?|duties:?|in charge of|tasked with|worked on|working on|work on|helped(?: to| with| in)?|helping(?: to| with| in)?|assisted(?: in| with)?|assisting(?: in| with)?|involved in|participated in|participating in|dealing with|dealt with|took part in|support(?:ed|ing)? (?:in|with))\s+/i;
const PRON_EN = /\b(I|me|my|My|we|We|our|Our)\b/;
const GERUND = { managing: 'Managed', handling: 'Managed', negotiating: 'Negotiated', preparing: 'Prepared', sourcing: 'Sourced', purchasing: 'Purchased', procuring: 'Procured', coordinating: 'Coordinated', developing: 'Developed', leading: 'Led', evaluating: 'Evaluated', issuing: 'Issued', monitoring: 'Monitored', processing: 'Processed', reviewing: 'Reviewed', creating: 'Created', maintaining: 'Maintained', supporting: 'Supported', analyzing: 'Analysed', analysing: 'Analysed', implementing: 'Implemented', tracking: 'Tracked', ordering: 'Ordered', expediting: 'Expedited', planning: 'Planned', controlling: 'Controlled', conducting: 'Conducted', ensuring: 'Ensured', following: 'Followed', raising: 'Raised', updating: 'Updated', collecting: 'Collected', comparing: 'Compared', selecting: 'Selected', receiving: 'Received', communicating: 'Communicated', reporting: 'Reported', drafting: 'Drafted', establishing: 'Established', improving: 'Improved', reducing: 'Reduced', building: 'Built', training: 'Trained', supervising: 'Supervised', auditing: 'Audited', forecasting: 'Forecast', scheduling: 'Scheduled', tendering: 'Tendered', awarding: 'Awarded', onboarding: 'Onboarded', qualifying: 'Qualified', approving: 'Approved', verifying: 'Verified', checking: 'Checked', liaising: 'Liaised', organizing: 'Organised', organising: 'Organised' };
const STRONG_AR = /^(?:إدارة|أدرت|ادارة|اداره|إداره|تفاوض|تفاوضت|التفاوض|خفض|خفضت|تخفيض|قيادة|قدت|تطوير|طورت|إعداد|اعداد|أعددت|تنفيذ|نفذت|تحليل|حللت|تقييم|قيمت|قيّمت|توريد|شراء|اشتريت|تحقيق|حققت|إطلاق|أطلقت|تأسيس|أسست|تحسين|حسنت|توفير|وفرت|بناء|بنيت|إبرام|أبرمت|طرح|طرحت|تأهيل|أهلت|اعتماد|اعتمدت|مراجعة|راجعت|تنسيق|نسقت|رفع|رفعت|زيادة|زودت|تقليل|قللت|ترشيد|إنجاز|أنجزت|تدريب|دربت|الإشراف|إشراف|أشرفت|توحيد|وحدت|أتمتة|رقمنة|ترسية|أرسيت|إصدار|أصدرت|متابعة|تابعت|وضع|وضعت|تصميم|صممت|التفاوض)(?=\s|$|،|,)/;
const WEAK_AR = /^(?:أنا\s+|انا\s+)?(?:مسؤول عن|مسئول عن|المسؤول عن|المسئول عن|مسؤولة عن|مسؤولياتي|المسؤوليات|المهام|مهامي|المساعدة في|ساعدت في|مساعدة في|العمل على|عملت على|المشاركة في|شاركت في|قمت بـ?|كنت مسؤولا? عن|التعامل مع)\s*/;
const PRON_AR = /(?:^|\s)(?:أنا|انا|قمت|كنت|لدي|لديّ)(?=\s|$)/;

const PROC_TERMS = ['procurement', 'purchasing', 'sourcing', 'strategic sourcing', 'category management', 'supplier', 'vendor', 'negotiation', 'contract', 'tender', 'rfq', 'rfp', 'rfi', 'purchase order', 'po', 'spend analysis', 'cost reduction', 'savings', 'tco', 'total cost of ownership', 'srm', 'supplier relationship', 'supplier evaluation', 'prequalification', 'pre-qualification', 'supply chain', 'logistics', 'inventory', 'warehouse', 'demand planning', 'forecasting', 'expediting', 'incoterms', 'lead time', 'kpi', 'sla', 'erp', 'sap', 'oracle', 'ariba', 'coupa', 'p2p', 'procure-to-pay', 'material', 'mep', 'subcontract', 'compliance', 'risk', 'esg', 'sustainab', 'local content', 'iktva', 'etimad', 'bid evaluation', 'technical evaluation', 'commercial evaluation', 'cost analysis', 'budget', 'stakeholder', 'مشتريات', 'المشتريات', 'توريد', 'سلاسل الإمداد', 'سلسلة الإمداد', 'الموردين', 'مورد', 'مناقصة', 'مناقصات', 'عقود', 'عقد', 'تفاوض', 'أوامر الشراء', 'أمر شراء', 'طلب عروض', 'عروض الأسعار', 'مخزون', 'المخازن', 'لوجستي', 'تكاليف', 'خفض التكاليف', 'توفير'];
const CATEGORY_RE = /\b(categor(?:y|ies)|commodit(?:y|ies)|direct (?:and|&) indirect|indirect spend|direct spend|mep|electrical|mechanical|civil|construction materials?|it hardware|software|facilit(?:y|ies) management|fm services|capex|opex|raw materials?|packaging|fleet|chemicals|steel|cables?|hvac|marketing services|professional services|logistics services|spare parts|consumables|fmcg)\b|الفئات|فئة|فئات الإنفاق|مواد البناء|الكهرباء|الميكانيكا|قطع الغيار|المواد الخام|الخدمات/i;
const SPEND_RE = /\b(spend|budget|portfolio|worth|valued at|value of|annual value|contract value|managed\s+(?:a\s+)?(?:\w+\s+){0,3}(?:spend|budget))\b|إنفاق|ميزانية|بقيمة|قيمة العقود|حجم الإنفاق/i;
const SUPPLIER_RE = /\b(suppliers?|vendors?|subcontractors?|contractors?)\b|مورد|موردين|الموردين|مقاولين|مقاولي الباطن/i;
const CERTS = [['MCIPS', /\bMCIPS\b/], ['CIPS', /\bCIPS\b/], ['CPSM', /\bCPSM\b/], ['CPSD', /\bCPSD\b/], ['CSCP', /\bCSCP\b/], ['CPIM', /\bCPIM\b/], ['CLTD', /\bCLTD\b/], ['SCOR-P', /\bSCOR-?P\b/], ['CPP', /\bCPP\b/], ['CPPM', /\bCPPM\b/], ['SCPro', /\bSCPro\b/i], ['IPSCMI', /\bIPSCMI\b|\bCIPN\b|\bCISM\b|\bCISCC\b/], ['PMP', /\bPMP\b/], ['CSCM', /\bCSCM\b/], ['CPM', /\bCPM\b/], ['Six Sigma', /six sigma|lean six/i]];

const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december|يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر';
const DPART = `(?:(?:${MONTHS})\\.?,?\\s+(?:19|20)\\d\\d|\\d{1,2}\\s*[/.\\-]\\s*(?:19|20)\\d\\d|(?:19|20)\\d\\d)`;
const PRESENT = 'present|current|currently|now|date|today|till date|to date|حتى الآن|الآن|حاليا|حالياً|الحالي|للآن|حتى تاريخه';
const RANGE_RE = new RegExp(`(${DPART})\\s*(?:-|–|—|to|until|till|الى|إلى|حتى|:)\\s*(${DPART}|${PRESENT})`, 'i');
const METRIC_RE = new RegExp([
  '\\d[\\d,.]*\\s*(?:%|٪|percent|per cent|بالمئة|بالمائة)',
  '[$€£]\\s?\\d', '(?:sar|aed|egp|usd|qar|kwd|omr|bhd|eur|gbp|sr|le|ريال|درهم|جنيه|دولار|يورو)\\s?\\d',
  '\\d[\\d,.]*\\s*(?:k|m|mn|bn|million|billion|thousand|ألف|الف|مليون|مليار)\\b',
  '\\d[\\d,.]*\\s*(?:sar|aed|egp|usd|qar|kwd|omr|bhd|eur|gbp|ريال|درهم|جنيه|دولار|يورو)',
  '\\b\\d[\\d,]*\\+?\\s*(?:suppliers|vendors|projects|pos|purchase orders|orders|items|skus|lines|days|weeks|months|hours|staff|team|people|members|buyers|departments|teams|units|users|branches|clients|stakeholders|contracts|tenders|rfqs|rfps|categories|sites|countries|warehouses|subcontractors|shipments|invoices|مورد|موردين|مشروع|مشاريع|يوم|أيام|أسبوع|أسابيع|شهر|أشهر|عقد|عقود|مناقصة|مناقصات|موظف|موظفين|صنف|أصناف|طلب|طلبات|أمر شراء|أوامر شراء|دولة|دول|موقع|مواقع)',
  '\\bx\\s?\\d|\\d\\s?x\\b'
].join('|'), 'i');
const BULLET_RE = /^\s*(?:[•●▪◦‣∙·■□◆◇►▶➢➤✓✔❖*\-–—]|\(?\d{1,2}[.)])\s*/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_RE = /(?:\+|00)?\d[\d\s().-]{7,}\d/;
const LINKEDIN_RE = /linkedin\.com\/in\/[A-Za-z0-9\-_%]+/i;
const PLACE_RE = /\b(saudi arabia|ksa|riyadh|jeddah|dammam|khobar|al khobar|jubail|yanbu|neom|mecca|makkah|medina|madinah|tabuk|abha|uae|united arab emirates|dubai|abu dhabi|sharjah|ajman|qatar|doha|kuwait|bahrain|manama|oman|muscat|egypt|cairo|giza|alexandria|new cairo|6th of october|sheikh zayed|jordan|amman|lebanon|beirut|morocco|tunisia|algeria|iraq|baghdad|erbil|uk|london|usa|india|pakistan|philippines)\b|السعودية|الرياض|جدة|الدمام|الخبر|الجبيل|مكة|المدينة|الإمارات|دبي|أبوظبي|أبو ظبي|الشارقة|قطر|الدوحة|الكويت|البحرين|عمان|مسقط|مصر|القاهرة|الجيزة|الإسكندرية|الاسكندرية|الأردن|عمّان/i;
const PERSONAL_RE = /\b(date of birth|d\.o\.b|dob|birth date|age|marital status|married|single|nationality|religion|gender|visa status|passport)\b|تاريخ الميلاد|الحالة الاجتماعية|متزوج|أعزب|الجنسية|الديانة|النوع|الجنس|حالة الإقامة|نوع الإقامة|جواز السفر/i;
const STOP = new Set('the and for with from that this will have has are was were you your our their they them into within across about over under such other more most able ability strong good excellent must should would could also including include includes required requirements preferred experience years year work working role job candidate team company based using use used new key all any can per may etc well both each who what when where which while than then there these those been being its it is be as at by of on or to in an a we us'.split(' '));

// ---------- helpers ----------
const AR_DIGITS = /[٠-٩۰-۹]/g;
export const normDigits = s => String(s || '').replace(AR_DIGITS, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d) >= 0 ? '٠١٢٣٤٥٦٧٨٩'.indexOf(d) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
const isAr = s => (s.match(/[؀-ۿ]/g) || []).length > (s.match(/[A-Za-z]/g) || []).length;
const words = s => s.trim().split(/\s+/).filter(Boolean);
const clean = s => s.replace(BULLET_RE, '').trim();
const normHead = s => s.toLowerCase().replace(/[:：\-–—_|*#•●▪]+/g, ' ').replace(/\s+/g, ' ').trim();

export function headingOf(line) {
  const n = normHead(line);
  if (!n || words(n).length > 5 || n.length > 42) return null;
  for (const [k, sec] of HEAD_LIST) if (n === k || (n.startsWith(k + ' ') && n.length <= k.length + 14) || (n.startsWith(k) && n.length === k.length + 1)) return sec;
  return null;
}

function dateRange(line) {
  const m = normDigits(line).match(RANGE_RE);
  if (!m) return null;
  const kind = s => new RegExp(`^(?:${MONTHS})`, 'i').test(s) ? 'month' : /[/.\-]/.test(s) ? 'numeric' : /^(?:19|20)\d\d$/.test(s.trim()) ? 'year' : 'present';
  const y = s => +((s.match(/(?:19|20)\d\d/) || [])[0] || 0);
  return { start: y(m[1]), end: new RegExp(`^(?:${PRESENT})$`, 'i').test(m[2].trim()) ? 9999 : y(m[2]), kind: kind(m[1]) };
}

// ---------- structure ----------
export function structure(text) {
  const raw = normDigits(text).replace(/\r/g, '').replace(/\t/g, ' ').replace(/ /g, ' ');
  const lines = raw.split('\n').map(s => s.replace(/\s+/g, ' ').trim());
  const out = []; let sec = 'top';
  lines.forEach((s, i) => {
    if (!s) return;
    const h = headingOf(s);
    if (h) { sec = h; out.push({ i, text: s, kind: 'heading', sec: h }); return; }
    const bullet = BULLET_RE.test(s) && !/^\s*-?\d{4}/.test(s);
    const dr = dateRange(s);
    // a bullet that wrapped onto the next line (common in PDFs): join the pieces back together
    const prev = out[out.length - 1];
    if (prev && prev.bullet && !bullet && !dr && prev.end === i - 1 && (/^[a-z0-9(&%]/.test(s) || (/[\u0600-\u06FF]/.test(s) && !/[.!؟?:]$/.test(prev.text)) || (prev.text.length >= 70 && !/[.!؟?:;]$/.test(prev.text) && s.length < prev.text.length))) {
      prev.text += ' ' + s; prev.end = i; prev.wc = words(clean(prev.text)).length; prev.dr = prev.dr || null;
      if (prev.wc >= 3) prev.kind = 'bullet';
      return;
    }
    const w = words(clean(s)).length;
    let kind = 'text';
    if (dr && w <= 16) kind = 'role';
    else if (bullet && w >= 3) kind = 'bullet';
    else if (!bullet && w >= 7 && ['experience', 'other'].includes(sec) && !/[|]/.test(s)) kind = 'bullet';
    out.push({ i, end: i, text: s, kind, sec, dr, bullet, wc: w });
  });
  // When a section already uses bullet symbols, its plain lines are job titles or notes, not statements.
  const bulleted = new Set(out.filter(x => x.bullet && x.kind === 'bullet').map(x => x.sec));
  for (const x of out) if (x.kind === 'bullet' && !x.bullet && (bulleted.has(x.sec) || (x.wc < 10 && !/[.؛;]$/.test(x.text)))) x.kind = 'text';
  return out;
}

// ---------- rewrite suggestion (user's own words + [placeholders]) ----------
function resultTail(s, ar) {
  const l = s.toLowerCase();
  if (ar) {
    if (/تفاوض|تكلف|توفير|خفض|أسعار|سعر/.test(s)) return '، مما حقق وفرًا قدره [X% أو قيمة بالريال/الجنيه] خلال [المدة]';
    if (/مورد|موردين/.test(s)) return ' لعدد [N] مورد، مما أدى إلى [النتيجة: مثلاً خفض مدة التوريد X يوم]';
    if (/أوامر|أمر شراء|طلبات/.test(s)) return ' بعدد [N] أمر شراء سنويًا بقيمة [القيمة]';
    if (/مناقص|عروض|عطاءات/.test(s)) return ' لعدد [N] مناقصة بقيمة [القيمة]، مع [النتيجة]';
    if (/مخزون|مخازن/.test(s)) return '، مما خفض [المخزون الراكد / التكلفة] بنسبة [X%]';
    return '، مما أدى إلى [نتيجة قابلة للقياس: نسبة أو قيمة أو مدة]';
  }
  if (/negotiat|cost|saving|price|pricing|discount/.test(l)) return ', saving [X% / SAR X] over [period]';
  if (/supplier|vendor|subcontract/.test(l)) return ' across [N] suppliers, resulting in [result, e.g. lead time cut by X days]';
  if (/purchase order|\bpos?\b|orders/.test(l)) return ' ([N] POs per year worth [SAR X])';
  if (/tender|rfq|rfp|bid|quotation/.test(l)) return ' for [N] tenders worth [SAR X], achieving [result]';
  if (/inventory|stock|warehouse/.test(l)) return ', reducing [slow-moving stock / holding cost] by [X%]';
  if (/lead time|deliver|shipment|logistic|expedit/.test(l)) return ', cutting lead time by [X days / X%]';
  if (/report|dashboard|analysis|kpi/.test(l)) return ', used by [who] to [decision / result]';
  return ', resulting in [measurable result: %, value or time]';
}
function verbFor(s) {
  const l = s.toLowerCase();
  if (/negotiat/.test(l)) return 'Negotiated';
  if (/tender|rfq|rfp|bid|quotation/.test(l)) return 'Ran';
  if (/purchas|procure|buy|buying|sourcing|source/.test(l)) return 'Procured';
  if (/inventory|stock|warehouse/.test(l)) return 'Controlled';
  if (/shipment|logistic|delivery|deliveries|expedit/.test(l)) return 'Coordinated';
  if (/report|analysis|dashboard/.test(l)) return 'Prepared';
  if (/contract/.test(l)) return 'Managed';
  return 'Managed';
}
export function suggest(line, { needVerb, needMetric, pron }) {
  let s = clean(line).replace(/[.;]+$/, '');
  const ar = isAr(s);
  if (ar) {
    s = s.replace(WEAK_AR, '').replace(/(?:^|\s)(?:أنا|انا)\s+/g, ' ').trim();
    if (needVerb && !STRONG_AR.test(s)) {
      const v = /تفاوض/.test(s) ? 'التفاوض على' : /مناقص|عروض/.test(s) ? 'طرح وتقييم' : /شراء|توريد|مشتريات/.test(s) ? 'إدارة' : /مورد/.test(s) ? 'إدارة' : /مخزون/.test(s) ? 'ضبط' : 'إدارة';
      s = `${v} ${s.replace(/^(?:ال)?(?:إدارة|ادارة)\s+/, '')}`;
    }
    return s + (needMetric ? resultTail(s, true) : '');
  }
  s = s.replace(WEAK_EN, '');
  if (pron) s = s.replace(/^(?:I|We)\s+(?:was|were|am|have been)?\s*/, '').replace(/\b(?:my|our)\s+/gi, 'the ').replace(/\s+(?:I|we)\s+/g, ' ');
  const first = (s.split(/\s+/)[0] || '').toLowerCase();
  if (GERUND[first]) s = GERUND[first] + s.slice(first.length);
  s = s.replace(/\b(and|then|while)\s+([a-z]+ing)\b/g, (m, a, g) => GERUND[g] ? `${a} ${GERUND[g].toLowerCase()}` : m);
  if (GERUND[first]) { /* already converted */ }
  else if (needVerb && !STRONG_EN.has(first)) s = `${verbFor(s)} ${s.replace(/^(?:the|a|an)\s+/i, 'the ').replace(/^./, c => c.toLowerCase())}`;
  s = s.replace(/^./, c => c.toUpperCase());
  return s + (needMetric ? resultTail(s, false) : '') + '.';
}

// ---------- main ----------
// meta: { kind: 'pdf'|'docx'|'text', pages, size, multiColumn, tables, images, extracted }
// opts: { jd, years, market: 'gulf'|'intl', now }
export function analyze(text, meta = {}, opts = {}) {
  const now = opts.now || new Date().getFullYear();
  const L = structure(text);
  const full = L.map(x => x.text).join('\n');
  const lower = full.toLowerCase();
  const totalWords = words(full).length;
  const extracted = meta.extracted !== false && full.replace(/\s/g, '').length >= 200;
  const issues = {}; // line index -> [{code, crit}]
  const add = (i, code, crit, extra) => { (issues[i] ||= []).push({ code, crit, ...extra }); };
  const docIssues = [];
  const sugg = {}; // line index -> suggested rewrite
  const doc = (code, crit, g, extra) => docIssues.push({ code, crit, g, ...extra });
  const secs = new Set(L.filter(x => x.kind === 'heading').map(x => x.sec));
  const hasExpHead = secs.has('experience');

  // statements = achievement bullets (experience section, or everywhere when no heading found)
  const stm = L.filter(x => x.kind === 'bullet' && (hasExpHead ? ['experience', 'other'].includes(x.sec) : !['education', 'skills', 'languages', 'certifications'].includes(x.sec)));
  let withMetric = 0, strong = 0, noPron = 0, long = 0;
  for (const x of stm) {
    const c = clean(x.text); const ar = isAr(c);
    const m = METRIC_RE.test(c); if (m) withMetric++;
    const first = (c.split(/\s+/)[0] || '').toLowerCase().replace(/[^a-z؀-ۿ-]/g, '');
    const weak = ar ? WEAK_AR.test(c) : WEAK_EN.test(c);
    const st = !weak && (ar ? STRONG_AR.test(c) : STRONG_EN.has(first) || (/^[a-z]{4,}ed$/.test(first) && !/^(?:need|seed|speed|bleed|feed)$/.test(first)));
    if (st) strong++;
    const pr = ar ? PRON_AR.test(c) : PRON_EN.test(c);
    if (!pr) noPron++;
    const tooLong = x.wc > 35; if (tooLong) long++;
    const ph = /\[[^\]]{1,80}\]/.test(c);
    if (!m) add(x.i, ph ? 'placeholder' : 'no_metric', 'C1');
    if (weak) add(x.i, 'weak_opener', 'C2', { hit: (c.match(ar ? WEAK_AR : WEAK_EN) || [''])[0].trim() });
    else if (!st) add(x.i, 'no_verb', 'C2');
    if (pr) add(x.i, 'pronoun', 'C3', { hit: (c.match(ar ? PRON_AR : PRON_EN) || [''])[0].trim() });
    if (tooLong) add(x.i, 'too_long', 'C10');
    if (!ph && issues[x.i] && issues[x.i].some(z => ['no_metric', 'weak_opener', 'no_verb', 'pronoun'].includes(z.code))) {
      sugg[x.i] = suggest(x.text, { needVerb: !st, needMetric: !m, pron: pr });
    }
  }
  const n = stm.length;
  const G = {};
  // A — measurable results (target: 60% of statements carry a number; our design)
  G.A = n ? Math.min(1, (withMetric / n) / 0.6) : 0;
  if (!n) doc('no_statements', 'C1', 'A');
  // B — strong verbs (70%) and no pronouns (30%)
  G.B = n ? 0.7 * (strong / n) + 0.3 * (noPron / n) : 0;
  // C — ATS readability
  let c = 1;
  if (!extracted) { c = 0; doc('not_text', 'C4', 'C'); }
  else {
    if (meta.multiColumn) { c -= 0.35; doc('columns', 'C4', 'C'); }
    if (meta.tables) { c -= 0.35; doc('tables', 'C4', 'C'); }
    if (meta.size > 2.5 * 1024 * 1024) { c -= 0.35; doc('big_file', 'C5', 'C'); }
    if (meta.kind === 'pdf' && meta.pages && full.replace(/\s/g, '').length / meta.pages < 250) { c -= 0.3; doc('thin_text', 'C4', 'C'); }
  }
  G.C = Math.max(0, c);
  // D — structure
  const roles = L.filter(x => x.kind === 'role' && (!hasExpHead || x.sec === 'experience'));
  let d = 0;
  if (hasExpHead) d += 4; else doc('no_exp_head', 'C6', 'D');
  if (secs.has('education')) d += 2; else doc('no_edu_head', 'C6', 'D');
  if (secs.has('skills')) d += 2; else doc('no_skills_head', 'C6', 'D');
  if (roles.length) d += 2; else doc('no_dates', 'C8', 'D');
  const kinds = new Set(roles.map(r => r.dr.kind).filter(k => k !== 'present'));
  if (roles.length && kinds.size <= 1) d += 1; else if (roles.length) {
    doc('date_formats', 'C8', 'D');
    const cnt = {}; roles.forEach(r => { cnt[r.dr.kind] = (cnt[r.dr.kind] || 0) + 1; });
    const main = Object.entries(cnt).filter(([k]) => k !== 'present').sort((a, b) => b[1] - a[1])[0][0];
    roles.filter(r => r.dr.kind !== main && r.dr.kind !== 'present').forEach(r => add(r.i, 'date_format', 'C8'));
  }
  const starts = roles.map(r => r.dr.start).filter(Boolean);
  const chrono = starts.every((y, k) => k === 0 || y <= starts[k - 1]);
  if (roles.length && chrono) d += 1; else if (roles.length > 1) doc('not_reverse', 'C6', 'D');
  G.D = d / 12;
  // E — contact
  const head = L.slice(0, 15).map(x => x.text).join(' ');
  const email = EMAIL_RE.test(full), phone = PHONE_RE.test(full.replace(EMAIL_RE, '')), li = LINKEDIN_RE.test(full), place = PLACE_RE.test(head);
  // LinkedIn is shown as a tip only: none of the opened sources requires it.
  G.E = (3.5 * email + 3.5 * phone + 1 * place) / 8;
  if (!email) doc('no_email', 'C7', 'E'); if (!phone) doc('no_phone', 'C7', 'E'); if (!place) doc('no_location', 'C19', 'E');
  // F — length and concision
  const yrs = opts.years != null && opts.years !== '' ? +opts.years : (starts.length ? Math.max(0, now - Math.min(...starts)) : null);
  const maxPages = yrs == null ? 2 : yrs < 3 ? 1 : yrs <= 10 ? 2 : 3;
  const pages = meta.pages || Math.max(1, Math.ceil(totalWords / 550));
  let f = 0;
  if (pages <= maxPages) f += 4; else doc('too_many_pages', 'C12', 'F', { pages, maxPages, est: !meta.pages });
  if (totalWords < 150 && extracted) { f -= 2; doc('too_short', 'C12', 'F'); }
  f += n ? 2 * (1 - long / n) : 2;
  const paras = L.filter(x => !x.bullet && x.wc > 60);
  if (!paras.length) f += 2; else { paras.forEach(p => add(p.i, 'paragraph', 'C10')); doc('paragraphs', 'C10', 'F'); }
  G.F = Math.max(0, f) / 8;
  // G — job keywords
  let kw = { mode: 'general', found: [], missing: [] };
  if (opts.jd && opts.jd.trim().length > 40) {
    const jd = normDigits(opts.jd).toLowerCase();
    const toks = jd.match(/[a-z][a-z+#&/-]{2,}|[؀-ۿ]{3,}/g) || [];
    const freq = {};
    toks.filter(w => !STOP.has(w)).forEach(w => { freq[w] = (freq[w] || 0) + 1; });
    for (const t of PROC_TERMS) if (jd.includes(t) && t.length > 2) freq[t] = (freq[t] || 0) + 3;
    const top = Object.entries(freq).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 25).map(x => x[0]);
    kw = { mode: 'jd', found: top.filter(w => lower.includes(w)), missing: top.filter(w => !lower.includes(w)) };
    G.G = top.length ? Math.min(1, kw.found.length / (0.6 * top.length)) : 0;
    if (kw.missing.length) doc('jd_missing', 'C9', 'G', { list: kw.missing.slice(0, 12) });
  } else {
    const found = PROC_TERMS.filter(t => t.length > 2 && lower.includes(t));
    kw = { mode: 'general', found, missing: [] };
    G.G = Math.min(1, found.length / 10);
    doc('no_jd', 'C9', 'G');
  }
  // H — procurement & supply chain content
  const certs = CERTS.filter(([, re]) => re.test(full)).map(([k]) => k);
  const cat = CATEGORY_RE.test(full), spend = SPEND_RE.test(full) && METRIC_RE.test(full), sup = SUPPLIER_RE.test(full);
  const supNum = /\b\d[\d,]*\+?\s*(?:suppliers|vendors|subcontractors)|\d+\s*(?:مورد|موردين)/i.test(full);
  let h = 0;
  if (cat) h += 3; else doc('no_categories', 'C13', 'H');
  if (spend) h += 3; else doc('no_spend', 'C13', 'H');
  h += supNum ? 2 : sup ? 1 : 0; if (!supNum) doc('no_suppliers', 'C13', 'H');
  if (certs.length) h += secs.has('certifications') ? 2 : 1.5; else doc('no_certs', 'C15', 'H');
  if (certs.length && !secs.has('certifications')) doc('certs_no_section', 'C15', 'H');
  G.H = h / 10;
  // I — mechanical errors (not a full spell check)
  let e = 5;
  const dbl = [];
  L.forEach(x => { const m = x.text.match(/\b([A-Za-z؀-ۿ]{2,})\s+\1\b/i); if (m && !/^(?:that|had|is)$/i.test(m[1])) { dbl.push(x.i); add(x.i, 'double_word', 'C11', { hit: m[0] }); } });
  if (dbl.length) { e -= 2; doc('double_words', 'C11', 'I'); }
  const glyphs = new Set(L.filter(x => x.bullet).map(x => (x.text.match(BULLET_RE) || [''])[0].trim()[0]));
  if (glyphs.size > 2) { e -= 1; doc('mixed_bullets', 'C20', 'I'); }
  const caps = L.filter(x => x.wc >= 8 && x.text === x.text.toUpperCase() && /[A-Z]/.test(x.text));
  if (caps.length) { e -= 1; doc('all_caps', 'C20', 'I'); }
  const lc = L.filter(x => x.kind === 'bullet' && /^[a-z]/.test(clean(x.text)));
  if (lc.length > 2) { e -= 1; doc('lowercase_start', 'C20', 'I'); }
  G.I = Math.max(0, e) / 5;

  const groups = GROUPS.map(g => ({ ...g, pct: Math.round(100 * G[g.id]), pts: Math.round(g.w * G[g.id] * 10) / 10 }));
  const score = extracted ? Math.round(groups.reduce((s, g) => s + g.w * G[g.id], 0)) : 0;

  // Per CV-section scores (strength of each part of the CV)
  const bySec = s => L.filter(x => x.sec === s && x.kind !== 'heading');
  const summaryW = bySec('summary').reduce((a, x) => a + x.wc, 0);
  const sec = {};
  sec.contact = Math.round(100 * G.E);
  sec.summary = !secs.has('summary') ? 0 : summaryW < 25 ? 50 : summaryW > 130 ? 60 : 100;
  if (!secs.has('summary')) doc('no_summary', 'C19', null);
  sec.experience = !n ? 0 : Math.round(100 * (0.45 * Math.min(1, (withMetric / n) / 0.6) + 0.3 * (strong / n) + 0.1 * (noPron / n) + 0.15 * (roles.length ? 1 : 0)));
  const edu = bySec('education');
  sec.education = !secs.has('education') ? 0 : Math.round(100 * (0.5 + 0.25 * edu.some(x => /(?:19|20)\d\d/.test(x.text)) + 0.25 * edu.some(x => /\b(b\.?sc|bsc|bachelor|master|m\.?sc|mba|phd|diploma|degree|b\.?a|b\.?eng|engineering)\b|بكالوريوس|ليسانس|ماجستير|دكتوراه|دبلوم|هندسة|تجارة/i.test(x.text))));
  const sk = bySec('skills'); const skItems = sk.reduce((a, x) => a + Math.max(1, x.text.split(/[,،;|•·]/).filter(z => z.trim()).length), 0);
  const skTerms = PROC_TERMS.filter(t => t.length > 2 && sk.map(x => x.text.toLowerCase()).join(' ').includes(t)).length;
  sec.skills = !secs.has('skills') ? 0 : Math.round(100 * (0.4 + 0.3 * Math.min(1, skItems / 8) + 0.3 * Math.min(1, skTerms / 4)));
  sec.certifications = secs.has('certifications') ? (certs.length ? 100 : 60) : certs.length ? 50 : 0;

  const verdict = g => g.pct >= 80 ? 'strong' : g.pct <= 50 ? 'weak' : 'mid';
  return {
    score, extracted, groups, sections: sec, lines: L, issues, sugg, docIssues, linkedin: li, keywords: kw, certs,
    stats: { statements: n, withMetric, strong, noPron, long, words: totalWords, pages, pagesEstimated: !meta.pages, years: yrs, maxPages },
    strengths: groups.filter(g => verdict(g) === 'strong').map(g => g.id),
    weaknesses: groups.filter(g => verdict(g) === 'weak').map(g => g.id),
    personal: PERSONAL_RE.test(full), photo: !!meta.images,
    placeholders: (full.match(/\[[^\]]{1,80}\]/g) || []).length
  };
}

// ---------- minimal DOCX writer (no dependencies) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(); const parts = []; const cen = []; let off = 0;
  const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const [name, str] of files) {
    const nb = enc.encode(name), db = enc.encode(str), crc = crc32(db);
    const common = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0)];
    const local = new Uint8Array([...u32(0x04034b50), ...common]);
    parts.push(local, nb, db);
    cen.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
    off += local.length + nb.length + db.length;
  }
  const cenLen = cen.reduce((a, b) => a + b.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cenLen), ...u32(off), ...u16(0)]);
  return new Blob([...parts, ...cen, end], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
const xe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Single-column, ATS-friendly Word file: headings bold, bullets as plain "•" paragraphs, no tables.
export function toDocx(text) {
  const raw = String(text).replace(/\r/g, '').split('\n');
  // keep the user's own characters (e.g. Arabic digits): take each line from the raw text
  const L = structure(text).map(x => ({ ...x, text: raw.slice(x.i, (x.end ?? x.i) + 1).map(z => z.trim()).join(' ') }));
  const rtl = isAr(text);
  const pPr = (extra = '') => `<w:pPr>${rtl ? '<w:bidi/>' : ''}<w:spacing w:after="80"/>${extra}</w:pPr>`;
  const run = (s, b, sz = 21) => `<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/>${b ? '<w:b/><w:bCs/>' : ''}${rtl ? '<w:rtl/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${xe(s)}</w:t></w:r>`;
  const body = L.map((x, k) => {
    if (k === 0) return `<w:p>${pPr()}${run(x.text, true, 32)}</w:p>`;
    if (x.kind === 'heading') return `<w:p>${pPr('<w:spacing w:before="200" w:after="80"/>')}${run(x.text.toUpperCase(), true, 24)}</w:p>`;
    if (x.kind === 'role') return `<w:p>${pPr()}${run(x.text, true)}</w:p>`;
    if (x.bullet || x.kind === 'bullet') return `<w:p>${pPr(`<w:ind w:${rtl ? 'right' : 'left'}="360" w:hanging="240"/>`)}${run('• ' + clean(x.text))}</w:p>`;
    return `<w:p>${pPr()}${run(x.text)}</w:p>`;
  }).join('');
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', docXml]
  ]);
}

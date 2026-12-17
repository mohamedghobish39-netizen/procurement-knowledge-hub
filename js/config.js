// Public client settings. The Supabase anon (publishable) key is safe in the browser:
// row-level security in supabase/migrations/001_registration.sql decides what it can read.
// Never put the service_role key here. Leave empty to show the "registration not connected yet" state.
export const SUPABASE = { url: 'https://sxwfgxwqzitklpuulswo.supabase.co', anonKey: 'sb_publishable_A_6Lj1o44kOcMDypal1nSg_Fhl3SniE' };
export const POLICY_VERSION = '2026-12-14b';

// Which sections anyone can open without an account. Everything else asks visitors to sign in.
// To open a section later, add its name here (names = the #hash in the address bar, e.g. 'library', 'advisor').
// requireProfile: true means signed-in users must also finish their profile (name, mobile, consent) first.
// openAll: true (owner's decision, 2026-12-16) opens every section to everyone without an account; only Sources and Admin
// stay admin-only. Set it to false to bring back the members-only gate for the sections not listed in publicRoutes.
export const ACCESS = {
  openAll: true,
  publicRoutes: ['home', 'news', 'prices', 'account', 'privacy', 'about'],
  requireProfile: true
};

// Founder card on the About page. Leave null to hide it. Example:
// export const FOUNDER = { name: '…', photo: 'assets/founder.jpg', linkedin: 'https://www.linkedin.com/in/…',
//   role: { en: 'Founder, ProcXpert · CIPS', ar: 'مؤسس ProcXpert · CIPS' }, bio: { en: '…', ar: '…' } };
export const FOUNDER = {
  name: { en: 'Mohamed Ghebish', ar: 'محمد غبيش' }, photo: 'assets/founder.png', linkedin: 'https://www.linkedin.com/in/mohamed-ghebish-5a2695182/',
  role: { en: 'Procurement Engineer · CIPS Instructor · Founder of ProcXpert', ar: 'مهندس مشتريات · مدرّب CIPS · مؤسس ProcXpert' },
  bio: {
    en: 'Mohamed is a procurement engineer with more than nine years of hands-on experience in procurement, and a CIPS instructor who prepares professionals for their CIPS qualifications. He founded the ProcXpert channel to explain procurement and supply chain in clear Arabic, through real stories and practical examples. ProcXpert Knowledge Hub grew out of the questions he hears every day from learners and colleagues: which certification should I take, where do I start, and how do I keep up. His aim is simple: to give every procurement and supply chain professional in the Arab world free, trustworthy knowledge that helps them grow.',
    ar: 'محمد مهندس مشتريات بخبرة عملية تزيد على تسع سنوات في مجال المشتريات، ومدرّب لمناهج CIPS يؤهل المتخصصين للحصول على شهاداتهم. أسس قناة ProcXpert ليشرح المشتريات وسلاسل الإمداد بلغة عربية واضحة، من خلال قصص حقيقية وأمثلة عملية. وجاءت فكرة منصة ProcXpert للمعرفة من الأسئلة التي يسمعها كل يوم من المتدربين والزملاء: أي شهادة أختار؟ من أين أبدأ؟ وكيف أواكب الجديد؟ وهدفه بسيط: أن يحصل كل متخصص في المشتريات وسلاسل الإمداد في العالم العربي على معرفة مجانية وموثوقة تساعده على التطور.'
  }
};

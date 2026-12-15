// Public client settings. The Supabase anon (publishable) key is safe in the browser:
// row-level security in supabase/migrations/001_registration.sql decides what it can read.
// Never put the service_role key here. Leave empty to show the "registration not connected yet" state.
export const SUPABASE = { url: 'https://sxwfgxwqzitklpuulswo.supabase.co', anonKey: 'sb_publishable_A_6Lj1o44kOcMDypal1nSg_Fhl3SniE' };
export const POLICY_VERSION = '2026-12-14b';

// Which sections anyone can open without an account. Everything else asks visitors to sign in.
// To open a section later, add its name here (names = the #hash in the address bar, e.g. 'library', 'advisor').
// requireProfile: true means signed-in users must also finish their profile (name, mobile, consent) first.
export const ACCESS = {
  publicRoutes: ['home', 'news', 'account', 'privacy', 'about'],
  requireProfile: true
};

// Founder card on the About page. Leave null to hide it. Example:
// export const FOUNDER = { name: '…', photo: 'assets/founder.jpg', linkedin: 'https://www.linkedin.com/in/…',
//   role: { en: 'Founder, ProcXpert · CIPS', ar: 'مؤسس ProcXpert · CIPS' }, bio: { en: '…', ar: '…' } };
export const FOUNDER = null;

// Public client settings. The Supabase anon (publishable) key is safe in the browser:
// row-level security in supabase/migrations/001_registration.sql decides what it can read.
// Never put the service_role key here. Leave empty to show the "registration not connected yet" state.
export const SUPABASE = { url: 'https://sxwfgxwqzitklpuulswo.supabase.co', anonKey: 'sb_publishable_A_6Lj1o44kOcMDypal1nSg_Fhl3SniE' };
export const POLICY_VERSION = '2026-12-14';

-- Applied to Supabase project sxwfgxwqzitklpuulswo (ProcXpert org, eu-central-1) on 2026-12-14.
-- Advisor note: the three SECURITY DEFINER functions are callable by signed-in users on purpose; each checks auth.uid() or is_admin().
-- Registration, consent and admin access. Apply to a fresh Supabase project.
-- Principle: users see and change only their own rows; only admins can list everyone; no IP addresses stored.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) <= 254),
  mobile_country_code text not null check (mobile_country_code ~ '^\+[1-9][0-9]{0,3}$'),
  mobile_number text not null check (mobile_number ~ '^[0-9]{5,14}$'),
  country text check (char_length(country) <= 80),            -- declared by the user, never inferred
  city text check (char_length(city) <= 80),
  job_title text check (char_length(job_title) <= 120),
  industry text check (char_length(industry) <= 120),
  years_experience int check (years_experience between 0 and 60),
  interests text[] not null default '{}',
  current_certs text[] not null default '{}',
  desired_certs text[] not null default '{}',
  career_goals text check (char_length(career_goals) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Append-only consent history. Purposes are separate: privacy (required), marketing (optional), contact by owner (optional).
create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose text not null check (purpose in ('privacy', 'marketing', 'contact')),
  granted boolean not null,
  policy_version text not null,
  at timestamptz not null default now()
);
create index consents_user_purpose_at on public.consents (user_id, purpose, at desc);

create table public.admins (user_id uuid primary key references auth.users (id) on delete cascade);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

alter table public.profiles enable row level security;
alter table public.consents enable row level security;
alter table public.admins enable row level security;

create policy "own profile read" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
create policy "own profile insert" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "own consent read" on public.consents for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "own consent insert" on public.consents for insert to authenticated with check (user_id = (select auth.uid()));
-- admins table: no policies = no client access (managed from the dashboard/SQL only).

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- Latest consent per purpose, for the admin list.
create or replace function public.admin_list_users()
returns table (id uuid, full_name text, email text, mobile text, country text, city text, job_title text, industry text,
  years_experience int, interests text[], current_certs text[], desired_certs text[], marketing boolean, contact boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  return query
  select p.id, p.full_name, p.email, p.mobile_country_code || ' ' || p.mobile_number, p.country, p.city, p.job_title, p.industry,
    p.years_experience, p.interests, p.current_certs, p.desired_certs,
    coalesce((select c.granted from public.consents c where c.user_id = p.id and c.purpose = 'marketing' order by c.at desc limit 1), false),
    coalesce((select c.granted from public.consents c where c.user_id = p.id and c.purpose = 'contact' order by c.at desc limit 1), false),
    p.created_at
  from public.profiles p order by p.created_at desc;
end; $$;

-- Right to erasure: a signed-in user deletes their own account; profile and consents cascade.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin delete from auth.users where id = (select auth.uid()); end; $$;

revoke all on function public.admin_list_users() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- After your own sign-up, make yourself admin once (SQL editor):
-- insert into public.admins (user_id) select id from auth.users where email = 'YOUR_EMAIL';

-- Keep-alive for the free plan: the daily scheduled job calls this so the project counts as active.
create or replace function public.ping() returns text language sql stable set search_path = '' as $$ select 'ok'::text; $$;
grant execute on function public.ping() to anon, authenticated;

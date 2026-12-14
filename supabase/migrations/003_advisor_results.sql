-- Saves "Find my certification" results for signed-in members, so the owner can see what each member was advised.
create table public.advisor_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  years_experience int check (years_experience between 0 and 50),
  job_title text check (char_length(job_title) <= 120),
  description text check (char_length(description) <= 1000),
  region text check (char_length(region) <= 20),
  areas text[] not null default '{}',
  picks jsonb not null default '[]'::jsonb check (jsonb_typeof(picks) = 'array' and pg_column_size(picks) < 4000),
  cips_level text check (char_length(cips_level) <= 40)
);
create index advisor_results_user_at on public.advisor_results (user_id, at desc);
alter table public.advisor_results enable row level security;
create policy "own advice read" on public.advisor_results for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "own advice insert" on public.advisor_results for insert to authenticated with check (user_id = (select auth.uid()));

-- Latest advice per user, used by the admin list and the sheet export.
create or replace function public.latest_advice(p_user uuid)
returns table (top_picks text, cips_level text, advised_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select (select string_agg(x->>'code' || ' (' || (x->>'match') || '%)', ', ' order by o) from jsonb_array_elements(a.picks) with ordinality as e(x, o)),
         a.cips_level, a.at
  from public.advisor_results a where a.user_id = p_user order by a.at desc limit 1;
$$;
revoke all on function public.latest_advice(uuid) from public, anon, authenticated;

drop function public.admin_list_users();
create function public.admin_list_users()
returns table (id uuid, full_name text, email text, mobile text, country text, city text, job_title text, industry text,
  years_experience int, interests text[], current_certs text[], desired_certs text[], marketing boolean, contact boolean, created_at timestamptz,
  advised_top text, advised_cips text, advised_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  return query
  select p.id, p.full_name, p.email, p.mobile_country_code || ' ' || p.mobile_number, p.country, p.city, p.job_title, p.industry,
    p.years_experience, p.interests, p.current_certs, p.desired_certs,
    coalesce((select c.granted from public.consents c where c.user_id = p.id and c.purpose = 'marketing' order by c.at desc limit 1), false),
    coalesce((select c.granted from public.consents c where c.user_id = p.id and c.purpose = 'contact' order by c.at desc limit 1), false),
    p.created_at, la.top_picks, la.cips_level, la.advised_at
  from public.profiles p left join lateral public.latest_advice(p.id) la on true
  order by p.created_at desc;
end; $$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

-- Sheet export now returns members who registered OR changed (profile edit / new advice) since p_since; the sheet updates rows by email.
drop function public.export_registrations(text, timestamptz);
create function public.export_registrations(p_token text, p_since timestamptz default '1970-01-01')
returns table (changed_at timestamptz, created_at timestamptz, full_name text, email text, mobile text, country text, city text, job_title text, industry text,
  years_experience int, current_certs text, desired_certs text, interests text, career_goals text, may_contact boolean, newsletter boolean,
  advised_top text, advised_cips text, advised_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_token is null or length(p_token) < 32 or not exists (
    select 1 from private.export_tokens t
    where t.revoked_at is null and t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')) then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  return query
  select * from (
    select greatest(p.created_at, p.updated_at, coalesce(la.advised_at, p.created_at),
             coalesce((select max(c.at) from public.consents c where c.user_id = p.id), p.created_at)) as changed_at,
      p.created_at, p.full_name, p.email, p.mobile_country_code || ' ' || p.mobile_number, p.country, p.city, p.job_title, p.industry,
      p.years_experience, array_to_string(p.current_certs, ', '), array_to_string(p.desired_certs, ', '), array_to_string(p.interests, ', '), p.career_goals,
      coalesce((select c.granted from public.consents c where c.user_id = p.id and c.purpose = 'contact' order by c.at desc limit 1), false),
      coalesce((select c.granted from public.consents c where c.user_id = p.id and c.purpose = 'marketing' order by c.at desc limit 1), false),
      la.top_picks, la.cips_level, la.advised_at
    from public.profiles p left join lateral public.latest_advice(p.id) la on true
  ) x where x.changed_at > p_since order by x.changed_at limit 1000;
end; $$;
revoke all on function public.export_registrations(text, timestamptz) from public;
grant execute on function public.export_registrations(text, timestamptz) to anon;

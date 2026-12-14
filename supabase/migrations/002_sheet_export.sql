-- Daily export of new registrations to the owner's Google Sheet (Apps Script, see integrations/google-sheet/).
-- The Apps Script holds a long random token; only its SHA-256 hash is stored here, in a schema the API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.export_tokens (
  id bigint generated always as identity primary key,
  token_hash text not null unique,
  label text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create or replace function public.export_registrations(p_token text, p_since timestamptz default '1970-01-01')
returns table (created_at timestamptz, full_name text, email text, mobile text, country text, city text, job_title text, industry text,
  years_experience int, current_certs text, desired_certs text, interests text, career_goals text, may_contact boolean, newsletter boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_token is null or length(p_token) < 32 or not exists (
    select 1 from private.export_tokens t
    where t.revoked_at is null and t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')) then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  return query
  select p.created_at, p.full_name, p.email, p.mobile_country_code || ' ' || p.mobile_number, p.country, p.city, p.job_title, p.industry,
    p.years_experience, array_to_string(p.current_certs, ', '), array_to_string(p.desired_certs, ', '), array_to_string(p.interests, ', '), p.career_goals,
    coalesce((select c.granted from public.consents c where c.user_id = p.id and c.purpose = 'contact' order by c.at desc limit 1), false),
    coalesce((select c.granted from public.consents c where c.user_id = p.id and c.purpose = 'marketing' order by c.at desc limit 1), false)
  from public.profiles p where p.created_at > p_since order by p.created_at limit 1000;
end; $$;
revoke all on function public.export_registrations(text, timestamptz) from public;
grant execute on function public.export_registrations(text, timestamptz) to anon;
-- Token rows are added from the SQL editor only; to rotate: update private.export_tokens set revoked_at = now(); then insert a new hash.

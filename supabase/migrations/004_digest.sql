-- Daily email report ("digest"): anyone can subscribe with just an email, no account needed.
-- The table is not readable through the API; visitors can only call the two functions below,
-- and the owner's Apps Script reads the active list with its export token (same token as 002_sheet_export.sql).
create table public.digest_subscribers (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(email) and length(email) between 6 and 254),
  lang text not null default 'ar' check (lang in ('ar', 'en')),
  unsub_token uuid not null unique default gen_random_uuid(),
  policy_version text,
  source text,
  created_at timestamptz not null default now(),
  unsubscribed_at timestamptz
);
alter table public.digest_subscribers enable row level security;
revoke all on public.digest_subscribers from anon, authenticated;

-- Subscribe (or re-subscribe / change language). Returns 'ok' whether or not the address was already on the list,
-- so the form never reveals who is subscribed.
create or replace function public.digest_subscribe(p_email text, p_lang text default 'ar', p_policy text default null, p_source text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare e text := lower(trim(coalesce(p_email, '')));
begin
  if length(e) > 254 or e !~ '^[a-z0-9._%+''-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' then
    raise exception 'invalid email' using errcode = '22023';
  end if;
  -- Simple brake against scripted floods: at most 300 new addresses per hour across the whole site.
  if (select count(*) from public.digest_subscribers where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'busy, try again later' using errcode = '54000';
  end if;
  insert into public.digest_subscribers (email, lang, policy_version, source)
  values (e, case when p_lang = 'en' then 'en' else 'ar' end, left(p_policy, 40), left(p_source, 40))
  on conflict (email) do update set lang = excluded.lang, unsubscribed_at = null, policy_version = excluded.policy_version;
  return 'ok';
end; $$;
revoke all on function public.digest_subscribe(text, text, text, text) from public;
grant execute on function public.digest_subscribe(text, text, text, text) to anon, authenticated;

-- One-click unsubscribe from the link in every email. Returns true if the link was valid.
create or replace function public.digest_unsubscribe(p_token uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.digest_subscribers set unsubscribed_at = coalesce(unsubscribed_at, now()) where unsub_token = p_token;
  return found;
end; $$;
revoke all on function public.digest_unsubscribe(uuid) from public;
grant execute on function public.digest_unsubscribe(uuid) to anon, authenticated;

-- Active subscribers for the owner's Apps Script (token-protected, like export_registrations).
create or replace function public.export_digest_subscribers(p_token text)
returns table (email text, lang text, unsub_token uuid, created_at timestamptz, unsubscribed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_token is null or length(p_token) < 32 or not exists (
    select 1 from private.export_tokens t
    where t.revoked_at is null and t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')) then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  return query select s.email, s.lang, s.unsub_token, s.created_at, s.unsubscribed_at
    from public.digest_subscribers s order by s.created_at limit 10000;
end; $$;
revoke all on function public.export_digest_subscribers(text) from public;
grant execute on function public.export_digest_subscribers(text) to anon;

-- Target relational schema (PostgreSQL). v1 ships the same shapes as JSON files in /data.
-- Portable: plain SQL, no vendor extensions beyond pgcrypto for UUIDs.
create extension if not exists pgcrypto;
create table roles (id text primary key, label text not null);                       -- admin, editor, reviewer, user
create table permissions (role_id text references roles, action text, primary key (role_id, action));
create table users (id uuid primary key default gen_random_uuid(), email text unique not null, role_id text references roles default 'user', created_at timestamptz default now(), deleted_at timestamptz);
create table profiles (user_id uuid primary key references users on delete cascade, full_name text, mobile_e164 text, declared_country text, declared_city text,
  job_title text, industry text, years_experience int, interests text[], current_certs text[], desired_certs text[], career_goals text, updated_at timestamptz default now());
create table consents (id bigserial primary key, user_id uuid references users on delete cascade, purpose text not null check (purpose in ('terms','privacy','marketing','analytics')),
  granted boolean not null, policy_version text not null, at timestamptz default now());       -- append-only history
create table organizations (id text primary key, name text not null, url text not null);
create table certifications (id text primary key, org_id text references organizations, name jsonb not null, summary jsonb, official_url text not null,
  focus text, fees jsonb, fees_verified_at timestamptz, last_verified timestamptz, verify_every_days int default 30, status text, version int default 1);
create table certification_versions (cert_id text references certifications, version int, data jsonb not null, changed_by uuid references users, changed_at timestamptz default now(), primary key (cert_id, version));
create table curriculum_versions (id bigserial primary key, cert_id text references certifications, label text, effective_from date, source_document text);
create table levels (id bigserial primary key, curriculum_id bigint references curriculum_versions, level int, title jsonb);
create table modules (id bigserial primary key, level_id bigint references levels, code text, title jsonb, source_ref text);
create table topics (id bigserial primary key, module_id bigint references modules, parent_id bigint references topics, title jsonb, source_ref text);
create table learning_objectives (id bigserial primary key, topic_id bigint references topics, text jsonb, source_ref text);
create table articles (id text primary key, category text, title jsonb, summary jsonb, body jsonb, verification text, published date, updated date, version int default 1);
create table resources (id bigserial primary key, kind text, title jsonb, url text, license text);
create table sources (id text primary key, name text, url text, feed text, category text, method text, frequency_hours int, connection text,
  access_terms text, reliability text, verify_every_days int, etag text, last_modified text, content_hash text,
  last_check timestamptz, last_success timestamptz, last_change timestamptz, last_error text);
create table source_checks (id bigserial primary key, source_id text references sources, at timestamptz, http int, result text, items int, error text);
create table detected_changes (id bigserial primary key, source_id text references sources, detected_at timestamptz, previous_hash text, new_hash text,
  diff jsonb, classification text, review_status text default 'pending', reviewed_by uuid references users, reviewed_at timestamptz);
create table official_updates (id bigserial primary key, source_id text references sources, title text, url text, published_at timestamptz, first_detected timestamptz, last_checked timestamptz, status text);
create table job_sources (id text primary key references sources);
create table job_listings (id bigserial primary key, source_id text references sources, external_id text, title text, company text, country text, city text, industry text,
  url text, published_at timestamptz, first_detected timestamptz, last_verified timestamptz, status text, experience text, education text, salary text,
  dedupe_key text, origin text check (origin in ('collected','manual-import')), unique (source_id, external_id));
create table certification_mentions (job_id bigint references job_listings on delete cascade, cert_id text references certifications,
  strength text check (strength in ('required','preferred','mentioned','related-skills-only')), evidence text, primary key (job_id, cert_id));
create table market_snapshots (id bigserial primary key, period_start date, period_end date, sources_ok text[], sources_failed text[], unique_jobs int, data jsonb);
create table search_events (id bigserial primary key, q text, results int, lang text, at timestamptz default now());   -- no user id, no IP
create table analytics_daily (day date, path text, views int, visitors int, primary key (day, path));
create table notifications (id bigserial primary key, user_id uuid references users on delete cascade, kind text, payload jsonb, sent_at timestamptz, read_at timestamptz);
create table audit_logs (id bigserial primary key, actor uuid references users, action text, entity text, entity_id text, before jsonb, after jsonb, at timestamptz default now());
create table scheduled_tasks (id text primary key, cron text, last_run timestamptz, last_status text);
create table integration_logs (id bigserial primary key, integration text, at timestamptz default now(), level text, message text);

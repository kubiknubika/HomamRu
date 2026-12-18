-- Anonymous, privacy-preserving reports for the in-game HomamRu bug tracker.
-- The client key is public; row access is limited by a per-ticket 256-bit capability.

create table public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  category text not null check (category in ('bug', 'suggestion', 'other')),
  title text not null check (char_length(title) between 5 and 120),
  description text not null check (char_length(description) between 15 and 5000),
  steps_to_reproduce text check (char_length(steps_to_reproduce) <= 5000),
  expected_behavior text check (char_length(expected_behavior) <= 2000),
  actual_behavior text check (char_length(actual_behavior) <= 2000),
  game_version text not null check (char_length(game_version) <= 80),
  platform text not null check (char_length(platform) <= 32),
  diagnostic_dump text check (diagnostic_dump is null or octet_length(diagnostic_dump) <= 700000),
  status text not null default 'new' check (status in ('new', 'triaged', 'in_progress', 'resolved', 'declined')),
  admin_reply text check (char_length(admin_reply) <= 4000),
  tracking_key text not null unique check (tracking_key ~ '^[0-9a-f]{64}$')
);

create index bug_reports_created_at_idx on public.bug_reports (created_at desc);
create index bug_reports_status_created_at_idx on public.bug_reports (status, created_at desc);

create or replace function public.homamru_current_bug_report_key()
returns text
language sql
stable
set search_path = pg_catalog
as $function$
  select (
    regexp_match(
      coalesce(current_setting('request.headers', true)::jsonb ->> 'x-client-info', ''),
      '^homamru-bug-tracker:([0-9a-f]{64})$'
    )
  )[1];
$function$;

revoke all on function public.homamru_current_bug_report_key() from public;
grant execute on function public.homamru_current_bug_report_key() to anon;

create or replace function public.homamru_touch_bug_report()
returns trigger
language plpgsql
set search_path = pg_catalog
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

revoke all on function public.homamru_touch_bug_report() from public;
create trigger bug_reports_touch_updated_at
before update on public.bug_reports
for each row execute function public.homamru_touch_bug_report();

alter table public.bug_reports enable row level security;
revoke all on table public.bug_reports from public, anon, authenticated;
grant usage on schema public to anon;
grant insert (
  id,
  tracking_key,
  category,
  title,
  description,
  steps_to_reproduce,
  expected_behavior,
  actual_behavior,
  game_version,
  platform,
  diagnostic_dump
) on public.bug_reports to anon;
grant select (
  id,
  created_at,
  updated_at,
  category,
  title,
  description,
  steps_to_reproduce,
  expected_behavior,
  actual_behavior,
  game_version,
  platform,
  status,
  admin_reply
) on public.bug_reports to anon;

create policy "ticket holder can submit their report"
on public.bug_reports
for insert
to anon
with check (tracking_key = public.homamru_current_bug_report_key());

create policy "ticket holder can read their report"
on public.bug_reports
for select
to anon
using (tracking_key = public.homamru_current_bug_report_key());

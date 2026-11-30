create table if not exists public.print_jobs (
  session_id uuid primary key,
  display_session_id text not null check (display_session_id ~ '^[0-9]{4}$'),
  browse_seconds integer not null check (browse_seconds >= 0),
  timeline text[] not null check (array_length(timeline,1)=9 and array_position(timeline,null) is null and timeline <@ array['S','N','O']::text[]),
  opinion_changes integer not null check (opinion_changes >= 0),
  fastest_change integer check (fastest_change is null or fastest_change >= 0),
  final_decision text not null check (final_decision in ('S','N','O')),
  status text not null default 'queued' check (status in ('queued','printing','printed','failed','uncertain')),
  created_at timestamptz not null default now(),
  claimed_by text,
  lease_expires_at timestamptz,
  printed_at timestamptz,
  error_message text
);
alter table public.print_jobs enable row level security;
revoke all on public.print_jobs from anon, authenticated;
create index if not exists print_jobs_queue_idx on public.print_jobs (created_at) where status='queued';

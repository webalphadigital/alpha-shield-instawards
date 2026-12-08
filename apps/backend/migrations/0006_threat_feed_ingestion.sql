-- Official sanctions feed provenance, generations and atomic activation.
alter table public.threat_indicators
  add column if not exists source_record_id text,
  add column if not exists feed_generation text,
  add column if not exists last_seen_at timestamptz,
  add column if not exists source_url text;

create unique index if not exists threat_indicators_feed_identity_idx
  on public.threat_indicators(source, network_id, indicator_type, value);

create table if not exists public.threat_feed_sync_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  generation text not null unique,
  source_url text not null,
  status text not null check (status in ('running','succeeded','failed')),
  fetched_at timestamptz not null default now(),
  completed_at timestamptz,
  record_count integer not null default 0,
  checksum_sha256 text,
  error_message text,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists threat_feed_sync_runs_source_time_idx
  on public.threat_feed_sync_runs(source, fetched_at desc);

alter table public.threat_feed_sync_runs enable row level security;
grant select, insert, update on public.threat_feed_sync_runs to service_role;
revoke all on public.threat_feed_sync_runs from anon, authenticated;

create or replace function public.finalize_threat_feed_sync(
  p_source text,
  p_generation text,
  p_record_count integer,
  p_checksum_sha256 text,
  p_completed_at timestamptz
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_record_count <= 0 then
    raise exception 'Refusing to activate an empty threat feed generation';
  end if;

  update public.threat_indicators
     set active = false, updated_at = p_completed_at
   where source = p_source
     and network_id is not null
     and coalesce(feed_generation, '') <> p_generation
     and active = true;

  update public.threat_feed_sync_runs
     set status = 'succeeded',
         completed_at = p_completed_at,
         record_count = p_record_count,
         checksum_sha256 = p_checksum_sha256
   where source = p_source and generation = p_generation and status = 'running';

  if not found then
    raise exception 'Threat feed sync run not found or already finalized';
  end if;
end;
$$;

revoke all on function public.finalize_threat_feed_sync(text,text,integer,text,timestamptz) from public, anon, authenticated;
grant execute on function public.finalize_threat_feed_sync(text,text,integer,text,timestamptz) to service_role;

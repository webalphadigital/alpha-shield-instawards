-- Projects where the Data API no longer grants table privileges by default
-- reject every PostgREST query with 42501 before RLS runs. Grant only what
-- the V2 API needs; RLS policies still decide which rows each user can touch.
-- Additive and idempotent: no rows are modified and anon gets nothing.

grant usage on schema public to authenticated, service_role;

grant select, insert on public.analyses_v2 to authenticated;
grant select, insert on public.threat_indicators to authenticated;

grant select, insert, update on public.threat_indicators to service_role;
grant select, insert, update on public.threat_feed_sync_runs to service_role;

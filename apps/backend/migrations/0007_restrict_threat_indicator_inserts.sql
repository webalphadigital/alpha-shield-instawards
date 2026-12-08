-- Threat indicators feed the risk engine, so end users must not be able to
-- forge verified intelligence. Official feeds (e.g. OFAC) are written only by
-- the backend with service_role, which bypasses RLS. Authenticated users may
-- only file low-confidence, unverified reports attributed to themselves.
-- Additive: no existing rows are modified or deleted.

drop policy if exists "threat_indicators_insert_authenticated" on public.threat_indicators;
drop policy if exists "threat_indicators_insert_user_report" on public.threat_indicators;

create policy "threat_indicators_insert_user_report" on public.threat_indicators
for insert to authenticated
with check (
  auth.uid() is not null
  and source = 'user_report:' || auth.uid()::text
  and status = 'reported'
  and confidence <= 0.25
  and severity in ('info', 'low', 'medium', 'high')
  and network_id is not null
  and active = true
  and source_record_id is null
  and feed_generation is null
  and source_url is null
);

revoke insert, update, delete, truncate on public.threat_indicators from anon;
revoke update, delete, truncate on public.threat_indicators from authenticated;

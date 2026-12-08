-- Security tests for public.threat_indicators insert/update/delete rules.
-- Each case runs as a Supabase role and fails the run on an unexpected result.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source)
values ('eip155:1', 'wallet', '0x00000000000000000000000000000000000000aa', 'critical', 1, 'confirmed', 'ofac_sdn');

create function pg_temp.expect(p_label text, p_role text, p_uid text, p_sql text, p_allowed boolean)
returns void language plpgsql as $$
declare
  v_ok boolean := true;
  v_rows bigint := 0;
  v_err text;
begin
  perform set_config('request.jwt.claims',
    case when p_uid is null then json_build_object('role', p_role)::text
         else json_build_object('role', p_role, 'sub', p_uid)::text end, true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then v_ok := false; v_err := '0 rows affected'; end if;
  exception when insufficient_privilege or check_violation then
    v_ok := false; v_err := sqlerrm;
  end;
  reset role;
  if v_ok <> p_allowed then
    raise exception 'FAIL: % (expected %, got %; %)', p_label,
      case when p_allowed then 'allowed' else 'denied' end,
      case when v_ok then 'allowed' else 'denied' end, coalesce(v_err, '-');
  end if;
  raise notice 'PASS: % -> %', p_label, case when v_ok then 'allowed' else 'denied (' || v_err || ')' end;
end $$;

\set u1 '''11111111-1111-1111-1111-111111111111'''
\set report_cols 'insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source'

begin;
select pg_temp.expect('user inserts confirmed indicator', 'authenticated', :u1,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source)
     values ('eip155:1','wallet','0x0000000000000000000000000000000000000001','high',0.25,'confirmed','user_report:11111111-1111-1111-1111-111111111111')$q$, false);
select pg_temp.expect('user inserts suspected indicator', 'authenticated', :u1,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source)
     values ('eip155:1','wallet','0x0000000000000000000000000000000000000002','high',0.25,'suspected','user_report:11111111-1111-1111-1111-111111111111')$q$, false);
select pg_temp.expect('user inserts critical severity', 'authenticated', :u1,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source)
     values ('eip155:1','wallet','0x0000000000000000000000000000000000000003','critical',0.25,'reported','user_report:11111111-1111-1111-1111-111111111111')$q$, false);
select pg_temp.expect('user claims OFAC source', 'authenticated', :u1,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source)
     values ('eip155:1','wallet','0x0000000000000000000000000000000000000004','high',0.25,'reported','ofac_sdn')$q$, false);
select pg_temp.expect('user impersonates another user', 'authenticated', :u1,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source)
     values ('eip155:1','wallet','0x0000000000000000000000000000000000000005','high',0.25,'reported','user_report:22222222-2222-2222-2222-222222222222')$q$, false);
select pg_temp.expect('user sets high confidence', 'authenticated', :u1,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source)
     values ('eip155:1','wallet','0x0000000000000000000000000000000000000006','high',0.9,'reported','user_report:11111111-1111-1111-1111-111111111111')$q$, false);
select pg_temp.expect('user sets feed provenance fields', 'authenticated', :u1,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source, feed_generation, source_url)
     values ('eip155:1','wallet','0x0000000000000000000000000000000000000007','high',0.25,'reported','user_report:11111111-1111-1111-1111-111111111111','gen','https://example.com')$q$, false);
select pg_temp.expect('user inserts global (network-less) indicator', 'authenticated', :u1,
  $q$insert into public.threat_indicators (indicator_type, value, severity, confidence, status, source)
     values ('wallet','So11111111111111111111111111111111111111112','high',0.25,'reported','user_report:11111111-1111-1111-1111-111111111111')$q$, false);
select pg_temp.expect('anonymous insert', 'anon', null,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source)
     values ('eip155:1','wallet','0x0000000000000000000000000000000000000008','low',0.25,'reported','user_report:anon')$q$, false);
select pg_temp.expect('user upgrades existing OFAC row', 'authenticated', :u1,
  $q$update public.threat_indicators set status = 'reported', active = false where source = 'ofac_sdn'$q$, false);
select pg_temp.expect('user deletes existing OFAC row', 'authenticated', :u1,
  $q$delete from public.threat_indicators where source = 'ofac_sdn'$q$, false);
select pg_temp.expect('user files a valid unverified report', 'authenticated', :u1,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source)
     values ('eip155:1','wallet','0x0000000000000000000000000000000000000009','high',0.25,'reported','user_report:11111111-1111-1111-1111-111111111111')$q$, true);
select pg_temp.expect('user can still read indicators', 'authenticated', :u1,
  $q$select 1 from public.threat_indicators where source = 'ofac_sdn'$q$, true);
select pg_temp.expect('service_role writes official OFAC indicator', 'service_role', null,
  $q$insert into public.threat_indicators (network_id, indicator_type, value, severity, confidence, status, source, feed_generation, source_url)
     values ('eip155:1','wallet','0x00000000000000000000000000000000000000bb','critical',1,'confirmed','ofac_sdn','gen-1','https://sanctionslistservice.ofac.treas.gov')$q$, true);
commit;

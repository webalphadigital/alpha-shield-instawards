alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.threat_indicators enable row level security;
alter table public.analyses enable row level security;
alter table public.findings enable row level security;
alter table public.simulations enable row level security;
alter table public.alerts enable row level security;
alter table public.security_events enable row level security;

create policy "profiles_select_own" on public.profiles
for select using (auth.uid() = id);

create policy "profiles_update_own" on public.profiles
for update using (auth.uid() = id) with check (auth.uid() = id);

create policy "wallets_select_own" on public.wallets
for select using (auth.uid() = user_id);

create policy "wallets_insert_own" on public.wallets
for insert with check (auth.uid() = user_id);

create policy "wallets_delete_own" on public.wallets
for delete using (auth.uid() = user_id);

create policy "threat_indicators_select_authenticated" on public.threat_indicators
for select using (auth.role() = 'authenticated');

create policy "threat_indicators_insert_authenticated" on public.threat_indicators
for insert with check (auth.role() = 'authenticated');

create policy "analyses_select_own" on public.analyses
for select using (auth.uid() = user_id);

create policy "analyses_insert_own" on public.analyses
for insert with check (auth.uid() = user_id);

create policy "findings_select_own" on public.findings
for select using (
  exists (
    select 1 from public.analyses a
    where a.id = findings.analysis_id and a.user_id = auth.uid()
  )
);

create policy "simulations_select_own" on public.simulations
for select using (auth.uid() = user_id);

create policy "simulations_insert_own" on public.simulations
for insert with check (auth.uid() = user_id);

create policy "alerts_select_own" on public.alerts
for select using (auth.uid() = user_id);

create policy "security_events_select_own" on public.security_events
for select using (auth.uid() = user_id);

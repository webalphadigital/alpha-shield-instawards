-- Additive v2 persistence. Existing v1 tables and data remain untouched.
create table if not exists public.analyses_v2 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  network_id text not null,
  namespace text not null,
  chain_reference text not null,
  wallet_address text not null,
  transaction_fingerprint text not null,
  adapter_id text not null,
  adapter_version text not null,
  policy_version text not null,
  risk_score integer not null check (risk_score between 0 and 100),
  risk_level text not null check (risk_level in ('low', 'moderate', 'high', 'critical')),
  recommendation text not null check (recommendation in ('safe_to_review', 'review_before_signing', 'do_not_sign', 'cannot_assess')),
  normalized_transaction jsonb not null,
  findings jsonb not null default '[]'::jsonb,
  simulation jsonb not null,
  limitations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists analyses_v2_user_created_idx
  on public.analyses_v2(user_id, created_at desc);
create index if not exists analyses_v2_network_idx
  on public.analyses_v2(network_id, created_at desc);
create index if not exists analyses_v2_fingerprint_idx
  on public.analyses_v2(user_id, transaction_fingerprint);

alter table public.analyses_v2 enable row level security;

drop policy if exists "Users can read own v2 analyses" on public.analyses_v2;
create policy "Users can read own v2 analyses"
  on public.analyses_v2 for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own v2 analyses" on public.analyses_v2;
create policy "Users can insert own v2 analyses"
  on public.analyses_v2 for insert
  with check (auth.uid() = user_id);

comment on table public.analyses_v2 is
  'Chain-neutral Alpha Shield v2 analysis records. Stores normalized transaction data, never raw signed payloads or wallet secrets.';

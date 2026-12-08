create extension if not exists "pgcrypto";

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  address text not null,
  network text not null check (network in ('mainnet', 'devnet', 'testnet')),
  label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, address, network)
);

create index wallets_user_id_idx on public.wallets(user_id);
create index wallets_address_idx on public.wallets(address);

create table public.threat_indicators (
  id uuid primary key default gen_random_uuid(),
  indicator_type text not null check (indicator_type in ('wallet', 'program', 'domain', 'token_mint', 'url')),
  value text not null,
  severity text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  status text not null check (status in ('unknown', 'reported', 'suspected', 'confirmed')),
  source text not null,
  evidence jsonb not null default '{}'::jsonb,
  detected_at timestamptz not null default now(),
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (indicator_type, value, source)
);

create index threat_indicators_value_idx on public.threat_indicators(value);
create index threat_indicators_active_idx on public.threat_indicators(active, expires_at);

create table public.analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  wallet_id uuid references public.wallets(id) on delete set null,
  wallet_address text not null,
  network text not null check (network in ('mainnet', 'devnet', 'testnet')),
  transaction_hash text,
  risk_score integer not null check (risk_score between 0 and 100),
  risk_level text not null check (risk_level in ('low', 'moderate', 'high', 'critical')),
  recommendation text not null check (recommendation in ('safe_to_review', 'review_before_signing', 'do_not_sign', 'cannot_assess')),
  status text not null default 'completed',
  transaction_summary jsonb not null default '{}'::jsonb,
  risk_breakdown jsonb not null default '{}'::jsonb,
  limitations jsonb not null default '[]'::jsonb,
  findings jsonb not null default '[]'::jsonb,
  explanation text,
  created_at timestamptz not null default now()
);

create index analyses_user_created_idx on public.analyses(user_id, created_at desc);
create index analyses_wallet_idx on public.analyses(wallet_address);
create index analyses_risk_level_idx on public.analyses(risk_level);

create table public.findings (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analyses(id) on delete cascade,
  code text not null,
  severity text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  title text not null,
  description text not null,
  evidence jsonb not null default '[]'::jsonb,
  score_impact integer not null default 0 check (score_impact between 0 and 100),
  recommendation text,
  created_at timestamptz not null default now()
);

create index findings_analysis_idx on public.findings(analysis_id);

create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid references public.analyses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  network text not null,
  status text not null check (status in ('success', 'failed', 'error', 'unavailable')),
  error jsonb,
  logs jsonb not null default '[]'::jsonb,
  compute_units_consumed bigint,
  accounts_changed jsonb,
  rpc_endpoint text,
  duration_ms integer,
  created_at timestamptz not null default now()
);

create index simulations_user_created_idx on public.simulations(user_id, created_at desc);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  analysis_id uuid references public.analyses(id) on delete cascade,
  severity text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index alerts_user_created_idx on public.alerts(user_id, created_at desc);

create table public.security_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  severity text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index security_events_user_created_idx on public.security_events(user_id, created_at desc);

-- Make threat intelligence network-aware without deleting legacy indicators.
alter table public.threat_indicators
  add column if not exists network_id text;

alter table public.threat_indicators
  drop constraint if exists threat_indicators_indicator_type_value_source_key;

create unique index if not exists threat_indicators_network_unique_idx
  on public.threat_indicators (
    indicator_type,
    value,
    source,
    coalesce(network_id, 'global')
  );

create index if not exists threat_indicators_network_value_idx
  on public.threat_indicators(network_id, value, active);

comment on column public.threat_indicators.network_id is
  'Canonical CAIP-style network ID. NULL denotes a legacy/global indicator; v2 only applies legacy global indicators to Solana until explicitly scoped.';

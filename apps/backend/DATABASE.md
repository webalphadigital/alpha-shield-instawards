# Database

SQL migrations are stored in `migrations/`. Apply them in numeric order to the intended Supabase project using the Supabase SQL Editor or the linked Supabase CLI project. Review the target project before applying; do not run migrations against production without a backup and an explicit release decision.

For the multichain threat-intelligence integration, apply:

1. `0005_network_scoped_threat_intelligence.sql`
2. `0006_threat_feed_ingestion.sql`

The V2 feed importer requires the migration before its scheduled job is enabled. Migration 0006 adds feed provenance fields, an audit table, a unique upsert identity and a database function that activates a complete feed generation atomically. The importer uses the Supabase service role on the server only.

Core tables:

- `profiles`
- `wallets`
- `threat_indicators`
- `threat_feed_sync_runs` (feed audit trail; service-role only)
- `analyses` / `analyses_v2`
- `findings`
- `simulations`
- `alerts`
- `security_events`

Row Level Security restricts user-owned records to `auth.uid() = user_id`. The service role key must remain server-side only. The feed sync token is separate from Supabase credentials and must never be exposed to the browser.

# Multichain Threat Feed Migration and Safe Rollout

**Status:** rollout plan and operational checklist  
**Target branch:** `rebuild/multichain-core`  
**Scope:** Alpha Shield V2 multichain analysis and threat-intelligence feed

## 1. Purpose and safety principles

This document defines the database, configuration, verification, deployment, monitoring, and rollback steps required before routing production traffic to the V2 multichain service.

The migration is additive. Keep the legacy V1 service and its tables available during the rollout. Do not drop or rewrite V1 data as part of this release.

Security invariants:

- Alpha Shield analyzes unsigned transactions only. It must never request seed phrases or private keys, sign transactions, or broadcast them.
- RPC URLs and provider credentials are server-side configuration. Never accept an RPC URL from a browser request.
- Every threat indicator must retain its canonical chain scope and provenance. Never copy an indicator from one chain to another merely because an address or token appears related.
- Expired, inactive, unavailable, or inconclusive intelligence must never be represented as a clean bill of health.
- A failed feed import must not replace the last successfully activated feed generation.

## 2. Current V2 behavior and network scope

The V2 network registry includes Ethereum, Base, Solana, Arbitrum, Optimism, Polygon, and BNB Smart Chain. Registry presence alone does not mean a network is enabled or production-ready.

| Network | Current documented state | Release condition |
|---|---|---|
| Ethereum mainnet (`eip155:1`) | Supported for transaction decoding and read-only EVM previews when configured | RPC reachable; adapter, threat lookup, and integration checks pass |
| Base mainnet (`eip155:8453`) | Supported for transaction decoding and read-only EVM previews when configured | RPC reachable; adapter, threat lookup, and integration checks pass |
| Solana Devnet (`solana:devnet`) | Available only outside production | Non-production environment and Solana checks pass |
| Solana Mainnet | Disabled pending release gates | Explicit approval, RPC configuration, and complete network-specific validation |
| Arbitrum, Optimism, Polygon, BNB Smart Chain | Present in registry but not enabled for production | Individual RPC, adapter, intelligence, and security validation |

Do not enable a network by reusing another chain's RPC endpoint. Ethereum and Base must have separate configuration.

### RPC environment variables

Configure these on the V2 Render service:

- `EVM_RPC_URL_ETHEREUM` — Ethereum mainnet RPC URL.
- `EVM_RPC_URL_BASE` — Base mainnet RPC URL.

Public RPC endpoints may be used for initial connectivity checks, but they can impose rate limits and do not provide a production availability commitment. For production, prefer a managed provider with appropriate limits, monitoring, and credentials. Keep any provider API key in Render's secret environment variables; never commit it.

Other required V2 configuration documented by the service:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `CORS_ORIGINS`
- `PORT` (Render normally supplies the service port)
- `NODE_ENV`

The OFAC sync additionally requires `THREAT_FEED_SYNC_TOKEN`.

## 3. Database migration sequence

Apply the additive SQL migrations to the intended Supabase project, in repository order:

1. `0004_create_multichain_analyses_v2.sql`
2. `0005_network_scoped_threat_intelligence.sql`
3. `0006_threat_feed_ingestion.sql`

Before applying them:

- Confirm the Supabase project URL matches the V2 Render environment.
- Take or verify a current database backup/restore point.
- Review each migration in the repository and confirm it has not already been applied.
- Apply migrations once, in order; do not manually recreate tables or functions from memory.
- Verify the expected tables, indexes, RLS policies, and feed-generation activation function exist.

V2 persists analysis data separately in `analyses_v2`. Keep legacy V1 tables intact. Threat indicators are stored in `public.threat_indicators` and are scoped by canonical `network_id`.

### Threat-indicator compatibility rules

- Ethereum indicators use `eip155:1`; Base indicators use `eip155:8453`; Solana indicators use their explicit Solana network ID.
- Legacy rows with `network_id IS NULL` are treated as Solana-only compatibility data and must never be matched against EVM transactions.
- EVM hex address matching is case-insensitive; Solana base58 matching is case-sensitive.
- Only active, unexpired indicators are eligible for matching.
- Preserve source, chain scope, indicator type, confidence, status, severity, reference, and observation time.
- `reported`, `suspected`, and `confirmed` remain distinct statuses. A critical `do_not_sign` result requires a confirmed, critical indicator with confidence of at least 0.90.
- If the threat-intelligence lookup fails, return an explicit unavailable/indeterminate result (including `THREAT_INTELLIGENCE_UNAVAILABLE` and `cannot_assess`); never silently return a clean result.

## 4. OFAC feed ingestion

The initial importer consumes OFAC's official SDN XML feed and currently maps only identifiers explicitly labeled `Digital Currency Address - ETH` to Ethereum mainnet (`eip155:1`).

Operational requirements:

- Do not map those ETH entries to Base, Solana, or any other network.
- Preserve OFAC source attribution, SDN UID, source URL, feed generation, observation time, and evidence.
- Validate XML structure, publication date, declared record count, response size, and SHA-256 checksum.
- Reject empty, malformed, stale, or unsupported-only feed responses.
- Stage records under a new generation. Activate the new generation and deactivate stale records atomically only after all batches are stored successfully.
- On any import or activation failure, preserve the previous active generation.
- Indicators expire 36 hours (`THREAT_FEED_MAX_AGE_HOURS`) after the last successful sync; publications older than 720 hours (`THREAT_FEED_MAX_PUBLICATION_AGE_HOURS`) are rejected.
- The importer follows OFAC's redirect to its pre-signed S3 object (HTTPS, allowlisted hosts, max 3 hops).
- The six-hour schedule is commented out in the workflow until secrets are configured and a manual run succeeds.
- OFAC is a sanctions source, not a comprehensive scam, phishing, exploit, or malicious-contract feed. Do not describe it as complete threat coverage.

The scheduled GitHub Actions workflow is not operational until migration `0006_threat_feed_ingestion.sql` and all required secrets are configured.

Configure the following GitHub Actions repository secrets for the scheduled sync:

- `ALPHA_SHIELD_API_URL` — V2 backend origin, without a trailing slash.
- `THREAT_FEED_SYNC_TOKEN` — same secret value configured on the backend.

Never put the sync token in source control, frontend variables, logs, or screenshots.

## 5. API and deployment configuration

The V2 entry point is separate from V1:

- Build: `npm install && npm run build:v2`
- Start: `npm run start:v2`

The V2 service listens on port 3001 by default when no platform-provided port overrides it.

All protected V2 API routes require:

```http
Authorization: Bearer <SUPABASE_ACCESS_TOKEN>
```

The documented API includes:

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Service health |
| GET | `/api/v2/networks` | Networks enabled in this environment |
| POST | `/api/v2/analyses` | Analyze an unsigned transaction |
| GET | `/api/v2/analyses` | Authenticated user's analysis history |
| GET | `/api/v2/analyses/:analysisId` | Retrieve an owned analysis |

**Route registration release gate:** the deployed V2 application must actually register every endpoint advertised by the README and frontend. In particular, verify that `GET /api/v2/networks` is registered in the exact V2 app entry point being built and deployed. A `401 Unauthorized` response without a bearer token proves only that a protected route or auth layer was reached; it does not prove that the authenticated route returns the expected network list. Test it with a valid Supabase access token before treating the frontend network selector as operational.

Also verify that the Render deployment is built from the intended repository and branch, and record the deployed commit SHA. Do not infer the deployed code version from the service name or a successful build alone.

## 6. Pre-production verification checklist

### Repository and build

- [ ] Confirm Render uses the intended backend repository and `rebuild/multichain-core` branch.
- [ ] Confirm Build Command is `npm install && npm run build:v2`.
- [ ] Confirm Start Command is `npm run start:v2`.
- [ ] Confirm the deployed commit SHA contains the reviewed V2 code and migrations.
- [ ] Run `npm run typecheck:v2`.
- [ ] Run `npm run test:v2`.
- [ ] Run `npm run build:v2`.

### Supabase and secrets

- [ ] Confirm `SUPABASE_URL` points to the intended project.
- [ ] Confirm anon and service-role keys are present only in the backend environment as appropriate; never expose the service-role key to the browser.
- [ ] Confirm migrations 0004, 0005, and 0006 have been applied and verified.
- [ ] Confirm `THREAT_FEED_SYNC_TOKEN` is configured on the backend and as a GitHub Actions secret.
- [ ] Confirm `ALPHA_SHIELD_API_URL` points to the V2 backend origin.
- [ ] Confirm CORS allows only the intended frontend origins.

### Network and threat-feed smoke tests

- [ ] `GET /health` returns the expected V2 service identity.
- [ ] With a valid Supabase access token, `GET /api/v2/networks` returns the expected configured networks.
- [ ] Without a token, protected routes reject the request.
- [ ] Ethereum RPC connectivity is checked against Ethereum mainnet.
- [ ] Base RPC connectivity is checked against Base mainnet.
- [ ] An Ethereum indicator does not match a Base or Solana transaction.
- [ ] A Base indicator does not match an Ethereum or Solana transaction.
- [ ] Expired and inactive indicators are ignored.
- [ ] A threat lookup outage produces an explicit unavailable/indeterminate result.
- [ ] A failed OFAC import leaves the previous active generation unchanged.
- [ ] User A cannot read User B's saved analyses.
- [ ] Logs redact bearer tokens, secrets, and raw unsigned transaction payloads.

Do not use real funds or broadcast transactions during smoke tests. Use controlled test fixtures and read-only RPC calls.

## 7. Safe rollout

1. **Prepare:** back up Supabase, apply and verify additive migrations, configure V2 secrets, and record the current V1 deployment and commit.
2. **Deploy V2 without switching production traffic:** deploy the V2 entry point to a staging or isolated service where possible.
3. **Verify:** complete every pre-production check above, including authenticated network-list and analysis requests.
4. **Limited exposure:** enable V2 for internal testers or a small controlled cohort. Keep V1 available and avoid destructive schema changes.
5. **Observe:** monitor health, request errors, RPC failures/latency, rate limits, analysis failures, threat-feed age, import failures, and unexpected changes in network availability.
6. **Expand:** increase traffic only after the observation window is clean and each enabled network has passed its own checks.
7. **Complete:** document the deployed commit, migration state, enabled network IDs, RPC provider, feed generation, and rollback owner.

Do not switch the frontend to V2 solely because Render reports a successful deployment. The authenticated API contract and network list must be verified first.

## 8. Monitoring and operational response

Alert or investigate when:

- The health endpoint fails or the deployed service identity/commit is unexpected.
- RPC requests time out, return malformed responses, or hit provider limits.
- The threat feed approaches or exceeds its freshness window.
- Feed parsing, staging, or atomic activation fails.
- Threat-intelligence lookup errors increase.
- The API begins returning unexpected empty network lists or authentication failures.
- Cross-user access, cross-chain matching, secret exposure, or raw-payload logging is detected.

If intelligence is unavailable, preserve the explicit `cannot_assess` outcome. Do not lower risk or permit a transaction merely to improve availability.

## 9. Rollback plan

Rollback should restore service behavior without deleting data:

1. Stop or disable the V2 traffic switch/feature flag, or route traffic back to the last known-good V1 deployment.
2. Keep the additive V2 tables and migrations in place. Do not drop `analyses_v2`, threat indicators, or feed-generation data as an emergency rollback step.
3. Disable the scheduled feed workflow if it is producing invalid imports; retain the last known-good active generation.
4. Restore the previous known-good RPC configuration if a provider endpoint is failing. Do not substitute a different chain's endpoint.
5. Preserve logs and deployment identifiers needed for diagnosis, while ensuring secrets and raw transaction payloads are redacted.
6. Reconcile any V2-only analyses after service stability is restored; do not silently migrate or discard them.
7. Fix and re-test the issue in a new deployment before attempting another rollout.

Database rollback is not the default response because these migrations are intended to be additive and V1-compatible. Any destructive database change requires a separately reviewed recovery plan and a verified backup.

## 10. Release record

Complete this record during the actual rollout:

- Render service and environment:
- Repository branch:
- Deployed commit SHA:
- V2 build and start commands verified:
- Supabase project (URL only; never record keys):
- Applied migration versions:
- Enabled network IDs:
- RPC provider per network:
- Authenticated `/api/v2/networks` result:
- Threat-feed generation and observation time:
- Smoke-test result and timestamp:
- Rollout owner:
- Rollback owner:
- Approval to expand traffic:

---

**Release decision:** V2 multichain production traffic remains blocked until the route-registration check, migrations, secrets, authenticated API tests, per-network RPC checks, threat-intelligence failure behavior, and rollback readiness have all passed.

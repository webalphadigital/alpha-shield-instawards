# Alpha Shield Backend

**Multichain security before signing.**

Alpha Shield analyzes unsigned blockchain transactions before a user authorizes them. The user retains custody and control of every wallet. The backend never requests seed phrases or private keys and never signs or broadcasts transactions.

## Architecture

The platform is organized around a chain-neutral transaction envelope and normalized transaction model:

- **Network registry:** exposes only networks enabled for the current environment.
- **Chain adapters:** decode and validate chain-specific unsigned payloads.
- **Normalization layer:** converts chain-specific operations into a shared internal contract.
- **Deterministic risk engine:** calculates risk and recommendations; AI is not authoritative.
- **Threat intelligence:** correlates public addresses with active, unexpired indicators.
- **Simulation:** records simulation status and limitations without broadcasting.
- **Persistence:** Supabase/PostgreSQL with user-scoped row-level security.

Adding a chain should require a validated adapter and server-side RPC configuration, not a rewrite of the risk engine.

## Network status

The V2 registry contains Ethereum, Base, Solana, Arbitrum, Optimism, Polygon and BNB Smart Chain. Registry presence does not mean operational support.

- Ethereum and Base support transaction decoding and read-only EVM execution previews when their own RPC environment variables are configured. The preview uses `eth_call` and `eth_estimateGas` against pending state; it is not a full state-diff trace.
- Solana Devnet is available only outside production.
- Solana Mainnet and the remaining EVM networks remain disabled until their release gates and RPC configuration are completed.
- No network is enabled by silently reusing another network's RPC endpoint.

A network is not production-ready merely because an adapter class exists. Decoding coverage, threat intelligence, RPC reliability and security tests must be validated independently. EVM preview simulation is available, but does not replace independent contract analysis or a full state-diff simulator.

## V2 API

Start the multichain service:

Install from the repository root with `npm ci` (see the root README), then from `apps/backend`:

```bash
npm run typecheck:v2
npm run test:v2
npm run build:v2
npm run start:v2
```

The V2 service listens on port 3001 by default. Configure `CORS_ORIGINS`, Supabase credentials and per-network RPC URLs in the server environment.

All V2 endpoints require a Supabase access token:

`Authorization: Bearer <SUPABASE_ACCESS_TOKEN>`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Service health |
| GET | `/api/v2/networks` | Networks enabled in this environment |
| POST | `/api/v2/analyses` | Analyze an unsigned transaction |
| GET | `/api/v2/analyses` | User-scoped analysis history |
| GET | `/api/v2/analyses/:analysisId` | Retrieve a saved analysis |
| POST | `/api/v2/analyses/:analysisId/explanation` | Plain-language explanation of a saved analysis (`AI_PROVIDER=openai` + `AI_API_KEY`; deterministic fallback otherwise). Never changes score or recommendation. |

The analysis envelope contains `network_id`, `wallet_address` and `payload.format` / `payload.unsigned`. RPC URLs are never accepted from browser requests.

## Risk model

Risk levels: `low`, `moderate`, `high`, `critical`.

Recommendations: `safe_to_review`, `review_before_signing`, `do_not_sign`, `cannot_assess`.

Missing or inconclusive data is represented as a limitation. An empty threat lookup is not a safety guarantee. A successful simulation is not a guarantee that a transaction is safe.

## Database

Apply the additive migrations in order, including `0004_create_multichain_analyses_v2.sql` and `0005_network_scoped_threat_intelligence.sql`. V2 uses `analyses_v2`; legacy V1 tables are not dropped or rewritten. RLS scopes saved analysis access to the authenticated user.

## Security

- Never collect or store private keys or seed phrases.
- Never sign or broadcast transactions.
- Resolve RPC endpoints from server-side configuration only.
- Validate all request payloads.
- Apply rate limiting and redact authorization headers and raw transaction payloads from logs.
- Do not treat unknown operations or missing threat data as safe.
- Keep Supabase service-role credentials server-side.

## Legacy V1

The repository retains the original V1 Solana service for compatibility. V2 is a separate service entry point and is the multichain development path. Do not route production traffic to V2 until migrations, environment variables, integration tests and network-specific release checks have been completed.

## Multichain threat intelligence

V2 reads active indicators from `public.threat_indicators` and evaluates them against the normalized addresses involved in each unsigned transaction.

- Indicators are scoped by canonical `network_id` (for example `eip155:1`, `eip155:8453`, or `solana:devnet`). An indicator from one chain is never reused on another.
- Legacy rows with `network_id IS NULL` are treated as Solana-only compatibility data. They are never applied to EVM transactions.
- EVM hex addresses are matched case-insensitively; Solana base58 addresses are matched case-sensitively.
- Expired and inactive indicators are excluded.
- `reported`, `suspected`, and `confirmed` are displayed distinctly. A critical `do_not_sign` recommendation requires the same indicator to be confirmed, critical, and have confidence of at least 0.90.
- If the indicator lookup fails, the analysis explicitly returns `THREAT_INTELLIGENCE_UNAVAILABLE` and `cannot_assess`; an outage is never interpreted as a clean result.
- The report preserves source, chain scope, indicator type, confidence, status, severity, reference and observation time.

### Official sanctions feed ingestion

V2 includes an initial automated importer for OFAC's official SDN XML feed. OFAC explains that its SDN datasets include digital-currency addresses and that these can be screened from its downloadable list files ([OFAC FAQ 594](https://ofac.treasury.gov/faqs/594), [OFAC FAQ 563](https://ofac.treasury.gov/faqs/563), [Sanctions List Service](https://ofac.treasury.gov/sanctions-list-service)).

- The importer currently supports only identifiers explicitly labeled `Digital Currency Address - ETH`, mapped to Ethereum mainnet (`eip155:1`). It deliberately does not copy that reputation to Base, Solana, or other EVM networks.
- Each indicator records the OFAC source, SDN UID, source URL, generation, observation time, and evidence. It is marked confirmed because it is a direct sanctions-list entry; this is a sanctions screening signal, not a claim that the address itself has been independently attributed to a specific actor.
- The importer validates XML structure, publication date, declared record count, response size, and a SHA-256 checksum. Empty, malformed, unsupported-only, or stale feeds are rejected.
- New indicators are staged under a generation. A database function atomically activates the new generation and deactivates stale records only after all batches have been stored successfully. A failed run preserves the previous active generation.
- Indicators expire `THREAT_FEED_MAX_AGE_HOURS` (36 by default) after the last successful sync, so they lapse if syncing stops. Publications older than `THREAT_FEED_MAX_PUBLICATION_AGE_HOURS` (720 by default) are rejected, because OFAC does not publish on a fixed schedule.
- The importer follows the OFAC redirect to its pre-signed S3 object, only over HTTPS to allowlisted hosts and at most 3 hops.
- The six-hour schedule in `sync-threat-intelligence.yml` is commented out; run it manually (`workflow_dispatch`) until secrets are configured, then re-enable it on `main`.
- The sync endpoint is protected by `THREAT_FEED_SYNC_TOKEN`. Configure this secret on the backend and GitHub repository; set `ALPHA_SHIELD_API_URL` and `THREAT_FEED_SYNC_TOKEN` as GitHub Actions repository secrets. The backend URL should be the V2 service origin, without a trailing slash.
- Apply `0006_threat_feed_ingestion.sql` before running the importer. The scheduled workflow is not operational until those migrations and secrets are configured.

This is the first verified source integration, not a complete threat intelligence universe. OFAC is a sanctions list, not a general scam, exploit, phishing, or malicious-contract feed. Additional sources require their own provenance, licensing, chain mapping, confidence policy, and expiration rules.

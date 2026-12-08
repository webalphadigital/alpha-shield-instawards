# Alpha Shield API v2 — Multichain

**Status:** Development-only baseline. Not production-ready.

Base path: `/api/v2`

All routes require `Authorization: Bearer <Supabase JWT>`.

## GET /networks

Returns only networks available in the current backend environment.

- In `development` and `test`, Solana Devnet is available for adapter testing.
- In `production`, no v2 network is enabled until the release gates are passed.
- Ethereum, Base and other EVM networks remain disabled until their adapters are implemented and tested.

## POST /analyses

Analyzes an unsigned transaction. The backend selects the adapter and RPC endpoint from its server-side network registry. Clients cannot submit RPC URLs or risk scores.

Request:

```json
{
  "network_id": "solana:devnet",
  "wallet_address": "SOLANA_PUBLIC_KEY",
  "payload": {
    "format": "solana-versioned-transaction-base64",
    "unsigned": "BASE64_UNSIGNED_TRANSACTION"
  }
}
```

Response includes:
- analysis ID and creation timestamp;
- canonical network ID and wallet address;
- transaction fingerprint;
- normalized transaction operations;
- deterministic risk assessment and policy version;
- simulation result and explicit limitations.

## Current Solana v2 adapter limitations

- Accepts unsigned Solana versioned transaction payloads only.
- Rejects partially or fully signed transactions.
- Resolves Solana v0 Address Lookup Tables through the server-configured RPC before decoding account indexes; missing tables or invalid lookup indexes fail closed.
- Decodes a limited set of System Program, SPL Token and Compute Budget instructions.
- SPL token mint authenticity, complete token metadata and human-readable decimals are not fully verified.
- Unknown or unsupported instructions are not assumed safe.
- Simulation is read-only and does not sign or broadcast.
- Devnet is available only outside production.

## Run the isolated v2 service

The v2 service has its own entry point and does not import the legacy v1 application:

- `npm run dev:v2` — development server on port 3001 by default.
- `npm run typecheck:v2` — TypeScript validation for v2 only.
- `npm run build:v2` — compile v2 into `dist-v2/`.
- `npm run start:v2` — run the compiled v2 service.

Copy `.env.example` to a private environment file and supply the Supabase values. Never commit real credentials. The current v2 API is a separate service; it is not yet wired into the legacy v1 entry point or production deployment.

## EVM adapter status

A parser scaffold now exists for EVM transaction request objects. It recognizes native value transfers, ERC-20 `transfer`, `approve` (including unlimited allowance), and `transferFrom`. Unknown contract calldata remains undecoded.

Ethereum, Base and other EVM networks remain disabled in the registry. EVM simulation and transaction status lookup are not implemented; the adapter must not be enabled or used for production decisions until those capabilities and the corresponding security tests are complete.

## Database migration

Apply `migrations/0004_create_multichain_analyses_v2.sql` before calling `POST /analyses`. Apply `migrations/0005_network_scoped_threat_intelligence.sql` to scope threat indicators by chain while preserving legacy Solana-global indicators. Both migrations are additive; existing v1 analysis data is untouched.

## Security notes

- Never send seed phrases or private keys.
- The frontend must verify that wallet, network and exact transaction fingerprint still match before requesting a wallet signature.
- A successful simulation does not guarantee safety.
- Do not enable a network in production until parser, risk, simulation, tenant-isolation and end-to-end tests pass.

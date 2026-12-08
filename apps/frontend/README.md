# Alpha Shield Frontend

**Multichain security before signing.**

Next.js frontend for Alpha Shield. The application uses a chain-neutral network registry and V2 API. It does not custody assets, request private keys or seed phrases, sign transactions automatically, or claim that a transaction is guaranteed safe.

## Architecture

- Shared app shell and network selector driven by the authenticated backend registry.
- Chain-specific wallet connectors: EIP-1193 for EVM networks and Solana Wallet Adapter only when a Solana network is selected.
- Shared unsigned-transaction analysis workflow.
- V2 risk report, analysis history and saved analysis details.
- Network status and release information from the backend, not hardcoded frontend assumptions.

The frontend does not decide risk levels or recommendations. The backend risk engine is the source of truth.

## Setup

1. Copy `.env.example` to `.env.local`.
2. Set the public backend URL and Supabase project URL/anon key.
3. Install from the repository root with `npm ci` (see the root README), then from `apps/frontend`:

```bash
npm run typecheck
npm run build
npm run dev
```

The frontend defaults to port 3000. The V2 backend defaults to port 3001; configure `NEXT_PUBLIC_API_URL=http://localhost:3001` and allow the frontend origin in backend `CORS_ORIGINS`.

## Environment variables

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL, no trailing slash |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase anon key |
| `NEXT_PUBLIC_SOLANA_RPC_DEVNET` | Optional Solana wallet connection endpoint |
| `NEXT_PUBLIC_SOLANA_RPC_MAINNET` | Optional Solana wallet connection endpoint |

Never put the Supabase service-role key, private keys or seed phrases in frontend environment variables.

## Main screens

- Dashboard: enabled network status and platform entry point.
- Analyze: submit unsigned EVM JSON or Solana Base64 transaction payloads to V2.
- History: user-scoped multichain analysis history.
- Analysis detail: persisted risk assessment, operations and evidence.
- Wallets: chain-specific EVM or Solana connection UI.
- Threat Intelligence: legacy threat reporting interface; V2 lookup UI is being migrated separately.
- Networks: operational network registry and planned network list.

## Current implementation boundaries

- EVM network visibility requires the matching server-side RPC variable and an enabled adapter. Ethereum and Base are the first EVM release targets.
- Solana Devnet is exposed only in non-production environments. Solana Mainnet remains disabled until its release gate is completed.
- Arbitrum, Optimism, Polygon and BNB Chain are registered as planned networks but remain disabled.
- The current Analyze screen accepts unsigned payloads; it does not yet provide a transaction builder or wallet signing handoff.
- EVM connection uses an injected EIP-1193 provider. Solana connection uses the Solana wallet adapter when a Solana network is selected.
- The frontend never treats a missing threat indicator or an empty finding list as a safety guarantee.

## Deployment

Deploy the Next.js app to Vercel only after CI passes. Set the three required public environment variables in the Vercel project. Deploy the V2 backend separately with its server-only Supabase credentials and per-network RPC endpoints. Apply the additive database migrations before routing users to V2.

Do not switch the legacy production deployment to V2 until database migrations, authentication, CORS, network RPC configuration and integration tests have been verified.

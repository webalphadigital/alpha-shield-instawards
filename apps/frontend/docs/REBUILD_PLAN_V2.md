# Alpha Shield Frontend v2 — Rebuild Plan

**Status:** Architecture baseline  
**Branch:** `rebuild/multichain-core`

## Product direction

The frontend is a chain-neutral security console. It presents supported networks, connects compatible wallets, submits unsigned transactions for analysis, renders evidence and limitations, and returns signing control to the user's wallet only after an explicit user action.

## Frontend boundaries

- UI components must not parse chain-specific transaction formats directly.
- A network registry drives the selector and displays only networks enabled by the backend.
- Wallet connection is abstracted behind a wallet-provider layer. Solana and EVM connectors are separate implementations.
- The frontend never requests, stores or transmits seed phrases or private keys.
- The frontend never treats an analysis as valid after the wallet, network, transaction payload or transaction fingerprint changes.
- The frontend does not sign automatically after analysis. The user must review and explicitly approve through the wallet provider.
- The backend remains authoritative for risk, findings, policy version and simulation status.

## Target feature areas

- **Application shell:** responsive navigation, session and account state.
- **Network registry client:** supported networks, canonical IDs and capability metadata.
- **Wallet layer:** provider-agnostic wallet state and chain-specific connectors.
- **Transaction intake:** unsigned transaction input/building, payload validation and fingerprinting.
- **Analysis workflow:** prepare → analyze → review findings → explicit user approval → wallet signing/submission.
- **Risk report:** score, severity, reasons, evidence provenance, simulation coverage and limitations.
- **History:** persisted reports and their policy/adapter versions.
- **Settings:** wallet management, network preferences and notifications.

## Wallet integration strategy

Keep Solana Wallet Adapter as a Solana connector. Add an EVM connector using a maintained EVM wallet stack (for example wagmi/viem) behind a common internal interface. Do not force Solana and EVM into one SDK or assume all wallets expose identical capabilities.

The common interface should expose connected address, namespace, chain ID/network ID, connection status, signing capability and explicit sign/send methods. The actual signing method remains owned by the chain connector and is invoked only from a user gesture after the UI verifies that the current wallet/network/payload still match the analyzed fingerprint.

## Analysis request contract

The frontend sends the canonical `network_id`, wallet address and an adapter-specific unsigned transaction envelope to the backend API v2. It does not send RPC URLs, risk scores or client-generated findings.

The frontend must display:
- unsupported or unknown operations;
- unavailable or partial simulation;
- stale analysis / transaction fingerprint mismatch;
- high and critical findings;
- policy and adapter versions;
- clear limitations and the fact that simulation is not a safety guarantee.

## Migration plan

1. Preserve the current Solana UI and wallet flow on the existing branch.
2. Create the v2 app structure and shared API types on this branch.
3. Introduce the network registry and wallet abstraction before adding another chain.
4. Reconnect Solana through the new abstraction and run regression tests.
5. Add EVM wallet support only after the backend EVM adapter contract is stable.
6. Release network choices only when the backend reports them as enabled.

## Quality gates

- Typecheck and production build.
- API contract tests against the backend.
- Wallet/network mismatch and stale-analysis tests.
- Explicit-consent tests for signing.
- No automatic signing or submission.
- Responsive accessibility and clear handling of unsupported networks.

## Initial v2 scaffolding created

The `rebuild/multichain-core` branch now contains:

- `src/types/v2.ts`: canonical network, normalized operation, finding, simulation and analysis response types.
- `src/services/api-v2.ts`: isolated authenticated client for `/api/v2/networks` and `/api/v2/analyses`.
- `src/lib/wallets/connector.ts`: common wallet connector contract with separate Solana and EVM connector types.
- `tsconfig.v2.json`: focused typecheck for the new v2 modules.

These files are scaffolding only. The existing v1 screens and Solana wallet provider have not been switched to v2. Do not connect signing or broadcast actions to the v2 client until the backend release gates and transaction-fingerprint checks are complete.

## Multichain analysis interface

The `/multichain` page now:
- Loads the network registry from the v2 backend.
- Displays only networks the backend has enabled in the current environment.
- Accepts a public wallet address and unsigned transaction payload for analysis.
- Renders normalized operations, deterministic risk assessment, simulation status, limitations and transaction fingerprint.
- Does not sign or broadcast. Wallet signing handoff remains a later release gate.

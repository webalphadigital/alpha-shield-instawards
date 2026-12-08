# Alpha Shield v2 — Multichain Core Architecture

**Status:** Architecture baseline  
**Branch:** `rebuild/multichain-core`  
**Product strategy:** Core multichain, gradual network activation

## 1. Product boundary

Alpha Shield evaluates blockchain transactions before a user signs them. It does not custody assets, request seed phrases or private keys, sign transactions, or broadcast transactions on the user's behalf.

The user remains in control of wallet approval and submission. Every analysis is bound to the exact unsigned transaction bytes/payload, wallet address, and network that were analyzed. If any of those change, the analysis is invalidated and must be repeated.

## 2. Architectural principles

1. **Chain-agnostic core:** risk policy, findings, scoring, threat intelligence, persistence, authentication, audit and API contracts must not import chain SDKs.
2. **Explicit adapters:** all chain-specific parsing, canonicalization, signer validation and simulation live behind adapter interfaces.
3. **Fail closed:** unsupported formats, ambiguous decoding, stale or missing context, adapter errors and unavailable simulations must be visible as limitations. Never imply safety when Alpha Shield cannot assess an operation.
4. **Deterministic risk:** the Risk Engine computes scores and recommendations from versioned rules and evidence. AI may explain findings but cannot set, reduce or override risk.
5. **No arbitrary RPC targets:** clients cannot supply RPC URLs. Network IDs map to server-side, allowlisted RPC configuration to prevent SSRF and endpoint substitution.
6. **Data minimization:** do not log raw signed or unsigned transactions, secrets, authorization headers or wallet session tokens. Persist normalized summaries and evidence required for the report; raw transaction retention must be explicitly justified and bounded.
7. **Network activation is gated:** a network is not supported merely because its namespace exists in code. It becomes available only after adapter, security, simulation and end-to-end tests pass.

## 3. High-level components

- **API / Identity:** versioned HTTP API, Supabase JWT validation, rate limits, request validation and tenant isolation.
- **Network Registry:** canonical network IDs, namespace, chain reference, display metadata, finality settings and activation status.
- **Adapter Registry:** resolves an enabled network to its adapter; rejects unknown or disabled networks.
- **Chain Adapters:** transaction decoding, signer and account resolution, normalized operation extraction, network context and simulation.
- **Normalization Layer:** converts chain-specific output into shared transaction, operation, asset, permission and evidence models.
- **Threat Intelligence:** address, program, contract, token and domain indicators with provenance, confidence, timestamps and expiry.
- **Risk Engine:** deterministic, versioned policy evaluation and score calculation.
- **Simulation Orchestrator:** invokes adapter-specific simulation and normalizes result quality; simulation is evidence, not a safety guarantee.
- **AI Explainer:** turns structured findings into readable explanations; receives no authority to modify score or recommendation.
- **Persistence / Audit:** user-owned wallets, analyses, normalized findings, simulation metadata, policy version and audit events.

## 4. Network identity

Use canonical CAIP-style identifiers instead of ambiguous labels such as `mainnet` or `testnet`.

| Network | Canonical ID | Initial status |
|---|---|---|
| Solana Devnet | `solana:devnet` | First adapter / development |
| Solana Mainnet | `solana:mainnet` | First adapter / gated production |
| Ethereum | `eip155:1` | Planned |
| Base | `eip155:8453` | Planned |
| Arbitrum One | `eip155:42161` | Planned |
| Optimism | `eip155:10` | Planned |
| Polygon PoS | `eip155:137` | Planned |
| BNB Smart Chain | `eip155:56` | Planned |

The registry is configuration-driven. A planned or disabled network must not be offered as an available network in the UI or accepted for analysis.

## 5. Adapter contract

Each adapter must implement a stable interface equivalent to:

- `networkId` and adapter version metadata.
- `validateRequest`: validate the payload format and size for this network.
- `parseUnsignedTransaction`: decode the exact unsigned payload and resolve required context.
- `assertWalletAuthorization`: verify that the connected wallet is an expected signer/authorizer for the operation.
- `normalizeTransaction`: produce common operations and evidence without losing chain-specific details.
- `simulate`: return a normalized result with status, provenance, duration and limitations.
- `getTransactionStatus`: query status using the configured network endpoint.

Adapters must not sign, broadcast or request private key material. Chain SDK imports are restricted to adapter packages.

## 6. Shared transaction model

The core consumes a normalized transaction envelope containing:

- canonical `network_id`, namespace and adapter version;
- wallet address and required signers;
- transaction fingerprint (hash of the exact analyzed payload);
- operation list: native transfer, token transfer, approval/allowance, permission or authority change, contract/program call, deployment, bridge or unknown operation;
- assets, amounts, recipients, spenders, contracts/programs and decoded method/instruction metadata when available;
- simulation result and evidence provenance;
- explicit unknown or undecodable components.

Unknown operations remain unknown. They must never be silently dropped or labeled safe.

## 7. API v2 direction

Use a network-neutral endpoint such as `POST /api/v2/analyses`.

Request envelope:
- `network_id`: canonical network ID;
- `wallet_address`: address expected to authorize the transaction;
- `payload`: adapter-specific format discriminator plus unsigned payload;
- optional client metadata that is non-authoritative.

Response envelope:
- analysis ID, timestamp, network ID and transaction fingerprint;
- normalized transaction summary;
- risk score, level, recommendation and policy version;
- structured findings with evidence, severity, confidence and score impact;
- normalized simulation result and limitations;
- optional AI explanation.

Never accept a client-supplied risk score, finding, simulation result, RPC URL or network configuration.

## 8. Risk model

The initial shared categories are:
- destination / counterparty reputation;
- contract or program reputation;
- asset authenticity and token metadata;
- value movement and unusual amounts;
- approvals, allowances and delegated permissions;
- authority changes and privileged operations;
- interaction with bridges, routers and upgradeable contracts;
- simulation outcomes and simulation coverage;
- unknown or partially decoded behavior.

Scoring weights and thresholds are versioned, testable policy data. Evidence must include source, observation time, confidence and relevant expiry. A successful simulation cannot independently make a transaction safe.

## 9. EVM adapter requirements

Before enabling an EVM network, its adapter must correctly handle at least:
- native transfers and ERC-20 transfers;
- ERC-20 approvals, unlimited allowances and allowance changes;
- permit-style signatures and typed-data authorization where supported;
- contract calls with decoded and undecoded calldata;
- spender, recipient, token and chain-ID validation;
- proxy / upgradeable contract context when obtainable;
- revert simulation, state changes and simulation limitations;
- malformed transactions, chain mismatch and unknown selectors.

Ethereum and Base may share an EVM implementation, but each chain still requires its own configuration, RPC, chain ID validation, metadata, simulation validation and test suite.

## 10. Persistence model direction

Use canonical `network_id` text plus namespace and chain reference. Do not use a Solana-only enum for networks. Wallet uniqueness is scoped by user, network and address. Analyses store normalized summaries, transaction fingerprint, policy version, adapter version, findings and simulation metadata.

Database migrations must be additive and reviewed. Do not destructively replace existing tables during the rebuild. Existing Solana records must remain readable or be migrated with a tested, reversible plan.

## 11. Security and release gates

A network is eligible for activation only after:
- parser/decoder unit tests, including malformed and adversarial payloads;
- signer, wallet and chain mismatch tests;
- deterministic risk policy tests;
- simulation tests against the intended network;
- threat-intelligence freshness and provenance checks;
- authorization, RLS and tenant-isolation tests;
- API contract and frontend integration tests;
- manual review of critical/high-risk transaction scenarios.

Initial delivery order:
1. Establish clean core contracts and build/test baseline.
2. Refactor Solana behind the adapter interface and preserve its behavior with regression tests.
3. Add the EVM adapter in disabled state; validate Ethereum and Base separately.
4. Enable one EVM network only after all release gates pass.
5. Add further EVM networks incrementally.

## 12. Explicit non-goals

- Custody or key management.
- Signing or broadcasting on behalf of users.
- Guaranteeing that a transaction is safe.
- Treating AI output as security authority.
- Claiming multichain support before the corresponding adapter is validated.

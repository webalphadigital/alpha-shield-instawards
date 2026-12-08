# Alpha Shield

**A multichain Web3 security platform for safer transactions.**

Alpha Shield inspects unsigned blockchain transactions and wallet activity, correlates findings with threat intelligence, and produces risk assessments before a user decides whether to sign.

> **Stellar Instawards status:** This repository is an evaluation snapshot and sprint proposal. Stellar support described below is planned work, not a claim that the integration is already complete.

## Current platform

The private development repository contains a Next.js frontend and a Fastify backend, with a normalized multichain analysis model, EVM and Solana adapters, deterministic risk assessment, and network-scoped threat intelligence.

This public repository is an evaluation snapshot prepared for the Stellar Instawards application. It is not the canonical development repository. The original repository remains private and unchanged.

## The problem

People are often asked to approve blockchain operations without a clear explanation of what those operations will do, which accounts or assets are affected, or what warning signs deserve attention. Raw blockchain data is difficult to interpret, while a generic risk score rarely explains the evidence behind it.

## Proposed Stellar sprint

Stellar support is **not implemented in this snapshot**. The proposed 30-day sprint is to build and test a Stellar Testnet adapter, validate and normalize unsigned Stellar transaction XDR, integrate Soroban simulation evidence where available, and expose the results through the existing risk-assessment workflow.

The first sprint will focus on a narrow, demonstrable Stellar use case rather than claiming complete coverage of every operation or contract.

### Planned integration

- Stellar Testnet account and ledger data through public Stellar infrastructure (Horizon).
- Parsing and validation of unsigned Stellar transaction XDR for explicitly supported operation types.
- Soroban transaction inspection and simulation evidence through Soroban RPC where supported by the selected test cases.
- Network-aware handling so Testnet data cannot be confused with public-network data.
- Evidence references that allow a reviewer to independently inspect relevant public network data.

### Multi-agent analysis model

The proposed analysis pipeline separates work into focused components:

| Component | Responsibility |
|---|---|
| Account context | Review public account information and relevant activity signals. |
| Transaction intent | Explain decoded operations, affected accounts, and asset movements where available. |
| Asset and issuer context | Identify asset/issuer details and configurable warning signals without treating unverified labels as facts. |
| Soroban inspection | Inspect supported contract interactions and available simulation/invocation data. |
| Risk coordinator | Deduplicate findings, apply severity rules, and produce an evidence-linked summary. |

These components are analytical agents, not independent authorities. The coordinator must preserve the evidence and uncertainty behind every finding. Missing data must be reported as **unknown or unassessed**, never silently treated as safe.

## 30-day implementation plan

### Week 1 — Stellar foundation
- Establish the Stellar Testnet adapter and documented development setup.
- Connect to public account and ledger data.
- Validate account lookup and transaction XDR parsing against controlled examples.
- Define the first supported operation types, risk taxonomy, and test fixtures.

### Week 2 — Analysis pipeline
- Implement account-context and transaction-intent checks.
- Add asset and issuer context for supported cases.
- Normalize findings into the existing analysis model, preserving evidence and source metadata.

### Week 3 — Soroban and explainable reports
- Add a bounded set of Soroban inspection cases where RPC evidence supports them.
- Integrate Stellar findings with the risk coordinator.
- Expose severity, rationale, evidence, and limitations in the review interface.
- Handle unsupported operations and incomplete inputs explicitly.

### Week 4 — Validation and demonstration
- Run repeatable tests against documented Stellar Testnet cases.
- Verify safe failure for malformed XDR, unavailable data, and unsupported operations.
- Publish setup instructions, limitations, and an end-to-end demo.
- Report completed work and remaining gaps honestly.

## MVP acceptance criteria

The sprint will be considered successful when a reviewer can:

1. Submit a public Stellar Testnet account address and receive a structured account review.
2. Submit unsigned transaction XDR for a supported operation and see a decoded explanation.
3. See risk findings with severity, rationale, and supporting evidence.
4. Distinguish a warning from missing or unavailable information.
5. Reproduce the documented test cases without providing a secret key.
6. Follow the project instructions and run the demonstration.

## Security boundaries

- Alpha Shield analyzes and alerts; it does not sign, execute, or broadcast transactions.
- It does not custody funds or request private keys or seed phrases.
- A missing threat finding is not proof of safety.
- A successful simulation is not a guarantee that a transaction is safe.
- Unsupported, unknown, or inconclusive inputs must remain explicitly unassessed.
- External labels and third-party intelligence are treated as untrusted inputs.

## Development and repository scope

This repository contains a reviewed public source snapshot of the frontend, backend, tests, migrations, and technical documentation for evaluation. It intentionally excludes environment files, deployment runbooks, internal database-status scripts, and the automated threat-feed sync workflow. The private repository remains the canonical development source; changes made here do not update it.

This public repository is intended to document the Stellar sprint scope, implementation evidence, tests, and demonstration artifacts as they become available. No feature should be described as completed until it has been implemented and verified.

## Team

**Built by Alpha Digital.**

Repository: [webalphadigital/alpha-shield-instawards](https://github.com/webalphadigital/alpha-shield-instawards)

## License

License to be selected before public distribution.

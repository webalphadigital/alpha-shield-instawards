# Alpha Shield

**A multichain Web3 security platform for safer transactions.**

Alpha Shield inspects unsigned blockchain transactions and wallet activity, correlates findings with threat intelligence, and produces risk assessments before a user decides whether to sign.

## Current platform

The private development repository contains a Next.js frontend and a Fastify backend, with a normalized multichain analysis model, EVM and Solana adapters, deterministic risk assessment, and network-scoped threat intelligence.

This public repository is an evaluation snapshot prepared for the Stellar Instawards application. It is not the canonical development repository. The original repository remains private and unchanged.

## Proposed Stellar sprint

Stellar support is **not implemented in this snapshot**. The proposed 30-day sprint is to build and test a Stellar Testnet adapter, validate and normalize unsigned Stellar transaction XDR, integrate Soroban simulation evidence where available, and expose the results through the existing risk-assessment workflow.

## Security boundaries

- Alpha Shield analyzes and alerts; it does not sign, execute, or broadcast transactions.
- It does not custody funds or request private keys or seed phrases.
- A missing threat finding is not proof of safety.
- A successful simulation is not a guarantee that a transaction is safe.
- Unsupported, unknown, or inconclusive inputs must remain explicitly unassessed.

## Development

The complete production source, environment configuration, and deployment instructions are maintained privately. This evaluation repository intentionally excludes environment files, operational deployment details, and internal database-status scripts.

**Built by Alpha Digital.**

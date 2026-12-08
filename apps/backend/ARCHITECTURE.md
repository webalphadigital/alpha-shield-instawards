# Architecture

Alpha Shield is a security-before-signing analysis service for Solana transactions.

- **API layer:** Fastify, Zod validation, JWT authentication, rate limiting and structured logging.
- **Parser:** Decodes unsigned serialized Solana transactions and extracts programs, accounts, signers, transfers, authority changes and Address Lookup Tables.
- **Simulation engine:** Calls Solana RPC `simulateTransaction`; it never submits transactions.
- **Threat intelligence:** Stores and queries indicators with source, confidence, severity, status and expiry.
- **Risk engine:** Deterministic scoring based on fixed rules; AI is never used for scoring.
- **AI explainer:** Converts the structured report into human-readable guidance, with schema validation and prompt-injection isolation.
- **Persistence:** Supabase PostgreSQL with row-level security.

A successful simulation is not treated as proof of safety.

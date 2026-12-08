# Security

- The backend never signs transactions or requests private keys or seed phrases.
- Transaction payloads are validated for size, Base64 format and Solana deserialization.
- `wallet_address` must match a required signer in the transaction.
- Unknown programs and instructions are explicitly not treated as safe.
- RPC calls have timeouts and are protected from repeated abuse through rate limiting.
- Supabase RLS isolates user-owned data.
- Secrets are read exclusively from server-side environment variables.
- Logs redact authorization headers and transaction payloads.
- AI input is enclosed in a delimited, non-executable JSON block and validated against a strict response schema.
- The AI cannot change risk scores, approve transactions or invent threat intelligence.

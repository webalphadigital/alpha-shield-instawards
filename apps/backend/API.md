# Alpha Shield API

Base URL: `/api/v1`

All private endpoints require `Authorization: Bearer <Supabase JWT>`.

## POST /wallets/register
Request:
```json
{ "address": "PUBLIC_KEY", "network": "devnet", "label": "Main wallet" }
```
Responses: `201`, `400`, `401`, `409`.

## GET /wallets
Returns wallets owned by the authenticated user.

## DELETE /wallets/:id
Returns `204`.

## POST /analyze
Request:
```json
{
  "network": "devnet",
  "wallet_address": "PUBLIC_KEY",
  "transaction": "BASE64_TRANSACTION"
}
```
Responses: `201`, `400`, `401`, `429`, `502`.

## GET /analyze/:id
Returns an analysis owned by the authenticated user.

## POST /analyze/:id/explanation
Generates an AI explanation from the stored structured report.

## POST /simulation
Runs `simulateTransaction` without broadcasting.

## GET /simulation/:id
Returns a simulation owned by the authenticated user.

## POST /transactions/status
```json
{ "network": "devnet", "signature": "SIGNATURE" }
```

## GET /history?limit=20&offset=0
Returns the user's analysis history.

## GET /threats/:address
Returns threat indicators associated with an address.

## POST /threats/report
```json
{
  "indicator_type": "wallet",
  "value": "PUBLIC_KEY",
  "severity": "high",
  "confidence": 0.8,
  "source": "community-report",
  "evidence": {}
}
```

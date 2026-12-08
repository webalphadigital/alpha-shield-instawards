# Multichain verification (Solana Devnet, Solana Mainnet, Ethereum, Base, Celo)

This file records what was verified against real RPC endpoints, which public test data was used, and the known limitations. Nothing in these tests signs, broadcasts or executes a transaction on chain.

## Environment used

- Backend V2 from this branch, running locally (`NODE_ENV=development`) with a local Supabase stack (migrations 0001–0008) and a QA user.
- Public RPC endpoints, configured server-side only:

| Network | ID | RPC variable | Public endpoint used for the tests |
|---|---|---|---|
| Solana Devnet | `solana:devnet` | `SOLANA_RPC_URL_DEVNET` | `https://api.devnet.solana.com` |
| Solana Mainnet | `solana:mainnet` | `SOLANA_RPC_URL_MAINNET` | `https://api.mainnet-beta.solana.com` |
| Ethereum | `eip155:1` | `EVM_RPC_URL_ETHEREUM` | `https://ethereum-rpc.publicnode.com` |
| Base | `eip155:8453` | `EVM_RPC_URL_BASE` | `https://base-rpc.publicnode.com` |
| Celo | `eip155:42220` | `EVM_RPC_URL_CELO` | `https://forno.celo.org` |

Solana Mainnet was enabled **only locally** (`ENABLE_SOLANA_MAINNET=true`) for the wallet and transaction runs below. Its default is `false` in every environment.

## Wallet analysis (real RPC data)

| Network | Public address | Result |
|---|---|---|
| Solana Devnet | `EyvqeDSh2Y4ZhobJY4bF8ueEZAjRx2V3r2GDf35ktPyo` (QA devnet wallet) | 2.0967 SOL, 10 recent signatures, 1 token account, no threat match |
| Solana Mainnet | `9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM` (public high-balance system account) | 9,300,003.431671003 SOL (see below), 10 recent signatures, 3,195 token accounts, no threat match |
| Ethereum | `0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045` (vitalik.eth) | 5.7995 ETH, nonce 5,975, EIP-7702 delegated EOA, no threat match |
| Base | `0x4200000000000000000000000000000000000006` (WETH predeploy) | 311,426 ETH, nonce 0, contract, no threat match |
| Celo | `0x471EcE3750Da237f93B8E339c536989b8978a438` (CELO token contract) | 457.157 CELO, nonce 1, contract, `eth_chainId` = 42220 verified, no threat match |

### Solana Mainnet balance re-check

Re-queried `getBalance` and `getAccountInfo` (commitment `confirmed`) for `9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM` on two independent public RPCs:

| RPC | Slot | Raw lamports | SOL (lamports / 10^9) |
|---|---|---|---|
| `api.mainnet-beta.solana.com` | 475225424 | `9300003431671003` | 9,300,003.431671003 |
| `solana-rpc.publicnode.com` | 475225426 | `9300003431671003` | 9,300,003.431671003 |

`getAccountInfo`: owner `11111111111111111111111111111111` (System Program), `executable: false`, `space: 0`, so this is a regular wallet account.

**Bug found and fixed.** The earlier report said 9,300,003.431671004 SOL, which is 1 lamport too high. The balance is above `Number.MAX_SAFE_INTEGER` (9,007,199,254,740,991), and `@solana/web3.js` parses `getBalance` into a JS `number`, so it rounded 9300003431671003 to 9300003431671004. The wallet route now reads `getBalance` from the raw JSON text as a `BigInt` (`solanaBalanceLamports`). The API returns `account.lamports` as an exact string and `native_balance` with 9 decimals. The float `sol_balance` field was removed. After the fix the backend returns `native_balance: "9300003.431671003"` and `lamports: "9300003431671003"`.

## Unsigned transaction analysis (real RPC simulation, never broadcast)

| Network | Unsigned payload | Simulation | Result |
|---|---|---|---|
| Solana Devnet | v0 transfer of 0.001 SOL from the QA wallet to a random key, fresh blockhash | `simulateTransaction`: success | low (0), no findings |
| Solana Mainnet | same transfer from `9WzD…AWWM` | `simulateTransaction`: success | low (0), no findings |
| Ethereum | USDC `approve(0x2222…2222, 2^256-1)` from vitalik.eth | `eth_call` preview: success | high (55): `UNLIMITED_TOKEN_APPROVAL`, `PRIVILEGE_OR_APPROVAL_CHANGE` |
| Base | 0.001 ETH native transfer to `0x1111…1111` | `eth_call` preview: success | low (0), no findings |
| Celo | cUSD `approve(0x2222…2222, 2^256-1)` | `eth_call` preview: success | high (55): `UNLIMITED_TOKEN_APPROVAL`, `PRIVILEGE_OR_APPROVAL_CHANGE` |

## Isolation and failure checks

| Check | Result |
|---|---|
| Solana key analyzed on Celo | 400 `Invalid Celo address` |
| EVM address analyzed on Solana Mainnet | 400 `Invalid Solana Mainnet public key` |
| Ethereum `chainId: 1` transaction submitted as Celo | 400 `EVM transaction chainId does not match the selected network` |
| RPC that serves a different chain | 503 `NETWORK_MISMATCH`, no wallet data (unit test) |
| RPC unreachable | 503 `RPC_UNAVAILABLE`, no result produced (unit test) |
| Disabled network (Arbitrum) | 400 `Requested blockchain network is not enabled` |
| Solana Mainnet with the gate off | Not listed by `/api/v2/networks`. Wallet and transaction requests get 400 `Requested blockchain network is not enabled` |
| Threat indicator reported on `eip155:1` for `0x…dEaD` | Ethereum: match, risk critical. Base and Celo: 0 matches, risk low (wallet and transaction analysis) |

## RPC error contract

Wallet analysis returns **HTTP 503** for every upstream RPC problem, with `error.code` saying which (`rpcError` in `src/v2/errors.ts`). No partial or invented result is returned.

| `error.code` | When |
|---|---|
| `RPC_UNAVAILABLE` | The RPC did not respond, timed out or returned no usable wallet data |
| `NETWORK_MISMATCH` | The configured EVM RPC reports a different `eth_chainId` than the selected network |
| `NETWORK_UNAVAILABLE` | No RPC is configured for the selected network |

Transaction analysis does not fail when the RPC is down. It returns the static decoding with `simulation.status: "unavailable"` (EVM `error_code` `EVM_RPC_UNAVAILABLE` / `EVM_RPC_TIMEOUT`, Solana `SIMULATION_UNAVAILABLE`), and the risk is never reported as low in that case. Input and gate errors (invalid address, wrong chain family, disabled network) are 400.

## What "simulation" means per network

| Namespace | Method (`capabilities.simulation_method`) | What it covers | What it does not cover |
|---|---|---|---|
| Solana | `solana_simulate_transaction` | The RPC node executes the full unsigned transaction (`sigVerify: false`, `replaceRecentBlockhash: true`) and returns success/error and program logs | Balance diffs are not decoded. State may change before signing |
| EVM | `evm_eth_call_preview` | `eth_call` + `eth_estimateGas` on `pending`: whether the top-level call would revert, return data, gas estimate | No state diff, token transfer or event trace. Risk findings come from static decoding of the payload |

## Known limitations

- EVM wallet "activity" is the account **nonce** (`eth_getTransactionCount`): the number of transactions the address has sent. It is not a transaction history. Incoming transfers, history and ERC-20 balances need an indexer (not integrated). The API returns `activity.history_available: false` and says so in `limitations`.
- A contract address always has nonce 0 or 1 regardless of activity.
- Solana recent activity is the last 10 signatures returned by the RPC.
- Threat intelligence covers only the indicators in the database (OFAC ETH addresses are stored as `eip155:1` only, plus user reports per network). "No match" is not a safety verdict.
- EVM indicators match only their exact chain. Legacy unscoped (`network_id IS NULL`) indicators are applied to Solana only.

## No signing, broadcasting or execution

### HTTP routes (complete list, enforced by test)

| Route | What it does | Can sign, send or execute on chain? |
|---|---|---|
| `GET /health` | Liveness | No |
| `GET /api/v2/networks` | Lists enabled networks | No |
| `POST /api/v2/wallets/analyze` | Read-only RPC queries + threat lookup | No |
| `POST /api/v2/analyses` | Decodes the unsigned payload, simulates via RPC, stores the report | No: simulation only (`sigVerify: false` / `eth_call`) |
| `GET /api/v2/analyses`, `GET /api/v2/analyses/:analysisId` | Reads the user's own stored reports (RLS) | No |
| `POST /api/v2/analyses/:analysisId/explanation` | Optional text explanation (`AI_PROVIDER=none` by default) of a stored report | No: sends report text only, never a payload to an RPC |
| `POST /api/v2/threat-reports` | Stores a user report as an unverified indicator | No |
| `POST /internal/threat-intelligence/sync/ofac` | Token-protected OFAC download into the database | No |

`unit/v2-multichain-wallets.test.ts` builds the app and fails if any route is added or removed without updating this list.

### RPC methods (complete list, enforced by test)

- Solana: `getBalance`, `getAccountInfo`, `getSignaturesForAddress`, `getParsedTokenAccountsByOwner`, `getAddressLookupTable`, `getSignatureStatuses`, `simulateTransaction`.
- EVM: `eth_chainId`, `eth_getBalance`, `eth_getTransactionCount`, `eth_getCode`, `eth_blockNumber`, `eth_call`, `eth_estimateGas`.

The test extracts every `connection.*` call, every `evmRpc` method and every raw JSON-RPC method from `src/v2` and requires an exact match with these lists.

### Dependencies

| Package | Signing or sending capability | How it is used here |
|---|---|---|
| `@solana/web3.js` (backend, frontend) | Has `Keypair`, `sendTransaction` | Backend: `Connection` read and simulation methods, deserialize only. Frontend: builds the unsigned example payloads. `Keypair.generate()` is used only to create a random recipient public key, and the payload is never signed. Backend V2 imports no `Keypair` (tested) |
| `@solana/wallet-adapter-react(-ui)` (frontend) | The connected wallet can be asked to sign | Only `publicKey`, `connected` and `wallet` are read. No sign or send call (tested) |
| `@supabase/supabase-js`, `fastify`, `zod`, `pino`, `fast-xml-parser`, `next`, `react` | None | Auth, DB, HTTP, validation, OFAC XML |

There is no EVM signing library (`ethers`, `viem`, `web3`, `@metamask/*`) and no key-derivation library (`bip39`, `ed25519`, `tweetnacl`, `secp256k1`, `hdkey`). The config schema has no private-key, seed or mnemonic variable. Both are checked by test.

### Source checks

- The backend only calls read methods: `getBalance`, `getAccountInfo`, `getSignaturesForAddress`, `getParsedTokenAccountsByOwner`, `simulateTransaction`, `eth_chainId`, `eth_getBalance`, `eth_getTransactionCount`, `eth_getCode`, `eth_blockNumber`, `eth_call` and `eth_estimateGas`.
- The frontend wallet connector interface is identity-only (connect, disconnect, session). The unused `signTransaction`/`broadcastTransaction` members were removed.
- `unit/v2-multichain-wallets.test.ts` fails if any backend source (V2 and the legacy V1 files in `apps/backend`, tests excluded) or frontend source contains a signing or broadcast call (`eth_sendRawTransaction`, `eth_sendTransaction`, `eth_sign`, `personal_sign`, `sendTransaction(`, `signTransaction`, `signAllTransactions`, `signMessage`, `.sign(`).
- Browser wallet connectors are identity-only (tested): the EVM provider (`window.ethereum`) is only asked for `eth_requestAccounts` and `eth_chainId`, and the Solana wallet adapter (`WalletProvider wallets={[]}`, Wallet Standard auto-detection) is only read for `publicKey`, `connected` and `wallet`. No `signTransaction`, `signMessage` or `sendTransaction` from `useWallet()` is used.
- Backend test files sign throwaway `Keypair.generate()` transactions only to verify that signed payloads are rejected. They are not part of the app.
- No private key, seed phrase or fund access is requested anywhere. Test Solana payloads are built with the payer's public key only and are never signed.

## Simulation available vs unavailable (UI)

| Simulation status | Simulation tab | Recommendation | Risk |
|---|---|---|---|
| `success` | "Simulación exitosa" + method (`simulateTransaction` or `eth_call` preview) | From findings | From findings, can be low |
| `failed` / `error` / `unavailable` | "Simulación fallida" / "Error de simulación" / "Simulación no disponible" + RPC error | Always `cannot_assess`: "No se pudo evaluar por completo… Tratala como riesgosa hasta verificarla" | Never low: `SIMULATION_UNAVAILABLE` finding is added and the recommendation cannot be `allow` |

Checked locally with the Base RPC pointed at a closed port: a native transfer returned 8/100, "No se pudo evaluar por completo", finding "Transaction simulation is unavailable" (`fetch failed`). `unit/v2-risk-engine.test.ts` covers `unavailable` and `failed` → `cannot_assess`.

## Verification run (clean install from the root)

Linux VM, Ubuntu 22.04.5 x86_64, Node v22.23.5, npm 10.9.9. Tracked files of the PR branch copied to an empty directory (no `node_modules`, no `.env` files), then everything run from the repository root.

| Command (root) | Result |
|---|---|
| `npm ci` | Exit 0, 899 packages, `package-lock.json` unchanged |
| `npm run typecheck` (backend `typecheck:v2` + frontend `typecheck`, TypeScript 5.9.3) | Exit 0 |
| `npm run test` (backend vitest 2.1.9 + frontend node:test) | Backend 10 files, 85 tests passed. Frontend 15 passed, 0 failed |
| `npm run build` (backend `build:v2` + frontend Next.js 14.2.35, no env vars) | Exit 0, `apps/backend/dist-v2` emitted, 14/14 pages |
| `npm ci` inside `apps/backend` | Exit 0 (resolves the root lockfile) |

The root `package-lock.json` was built from the two per-app lockfiles, which were then removed: all 256 backend and 721 frontend locked packages keep the same version and integrity hash, and no dependency was upgraded. Each app's packages stay under `apps/<app>/node_modules`. Installation procedure: root `README.md`.

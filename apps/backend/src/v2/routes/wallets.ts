import type { FastifyInstance } from "fastify";
import { Connection, PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { configuredNetworks, getRpcEndpoint, type V2Config } from "../config.js";
import { createV2UserClient } from "../supabase.js";
import { badRequest, rpcError } from "../errors.js";
import { getNetwork, isNetworkEnabled, type NetworkDefinition } from "../networks/registry.js";
import { evmRpc } from "../adapters/evm/adapter.js";

const walletAnalyzeSchema = z.object({
  network_id: z.string().trim().min(1).max(64),
  wallet_address: z.string().trim().min(1).max(100)
}).strict();

const TOKEN_PROGRAMS = [
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
];
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

type Indicator = {
  network_id: string | null; indicator_type: string; status: string; severity: string;
  confidence: number | null; source: string; detected_at: string | null; expires_at: string | null;
};

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} RPC request timed out.`)), timeoutMs);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error: unknown) => { clearTimeout(timer); reject(error); }
    );
  });
}

export function riskFromIndicators(indicators: Array<Pick<Indicator, "status" | "severity" | "confidence">>): {
  score: number; level: "low" | "moderate" | "high" | "critical"; recommendation: string;
} {
  let score = 0;
  for (const indicator of indicators) {
    if (indicator.status === "reported") continue;
    const base = indicator.status === "confirmed" ? 55 : 20;
    const severity = indicator.severity === "critical" ? 30
      : indicator.severity === "high" ? 20
      : indicator.severity === "medium" ? 10
      : indicator.severity === "low" ? 5 : 0;
    score = Math.max(score, base + severity);
  }
  score = Math.min(100, score);
  const level = score >= 75 ? "critical" : score >= 50 ? "high" : score >= 25 ? "moderate" : "low";
  const recommendation = score >= 75 ? "do_not_interact"
    : score >= 25 ? "review_before_interacting"
    : indicators.length > 0 ? "review_reported_indicator"
    : "no_known_match_detected";
  return { score, level, recommendation };
}

/** Converts an integer amount in base units to a decimal string without floating-point loss. */
export function formatUnits(value: bigint, decimals: number, maxFraction = 6): string {
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const fraction = (value % base).toString().padStart(decimals, "0").slice(0, maxFraction).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

/**
 * Validates the address format for the selected network so a wallet is never
 * queried on a chain family it does not belong to.
 */
export function normalizeWalletAddress(network: NetworkDefinition, address: string): string {
  if (network.namespace === "eip155") {
    if (!EVM_ADDRESS.test(address)) throw badRequest(`Invalid ${network.name} address: expected 0x followed by 40 hexadecimal characters.`);
    return address.toLowerCase();
  }
  let publicKey: PublicKey;
  try { publicKey = new PublicKey(address); } catch { throw badRequest(`Invalid ${network.name} public key.`); }
  if (publicKey.toBase58() !== address) throw badRequest("Wallet address must use canonical Solana base58 encoding.");
  return publicKey.toBase58();
}

type ThreatClient = Pick<ReturnType<typeof createV2UserClient>, "from">;

/**
 * EVM indicators must match the exact chain (an Ethereum indicator never applies to Base or Celo).
 * Legacy unscoped (NULL network) indicators are honoured for Solana only, as in transaction analysis.
 */
export async function lookupIndicators(supabase: ThreatClient, networkId: string, value: string) {
  const base = supabase
    .from("threat_indicators")
    .select("value,network_id,indicator_type,status,severity,confidence,source,detected_at,expires_at")
    .eq("active", true)
    .eq("indicator_type", "wallet");
  const { data, error } = networkId.startsWith("eip155:")
    ? await base.eq("network_id", networkId).ilike("value", value)
    : await base.in("value", [value]).or(`network_id.eq.${networkId},network_id.is.null`);
  const now = Date.now();
  const indicators: Indicator[] = (data ?? [])
    .filter((row) => !row.expires_at || new Date(row.expires_at).getTime() > now)
    .map((row) => ({
      network_id: row.network_id ?? null,
      indicator_type: row.indicator_type,
      status: row.status,
      severity: row.severity,
      confidence: row.confidence == null ? null : Number(row.confidence),
      source: row.source,
      detected_at: row.detected_at,
      expires_at: row.expires_at
    }));
  return { indicators, available: !error };
}

/** Reads getBalance from the raw JSON text: lamports can exceed Number.MAX_SAFE_INTEGER, which web3.js would round. */
export async function solanaBalanceLamports(endpoint: string, address: string, timeoutMs: number): Promise<bigint> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBalance", params: [address, { commitment: "confirmed" }] }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await response.text();
  const match = response.ok ? /"value"\s*:\s*(\d+)/.exec(text) : null;
  if (!match) throw new Error("Solana getBalance returned no balance.");
  return BigInt(match[1]);
}

export async function solanaWallet(network: NetworkDefinition, address: string, rpcEndpoint: string, timeoutMs: number) {
  const publicKey = new PublicKey(address);
  const connection = new Connection(rpcEndpoint, { commitment: "confirmed" });
  const [balanceResult, accountResult, signaturesResult, tokenResults] = await Promise.allSettled([
    solanaBalanceLamports(rpcEndpoint, address, timeoutMs),
    withTimeout(connection.getAccountInfo(publicKey, "confirmed"), timeoutMs, network.name),
    withTimeout(connection.getSignaturesForAddress(publicKey, { limit: 10 }, "confirmed"), timeoutMs, network.name),
    Promise.all(TOKEN_PROGRAMS.map((programId) =>
      withTimeout(connection.getParsedTokenAccountsByOwner(publicKey, { programId: new PublicKey(programId) }, "confirmed"), timeoutMs, network.name)
    ))
  ]);
  if (balanceResult.status === "rejected" && accountResult.status === "rejected" && signaturesResult.status === "rejected") {
    throw rpcError("RPC_UNAVAILABLE", `The ${network.name} RPC did not respond. No wallet data was produced.`);
  }
  const limitations: string[] = [];
  if (network.network_id === "solana:devnet") limitations.push("Devnet activity and assets are test data and do not represent Solana Mainnet.");
  const lamports = balanceResult.status === "fulfilled" ? balanceResult.value : null;
  const account = accountResult.status === "fulfilled" ? accountResult.value : null;
  const signatures = signaturesResult.status === "fulfilled" ? signaturesResult.value : null;
  const tokensAvailable = tokenResults.status === "fulfilled";
  if (lamports === null) limitations.push("SOL balance could not be retrieved from the RPC provider.");
  if (accountResult.status === "rejected") limitations.push("Account metadata could not be retrieved from the RPC provider.");
  if (!signatures) limitations.push("Recent transaction activity could not be retrieved from the RPC provider.");
  if (!tokensAvailable) limitations.push("SPL Token and Token-2022 balances could not be fully retrieved.");
  const tokens = tokensAvailable
    ? tokenResults.value.flatMap((result) => result.value.map((item) => {
        const info = (item.account.data as { parsed?: { info?: Record<string, unknown> } }).parsed?.info;
        const amount = info?.tokenAmount as { amount?: string; decimals?: number; uiAmountString?: string } | undefined;
        return {
          mint: typeof info?.mint === "string" ? info.mint : null,
          token_program: item.account.owner.toBase58(),
          amount: amount?.amount ?? null,
          decimals: amount?.decimals ?? null,
          ui_amount: amount?.uiAmountString ?? null
        };
      }))
    : [];
  return {
    account: {
      exists: accountResult.status === "fulfilled" ? account !== null : null,
      native_balance: lamports === null ? null : formatUnits(lamports, 9, 9),
      native_symbol: network.native_symbol,
      lamports: lamports === null ? null : lamports.toString(),
      owner_program: account?.owner.toBase58() ?? null,
      executable: account?.executable ?? null,
      data_size_bytes: account?.data.length ?? null,
      is_contract: account?.executable ?? null,
      nonce: null,
      block_reference: null
    },
    activity: {
      history_available: signatures !== null,
      recent_signatures: signatures?.map((item) => ({
        signature: item.signature, slot: item.slot, block_time: item.blockTime,
        confirmation_status: item.confirmationStatus, error: item.err
      })) ?? [],
      returned_count: signatures?.length ?? null
    },
    tokens: { items: tokens, count: tokens.length, complete: tokensAvailable },
    limitations
  };
}

export async function evmWallet(network: NetworkDefinition, address: string, rpcEndpoint: string, timeoutMs: number) {
  let chainHex: unknown;
  try { chainHex = await evmRpc(rpcEndpoint, timeoutMs, "eth_chainId", []); }
  catch { throw rpcError("RPC_UNAVAILABLE", `The ${network.name} RPC did not respond. No wallet data was produced.`); }
  if (typeof chainHex !== "string" || BigInt(chainHex).toString() !== network.reference) {
    throw rpcError("NETWORK_MISMATCH", `The configured RPC does not serve ${network.name} (chain ${network.reference}). No wallet data was produced.`);
  }
  const [balance, nonce, code, block] = await Promise.allSettled([
    evmRpc(rpcEndpoint, timeoutMs, "eth_getBalance", [address, "latest"]),
    evmRpc(rpcEndpoint, timeoutMs, "eth_getTransactionCount", [address, "latest"]),
    evmRpc(rpcEndpoint, timeoutMs, "eth_getCode", [address, "latest"]),
    evmRpc(rpcEndpoint, timeoutMs, "eth_blockNumber", [])
  ]);
  const hex = (r: PromiseSettledResult<unknown>) => r.status === "fulfilled" && typeof r.value === "string" && /^0x[0-9a-fA-F]*$/.test(r.value) ? r.value : null;
  const balanceHex = hex(balance); const nonceHex = hex(nonce); const codeHex = hex(code); const blockHex = hex(block);
  if (!balanceHex && !nonceHex && !codeHex) {
    throw rpcError("RPC_UNAVAILABLE", `The ${network.name} RPC did not return wallet data. No result was produced.`);
  }
  const limitations = [
    `Standard JSON-RPC does not expose ${network.name} transaction history; only the outgoing transaction count (nonce) is reported.`,
    "ERC-20 token balances and contract interactions require an indexer and were not queried."
  ];
  if (!balanceHex) limitations.push(`${network.native_symbol} balance could not be retrieved from the RPC provider.`);
  if (!nonceHex) limitations.push("Transaction count could not be retrieved from the RPC provider.");
  if (!codeHex) limitations.push("Contract code could not be retrieved; account type is unknown.");
  // EIP-7702 delegated EOAs carry a 0xef0100 + address designator; they are still externally owned accounts.
  const delegation = codeHex?.toLowerCase().startsWith("0xef0100") ? `0x${codeHex.slice(8, 48)}` : null;
  if (delegation) limitations.push(`This account has an EIP-7702 delegation to ${delegation}; its code runs when the account is called.`);
  const isContract = codeHex === null ? null : !delegation && codeHex !== "0x" && codeHex !== "0x0";
  const txCount = nonceHex ? Number(BigInt(nonceHex)) : null;
  return {
    account: {
      exists: balanceHex && nonceHex && codeHex ? BigInt(balanceHex) > 0n || (txCount ?? 0) > 0 || isContract === true : null,
      native_balance: balanceHex ? formatUnits(BigInt(balanceHex), 18) : null,
      native_symbol: network.native_symbol,
      lamports: null,
      owner_program: null,
      executable: null,
      data_size_bytes: codeHex && isContract ? (codeHex.length - 2) / 2 : null,
      is_contract: isContract,
      nonce: txCount,
      block_reference: blockHex ? BigInt(blockHex).toString() : null
    },
    activity: { history_available: false, recent_signatures: [], returned_count: null },
    tokens: { items: [], count: 0, complete: false },
    limitations
  };
}

export async function v2WalletRoutes(app: FastifyInstance, config: V2Config): Promise<void> {
  app.post("/wallets/analyze", async (request) => {
    const parsed = walletAnalyzeSchema.safeParse(request.body);
    if (!parsed.success) throw badRequest("Invalid wallet analysis request.", parsed.error.flatten());
    const network = getNetwork(parsed.data.network_id);
    if (!network || !isNetworkEnabled(network.network_id, config.NODE_ENV, configuredNetworks(config))) {
      throw badRequest("Requested blockchain network is not enabled.");
    }
    const address = normalizeWalletAddress(network, parsed.data.wallet_address);

    let rpcEndpoint: string;
    try { rpcEndpoint = getRpcEndpoint(network.network_id, config); }
    catch { throw rpcError("NETWORK_UNAVAILABLE", `${network.name} RPC is not configured.`); }

    const chainData = network.namespace === "solana"
      ? await solanaWallet(network, address, rpcEndpoint, config.SOLANA_RPC_TIMEOUT_MS)
      : await evmWallet(network, address, rpcEndpoint, config.EVM_RPC_TIMEOUT_MS);

    const { indicators, available } = await lookupIndicators(createV2UserClient(config, request.accessToken!), network.network_id, address);
    const limitations = [
      `This report is a point-in-time view of ${network.name}, not a guarantee that a wallet is safe.`,
      ...chainData.limitations
    ];
    if (!available) limitations.push("Threat intelligence could not be checked; no clean-reputation conclusion can be drawn.");
    else if (indicators.length === 0) limitations.push("No matching wallet indicator was found in the available threat database. This does not establish that the wallet is safe.");
    const risk = riskFromIndicators(indicators);

    return {
      network_id: network.network_id,
      network_name: network.name,
      namespace: network.namespace,
      wallet_address: address,
      analyzed_at: new Date().toISOString(),
      account: chainData.account,
      activity: chainData.activity,
      tokens: chainData.tokens,
      threat_intelligence: { status: available ? "available" : "unavailable", matches: indicators },
      risk: {
        ...risk,
        recommendation: available ? risk.recommendation : "cannot_assess",
        basis: "Known threat indicators only; this is not a behavioral or transaction-history verdict."
      },
      limitations
    };
  });
}

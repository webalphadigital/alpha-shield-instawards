import { afterEach, describe, expect, it, vi } from "vitest";
import { configuredNetworks, getRpcEndpoint, loadV2Config } from "../src/v2/config.js";
import { getNetwork, isNetworkEnabled, listAvailableNetworks } from "../src/v2/networks/registry.js";
import { resolveAdapter } from "../src/v2/adapters/registry.js";
import { evmWallet, formatUnits, lookupIndicators, normalizeWalletAddress, solanaBalanceLamports } from "../src/v2/routes/wallets.js";

const base = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
const cfg = (o: Record<string, string> = {}) => loadV2Config({ ...base, ...o });

afterEach(() => vi.unstubAllGlobals());

describe("Celo Mainnet", () => {
  it("is registered with its own chain id and RPC variable", () => {
    expect(getNetwork("eip155:42220")).toMatchObject({ name: "Celo", reference: "42220", native_symbol: "CELO" });
    expect(getRpcEndpoint("eip155:42220", cfg({ EVM_RPC_URL_CELO: "https://celo.example" }))).toBe("https://celo.example");
    expect(() => getRpcEndpoint("eip155:42220", cfg({ EVM_RPC_URL_ETHEREUM: "https://eth.example" }))).toThrow();
  });

  it("is exposed only when EVM_RPC_URL_CELO is configured", () => {
    expect(configuredNetworks(cfg())).not.toContain("eip155:42220");
    const nets = listAvailableNetworks("production", configuredNetworks(cfg({ EVM_RPC_URL_CELO: "https://celo.example" })));
    expect(nets.map((n) => n.network_id)).toEqual(["solana:devnet", "eip155:42220"]);
    expect(resolveAdapter("eip155:42220", "production", ["eip155:42220"]).network.reference).toBe("42220");
  });
});

describe("Solana Mainnet release gate", () => {
  it("stays disabled unless ENABLE_SOLANA_MAINNET=true", () => {
    expect(isNetworkEnabled("solana:mainnet", "production", configuredNetworks(cfg()))).toBe(false);
    expect(isNetworkEnabled("solana:mainnet", "development", configuredNetworks(cfg()))).toBe(false);
    expect(isNetworkEnabled("solana:mainnet", "production", configuredNetworks(cfg({ ENABLE_SOLANA_MAINNET: "true" })))).toBe(true);
  });
});

describe("wallet analysis helpers", () => {
  it("formats base units without floating point loss", () => {
    expect(formatUnits(1_234_567_000_000_000_000n, 18)).toBe("1.234567");
    expect(formatUnits(0n, 18)).toBe("0");
    expect(formatUnits(1_500_000_000n, 9, 9)).toBe("1.5");
  });

  it("rejects addresses from another chain family", () => {
    const sol = "EyvqeDSh2Y4ZhobJY4bF8ueEZAjRx2V3r2GDf35ktPyo";
    const evm = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
    expect(() => normalizeWalletAddress(getNetwork("eip155:42220")!, sol)).toThrow(/Invalid Celo address/);
    expect(() => normalizeWalletAddress(getNetwork("solana:devnet")!, evm)).toThrow(/Invalid Solana Devnet public key/);
    expect(normalizeWalletAddress(getNetwork("eip155:1")!, evm)).toBe(evm.toLowerCase());
  });

  it("refuses data from an RPC that serves a different chain", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x1" }))));
    await expect(evmWallet(getNetwork("eip155:42220")!, "0x" + "1".repeat(40), "https://rpc.example", 1000))
      .rejects.toMatchObject({ statusCode: 503, code: "NETWORK_MISMATCH" });
  });

  it("fails with a clear error instead of inventing data when the RPC is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    await expect(evmWallet(getNetwork("eip155:8453")!, "0x" + "1".repeat(40), "https://rpc.example", 1000))
      .rejects.toMatchObject({ statusCode: 503, code: "RPC_UNAVAILABLE" });
  });

  it("reports balance, nonce and account type from the matching chain", async () => {
    const results: Record<string, string> = { eth_chainId: "0xa4ec", eth_getBalance: "0xde0b6b3a7640000", eth_getTransactionCount: "0x5", eth_getCode: "0x", eth_blockNumber: "0x10" };
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
      const { method } = JSON.parse(init.body); return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: results[method] }));
    }));
    const report = await evmWallet(getNetwork("eip155:42220")!, "0x" + "1".repeat(40), "https://rpc.example", 1000);
    expect(report.account).toMatchObject({ native_balance: "1", native_symbol: "CELO", nonce: 5, is_contract: false, block_reference: "16" });
    expect(report.activity.history_available).toBe(false);
  });

  it("treats an EIP-7702 delegated account as an EOA", async () => {
    const results: Record<string, string> = { eth_chainId: "0x1", eth_getBalance: "0x0", eth_getTransactionCount: "0x1", eth_getCode: "0xef0100" + "ab".repeat(20), eth_blockNumber: "0x1" };
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: results[JSON.parse(init.body).method] }))));
    const report = await evmWallet(getNetwork("eip155:1")!, "0x" + "1".repeat(40), "https://rpc.example", 1000);
    expect(report.account.is_contract).toBe(false);
    expect(report.limitations.join(" ")).toContain("EIP-7702");
  });
});

function fakeThreatClient() {
  const calls: Array<[string, unknown[]]> = [];
  const chain: Record<string, unknown> = {};
  for (const m of ["from", "select", "eq", "in", "or", "ilike"]) chain[m] = (...args: unknown[]) => { calls.push([m, args]); return chain; };
  chain.then = (resolve: (v: unknown) => unknown) => resolve({ data: [], error: null });
  return { client: chain as never, calls };
}

describe("network-scoped threat lookup", () => {
  it.each(["eip155:1", "eip155:8453", "eip155:42220"])("matches only %s indicators on EVM", async (networkId) => {
    const { client, calls } = fakeThreatClient();
    await lookupIndicators(client, networkId, "0x" + "a".repeat(40));
    expect(calls).toContainEqual(["eq", ["network_id", networkId]]);
    expect(calls.some(([m]) => m === "or")).toBe(false);
  });

  it("keeps legacy unscoped indicators for Solana only", async () => {
    const { client, calls } = fakeThreatClient();
    await lookupIndicators(client, "solana:devnet", "EyvqeDSh2Y4ZhobJY4bF8ueEZAjRx2V3r2GDf35ktPyo");
    expect(calls).toContainEqual(["or", ["network_id.eq.solana:devnet,network_id.is.null"]]);
  });
});

describe("Solana Mainnet stays off by default", () => {
  it.each(["development", "test", "production"] as const)("is not available in %s without the gate", (env) => {
    const config = cfg({ NODE_ENV: env });
    expect(config.ENABLE_SOLANA_MAINNET).toBe("false");
    expect(listAvailableNetworks(env, configuredNetworks(config)).map((n) => n.network_id)).not.toContain("solana:mainnet");
    expect(() => resolveAdapter("solana:mainnet", env, configuredNetworks(config))).toThrow();
  });
});

describe("advertised simulation is accurate", () => {
  it("labels EVM as an eth_call preview and Solana as a full RPC simulation", () => {
    const nets = listAvailableNetworks("production", configuredNetworks(cfg({ EVM_RPC_URL_CELO: "https://celo.example", ENABLE_SOLANA_MAINNET: "true" })));
    expect(Object.fromEntries(nets.map((n) => [n.network_id, n.capabilities.simulation_method]))).toEqual({
      "solana:devnet": "solana_simulate_transaction", "solana:mainnet": "solana_simulate_transaction", "eip155:42220": "evm_eth_call_preview"
    });
  });
});

describe("no signing or broadcasting anywhere", () => {
  it("source never calls signing or broadcast methods", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const forbidden = /eth_sendRawTransaction|eth_sendTransaction|eth_sign\b|personal_sign|sendRawTransaction|sendTransaction\(|sendAndConfirm|signTransaction|signAllTransactions|signMessage|\.sign\(/;
    const files: string[] = [];
    const walk = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) { if (f !== "node_modules") walk(p); } else if (/\.(ts|tsx)$/.test(f)) files.push(p); } };
    const skip = new Set(["node_modules", "unit", "tests", "dist", "dist-v2", ".next", "integration", "scripts"]);
    const walkAll = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) { if (!skip.has(f)) walkAll(p); } else if (/\.(ts|tsx|js|mjs)$/.test(f) && !/\.config\./.test(f)) files.push(p); } };
    walkAll(join(__dirname, "..")); walk(join(__dirname, "../../frontend/src"));
    const hits = files.filter((f) => forbidden.test(readFileSync(f, "utf8")));
    expect(files.length).toBeGreaterThan(20);
    expect(hits).toEqual([]);
  });
});

describe("confirmed Solana Mainnet balance conversion", () => {
  it("converts the raw getBalance lamports for 9WzD…AWWM exactly", () => {
    expect(formatUnits(9_300_003_431_671_003n, 9, 9)).toBe("9300003.431671003");
  });

  it("keeps lamports above Number.MAX_SAFE_INTEGER exact", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"jsonrpc":"2.0","result":{"context":{"apiVersion":"4.4.2","slot":475225424},"value":9300003431671003},"id":1}')));
    expect(await solanaBalanceLamports("https://rpc.example", "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM", 1000)).toBe(9_300_003_431_671_003n);
    expect(Number.isSafeInteger(9_300_003_431_671_003)).toBe(false);
  });
});

describe("read-only surface review", () => {
  const read = async (rel: string) => (await import("node:fs")).readFileSync(new URL(rel, import.meta.url), "utf8");
  const srcFiles = async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const out: string[] = [];
    const walk = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith(".ts")) out.push(readFileSync(p, "utf8")); } };
    walk(join(__dirname, "../src/v2"));
    return out.join("\n");
  };

  it("exposes only the reviewed HTTP routes", async () => {
    const { buildV2App } = await import("../src/v2/app.js");
    const { app, routes } = await buildV2App({ ...base, LOG_LEVEL: "fatal" } as NodeJS.ProcessEnv);
    await app.ready();
    await app.close();
    expect([...routes].sort()).toEqual([
      "GET /api/v2/analyses", "GET /api/v2/analyses/:analysisId", "GET /api/v2/networks", "GET /health",
      "POST /api/v2/analyses", "POST /api/v2/analyses/:analysisId/explanation", "POST /api/v2/threat-reports",
      "POST /api/v2/wallets/analyze", "POST /internal/threat-intelligence/sync/ofac"
    ]);
  });

  it("calls only read and simulation RPC methods", async () => {
    const src = await srcFiles();
    const solana = new Set([...src.matchAll(/connection\.([a-zA-Z]+)\(/g)].map((m) => m[1]));
    const evm = new Set([...src.matchAll(/evmRpc\([^"()]*"([a-zA-Z_]+)"/g)].map((m) => m[1]));
    const rawSolana = new Set([...src.matchAll(/jsonrpc: "2\.0", id: 1, method: "([a-zA-Z]+)"/g)].map((m) => m[1]));
    expect([...rawSolana]).toEqual(["getBalance"]);
    expect([...solana].sort()).toEqual(["getAccountInfo", "getAddressLookupTable", "getParsedTokenAccountsByOwner", "getSignatureStatuses", "getSignaturesForAddress", "simulateTransaction"]);
    expect([...evm].sort()).toEqual(["eth_blockNumber", "eth_call", "eth_chainId", "eth_estimateGas", "eth_getBalance", "eth_getCode", "eth_getTransactionCount"]);
    expect(src).not.toMatch(/\bKeypair\b|secretKey|fromSecretKey|sendAndConfirm|\.sign\(|serialize\(\{ requireAllSignatures/);
  });

  it("has no signing library or key material in config", async () => {
    const be = JSON.parse(await read("../package.json"));
    const fe = JSON.parse(await read("../../frontend/package.json"));
    const deps = [...Object.keys(be.dependencies), ...Object.keys(fe.dependencies)];
    expect(deps.filter((d) => /ethers|viem|web3$|web3-|@metamask|bip39|ed25519|tweetnacl|secp256k1|hdkey/.test(d))).toEqual([]);
    const { schemaKeys } = await import("../src/v2/config.js");
    expect(schemaKeys.filter((k) => /PRIVATE|MNEMONIC|SEED|SECRET_KEY|KEYPAIR|WALLET_KEY/.test(k))).toEqual([]);
  });
});

describe("browser wallet connectors are identity-only", () => {
  it("requests only account and chain identity from EVM and Solana wallets", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    let src = "";
    const walk = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f)) src += readFileSync(p, "utf8"); } };
    walk(join(__dirname, "../../frontend/src"));
    const evmMethods = new Set([...src.matchAll(/ethereum\.request\(\{ method: "([a-zA-Z_]+)"/g)].map((m) => m[1]));
    expect([...evmMethods].sort()).toEqual(["eth_chainId", "eth_requestAccounts"]);
    expect(src.match(/ethereum\.request\(/g)?.length).toBe(src.match(/ethereum\.request\(\{ method: "/g)?.length);
    const walletHooks = [...src.matchAll(/const \{([^}]+)\} = useWallet\(\)/g)].flatMap((m) => m[1].split(",").map((k) => k.trim()));
    expect(walletHooks.sort()).toEqual(["connected", "publicKey", "wallet"]);
  });
});

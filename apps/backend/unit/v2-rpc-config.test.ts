import { describe, expect, it } from "vitest";
import { getRpcEndpoint, loadV2Config } from "../src/v2/config.js";

function config(overrides: Record<string, string> = {}) {
  return loadV2Config({
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "anon-test",
    SUPABASE_SERVICE_ROLE_KEY: "service-test",
    ...overrides
  });
}

describe("v2 per-network RPC resolution", () => {
  it("uses the Solana devnet endpoint only for Solana Devnet", () => {
    const cfg = config({ SOLANA_RPC_URL_DEVNET: "https://solana-devnet.example" });
    expect(getRpcEndpoint("solana:devnet", cfg)).toBe("https://solana-devnet.example");
  });

  it("uses the Solana mainnet endpoint only for Solana Mainnet", () => {
    const cfg = config({ SOLANA_RPC_URL_MAINNET: "https://solana-mainnet.example" });
    expect(getRpcEndpoint("solana:mainnet", cfg)).toBe("https://solana-mainnet.example");
  });

  it("resolves Ethereum and Base independently", () => {
    const cfg = config({
      EVM_RPC_URL_ETHEREUM: "https://ethereum.example",
      EVM_RPC_URL_BASE: "https://base.example"
    });
    expect(getRpcEndpoint("eip155:1", cfg)).toBe("https://ethereum.example");
    expect(getRpcEndpoint("eip155:8453", cfg)).toBe("https://base.example");
  });

  it("fails closed when an EVM RPC endpoint is missing", () => {
    const cfg = config({ EVM_RPC_URL_ETHEREUM: "https://ethereum.example" });
    expect(() => getRpcEndpoint("eip155:8453", cfg)).toThrow(
      "No server-side RPC endpoint is configured for network 'eip155:8453'."
    );
  });

  it("does not reuse an RPC endpoint for an unsupported network", () => {
    const cfg = config({ EVM_RPC_URL_ETHEREUM: "https://ethereum.example" });
    expect(() => getRpcEndpoint("eip155:42161", cfg)).toThrow(
      "No server-side RPC endpoint is configured for network 'eip155:42161'."
    );
  });
});

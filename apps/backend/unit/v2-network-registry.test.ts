import { describe, expect, it } from "vitest";
import { isNetworkEnabled, listAvailableNetworks } from "../src/v2/networks/registry.js";

describe("v2 network registry", () => {
  it("exposes Solana Devnet only in non-production environments", () => {
    expect(isNetworkEnabled("solana:devnet", "development")).toBe(true);
    expect(isNetworkEnabled("solana:devnet", "test")).toBe(true);
    expect(isNetworkEnabled("solana:devnet", "production")).toBe(false);
  });

  it("does not expose EVM networks before server-side RPC endpoints are configured", () => {
    expect(isNetworkEnabled("eip155:1", "development")).toBe(false);
    expect(isNetworkEnabled("eip155:8453", "development")).toBe(false);
    expect(listAvailableNetworks("development").map((network) => network.network_id))
      .toEqual(["solana:devnet"]);
  });

  it("exposes simulation capability only for configured EVM networks", () => {
    const networks = listAvailableNetworks("development", ["eip155:1", "eip155:8453"]);
    const ethereum = networks.find((network) => network.network_id === "eip155:1");
    const base = networks.find((network) => network.network_id === "eip155:8453");
    expect(ethereum?.capabilities.transaction_analysis).toBe(true);
    expect(ethereum?.capabilities.simulation).toBe(true);
    expect(base?.capabilities.simulation).toBe(true);
    expect(ethereum?.capabilities.wallet_signing_handoff).toBe(false);
  });

  it("marks the development network as enabled in the API response", () => {
    const [devnet] = listAvailableNetworks("development");
    expect(devnet.enabled).toBe(true);
    expect(devnet.lifecycle).toBe("development");
    expect(devnet.capabilities.simulation).toBe(true);
  });
});

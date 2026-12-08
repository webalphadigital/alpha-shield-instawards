import { SolanaAdapter } from "./solana/adapter.js";
import { EvmAdapter } from "./evm/adapter.js";
import type { BlockchainAdapter } from "./adapter.js";
import { getNetwork, isNetworkEnabled } from "../networks/registry.js";

const EVM_NETWORKS: Record<string, { chainId: number; name: string }> = {
  "eip155:1": { chainId: 1, name: "Ethereum" },
  "eip155:8453": { chainId: 8453, name: "Base" },
  "eip155:42220": { chainId: 42220, name: "Celo" },
  "eip155:42161": { chainId: 42161, name: "Arbitrum One" },
  "eip155:10": { chainId: 10, name: "Optimism" },
  "eip155:137": { chainId: 137, name: "Polygon PoS" },
  "eip155:56": { chainId: 56, name: "BNB Smart Chain" }
};

export function resolveAdapter(
  networkId: string,
  environment: "development" | "test" | "production",
  configuredNetworks: readonly string[] = []
): BlockchainAdapter {
  const network = getNetwork(networkId);
  if (!network || !isNetworkEnabled(networkId, environment, configuredNetworks)) {
    throw new Error("Requested blockchain network is not enabled.");
  }

  if (networkId === "solana:devnet") return new SolanaAdapter("solana:devnet");
  if (networkId === "solana:mainnet") return new SolanaAdapter("solana:mainnet");

  const evm = EVM_NETWORKS[networkId];
  if (evm) return new EvmAdapter(networkId, evm.chainId, evm.name);

  throw new Error("No validated adapter is registered for this network.");
}

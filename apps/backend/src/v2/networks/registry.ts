export type NetworkLifecycle = "development" | "enabled" | "disabled";

/**
 * solana_simulate_transaction: the RPC node executes the full unsigned transaction (sigVerify off) and returns logs/errors.
 * evm_eth_call_preview: eth_call + eth_estimateGas run the top-level call against pending state; no state diff, token transfers or events.
 */
export type SimulationMethod = "solana_simulate_transaction" | "evm_eth_call_preview";

export interface NetworkDefinition {
  network_id: string;
  namespace: "solana" | "eip155";
  reference: string;
  name: string;
  native_symbol: string;
  lifecycle: NetworkLifecycle;
  enabled: boolean;
  capabilities: {
    transaction_analysis: boolean;
    simulation: boolean;
    wallet_signing_handoff: boolean;
    wallet_analysis?: boolean;
    /** How `simulation` is performed; absent when the network has no simulation. */
    simulation_method?: SimulationMethod;
  };
}

export const NETWORKS: readonly NetworkDefinition[] = [
  { network_id: "solana:devnet", namespace: "solana", reference: "devnet", name: "Solana Devnet", native_symbol: "SOL", lifecycle: "development", enabled: false, capabilities: { transaction_analysis: false, simulation: false, wallet_signing_handoff: false } },
  { network_id: "solana:mainnet", namespace: "solana", reference: "mainnet", name: "Solana Mainnet", native_symbol: "SOL", lifecycle: "disabled", enabled: false, capabilities: { transaction_analysis: false, simulation: false, wallet_signing_handoff: false } },
  { network_id: "eip155:1", namespace: "eip155", reference: "1", name: "Ethereum", native_symbol: "ETH", lifecycle: "enabled", enabled: true, capabilities: { transaction_analysis: true, simulation: false, wallet_signing_handoff: false } },
  { network_id: "eip155:8453", namespace: "eip155", reference: "8453", name: "Base", native_symbol: "ETH", lifecycle: "enabled", enabled: true, capabilities: { transaction_analysis: true, simulation: false, wallet_signing_handoff: false } },
  { network_id: "eip155:42220", namespace: "eip155", reference: "42220", name: "Celo", native_symbol: "CELO", lifecycle: "enabled", enabled: true, capabilities: { transaction_analysis: true, simulation: false, wallet_signing_handoff: false } },
  { network_id: "eip155:42161", namespace: "eip155", reference: "42161", name: "Arbitrum One", native_symbol: "ETH", lifecycle: "disabled", enabled: false, capabilities: { transaction_analysis: false, simulation: false, wallet_signing_handoff: false } },
  { network_id: "eip155:10", namespace: "eip155", reference: "10", name: "Optimism", native_symbol: "ETH", lifecycle: "disabled", enabled: false, capabilities: { transaction_analysis: false, simulation: false, wallet_signing_handoff: false } },
  { network_id: "eip155:137", namespace: "eip155", reference: "137", name: "Polygon PoS", native_symbol: "POL", lifecycle: "disabled", enabled: false, capabilities: { transaction_analysis: false, simulation: false, wallet_signing_handoff: false } },
  { network_id: "eip155:56", namespace: "eip155", reference: "56", name: "BNB Smart Chain", native_symbol: "BNB", lifecycle: "disabled", enabled: false, capabilities: { transaction_analysis: false, simulation: false, wallet_signing_handoff: false } }
] as const;

const NETWORK_INDEX = new Map(NETWORKS.map((network) => [network.network_id, network]));

export function getNetwork(networkId: string): NetworkDefinition | undefined {
  return NETWORK_INDEX.get(networkId);
}

/** A network is exposed only when its adapter exists and its server-side RPC is configured. */
export function isNetworkEnabled(
  networkId: string,
  environment: "development" | "test" | "production" = "production",
  configuredNetworks: readonly string[] = []
): boolean {
  const network = getNetwork(networkId);
  if (!network) return false;
  if (networkId === "solana:devnet") return environment !== "production" || configuredNetworks.includes(networkId);
  // Solana Mainnet ships disabled; it is exposed only when the server opens its release gate.
  if (networkId === "solana:mainnet") return configuredNetworks.includes(networkId);
  return network.enabled && configuredNetworks.includes(networkId);
}

export function listAvailableNetworks(
  environment: "development" | "test" | "production" = "production",
  configuredNetworks: readonly string[] = []
): NetworkDefinition[] {
  return NETWORKS.filter((network) => isNetworkEnabled(network.network_id, environment, configuredNetworks))
    .map((network) => ({
      ...network,
      enabled: true,
      lifecycle: network.network_id === "solana:devnet" ? "development" : "enabled",
      capabilities: {
        ...network.capabilities,
        transaction_analysis: true,
        simulation: true,
        simulation_method: network.namespace === "solana" ? "solana_simulate_transaction" : "evm_eth_call_preview",
        wallet_analysis: true
      }
    }));
}

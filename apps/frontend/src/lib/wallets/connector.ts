import type { V2Namespace } from "@/types/v2";

/**
 * Common wallet identity exposed to the application.
 * Concrete connectors remain chain-specific; the application never handles
 * private keys or seed phrases.
 */
export interface WalletSession {
  connector_id: string;
  namespace: V2Namespace;
  address: string;
  network_id: string;
}

/** Identity only: Alpha Shield never asks a connector to sign or broadcast. */
export interface WalletConnector {
  readonly id: string;
  readonly namespace: V2Namespace;
  connect(): Promise<WalletSession>;
  disconnect(): Promise<void>;
  getSession(): WalletSession | null;
}

export interface SolanaWalletConnector extends WalletConnector {
  readonly namespace: "solana";
}

export interface EvmUnsignedTransaction {
  chainId: number;
  from: string;
  to?: string;
  data?: string;
  value?: string;
  gas?: string;
  nonce?: number;
}

export interface EvmWalletConnector extends WalletConnector {
  readonly namespace: "eip155";
}

import type {
  NormalizedTransaction,
  SimulationEvidence,
  TransactionEnvelope
} from "../core/contracts.js";

export interface NetworkIdentity {
  network_id: string;
  namespace: string;
  reference: string;
}

export interface AdapterContext {
  /** Server-side allowlisted RPC endpoint. Never accept this from an API client. */
  rpc_endpoint: string;
  timeout_ms: number;
}

export interface TransactionStatus {
  status: "pending" | "confirmed" | "finalized" | "failed" | "unknown";
  confirmation: string | null;
  block_reference: string | null;
  error: string | null;
}

export interface BlockchainAdapter {
  readonly adapter_id: string;
  readonly adapter_version: string;
  readonly network: NetworkIdentity;

  validateEnvelope(envelope: TransactionEnvelope): void;

  parseUnsignedTransaction(
    envelope: TransactionEnvelope,
    context: AdapterContext
  ): Promise<NormalizedTransaction>;

  assertWalletAuthorization(
    transaction: NormalizedTransaction,
    walletAddress: string
  ): void;

  simulate(
    envelope: TransactionEnvelope,
    transaction: NormalizedTransaction,
    context: AdapterContext
  ): Promise<SimulationEvidence>;

  getTransactionStatus(
    transactionReference: string,
    context: AdapterContext
  ): Promise<TransactionStatus>;
}

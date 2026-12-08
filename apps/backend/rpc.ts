import { Connection, VersionedTransaction, ClusterUrl } from "@solana/web3.js";
import type { AppConfig } from "../../config.js";
import type { Network, SimulationResult } from "../../shared/types.js";
import { upstreamError } from "../../shared/errors.js";

export function rpcUrlFor(config: AppConfig, network: Network): string {
  if (network === "mainnet") return config.SOLANA_RPC_URL_MAINNET;
  return config.SOLANA_RPC_URL_DEVNET;
}

export async function simulateTransaction(
  config: AppConfig,
  network: Network,
  transactionBase64: string
): Promise<SimulationResult> {
  const startedAt = Date.now();
  const connection = new Connection(rpcUrlFor(config, network), {
    commitment: "confirmed",
    httpHeaders: { "Content-Type": "application/json" }
  });

  let transaction: VersionedTransaction;
  try {
    transaction = VersionedTransaction.deserialize(Uint8Array.from(Buffer.from(transactionBase64, "base64")));
  } catch {
    return {
      status: "error",
      error: { code: "MALFORMED_TRANSACTION", message: "Transaction could not be deserialized" },
      logs: [],
      compute_units_consumed: null,
      accounts_changed: null,
      duration_ms: Date.now() - startedAt
    };
  }

  try {
    const result = await Promise.race([
      connection.simulateTransaction(transaction, {
        sigVerify: false,
        replaceRecentBlockhash: true,
        commitment: "confirmed"
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("RPC simulation timeout")), config.SOLANA_RPC_TIMEOUT_MS)
      )
    ]);

    const value = result.value;
    const logs = value.logs ?? [];
    const error = value.err
      ? { code: "SIMULATION_FAILED", message: typeof value.err === "string" ? value.err : JSON.stringify(value.err) }
      : null;

    return {
      status: error ? "failed" : "success",
      error,
      logs,
      compute_units_consumed: value.unitsConsumed ?? null,
      accounts_changed: value.accounts?.map((account, index) => ({
        pubkey: transaction.message.getAccountKeys({ accountKeysFromLookups: transaction.meta?.loadedAddresses })
          .get(index)
          ?.toBase58() ?? `account_${index}`,
        reason: account.executable ? "executable_state" : "account_state"
      })) ?? null,
      duration_ms: Date.now() - startedAt
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown RPC failure";
    if (message.includes("timeout")) {
      return {
        status: "unavailable",
        error: { code: "RPC_TIMEOUT", message },
        logs: [],
        compute_units_consumed: null,
        accounts_changed: null,
        duration_ms: Date.now() - startedAt
      };
    }
    throw upstreamError("Solana RPC simulation failed", { message });
  }
}

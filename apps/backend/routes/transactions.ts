import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../../config.js";
import { Connection } from "@solana/web3.js";
import { rpcUrlFor } from "../../adapters/solana/rpc.js";
import { transactionStatusSchema } from "../schemas.js";
import { upstreamError } from "../../shared/errors.js";

export async function transactionRoutes(app: FastifyInstance, config: AppConfig): Promise<void> {
  app.post("/transactions/status", async (request) => {
    const input = transactionStatusSchema.parse(request.body);
    const connection = new Connection(rpcUrlFor(config, input.network), "confirmed");
    try {
      const status = await connection.getSignatureStatus(input.signature, { searchTransactionHistory: true });
      const value = status?.value?.[0] ?? null;
      return {
        signature: input.signature,
        network: input.network,
        status: value?.confirmationStatus ?? "not_found",
        confirmation: value?.confirmationStatus ?? null,
        slot: value?.slot ?? null,
        error: value?.err ?? null
      };
    } catch (error) {
      throw upstreamError("Unable to query transaction status", {
        message: error instanceof Error ? error.message : "unknown"
      });
    }
  });
}

import { z } from "zod";

export const networkSchema = z.enum(["mainnet", "devnet", "testnet"]);
export const publicKeySchema = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, "Invalid Solana public key");

export const registerWalletSchema = z.object({
  address: publicKeySchema,
  network: networkSchema,
  label: z.string().trim().max(100).optional()
});

export const analyzeSchema = z.object({
  network: networkSchema,
  wallet_address: publicKeySchema,
  transaction: z.string().min(1).max(200000)
});

export const simulationSchema = analyzeSchema;

export const transactionStatusSchema = z.object({
  network: networkSchema,
  signature: z.string().min(32).max(128)
});

export const threatReportSchema = z.object({
  indicator_type: z.enum(["wallet", "program", "domain", "token_mint", "url"]),
  value: z.string().trim().min(1).max(500),
  severity: z.enum(["info", "low", "medium", "high", "critical"]),
  confidence: z.number().min(0).max(1),
  source: z.string().trim().min(1).max(200),
  evidence: z.record(z.unknown()).optional()
});

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0)
});

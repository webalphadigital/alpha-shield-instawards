import { Connection, Keypair, PublicKey, SystemProgram, TransactionMessage, VersionedTransaction } from "@solana/web3.js";

const EVM_DEMO_RECIPIENT = "0x1111111111111111111111111111111111111111";
const EVM_DEMO_SPENDER = "0x2222222222222222222222222222222222222222";
const USDC: Record<number, string> = {
  1: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  8453: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
};

export type EvmExample = "transfer" | "unlimited_approval";

export function evmExample(kind: EvmExample, chainId: number, from: string): string {
  if (kind === "transfer") {
    return JSON.stringify({ chainId, from, to: EVM_DEMO_RECIPIENT, value: "0x38d7ea4c68000" }, null, 2);
  }
  const token = USDC[chainId] ?? USDC[1];
  const data = "0x095ea7b3" + EVM_DEMO_SPENDER.slice(2).padStart(64, "0") + "f".repeat(64);
  return JSON.stringify({ chainId, from, to: token, data }, null, 2);
}

export async function solanaDevnetTransferExample(from: string): Promise<string> {
  const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_DEVNET ?? "https://api.devnet.solana.com";
  const { blockhash } = await new Connection(endpoint, "confirmed").getLatestBlockhash();
  const payer = new PublicKey(from);
  const message = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: blockhash,
    instructions: [SystemProgram.transfer({ fromPubkey: payer, toPubkey: Keypair.generate().publicKey, lamports: 10_000_000 })]
  }).compileToV0Message();
  const bytes = new VersionedTransaction(message).serialize();
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

const EVM_ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function validateAddress(namespace: string, value: string): string | null {
  if (namespace === "eip155") return EVM_ADDRESS.test(value) ? null : "La dirección EVM debe tener el formato 0x seguido de 40 caracteres hexadecimales.";
  return SOLANA_ADDRESS.test(value) ? null : "La dirección de Solana no tiene un formato base58 válido.";
}

export function validatePayload(namespace: string, chainId: number | null, wallet: string, value: string): string | null {
  if (namespace === "eip155") {
    let parsed: unknown;
    try { parsed = JSON.parse(value); } catch { return "El payload EVM debe ser un objeto JSON válido."; }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "El payload EVM debe ser un objeto JSON.";
    const tx = parsed as Record<string, unknown>;
    if (chainId !== null && tx.chainId !== chainId) return "El chainId del payload no coincide con la red seleccionada.";
    if (typeof tx.from !== "string" || tx.from.toLowerCase() !== wallet.toLowerCase()) return "El campo 'from' del payload debe coincidir con la wallet firmante.";
    return null;
  }
  return /^[A-Za-z0-9+/]+={0,2}$/.test(value) ? null : "El payload de Solana debe estar en Base64.";
}

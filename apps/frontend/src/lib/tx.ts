import { VersionedTransaction } from "@solana/web3.js";
export const MAX_TX_BYTES = 65536; // MAX_TRANSACTION_BYTES por defecto del backend

/** Valida una transaccion Base64 sin firmar. Se envia al backend el mismo Base64 pegado (lo analizado = lo que se firma). */
export function parseUnsigned(b64: string): VersionedTransaction {
  const clean = b64.trim();
  if (!clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) throw new Error("La transacción no es Base64 válido.");
  const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  if (bytes.length > MAX_TX_BYTES) throw new Error(`La transacción supera ${MAX_TX_BYTES} bytes.`);
  let tx: VersionedTransaction;
  try { tx = VersionedTransaction.deserialize(bytes); } catch { throw new Error("No se pudo leer como transacción de Solana."); }
  if (tx.signatures.some((s) => s.some((b) => b !== 0))) throw new Error("La transacción ya contiene firmas; debe estar sin firmar.");
  return tx;
}

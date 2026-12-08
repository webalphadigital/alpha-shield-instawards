import { describe, expect, it } from "vitest";
import {
  Keypair,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction
} from "@solana/web3.js";
import { SolanaAdapter } from "../src/v2/adapters/solana/adapter.js";

const context = {
  rpc_endpoint: "https://api.devnet.solana.com",
  timeout_ms: 1000
};

function unsignedTransfer() {
  const payer = Keypair.generate();
  const recipient = Keypair.generate().publicKey;
  const message = new TransactionMessage({
    payerKey: payer.publicKey,
    recentBlockhash: Keypair.generate().publicKey.toBase58(),
    instructions: [SystemProgram.transfer({
      fromPubkey: payer.publicKey,
      toPubkey: recipient,
      lamports: 1234
    })]
  }).compileToV0Message();
  const transaction = new VersionedTransaction(message);
  return {
    payer: payer.publicKey.toBase58(),
    payerKeypair: payer,
    encoded: Buffer.from(transaction.serialize()).toString("base64")
  };
}

describe("SolanaAdapter v2", () => {
  it("normalizes an unsigned native SOL transfer", async () => {
    const fixture = unsignedTransfer();
    const adapter = new SolanaAdapter("solana:devnet");
    const envelope = {
      network_id: "solana:devnet",
      wallet_address: fixture.payer,
      payload: {
        format: "solana-versioned-transaction-base64",
        unsigned: fixture.encoded
      }
    };
    const parsed = await adapter.parseUnsignedTransaction(envelope, context);
    expect(parsed.operations).toHaveLength(1);
    expect(parsed.operations[0].kind).toBe("native_transfer");
    expect(parsed.operations[0].amount).toBe("1234");
    expect(parsed.unknown_operation_count).toBe(0);
    expect(parsed.transaction_fingerprint).toHaveLength(64);
  });

  it("rejects a transaction for a different network", () => {
    const fixture = unsignedTransfer();
    const adapter = new SolanaAdapter("solana:devnet");
    expect(() => adapter.validateEnvelope({
      network_id: "solana:mainnet",
      wallet_address: fixture.payer,
      payload: {
        format: "solana-versioned-transaction-base64",
        unsigned: fixture.encoded
      }
    })).toThrow(/network/);
  });

  it("rejects signed transaction payloads", async () => {
    const fixture = unsignedTransfer();
    const transaction = VersionedTransaction.deserialize(Buffer.from(fixture.encoded, "base64"));
    transaction.sign([fixture.payerKeypair]);
    const signed = Buffer.from(transaction.serialize()).toString("base64");
    const adapter = new SolanaAdapter("solana:devnet");
    await expect(adapter.parseUnsignedTransaction({
      network_id: "solana:devnet",
      wallet_address: fixture.payer,
      payload: {
        format: "solana-versioned-transaction-base64",
        unsigned: signed
      }
    }, context)).rejects.toThrow(/unsigned transactions only/);
  });

  it("rejects non-canonical Base64", () => {
    const adapter = new SolanaAdapter("solana:devnet");
    expect(() => adapter.validateEnvelope({
      network_id: "solana:devnet",
      wallet_address: Keypair.generate().publicKey.toBase58(),
      payload: { format: "solana-versioned-transaction-base64", unsigned: "not base64!" }
    })).toThrow(/Base64/);
  });
});

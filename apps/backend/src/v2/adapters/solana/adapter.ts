import { createHash } from "node:crypto";
import { Connection, PublicKey, VersionedTransaction } from "@solana/web3.js";
import type {
  NormalizedOperation,
  NormalizedTransaction,
  SimulationEvidence,
  TransactionEnvelope
} from "../../core/contracts.js";
import type { AdapterContext, BlockchainAdapter, TransactionStatus } from "../adapter.js";

const SYSTEM_PROGRAM = "11111111111111111111111111111111";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const COMPUTE_BUDGET_PROGRAM = "ComputeBudget111111111111111111111111111111";
const ASSOCIATED_TOKEN_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
const KNOWN_PROGRAMS = new Set([
  SYSTEM_PROGRAM, TOKEN_PROGRAM, TOKEN_2022_PROGRAM,
  COMPUTE_BUDGET_PROGRAM, ASSOCIATED_TOKEN_PROGRAM
]);
const MAX_TRANSACTION_BYTES = 65_536;

function decodeBase64(value: string): Uint8Array {
  if (!value || value.length > Math.ceil(MAX_TRANSACTION_BYTES * 4 / 3) + 8) {
    throw new Error("Transaction payload is empty or exceeds the maximum size.");
  }
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error("Transaction payload is not canonical Base64.");
  }
  const buffer = Buffer.from(value, "base64");
  if (buffer.length === 0 || buffer.length > MAX_TRANSACTION_BYTES || buffer.toString("base64") !== value) {
    throw new Error("Transaction payload is empty, oversized or invalid Base64.");
  }
  return Uint8Array.from(buffer);
}

function safePublicKey(value: string): boolean {
  try { new PublicKey(value); return true; } catch { return false; }
}

function u64LE(data: Uint8Array, offset: number): string | null {
  if (data.length < offset + 8) return null;
  let value = 0n;
  for (let i = 0; i < 8; i += 1) value |= BigInt(data[offset + i]) << BigInt(8 * i);
  return value.toString();
}

function allZero(bytes: Uint8Array): boolean {
  return bytes.every((value) => value === 0);
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("RPC request timed out.")), timeoutMs);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error: unknown) => { clearTimeout(timer); reject(error); }
    );
  });
}

export class SolanaAdapter implements BlockchainAdapter {
  readonly adapter_id = "solana";
  readonly adapter_version = "2.0.1";
  readonly network;

  constructor(networkId: "solana:devnet" | "solana:mainnet") {
    this.network = networkId === "solana:devnet"
      ? { network_id: networkId, namespace: "solana", reference: "devnet" }
      : { network_id: networkId, namespace: "solana", reference: "mainnet" };
  }

  validateEnvelope(envelope: TransactionEnvelope): void {
    if (envelope.network_id !== this.network.network_id) {
      throw new Error("Transaction network does not match the selected Solana adapter.");
    }
    if (!safePublicKey(envelope.wallet_address)) {
      throw new Error("wallet_address is not a valid Solana public key.");
    }
    if (envelope.payload.format !== "solana-versioned-transaction-base64") {
      throw new Error("Unsupported Solana transaction payload format.");
    }
    decodeBase64(envelope.payload.unsigned);
  }

  async parseUnsignedTransaction(
    envelope: TransactionEnvelope,
    context: AdapterContext
  ): Promise<NormalizedTransaction> {
    this.validateEnvelope(envelope);
    const bytes = decodeBase64(envelope.payload.unsigned);
    let transaction: VersionedTransaction;
    try {
      transaction = VersionedTransaction.deserialize(bytes);
    } catch {
      throw new Error("Solana transaction is malformed or uses an unsupported message format.");
    }

    if (transaction.signatures.some((signature) => !allZero(signature))) {
      throw new Error("Alpha Shield v2 accepts unsigned transactions only; partially or fully signed payloads are rejected.");
    }

    const message = transaction.message;
    const lookupTables = message.addressTableLookups ?? [];
    const lookupCount = lookupTables.length;
    const loadedWritable: PublicKey[] = [];
    const loadedReadonly: PublicKey[] = [];

    if (lookupCount > 0) {
      const connection = new Connection(context.rpc_endpoint, { commitment: "confirmed" });
      for (const lookup of lookupTables) {
        const response = await withTimeout(
          connection.getAddressLookupTable(lookup.accountKey),
          context.timeout_ms
        );
        const table = response.value;
        if (!table) {
          throw new Error(`Address Lookup Table ${lookup.accountKey.toBase58()} could not be resolved from the selected Solana RPC.`);
        }
        for (const addressIndex of lookup.writableIndexes) {
          const address = table.state.addresses[addressIndex];
          if (!address) throw new Error("Address Lookup Table contains an invalid writable index.");
          loadedWritable.push(address);
        }
        for (const addressIndex of lookup.readonlyIndexes) {
          const address = table.state.addresses[addressIndex];
          if (!address) throw new Error("Address Lookup Table contains an invalid readonly index.");
          loadedReadonly.push(address);
        }
      }
    }

    // Solana v0 message account indexes are ordered as static keys, all loaded
    // writable addresses, then all loaded readonly addresses.
    const accountKeys = [
      ...message.staticAccountKeys,
      ...loadedWritable,
      ...loadedReadonly
    ].map((key) => key.toBase58());
    const requiredSigners = message.staticAccountKeys
      .slice(0, message.header.numRequiredSignatures)
      .map((key) => key.toBase58());
    if (!requiredSigners.includes(envelope.wallet_address)) {
      throw new Error("wallet_address must be a required signer of the supplied transaction.");
    }

    const operations: NormalizedOperation[] = [];
    const involved = new Set<string>(accountKeys);
    let unknownOperationCount = 0;

    for (let index = 0; index < message.compiledInstructions.length; index += 1) {
      const instruction = message.compiledInstructions[index];
      const programId = accountKeys[instruction.programIdIndex];
      const accountIndexes = instruction.accountKeyIndexes;
      const accounts = accountIndexes.map((accountIndex) => accountKeys[accountIndex]).filter((value): value is string => Boolean(value));
      const data = instruction.data;
      accounts.forEach((address) => involved.add(address));

      let operation: NormalizedOperation | undefined;

      if (!programId || !KNOWN_PROGRAMS.has(programId)) {
        operation = {
          kind: "unknown", index, contract_or_program: programId,
          decoded: false, metadata: { account_indexes: accountIndexes, data_length: data.length }
        };
      } else if (programId === SYSTEM_PROGRAM && data.length >= 12 && accounts.length >= 2) {
        const discriminator = Buffer.from(data).readUInt32LE(0);
        if (discriminator === 2) {
          operation = {
            kind: "native_transfer", index, asset_id: "solana:native:SOL",
            amount: u64LE(data, 4) ?? undefined, from: accounts[0], to: accounts[1],
            contract_or_program: programId, method_or_instruction: "SystemProgram.transfer",
            decoded: true, metadata: { unit: "lamports" }
          };
        }
      } else if ((programId === TOKEN_PROGRAM || programId === TOKEN_2022_PROGRAM) && data.length >= 1) {
        const discriminator = data[0];
        if (discriminator === 3 && data.length === 9 && accounts.length >= 3) {
          operation = {
            kind: "token_transfer", index, amount: u64LE(data, 1) ?? undefined,
            from: accounts[0], to: accounts[1], contract_or_program: programId,
            method_or_instruction: "TokenInstruction.Transfer", decoded: true,
            metadata: { authority: accounts[2], amount_unit: "token_base_units", mint: null }
          };
        } else if (discriminator === 12 && data.length === 10 && accounts.length >= 4) {
          operation = {
            kind: "token_transfer", index, asset_id: accounts[1],
            amount: u64LE(data, 1) ?? undefined, from: accounts[0], to: accounts[2],
            contract_or_program: programId, method_or_instruction: "TokenInstruction.TransferChecked",
            decoded: true,
            metadata: { authority: accounts[3], amount_unit: "token_base_units", decimals: data[9] }
          };
        } else if (discriminator === 6 && data.length >= 6 && accounts.length >= 2) {
          const option = Buffer.from(data).readUInt32LE(2);
          const newAuthority = option === 0
            ? null
            : option === 1 && data.length >= 38
              ? new PublicKey(data.slice(6, 38)).toBase58()
              : undefined;
          const decoded = option === 0 || (option === 1 && newAuthority !== undefined);
          operation = {
            kind: "authority_change", index, from: accounts[1],
            to: newAuthority ?? undefined, contract_or_program: programId,
            method_or_instruction: "TokenInstruction.SetAuthority",
            decoded,
            metadata: {
              account: accounts[0],
              current_authority: accounts[1],
              new_authority: newAuthority ?? null,
              authority_type: data[1],
              option_valid: decoded
            }
          };
        }
      } else if (programId === COMPUTE_BUDGET_PROGRAM && data.length >= 5) {
        const discriminator = data[0];
        if (discriminator === 2 && data.length === 5) {
          operation = {
            kind: "program_call", index, contract_or_program: programId,
            method_or_instruction: "ComputeBudget.setComputeUnitLimit",
            decoded: true, metadata: { units: Buffer.from(data).readUInt32LE(1) }
          };
        } else if (discriminator === 3 && data.length === 9) {
          operation = {
            kind: "program_call", index, contract_or_program: programId,
            method_or_instruction: "ComputeBudget.setComputeUnitPrice",
            decoded: true, metadata: { micro_lamports: u64LE(data, 1) }
          };
        }
      }

      if (!operation) {
        unknownOperationCount += 1;
        operation = {
          kind: "unknown", index, contract_or_program: programId,
          decoded: false,
          metadata: {
            known_program: Boolean(programId && KNOWN_PROGRAMS.has(programId)),
            account_indexes: accountIndexes,
            data_length: data.length
          }
        };
      } else if (!operation.decoded) {
        unknownOperationCount += 1;
      }
      operations.push(operation);
    }

    return {
      network_id: this.network.network_id,
      adapter_id: this.adapter_id,
      adapter_version: this.adapter_version,
      transaction_fingerprint: createHash("sha256").update(bytes).digest("hex"),
      wallet_address: envelope.wallet_address,
      required_signers: requiredSigners,
      operations,
      involved_addresses: [...involved],
      unknown_operation_count: unknownOperationCount,
      metadata: {
        message_version: message.version,
        instruction_count: message.compiledInstructions.length,
        address_lookup_table_count: lookupCount,
        address_lookup_tables_resolved: true,
        address_lookup_tables: lookupTables.map((lookup) => lookup.accountKey.toBase58())
      }
    };
  }

  assertWalletAuthorization(transaction: NormalizedTransaction, walletAddress: string): void {
    if (
      transaction.network_id !== this.network.network_id ||
      transaction.wallet_address !== walletAddress ||
      !transaction.required_signers.includes(walletAddress)
    ) {
      throw new Error("Connected wallet or network does not match the analyzed transaction.");
    }
  }

  async simulate(
    envelope: TransactionEnvelope,
    transaction: NormalizedTransaction,
    context: AdapterContext
  ): Promise<SimulationEvidence> {
    const started = Date.now();
    const limitations = [
      "Simulation reflects the RPC state at analysis time and may differ from execution-time state.",
      "A successful simulation does not guarantee that the transaction is safe."
    ];
    try {
      this.validateEnvelope(envelope);
      if (transaction.transaction_fingerprint !== createHash("sha256").update(decodeBase64(envelope.payload.unsigned)).digest("hex")) {
        throw new Error("Transaction fingerprint mismatch; refusing to simulate a different payload.");
      }
      const parsed = VersionedTransaction.deserialize(decodeBase64(envelope.payload.unsigned));
      const connection = new Connection(context.rpc_endpoint, { commitment: "confirmed" });
      const result = await withTimeout(
        connection.simulateTransaction(parsed, {
          sigVerify: false,
          replaceRecentBlockhash: true,
          commitment: "confirmed"
        }),
        context.timeout_ms
      );
      return {
        status: result.value.err ? "failed" : "success",
        provider: "configured-solana-rpc",
        duration_ms: Date.now() - started,
        error_code: result.value.err ? "SIMULATION_FAILED" : null,
        error_message: result.value.err ? JSON.stringify(result.value.err) : null,
        logs: result.value.logs ?? [],
        state_changes: null,
        limitations
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown simulation error.";
      return {
        status: "unavailable",
        provider: "configured-solana-rpc",
        duration_ms: Date.now() - started,
        error_code: message.includes("fingerprint") ? "FINGERPRINT_MISMATCH" : "SIMULATION_UNAVAILABLE",
        error_message: message,
        logs: [],
        state_changes: null,
        limitations
      };
    }
  }

  async getTransactionStatus(
    transactionReference: string,
    context: AdapterContext
  ): Promise<TransactionStatus> {
    const connection = new Connection(context.rpc_endpoint, { commitment: "confirmed" });
    const response = await withTimeout(
      connection.getSignatureStatuses([transactionReference], { searchTransactionHistory: true }),
      context.timeout_ms
    );
    const status = response.value[0];
    if (!status) return { status: "unknown", confirmation: null, block_reference: null, error: null };
    if (status.err) {
      return {
        status: "failed",
        confirmation: status.confirmationStatus ?? null,
        block_reference: status.slot.toString(),
        error: JSON.stringify(status.err)
      };
    }
    const confirmation = status.confirmationStatus ?? null;
    return {
      status: confirmation === "finalized" ? "finalized" : confirmation === "confirmed" ? "confirmed" : "pending",
      confirmation,
      block_reference: status.slot.toString(),
      error: null
    };
  }
}

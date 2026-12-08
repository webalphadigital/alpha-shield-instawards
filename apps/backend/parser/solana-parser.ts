import { VersionedTransaction, PublicKey } from "@solana/web3.js";
import { badRequest } from "../../shared/errors.js";
import type {
  Network,
  ParsedAuthorityChange,
  ParsedInstruction,
  ParsedTransaction,
  ParsedTransfer
} from "../../shared/types.js";

const SYSTEM_PROGRAM = "11111111111111111111111111111111";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const ASSOCIATED_TOKEN_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
const COMPUTE_BUDGET_PROGRAM = "ComputeBudget111111111111111111111111111111";

const KNOWN_PROGRAMS: Record<string, string> = {
  [SYSTEM_PROGRAM]: "System Program",
  [TOKEN_PROGRAM]: "SPL Token Program",
  [TOKEN_2022_PROGRAM]: "SPL Token 2022 Program",
  [ASSOCIATED_TOKEN_PROGRAM]: "Associated Token Account Program",
  [COMPUTE_BUDGET_PROGRAM]: "Compute Budget Program"
};

export function decodeBase64Transaction(input: string, maxBytes: number): VersionedTransaction {
  if (typeof input !== "string" || input.length === 0) {
    throw badRequest("transaction must be a non-empty Base64 string");
  }
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(Buffer.from(input, "base64"));
  } catch {
    throw badRequest("transaction is not valid Base64");
  }
  if (bytes.byteLength === 0) {
    throw badRequest("transaction decoding produced no bytes");
  }
  if (bytes.byteLength > maxBytes) {
    throw badRequest(`transaction exceeds maximum size of ${maxBytes} bytes`);
  }
  try {
    return VersionedTransaction.deserialize(bytes);
  } catch {
    throw badRequest("transaction is malformed or unsupported");
  }
}

function isValidPublicKey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}

export function parseTransaction(
  transactionBase64: string,
  network: Network,
  maxBytes: number
): ParsedTransaction {
  const transaction = decodeBase64Transaction(transactionBase64, maxBytes);
  const message = transaction.message;
  const accountKeys = message.getAccountKeys({ accountKeysFromLookups: transaction.meta?.loadedAddresses });

  const accounts = accountKeys.staticAccountKeys.map((key) => key.toBase58());
  const addressLookupTables = (message.addressTableLookups ?? []).map((lookup) => lookup.accountKey.toBase58());

  const instructions: ParsedInstruction[] = message.compiledInstructions.map((instruction, index) => {
    const programId = accountKeys.getAccountKey(instruction.programIdIndex).toBase58();
    const instructionAccounts = instruction.accountKeyIndexes.map((index) =>
      accountKeys.getAccountKey(index).toBase58()
    );
    const dataBase64 = Buffer.from(instruction.data).toString("base64");
    const knownProgram = Boolean(KNOWN_PROGRAMS[programId]);
    let classification: ParsedInstruction["classification"] = knownProgram ? "known_other" : "unknown";
    let decoded: Record<string, unknown> | null = null;

    if (programId === SYSTEM_PROGRAM && instructionAccounts.length >= 2) {
      const discriminator = instruction.data[0];
      if (discriminator === 2) {
        classification = "transfer_sol";
        const lamports = instruction.data.readBigUInt64LE(1);
        decoded = { instruction: "system_transfer", lamports: lamports.toString() };
      }
    }

    if ((programId === TOKEN_PROGRAM || programId === TOKEN_2022_PROGRAM) && instructionAccounts.length >= 2) {
      const discriminator = instruction.data[0];
      if (discriminator === 3) {
        classification = "transfer_spl_token";
        decoded = { instruction: "token_transfer", amount_bytes: Buffer.from(instruction.data.slice(1, 9)).toString("hex") };
      } else if (discriminator === 12) {
        classification = "transfer_spl_token";
        decoded = { instruction: "token_transfer_checked" };
      } else if (discriminator === 6) {
        classification = "authority_change";
        decoded = { instruction: "token_set_authority", authority_type: instruction.data[1] };
      }
    }

    return {
      index,
      program_id: programId,
      known_program: knownProgram,
      program_name: KNOWN_PROGRAMS[programId] ?? null,
      decoded,
      accounts: instructionAccounts,
      data_base64: dataBase64,
      classification
    };
  });

  const transfers: ParsedTransfer[] = [];
  const authorityChanges: ParsedAuthorityChange[] = [];

  for (const instruction of instructions) {
    if (instruction.classification === "transfer_sol" && instruction.decoded) {
      transfers.push({
        type: "sol",
        from: instruction.accounts[0],
        to: instruction.accounts[1],
        amount: String(instruction.decoded.lamports)
      });
    }
    if (instruction.classification === "transfer_spl_token") {
      transfers.push({
        type: "spl_token",
        from: instruction.accounts[0],
        to: instruction.accounts[1],
        amount: "undetermined_without_full_decoder",
        mint: instruction.accounts[2]
      });
    }
    if (instruction.classification === "authority_change") {
      authorityChanges.push({
        account: instruction.accounts[0],
        authority_type: String(instruction.decoded?.authority_type ?? "unknown"),
        current_authority: instruction.accounts[1] ?? "unknown",
        new_authority: instruction.accounts[2] ?? "unknown"
      });
    }
  }

  const invalidAccounts = [...accounts, ...addressLookupTables].filter((value) => !isValidPublicKey(value));
  if (invalidAccounts.length > 0) {
    throw badRequest("transaction contains invalid public keys");
  }

  return {
    network,
    signers: message.staticAccountKeys
      .slice(0, message.header.numRequiredSignatures)
      .map((key) => key.toBase58()),
    fee_payer: accounts[0] ?? null,
    accounts,
    programs: [...new Set(instructions.map((instruction) => instruction.program_id))],
    instructions,
    transfers,
    authority_changes: authorityChanges,
    address_lookup_tables: [...new Set(addressLookupTables)],
    unknown_instruction_count: instructions.filter((instruction) => instruction.classification === "unknown").length,
    raw_message: {
      version: message.version,
      num_required_signatures: message.header.numRequiredSignatures,
      instruction_count: instructions.length
    }
  };
}

export function assertRequestedWalletIsSigner(parsed: ParsedTransaction, walletAddress: string): void {
  if (!parsed.signers.includes(walletAddress)) {
    throw badRequest("wallet_address must be a required signer of the supplied transaction");
  }
}

export { KNOWN_PROGRAMS, SYSTEM_PROGRAM, TOKEN_PROGRAM, TOKEN_2022_PROGRAM };

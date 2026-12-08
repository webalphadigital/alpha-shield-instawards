import { createHash } from "node:crypto";
import type {
  NormalizedOperation,
  NormalizedTransaction,
  SimulationEvidence,
  TransactionEnvelope
} from "../../core/contracts.js";
import type { AdapterContext, BlockchainAdapter, TransactionStatus } from "../adapter.js";

const ADDRESS = /^0x[a-fA-F0-9]{40}$/;
const DATA = /^0x(?:[a-fA-F0-9]{2})*$/;
const ALLOWED_FIELDS = new Set([
  "chainId", "from", "to", "data", "value", "gas", "nonce",
  "gasPrice", "maxFeePerGas", "maxPriorityFeePerGas", "type"
]);

interface EvmTransactionRequest {
  chainId: number;
  from: string;
  to?: string;
  data?: string;
  value?: string;
  gas?: string;
  nonce?: number;
  gasPrice?: string;
  maxFeePerGas?: string;
  maxPriorityFeePerGas?: string;
  type?: number;
}

function parseQuantity(value: unknown, field: string): bigint {
  if (typeof value !== "string" || !/^(?:0x[0-9a-fA-F]+|[0-9]+)$/.test(value)) {
    throw new Error(`EVM transaction field '${field}' must be a decimal or hex quantity string.`);
  }
  try {
    return BigInt(value);
  } catch {
    throw new Error(`EVM transaction field '${field}' is invalid.`);
  }
}

function parseRequest(envelope: TransactionEnvelope, expectedChainId: number): EvmTransactionRequest {
  if (envelope.payload.format !== "eip155-transaction-json") {
    throw new Error("Unsupported EVM transaction payload format.");
  }

  let raw: unknown;
  try {
    raw = JSON.parse(envelope.payload.unsigned);
  } catch {
    throw new Error("EVM transaction payload must be valid JSON.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("EVM transaction payload must be a JSON object.");
  }

  const input = raw as Record<string, unknown>;
  const unknownFields = Object.keys(input).filter((key) => !ALLOWED_FIELDS.has(key));
  if (unknownFields.length > 0) {
    throw new Error(`Unsupported EVM transaction fields: ${unknownFields.join(", ")}.`);
  }

  if (input.chainId !== expectedChainId) {
    throw new Error("EVM transaction chainId does not match the selected network.");
  }
  if (typeof input.from !== "string" || !ADDRESS.test(input.from)) {
    throw new Error("EVM transaction 'from' must be a valid 20-byte address.");
  }
  if (input.to !== undefined && (typeof input.to !== "string" || !ADDRESS.test(input.to))) {
    throw new Error("EVM transaction 'to' must be a valid 20-byte address when supplied.");
  }
  if (input.data !== undefined && (typeof input.data !== "string" || !DATA.test(input.data))) {
    throw new Error("EVM transaction calldata must be a 0x-prefixed even-length hex string.");
  }
  if (input.nonce !== undefined && (!Number.isSafeInteger(input.nonce) || Number(input.nonce) < 0)) {
    throw new Error("EVM transaction nonce must be a non-negative safe integer.");
  }
  if (input.type !== undefined && (!Number.isSafeInteger(input.type) || Number(input.type) < 0)) {
    throw new Error("EVM transaction type must be a non-negative safe integer.");
  }

  for (const field of ["value", "gas", "gasPrice", "maxFeePerGas", "maxPriorityFeePerGas"] as const) {
    if (input[field] !== undefined) parseQuantity(input[field], field);
  }

  return {
    chainId: expectedChainId,
    from: input.from.toLowerCase(),
    to: typeof input.to === "string" ? input.to.toLowerCase() : undefined,
    data: typeof input.data === "string" ? input.data.toLowerCase() : "0x",
    value: typeof input.value === "string" ? parseQuantity(input.value, "value").toString() : "0",
    gas: typeof input.gas === "string" ? parseQuantity(input.gas, "gas").toString() : undefined,
    nonce: input.nonce as number | undefined,
    gasPrice: input.gasPrice as string | undefined,
    maxFeePerGas: input.maxFeePerGas as string | undefined,
    maxPriorityFeePerGas: input.maxPriorityFeePerGas as string | undefined,
    type: input.type as number | undefined
  };
}

function word(data: string, index: number): string {
  const start = 10 + index * 64;
  const result = data.slice(start, start + 64);
  if (result.length !== 64) throw new Error("EVM calldata is truncated.");
  return result;
}

function decodeAddressWord(value: string): string {
  if (!/^0{24}[a-fA-F0-9]{40}$/.test(value)) {
    throw new Error("EVM ABI address argument is not canonically encoded.");
  }
  return `0x${value.slice(24).toLowerCase()}`;
}

function decodeUintWord(value: string): string {
  return BigInt(`0x${value}`).toString();
}

class EvmRpcError extends Error {
  constructor(message: string, readonly rpcCode: number | null = null) {
    super(message);
    this.name = "EvmRpcError";
  }
}

export async function evmRpc(
  endpoint: string,
  timeoutMs: number,
  method: string,
  params: unknown[]
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`EVM RPC returned HTTP ${response.status}.`);
    const body = await response.json() as {
      result?: unknown;
      error?: { code?: number; message?: string };
    };
    if (body.error) {
      throw new EvmRpcError(
        (body.error.message ?? "EVM RPC execution failed.").slice(0, 500),
        typeof body.error.code === "number" ? body.error.code : null
      );
    }
    if (!("result" in body)) throw new Error("EVM RPC response did not contain a result.");
    return body.result;
  } finally {
    clearTimeout(timeout);
  }
}

export class EvmAdapter implements BlockchainAdapter {
  readonly adapter_id = "eip155";
  readonly adapter_version = "2.0.0";
  readonly network;

  constructor(networkId: string, chainId: number, name: string) {
    this.network = {
      network_id: networkId,
      namespace: "eip155",
      reference: String(chainId),
      name
    };
  }

  validateEnvelope(envelope: TransactionEnvelope): void {
    if (envelope.network_id !== this.network.network_id) {
      throw new Error("Transaction network does not match the selected EVM adapter.");
    }
    if (!ADDRESS.test(envelope.wallet_address)) {
      throw new Error("wallet_address is not a valid EVM address.");
    }
    const expectedChainId = Number(this.network.reference);
    const parsed = parseRequest(envelope, expectedChainId);
    if (parsed.from !== envelope.wallet_address.toLowerCase()) {
      throw new Error("EVM transaction 'from' must match the connected wallet.");
    }
  }

  async parseUnsignedTransaction(
    envelope: TransactionEnvelope,
    _context: AdapterContext
  ): Promise<NormalizedTransaction> {
    this.validateEnvelope(envelope);
    const request = parseRequest(envelope, Number(this.network.reference));
    const operations: NormalizedOperation[] = [];
    const involved = new Set<string>([request.from]);
    if (request.to) involved.add(request.to);
    let unknownOperationCount = 0;
    const data = request.data ?? "0x";

    if (request.to && BigInt(request.value ?? "0") > 0n) {
      operations.push({
        kind: "native_transfer",
        index: operations.length,
        asset_id: `eip155:${request.chainId}:native`,
        amount: request.value,
        from: request.from,
        to: request.to,
        decoded: true,
        metadata: { unit: "wei", payable_call: data !== "0x" }
      });
    }

    if (!request.to) {
      unknownOperationCount += 1;
      operations.push({
        kind: "deployment",
        index: operations.length,
        from: request.from,
        decoded: false,
        metadata: { data_length_bytes: Math.max(0, (data.length - 2) / 2) }
      });
    } else if (data === "0x" || data.length === 2) {
      if (operations.length === 0) {
        operations.push({
          kind: "native_transfer",
          index: 0,
          asset_id: `eip155:${request.chainId}:native`,
          amount: request.value ?? "0",
          from: request.from,
          to: request.to,
          decoded: true,
          metadata: { unit: "wei" }
        });
      }
    } else {
      const selector = data.slice(2, 10);
      if (selector === "a9059cbb" && data.length === 138) {
        const recipient = decodeAddressWord(word(data, 0));
        const amount = decodeUintWord(word(data, 1));
        involved.add(recipient);
        operations.push({
          kind: "token_transfer",
          index: operations.length,
          asset_id: request.to,
          amount,
          from: request.from,
          to: recipient,
          contract_or_program: request.to,
          method_or_instruction: "ERC20.transfer",
          decoded: true,
          metadata: { unit: "token_base_units", token_contract: request.to }
        });
      } else if (selector === "095ea7b3" && data.length === 138) {
        const spender = decodeAddressWord(word(data, 0));
        const amount = decodeUintWord(word(data, 1));
        involved.add(spender);
        const unlimited = BigInt(amount) === (1n << 256n) - 1n;
        operations.push({
          kind: "token_approval",
          index: operations.length,
          asset_id: request.to,
          amount,
          from: request.from,
          to: request.to,
          spender,
          contract_or_program: request.to,
          method_or_instruction: "ERC20.approve",
          decoded: true,
          metadata: {
            unit: "token_base_units",
            unlimited_approval: unlimited,
            token_contract: request.to
          }
        });
      } else if (selector === "d505accf" && data.length === 458) {
        // EIP-2612 permit(address owner,address spender,uint256 value,
        // uint256 deadline,uint8 v,bytes32 r,bytes32 s).
        const owner = decodeAddressWord(word(data, 0));
        const spender = decodeAddressWord(word(data, 1));
        const amount = decodeUintWord(word(data, 2));
        const deadline = decodeUintWord(word(data, 3));
        const signatureV = decodeUintWord(word(data, 4));
        involved.add(owner);
        involved.add(spender);
        const unlimited = BigInt(amount) === (1n << 256n) - 1n;
        operations.push({
          kind: "token_approval",
          index: operations.length,
          asset_id: request.to,
          amount,
          from: owner,
          to: request.to,
          spender,
          contract_or_program: request.to,
          method_or_instruction: "ERC20.permit (EIP-2612)",
          decoded: true,
          metadata: {
            unit: "token_base_units",
            token_contract: request.to,
            unlimited_approval: unlimited,
            permit_signature: true,
            deadline,
            signature_v: signatureV
          }
        });
      } else if (selector === "23b872dd" && data.length === 202) {
        const owner = decodeAddressWord(word(data, 0));
        const recipient = decodeAddressWord(word(data, 1));
        const amount = decodeUintWord(word(data, 2));
        involved.add(owner);
        involved.add(recipient);
        operations.push({
          kind: "token_transfer",
          index: operations.length,
          asset_id: request.to,
          amount,
          from: owner,
          to: recipient,
          spender: request.from,
          contract_or_program: request.to,
          method_or_instruction: "ERC20.transferFrom",
          decoded: true,
          metadata: { unit: "token_base_units", token_contract: request.to }
        });
      } else {
        unknownOperationCount += 1;
        operations.push({
          kind: "contract_call",
          index: operations.length,
          from: request.from,
          to: request.to,
          contract_or_program: request.to,
          method_or_instruction: selector || undefined,
          decoded: false,
          metadata: {
            selector: selector || null,
            calldata_bytes: (data.length - 2) / 2,
            value_wei: request.value ?? "0"
          }
        });
      }
    }

    const bytes = Buffer.from(envelope.payload.unsigned, "utf8");
    return {
      network_id: this.network.network_id,
      adapter_id: this.adapter_id,
      adapter_version: this.adapter_version,
      transaction_fingerprint: createHash("sha256").update(bytes).digest("hex"),
      wallet_address: request.from,
      required_signers: [request.from],
      operations,
      involved_addresses: [...involved],
      unknown_operation_count: unknownOperationCount,
      metadata: {
        chain_id: request.chainId,
        nonce: request.nonce ?? null,
        value_wei: request.value ?? "0",
        gas_limit: request.gas ?? null,
        calldata_bytes: (data.length - 2) / 2
      }
    };
  }

  assertWalletAuthorization(transaction: NormalizedTransaction, walletAddress: string): void {
    if (
      transaction.network_id !== this.network.network_id ||
      transaction.wallet_address.toLowerCase() !== walletAddress.toLowerCase() ||
      !transaction.required_signers.some((signer) => signer.toLowerCase() === walletAddress.toLowerCase())
    ) {
      throw new Error("Connected wallet or chain does not match the analyzed EVM transaction.");
    }
  }

  async simulate(
    envelope: TransactionEnvelope,
    _transaction: NormalizedTransaction,
    context: AdapterContext
  ): Promise<SimulationEvidence> {
    const started = Date.now();
    let request: EvmTransactionRequest;
    try {
      request = parseRequest(envelope, Number(this.network.reference));
    } catch (error) {
      return {
        status: "error",
        provider: "json-rpc",
        duration_ms: Date.now() - started,
        error_code: "INVALID_EVM_SIMULATION_INPUT",
        error_message: error instanceof Error ? error.message : "Invalid EVM simulation input.",
        logs: [],
        state_changes: null,
        limitations: ["The transaction could not be simulated because its input was invalid."]
      };
    }

    const rpcTransaction: Record<string, string> = {
      from: request.from,
      data: request.data ?? "0x",
      value: `0x${BigInt(request.value ?? "0").toString(16)}`
    };
    if (request.to) rpcTransaction.to = request.to;
    if (request.gas) rpcTransaction.gas = `0x${BigInt(request.gas).toString(16)}`;
    if (request.gasPrice) rpcTransaction.gasPrice = `0x${BigInt(request.gasPrice).toString(16)}`;
    if (request.maxFeePerGas) rpcTransaction.maxFeePerGas = `0x${BigInt(request.maxFeePerGas).toString(16)}`;
    if (request.maxPriorityFeePerGas) rpcTransaction.maxPriorityFeePerGas = `0x${BigInt(request.maxPriorityFeePerGas).toString(16)}`;

    try {
      const callResult = await evmRpc(context.rpc_endpoint, context.timeout_ms, "eth_call", [rpcTransaction, "pending"]);
      if (typeof callResult !== "string" || !/^0x(?:[a-fA-F0-9]{2})*$/.test(callResult)) {
        throw new Error("EVM eth_call returned an invalid result.");
      }
      const gasEstimate = await evmRpc(context.rpc_endpoint, context.timeout_ms, "eth_estimateGas", [rpcTransaction, "pending"]);
      if (typeof gasEstimate !== "string" || !/^0x[0-9a-fA-F]+$/.test(gasEstimate)) {
        throw new Error("EVM eth_estimateGas returned an invalid gas estimate.");
      }
      return {
        status: "success",
        provider: "server-configured-evm-json-rpc",
        duration_ms: Date.now() - started,
        error_code: null,
        error_message: null,
        logs: [],
        state_changes: [{
          type: "execution_preview",
          call_return_data: callResult,
          estimated_gas: BigInt(gasEstimate).toString(),
          block_tag: "pending",
          state_mutated: false
        }],
        limitations: [
          "Simulation uses eth_call and eth_estimateGas against pending state; it does not broadcast or mutate chain state.",
          "A successful simulation is not a guarantee of safety or of the exact state at signing time.",
          "The RPC provider does not expose a full state-diff or emitted-log trace through this adapter."
        ]
      };
    } catch (error) {
      const isRpcRevert = error instanceof EvmRpcError;
      const isTimeout = error instanceof Error && error.name === "AbortError";
      return {
        status: isRpcRevert ? "failed" : "unavailable",
        provider: "server-configured-evm-json-rpc",
        duration_ms: Date.now() - started,
        error_code: isRpcRevert ? "EVM_EXECUTION_REVERTED" : isTimeout ? "EVM_RPC_TIMEOUT" : "EVM_RPC_UNAVAILABLE",
        error_message: error instanceof Error ? error.message.slice(0, 500) : "EVM simulation failed.",
        logs: [],
        state_changes: null,
        limitations: [
          isRpcRevert
            ? "The RPC execution preview reverted or could not estimate gas; inspect the revert reason before proceeding."
            : "A reliable EVM simulation result could not be obtained from the configured RPC endpoint."
        ]
      };
    }
  }

  async getTransactionStatus(
    _transactionReference: string,
    _context: AdapterContext
  ): Promise<TransactionStatus> {
    return {
      status: "unknown",
      confirmation: null,
      block_reference: null,
      error: "EVM transaction status lookup is not implemented for this adapter."
    };
  }
}

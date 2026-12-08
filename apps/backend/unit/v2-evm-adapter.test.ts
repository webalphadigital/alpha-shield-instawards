import { describe, expect, it } from "vitest";
import { EvmAdapter } from "../src/v2/adapters/evm/adapter.js";

const wallet = "0x1111111111111111111111111111111111111111";
const recipient = "0x2222222222222222222222222222222222222222";
const token = "0x3333333333333333333333333333333333333333";
const spender = "0x4444444444444444444444444444444444444444";
const context = { rpc_endpoint: "https://example.invalid", timeout_ms: 1000 };

function envelope(unsigned: Record<string, unknown>, networkId = "eip155:1") {
  return {
    network_id: networkId,
    wallet_address: wallet,
    payload: {
      format: "eip155-transaction-json",
      unsigned: JSON.stringify({ chainId: 1, from: wallet, ...unsigned })
    }
  };
}

function addressWord(address: string) {
  return address.slice(2).toLowerCase().padStart(64, "0");
}

describe("EvmAdapter", () => {
  it("normalizes an unsigned native ETH transfer", async () => {
    const adapter = new EvmAdapter("eip155:1", 1, "Ethereum");
    const tx = envelope({ to: recipient, value: "0xde0b6b3a7640000" });
    const result = await adapter.parseUnsignedTransaction(tx, context);
    expect(result.operations[0].kind).toBe("native_transfer");
    expect(result.operations[0].amount).toBe("1000000000000000000");
    expect(result.unknown_operation_count).toBe(0);
  });

  it("decodes ERC20 transfer recipient and amount", async () => {
    const adapter = new EvmAdapter("eip155:1", 1, "Ethereum");
    const calldata = `0xa9059cbb${addressWord(recipient)}${(123n).toString(16).padStart(64, "0")}`;
    const result = await adapter.parseUnsignedTransaction(envelope({ to: token, data: calldata }), context);
    expect(result.operations[0].kind).toBe("token_transfer");
    expect(result.operations[0].to).toBe(recipient);
    expect(result.operations[0].amount).toBe("123");
    expect(result.operations[0].asset_id).toBe(token);
  });

  it("identifies an unlimited ERC20 approval", async () => {
    const adapter = new EvmAdapter("eip155:1", 1, "Ethereum");
    const calldata = `0x095ea7b3${addressWord(spender)}${"f".repeat(64)}`;
    const result = await adapter.parseUnsignedTransaction(envelope({ to: token, data: calldata }), context);
    expect(result.operations[0].kind).toBe("token_approval");
    expect(result.operations[0].spender).toBe(spender);
    expect(result.operations[0].metadata.unlimited_approval).toBe(true);
  });

  it("identifies EIP-2612 permit approvals, including unlimited allowance", async () => {
    const adapter = new EvmAdapter("eip155:1", 1, "Ethereum");
    const deadline = (2000000000n).toString(16).padStart(64, "0");
    const v = (27n).toString(16).padStart(64, "0");
    const calldata = `0xd505accf${addressWord(wallet)}${addressWord(spender)}${"f".repeat(64)}${deadline}${v}${"0".repeat(64)}${"0".repeat(64)}`;
    const result = await adapter.parseUnsignedTransaction(envelope({ to: token, data: calldata }), context);
    expect(result.operations[0].kind).toBe("token_approval");
    expect(result.operations[0].spender).toBe(spender);
    expect(result.operations[0].method_or_instruction).toBe("ERC20.permit (EIP-2612)");
    expect(result.operations[0].metadata.unlimited_approval).toBe(true);
    expect(result.operations[0].metadata.permit_signature).toBe(true);
  });

  it("rejects chain ID mismatch", async () => {
    const adapter = new EvmAdapter("eip155:1", 1, "Ethereum");
    await expect(adapter.parseUnsignedTransaction(
      envelope({ chainId: 8453, to: recipient, value: "1" }),
      context
    )).rejects.toThrow(/chainId/);
  });

  it("marks unknown contract calldata as undecoded", async () => {
    const adapter = new EvmAdapter("eip155:1", 1, "Ethereum");
    const result = await adapter.parseUnsignedTransaction(
      envelope({ to: token, data: "0xdeadbeef" }),
      context
    );
    expect(result.operations[0].kind).toBe("contract_call");
    expect(result.operations[0].decoded).toBe(false);
    expect(result.unknown_operation_count).toBe(1);
  });
});

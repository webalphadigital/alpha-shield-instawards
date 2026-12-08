import { afterEach, describe, expect, it, vi } from "vitest";
import { EvmAdapter } from "../src/v2/adapters/evm/adapter.js";

const wallet = "0x1111111111111111111111111111111111111111";
const recipient = "0x2222222222222222222222222222222222222222";
const context = { rpc_endpoint: "https://rpc.example.invalid", timeout_ms: 1000 };
const envelope = {
  network_id: "eip155:1",
  wallet_address: wallet,
  payload: {
    format: "eip155-transaction-json",
    unsigned: JSON.stringify({
      chainId: 1,
      from: wallet,
      to: recipient,
      value: "0x10"
    })
  }
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("EvmAdapter simulation", () => {
  it("runs eth_call and eth_estimateGas without broadcasting", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x5208" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const adapter = new EvmAdapter("eip155:1", 1, "Ethereum");
    const normalized = await adapter.parseUnsignedTransaction(envelope, context);
    const result = await adapter.simulate(envelope, normalized, context);

    expect(result.status).toBe("success");
    expect(result.provider).toBe("server-configured-evm-json-rpc");
    expect(result.state_changes?.[0]).toMatchObject({
      type: "execution_preview",
      estimated_gas: "21000",
      state_mutated: false
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstRequest = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(firstRequest.method).toBe("eth_call");
    expect(firstRequest.params[1]).toBe("pending");
    const secondRequest = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(secondRequest.method).toBe("eth_estimateGas");
  });

  it("reports an execution revert separately from RPC unavailability", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      error: { code: 3, message: "execution reverted" }
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const adapter = new EvmAdapter("eip155:1", 1, "Ethereum");
    const normalized = await adapter.parseUnsignedTransaction(envelope, context);
    const result = await adapter.simulate(envelope, normalized, context);

    expect(result.status).toBe("failed");
    expect(result.error_code).toBe("EVM_EXECUTION_REVERTED");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports a network failure as unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    const adapter = new EvmAdapter("eip155:1", 1, "Ethereum");
    const normalized = await adapter.parseUnsignedTransaction(envelope, context);
    const result = await adapter.simulate(envelope, normalized, context);

    expect(result.status).toBe("unavailable");
    expect(result.error_code).toBe("EVM_RPC_UNAVAILABLE");
  });
});

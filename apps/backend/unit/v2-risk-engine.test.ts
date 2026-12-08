import { describe, expect, it } from "vitest";
import type { AnalysisContext } from "../src/v2/core/contracts.js";
import { evaluateNormalizedRisk } from "../src/v2/core/risk-engine.js";

function context(overrides: Partial<AnalysisContext> = {}): AnalysisContext {
  return {
    transaction: {
      network_id: "solana:devnet",
      adapter_id: "solana",
      adapter_version: "2.0.0",
      transaction_fingerprint: "a".repeat(64),
      wallet_address: "11111111111111111111111111111111",
      required_signers: ["11111111111111111111111111111111"],
      operations: [{
        kind: "native_transfer",
        index: 0,
        amount: "1000",
        from: "11111111111111111111111111111111",
        to: "Vote111111111111111111111111111111111111111",
        decoded: true,
        metadata: {}
      }],
      involved_addresses: ["11111111111111111111111111111111"],
      unknown_operation_count: 0,
      metadata: {}
    },
    simulation: {
      status: "success",
      provider: "test",
      duration_ms: 10,
      error_code: null,
      error_message: null,
      logs: [],
      state_changes: null,
      limitations: []
    },
    threat_evidence: [],
    ...overrides
  };
}

describe("evaluateNormalizedRisk", () => {
  it("returns low risk for a decoded transfer with successful simulation and no threat matches", () => {
    const result = evaluateNormalizedRisk(context());
    expect(result.score).toBe(0);
    expect(result.level).toBe("low");
    expect(result.recommendation).toBe("safe_to_review");
  });

  it("does not treat unknown operations as safe", () => {
    const result = evaluateNormalizedRisk(context({
      transaction: {
        ...context().transaction,
        unknown_operation_count: 1,
        operations: [{ kind: "unknown", index: 0, decoded: false, metadata: {} }]
      }
    }));
    expect(result.score).toBeGreaterThan(0);
    expect(result.recommendation).toBe("cannot_assess");
  });

  it("raises a critical recommendation for a threat match", () => {
    const address = "Vote111111111111111111111111111111111111111";
    const result = evaluateNormalizedRisk(context({
      transaction: {
        ...context().transaction,
        involved_addresses: [address]
      },
      threat_evidence: [{
        source: "test-feed",
        observed_at: new Date().toISOString(),
        confidence: 0.99,
        detail: "confirmed malicious indicator",
        reference: address,
        indicator_status: "confirmed",
        severity: "critical"
      }]
    }));
    expect(result.level).toBe("critical");
    expect(result.recommendation).toBe("do_not_sign");
  });

  it("does not combine separate indicators into a confirmed critical match", () => {
    const addressA = "Vote111111111111111111111111111111111111111";
    const addressB = "Stake11111111111111111111111111111111111111";
    const base = context();
    const result = evaluateNormalizedRisk(context({
      transaction: {
        ...base.transaction,
        involved_addresses: [addressA, addressB]
      },
      threat_evidence: [
        {
          source: "test-feed-a",
          observed_at: new Date().toISOString(),
          confidence: 0.99,
          detail: "confirmed low severity",
          reference: addressA,
          indicator_status: "confirmed",
          severity: "low"
        },
        {
          source: "test-feed-b",
          observed_at: new Date().toISOString(),
          confidence: 0.99,
          detail: "suspected critical",
          reference: addressB,
          indicator_status: "suspected",
          severity: "critical"
        }
      ]
    }));
    expect(result.recommendation).not.toBe("do_not_sign");
    expect(result.findings.some((finding) => finding.severity === "critical")).toBe(false);
  });

  it("does not apply a legacy global indicator to an EVM transaction", () => {
    const address = "0x1111111111111111111111111111111111111111";
    const base = context();
    const result = evaluateNormalizedRisk(context({
      transaction: {
        ...base.transaction,
        network_id: "eip155:1",
        involved_addresses: [address]
      },
      threat_evidence: [{
        source: "legacy-feed",
        observed_at: new Date().toISOString(),
        confidence: 1,
        detail: "legacy global indicator",
        reference: address,
        network_id: null,
        indicator_status: "confirmed",
        severity: "critical"
      }]
    }));
    expect(result.findings.some((finding) => finding.code === "THREAT_INTELLIGENCE_MATCH")).toBe(false);
    expect(result.recommendation).not.toBe("do_not_sign");
  });

  it("does not apply an indicator scoped to a different EVM chain", () => {
    const address = "0x1111111111111111111111111111111111111111";
    const base = context();
    const result = evaluateNormalizedRisk(context({
      transaction: {
        ...base.transaction,
        network_id: "eip155:8453",
        involved_addresses: [address]
      },
      threat_evidence: [{
        source: "feed",
        observed_at: new Date().toISOString(),
        confidence: 1,
        detail: "Ethereum-only indicator",
        reference: address,
        network_id: "eip155:1",
        indicator_status: "confirmed",
        severity: "critical"
      }]
    }));
    expect(result.findings.some((finding) => finding.code === "THREAT_INTELLIGENCE_MATCH")).toBe(false);
  });

  it("keeps reported low-confidence indicators informational", () => {
    const address = "Vote111111111111111111111111111111111111111";
    const base = context();
    const result = evaluateNormalizedRisk(context({
      transaction: { ...base.transaction, involved_addresses: [address] },
      threat_evidence: [{
        source: "community-report",
        observed_at: new Date().toISOString(),
        confidence: 0.35,
        detail: "unverified report",
        reference: address,
        network_id: "solana:devnet",
        indicator_status: "reported",
        severity: "critical"
      }]
    }));
    const finding = result.findings.find((item) => item.code === "THREAT_INTELLIGENCE_MATCH");
    expect(finding?.severity).toBe("info");
    expect(finding?.score_impact).toBe(0);
    expect(result.recommendation).not.toBe("do_not_sign");
  });

  it("requires a high-confidence confirmed critical indicator to recommend do_not_sign", () => {
    const address = "0x1111111111111111111111111111111111111111";
    const base = context();
    const result = evaluateNormalizedRisk(context({
      transaction: {
        ...base.transaction,
        network_id: "eip155:1",
        involved_addresses: [address]
      },
      threat_evidence: [{
        source: "verified-feed",
        observed_at: new Date().toISOString(),
        confidence: 0.95,
        detail: "confirmed critical indicator",
        reference: address,
        network_id: "eip155:1",
        indicator_status: "confirmed",
        severity: "critical"
      }]
    }));
    expect(result.recommendation).toBe("do_not_sign");
  });

  it("does not recommend do_not_sign for a critical label with insufficient confidence", () => {
    const address = "0x1111111111111111111111111111111111111111";
    const base = context();
    const result = evaluateNormalizedRisk(context({
      transaction: {
        ...base.transaction,
        network_id: "eip155:1",
        involved_addresses: [address]
      },
      threat_evidence: [{
        source: "weak-feed",
        observed_at: new Date().toISOString(),
        confidence: 0.55,
        detail: "low-confidence critical indicator",
        reference: address,
        network_id: "eip155:1",
        indicator_status: "confirmed",
        severity: "critical"
      }]
    }));
    expect(result.recommendation).not.toBe("do_not_sign");
  });

  it("reports threat intelligence outages as an incomplete assessment", () => {
    const result = evaluateNormalizedRisk(context({ threat_intelligence_status: "unavailable" }));
    expect(result.recommendation).toBe("cannot_assess");
    expect(result.findings.some((finding) => finding.code === "THREAT_INTELLIGENCE_UNAVAILABLE")).toBe(true);
    expect(result.limitations.some((item) => item.includes("address reputation is unknown"))).toBe(true);
  });

  it("marks unavailable simulation as incomplete", () => {
    const result = evaluateNormalizedRisk(context({
      simulation: {
        status: "unavailable",
        provider: null,
        duration_ms: 0,
        error_code: "RPC_OFFLINE",
        error_message: "offline",
        logs: [],
        state_changes: null,
        limitations: []
      }
    }));
    expect(result.recommendation).toBe("cannot_assess");
    expect(result.level).toBe("moderate");
  });

  it("never reports a failed simulation as low risk", () => {
    const result = evaluateNormalizedRisk(context({
      simulation: {
        status: "failed",
        provider: "test",
        duration_ms: 5,
        error_code: "REVERT",
        error_message: "execution reverted",
        logs: [],
        state_changes: null,
        limitations: []
      }
    }));
    expect(result.score).toBe(20);
    expect(result.recommendation).toBe("cannot_assess");
    expect(result.level).toBe("moderate");
  });

  it("keeps the score-based level when it is already above low", () => {
    const base = context();
    const result = evaluateNormalizedRisk(context({
      transaction: {
        ...base.transaction,
        unknown_operation_count: 3,
        operations: [{ kind: "unknown", index: 0, decoded: false, metadata: {} }]
      },
      simulation: { ...base.simulation, status: "failed", error_message: "reverted" }
    }));
    expect(result.score).toBe(50);
    expect(result.level).toBe("high");
  });

  it("raises risk for an unlimited token approval", () => {
    const base = context();
    const result = evaluateNormalizedRisk(context({
      transaction: {
        ...base.transaction,
        operations: [{
          kind: "token_approval",
          index: 0,
          asset_id: "0x3333333333333333333333333333333333333333",
          amount: ((1n << 256n) - 1n).toString(),
          from: base.transaction.wallet_address,
          spender: "0x4444444444444444444444444444444444444444",
          decoded: true,
          metadata: { unlimited_approval: true }
        }]
      }
    }));
    expect(result.level).toBe("high");
    expect(result.findings.some((finding) => finding.code === "UNLIMITED_TOKEN_APPROVAL")).toBe(true);
  });

});

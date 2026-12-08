import { describe, expect, it } from "vitest";
import { evaluateRisk, levelForScore } from "../../src/modules/risk-engine/risk-engine.js";
import type { ParsedTransaction, SimulationResult } from "../../src/modules/analysis/analysis-service.js";
import type { ParsedTransaction as ParsedTx } from "../../src/shared/types.js";

const parsed: ParsedTx = {
  network: "devnet",
  signers: ["Wallet"],
  fee_payer: "Wallet",
  accounts: [],
  programs: [],
  instructions: [],
  transfers: [],
  authority_changes: [],
  address_lookup_tables: [],
  unknown_instruction_count: 0,
  raw_message: {}
};

const successfulSimulation: SimulationResult = {
  status: "success",
  error: null,
  logs: [],
  compute_units_consumed: 1000,
  accounts_changed: [],
  duration_ms: 10
};

describe("risk engine", () => {
  it("returns low risk for a clean transaction", () => {
    const result = evaluateRisk({
      parsed,
      simulation: successfulSimulation,
      programReputation: {},
      destinationReputation: {}
    });
    expect(result.score).toBe(0);
    expect(result.level).toBe("low");
  });

  it("classifies a confirmed malicious program as critical", () => {
    const result = evaluateRisk({
      parsed,
      simulation: successfulSimulation,
      programReputation: {
        Program: { status: "confirmed", severity: "critical", confidence: 0.99, source: "test-fixture" }
      },
      destinationReputation: {}
    });
    expect(result.score).toBeGreaterThanOrEqual(75);
    expect(result.level).toBe("critical");
    expect(result.findings[0].code).toBe("PROGRAM_CONFIRMED");
  });

  it("does not treat an unknown program as malicious", () => {
    const result = evaluateRisk({
      parsed,
      simulation: successfulSimulation,
      programReputation: {
        Program: { status: "unknown", severity: "info", confidence: 0, source: "none" }
      },
      destinationReputation: {}
    });
    expect(result.score).toBe(0);
    expect(result.findings).toHaveLength(0);
  });

  it("adds risk for authority changes and unknown instructions", () => {
    const result = evaluateRisk({
      parsed: { ...parsed, authority_changes: [{ account: "A", authority_type: "mint", current_authority: "B", new_authority: "C" }], unknown_instruction_count: 1 },
      simulation: successfulSimulation,
      programReputation: {},
      destinationReputation: {}
    });
    expect(result.score).toBeGreaterThanOrEqual(18);
    expect(result.level).toBe("moderate");
  });

  it("maps score boundaries correctly", () => {
    expect(levelForScore(0)).toBe("low");
    expect(levelForScore(24)).toBe("low");
    expect(levelForScore(25)).toBe("moderate");
    expect(levelForScore(50)).toBe("high");
    expect(levelForScore(75)).toBe("critical");
  });
});

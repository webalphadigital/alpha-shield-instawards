import { describe, expect, it, vi } from "vitest";
import { evaluateRisk } from "../../src/modules/risk-engine/risk-engine.js";
import type { ParsedTransaction, SimulationResult } from "../../src/shared/types.js";

const baseParsed: ParsedTransaction = {
  network: "devnet",
  signers: [],
  fee_payer: null,
  accounts: [],
  programs: [],
  instructions: [],
  transfers: [],
  authority_changes: [],
  address_lookup_tables: [],
  unknown_instruction_count: 0,
  raw_message: {}
};

describe("analysis scenarios", () => {
  it("A. legitimate transfer remains low risk", () => {
    const result = evaluateRisk({
      parsed: baseParsed,
      simulation: { status: "success", error: null, logs: [], compute_units_consumed: 100, accounts_changed: [], duration_ms: 10 },
      programReputation: {},
      destinationReputation: {}
    });
    expect(result.level).toBe("low");
  });

  it("B. reported suspicious destination increases risk", () => {
    const result = evaluateRisk({
      parsed: baseParsed,
      simulation: { status: "success", error: null, logs: [], compute_units_consumed: 100, accounts_changed: [], duration_ms: 10 },
      programReputation: {},
      destinationReputation: {
        Destination: { status: "reported", severity: "high", confidence: 0.8, source: "test-fixture" }
      }
    });
    expect(result.score).toBeGreaterThan(0);
    expect(result.findings.some((finding) => finding.code === "DESTINATION_REPORTED")).toBe(true);
  });

  it("F. failed simulation is not treated as proof of safety", () => {
    const result = evaluateRisk({
      parsed: baseParsed,
      simulation: { status: "failed", error: { message: "custom program error" }, logs: [], compute_units_consumed: null, accounts_changed: null, duration_ms: 10 },
      programReputation: {},
      destinationReputation: {}
    });
    expect(result.findings.some((finding) => finding.code === "SIMULATION_FAILED")).toBe(true);
  });
});

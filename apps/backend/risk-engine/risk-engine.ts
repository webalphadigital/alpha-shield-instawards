import type { Finding, ParsedTransaction, RiskBreakdown, RiskLevel, SimulationResult } from "../../shared/types.js";

export interface ThreatLookupResult {
  status: "unknown" | "reported" | "suspected" | "confirmed";
  severity: "info" | "low" | "medium" | "high" | "critical";
  confidence: number;
  source: string;
}

export interface RiskEngineInput {
  parsed: ParsedTransaction;
  simulation: SimulationResult;
  programReputation: Record<string, ThreatLookupResult>;
  destinationReputation: Record<string, ThreatLookupResult>;
}

const LEVELS: Array<{ max: number; level: RiskLevel }> = [
  { max: 24, level: "low" },
  { max: 49, level: "moderate" },
  { max: 74, level: "high" },
  { max: 100, level: "critical" }
];

export function levelForScore(score: number): RiskLevel {
  for (const entry of LEVELS) {
    if (score <= entry.max) return entry.level;
  }
  return "critical";
}

function reputationImpact(result: ThreatLookupResult | undefined): number {
  if (!result || result.status === "unknown") return 0;
  if (result.status === "confirmed") return result.severity === "critical" ? 25 : 18;
  if (result.status === "suspected") return result.severity === "critical" ? 18 : 12;
  if (result.status === "reported") return result.severity === "critical" ? 15 : 9;
  return 0;
}

export function evaluateRisk(input: RiskEngineInput): {
  score: number;
  level: RiskLevel;
  breakdown: RiskBreakdown;
  findings: Finding[];
  limitations: string[];
} {
  const findings: Finding[] = [];
  let programReputation = 0;
  let destinationReputation = 0;
  let instructionsAndPermissions = 0;
  let simulationScore = 0;
  let additionalContext = 0;

  for (const [programId, reputation] of Object.entries(input.programReputation)) {
    const impact = reputationImpact(reputation);
    programReputation += impact;
    if (impact > 0) {
      findings.push({
        code: `PROGRAM_${reputation.status.toUpperCase()}`,
        severity: reputation.severity,
        title: `Program ${programId} is ${reputation.status}`,
        description: `The program has been marked as ${reputation.status} by ${reputation.source}.`,
        evidence: [{ source: reputation.source, detail: `confidence=${reputation.confidence}` }],
        score_impact: impact,
        recommendation: reputation.status === "confirmed" ? "do_not_sign" : "review_before_signing"
      });
    }
  }

  for (const [address, reputation] of Object.entries(input.destinationReputation)) {
    const impact = Math.round(reputationImpact(reputation) * 0.8);
    destinationReputation += impact;
    if (impact > 0) {
      findings.push({
        code: `DESTINATION_${reputation.status.toUpperCase()}`,
        severity: reputation.severity,
        title: `Destination ${address} is ${reputation.status}`,
        description: `A transfer destination has been marked as ${reputation.status} by ${reputation.source}.`,
        evidence: [{ source: reputation.source, detail: `confidence=${reputation.confidence}` }],
        score_impact: impact,
        recommendation: reputation.status === "confirmed" ? "do_not_sign" : "review_before_signing"
      });
    }
  }

  if (input.parsed.unknown_instruction_count > 0) {
    const impact = Math.min(15, input.parsed.unknown_instruction_count * 5);
    instructionsAndPermissions += impact;
    findings.push({
      code: "UNKNOWN_PROGRAM_INSTRUCTION",
      severity: "medium",
      title: "Unknown program instruction detected",
      description: "The transaction contains instructions from programs that Alpha Shield cannot decode. Unknown does not mean malicious, but it cannot be verified as safe.",
      evidence: [{ source: "transaction_parser", detail: `${input.parsed.unknown_instruction_count} unknown instruction(s)` }],
      score_impact: impact,
      recommendation: "review_before_signing"
    });
  }

  if (input.parsed.authority_changes.length > 0) {
    instructionsAndPermissions += 15;
    findings.push({
      code: "AUTHORITY_CHANGE",
      severity: "high",
      title: "Authority change detected",
      description: "The transaction may change account authority. Review the new authority carefully before signing.",
      evidence: input.parsed.authority_changes.map((change) => ({
        source: "transaction_parser",
        detail: JSON.stringify(change)
      })),
      score_impact: 15,
      recommendation: "review_before_signing"
    });
  }

  if (input.simulation.status === "failed") {
    simulationScore += 12;
    findings.push({
      code: "SIMULATION_FAILED",
      severity: "medium",
      title: "Transaction simulation failed",
      description: "The transaction failed during simulation. This does not prove malicious intent, but it prevents complete risk assessment.",
      evidence: [{ source: "solana_rpc", detail: input.simulation.error?.message ?? "simulation failed" }],
      score_impact: 12,
      recommendation: "cannot_assess"
    });
  } else if (input.simulation.status === "unavailable" || input.simulation.status === "error") {
    simulationScore += 8;
    findings.push({
      code: "SIMULATION_UNAVAILABLE",
      severity: "low",
      title: "Simulation could not be completed",
      description: "Alpha Shield could not obtain a reliable simulation result.",
      evidence: [{ source: "solana_rpc", detail: input.simulation.error?.message ?? "unavailable" }],
      score_impact: 8,
      recommendation: "cannot_assess"
    });
  }

  if (input.parsed.address_lookup_tables.length > 0) {
    additionalContext += 3;
    findings.push({
      code: "ADDRESS_LOOKUP_TABLES_USED",
      severity: "info",
      title: "Address Lookup Tables detected",
      description: "The transaction uses Address Lookup Tables. Review the final resolved account list before signing.",
      evidence: [{ source: "transaction_parser", detail: input.parsed.address_lookup_tables.join(",") }],
      score_impact: 3,
      recommendation: "review_before_signing"
    });
  }

  const breakdown: RiskBreakdown = {
    program_reputation: Math.min(25, programReputation),
    destination_reputation: Math.min(20, destinationReputation),
    instructions_and_permissions: Math.min(25, instructionsAndPermissions),
    simulation: Math.min(20, simulationScore),
    additional_context: Math.min(10, additionalContext),
    total: 0
  };

  const score = Math.min(
    100,
    breakdown.program_reputation +
      breakdown.destination_reputation +
      breakdown.instructions_and_permissions +
      breakdown.simulation +
      breakdown.additional_context
  );
  breakdown.total = score;

  const limitations = [
    "A successful simulation does not guarantee that a transaction is safe.",
    "Unknown programs and instructions are not treated as safe.",
    "Threat intelligence depends on source coverage, freshness and confidence.",
    "Alpha Shield does not execute, sign or transmit transactions."
  ];

  return { score, level: levelForScore(score), breakdown, findings, limitations };
}

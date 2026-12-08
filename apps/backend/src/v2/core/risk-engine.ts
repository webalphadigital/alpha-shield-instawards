import type {
  AnalysisContext,
  Recommendation,
  RiskAssessment,
  RiskFinding
} from "./contracts.js";

export const RISK_POLICY_VERSION = "2026-11-28.1";

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function recommendationFor(
  score: number,
  hasCriticalFinding: boolean,
  cannotAssess: boolean
): Recommendation {
  if (hasCriticalFinding) return "do_not_sign";
  if (cannotAssess) return "cannot_assess";
  if (score >= 25) return "review_before_signing";
  return "safe_to_review";
}

export function evaluateNormalizedRisk(context: AnalysisContext): RiskAssessment {
  const findings: RiskFinding[] = [];
  const limitations = new Set<string>([
    "A successful simulation is not a guarantee that a transaction is safe.",
    "Threat intelligence may be incomplete, delayed or incorrect.",
    "Alpha Shield does not sign or broadcast transactions."
  ]);

  let score = 0;

  const unknownCount = Math.max(
    context.transaction.unknown_operation_count,
    context.transaction.operations.filter((operation) => !operation.decoded || operation.kind === "unknown").length
  );

  if (unknownCount > 0) {
    const impact = Math.min(30, unknownCount * 10);
    score += impact;
    findings.push({
      code: "UNKNOWN_OR_UNDECODED_OPERATION",
      severity: "high",
      title: "Transaction contains an operation Alpha Shield cannot fully decode",
      description: "At least one operation could not be interpreted with sufficient confidence. Unknown operations are not assumed to be safe.",
      score_impact: impact,
      recommendation: "cannot_assess",
      evidence: [{
        source: "transaction_adapter",
        observed_at: new Date().toISOString(),
        confidence: null,
        detail: `${unknownCount} operation(s) are unknown or not fully decoded.`
      }]
    });
    limitations.add("One or more transaction operations could not be fully decoded.");
  }

  const tokenTransfers = context.transaction.operations.filter((operation) => operation.kind === "token_transfer");
  if (tokenTransfers.length > 0) {
    limitations.add("Token metadata, contract or mint authenticity and human-readable token decimals are not fully verified by the current network adapters.");
  }

  const permissionOperations = context.transaction.operations.filter((operation) =>
    operation.kind === "token_approval" ||
    operation.kind === "permission_change" ||
    operation.kind === "authority_change"
  );

  if (permissionOperations.length > 0) {
    const impact = Math.min(35, 20 + (permissionOperations.length - 1) * 5);
    score += impact;
    findings.push({
      code: "PRIVILEGE_OR_APPROVAL_CHANGE",
      severity: "high",
      title: "Transaction changes spending permissions or account authority",
      description: "Review the affected account, spender, new authority and permission scope before authorizing this operation.",
      score_impact: impact,
      recommendation: "review_before_signing",
      evidence: permissionOperations.map((operation) => ({
        source: "transaction_adapter",
        observed_at: new Date().toISOString(),
        confidence: operation.decoded ? 0.9 : null,
        detail: JSON.stringify({
          kind: operation.kind,
          contract_or_program: operation.contract_or_program,
          spender: operation.spender,
          metadata: operation.metadata
        })
      }))
    });
  }

  const unlimitedApprovals = permissionOperations.filter((operation) =>
    operation.kind === "token_approval" && operation.metadata.unlimited_approval === true
  );
  if (unlimitedApprovals.length > 0) {
    const impact = Math.min(40, unlimitedApprovals.length * 35);
    score += impact;
    findings.push({
      code: "UNLIMITED_TOKEN_APPROVAL",
      severity: "high",
      title: "Unlimited token spending approval detected",
      description: "The transaction grants a spender an effectively unlimited token allowance. Verify the spender and consider a limited allowance instead.",
      score_impact: impact,
      recommendation: "review_before_signing",
      evidence: unlimitedApprovals.map((operation) => ({
        source: "transaction_adapter",
        observed_at: new Date().toISOString(),
        confidence: 1,
        detail: JSON.stringify({
          token_contract: operation.asset_id,
          spender: operation.spender,
          allowance: operation.amount
        })
      }))
    });
  }

  const bridgeOperations = context.transaction.operations.filter((operation) => operation.kind === "bridge");
  if (bridgeOperations.length > 0) {
    const impact = 12;
    score += impact;
    findings.push({
      code: "CROSS_CHAIN_BRIDGE_OPERATION",
      severity: "medium",
      title: "Cross-chain bridge interaction detected",
      description: "Bridge operations introduce additional contracts, counterparties and cross-chain assumptions. Verify the bridge and destination network independently.",
      score_impact: impact,
      recommendation: "review_before_signing",
      evidence: bridgeOperations.map((operation) => ({
        source: "transaction_adapter",
        observed_at: new Date().toISOString(),
        confidence: operation.decoded ? 0.8 : null,
        detail: JSON.stringify(operation.metadata)
      }))
    });
  }

  const networkId = context.transaction.network_id;
  const matchedThreatEvidence = context.threat_evidence.filter((item) => {
    if (!item.reference || !context.transaction.involved_addresses.includes(item.reference)) return false;
    if (item.indicator_status !== "reported" && item.indicator_status !== "suspected" && item.indicator_status !== "confirmed") return false;
    // Legacy/global indicators are intentionally scoped to Solana only.
    if (item.network_id == null) return networkId.startsWith("solana:");
    return item.network_id === networkId;
  });

  if (matchedThreatEvidence.length > 0) {
    const confirmedCritical = matchedThreatEvidence.some((item) =>
      item.indicator_status === "confirmed" &&
      item.severity === "critical" &&
      (item.confidence ?? 0) >= 0.9
    );
    const impact = confirmedCritical ? 75 : matchedThreatEvidence.reduce((sum, item) => {
      const confidence = item.confidence ?? 0;
      if (item.indicator_status === "reported") return sum + (confidence >= 0.8 ? 3 : 0);
      if (item.indicator_status === "suspected") return sum + (confidence >= 0.8 ? 12 : 6);
      if (item.indicator_status === "confirmed") return sum + (confidence >= 0.9 ? 25 : 15);
      return sum;
    }, 0);
    score += impact;
    findings.push({
      code: "THREAT_INTELLIGENCE_MATCH",
      severity: confirmedCritical ? "critical" : matchedThreatEvidence.some((item) => item.indicator_status === "confirmed") ? "high" : matchedThreatEvidence.some((item) => item.indicator_status === "suspected") ? "medium" : "info",
      title: "Transaction address matches a threat intelligence indicator",
      description: "Review the chain scope, source, indicator status, confidence and expiration. Reported or suspected indicators are not treated as confirmed malicious activity.",
      score_impact: impact,
      recommendation: confirmedCritical ? "do_not_sign" : matchedThreatEvidence.some((item) => item.indicator_status === "confirmed" || item.indicator_status === "suspected") ? "review_before_signing" : "safe_to_review",
      evidence: matchedThreatEvidence
    });
  }

  if (context.threat_intelligence_status === "unavailable") {
    findings.push({
      code: "THREAT_INTELLIGENCE_UNAVAILABLE",
      severity: "medium",
      title: "Threat intelligence could not be checked",
      description: "The threat intelligence service or database was unavailable. No clean-address conclusion can be drawn from this analysis.",
      score_impact: 0,
      recommendation: "cannot_assess",
      evidence: [{
        source: "alpha_shield_threat_intelligence",
        observed_at: new Date().toISOString(),
        confidence: null,
        detail: "Threat indicator lookup failed."
      }]
    });
    limitations.add("Threat intelligence lookup was unavailable; address reputation is unknown.");
  }

  if (context.simulation.status === "failed") {
    const impact = 20;
    score += impact;
    findings.push({
      code: "SIMULATION_REVERTED_OR_FAILED",
      severity: "high",
      title: "Transaction simulation failed",
      description: "The transaction did not complete successfully in the available simulation environment. This may indicate a revert, invalid state or other execution problem; it does not alone prove malicious intent.",
      score_impact: impact,
      recommendation: "cannot_assess",
      evidence: [{
        source: context.simulation.provider ?? "simulation",
        observed_at: new Date().toISOString(),
        confidence: 1,
        detail: context.simulation.error_message ?? "Simulation returned a failed status."
      }]
    });
  } else if (context.simulation.status === "unavailable" || context.simulation.status === "error") {
    const impact = 8;
    score += impact;
    findings.push({
      code: "SIMULATION_UNAVAILABLE",
      severity: "medium",
      title: "Transaction simulation is unavailable",
      description: "Alpha Shield could not obtain a reliable simulation result. The analysis is therefore incomplete.",
      score_impact: impact,
      recommendation: "cannot_assess",
      evidence: [{
        source: context.simulation.provider ?? "simulation",
        observed_at: new Date().toISOString(),
        confidence: null,
        detail: context.simulation.error_message ?? "No simulation result was available."
      }]
    });
    limitations.add("Simulation was unavailable or returned an error.");
  }

  if (context.simulation.limitations.length > 0) {
    for (const limitation of context.simulation.limitations) limitations.add(limitation);
  }

  if (context.transaction.operations.length === 0) {
    score += 15;
    findings.push({
      code: "NO_NORMALIZED_OPERATIONS",
      severity: "high",
      title: "No transaction operations could be normalized",
      description: "The adapter did not produce a usable operation list. Alpha Shield cannot assess the transaction's intended effects.",
      score_impact: 15,
      recommendation: "cannot_assess",
      evidence: [{
        source: "transaction_adapter",
        observed_at: new Date().toISOString(),
        confidence: null,
        detail: "Normalized operation list is empty."
      }]
    });
    limitations.add("No normalized operations were available for risk evaluation.");
  }

  const finalScore = clamp(score);
  const scoreLevel = finalScore >= 75 ? "critical" : finalScore >= 50 ? "high" : finalScore >= 25 ? "moderate" : "low";
  const hasCriticalFinding = findings.some((finding) => finding.severity === "critical");
  const cannotAssess = findings.some((finding) => finding.recommendation === "cannot_assess");
  const recommendation = recommendationFor(finalScore, hasCriticalFinding, cannotAssess);
  // An incomplete assessment must never be presented as low risk.
  const level = recommendation === "cannot_assess" && scoreLevel === "low" ? "moderate" : scoreLevel;

  return {
    score: finalScore,
    level,
    recommendation,
    policy_version: RISK_POLICY_VERSION,
    findings,
    limitations: [...limitations]
  };
}

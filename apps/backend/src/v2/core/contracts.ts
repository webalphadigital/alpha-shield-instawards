export type RiskLevel = "low" | "moderate" | "high" | "critical";
export type Recommendation =
  | "safe_to_review"
  | "review_before_signing"
  | "do_not_sign"
  | "cannot_assess";

export type SimulationStatus =
  | "success"
  | "failed"
  | "error"
  | "unavailable";

export type OperationKind =
  | "native_transfer"
  | "token_transfer"
  | "token_approval"
  | "permission_change"
  | "authority_change"
  | "contract_call"
  | "program_call"
  | "bridge"
  | "deployment"
  | "unknown";

export interface TransactionEnvelope {
  network_id: string;
  wallet_address: string;
  payload: {
    format: string;
    unsigned: string;
  };
}

export interface NormalizedOperation {
  kind: OperationKind;
  index: number;
  asset_id?: string;
  amount?: string;
  from?: string;
  to?: string;
  spender?: string;
  contract_or_program?: string;
  method_or_instruction?: string;
  decoded: boolean;
  raw_reference?: string;
  metadata: Record<string, unknown>;
}

export interface NormalizedTransaction {
  network_id: string;
  adapter_id: string;
  adapter_version: string;
  transaction_fingerprint: string;
  wallet_address: string;
  required_signers: string[];
  operations: NormalizedOperation[];
  involved_addresses: string[];
  unknown_operation_count: number;
  metadata: Record<string, unknown>;
}

export interface SimulationEvidence {
  status: SimulationStatus;
  provider: string | null;
  duration_ms: number;
  error_code: string | null;
  error_message: string | null;
  logs: string[];
  state_changes: Array<Record<string, unknown>> | null;
  limitations: string[];
}

export interface FindingEvidence {
  source: string;
  observed_at: string;
  network_id?: string | null;
  indicator_type?: string;
  confidence: number | null;
  detail: string;
  reference?: string;
  indicator_status?: "reported" | "suspected" | "confirmed";
  severity?: "info" | "low" | "medium" | "high" | "critical";
}

export interface RiskFinding {
  code: string;
  severity: "info" | "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  score_impact: number;
  recommendation: Recommendation;
  evidence: FindingEvidence[];
}

export interface RiskAssessment {
  score: number;
  level: RiskLevel;
  recommendation: Recommendation;
  policy_version: string;
  findings: RiskFinding[];
  limitations: string[];
}

export interface AnalysisContext {
  transaction: NormalizedTransaction;
  simulation: SimulationEvidence;
  threat_evidence: FindingEvidence[];
  threat_intelligence_status?: "available" | "unavailable";
}

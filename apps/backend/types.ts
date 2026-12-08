export type Network = "mainnet" | "devnet" | "testnet";
export type RiskLevel = "low" | "moderate" | "high" | "critical";
export type Recommendation = "safe_to_review" | "review_before_signing" | "do_not_sign" | "cannot_assess";
export type IndicatorStatus = "unknown" | "reported" | "suspected" | "confirmed";
export type Severity = "info" | "low" | "medium" | "high" | "critical";

export interface ParsedInstruction {
  index: number;
  program_id: string;
  known_program: boolean;
  program_name: string | null;
  decoded: Record<string, unknown> | null;
  accounts: string[];
  data_base64: string;
  classification: "transfer_sol" | "transfer_spl_token" | "authority_change" | "unknown" | "known_other";
}

export interface ParsedTransfer {
  type: "sol" | "spl_token";
  from: string;
  to: string;
  amount: string;
  mint?: string;
  decimals?: number;
}

export interface ParsedAuthorityChange {
  account: string;
  authority_type: string;
  current_authority: string;
  new_authority: string;
}

export interface ParsedTransaction {
  network: Network;
  signers: string[];
  fee_payer: string | null;
  accounts: string[];
  programs: string[];
  instructions: ParsedInstruction[];
  transfers: ParsedTransfer[];
  authority_changes: ParsedAuthorityChange[];
  address_lookup_tables: string[];
  unknown_instruction_count: number;
  raw_message: Record<string, unknown>;
}

export interface FindingEvidence {
  source: string;
  indicator_id?: string;
  observed_at?: string;
  detail?: string;
}

export interface Finding {
  code: string;
  severity: Severity;
  title: string;
  description: string;
  evidence: FindingEvidence[];
  score_impact: number;
  recommendation: Recommendation;
}

export interface RiskBreakdown {
  program_reputation: number;
  destination_reputation: number;
  instructions_and_permissions: number;
  simulation: number;
  additional_context: number;
  total: number;
}

export interface SimulationResult {
  status: "success" | "failed" | "error" | "unavailable";
  error: { code?: string; message: string } | null;
  logs: string[];
  compute_units_consumed: number | null;
  accounts_changed: Array<{ pubkey: string; reason: string }> | null;
  duration_ms: number;
}

export interface AnalysisResult {
  analysis_id: string;
  created_at: string;
  network: Network;
  wallet_address: string;
  transaction_summary: {
    signers: string[];
    programs: Array<{ program_id: string; known: boolean; reputation: string; instruction_count: number }>;
    accounts: number;
    address_lookup_tables: number;
    transfers: ParsedTransfer[];
    authority_changes: ParsedAuthorityChange[];
    unknown_instructions: ParsedInstruction[];
  };
  risk_score: number;
  risk_level: RiskLevel;
  simulation: SimulationResult;
  findings: Finding[];
  recommendation: Recommendation;
  limitations: string[];
  explanation: string | null;
}

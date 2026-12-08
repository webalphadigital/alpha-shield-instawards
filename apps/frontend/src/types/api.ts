// Tipos tomados del contrato leido en alpha-shield-backend (shared/types.ts, wallet-service, migraciones).
export type Network = "mainnet" | "devnet" | "testnet";
export type RiskLevel = "low" | "moderate" | "high" | "critical";
export type Recommendation = "safe_to_review" | "review_before_signing" | "do_not_sign" | "cannot_assess";
export type Severity = "info" | "low" | "medium" | "high" | "critical";
export interface Transfer { type: "sol" | "spl_token"; from: string; to: string; amount: string; mint?: string; decimals?: number }
export interface AuthorityChange { account: string; authority_type: string; current_authority: string; new_authority: string }
export interface Finding { code: string; severity: Severity; title: string; description: string; evidence: { source: string; detail?: string }[]; score_impact: number; recommendation: Recommendation }
export interface SimulationResult { status: "success" | "failed" | "error" | "unavailable"; error: { code?: string; message: string } | null; logs: string[]; compute_units_consumed: number | null; accounts_changed: { pubkey: string; reason: string }[] | null; duration_ms: number }
export interface Analysis {
  analysis_id: string; created_at: string; network: Network; wallet_address: string;
  transaction_summary: { signers: string[]; programs: { program_id: string; known: boolean; reputation: string; instruction_count: number }[]; accounts: number; address_lookup_tables: number; transfers: Transfer[]; authority_changes: AuthorityChange[]; unknown_instructions: { index: number; program_id: string; classification: string }[] };
  risk_score: number; risk_level: RiskLevel; simulation: SimulationResult; findings: Finding[]; recommendation: Recommendation; limitations: string[]; explanation: string | null;
}
export interface AnalyzeInput { network: Network; wallet_address: string; transaction: string }
export interface Wallet { id: string; address: string; network: Network; label: string | null; created_at: string }
export interface Indicator { id: string; indicator_type: string; value: string; severity: Severity; confidence: number; status: string; source: string; detected_at: string }
export interface TxStatus { signature: string; network: Network; status: string; confirmation: string | null; slot: number | null; error: unknown }
export interface ThreatReport { indicator_type: "wallet" | "program" | "domain" | "token_mint" | "url"; value: string; severity: Severity; confidence: number; source: string }

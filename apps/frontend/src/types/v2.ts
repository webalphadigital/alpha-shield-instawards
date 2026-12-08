export type V2Namespace = "solana" | "eip155";
export type V2RiskLevel = "low" | "moderate" | "high" | "critical";
export type V2Recommendation =
  | "safe_to_review"
  | "review_before_signing"
  | "do_not_sign"
  | "cannot_assess";

export interface V2Network {
  network_id: string;
  namespace: V2Namespace;
  reference: string;
  name: string;
  lifecycle: "development" | "enabled" | "disabled";
  enabled: boolean;
  capabilities: {
    transaction_analysis: boolean;
    simulation: boolean;
    wallet_signing_handoff: boolean;
    wallet_analysis?: boolean;
    simulation_method?: "solana_simulate_transaction" | "evm_eth_call_preview";
  };
}

export interface V2TransactionEnvelope {
  network_id: string;
  wallet_address: string;
  payload: {
    format: string;
    unsigned: string;
  };
}

export interface V2Operation {
  kind:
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
  index: number;
  asset_id?: string;
  amount?: string;
  from?: string;
  to?: string;
  spender?: string;
  contract_or_program?: string;
  method_or_instruction?: string;
  decoded: boolean;
  metadata: Record<string, unknown>;
}

export interface V2Finding {
  code: string;
  severity: "info" | "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  score_impact: number;
  recommendation: V2Recommendation;
  evidence: Array<{
    source: string;
    observed_at: string;
    network_id?: string | null;
    indicator_type?: string;
    confidence: number | null;
    detail: string;
    reference?: string;
    indicator_status?: "reported" | "suspected" | "confirmed";
    severity?: "info" | "low" | "medium" | "high" | "critical";
  }>;
}

export interface V2Simulation {
  status: "success" | "failed" | "error" | "unavailable";
  provider: string | null;
  duration_ms: number;
  error_code: string | null;
  error_message: string | null;
  logs: string[];
  state_changes: Array<Record<string, unknown>> | null;
  limitations: string[];
}

export interface V2AnalysisResponse {
  analysis_id: string;
  created_at: string;
  network_id: string;
  wallet_address: string;
  transaction_fingerprint: string;
  adapter_version: string;
  policy_version: string;
  transaction: {
    network_id: string;
    adapter_id: string;
    adapter_version: string;
    transaction_fingerprint: string;
    wallet_address: string;
    required_signers: string[];
    operations: V2Operation[];
    involved_addresses: string[];
    unknown_operation_count: number;
    metadata: Record<string, unknown>;
  };
  risk: {
    score: number;
    level: V2RiskLevel;
    recommendation: V2Recommendation;
    policy_version: string;
    findings: V2Finding[];
    limitations: string[];
  };
  simulation: V2Simulation;
}

export interface V2WalletAnalysisResponse {
  network_id: string;
  network_name?: string;
  namespace?: "solana" | "eip155";
  wallet_address: string;
  analyzed_at: string;
  account: {
    exists: boolean | null;
    /** Exact integer as a string: balances can exceed Number.MAX_SAFE_INTEGER. */
    lamports: string | null;
    owner_program: string | null;
    executable: boolean | null;
    data_size_bytes: number | null;
    native_balance?: string | null;
    native_symbol?: string;
    is_contract?: boolean | null;
    /** EVM account nonce: outgoing transactions sent by this address. Not a transaction history. */
    nonce?: number | null;
    block_reference?: string | null;
  };
  activity: {
    recent_signatures: Array<{
      signature: string;
      slot: number;
      block_time: number | null;
      confirmation_status: string | null;
      error: unknown;
    }>;
    returned_count: number | null;
    history_available?: boolean;
  };
  tokens: {
    items: Array<{
      mint: string | null;
      token_program: string;
      amount: string | null;
      decimals: number | null;
      ui_amount: string | null;
    }>;
    count: number;
    complete: boolean;
  };
  threat_intelligence: {
    status: "available" | "unavailable";
    matches: Array<{
      network_id: string | null;
      indicator_type: string;
      status: string;
      severity: string;
      confidence: number | null;
      source: string;
      detected_at: string;
      expires_at: string | null;
    }>;
  };
  risk: {
    score: number;
    level: "low" | "moderate" | "high" | "critical";
    recommendation: string;
    basis: string;
  };
  limitations: string[];
}

export interface V2AnalysisExplanation {
  summary: string;
  explanation: string;
  key_points: string[];
  recommendation: V2Recommendation;
  provider: "openai" | "deterministic";
  model: string | null;
  limitations: string[];
}

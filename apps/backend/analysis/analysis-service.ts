import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseTransaction, assertRequestedWalletIsSigner } from "../parser/solana-parser.js";
import { simulateTransaction } from "../../adapters/solana/rpc.js";
import { evaluateRisk } from "../risk-engine/risk-engine.js";
import { ThreatIntelligenceService } from "../threat-intelligence/threat-service.js";
import type { AppConfig } from "../../config.js";
import type { AnalysisResult, Network, SimulationResult } from "../../shared/types.js";
import { badRequest, notFound } from "../../shared/errors.js";

const TRANSFER_DESTINATION_PROGRAMS = new Set(["11111111111111111111111111111111"]);

export class AnalysisService {
  constructor(
    private readonly config: AppConfig,
    private readonly supabase: SupabaseClient,
    private readonly threats: ThreatIntelligenceService
  ) {}

  async analyze(userId: string, input: { network: Network; wallet_address: string; transaction: string }): Promise<AnalysisResult> {
    const parsed = parseTransaction(input.transaction, input.network, this.config.MAX_TRANSACTION_BYTES);
    assertRequestedWalletIsSigner(parsed, input.wallet_address);

    const destinations = parsed.transfers
      .filter((transfer) => transfer.type === "sol")
      .map((transfer) => transfer.to)
      .filter((address) => !TRANSFER_DESTINATION_PROGRAMS.has(address));

    const { programReputation, destinationReputation } = await this.threats.lookupProgramsAndDestinations(
      parsed.programs,
      destinations
    );

    let simulation: SimulationResult;
    try {
      simulation = await simulateTransaction(this.config, input.network, input.transaction);
    } catch {
      simulation = {
        status: "unavailable",
        error: { code: "RPC_UNAVAILABLE", message: "Solana RPC is unavailable" },
        logs: [],
        compute_units_consumed: null,
        accounts_changed: null,
        duration_ms: 0
      };
    }

    const risk = evaluateRisk({ parsed, simulation, programReputation, destinationReputation });
    const analysisId = randomUUID();
    const createdAt = new Date().toISOString();

    const recommendation =
      risk.level === "critical"
        ? "do_not_sign"
        : risk.findings.some((finding) => finding.recommendation === "cannot_assess")
          ? "cannot_assess"
          : risk.level === "high" || risk.level === "moderate"
            ? "review_before_signing"
            : "safe_to_review";

    const result: AnalysisResult = {
      analysis_id: analysisId,
      created_at: createdAt,
      network: input.network,
      wallet_address: input.wallet_address,
      transaction_summary: {
        signers: parsed.signers,
        programs: parsed.programs.map((programId) => ({
          program_id: programId,
          known: Boolean(programReputation[programId] && programReputation[programId].status !== "unknown"),
          reputation: programReputation[programId]?.status ?? "unknown",
          instruction_count: parsed.instructions.filter((instruction) => instruction.program_id === programId).length
        })),
        accounts: parsed.accounts.length,
        address_lookup_tables: parsed.address_lookup_tables.length,
        transfers: parsed.transfers,
        authority_changes: parsed.authority_changes,
        unknown_instructions: parsed.instructions.filter((instruction) => instruction.classification === "unknown")
      },
      risk_score: risk.score,
      risk_level: risk.level,
      simulation,
      findings: risk.findings,
      recommendation,
      limitations: risk.limitations,
      explanation: null
    };

    const { error } = await this.supabase.from("analyses").insert({
      id: analysisId,
      user_id: userId,
      wallet_address: input.wallet_address,
      network: input.network,
      risk_score: risk.score,
      risk_level: risk.level,
      recommendation,
      status: "completed",
      transaction_summary: result.transaction_summary,
      risk_breakdown: risk.breakdown,
      limitations: risk.limitations,
      findings: risk.findings
    });
    if (error) throw new Error(`Failed to persist analysis: ${error.message}`);

    return result;
  }

  async getById(userId: string, analysisId: string): Promise<AnalysisResult> {
    const { data, error } = await this.supabase
      .from("analyses")
      .select("*")
      .eq("id", analysisId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(`Failed to load analysis: ${error.message}`);
    if (!data) throw notFound("Analysis not found");
    return this.mapRow(data);
  }

  async listHistory(userId: string, limit: number, offset: number): Promise<AnalysisResult[]> {
    const { data, error } = await this.supabase
      .from("analyses")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) throw new Error(`Failed to load history: ${error.message}`);
    return (data ?? []).map((row) => this.mapRow(row));
  }

  private mapRow(row: Record<string, unknown>): AnalysisResult {
    if (!row.id || !row.network || !row.wallet_address) throw badRequest("Stored analysis is incomplete");
    return {
      analysis_id: String(row.id),
      created_at: String(row.created_at),
      network: row.network as Network,
      wallet_address: String(row.wallet_address),
      transaction_summary: (row.transaction_summary ?? {}) as AnalysisResult["transaction_summary"],
      risk_score: Number(row.risk_score ?? 0),
      risk_level: (row.risk_level ?? "low") as AnalysisResult["risk_level"],
      simulation: {
        status: "unavailable",
        error: null,
        logs: [],
        compute_units_consumed: null,
        accounts_changed: null,
        duration_ms: 0
      },
      findings: (row.findings ?? []) as AnalysisResult["findings"],
      recommendation: (row.recommendation ?? "cannot_assess") as AnalysisResult["recommendation"],
      limitations: (row.limitations ?? []) as string[],
      explanation: null
    };
  }
}

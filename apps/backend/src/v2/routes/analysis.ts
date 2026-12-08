import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { configuredNetworks, getRpcEndpoint, type V2Config } from "../config.js";
import { createV2UserClient } from "../supabase.js";
import { badRequest, V2AppError } from "../errors.js";
import { resolveAdapter } from "../adapters/registry.js";
import { listAvailableNetworks } from "../networks/registry.js";
import { evaluateNormalizedRisk, RISK_POLICY_VERSION } from "../core/risk-engine.js";
import type { FindingEvidence, NormalizedTransaction, TransactionEnvelope } from "../core/contracts.js";
import { explainAnalysis } from "../ai/explainer.js";

const analyzeSchema = z.object({
  network_id: z.string().min(1).max(64),
  wallet_address: z.string().min(1).max(128),
  payload: z.object({
    format: z.string().min(1).max(80),
    unsigned: z.string().min(1).max(100_000)
  }).strict()
}).strict();


export async function v2AnalysisRoutes(app: FastifyInstance, config: V2Config): Promise<void> {
  app.get("/networks", async () => ({
    networks: listAvailableNetworks(config.NODE_ENV, configuredNetworks(config))
  }));

  app.get("/analyses", async (request) => {
    const query = z.object({
      limit: z.coerce.number().int().min(1).max(100).default(20),
      offset: z.coerce.number().int().min(0).default(0)
    }).safeParse(request.query);
    if (!query.success) throw badRequest("Invalid analysis history query.", query.error.flatten());
    const supabase = createV2UserClient(config, request.accessToken!);
    const { data, error } = await supabase
      .from("analyses_v2")
      .select("id,created_at,network_id,wallet_address,transaction_fingerprint,adapter_version,policy_version,risk_score,risk_level,recommendation,normalized_transaction,findings,simulation,limitations")
      .order("created_at", { ascending: false })
      .range(query.data.offset, query.data.offset + query.data.limit - 1);
    if (error) throw new Error("Failed to load analysis history.");
    return { analyses: (data ?? []).map((row) => ({
      analysis_id: row.id,
      created_at: row.created_at,
      network_id: row.network_id,
      wallet_address: row.wallet_address,
      transaction_fingerprint: row.transaction_fingerprint,
      adapter_version: row.adapter_version,
      policy_version: row.policy_version,
      transaction: row.normalized_transaction,
      risk: {
        score: row.risk_score,
        level: row.risk_level,
        recommendation: row.recommendation,
        policy_version: row.policy_version,
        findings: row.findings,
        limitations: row.limitations
      },
      simulation: row.simulation
    })) };
  });

  app.get("/analyses/:analysisId", async (request) => {
    const params = z.object({ analysisId: z.string().uuid() }).safeParse(request.params);
    if (!params.success) throw badRequest("Invalid analysis ID.");
    const supabase = createV2UserClient(config, request.accessToken!);
    const { data, error } = await supabase
      .from("analyses_v2")
      .select("id,created_at,network_id,wallet_address,transaction_fingerprint,adapter_version,policy_version,risk_score,risk_level,recommendation,normalized_transaction,findings,simulation,limitations")
      .eq("id", params.data.analysisId)
      .maybeSingle();
    if (error) throw new Error("Failed to load analysis.");
    if (!data) throw new V2AppError(404, "NOT_FOUND", "Analysis not found.");
    return {
      analysis_id: data.id,
      created_at: data.created_at,
      network_id: data.network_id,
      wallet_address: data.wallet_address,
      transaction_fingerprint: data.transaction_fingerprint,
      adapter_version: data.adapter_version,
      policy_version: data.policy_version,
      transaction: data.normalized_transaction,
      risk: {
        score: data.risk_score,
        level: data.risk_level,
        recommendation: data.recommendation,
        policy_version: data.policy_version,
        findings: data.findings,
        limitations: data.limitations
      },
      simulation: data.simulation
    };
  });

  // The explanation is derived on demand from the stored analysis; it never changes score or recommendation.
  app.post("/analyses/:analysisId/explanation", async (request) => {
    const params = z.object({ analysisId: z.string().uuid() }).safeParse(request.params);
    if (!params.success) throw badRequest("Invalid analysis ID.");
    const body = z.object({ language: z.enum(["es", "en"]).default("es") }).strict().safeParse(request.body ?? {});
    if (!body.success) throw badRequest("Invalid explanation request.", body.error.flatten());
    const supabase = createV2UserClient(config, request.accessToken!);
    const { data, error } = await supabase
      .from("analyses_v2")
      .select("id,network_id,risk_score,risk_level,recommendation,normalized_transaction,findings,simulation,limitations")
      .eq("id", params.data.analysisId)
      .maybeSingle();
    if (error) throw new Error("Failed to load analysis.");
    if (!data) throw new V2AppError(404, "NOT_FOUND", "Analysis not found.");
    const explanation = await explainAnalysis({
      network_id: data.network_id,
      risk: { score: data.risk_score, level: data.risk_level, recommendation: data.recommendation, findings: data.findings ?? [], limitations: data.limitations ?? [] },
      operations: data.normalized_transaction?.operations ?? [],
      simulation: { status: data.simulation?.status ?? "unavailable", error_code: data.simulation?.error_code ?? null, error_message: data.simulation?.error_message ?? null }
    }, config, body.data.language);
    return { analysis_id: data.id, explanation };
  });

  app.post("/analyses", async (request, reply) => {
    const parsedInput = analyzeSchema.safeParse(request.body);
    if (!parsedInput.success) {
      throw badRequest("Invalid analysis request.", parsedInput.error.flatten());
    }

    const envelope: TransactionEnvelope = parsedInput.data;
    let adapter;
    try {
      adapter = resolveAdapter(envelope.network_id, config.NODE_ENV, configuredNetworks(config));
      adapter.validateEnvelope(envelope);
    } catch (error) {
      throw badRequest(error instanceof Error ? error.message : "Unsupported network or transaction payload.");
    }

    let rpcEndpoint: string;
    try {
      rpcEndpoint = getRpcEndpoint(envelope.network_id, config);
    } catch (error) {
      throw badRequest(error instanceof Error ? error.message : "No RPC endpoint is configured for this network.");
    }
    const adapterContext = {
      rpc_endpoint: rpcEndpoint,
      timeout_ms: config.SOLANA_RPC_TIMEOUT_MS
    };

    let normalized: NormalizedTransaction;
    try {
      normalized = await adapter.parseUnsignedTransaction(envelope, adapterContext);
      adapter.assertWalletAuthorization(normalized, envelope.wallet_address);
    } catch (error) {
      throw badRequest(error instanceof Error ? error.message : "Transaction could not be parsed safely.");
    }

    const simulation = await adapter.simulate(envelope, normalized, adapterContext);

    const supabase = createV2UserClient(config, request.accessToken!);
    const addresses = [...new Set(normalized.involved_addresses)].slice(0, 100);
    let threatEvidence: FindingEvidence[] = [];
    let threatIntelligenceStatus: "available" | "unavailable" = "available";

    if (addresses.length > 0) {
      let threatQuery = supabase
        .from("threat_indicators")
        .select("value,network_id,indicator_type,status,severity,confidence,source,detected_at,expires_at,active")
        .eq("active", true);

      if (normalized.network_id.startsWith("eip155:")) {
        // EVM addresses are hex and case-insensitive; ilike avoids checksum-case misses.
        const addressFilters = addresses.map((address) => `value.ilike.${address}`).join(",");
        threatQuery = threatQuery.eq("network_id", normalized.network_id).or(addressFilters) as typeof threatQuery;
      } else {
        // Solana base58 addresses are case-sensitive. Legacy unscoped indicators
        // are retained for Solana only; they never leak into EVM lookups.
        threatQuery = threatQuery
          .or(`network_id.eq.${normalized.network_id},network_id.is.null`)
          .in("value", addresses) as typeof threatQuery;
      }

      const { data, error } = await threatQuery

      if (error) {
        // Threat intelligence lookup failure is explicitly represented as a limitation,
        // never silently interpreted as a clean reputation result.
        threatIntelligenceStatus = "unavailable";
      } else {
        const now = Date.now();
        threatEvidence = (data ?? [])
          .filter((row) => !row.expires_at || new Date(row.expires_at).getTime() > now)
          .map((row) => ({
            source: row.source,
            observed_at: row.detected_at,
            network_id: row.network_id ?? null,
            indicator_type: row.indicator_type,
            confidence: row.confidence == null ? null : Number(row.confidence),
            detail: `Indicator status: ${row.status}; severity: ${row.severity}.`,
            reference: row.value,
            indicator_status: row.status as "reported" | "suspected" | "confirmed",
            severity: row.severity as "info" | "low" | "medium" | "high" | "critical"
          }));
      }
    }

    const assessment = evaluateNormalizedRisk({
      transaction: normalized,
      simulation,
      threat_evidence: threatEvidence,
      threat_intelligence_status: threatIntelligenceStatus
    });

    const { data: stored, error: persistError } = await supabase
      .from("analyses_v2")
      .insert({
        user_id: request.user!.id,
        network_id: normalized.network_id,
        namespace: adapter.network.namespace,
        chain_reference: adapter.network.reference,
        wallet_address: normalized.wallet_address,
        transaction_fingerprint: normalized.transaction_fingerprint,
        adapter_id: normalized.adapter_id,
        adapter_version: normalized.adapter_version,
        policy_version: RISK_POLICY_VERSION,
        risk_score: assessment.score,
        risk_level: assessment.level,
        recommendation: assessment.recommendation,
        normalized_transaction: normalized,
        findings: assessment.findings,
        simulation,
        limitations: assessment.limitations
      })
      .select("id,created_at")
      .single();

    if (persistError || !stored) {
      throw new Error(`Failed to persist v2 analysis: ${persistError?.message ?? "unknown database error"}`);
    }

    return reply.status(201).send({
      analysis_id: stored.id,
      created_at: stored.created_at,
      network_id: normalized.network_id,
      wallet_address: normalized.wallet_address,
      transaction_fingerprint: normalized.transaction_fingerprint,
      adapter_version: normalized.adapter_version,
      policy_version: assessment.policy_version,
      transaction: normalized,
      risk: assessment,
      simulation
    });
  });
}

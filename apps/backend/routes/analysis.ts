import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../../config.js";
import { getSupabaseUserClient } from "../../adapters/supabase/client.js";
import { AnalysisService } from "../../modules/analysis/analysis-service.js";
import { ThreatIntelligenceService } from "../../modules/threat-intelligence/threat-service.js";
import { OpenAiCompatibleExplainer } from "../../modules/ai-explainer/ai-explainer.js";
import { analyzeSchema, paginationSchema } from "../schemas.js";
import { notFound } from "../../shared/errors.js";

export async function analysisRoutes(app: FastifyInstance, config: AppConfig): Promise<void> {
  const supabase = getSupabaseUserClient(config, "server-context");
  const threats = new ThreatIntelligenceService(supabase);
  const analysisService = new AnalysisService(config, supabase, threats);
  const explainer = new OpenAiCompatibleExplainer(config);

  app.post("/analyze", async (request, reply) => {
    const input = analyzeSchema.parse(request.body);
    const result = await analysisService.analyze(request.user!.id, input);
    return reply.status(201).send(result);
  });

  app.get("/analyze/:id", async (request) => {
    const { id } = request.params as { id: string };
    return analysisService.getById(request.user!.id, id);
  });

  app.post("/analyze/:id/explanation", async (request) => {
    const { id } = request.params as { id: string };
    const analysis = await analysisService.getById(request.user!.id, id);
    const explanation = await explainer.explain(analysis);
    await supabase.from("analyses").update({ explanation: explanation.explanation }).eq("id", id).eq("user_id", request.user!.id);
    return { analysis_id: id, explanation };
  });

  app.get("/history", async (request) => {
    const pagination = paginationSchema.parse(request.query ?? {});
    const analyses = await analysisService.listHistory(request.user!.id, pagination.limit, pagination.offset);
    return { analyses, pagination };
  });
}

import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../../config.js";
import { getSupabaseUserClient } from "../../adapters/supabase/client.js";
import { ThreatIntelligenceService } from "../../modules/threat-intelligence/threat-service.js";
import { threatReportSchema } from "../schemas.js";

export async function threatRoutes(app: FastifyInstance, config: AppConfig): Promise<void> {
  const threats = new ThreatIntelligenceService(getSupabaseUserClient(config, "server-context"));

  app.get("/threats/:address", async (request) => {
    const { address } = request.params as { address: string };
    const indicators = await threats.lookupAddress(address);
    return {
      address,
      assessment: indicators.length === 0 ? "unknown" : "reported_or_higher",
      indicators
    };
  });

  app.post("/threats/report", async (request, reply) => {
    const input = threatReportSchema.parse(request.body);
    const indicator = await threats.reportIndicator({
      ...input,
      source: `user_report:${request.user!.id}`
    });
    return reply.status(201).send({ indicator });
  });
}

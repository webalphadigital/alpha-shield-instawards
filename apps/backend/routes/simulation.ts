import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../../config.js";
import { getSupabaseUserClient } from "../../adapters/supabase/client.js";
import { simulateTransaction } from "../../adapters/solana/rpc.js";
import { simulationSchema } from "../schemas.js";
import { randomUUID } from "node:crypto";
import { notFound } from "../../shared/errors.js";

interface SimulationRow {
  id: string;
  status: string;
  error: unknown;
  logs: string[];
  compute_units_consumed: number | null;
  accounts_changed: unknown;
  duration_ms: number;
  created_at: string;
}

export async function simulationRoutes(app: FastifyInstance, config: AppConfig): Promise<void> {
  const supabase = getSupabaseUserClient(config, "server-context");

  app.post("/simulation", async (request, reply) => {
    const input = simulationSchema.parse(request.body);
    const result = await simulateTransaction(config, input.network, input.transaction);
    const id = randomUUID();

    await supabase.from("simulations").insert({
      id,
      user_id: request.user!.id,
      network: input.network,
      status: result.status,
      error: result.error,
      logs: result.logs,
      compute_units_consumed: result.compute_units_consumed,
      accounts_changed: result.accounts_changed,
      duration_ms: result.duration_ms
    });

    return reply.status(201).send({ simulation_id: id, ...result });
  });

  app.get("/simulation/:id", async (request) => {
    const { id } = request.params as { id: string };
    const { data, error } = await supabase
      .from("simulations")
      .select("id,status,error,logs,compute_units_consumed,accounts_changed,duration_ms,created_at")
      .eq("id", id)
      .eq("user_id", request.user!.id)
      .maybeSingle();
    if (error) throw new Error(`Failed to load simulation: ${error.message}`);
    if (!data) throw notFound("Simulation not found");
    return data as SimulationRow;
  });
}

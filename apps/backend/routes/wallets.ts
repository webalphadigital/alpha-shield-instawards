import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../../config.js";
import { getSupabaseUserClient } from "../../adapters/supabase/client.js";
import { WalletService } from "../../modules/wallets/wallet-service.js";
import { registerWalletSchema } from "../schemas.js";

export async function walletRoutes(app: FastifyInstance, config: AppConfig): Promise<void> {
  const service = new WalletService(getSupabaseUserClient(config, "server-context"));

  app.post("/wallets/register", async (request, reply) => {
    const input = registerWalletSchema.parse(request.body);
    const wallet = await service.register(request.user!.id, input);
    return reply.status(201).send({ wallet });
  });

  app.get("/wallets", async (request) => {
    const wallets = await service.list(request.user!.id);
    return { wallets };
  });

  app.delete("/wallets/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    await service.remove(request.user!.id, id);
    return reply.status(204).send();
  });
}

import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import sensible from "@fastify/sensible";
import { loadConfig } from "./config.js";
import { registerErrorHandler } from "./middleware/errorHandler.js";
import { requireAuth } from "./middleware/auth.js";
import { walletRoutes } from "./api/routes/wallets.js";
import { analysisRoutes } from "./api/routes/analysis.js";
import { simulationRoutes } from "./api/routes/simulation.js";
import { transactionRoutes } from "./api/routes/transactions.js";
import { threatRoutes } from "./api/routes/threats.js";

export async function buildApp(env: NodeJS.ProcessEnv = process.env) {
  const config = loadConfig(env);
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: ["req.headers.authorization", "req.body.transaction", "req.body.wallet_address"]
    },
    bodyLimit: 1_048_576
  });

  await app.register(cors, {
    origin: config.CORS_ORIGINS.split(",").map((value) => value.trim()),
    credentials: true
  });

  await app.register(rateLimit, {
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW_MS,
    keyGenerator: (request) => request.user?.id ?? request.ip
  });

  await app.register(sensible);
  registerErrorHandler(app);

  app.get("/health", async () => ({ status: "ok", service: "alpha-shield-backend", version: "0.1.0" }));

  const authenticate = requireAuth(config);
  const prefixed = { prefix: "/api/v1" };

  app.register(async function privateRoutes(instance) {
    instance.addHook("preHandler", authenticate);
    await instance.register(walletRoutes.bind(null, instance, config));
    await instance.register(analysisRoutes.bind(null, instance, config));
    await instance.register(simulationRoutes.bind(null, instance, config));
    await instance.register(transactionRoutes.bind(null, instance, config));
    await instance.register(threatRoutes.bind(null, instance, config));
  }, prefixed);

  return { app, config };
}

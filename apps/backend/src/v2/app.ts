import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { timingSafeEqual } from "node:crypto";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import sensible from "@fastify/sensible";
import { loadV2Config, type V2Config } from "./config.js";
import { createV2AdminClient } from "./supabase.js";
import { unauthorized, V2AppError } from "./errors.js";
import { v2AnalysisRoutes } from "./routes/analysis.js";
import { v2ThreatRoutes } from "./routes/threats.js";
import { v2WalletRoutes } from "./routes/wallets.js";
import { syncOfacSdnFeed } from "./threat-intelligence/ofac-feed.js";

async function authenticate(
  request: FastifyRequest,
  _reply: FastifyReply,
  config: V2Config
): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw unauthorized("Missing Bearer token.");
  const token = header.slice(7).trim();
  if (!token) throw unauthorized("Missing Bearer token.");

  const admin = createV2AdminClient(config);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw unauthorized("Invalid or expired access token.");

  request.user = { id: data.user.id, email: data.user.email ?? null };
  request.accessToken = token;
}

export async function buildV2App(env: NodeJS.ProcessEnv = process.env) {
  const config = loadV2Config(env);
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: [
        "req.headers.authorization",
        "req.body.wallet_address",
        "req.body.payload.unsigned"
      ]
    },
    bodyLimit: 256 * 1024,
    // Never `true` or a hop count: X-Forwarded-For counts only when the peer is a listed proxy.
    trustProxy: config.TRUSTED_PROXIES || false
  });
  const routes: string[] = [];
  app.addHook("onRoute", (route) => {
    for (const method of [route.method].flat()) if (method !== "HEAD" && method !== "OPTIONS") routes.push(`${method} ${route.url}`);
  });

  await app.register(cors, {
    origin: config.CORS_ORIGINS.split(",").map((value) => value.trim()),
    credentials: true
  });
  // Two counters: per client IP before authentication (protects the token check itself),
  // then per authenticated user, so users behind one address do not share a budget.
  await app.register(rateLimit, {
    max: config.RATE_LIMIT_IP_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW_MS,
    keyGenerator: (request) => `ip:${request.ip}`
  });
  const userRateLimit = app.createRateLimit({
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW_MS,
    keyGenerator: (request) => `user:${request.user!.id}`
  });
  await app.register(sensible);

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof V2AppError) {
      return reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, details: error.details ?? null }
      });
    }
    request.log.error({ err: error }, "Alpha Shield v2 request failed");
    const statusCode = typeof (error as { statusCode?: unknown }).statusCode === "number"
      ? (error as { statusCode: number }).statusCode
      : 500;
    return reply.status(statusCode).send({
      error: {
        code: statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
        message: statusCode >= 500 ? "The request could not be completed." : (error instanceof Error ? error.message : "Invalid request.")
      }
    });
  });

  app.post("/internal/threat-intelligence/sync/ofac", async (request, reply) => {
    const expected = config.THREAT_FEED_SYNC_TOKEN;
    const supplied = request.headers["x-alpha-feed-token"];
    if (!expected || typeof supplied !== "string") {
      return reply.status(503).send({ error: { code: "SYNC_NOT_CONFIGURED", message: "Threat feed sync is not configured." } });
    }
    const expectedBytes = Buffer.from(expected);
    const suppliedBytes = Buffer.from(supplied);
    if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
      return reply.status(401).send({ error: { code: "UNAUTHORIZED", message: "Invalid sync token." } });
    }
    const admin = createV2AdminClient(config);
    try {
      const result = await syncOfacSdnFeed({
        supabase: admin,
        sourceUrl: config.THREAT_FEED_OFAC_URL,
        maxAgeHours: config.THREAT_FEED_MAX_AGE_HOURS,
        maxPublicationAgeHours: config.THREAT_FEED_MAX_PUBLICATION_AGE_HOURS,
        timeoutMs: config.THREAT_FEED_TIMEOUT_MS
      });
      return { status: "succeeded", source: "ofac_sdn", ...result };
    } catch (error) {
      request.log.error({ err: error }, "OFAC threat feed sync failed");
      return reply.status(502).send({ error: { code: "THREAT_FEED_SYNC_FAILED", message: "OFAC feed could not be synchronized; previous active generation was preserved." } });
    }
  });

  app.get("/health", { config: { rateLimit: false } }, async () => ({
    status: "ok",
    service: "alpha-shield-backend-v2",
    version: "2.0.0"
  }));

  app.register(async (instance) => {
    instance.addHook("preHandler", async (request, reply) => {
      await authenticate(request, reply, config);
      const limit = await userRateLimit(request);
      if (limit.isAllowed) return;
      reply.header("x-ratelimit-limit", limit.max).header("x-ratelimit-remaining", limit.remaining).header("x-ratelimit-reset", limit.ttlInSeconds);
      if (limit.isExceeded) {
        reply.header("retry-after", limit.ttlInSeconds);
        throw new V2AppError(429, "RATE_LIMITED", "Too many requests. Try again later.");
      }
    });
    await instance.register(async (routes) => v2AnalysisRoutes(routes, config));
    await instance.register(async (routes) => v2ThreatRoutes(routes, config));
    await instance.register(async (routes) => v2WalletRoutes(routes, config));
  }, { prefix: "/api/v2" });

  if (config.NODE_ENV === "production" && !config.TRUSTED_PROXIES) {
    app.log.warn("TRUSTED_PROXIES is empty: behind a reverse proxy all clients share the per-IP rate limit.");
  }
  return { app, config, routes };
}

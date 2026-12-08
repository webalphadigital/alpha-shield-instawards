import type { FastifyInstance } from "fastify";
import { AppError } from "../shared/errors.js";

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      request.log.warn({ code: error.code, status: error.statusCode }, error.message);
      return reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message, details: error.details ?? null }
      });
    }

    const validation = (error as { validation?: unknown }).validation;
    if (validation) {
      return reply.status(400).send({
        error: { code: "VALIDATION_ERROR", message: "Invalid request", details: validation }
      });
    }

    if (error.statusCode === 429) {
      return reply.status(429).send({
        error: { code: "RATE_LIMITED", message: "Too many requests. Please retry later." }
      });
    }

    request.log.error({ err: error }, "Unhandled error");
    return reply.status(500).send({
      error: { code: "INTERNAL_ERROR", message: "Unexpected server error" }
    });
  });

  app.setNotFoundHandler((_request, reply) => {
    reply.status(404).send({
      error: { code: "NOT_FOUND", message: "Endpoint not found" }
    });
  });
}

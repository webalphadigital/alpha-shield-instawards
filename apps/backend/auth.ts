import type { FastifyReply, FastifyRequest } from "fastify";
import { getSupabaseAdmin } from "../adapters/supabase/client.js";
import { unauthorized } from "../shared/errors.js";
import type { AppConfig } from "../config.js";

export interface AuthenticatedUser {
  id: string;
  email: string | null;
}

declare module "fastify" {
  interface FastifyRequest {
    user?: AuthenticatedUser;
    accessToken?: string;
  }
}

export function requireAuth(config: AppConfig) {
  return async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw unauthorized("Missing Bearer token");
    }
    const accessToken = header.slice(7).trim();
    const supabase = getSupabaseAdmin(config);
    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error || !data.user) {
      throw unauthorized("Invalid or expired token");
    }
    request.user = { id: data.user.id, email: data.user.email ?? null };
    request.accessToken = accessToken;
  };
}

import type { FastifyInstance } from "fastify";
import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { createV2UserClient } from "../supabase.js";
import { badRequest, V2AppError } from "../errors.js";
import { getNetwork } from "../networks/registry.js";
import type { V2Config } from "../config.js";

const reportSchema = z.object({
  network_id: z.string().min(1).max(64),
  indicator_type: z.enum(["wallet", "program", "token_mint"]),
  value: z.string().trim().min(1).max(128),
  // "critical" is reserved for verified feeds; enforced by RLS (migration 0007).
  severity: z.enum(["info", "low", "medium", "high"]),
  note: z.string().trim().max(1000).optional()
}).strict();

function isSolanaPublicKey(value: string): boolean {
  try {
    const key = new PublicKey(value);
    return key.toBase58() === value;
  } catch {
    return false;
  }
}

export async function v2ThreatRoutes(app: FastifyInstance, config: V2Config): Promise<void> {
  app.post("/threat-reports", async (request, reply) => {
    const parsed = reportSchema.safeParse(request.body);
    if (!parsed.success) throw badRequest("Invalid threat report.", parsed.error.flatten());

    const input = parsed.data;
    const network = getNetwork(input.network_id);
    if (!network) throw badRequest("Unsupported threat indicator network.");

    if (network.namespace === "eip155") {
      if (!/^0x[a-fA-F0-9]{40}$/.test(input.value)) {
        throw badRequest("EVM threat indicators must be valid 20-byte hexadecimal addresses.");
      }
    } else if (!isSolanaPublicKey(input.value)) {
      throw badRequest("Solana threat indicators must be canonical base58 public keys.");
    }

    const supabase = createV2UserClient(config, request.accessToken!);
    const { data, error } = await supabase
      .from("threat_indicators")
      .insert({
        network_id: input.network_id,
        indicator_type: input.indicator_type,
        value: network.namespace === "eip155" ? input.value.toLowerCase() : input.value,
        severity: input.severity,
        // User submissions are reports, not verified threat intelligence.
        // Keep their confidence low until independently corroborated.
        confidence: 0.25,
        status: "reported",
        source: `user_report:${request.user!.id}`,
        evidence: {
          report_note: input.note ?? null,
          verification: "unverified_user_submission"
        }
      })
      .select("id,network_id,indicator_type,value,severity,confidence,status,source,detected_at,expires_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        throw badRequest("This account has already submitted this indicator for this network.");
      }
      if (error.code === "42501") {
        throw new V2AppError(403, "FORBIDDEN", "Threat report was rejected by the database security policy.");
      }
      throw new Error("Threat report could not be stored.");
    }

    return reply.status(201).send({ indicator: data });
  });
}

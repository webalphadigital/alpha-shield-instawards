import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  SOLANA_RPC_URL_DEVNET: z.string().url().default("https://api.devnet.solana.com"),
  SOLANA_RPC_URL_MAINNET: z.string().url().default("https://api.mainnet-beta.solana.com"),
  EVM_RPC_URL_ETHEREUM: z.string().url().optional(),
  EVM_RPC_URL_BASE: z.string().url().optional(),
  EVM_RPC_URL_CELO: z.string().url().optional(),
  /** Release gate: Solana Mainnet stays hidden unless explicitly enabled after its test suite passes. */
  ENABLE_SOLANA_MAINNET: z.enum(["true", "false"]).default("false"),
  EVM_RPC_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  SOLANA_RPC_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  /**
   * Comma-separated addresses or CIDR ranges of the reverse proxies in front of this server
   * (presets: loopback, linklocal, uniquelocal). Empty (default) ignores X-Forwarded-For.
   * The header is read only when the connecting peer is in this list, and the client IP is the
   * right-most address that is not a trusted proxy, so client-supplied entries are never used.
   */
  TRUSTED_PROXIES: z.string().trim().default("").refine(
    (value) => value.split(",").every((entry) => !/\/0+$/.test(entry.trim()) && !/^(true|\*)$/i.test(entry.trim())),
    "TRUSTED_PROXIES must list specific proxy ranges, not everything."
  ),
  /** Requests per window for each authenticated user. */
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(60),
  /** Requests per window for each client IP, counted before authentication. */
  RATE_LIMIT_IP_MAX: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  THREAT_FEED_OFAC_URL: z.string().url().default("https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.XML"),
  THREAT_FEED_MAX_AGE_HOURS: z.coerce.number().int().positive().default(36),
  THREAT_FEED_MAX_PUBLICATION_AGE_HOURS: z.coerce.number().int().positive().default(720),
  THREAT_FEED_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  THREAT_FEED_SYNC_TOKEN: z.string().min(32).optional(),
  AI_PROVIDER: z.enum(["openai", "none"]).default("none"),
  AI_API_KEY: z.string().min(1).optional(),
  AI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  AI_MODEL: z.string().min(1).default("gpt-4o-mini"),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(20000)
});

export type V2Config = z.infer<typeof schema>;
export const schemaKeys = Object.keys(schema.shape);

export function loadV2Config(env: NodeJS.ProcessEnv = process.env): V2Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid Alpha Shield v2 environment configuration: ${parsed.error.message}`);
  }
  return parsed.data;
}

/**
 * Resolve RPC endpoints exclusively from server configuration.
 * Never accept an RPC URL from a browser request or silently reuse another
 * chain's endpoint.
 */
export function getRpcEndpoint(
  networkId: string,
  config: V2Config
): string {
  switch (networkId) {
    case "solana:devnet":
      return config.SOLANA_RPC_URL_DEVNET;
    case "solana:mainnet":
      return config.SOLANA_RPC_URL_MAINNET;
    case "eip155:1":
      if (config.EVM_RPC_URL_ETHEREUM) return config.EVM_RPC_URL_ETHEREUM;
      break;
    case "eip155:8453":
      if (config.EVM_RPC_URL_BASE) return config.EVM_RPC_URL_BASE;
      break;
    case "eip155:42220":
      if (config.EVM_RPC_URL_CELO) return config.EVM_RPC_URL_CELO;
      break;
  }

  throw new Error(`No server-side RPC endpoint is configured for network '${networkId}'.`);
}

/** Networks whose server-side RPC is configured (and, for Solana Mainnet, whose release gate is open). */
export function configuredNetworks(config: V2Config): string[] {
  const configured: string[] = ["solana:devnet"];
  if (config.ENABLE_SOLANA_MAINNET === "true") configured.push("solana:mainnet");
  if (config.EVM_RPC_URL_ETHEREUM) configured.push("eip155:1");
  if (config.EVM_RPC_URL_BASE) configured.push("eip155:8453");
  if (config.EVM_RPC_URL_CELO) configured.push("eip155:42220");
  return configured;
}

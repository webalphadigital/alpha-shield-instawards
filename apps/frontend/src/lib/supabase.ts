import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Next.js inlines NEXT_PUBLIC_* at build time, so these must be read with literal names.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const missingPublicEnv: string[] = [
  !url && "NEXT_PUBLIC_SUPABASE_URL",
  !anonKey && "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  !process.env.NEXT_PUBLIC_API_URL && "NEXT_PUBLIC_API_URL",
].filter((name): name is string => Boolean(name));

export const supabaseConfigured = Boolean(url && anonKey);

export class SupabaseConfigError extends Error {
  readonly code = "supabase_not_configured";
  constructor() {
    super("Supabase is not configured: missing " + missingPublicEnv.filter((n) => n.includes("SUPABASE")).join(", "));
    this.name = "SupabaseConfigError";
  }
}

let client: SupabaseClient | null = null;

// Created on first use (in the browser), never at import time, so prerendering pages does not need credentials.
export function getSupabase(): SupabaseClient {
  if (!url || !anonKey) throw new SupabaseConfigError();
  client ??= createClient(url, anonKey);
  return client;
}

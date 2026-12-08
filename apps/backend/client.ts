import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { AppConfig } from "../../config.js";

let adminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(config: AppConfig): SupabaseClient {
  if (!adminClient) {
    adminClient = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return adminClient;
}

export function getSupabaseUserClient(config: AppConfig, accessToken: string): SupabaseClient {
  return createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } }
  });
}

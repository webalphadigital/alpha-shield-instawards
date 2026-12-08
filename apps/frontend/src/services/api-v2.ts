import { getSupabase } from "@/lib/supabase";
import { t } from "@/lib/i18n";
import type { V2AnalysisExplanation, V2AnalysisResponse, V2Network, V2TransactionEnvelope, V2WalletAnalysisResponse } from "@/types/v2";

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
export class V2ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string, public readonly details?: unknown) {
    super(message); this.name = "V2ApiError";
  }
}
async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const { data } = await getSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new V2ApiError(401, "UNAUTHORIZED", t("No hay una sesión activa."));
  const headers: Record<string, string> = { Authorization: "Bearer " + token };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(BASE + "/api/v2" + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
  } catch { throw new V2ApiError(0, "NETWORK", t("No se pudo conectar con Alpha Shield multichain.")); }
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new V2ApiError(response.status, json?.error?.code ?? "HTTP_ERROR", json?.error?.message ?? "Error HTTP " + response.status, json?.error?.details);
  return json as T;
}
export const apiV2 = {
  networks: () => request<{ networks: V2Network[] }>("/networks"),
  analyze: (envelope: V2TransactionEnvelope) => request<V2AnalysisResponse>("/analyses", "POST", envelope),
  analyzeWallet: (input: { network_id: string; wallet_address: string }) => request<V2WalletAnalysisResponse>("/wallets/analyze", "POST", input),
  history: (limit = 20, offset = 0) => request<{ analyses: V2AnalysisResponse[] }>("/analyses?limit=" + limit + "&offset=" + offset),
  analysis: (id: string) => request<V2AnalysisResponse>("/analyses/" + encodeURIComponent(id)),
  explain: (id: string, language: "es" | "en" = "es") => request<{ analysis_id: string; explanation: V2AnalysisExplanation }>("/analyses/" + encodeURIComponent(id) + "/explanation", "POST", { language }),
  reportThreat: (input: { network_id: string; indicator_type: "wallet" | "program" | "token_mint"; value: string; severity: "info" | "low" | "medium" | "high"; note?: string }) => request<{ indicator: { id: string; network_id: string; status: string; confidence: number } }>("/threat-reports", "POST", input)
};

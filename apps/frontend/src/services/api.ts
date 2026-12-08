import { getSupabase } from "@/lib/supabase";
import type { Analysis, AnalyzeInput, Indicator, Network, SimulationResult, ThreatReport, TxStatus, Wallet } from "@/types/api";

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}

export function errMsg(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return "Sesión inválida o expirada. Vuelve a iniciar sesión.";
    if (e.status === 429) return "Demasiadas solicitudes. Intenta de nuevo en un momento.";
    if (e.status === 0) return e.message;
    return `${e.message} (${e.code})`;
  }
  return e instanceof Error ? e.message : "Error inesperado";
}

async function req<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const { data } = await getSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, "UNAUTHORIZED", "No hay sesión");
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  // Fastify rechaza Content-Type JSON sin cuerpo (p. ej. DELETE): solo se envia con body.
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "NETWORK", "No se pudo conectar con el backend (¿URL o CORS?).");
  }
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, json?.error?.code ?? "HTTP_ERROR", json?.error?.message ?? `Error ${res.status}`, json?.error?.details);
  return json as T;
}

export const api = {
  wallets: () => req<{ wallets: Wallet[] }>("/wallets"),
  registerWallet: (b: { address: string; network: Network; label?: string }) => req<{ wallet: Wallet }>("/wallets/register", "POST", b),
  removeWallet: (id: string) => req<void>(`/wallets/${id}`, "DELETE"),
  analyze: (b: AnalyzeInput) => req<Analysis>("/analyze", "POST", b),
  getAnalysis: (id: string) => req<Analysis>(`/analyze/${id}`),
  explain: (id: string) => req<{ analysis_id: string; explanation: { summary?: string; explanation: string } }>(`/analyze/${id}/explanation`, "POST"),
  history: (limit: number, offset: number) => req<{ analyses: Analysis[]; pagination: { limit: number; offset: number } }>(`/history?limit=${limit}&offset=${offset}`),
  simulate: (b: AnalyzeInput) => req<SimulationResult & { simulation_id: string }>("/simulation", "POST", b),
  status: (b: { network: Network; signature: string }) => req<TxStatus>("/transactions/status", "POST", b),
  threats: (address: string) => req<{ address: string; assessment: string; indicators: Indicator[] }>(`/threats/${encodeURIComponent(address)}`),
  reportThreat: (b: ThreatReport) => req<{ indicator: Indicator }>("/threats/report", "POST", b),
};

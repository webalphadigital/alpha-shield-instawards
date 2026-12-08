import { t } from "@/lib/i18n";
import type { V2Finding, V2Operation, V2RiskLevel, V2Simulation } from "@/types/v2";

export const RISK_LEVEL: Record<V2RiskLevel, { label: string; text: string; badge: string; bar: string }> = {
  low: { get label() { return t("Riesgo bajo"); }, text: "text-emerald-300", badge: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200", bar: "bg-emerald-400" },
  moderate: { get label() { return t("Riesgo moderado"); }, text: "text-amber-300", badge: "border-amber-400/30 bg-amber-400/10 text-amber-200", bar: "bg-amber-400" },
  high: { get label() { return t("Riesgo alto"); }, text: "text-orange-300", badge: "border-orange-400/30 bg-orange-400/10 text-orange-200", bar: "bg-orange-400" },
  critical: { get label() { return t("Riesgo crítico"); }, text: "text-red-300", badge: "border-red-400/30 bg-red-400/10 text-red-200", bar: "bg-red-500" }
};

export const RECOMMENDATION: Record<string, { label: string; detail: string; tone: string }> = {
  safe_to_review: { get label() { return t("Sin alertas: revisá y decidí"); }, get detail() { return t("Las reglas disponibles no detectaron problemas. No es una garantía de seguridad."); }, tone: "border-emerald-400/30 bg-emerald-400/5" },
  review_before_signing: { get label() { return t("Revisar antes de firmar"); }, get detail() { return t("Se detectaron operaciones sensibles. Confirmá cada permiso y destino antes de continuar."); }, tone: "border-amber-400/30 bg-amber-400/5" },
  do_not_sign: { get label() { return t("No firmar"); }, get detail() { return t("La transacción coincide con indicadores de amenaza o patrones críticos."); }, tone: "border-red-400/40 bg-red-500/10" },
  cannot_assess: { get label() { return t("No se pudo evaluar por completo"); }, get detail() { return t("Faltan datos (simulación fallida u operaciones no decodificadas). Tratala como riesgosa hasta verificarla."); }, tone: "border-slate-400/30 bg-white/[.03]" },
  no_known_match_detected: { get label() { return t("Sin coincidencias conocidas"); }, get detail() { return t("No aparece en los indicadores de amenaza disponibles. No es un veredicto de seguridad."); }, tone: "border-emerald-400/30 bg-emerald-400/5" },
  do_not_interact: { get label() { return t("No interactuar"); }, get detail() { return t("La dirección coincide con indicadores de amenaza."); }, tone: "border-red-400/40 bg-red-500/10" }
};

export const SEVERITY: Record<V2Finding["severity"], { label: string; badge: string }> = {
  info: { get label() { return t("Info"); }, badge: "bg-slate-400/10 text-slate-300" },
  low: { get label() { return t("Baja"); }, badge: "bg-emerald-400/10 text-emerald-300" },
  medium: { get label() { return t("Media"); }, badge: "bg-amber-400/10 text-amber-300" },
  high: { get label() { return t("Alta"); }, badge: "bg-orange-400/10 text-orange-300" },
  critical: { get label() { return t("Crítica"); }, badge: "bg-red-500/15 text-red-300" }
};

export const OPERATION_KIND: Record<V2Operation["kind"], string> = {
  native_transfer: "Transferencia nativa",
  token_transfer: "Transferencia de token",
  token_approval: "Aprobación de token",
  permission_change: "Cambio de permisos",
  authority_change: "Cambio de autoridad",
  contract_call: "Llamada a contrato",
  program_call: "Llamada a programa",
  bridge: "Bridge",
  deployment: "Despliegue",
  unknown: "Operación desconocida"
};

export const SIMULATION_STATUS: Record<V2Simulation["status"], { label: string; text: string }> = {
  success: { get label() { return t("Simulación exitosa"); }, text: "text-emerald-300" },
  failed: { get label() { return t("La simulación falló"); }, text: "text-red-300" },
  error: { get label() { return t("Error de simulación"); }, text: "text-amber-300" },
  unavailable: { get label() { return t("Simulación no disponible"); }, text: "text-amber-300" }
};

export function riskLevel(level: string) {
  return RISK_LEVEL[level as V2RiskLevel] ?? RISK_LEVEL.moderate;
}

export function recommendation(value: string) {
  return RECOMMENDATION[value] ?? { label: value.replaceAll("_", " "), get detail() { return t(""); }, tone: "border-white/10" };
}

export function networkName(networkId: string, networks: Array<{ network_id: string; name: string }>) {
  return networks.find((n) => n.network_id === networkId)?.name ?? networkId;
}

export function shortAddress(value: string) {
  return value.length > 14 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value;
}

export function uniqueLimitations(items: string[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.toLowerCase().replace(/^a successful simulation (is not|does not guarantee).*/, "successful-simulation");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

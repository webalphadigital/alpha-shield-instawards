"use client";
import { getLang, t, useLang } from "@/lib/i18n";
import { useState } from "react";
import { apiV2 } from "@/services/api-v2";
import type { V2AnalysisExplanation, V2AnalysisResponse } from "@/types/v2";
import { Tabs } from "@/components/Tabs";
import { OPERATION_KIND, SEVERITY, SIMULATION_STATUS, recommendation, riskLevel, uniqueLimitations } from "@/lib/risk-labels";

export function RiskGauge({ score, level }: { score: number; level: string }) {
  useLang();
  const style = riskLevel(level);
  return <div className="w-full sm:w-56">
    <div className="flex items-baseline justify-between gap-2 sm:justify-end"><span className={`text-4xl font-bold ${style.text}`}>{score}</span><span className="text-sm text-slate-500">/100</span></div>
    <div className="mt-2 h-2 rounded-full bg-white/10" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-label={t("Puntaje de riesgo")}><div className={`h-2 rounded-full ${style.bar}`} style={{ width: `${Math.max(2, Math.min(100, score))}%` }} /></div>
    <p className={`mt-1 text-right text-xs font-medium uppercase tracking-wide ${style.text}`}>{style.label}</p>
  </div>;
}

export function RecommendationBanner({ value }: { value: string }) {
  useLang();
  const rec = recommendation(value);
  return <div className={`rounded-xl border p-4 ${rec.tone}`}><p className="text-xs uppercase tracking-wide text-slate-400">{t("Recomendación")}</p><p className="mt-1 text-lg font-semibold">{rec.label}</p>{rec.detail && <p className="mt-1 text-sm text-slate-400">{rec.detail}</p>}</div>;
}

export function ExplanationPanel({ analysisId }: { analysisId: string }) {
  useLang();
  const [explanation, setExplanation] = useState<V2AnalysisExplanation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function load() {
    setBusy(true); setError("");
    try { setExplanation((await apiV2.explain(analysisId, getLang())).explanation); }
    catch (e) { setError(e instanceof Error ? e.message : t("No se pudo generar la explicación.")); }
    finally { setBusy(false); }
  }
  return <div className="space-y-2 rounded-lg border border-white/10 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-medium">{t("Explicación")}</h3>
      {explanation && <span className="text-xs text-slate-500">{explanation.provider === "openai" ? `${t("IA")} · ${explanation.model ?? ""}` : t("Automática (sin IA)")}</span>}
    </div>
    {explanation ? <div className="space-y-2 text-sm">
      <p className="font-medium">{explanation.summary}</p>
      <p className="whitespace-pre-wrap text-slate-300">{explanation.explanation}</p>
      {explanation.key_points.length > 0 && <ul className="list-disc space-y-1 pl-5 text-slate-400">{explanation.key_points.map((point) => <li key={point} className="break-words">{point}</li>)}</ul>}
      {explanation.limitations.length > 0 && <p className="text-xs text-slate-500">{explanation.limitations.join(" ")}</p>}
    </div> : <button type="button" className="btn2" onClick={load} disabled={busy}>{busy ? t("Generando…") : t("Explicar este análisis")}</button>}
    {error && <p className="err">{error}</p>}
    <p className="text-xs text-slate-500">{t("La explicación no cambia el puntaje ni la recomendación, y no aprueba transacciones.")}</p>
  </div>;
}

export function RiskReport({ analysis, networkLabel, title = t("Informe de seguridad") }: { analysis: V2AnalysisResponse; networkLabel: string; title?: string }) {
  useLang();
  const sim = SIMULATION_STATUS[analysis.simulation.status] ?? SIMULATION_STATUS.unavailable;
  const limitations = uniqueLimitations([...analysis.risk.limitations, ...(analysis.simulation.limitations ?? [])]);
  return <section className="card space-y-5">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="text-xs uppercase tracking-wide text-slate-500">{title}</p>
        <h2 className="text-lg font-semibold">{networkLabel}</h2>
        <p className="break-all font-mono text-xs text-slate-400">{analysis.wallet_address}</p>
        <p className="text-xs text-slate-500">{new Date(analysis.created_at).toLocaleString()}</p>
      </div>
      <RiskGauge score={analysis.risk.score} level={analysis.risk.level} />
    </div>

    <RecommendationBanner value={analysis.risk.recommendation} />

    <Tabs label={t("Detalle del análisis")} tabs={[
      { id: "findings", label: `${t("Hallazgos")} (${analysis.risk.findings.length})`, content: <>
      {analysis.risk.findings.length === 0 && <p className="text-sm text-slate-400">{t("Las reglas disponibles no detectaron hallazgos. Esto no garantiza que la transacción sea segura.")}</p>}
      {analysis.risk.findings.map((finding) => <div key={finding.code} className="space-y-2 rounded-lg border border-white/10 p-3">
        <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SEVERITY[finding.severity]?.badge ?? ""}`}>{SEVERITY[finding.severity]?.label ?? finding.severity}</span><p className="font-medium">{finding.title}</p></div>
        <p className="text-sm text-slate-400">{finding.description}</p>
        {finding.evidence.map((evidence, index) => <div key={index} className="space-y-1 rounded bg-white/[.03] p-2 text-xs">
          <p className="text-slate-300">{t("Fuente: ")}{evidence.source}{evidence.indicator_status ? ` · ${evidence.indicator_status}` : ""}{evidence.confidence != null ? ` · ${t("confianza")} ${Math.round(evidence.confidence * 100)}%` : ""}</p>
          {evidence.reference && <p className="break-all font-mono text-slate-500">{evidence.reference}</p>}
          <p className="break-all text-slate-400">{evidence.detail}</p>
        </div>)}
      </div>)}
      </> },
      { id: "operations", label: t("Qué hace"), content: <>
      {analysis.transaction.operations.map((op) => <div key={op.index} className="rounded-lg border border-white/10 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><strong>{OPERATION_KIND[op.kind] ? t(OPERATION_KIND[op.kind]) : op.kind}</strong>{!op.decoded && <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-xs text-amber-300">{t("No decodificada")}</span>}</div>
        <p className="text-slate-400">{op.method_or_instruction ?? t("Operación detectada")}</p>
        {op.amount && <p className="break-all text-xs text-slate-500">{t("Monto (unidad mínima): ")}{op.amount}</p>}
        {op.to && <p className="break-all text-xs text-slate-500">{t("Destino: ")}<span className="font-mono">{op.to}</span></p>}
        {op.spender && <p className="break-all text-xs text-slate-500">{t("Autoriza a: ")}<span className="font-mono">{op.spender}</span></p>}
        {op.metadata?.unlimited_approval === true && <p className="text-xs font-medium text-orange-300">{t("Aprobación ilimitada")}</p>}
      </div>)}
      </> },
      { id: "simulation", label: t("Simulación"), content: <div className="space-y-1 rounded-lg border border-white/10 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{t("Resultado")}</h3><span className={`text-sm ${sim.text}`}>{sim.label}</span></div>
      <p className="text-xs text-slate-500">{analysis.simulation.provider ?? t("Proveedor no disponible")} · {analysis.simulation.duration_ms} ms</p>
      {analysis.simulation.error_message && <p className="break-all text-sm text-amber-300">{analysis.simulation.error_message}</p>}
      {analysis.simulation.state_changes && analysis.simulation.state_changes.length > 0 && <details className="text-xs"><summary className="cursor-pointer text-slate-300">{analysis.network_id.startsWith("eip155:") ? t("Resultado de eth_call (") : t("Cambios de estado simulados (")}{analysis.simulation.state_changes.length})</summary><pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all text-slate-400">{JSON.stringify(analysis.simulation.state_changes, null, 2)}</pre></details>}
      {analysis.simulation.logs.length > 0 && <details className="text-xs"><summary className="cursor-pointer text-slate-300">{t("Logs (")}{analysis.simulation.logs.length})</summary><pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all text-slate-400">{analysis.simulation.logs.join("\n")}</pre></details>}
      <p className="text-xs text-slate-500">{analysis.network_id.startsWith("eip155:") ? t("En EVM se ejecutan eth_call y eth_estimateGas sobre el estado pendiente: indica si la llamada revertiría y estima el gas, pero no muestra cambios de saldo, transferencias de tokens ni eventos.") : t("En Solana el nodo RPC ejecuta la transacción completa con simulateTransaction, sin verificar firmas, y devuelve logs y errores.")}</p>
      <p className="text-xs text-slate-500">{t("La simulación no firma ni transmite la transacción.")}</p>
    </div> },
      { id: "explanation", label: t("Explicación"), content: <ExplanationPanel key={analysis.analysis_id} analysisId={analysis.analysis_id} /> },
    ]} />

    {limitations.length > 0 && <details className="text-sm"><summary className="cursor-pointer text-slate-300">{t("Limitaciones del análisis (")}{limitations.length})</summary><ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-400">{limitations.map((item) => <li key={item}>{item}</li>)}</ul></details>}
    <p className="break-all text-xs text-slate-600">{t("Fingerprint: ")}{analysis.transaction_fingerprint}</p>
  </section>;
}

"use client";
import { t, useLang } from "@/lib/i18n";
import { useState, type FormEvent } from "react";
import { useApp } from "@/components/Providers";
import { apiV2, V2ApiError } from "@/services/api-v2";

export default function ThreatsPage() {
  useLang();
  const { networks, networkId } = useApp();
  const [indicatorType, setIndicatorType] = useState<"wallet" | "program" | "token_mint">("wallet");
  const [value, setValue] = useState("");
  const [severity, setSeverity] = useState<"info" | "low" | "medium" | "high">("medium");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const selected = networks.find((network) => network.network_id === networkId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await apiV2.reportThreat({
        network_id: selected.network_id,
        indicator_type: indicatorType,
        value: value.trim(),
        severity,
        note: note.trim() || undefined
      });
      setMessage(t("Reporte recibido. Estado: {status}; confianza inicial: {pct}%. No se considera una amenaza confirmada.", { status: result.indicator.status, pct: Math.round(result.indicator.confidence * 100) }));
      setValue(""); setNote("");
    } catch (reason) {
      setError(reason instanceof V2ApiError ? reason.message : t("No se pudo enviar el reporte."));
    } finally { setBusy(false); }
  }

  return <div className="space-y-5">
    <section className="card space-y-2">
      <p className="text-xs uppercase tracking-[.2em] text-cyan-300">{t("Inteligencia")}</p>
      <h1 className="text-2xl font-semibold">{t("Inteligencia de amenazas")}</h1>
      <p className="text-sm text-slate-400">{t("Reportá direcciones sospechosas. Se guardan como no verificadas.")}</p>
    </section>
    <section className="card space-y-3">
      <h2 className="font-semibold">{t("Enviar un indicador")}</h2>
      <form className="space-y-3" onSubmit={submit}>
        <label className="block space-y-1 text-sm"><span>{t("Blockchain seleccionada en el panel")}</span><input className="input" value={selected?.name ?? t("Sin red habilitada")} readOnly /></label>
        <label className="block space-y-1 text-sm"><span>{t("Tipo de indicador")}</span><select className="input" value={indicatorType} onChange={(event) => setIndicatorType(event.target.value as typeof indicatorType)}><option value="wallet">{t("Wallet")}</option><option value="program">{t("Contrato / programa")}</option><option value="token_mint">{t("Token / mint")}</option></select></label>
        <label className="block space-y-1 text-sm"><span>{t("Dirección pública")}</span><input className="input font-mono" value={value} onChange={(event) => setValue(event.target.value)} placeholder={selected?.namespace === "eip155" ? "0x…" : t("Dirección pública Solana")} required /></label>
        <label className="block space-y-1 text-sm"><span>{t("Severidad reportada")}</span><select className="input" value={severity} onChange={(event) => setSeverity(event.target.value as typeof severity)}><option value="info">{t("Informativa")}</option><option value="low">{t("Baja")}</option><option value="medium">{t("Media")}</option><option value="high">{t("Alta")}</option></select></label>
        <label className="block space-y-1 text-sm"><span>{t("Contexto o evidencia (opcional)")}</span><textarea className="input min-h-24" value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} placeholder={t("Describí brevemente qué observaste. No incluyas datos privados.")} /></label>
        <p className="text-xs text-slate-500">{t("Queda como “reportado”, con confianza baja, hasta verificarse.")}</p>
        <button className="btn" disabled={!selected || busy || !value.trim()}>{busy ? t("Enviando…") : t("Enviar reporte")}</button>
      </form>
      {message && <p className="text-sm text-emerald-300">{message}</p>}
      {error && <p className="err">{error}</p>}
    </section>
    <details className="card group">
      <summary className="cursor-pointer list-none font-semibold marker:hidden"><span className="mr-2 inline-block text-violet-300 transition group-open:rotate-90">›</span>{t("Cómo se usan los indicadores")}</summary>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-400">
        <li>{t("Un indicador de Ethereum no se aplica automáticamente a Base ni a Solana.")}</li>
        <li>{t("Los indicadores vencidos o desactivados no se utilizan.")}</li>
        <li>{t("Los reportes no verificados se muestran como tales y no se confunden con amenazas confirmadas.")}</li>
        <li>{t("Si la consulta de inteligencia falla, el análisis informa que la reputación es desconocida.")}</li>
      </ul>
    </details>
  </div>;
}

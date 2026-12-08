"use client";
import { t, useLang } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/Providers";
import { apiV2, V2ApiError } from "@/services/api-v2";
import type { V2AnalysisResponse } from "@/types/v2";
import { networkName, recommendation, riskLevel, shortAddress } from "@/lib/risk-labels";

const PAGE = 20;

export default function HistoryPage() {
  useLang();
  const { networks } = useApp();
  const [items, setItems] = useState<V2AnalysisResponse[]>([]);
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true; setLoading(true); setError("");
    apiV2.history(PAGE, offset).then((result) => { if (active) setItems(result.analyses); })
      .catch((reason) => { if (active) setError(reason instanceof V2ApiError ? reason.message : t("No se pudo cargar el historial multichain.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [offset]);
  const visible = filter === "all" ? items : items.filter((a) => a.network_id === filter);
  const badge = (level: string) => <span className={`inline-block rounded-full border px-2 py-0.5 text-xs ${riskLevel(level).badge}`}>{riskLevel(level).label}</span>;

  return <section className="card space-y-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><h1 className="text-xl font-semibold">{t("Historial multichain")}</h1><p className="text-sm text-slate-400">{t("Análisis guardados de tu cuenta.")}</p></div>
      <select className="input sm:!w-56" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t("Filtrar por red")}>
        <option value="all">{t("Todas las redes")}</option>
        {networks.map((n) => <option key={n.network_id} value={n.network_id}>{n.name}</option>)}
      </select>
    </div>

    <div className="hidden overflow-x-auto md:block">
      <table className="w-full text-left text-sm">
        <thead className="text-slate-400"><tr><th className="py-2">{t("Fecha")}</th><th>{t("Red")}</th><th>{t("Wallet")}</th><th>{t("Riesgo")}</th><th>{t("Score")}</th><th>{t("Recomendación")}</th></tr></thead>
        <tbody>{visible.map((a) => <tr key={a.analysis_id} className="border-t border-white/5 hover:bg-white/[.02]">
          <td className="py-2"><Link className="text-cyan-300 underline" href={"/analysis/" + a.analysis_id}>{new Date(a.created_at).toLocaleString()}</Link></td>
          <td>{networkName(a.network_id, networks)}</td>
          <td className="font-mono text-xs">{shortAddress(a.wallet_address)}</td>
          <td>{badge(a.risk.level)}</td>
          <td>{a.risk.score}</td>
          <td>{recommendation(a.risk.recommendation).label}</td>
        </tr>)}</tbody>
      </table>
    </div>

    <div className="space-y-2 md:hidden">{visible.map((a) => <Link key={a.analysis_id} href={"/analysis/" + a.analysis_id} className="press flex items-center gap-3 rounded-xl border border-white/10 px-3 py-2.5 transition hover:bg-white/5">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border text-sm font-bold ${riskLevel(a.risk.level).badge}`}>{a.risk.score}</span>
      <span className="min-w-0"><span className="block truncate text-sm font-medium">{recommendation(a.risk.recommendation).label}</span><span className="block truncate text-xs text-slate-500">{networkName(a.network_id, networks)} · {new Date(a.created_at).toLocaleDateString()}</span></span>
    </Link>)}</div>

    {loading && <p className="text-sm text-slate-400">{t("Cargando…")}</p>}
    {error && <p className="text-sm text-amber-300">{error}</p>}
    {!loading && !error && visible.length === 0 && <p className="text-sm text-slate-400">{items.length ? t("No hay análisis de esta red en la página actual.") : t("Todavía no hay análisis guardados.")} <Link href="/analyze" className="text-cyan-300 underline">{t("Analizar una transacción")}</Link></p>}
    <div className="flex gap-2"><button className="btn2" disabled={offset === 0 || loading} onClick={() => setOffset(Math.max(0, offset - PAGE))}>{t("Anterior")}</button><button className="btn2" disabled={items.length < PAGE || loading} onClick={() => setOffset(offset + PAGE)}>{t("Siguiente")}</button></div>
  </section>;
}

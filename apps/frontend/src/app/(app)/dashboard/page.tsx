"use client";
import { t, useLang } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/Providers";
import { apiV2 } from "@/services/api-v2";
import type { V2AnalysisResponse } from "@/types/v2";
import { networkName, recommendation, riskLevel } from "@/lib/risk-labels";
import { Icon, type IconName } from "@/components/Icon";

const QUICK: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/analyze?mode=transaction", label: "Transacción", icon: "shield" },
  { href: "/analyze?mode=wallet", label: "Wallet", icon: "wallet" },
  { href: "/history", label: "Historial", icon: "history" },
  { href: "/threats", label: "Reportar", icon: "flag" },
  { href: "/wallets", label: "Conectar", icon: "plug" },
  { href: "/multichain", label: "Redes", icon: "network" },
  { href: "/manual", label: "Manual", icon: "book" },
];
const TIP_KEY = "as-tip-seed-dismissed";

export default function Dashboard() {
  useLang();
  const { networks, networkId, session } = useApp();
  const [showTip, setShowTip] = useState(false);
  useEffect(() => { setShowTip(localStorage.getItem(TIP_KEY) !== "1"); }, []);
  const dismissTip = () => { localStorage.setItem(TIP_KEY, "1"); setShowTip(false); };
  const active = networks.find((n) => n.network_id === networkId);
  const [recent, setRecent] = useState<V2AnalysisResponse[] | null>(null);
  useEffect(() => {
    let active = true;
    apiV2.history(50, 0).then((r) => { if (active) setRecent(r.analyses); }).catch(() => { if (active) setRecent(null); });
    return () => { active = false; };
  }, []);
  const flagged = recent?.filter((a) => a.risk.level === "high" || a.risk.level === "critical").length ?? 0;
  const blocked = recent?.filter((a) => a.risk.recommendation === "do_not_sign").length ?? 0;
  const name = (session?.user.user_metadata?.display_name as string | undefined)?.split(" ")[0] || session?.user.email?.split("@")[0] || "";
  const latest = recent?.[0];
  const quick = [...QUICK, { href: latest ? "/analysis/" + latest.analysis_id : "/history", label: "Último informe", icon: "file" as IconName }];
  return <div className="space-y-5">
    <h1 className="text-2xl font-extrabold sm:text-3xl">{t("¡Hola, {name}!", { name })}</h1>
    {showTip && <section className="card relative !py-4 pr-12">
      <button type="button" onClick={dismissTip} aria-label={t("Cerrar")} className="press absolute right-3 top-3 rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-slate-100"><Icon name="close" className="h-4 w-4" /></button>
      <p className="font-bold">{t("Nunca compartas tu frase semilla")}</p>
      <p className="mt-1 text-sm text-slate-400">{t("Alpha Shield nunca te la va a pedir. Si alguien te la pide, es una estafa.")}</p>
    </section>}
    <section className="card flex items-center gap-4 !py-4">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-violet-500/15 text-violet-300"><Icon name="shield" className="h-7 w-7" /></span>
      {recent === null ? <p className="text-sm text-slate-400">{t("No se pudo cargar la actividad.")}</p> : recent.length === 0
        ? <div className="flex flex-1 flex-wrap items-center justify-between gap-2"><p className="font-semibold">{t("Todavía no hay análisis.")}</p><Link href="/analyze?mode=transaction" className="btn !py-2">{t("Analizar ahora")}</Link></div>
        : <div className="grid flex-1 grid-cols-3 gap-2 text-center">
          <div><p className="text-xl font-bold">{recent.length}</p><p className="text-xs text-slate-500">{t("Análisis")}</p></div>
          <div><p className="text-xl font-bold text-orange-300">{flagged}</p><p className="text-xs text-slate-500">{t("Riesgo alto")}</p></div>
          <div><p className="text-xl font-bold text-red-300">{blocked}</p><p className="text-xs text-slate-500">{t("No firmar")}</p></div>
        </div>}
    </section>
    <section className="space-y-3">
      <h2 className="text-lg font-bold">{t("¿Qué necesitás hoy?")}</h2>
      <div className="grid grid-cols-4 gap-2.5 sm:gap-3 lg:grid-cols-8">
        {quick.map((q) => <Link key={q.label} href={q.href} className="quick press">
          <Icon name={q.icon} className="h-7 w-7 text-violet-400 sm:h-8 sm:w-8" />
          <span>{t(q.label)}</span>
        </Link>)}
      </div>
    </section>
    {recent && recent.length > 0 && <section className="card space-y-2">
      <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">{t("Actividad reciente")}</h2><Link href="/history" className="text-sm text-cyan-300 underline">{t("Ver todo")}</Link></div>
      {recent.slice(0, 3).map((a) => <Link key={a.analysis_id} href={"/analysis/" + a.analysis_id} className="press flex items-center gap-3 rounded-xl border border-white/10 px-3 py-2.5 transition hover:bg-white/5">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border text-sm font-bold ${riskLevel(a.risk.level).badge}`}>{a.risk.score}</span>
        <span className="min-w-0"><span className="block truncate text-sm font-medium">{recommendation(a.risk.recommendation).label}</span><span className="block truncate text-xs text-slate-500">{networkName(a.network_id, networks)} · {new Date(a.created_at).toLocaleDateString()}</span></span>
      </Link>)}
    </section>}
    <p className="text-center text-xs text-slate-500">{t("Red: ")}<span className="font-medium text-slate-300">{active?.name ?? t("sin red")}</span> · {networks.length}{t(" activas")}</p>
  </div>;
}

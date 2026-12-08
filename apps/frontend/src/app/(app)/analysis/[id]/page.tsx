"use client";
import { t, useLang } from "@/lib/i18n";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useApp } from "@/components/Providers";
import { RiskReport } from "@/features/analysis/RiskReport";
import { networkName } from "@/lib/risk-labels";
import { apiV2, V2ApiError } from "@/services/api-v2";
import type { V2AnalysisResponse } from "@/types/v2";

export default function AnalysisPage() {
  useLang();
  const { id } = useParams<{ id: string }>();
  const { networks } = useApp();
  const [analysis, setAnalysis] = useState<V2AnalysisResponse | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    apiV2.analysis(id).then((result)=>{if(active)setAnalysis(result);})
      .catch((reason)=>{if(active)setError(reason instanceof V2ApiError ? reason.message : t("No se pudo cargar el análisis."));});
    return ()=>{active=false;};
  },[id]);
  if(error)return <p className="text-amber-300">{error}</p>;
  if(!analysis)return <p className="text-slate-400">{t("Cargando informe…")}</p>;
  return <div className="space-y-4">
    <Link href="/history" className="text-sm text-cyan-300 underline">{t("← Volver al historial")}</Link>
    <RiskReport analysis={analysis} networkLabel={networkName(analysis.network_id, networks)} title={t("Informe guardado")} />
  </div>;
}

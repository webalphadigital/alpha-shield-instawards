"use client";
import { t, useLang } from "@/lib/i18n";
import { useApp } from "@/components/Providers";

export default function MultichainPage() {
  useLang();
  const { networks } = useApp();
  const planned = [
    { name: "Ethereum", id: "eip155:1", family: "EVM" },
    { name: "Base", id: "eip155:8453", family: "EVM" },
    { name: "Solana", id: "solana:mainnet", family: "Solana" },
    { name: "Arbitrum One", id: "eip155:42161", family: "EVM" },
    { name: "Optimism", id: "eip155:10", family: "EVM" },
    { name: "Polygon PoS", id: "eip155:137", family: "EVM" },
    { name: "BNB Smart Chain", id: "eip155:56", family: "EVM" }
  ];
  return <div className="space-y-5">
    <section className="card space-y-2"><p className="text-xs uppercase tracking-[.2em] text-cyan-300">{t("Redes")}</p><h1 className="text-2xl font-semibold">{t("Multichain")}</h1><p className="text-sm text-slate-400">{t("Qué redes están activas y cuáles vienen.")}</p></section>
    <section className="card space-y-3"><h2 className="text-lg font-semibold">{t("Activas")}</h2>{networks.length === 0 && <p className="text-sm text-amber-300">{t("No hay redes habilitadas en este entorno. Revisá la configuración RPC y el despliegue de V2.")}</p>}{networks.map((n)=><div key={n.network_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-white/5 py-3"><div><p className="font-medium">{n.name}</p><p className="text-xs text-slate-500">{n.network_id} · {n.namespace === "eip155" ? t("EVM adapter") : t("Solana adapter")}</p></div><div className="text-right"><p className="text-sm text-emerald-300">{t("Habilitada")}</p><p className="text-xs text-slate-500">{t("Análisis: ")}{n.capabilities.transaction_analysis ? "sí" : "no"} · {t("Simulación: ")}{!n.capabilities.simulation ? "no" : n.capabilities.simulation_method === "evm_eth_call_preview" ? t("vista previa eth_call") : t("simulateTransaction del RPC")}</p></div></div>)}</section>
    <section className="card space-y-3"><h2 className="text-lg font-semibold">{t("Roadmap")}</h2><div className="flex flex-wrap gap-2">{planned.map((n)=>{ const on = networks.some((x)=>x.network_id===n.id); return <span key={n.id} title={n.id} className={"rounded-full border px-3 py-1 text-xs font-medium " + (on ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-white/10 text-slate-400")}>{n.name}{on ? " · activa" : ""}</span>; })}</div><p className="text-xs text-slate-500">{t("Estar en el roadmap no implica soporte.")}</p></section>
    <details className="card group"><summary className="cursor-pointer list-none font-semibold marker:hidden"><span className="mr-2 inline-block text-violet-300 transition group-open:rotate-90">›</span>{t("Reglas de arquitectura")}</summary><ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-400"><li>{t("El motor de riesgo no depende de una blockchain concreta.")}</li><li>{t("Los adaptadores normalizan transacciones al mismo contrato interno.")}</li><li>{t("Los RPC se resuelven en backend; nunca desde URLs arbitrarias enviadas por el navegador.")}</li><li>{t("La ausencia de datos no se interpreta como seguridad.")}</li><li>{t("Las claves privadas y frases semilla nunca ingresan a Alpha Shield.")}</li></ul></details>
  </div>;
}

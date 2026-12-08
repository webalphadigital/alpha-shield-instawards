"use client";
import { t, useLang } from "@/lib/i18n";
import { Tabs } from "@/components/Tabs";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useApp } from "@/components/Providers";
import { apiV2, V2ApiError } from "@/services/api-v2";
import type { V2AnalysisResponse, V2WalletAnalysisResponse } from "@/types/v2";
import { RecommendationBanner, RiskGauge, RiskReport } from "@/features/analysis/RiskReport";
import { evmExample, solanaDevnetTransferExample, validateAddress, validatePayload, type EvmExample } from "@/lib/examples";
import { uniqueLimitations } from "@/lib/risk-labels";

type AnalysisMode = "wallet" | "transaction";

export default function AnalyzePage() {
  useLang();
  const { networks, networkId, setNetworkId } = useApp();
  const selected = networks.find((n) => n.network_id === networkId);
  const [mode, setMode] = useState<AnalysisMode>("wallet");
  const [wallet, setWallet] = useState("");
  const [payload, setPayload] = useState("");
  const [analysis, setAnalysis] = useState<V2AnalysisResponse | null>(null);
  const [walletReport, setWalletReport] = useState<V2WalletAnalysisResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [exampleBusy, setExampleBusy] = useState(false);
  const chainId = selected?.namespace === "eip155" ? Number(selected.reference) : null;

  function changeNetwork(next: string) {
    setNetworkId(next);
    setPayload("");
    setError("");
  }

  async function loadExample(kind: EvmExample | "solana_transfer") {
    if (!selected) return;
    const address = wallet.trim();
    const invalid = validateAddress(selected.namespace, address);
    if (invalid) { setError(t("Para generar un ejemplo primero ingresá la wallet firmante. ") + t(invalid)); return; }
    setError("");
    if (kind === "solana_transfer") {
      setExampleBusy(true);
      try { setPayload(await solanaDevnetTransferExample(address)); }
      catch { setError(t("No se pudo obtener un blockhash reciente de Solana Devnet para armar el ejemplo.")); }
      finally { setExampleBusy(false); }
      return;
    }
    if (chainId !== null) setPayload(evmExample(kind, chainId, address));
  }

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("mode");
    if (requested === "wallet" || requested === "transaction") setMode(requested);
  }, []);

  function changeMode(next: AnalysisMode) {
    setMode(next);
    setError("");
    setAnalysis(null);
    setWalletReport(null);
  }

  async function submitWallet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const invalid = validateAddress(selected.namespace, wallet.trim());
    if (invalid) { setError(t(invalid)); return; }
    setBusy(true); setError(""); setWalletReport(null); setAnalysis(null);
    try {
      const result = await apiV2.analyzeWallet({
        network_id: selected.network_id,
        wallet_address: wallet.trim()
      });
      setWalletReport(result);
    } catch (reason) {
      setError(reason instanceof V2ApiError ? reason.message : t("No se pudo completar el análisis de wallet."));
    } finally {
      setBusy(false);
    }
  }

  async function submitTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const invalid = validateAddress(selected.namespace, wallet.trim()) ?? validatePayload(selected.namespace, chainId, wallet.trim(), payload.trim());
    if (invalid) { setError(t(invalid)); return; }
    setBusy(true); setError(""); setAnalysis(null); setWalletReport(null);
    try {
      const format = selected.namespace === "solana"
        ? "solana-versioned-transaction-base64"
        : "eip155-transaction-json";
      const result = await apiV2.analyze({
        network_id: selected.network_id,
        wallet_address: wallet.trim(),
        payload: { format, unsigned: payload.trim() }
      });
      setAnalysis(result);
    } catch (reason) {
      setError(reason instanceof V2ApiError ? reason.message : t("No se pudo completar el análisis."));
    } finally {
      setBusy(false);
    }
  }

  const isEvmReport = walletReport?.namespace === "eip155" || walletReport?.network_id.startsWith("eip155:");
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (analysis || walletReport) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [analysis, walletReport]);

  return <div className="space-y-5">
    <section className="card space-y-2">
      <p className="text-xs uppercase tracking-[.2em] text-cyan-300">{t("Analizar")}</p>
      <h1 className="text-2xl font-semibold">{t("Revisá antes de firmar")}</h1>
      <p className="text-sm text-slate-400">{t("Nunca ingreses claves privadas ni frases semilla.")}</p>
    </section>

    <section className="card space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => changeMode("wallet")} className={`press rounded-xl border px-3 py-3 text-sm font-medium transition ${mode === "wallet" ? "border-cyan-400 bg-cyan-400/10 text-cyan-200" : "border-white/10 text-slate-400"}`}>
          {t("Analizar wallet")}
        </button>
        <button type="button" onClick={() => changeMode("transaction")} className={`press rounded-xl border px-3 py-3 text-sm font-medium transition ${mode === "transaction" ? "border-cyan-400 bg-cyan-400/10 text-cyan-200" : "border-white/10 text-slate-400"}`}>
          {t("Analizar transacción")}
        </button>
      </div>

      <label className="block space-y-1 text-sm">
        <span>{t("Blockchain")}</span>
        <select className="input" value={networkId} onChange={(e) => changeNetwork(e.target.value)} disabled={!networks.length}>
          {!networks.length && <option value="">{t("No hay redes habilitadas")}</option>}
          {networks.map((n) => <option key={n.network_id} value={n.network_id}>{n.name}{n.lifecycle === "development" ? ` (${t("pruebas")})` : ""}</option>)}
        </select>
      </label>

      <div key={mode} className="animate-fade-up space-y-3">
      {mode === "wallet" ? <>
        {selected && selected.capabilities.wallet_analysis !== false ? <>
          <p className="text-xs text-slate-400">{selected.name} · {t("Consulta de solo lectura. No conecta ni firma con tu wallet.")}</p>
          <form className="space-y-3" onSubmit={submitWallet}>
            <label className="block space-y-1 text-sm">
              <span>{t("Dirección pública de la wallet")}</span>
              <input className="input font-mono" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder={selected.namespace === "eip155" ? "0x…" : t("Pegá una dirección pública de Solana")} required />
            </label>
            <button className="btn" disabled={busy || !wallet.trim()}>{busy ? t("Consultando blockchain…") : t("Analizar wallet")}</button>
          </form>
        </> : <p className="text-sm text-amber-300">{t("El análisis de wallets no está disponible en esta red.")}</p>}
      </> : <form className="space-y-3" onSubmit={submitTransaction}>
        <label className="block space-y-1 text-sm">
          <span>{t("Dirección pública de la wallet firmante")}</span>
          <input className="input font-mono" value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder={t("0x… o dirección pública Solana")} required />
        </label>
        <label className="block space-y-1 text-sm">
          <span>{t("Payload de transacción sin firmar")}</span>
          <textarea className="input min-h-40 font-mono text-xs" value={payload} onChange={(e) => setPayload(e.target.value)} placeholder={selected?.namespace === "solana" ? t("Payload Base64 sin firmar") : t("Objeto JSON EVM sin firmar")} required />
        </label>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">{t("Ejemplos:")}</span>
          {selected?.namespace === "eip155" && <>
            <button type="button" className="btn2 !px-3 !py-1 text-xs" onClick={() => loadExample("transfer")}>{t("Envío nativo")}</button>
            <button type="button" className="btn2 !px-3 !py-1 text-xs" onClick={() => loadExample("unlimited_approval")}>{t("Aprobación ilimitada USDC")}</button>
          </>}
          {selected?.network_id === "solana:devnet" && <button type="button" className="btn2 !px-3 !py-1 text-xs" disabled={exampleBusy} onClick={() => loadExample("solana_transfer")}>{exampleBusy ? t("Generando…") : t("Transferencia de 0.01 SOL")}</button>}
        </div>
        <p className="text-xs text-slate-500">{t("Formato: ")}{selected?.namespace === "solana" ? t("Base64 de Solana") : `JSON EVM, chainId ${chainId ?? "?"}`}.</p>
        <button className="btn" disabled={!selected || busy || !wallet.trim() || !payload.trim()}>{busy ? t("Analizando…") : t("Analizar antes de firmar")}</button>
      </form>}
      </div>
      {error && <p className="err">{error}</p>}
    </section>

    <div ref={resultRef} className="scroll-mt-4 space-y-5">
    {walletReport && <section className="card space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0"><p className="text-xs uppercase text-slate-500">{t("Informe de wallet")} · {walletReport.network_name ?? selected?.name ?? walletReport.network_id}</p><h2 className="break-all text-sm font-semibold">{walletReport.wallet_address}</h2></div>
        <RiskGauge score={walletReport.risk.score} level={walletReport.risk.level} />
      </div>
      <RecommendationBanner value={walletReport.risk.recommendation} />
      <p className="text-xs text-slate-500">{walletReport.risk.basis}</p>
      <Tabs label={t("Detalle de la wallet")} tabs={[
        { id: "summary", label: t("Resumen"), content: <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-white/10 p-3"><p className="text-xs text-slate-500">{t("Saldo")}</p><p className="mt-1 break-all text-xl font-semibold">{walletReport.account.native_balance == null ? t("No disponible") : `${walletReport.account.native_balance} ${walletReport.account.native_symbol ?? ""}`}</p><p className="text-xs text-slate-500">{t("Cuenta: ")}{walletReport.account.exists === null ? t("No se pudo verificar") : walletReport.account.exists ? t("Existe") : t("Sin actividad")}{walletReport.account.is_contract ? ` · ${t("Contrato")}` : ""}</p></div>
        {isEvmReport
          ? <div className="rounded-lg border border-white/10 p-3"><p className="text-xs text-slate-500">{t("Nonce (transacciones enviadas)")}</p><p className="mt-1 text-xl font-semibold">{walletReport.account.nonce ?? t("No disponible")}</p><p className="text-xs text-slate-500">{t("Solo cuenta las transacciones salientes. No es el historial completo.")}{walletReport.account.block_reference ? ` · ${t("Bloque")} ${walletReport.account.block_reference}` : ""}</p></div>
          : <div className="rounded-lg border border-white/10 p-3"><p className="text-xs text-slate-500">{t("Tokens SPL")}</p><p className="mt-1 text-xl font-semibold">{walletReport.tokens.complete ? walletReport.tokens.count : t("Parcial / no disponible")}</p><p className="text-xs text-slate-500">{t("Cuentas de tokens encontradas")}</p></div>}
      </div>
        </> },
        { id: "activity", label: isEvmReport ? t("Actividad") : `${t("Actividad")} (${walletReport.activity.recent_signatures.length})`, content: <>{walletReport.activity.recent_signatures.length === 0 ? <p className="text-sm text-slate-400">{isEvmReport ? t("El RPC de esta red no expone el historial de transacciones. En Resumen se muestra el nonce, que solo cuenta las transacciones enviadas.") : t("No hay actividad reciente disponible en la consulta.")}</p> : walletReport.activity.recent_signatures.map((item) => <div key={item.signature} className="rounded-lg border border-white/10 p-3 text-xs"><p className="break-all font-mono text-slate-300">{item.signature}</p><p className="mt-1 text-slate-500">{t("Slot ")}{item.slot} · {item.confirmation_status ?? t("estado no informado")} · {item.error ? t("Con error") : t("Sin error reportado")}</p></div>)}</> },
        { id: "tokens", label: isEvmReport ? "Tokens" : `Tokens (${walletReport.tokens.items.length})`, content: <>{walletReport.tokens.items.length === 0 ? <p className="text-sm text-slate-400">{isEvmReport ? t("Los saldos de tokens ERC-20 requieren un indexador y no se consultaron.") : t("No se encontraron cuentas SPL en esta consulta.")}</p> : walletReport.tokens.items.map((token, index) => <div key={token.mint ?? index} className="rounded-lg border border-white/10 p-3 text-xs"><p className="break-all font-mono">{token.mint ?? t("Mint no disponible")}</p><p className="mt-1 text-slate-400">{t("Cantidad: ")}{token.ui_amount ?? token.amount ?? t("No disponible")}{t(" · Decimales: ")}{token.decimals ?? "?"}</p></div>)}</> },
        { id: "threats", label: t("Amenazas"), content: <><p className="text-sm text-slate-400">{t("Estado: ")}{walletReport.threat_intelligence.status === "available" ? t("Consulta completada") : t("No disponible")}</p>{walletReport.threat_intelligence.matches.length === 0 ? <p className="text-sm text-slate-400">{t("No se encontraron coincidencias en los indicadores disponibles.")}</p> : walletReport.threat_intelligence.matches.map((match, index) => <div key={index} className="rounded-lg border border-red-400/20 p-3 text-xs"><p className="font-medium text-red-300">{match.status} · {match.severity}</p><p className="text-slate-400">{t("Fuente: ")}{match.source} {t("· Confianza:")} {match.confidence == null ? t("no informada") : Math.round(match.confidence * 100) + "%"}</p></div>)}</> },
      ]} />
      {walletReport.limitations.length > 0 && <details className="text-sm"><summary className="cursor-pointer text-slate-300">{t("Limitaciones (")}{uniqueLimitations(walletReport.limitations).length})</summary><ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-400">{uniqueLimitations(walletReport.limitations).map((item) => <li key={item}>{item}</li>)}</ul></details>}
      <p className="text-xs text-slate-600">{t("Consultado: ")}{new Date(walletReport.analyzed_at).toLocaleString()}</p>
    </section>}

    {analysis && <RiskReport analysis={analysis} networkLabel={selected?.network_id === analysis.network_id ? selected.name : analysis.network_id} />}
    </div>
  </div>;
}

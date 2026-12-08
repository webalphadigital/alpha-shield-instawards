"use client";
import { useState } from "react";
import { api } from "@/services/api";
import { useRun } from "@/hooks/useRun";
import type { Analysis, SimulationResult } from "@/types/api";

const LEVEL = { low: ["Low Risk", "text-emerald-400"], moderate: ["Moderate Risk", "text-amber-400"], high: ["High Risk", "text-orange-400"], critical: ["Critical Risk", "text-red-400"] } as const;
const REC = { safe_to_review: "Apta para revisión (no es garantía de seguridad)", review_before_signing: "Revisar antes de firmar", do_not_sign: "No firmar", cannot_assess: "No se pudo evaluar" } as const;
export const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

export function SimulationCard({ s }: { s: SimulationResult }) {
  return (
    <div className="card">
      <p className="h2">Simulación (no transmite la transacción)</p>
      <p className="text-sm">Estado: <b>{s.status}</b> · {s.duration_ms} ms · CU: {s.compute_units_consumed ?? "n/d"}</p>
      {s.error && <p className="err">{s.error.code ? `${s.error.code}: ` : ""}{s.error.message}</p>}
      <p className="mt-1 text-xs text-slate-500">Una simulación exitosa no implica que la transacción sea segura.</p>
      {s.logs.length > 0 && <pre className="mt-2 max-h-48 overflow-auto rounded bg-black/40 p-2 text-xs">{s.logs.join("\n")}</pre>}
    </div>
  );
}

export function Report({ a, stored = false }: { a: Analysis; stored?: boolean }) {
  const [exp, setExp] = useState(a.explanation);
  const { run, loading, error } = useRun();
  const t = a.transaction_summary;
  const [label, color] = LEVEL[a.risk_level];
  const explain = () => run(async () => { const r = await api.explain(a.analysis_id); setExp(r.explanation.explanation); });
  return (
    <div className="space-y-4">
      <div className="card">
        <p className={`text-2xl font-bold ${color}`}>{label} · {a.risk_score}/100</p>
        <div className="my-2 h-2 rounded bg-white/10"><div className="h-2 rounded bg-gradient-to-r from-cyan-400 to-violet-500" style={{ width: `${a.risk_score}%` }} /></div>
        <p className="text-sm">Recomendación del backend: <b>{REC[a.recommendation]}</b></p>
        <p className="text-xs text-slate-500">{new Date(a.created_at).toLocaleString()} · {a.network} · {short(a.wallet_address)}</p>
      </div>
      <div className="card">
        <p className="h2">Programas e instrucciones</p>
        {t.programs.map((p) => <p key={p.program_id} className="text-sm">{short(p.program_id)} · {p.instruction_count} instr. · reputación: {p.reputation}</p>)}
        {t.unknown_instructions.length > 0 && <p className="mt-1 text-sm text-amber-400">{t.unknown_instructions.length} instrucción(es) desconocida(s)</p>}
      </div>
      <div className="card">
        <p className="h2">Transferencias</p>
        {t.transfers.length === 0 && <p className="text-sm text-slate-500">Ninguna identificada.</p>}
        {t.transfers.map((x, i) => <p key={i} className="text-sm">{x.type}: {x.amount} · {short(x.from)} → {short(x.to)}{x.mint ? ` · mint ${short(x.mint)}` : ""}</p>)}
        <p className="h2 mt-3">Cambios de autoridad</p>
        {t.authority_changes.length === 0 && <p className="text-sm text-slate-500">Ninguno identificado.</p>}
        {t.authority_changes.map((c, i) => <p key={i} className="text-sm text-orange-400">{c.authority_type}: {short(c.account)} · {short(c.current_authority)} → {short(c.new_authority)}</p>)}
      </div>
      <div className="card">
        <p className="h2">Hallazgos</p>
        {a.findings.length === 0 && <p className="text-sm text-slate-500">Sin hallazgos.</p>}
        {a.findings.map((f) => <div key={f.code} className="mb-2 text-sm"><b>{f.title}</b> <span className="text-slate-500">[{f.severity}]</span><br />{f.description}</div>)}
      </div>
      {stored ? <p className="text-xs text-slate-500">Limitación actual del backend: los análisis guardados no devuelven la simulación.</p> : <SimulationCard s={a.simulation} />}
      {a.limitations.length > 0 && <div className="card"><p className="h2">Limitaciones</p>{a.limitations.map((l, i) => <p key={i} className="text-sm text-slate-400">• {l}</p>)}</div>}
      <div className="card">
        <p className="h2">Explicación (IA)</p>
        {exp ? <p className="whitespace-pre-wrap text-sm">{exp}</p> : <button className="btn" onClick={explain} disabled={loading}>{loading ? "Generando…" : "Explain this analysis"}</button>}
        <p className="mt-2 text-xs text-slate-500">La IA solo explica los hallazgos; no aprueba transacciones.</p>
        {error && <p className="err">{error}</p>}
      </div>
    </div>
  );
}

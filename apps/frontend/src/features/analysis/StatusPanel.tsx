"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/services/api";
import { useRun } from "@/hooks/useRun";
import type { Network, TxStatus } from "@/types/api";

export function StatusPanel({ signature, network }: { signature: string; network: Network }) {
  const [s, setS] = useState<TxStatus | null>(null);
  const done = useRef(false);
  const { run, loading, error } = useRun();
  const check = () => run(async () => {
    const r = await api.status({ network, signature });
    setS(r);
    if (r.status === "finalized" || r.error) done.current = true;
  });
  useEffect(() => {
    done.current = false; check();
    const t = setInterval(() => { if (!done.current) check(); }, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, network]);
  return (
    <div className="card">
      <p className="h2">Estado de la transacción</p>
      <p className="break-all text-xs text-slate-400">{signature}</p>
      <p className="text-sm">Estado: <b>{s ? (s.status === "not_found" ? "aún no encontrada" : s.status) : "consultando…"}</b> · Confirmación: {s?.confirmation ?? "n/d"} · Slot: {s?.slot ?? "n/d"}</p>
      {s?.error != null && <p className="err">Error: {JSON.stringify(s.error)}</p>}
      {error && <p className="err">{error}</p>}
      <button className="btn2 mt-2" onClick={check} disabled={loading}>{loading ? "Consultando…" : "Actualizar"}</button>
    </div>
  );
}

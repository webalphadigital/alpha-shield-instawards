import { useState } from "react";
import { errMsg } from "@/services/api";

/** Envuelve una llamada async con estados de carga y error. */
export function useRun() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    setLoading(true); setError(null);
    try { return await fn(); } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }
  return { run, loading, error };
}

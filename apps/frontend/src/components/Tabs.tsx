"use client";
import { useId, useState, type ReactNode } from "react";

export type Tab = { id: string; label: ReactNode; content: ReactNode };

// Inactive panels stay mounted (hidden) so their local state survives tab switches.
export function Tabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const base = useId();
  return <div className="space-y-3">
    <div role="tablist" aria-label={label} className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 p-1 sm:flex">
      {tabs.map((t) => <button key={t.id} type="button" role="tab" id={`${base}-${t.id}-tab`} aria-selected={active === t.id} aria-controls={`${base}-${t.id}`} onClick={() => setActive(t.id)}
        className={"press flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition " + (active === t.id ? "bg-violet-500/15 text-violet-300" : "text-slate-400 hover:bg-white/5 hover:text-slate-100")}>{t.label}</button>)}
    </div>
    {tabs.map((t) => <div key={t.id} role="tabpanel" id={`${base}-${t.id}`} aria-labelledby={`${base}-${t.id}-tab`} hidden={active !== t.id} className="tab-panel space-y-2">{t.content}</div>)}
  </div>;
}

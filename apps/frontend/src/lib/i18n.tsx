"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { EN } from "@/lib/i18n-en";

export type Lang = "es" | "en";
export const LANG_KEY = "as-lang";
let current: Lang = "es";

export const getLang = () => current;

/** Spanish source text is the key; English comes from `EN`, falling back to Spanish. */
export function t(es: string, vars?: Record<string, string | number>): string {
  let text = current === "en" ? EN[es] ?? es : es;
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
  return text;
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "es", setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("es");
  current = lang;
  useEffect(() => {
    const saved = localStorage.getItem(LANG_KEY);
    setLangState(saved === "es" || saved === "en" ? saved : navigator.language.toLowerCase().startsWith("es") ? "es" : "en");
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = (l: Lang) => { localStorage.setItem(LANG_KEY, l); setLangState(l); };
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

/** Subscribes the calling component to language changes. */
export const useLang = () => useContext(Ctx);

export function LangToggle({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLang();
  const next = lang === "es" ? "en" : "es";
  return <button type="button" onClick={() => setLang(next)} className={"btn2 press !px-3 font-bold " + className}
    aria-label={next === "en" ? "Switch to English" : "Cambiar a español"} title={next === "en" ? "English" : "Español"}>
    <span key={lang} className="block animate-spin-in">{next.toUpperCase()}</span>
  </button>;
}

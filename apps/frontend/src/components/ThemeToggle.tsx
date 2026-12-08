"use client";
import { useEffect, useState } from "react";

export const THEME_KEY = "as-theme";
// Runs before hydration so the saved or system theme is applied without a flash.
export const themeInitScript = `try{var t=localStorage.getItem("${THEME_KEY}")||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.classList.add(t)}catch(e){document.documentElement.classList.add("dark")}`;

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  useEffect(() => { setTheme(document.documentElement.classList.contains("light") ? "light" : "dark"); }, []);
  const toggle = () => {
    const next = theme === "light" ? "dark" : "light";
    const apply = () => { document.documentElement.classList.remove("light", "dark"); document.documentElement.classList.add(next); };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) doc.startViewTransition(apply); else apply();
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    setTheme(next);
  };
  const label = theme === "light" ? "Activar modo oscuro" : "Activar modo claro";
  return <button type="button" onClick={toggle} aria-label={label} title={label} className={"btn2 press !px-3 " + className}>
    <span key={theme ?? "x"} className="block animate-spin-in">{theme === "light"
      ? <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
      : <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>}</span>
  </button>;
}

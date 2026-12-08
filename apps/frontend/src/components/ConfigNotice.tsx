"use client";
import { t, useLang } from "@/lib/i18n";

export function ConfigNotice({ missing }: { missing: string[] }) {
  useLang();
  return <div role="alert" className="relative z-50 border-b border-red-400/40 bg-red-50 px-4 py-2 text-center text-xs text-red-800 dark:bg-red-950 dark:text-red-200">
    <strong>{t("Configuración incompleta")}.</strong> {t("Este despliegue no tiene estas variables públicas, así que el inicio de sesión y los análisis no funcionan:")} <code>{missing.join(", ")}</code>
  </div>;
}

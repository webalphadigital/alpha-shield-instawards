import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Nunito } from "next/font/google";
import { Providers } from "@/components/Providers";
import { LangProvider } from "@/lib/i18n";
import { themeInitScript } from "@/components/ThemeToggle";
import "@/styles/globals.css";
const sans = Nunito({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
export const metadata: Metadata = { title: "Alpha Shield — Multichain Security", description: "Analiza transacciones blockchain antes de firmar en múltiples redes." };
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="es" className={sans.variable} suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeInitScript }} /></head>
    <body><LangProvider><Providers>{children}</Providers></LangProvider></body>
  </html>;
}

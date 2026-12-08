"use client";
import { LangToggle, t, useLang } from "@/lib/i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { usePathname, useRouter } from "next/navigation";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useApp } from "@/components/Providers";
import { getSupabase } from "@/lib/supabase";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ScrollReveal } from "@/components/ScrollReveal";
import { Assistant } from "@/components/Assistant";

const NAV = [["/dashboard", "Dashboard"], ["/analyze", "Analizar"], ["/history", "Historial"], ["/wallets", "Wallets"], ["/threats", "Inteligencia"], ["/multichain", "Redes"], ["/manual", "Manual"]];
type EthereumProvider = { request(args: { method: string; params?: unknown[] }): Promise<unknown> };
declare global { interface Window { ethereum?: EthereumProvider } }

export function Shell({ children }: { children: ReactNode }) {
  useLang();
  const { session, ready, networks, networkId, setNetworkId } = useApp();
  const router = useRouter(); const path = usePathname();
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = navRef.current; const item = nav?.querySelector<HTMLElement>("[data-active]");
    if (nav && item) nav.scrollTo({ left: item.offsetLeft - nav.clientWidth / 2 + item.clientWidth / 2, behavior: "smooth" });
  }, [path, ready, session]);
  const [address, setAddress] = useState(""); const [walletError, setWalletError] = useState("");
  useEffect(() => { if (ready && !session) router.replace("/login?next=" + encodeURIComponent(path)); }, [ready, session, router, path]);
  async function signOut() { await getSupabase().auth.signOut(); router.replace("/login"); }
  async function connectWallet() {
    setWalletError("");
    if (!window.ethereum) { setWalletError(t("No se detectó una wallet EVM compatible, como MetaMask.")); return; }
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" }) as string[];
      setAddress(accounts?.[0] ?? "");
    } catch { setWalletError(t("No se pudo conectar la wallet.")); }
  }
  if (!ready || !session) return <p className="p-8 text-slate-400">{t("Cargando sesión…")}</p>;
  return <div className="mx-auto max-w-7xl p-3 pb-10 sm:p-4 md:p-6">
    <header className="mb-5 space-y-3 sm:mb-7 sm:space-y-4">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <Link href="/dashboard" aria-label={t("Alpha Shield")} className="mr-auto sm:mr-2 max-sm:[&_.brand-tag]:hidden"><Brand size={36} tagline /></Link>
        <div className="flex items-center gap-2 sm:order-last"><LangToggle /><ThemeToggle /><button className="btn2" onClick={signOut}>{t("Salir")}</button></div>
        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <select className="input min-w-0 flex-1 sm:!w-auto sm:flex-none" value={networkId} onChange={(e) => setNetworkId(e.target.value)} aria-label={t("Blockchain")}>
            {!networks.length && <option value="">{t("Sin redes habilitadas")}</option>}
            {networks.map((n) => <option key={n.network_id} value={n.network_id}>{n.name}</option>)}
          </select>
          {networkId.startsWith("solana:") ? <WalletMultiButton /> : <button className="btn2" onClick={connectWallet}>{address ? address.slice(0,6) + "…" + address.slice(-4) : t("Conectar wallet EVM")}</button>}
        </div>
      </div>
      <nav ref={navRef} className="nav-scroll -mx-3 flex gap-1 overflow-x-auto whitespace-nowrap border-b border-white/10 px-3 pb-3 text-sm sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
        {NAV.map(([href, label]) => <Link key={href} href={href} data-active={path.startsWith(href) || undefined} className={"press rounded-xl px-3.5 py-2 font-medium transition " + (path.startsWith(href) ? "bg-violet-500/15 text-violet-300" : "text-slate-400 hover:bg-white/5 hover:text-slate-100")}>{t(label)}</Link>)}
      </nav>
      {walletError && <p className="text-xs text-amber-300">{walletError}</p>}
    </header>
    <ScrollReveal />
    {children}
    <Assistant />
  </div>;
}

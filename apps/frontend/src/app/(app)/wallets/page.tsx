"use client";
import { t, useLang } from "@/lib/i18n";
import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useApp } from "@/components/Providers";

type EthereumProvider = { request(args: { method: string; params?: unknown[] }): Promise<unknown> };
declare global { interface Window { ethereum?: EthereumProvider } }

function SolanaWalletSection() {
  useLang();
  const { publicKey, connected, wallet } = useWallet();
  return <section className="card space-y-3"><h2 className="font-semibold">{t("Wallet Solana")}</h2><p className="text-sm text-slate-400">{t("Conector Solana independiente del resto de las redes.")}</p><WalletMultiButton />{connected && publicKey && <div className="rounded-lg border border-white/10 p-3"><p className="text-xs text-slate-500">{wallet?.adapter.name ?? "Wallet"}{t(" · dirección pública")}</p><p className="break-all text-sm">{publicKey.toBase58()}</p></div>}</section>;
}

export default function WalletsPage() {
  useLang();
  const { networks, networkId } = useApp();
  const [address, setAddress] = useState("");
  const [chain, setChain] = useState("");
  const [error, setError] = useState("");
  const selected = networks.find((n) => n.network_id === networkId);
  async function connectEvm() {
    setError("");
    if (!window.ethereum) { setError(t("No se detectó MetaMask u otro proveedor EVM compatible.")); return; }
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" }) as string[];
      const chainId = await window.ethereum.request({ method: "eth_chainId" }) as string;
      setAddress(accounts?.[0] ?? ""); setChain(chainId);
    } catch { setError(t("La conexión fue cancelada o falló.")); }
  }
  return <div className="space-y-4">
    <section className="card space-y-3"><p className="text-xs uppercase tracking-[.2em] text-cyan-300">{t("Wallet connections")}</p><h1 className="text-2xl font-semibold">{t("Conexiones de wallets")}</h1><p className="text-sm text-slate-400">{t("Alpha Shield no custodia activos ni solicita claves privadas. La conexión permite leer la dirección pública y la red activa; la firma permanece siempre bajo control de la wallet.")}</p></section>
    {selected?.namespace === "solana" ? <SolanaWalletSection /> : <section className="card space-y-3"><h2 className="font-semibold">{t("Wallet EVM")}</h2><p className="text-sm text-slate-400">{t("Conectá MetaMask u otra wallet compatible con EIP-1193.")}</p><button className="btn" onClick={connectEvm}>{t("Conectar wallet EVM")}</button>{address && <div className="rounded-lg border border-white/10 p-3"><p className="text-xs text-slate-500">{t("Dirección pública")}</p><p className="break-all text-sm">{address}</p><p className="mt-2 text-xs text-slate-500">{t("Chain ID detectado: ")}{chain}</p><button className="btn2 mt-3" onClick={() => { setAddress(""); setChain(""); }}>{t("Desconectar vista")}</button></div>}{error && <p className="text-sm text-amber-300">{error}</p>}</section>}
    <section className="card space-y-2"><h2 className="font-semibold">{t("Conector activo")}</h2><p className="text-sm text-slate-400">{selected ? selected.name + " · " + (selected.namespace === "eip155" ? "EIP-1193" : t("Solana Wallet Adapter")) : t("No hay una red activa.")}</p><p className="text-xs text-slate-500">{t("Los conectores son específicos por ecosistema y no condicionan el motor de riesgo multichain.")}</p></section>
  </div>;
}

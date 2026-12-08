"use client";
import { createContext, createElement, useContext, useEffect, useState, type ComponentType, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import { getSupabase, missingPublicEnv, supabaseConfigured } from "@/lib/supabase";
import { ConfigNotice } from "@/components/ConfigNotice";
import type { V2Network } from "@/types/v2";

interface AppContext {
  session: Session | null; ready: boolean; networks: V2Network[];
  networkId: string; setNetworkId: (id: string) => void;
  refreshNetworks: () => Promise<void>;
}
const Context = createContext<AppContext | null>(null);
const CompatibleConnectionProvider = ConnectionProvider as unknown as ComponentType<{ endpoint: string; children?: ReactNode }>;
export function useApp() {
  const value = useContext(Context);
  if (!value) throw new Error("useApp must be used inside Providers");
  return value;
}
export function Providers({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [networks, setNetworks] = useState<V2Network[]>([]);
  const [networkId, setNetworkId] = useState("");
  const refreshNetworks = async () => {
    if (!supabaseConfigured) { setNetworks([]); return; }
    const { data } = await getSupabase().auth.getSession();
    const token = data.session?.access_token;
    if (!token) { setNetworks([]); return; }
    const base = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
    const response = await fetch(base + "/api/v2/networks", { cache: "no-store", headers: { Authorization: "Bearer " + token } });
    if (!response.ok) throw new Error("No se pudo cargar el registro de redes (" + response.status + ").");
    const result = await response.json() as { networks: V2Network[] };
    setNetworks(result.networks);
    setNetworkId((current) => result.networks.some((n) => n.network_id === current) ? current : result.networks[0]?.network_id ?? "");
  };
  useEffect(() => {
    if (!supabaseConfigured) { console.error("Alpha Shield: missing public env " + missingPublicEnv.join(", ")); setReady(true); return; }
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (session) void refreshNetworks().catch(() => setNetworks([])); else setNetworks([]); }, [session]);
  const app = <Context.Provider value={{ session, ready, networks, networkId, setNetworkId, refreshNetworks }}>{children}</Context.Provider>;
  // Keep the provider tree stable across network changes so page state is not remounted.
  const endpoint = networkId === "solana:mainnet"
    ? process.env.NEXT_PUBLIC_SOLANA_RPC_MAINNET ?? "https://api.mainnet-beta.solana.com"
    : process.env.NEXT_PUBLIC_SOLANA_RPC_DEVNET ?? "https://api.devnet.solana.com";
  return createElement(CompatibleConnectionProvider, { endpoint }, <WalletProvider wallets={[]} autoConnect={networkId.startsWith("solana:")}><WalletModalProvider>{missingPublicEnv.length > 0 && <ConfigNotice missing={missingPublicEnv} />}{app}</WalletModalProvider></WalletProvider>);
}

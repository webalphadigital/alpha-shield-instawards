import { randomUUID } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { badRequest, conflict, notFound } from "../../shared/errors.js";
import type { Network } from "../../shared/types.js";

export interface WalletRow {
  id: string;
  address: string;
  network: Network;
  label: string | null;
  created_at: string;
}

export class WalletService {
  constructor(private readonly supabase: SupabaseClient) {}

  async register(userId: string, input: { address: string; network: Network; label?: string }): Promise<WalletRow> {
    try {
      new PublicKey(input.address);
    } catch {
      throw badRequest("address is not a valid Solana public key");
    }

    const { data, error } = await this.supabase
      .from("wallets")
      .insert({
        id: randomUUID(),
        user_id: userId,
        address: input.address,
        network: input.network,
        label: input.label ?? null
      })
      .select("id,address,network,label,created_at")
      .single();

    if (error) {
      if (error.code === "23505") throw conflict("Wallet already registered for this network");
      throw new Error(`Failed to register wallet: ${error.message}`);
    }
    return data as WalletRow;
  }

  async list(userId: string): Promise<WalletRow[]> {
    const { data, error } = await this.supabase
      .from("wallets")
      .select("id,address,network,label,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Failed to list wallets: ${error.message}`);
    return (data ?? []) as WalletRow[];
  }

  async remove(userId: string, walletId: string): Promise<void> {
    const { data, error } = await this.supabase
      .from("wallets")
      .delete()
      .eq("id", walletId)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(`Failed to delete wallet: ${error.message}`);
    if (!data) throw notFound("Wallet not found");
  }
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { badRequest, conflict } from "../../shared/errors.js";
import type { ThreatLookupResult } from "../risk-engine/risk-engine.js";

export interface ThreatIndicatorRow {
  id: string;
  indicator_type: string;
  value: string;
  severity: string;
  confidence: number;
  status: string;
  source: string;
  detected_at: string;
  expires_at: string | null;
  active: boolean;
}

export class ThreatIntelligenceService {
  constructor(private readonly supabase: SupabaseClient) {}

  async lookupAddress(address: string): Promise<ThreatIndicatorRow[]> {
    const { data, error } = await this.supabase
      .from("threat_indicators")
      .select("*")
      .eq("value", address)
      .eq("active", true)
      .order("detected_at", { ascending: false });
    if (error) throw new Error(`Threat lookup failed: ${error.message}`);
    return (data ?? []) as ThreatIndicatorRow[];
  }

  async lookupProgramsAndDestinations(
    programs: string[],
    destinations: string[]
  ): Promise<{ programReputation: Record<string, ThreatLookupResult>; destinationReputation: Record<string, ThreatLookupResult> }> {
    const programReputation: Record<string, ThreatLookupResult> = {};
    const destinationReputation: Record<string, ThreatLookupResult> = {};

    for (const program of programs) {
      const rows = await this.lookupAddress(program);
      programReputation[program] = this.toLookupResult(rows);
    }
    for (const destination of destinations) {
      const rows = await this.lookupAddress(destination);
      destinationReputation[destination] = this.toLookupResult(rows);
    }
    return { programReputation, destinationReputation };
  }

  private toLookupResult(rows: ThreatIndicatorRow[]): ThreatLookupResult {
    if (rows.length === 0) {
      return { status: "unknown", severity: "info", confidence: 0, source: "none" };
    }
    const highest = rows.reduce((best, row) => {
      const order = { unknown: 0, reported: 1, suspected: 2, confirmed: 3 } as Record<string, number>;
      return order[row.status] > order[best.status] ? row : best;
    }, rows[0]);
    return {
      status: highest.status as ThreatLookupResult["status"],
      severity: highest.severity as ThreatLookupResult["severity"],
      confidence: highest.confidence,
      source: highest.source
    };
  }

  async reportIndicator(input: {
    indicator_type: string;
    value: string;
    severity: string;
    confidence: number;
    source: string;
    evidence?: unknown;
  }): Promise<ThreatIndicatorRow> {
    if (!["wallet", "program", "domain", "token_mint", "url"].includes(input.indicator_type)) {
      throw badRequest("Unsupported indicator type");
    }
    const { data, error } = await this.supabase
      .from("threat_indicators")
      .insert({
        indicator_type: input.indicator_type,
        value: input.value,
        severity: input.severity,
        confidence: input.confidence,
        status: "reported",
        source: input.source,
        evidence: input.evidence ?? {}
      })
      .select("*")
      .single();
    if (error) {
      if (error.code === "23505") throw conflict("Indicator already exists for this source");
      throw new Error(`Threat report failed: ${error.message}`);
    }
    return data as ThreatIndicatorRow;
  }
}

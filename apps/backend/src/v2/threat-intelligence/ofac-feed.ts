import { createHash, randomUUID } from "node:crypto";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { SupabaseClient } from "@supabase/supabase-js";

const SOURCE = "ofac_sdn";
const MAX_FEED_BYTES = 50 * 1024 * 1024;
const BATCH_SIZE = 400;
const MAX_REDIRECTS = 3;
// The OFAC Sanctions List Service answers with a 302 to a pre-signed S3 object in AWS GovCloud.
const ALLOWED_FEED_HOSTS = [
  /^sanctionslistservice\.ofac\.treas\.gov$/,
  /^[a-z0-9-]+\.s3\.us-gov-west-1\.amazonaws\.com$/
];

function assertAllowedFeedUrl(url: URL): void {
  if (url.protocol !== "https:" || !ALLOWED_FEED_HOSTS.some((host) => host.test(url.hostname))) {
    throw new Error(`OFAC feed URL host is not allowed: ${url.protocol}//${url.hostname}`);
  }
}

/** Follow at most MAX_REDIRECTS redirects, and only to HTTPS hosts on the OFAC allowlist. */
export async function fetchOfacFeed(sourceUrl: string, timeoutMs: number, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const signal = AbortSignal.timeout(timeoutMs);
  let url = new URL(sourceUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertAllowedFeedUrl(url);
    const response = await fetchImpl(url, { headers: { "accept": "application/xml,text/xml" }, signal, redirect: "manual" });
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get("location");
    if (!location) throw new Error(`OFAC source returned HTTP ${response.status} without a Location header.`);
    url = new URL(location, url);
  }
  throw new Error("OFAC source exceeded the redirect limit.");
}

interface OfacIndicator {
  source_record_id: string;
  network_id: string;
  indicator_type: "wallet";
  value: string;
  severity: "critical";
  confidence: number;
  status: "confirmed";
  source: typeof SOURCE;
  source_url: string;
  feed_generation: string;
  detected_at: string;
  last_seen_at: string;
  expires_at: string;
  active: boolean;
  evidence: Record<string, unknown>;
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}
function asText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  return "";
}

/**
 * OFAC SDN XML uses idType/idNumber pairs for digital-currency identifiers.
 * `maxAgeHours` is how long imported indicators stay valid after this sync; `maxPublicationAgeHours`
 * is how old the OFAC publication may be (OFAC does not publish on a fixed schedule).
 */
export function parseOfacSdnXml(xml: string, generation: string, sourceUrl: string, now: Date, maxAgeHours: number, maxPublicationAgeHours: number = maxAgeHours): { records: OfacIndicator[]; published_at: string } {
  const validation = XMLValidator.validate(xml);
  if (validation !== true) throw new Error("OFAC XML failed structural validation.");
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: true,
    parseTagValue: false,
    trimValues: true,
    isArray: (name) => name === "sdnEntry" || name === "id"
  });
  const document = parser.parse(xml) as Record<string, any>;
  const root = document.sdnList ?? document.SDNList ?? document;
  const publication = root.publshInformation ?? root.publishInformation ?? {};
  const publishedRaw = asText(publication.Publish_Date ?? publication.publishDate ?? publication.PublishDate);
  const dateMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(publishedRaw);
  if (!dateMatch) throw new Error("OFAC feed publication date is missing or invalid.");
  const publishedAt = new Date(Date.UTC(Number(dateMatch[3]), Number(dateMatch[1]) - 1, Number(dateMatch[2])));
  if (!Number.isFinite(publishedAt.getTime()) || publishedAt.getTime() > now.getTime() + 24 * 60 * 60 * 1000) {
    throw new Error("OFAC feed publication date is invalid or in the future.");
  }
  if (now.getTime() - publishedAt.getTime() > maxPublicationAgeHours * 60 * 60 * 1000) {
    throw new Error("OFAC feed publication is stale; the previous active generation was preserved.");
  }
  const entries = asArray<Record<string, any>>(root.sdnEntry ?? root.SDNEntry);
  const declaredCount = Number(asText(publication.Record_Count ?? publication.recordCount));
  if (Number.isFinite(declaredCount) && declaredCount > 0 && declaredCount !== entries.length) {
    throw new Error("OFAC feed record count does not match its publication metadata.");
  }
  if (entries.length === 0) throw new Error("OFAC XML contained no SDN entries; refusing to replace the active feed.");

  const expiresAt = new Date(now.getTime() + maxAgeHours * 60 * 60 * 1000).toISOString();
  const output = new Map<string, OfacIndicator>();
  for (const entry of entries) {
    const uid = asText(entry.uid ?? entry.uidNumber);
    const ids = asArray<Record<string, any>>(entry.idList?.id ?? entry.id);
    for (const id of ids) {
      const idType = asText(id.idType);
      const idNumber = asText(id.idNumber);
      // This initial release deliberately imports only Ethereum addresses.
      // Do not infer that an ETH address is sanctioned on Base or every EVM chain.
      if (idType.toUpperCase() !== "DIGITAL CURRENCY ADDRESS - ETH") continue;
      if (!/^0x[a-fA-F0-9]{40}$/.test(idNumber)) continue;
      const value = idNumber.toLowerCase();
      const key = `eip155:1:wallet:${value}`;
      output.set(key, {
        source_record_id: uid || key,
        network_id: "eip155:1",
        indicator_type: "wallet",
        value,
        severity: "critical",
        confidence: 1,
        status: "confirmed",
        source: SOURCE,
        source_url: sourceUrl,
        feed_generation: generation,
        detected_at: now.toISOString(),
        last_seen_at: now.toISOString(),
        expires_at: expiresAt,
        active: true,
        evidence: {
          authority: "U.S. Department of the Treasury - OFAC",
          list: "Specially Designated Nationals (SDN)",
          uid: uid || null,
          identifier_type: idType,
          verification: "direct_official_sanctions_list_entry"
        }
      });
    }
  }
  if (output.size === 0) throw new Error("OFAC feed parsed but contained no supported Ethereum digital-currency addresses; active feed was not changed.");
  return { records: [...output.values()], published_at: publishedAt.toISOString() };
}

export async function syncOfacSdnFeed(args: {
  supabase: SupabaseClient;
  sourceUrl: string;
  maxAgeHours: number;
  maxPublicationAgeHours: number;
  timeoutMs: number;
}): Promise<{ generation: string; record_count: number; checksum_sha256: string; expires_at: string; published_at: string }> {
  const generation = randomUUID();
  const startedAt = new Date();
  const { data: run, error: runError } = await args.supabase.from("threat_feed_sync_runs").insert({
    source: SOURCE, generation, source_url: args.sourceUrl, status: "running", fetched_at: startedAt.toISOString()
  }).select("id").single();
  if (runError || !run) throw new Error("Could not create threat feed audit record.");

  try {
    const response = await fetchOfacFeed(args.sourceUrl, args.timeoutMs);
    if (!response.ok) throw new Error(`OFAC source returned HTTP ${response.status}.`);
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_FEED_BYTES) throw new Error("OFAC feed exceeds the configured size limit.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_FEED_BYTES) throw new Error("OFAC feed is empty or exceeds the configured size limit.");
    const xml = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const checksum = createHash("sha256").update(bytes).digest("hex");
    const now = new Date();
    const parsed = parseOfacSdnXml(xml, generation, args.sourceUrl, now, args.maxAgeHours, args.maxPublicationAgeHours);
    const records = parsed.records;

    for (let offset = 0; offset < records.length; offset += BATCH_SIZE) {
      const batch = records.slice(offset, offset + BATCH_SIZE);
      const { error } = await args.supabase.from("threat_indicators").upsert(batch, {
        onConflict: "source,network_id,indicator_type,value"
      });
      if (error) throw new Error(`Could not persist OFAC feed batch: ${error.message}`);
    }

    const completedAt = new Date().toISOString();
    const { error: finalizeError } = await args.supabase.rpc("finalize_threat_feed_sync", {
      p_source: SOURCE,
      p_generation: generation,
      p_record_count: records.length,
      p_checksum_sha256: checksum,
      p_completed_at: completedAt
    });
    if (finalizeError) throw new Error(`Could not activate OFAC feed generation: ${finalizeError.message}`);

    return { generation, record_count: records.length, checksum_sha256: checksum, expires_at: records[0].expires_at, published_at: parsed.published_at };
  } catch (error) {
    await args.supabase.from("threat_feed_sync_runs").update({
      status: "failed",
      completed_at: new Date().toISOString(),
      error_message: error instanceof Error ? error.message.slice(0, 1000) : "Unknown feed error"
    }).eq("id", run.id);
    throw error;
  }
}

import { describe, expect, it } from "vitest";
import { fetchOfacFeed, parseOfacSdnXml } from "../src/v2/threat-intelligence/ofac-feed.js";

const validXml = (idType = "Digital Currency Address - ETH", address = "0x1111111111111111111111111111111111111111") => `<?xml version="1.0"?>
<sdnList>
  <publshInformation>
    <Publish_Date>11/26/2026</Publish_Date>
    <Record_Count>1</Record_Count>
  </publshInformation>
  <sdnEntry>
    <uid>12345</uid>
    <firstName>Test</firstName>
    <lastName>Sanctioned Entity</lastName>
    <idList>
      <id>
        <idType>${idType}</idType>
        <idNumber>${address}</idNumber>
      </id>
    </idList>
  </sdnEntry>
</sdnList>`;

describe("OFAC SDN feed parser", () => {
  const now = new Date("2026-11-26T12:00:00.000Z");

  it("imports official ETH digital currency identifiers as Ethereum-only confirmed indicators", () => {
    const result = parseOfacSdnXml(validXml(), "generation-1", "https://sanctionslistservice.ofac.treas.gov/SDN.XML", now, 36);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      network_id: "eip155:1",
      indicator_type: "wallet",
      value: "0x1111111111111111111111111111111111111111",
      status: "confirmed",
      severity: "critical",
      confidence: 1,
      source: "ofac_sdn"
    });
  });

  it("does not misclassify BTC or other unsupported currency addresses as Ethereum", () => {
    expect(() => parseOfacSdnXml(validXml("Digital Currency Address - XBT", "bc1qexample"), "generation-2", "https://ofac.test/SDN.XML", now, 36))
      .toThrow(/no supported Ethereum/);
  });

  it("rejects stale feeds before they can replace the active generation", () => {
    expect(() => parseOfacSdnXml(validXml(), "generation-3", "https://ofac.test/SDN.XML", new Date("2026-11-29T12:00:00.000Z"), 36))
      .toThrow(/stale/);
  });

  it("rejects malformed XML and empty feed content", () => {
    expect(() => parseOfacSdnXml("<sdnList><broken>", "generation-4", "https://ofac.test/SDN.XML", now, 36)).toThrow(/structural validation/);
    expect(() => parseOfacSdnXml("<sdnList><publshInformation><Publish_Date>11/26/2026</Publish_Date></publshInformation></sdnList>", "generation-5", "https://ofac.test/SDN.XML", now, 36)).toThrow(/no SDN entries/);
  });

  it("rejects a declared record count mismatch", () => {
    const xml = validXml().replace("<Record_Count>1</Record_Count>", "<Record_Count>2</Record_Count>");
    expect(() => parseOfacSdnXml(xml, "generation-6", "https://ofac.test/SDN.XML", now, 36)).toThrow(/record count/);
  });

  it("accepts an older publication within the publication window and expires indicators relative to the sync", () => {
    const later = new Date("2026-12-10T12:00:00.000Z");
    const result = parseOfacSdnXml(validXml(), "generation-7", "https://ofac.test/SDN.XML", later, 36, 720);
    expect(result.records[0].expires_at).toBe("2026-12-12T00:00:00.000Z");
    expect(() => parseOfacSdnXml(validXml(), "generation-8", "https://ofac.test/SDN.XML", new Date("2027-01-10T12:00:00.000Z"), 36, 720)).toThrow(/stale/);
  });
});

describe("OFAC feed download", () => {
  const source = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.XML";
  const s3 = "https://wc2h-sls-prod-public-published.s3.us-gov-west-1.amazonaws.com/Published/SDN.XML?X-Amz-Signature=abc";
  const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

  it("follows the official redirect to the GovCloud S3 object", async () => {
    const seen: string[] = [];
    const fake = (async (input: URL) => {
      seen.push(input.toString());
      return seen.length === 1 ? redirect(s3) : new Response("<sdnList/>", { status: 200 });
    }) as unknown as typeof fetch;
    const response = await fetchOfacFeed(source, 1000, fake);
    expect(response.status).toBe(200);
    expect(seen).toEqual([source, s3]);
  });

  it("refuses redirects to hosts outside the allowlist or without HTTPS", async () => {
    for (const target of ["https://evil.example/SDN.XML", "http://wc2h-sls-prod-public-published.s3.us-gov-west-1.amazonaws.com/SDN.XML", "https://bucket.s3.us-east-1.amazonaws.com/SDN.XML"]) {
      const fake = (async () => redirect(target)) as unknown as typeof fetch;
      await expect(fetchOfacFeed(source, 1000, fake)).rejects.toThrow(/not allowed/);
    }
  });

  it("stops after the redirect limit", async () => {
    const fake = (async () => redirect(source)) as unknown as typeof fetch;
    await expect(fetchOfacFeed(source, 1000, fake)).rejects.toThrow(/redirect limit/);
  });
});

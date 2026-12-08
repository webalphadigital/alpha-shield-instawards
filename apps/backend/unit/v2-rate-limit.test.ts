import { describe, expect, it, vi } from "vitest";

// The access token doubles as the user id; "bad" is rejected.
vi.mock("../src/v2/supabase.js", () => {
  const client = {
    auth: {
      getUser: async (token: string) => token === "bad"
        ? { data: { user: null }, error: new Error("invalid") }
        : { data: { user: { id: token, email: null } }, error: null }
    }
  };
  return { createV2AdminClient: () => client, createV2UserClient: () => client };
});

const base = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service", LOG_LEVEL: "fatal" };

async function build(env: Record<string, string>) {
  const { buildV2App } = await import("../src/v2/app.js");
  const { app } = await buildV2App({ ...base, ...env } as NodeJS.ProcessEnv);
  app.get("/ip", async (request) => ({ ip: request.ip }));
  await app.ready();
  const call = (o: { user?: string; socket?: string; xff?: string; url?: string }) => app.inject({
    method: "GET",
    url: o.url ?? "/api/v2/networks",
    remoteAddress: o.socket ?? "10.0.0.1",
    headers: { ...(o.user ? { authorization: `Bearer ${o.user}` } : {}), ...(o.xff ? { "x-forwarded-for": o.xff } : {}) }
  });
  return { app, call };
}

describe("rate limiting", () => {
  it("gives each authenticated user a separate counter behind the same IP", async () => {
    const { app, call } = await build({ RATE_LIMIT_MAX: "2", RATE_LIMIT_IP_MAX: "100" });
    expect((await call({ user: "alice" })).statusCode).toBe(200);
    expect((await call({ user: "alice" })).statusCode).toBe(200);
    const blocked = await call({ user: "alice" });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe("RATE_LIMITED");
    expect(blocked.headers["retry-after"]).toBeDefined();
    expect((await call({ user: "bob" })).statusCode).toBe(200);
    await app.close();
  });

  it("keeps a user's counter when the user changes IP or forges X-Forwarded-For", async () => {
    const { app, call } = await build({ RATE_LIMIT_MAX: "2", RATE_LIMIT_IP_MAX: "100", TRUSTED_PROXIES: "10.0.0.0/8" });
    await call({ user: "alice", xff: "1.1.1.1" });
    await call({ user: "alice", xff: "2.2.2.2" });
    expect((await call({ user: "alice", xff: "3.3.3.3", socket: "10.0.0.9" })).statusCode).toBe(429);
    await app.close();
  });

  it("ignores X-Forwarded-For entirely when no proxy is trusted", async () => {
    const { app, call } = await build({ RATE_LIMIT_IP_MAX: "2" });
    expect((await call({ url: "/ip", xff: "1.2.3.4" })).json().ip).toBe("10.0.0.1");
    expect((await call({ url: "/ip", xff: "5.6.7.8" })).statusCode).toBe(200);
    expect((await call({ url: "/ip", xff: "9.9.9.9" })).statusCode).toBe(429);
    await app.close();
  });

  it("ignores X-Forwarded-For from a peer that is not a trusted proxy", async () => {
    const { app, call } = await build({ RATE_LIMIT_IP_MAX: "2", TRUSTED_PROXIES: "10.0.0.0/8" });
    expect((await call({ url: "/ip", socket: "198.51.100.9", xff: "1.2.3.4" })).json().ip).toBe("198.51.100.9");
    expect((await call({ url: "/ip", socket: "198.51.100.9", xff: "5.6.7.8" })).statusCode).toBe(200);
    expect((await call({ url: "/ip", socket: "198.51.100.9", xff: "9.9.9.9" })).statusCode).toBe(429);
    await app.close();
  });

  it("uses only the address appended by the trusted proxy, not client-supplied entries", async () => {
    const { app, call } = await build({ RATE_LIMIT_IP_MAX: "2", TRUSTED_PROXIES: "10.0.0.0/8" });
    expect((await call({ url: "/ip", xff: "1.2.3.4, 203.0.113.7" })).json().ip).toBe("203.0.113.7");
    expect((await call({ url: "/ip", xff: "10.9.9.9, 203.0.113.7" })).json().ip).toBe("203.0.113.7");
    expect((await call({ url: "/ip", xff: "7.7.7.7, 6.6.6.6, 203.0.113.7" })).statusCode).toBe(429);
    expect((await call({ url: "/ip", xff: "1.2.3.4, 198.51.100.2" })).statusCode).toBe(200);
    await app.close();
  });

  it("skips a chain of trusted proxies to reach the client address", async () => {
    const { app, call } = await build({ TRUSTED_PROXIES: "10.0.0.0/8, 172.64.0.0/13" });
    expect((await call({ url: "/ip", xff: "6.6.6.6, 203.0.113.7, 172.64.1.1" })).json().ip).toBe("203.0.113.7");
    await app.close();
  });

  it("counts different client IPs separately behind the proxy", async () => {
    const { app, call } = await build({ RATE_LIMIT_IP_MAX: "1", TRUSTED_PROXIES: "uniquelocal" });
    expect((await call({ url: "/ip", xff: "203.0.113.7" })).statusCode).toBe(200);
    expect((await call({ url: "/ip", xff: "203.0.113.8" })).statusCode).toBe(200);
    expect((await call({ url: "/ip", xff: "203.0.113.7" })).statusCode).toBe(429);
    await app.close();
  });

  describe("Render chain (Cloudflare edge, then Render's private load balancer)", () => {
    // Value documented in docs/deployment.md: private ranges plus https://www.cloudflare.com/ips/
    const TRUSTED_PROXIES = "loopback,linklocal,uniquelocal,173.245.48.0/20,103.21.244.0/22,103.22.200.0/22,103.31.4.0/22,141.101.64.0/18,108.162.192.0/18,190.93.240.0/20,188.114.96.0/20,197.234.240.0/22,198.41.128.0/17,162.158.0.0/15,104.16.0.0/13,104.24.0.0/14,172.64.0.0/13,131.0.72.0/22,2400:cb00::/32,2606:4700::/32,2803:f800::/32,2405:b500::/32,2405:8100::/32,2a06:98c0::/29,2c0f:f248::/32";
    const edge = "172.71.195.123";
    const balancer = "10.226.90.65";
    const peer = "10.226.90.70";

    it("resolves the real client and ignores entries the client forged", async () => {
      const { app, call } = await build({ TRUSTED_PROXIES });
      const ip = async (xff: string, socket = peer) => (await call({ url: "/ip", socket, xff })).json().ip;
      expect(await ip(`81.97.145.24, ${edge}, ${balancer}`)).toBe("81.97.145.24");
      expect(await ip(`1.2.3.4, 81.97.145.24, ${edge}, ${balancer}`)).toBe("81.97.145.24");
      expect(await ip(`10.0.0.5, 127.0.0.1, 81.97.145.24, ${edge}, ${balancer}`)).toBe("81.97.145.24");
      expect(await ip(`2a02:c7c:1::9, 2606:4700:10::1, ${balancer}`)).toBe("2a02:c7c:1::9");
      // Origin reached without Cloudflare: the forged edge address does not hide the real sender.
      expect(await ip(`1.2.3.4, ${edge}, 198.51.100.77, ${balancer}`)).toBe("198.51.100.77");
      // A peer outside the trusted ranges cannot use the header at all.
      expect(await ip(`81.97.145.24, ${edge}`, "198.51.100.9")).toBe("198.51.100.9");
      await app.close();
    });

    it("a client cannot dodge its limit or exhaust another client's by forging the header", async () => {
      const { app, call } = await build({ TRUSTED_PROXIES, RATE_LIMIT_IP_MAX: "2" });
      const from = (client: string, forged = "") => call({ url: "/ip", socket: peer, xff: `${forged}${client}, ${edge}, ${balancer}` });
      expect((await from("81.97.145.24", "9.9.9.1, ")).statusCode).toBe(200);
      expect((await from("81.97.145.24", "203.0.113.50, ")).statusCode).toBe(200);
      expect((await from("81.97.145.24", "9.9.9.3, ")).statusCode).toBe(429);
      expect((await from("203.0.113.50")).statusCode).toBe(200);
      await app.close();
    });
  });

  it("limits unauthenticated and invalid-token requests by IP before the token check", async () => {
    const { app, call } = await build({ RATE_LIMIT_IP_MAX: "2", RATE_LIMIT_MAX: "100" });
    expect((await call({ user: "bad" })).statusCode).toBe(401);
    expect((await call({})).statusCode).toBe(401);
    expect((await call({ user: "bad" })).statusCode).toBe(429);
    await app.close();
  });

  it("does not rate limit the health check", async () => {
    const { app, call } = await build({ RATE_LIMIT_IP_MAX: "1" });
    for (let i = 0; i < 5; i++) expect((await call({ url: "/health" })).statusCode).toBe(200);
    await app.close();
  });

  it("rejects trusting every address as a proxy", async () => {
    const { loadV2Config } = await import("../src/v2/config.js");
    for (const value of ["true", "*", "0.0.0.0/0", "10.0.0.0/8, ::/0"]) expect(() => loadV2Config({ ...base, TRUSTED_PROXIES: value })).toThrow();
    expect(loadV2Config(base).TRUSTED_PROXIES).toBe("");
    await expect(build({ TRUSTED_PROXIES: "not-an-address" })).rejects.toThrow();
  });
});

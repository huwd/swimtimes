import { describe, expect, it, vi } from "vitest";
import { relayUrl } from "../../../src/adapters/http/fetch-client.ts";
import { rebuild, relay } from "../src/index.ts";

const env = { RELAY_TOKEN: "s3cret", DEPLOY_HOOK_URL: "https://api.cloudflare.com/hook/abc" };
const BASE = "https://swimtimes-relay.example.workers.dev";

const upstreamOk = () =>
  vi.fn<typeof fetch>(async () => new Response('{"items":[]}', { status: 200, headers: { "Content-Type": "application/json", "Set-Cookie": "laravel_session=x" } }));

const get = (path: string, headers: Record<string, string> = { "X-Relay-Token": "s3cret" }) => new Request(`${BASE}${path}`, { headers });

describe("relay", () => {
  it("fetches an allowed host's path and query, forwarding only User-Agent and Accept", async () => {
    const upstream = upstreamOk();
    const res = await relay(
      get("/api.everyoneactive.com/v1.0/centres?page=2", { "X-Relay-Token": "s3cret", "User-Agent": "swimtimes/0.1", Accept: "application/json", Cookie: "a=b" }),
      env,
      upstream,
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"items":[]}');
    expect(res.headers.get("Content-Type")).toBe("application/json");
    expect(res.headers.get("Set-Cookie")).toBeNull();

    const [target, init] = upstream.mock.calls[0]!;
    expect(String(target)).toBe("https://api.everyoneactive.com/v1.0/centres?page=2");
    const sent = new Headers(init?.headers);
    expect(sent.get("User-Agent")).toBe("swimtimes/0.1");
    expect(sent.get("Accept")).toBe("application/json");
    expect(sent.get("Cookie")).toBeNull();
    expect(sent.get("X-Relay-Token")).toBeNull();
  });

  it("passes the operator's error status through", async () => {
    const upstream = vi.fn<typeof fetch>(async () => new Response('{"message":"Server Error"}', { status: 500 }));
    const res = await relay(get("/api.everyoneactive.com/v1.0/centres/0295/timetable"), env, upstream);
    expect(res.status).toBe(500);
  });

  it.each([
    ["no token", get("/api.everyoneactive.com/v1.0/centres", {}), 401],
    ["a wrong token", get("/api.everyoneactive.com/v1.0/centres", { "X-Relay-Token": "s3cres" }), 401],
    ["a longer token", get("/api.everyoneactive.com/v1.0/centres", { "X-Relay-Token": "s3cret-and-more" }), 401],
    ["a host not on the list", get("/example.com/anything"), 403],
    ["a path that climbs out of the host", get("/api.everyoneactive.com/../example.com/x"), 403],
    ["a POST", new Request(`${BASE}/api.everyoneactive.com/v1.0/centres`, { method: "POST", headers: { "X-Relay-Token": "s3cret" } }), 405],
  ])("refuses %s", async (_name, request, status) => {
    const upstream = upstreamOk();
    const res = await relay(request, env, upstream);
    expect(res.status).toBe(status);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("refuses everything when no token is configured", async () => {
    const upstream = upstreamOk();
    const res = await relay(get("/api.everyoneactive.com/v1.0/centres", { "X-Relay-Token": "" }), { ...env, RELAY_TOKEN: "" }, upstream);
    expect(res.status).toBe(500);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("round-trips the URLs the scraper rewrites", async () => {
    const upstream = upstreamOk();
    const original = "https://api.everyoneactive.com/v1.0/centres/0295/timetable?x=1";
    await relay(get(new URL(relayUrl(original, { url: `${BASE}/`, token: "s3cret" })).pathname + "?x=1"), env, upstream);
    expect(String(upstream.mock.calls[0]![0])).toBe(original);
  });
});

describe("rebuild", () => {
  it("POSTs to the deploy hook", async () => {
    const upstream = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    await rebuild(env, upstream);
    expect(upstream).toHaveBeenCalledWith(env.DEPLOY_HOOK_URL, { method: "POST" });
  });

  it("fails loudly when the hook refuses", async () => {
    const upstream = vi.fn<typeof fetch>(async () => new Response("", { status: 404 }));
    await expect(rebuild(env, upstream)).rejects.toThrow("HTTP 404");
  });
});

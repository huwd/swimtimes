// Relays the scraper's requests to operator APIs from Cloudflare's network,
// and rebuilds the site on a schedule.
//
// Why: Everyone Active's API sits behind Cloudflare and refuses requests from
// GitHub's runners with HTTP 403, and probably other cloud build machines.
// Requests from a Worker get through. Every request a Worker makes carries a
// `CF-Worker` header naming this account's workers.dev subdomain, so the
// operator can see where it comes from and block it if they choose. If they
// do, don't work around it: the site falls back to the data branch.
//
// fetch: GET /<host>/<path>?<query> with header X-Relay-Token fetches
//   https://<host>/<path>?<query>, for hosts in ALLOWED_HOSTS only. It
//   forwards User-Agent and Accept and returns the status, content type and
//   body. It is not a general proxy.
// scheduled: POSTs to the site Worker's deploy hook, so the site is rebuilt and
//   scraped twice a day (see wrangler.toml).
//
// Secrets, set with `wrangler secret put`: RELAY_TOKEN, DEPLOY_HOOK_URL.

export interface Env {
  RELAY_TOKEN: string;
  DEPLOY_HOOK_URL: string;
}

export const ALLOWED_HOSTS: ReadonlySet<string> = new Set(["api.everyoneactive.com"]);

/** Compares two strings in time that depends only on their lengths. */
function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ (y[i % y.length] ?? 0);
  return diff === 0;
}

const text = (status: number, body: string) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function relay(request: Request, env: Env, upstream: typeof fetch = fetch): Promise<Response> {
  if (!env.RELAY_TOKEN) return text(500, "Relay token not configured\n");
  if (!sameSecret(request.headers.get("X-Relay-Token") ?? "", env.RELAY_TOKEN)) return text(401, "Unauthorised\n");
  if (request.method !== "GET") return text(405, "Only GET is relayed\n");

  const url = new URL(request.url);
  const [, host = "", ...rest] = url.pathname.split("/");
  if (!ALLOWED_HOSTS.has(host)) return text(403, "Host not allowed\n");

  const target = new URL(`https://${host}/${rest.join("/")}${url.search}`);
  if (target.host !== host) return text(400, "Bad path\n");

  const headers = new Headers();
  for (const name of ["User-Agent", "Accept"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const res = await upstream(target, { headers, redirect: "manual" });
  const out = new Headers({ "Cache-Control": "no-store" });
  const type = res.headers.get("Content-Type");
  if (type) out.set("Content-Type", type);
  return new Response(res.body, { status: res.status, headers: out });
}

export async function rebuild(env: Env, upstream: typeof fetch = fetch): Promise<void> {
  if (!env.DEPLOY_HOOK_URL) throw new Error("DEPLOY_HOOK_URL is not set");
  const res = await upstream(env.DEPLOY_HOOK_URL, { method: "POST" });
  if (!res.ok) throw new Error(`Deploy hook returned HTTP ${res.status}`);
}

export default {
  fetch: (request: Request, env: Env) => relay(request, env),
  scheduled: (_controller: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) => ctx.waitUntil(rebuild(env)),
};

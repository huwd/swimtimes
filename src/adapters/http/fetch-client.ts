import type { HttpClient } from "../../core/ports.ts";

const USER_AGENT = "swimtimes/0.1 (personal swimming timetable aggregator)";

/** A relay Worker (workers/relay) that fetches on the scraper's behalf, for build machines operators refuse. */
export interface Relay {
  url: string;
  token: string;
}

/** Rewrites `https://<host>/<path>` to the relay's `/<host>/<path>`. */
export function relayUrl(url: string, relay: Relay): string {
  const u = new URL(url);
  return `${relay.url.replace(/\/+$/, "")}/${u.host}${u.pathname}${u.search}`;
}

/** Fetches JSON over HTTP, at most one request per `minIntervalMs`, with retries on network errors and 5xx. */
export class FetchHttpClient implements HttpClient {
  readonly #minIntervalMs: number;
  readonly #retries: number;
  readonly #relay: Relay | undefined;
  #last = 0;

  constructor(options: { minIntervalMs?: number; retries?: number; relay?: Relay } = {}) {
    this.#minIntervalMs = options.minIntervalMs ?? 1000;
    this.#retries = options.retries ?? 2;
    this.#relay = options.relay;
  }

  async getJson(url: string): Promise<{ status: number; body: unknown }> {
    for (let attempt = 0; ; attempt++) {
      const wait = this.#last + this.#minIntervalMs * (attempt + 1) - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.#last = Date.now();
      try {
        const res = await fetch(this.#relay ? relayUrl(url, this.#relay) : url, {
          headers: {
            "User-Agent": USER_AGENT,
            Accept: "application/json",
            ...(this.#relay && { "X-Relay-Token": this.#relay.token }),
          },
          signal: AbortSignal.timeout(30_000),
        });
        const text = await res.text();
        if (res.status >= 500 && attempt < this.#retries) continue;
        let body: unknown = text;
        try {
          body = JSON.parse(text);
        } catch {
          // Leave non-JSON bodies as text; the adapter's schema check reports them.
        }
        return { status: res.status, body };
      } catch (e) {
        if (attempt >= this.#retries) throw e;
      }
    }
  }
}

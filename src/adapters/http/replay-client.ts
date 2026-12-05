import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { HttpClient } from "../../core/ports.ts";

/**
 * Answers requests from saved responses, so adapters and the pipeline run without the network.
 * The manifest maps each URL to `{ status, file }`, with `file` relative to the manifest.
 */
export class ReplayHttpClient implements HttpClient {
  readonly #manifestPath: string;
  #manifest: Record<string, { status: number; file: string }> | null = null;

  constructor(manifestPath: string) {
    this.#manifestPath = resolve(manifestPath);
  }

  async getJson(url: string): Promise<{ status: number; body: unknown }> {
    this.#manifest ??= JSON.parse(await readFile(this.#manifestPath, "utf8"));
    const entry = this.#manifest![url];
    if (!entry) throw new Error(`No saved response for ${url} in ${this.#manifestPath}`);
    const body = JSON.parse(await readFile(resolve(dirname(this.#manifestPath), entry.file), "utf8"));
    return { status: entry.status, body };
  }
}

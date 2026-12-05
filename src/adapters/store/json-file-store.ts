import { appendFile, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Store } from "../../core/ports.ts";
import { Venue, VenueTimetable, type ScrapeRun } from "../../core/schema.ts";

/**
 * Keeps everything as JSON files under one data directory:
 * `venues/<operator>/<venue>.json` (hand-maintained), `timetables/<operator>/<venue>.json` and `runs/<date>.jsonl`.
 */
export class JsonFileStore implements Store {
  readonly #root: string;

  constructor(root: string) {
    this.#root = root;
  }

  async loadVenues(): Promise<Venue[]> {
    const dir = join(this.#root, "venues");
    const files = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith(".json")).sort();
    const venues: Venue[] = [];
    for (const file of files) {
      const parsed = Venue.safeParse(JSON.parse(await readFile(join(dir, file), "utf8")));
      if (!parsed.success) throw new Error(`Invalid venue config ${file}: ${parsed.error.message}`);
      venues.push(parsed.data);
    }
    return venues;
  }

  #timetablePath(venueId: string): string {
    return join(this.#root, "timetables", `${venueId}.json`);
  }

  async loadTimetable(venueId: string): Promise<VenueTimetable | null> {
    try {
      return VenueTimetable.parse(JSON.parse(await readFile(this.#timetablePath(venueId), "utf8")));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  }

  async saveTimetable(timetable: VenueTimetable): Promise<void> {
    const path = this.#timetablePath(timetable.venueId);
    await mkdir(dirname(path), { recursive: true });
    const temp = `${path}.tmp`;
    await writeFile(temp, `${JSON.stringify(VenueTimetable.parse(timetable), null, 2)}\n`);
    await rename(temp, path);
  }

  async appendRun(run: ScrapeRun): Promise<void> {
    const path = join(this.#root, "runs", `${run.startedAt.slice(0, 10)}.jsonl`);
    await mkdir(dirname(path), { recursive: true });
    await appendFile(path, `${JSON.stringify(run)}\n`);
  }
}

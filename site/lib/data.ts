import { withBase } from "./paths.ts";
import { JsonFileStore } from "../../src/adapters/store/json-file-store.ts";
import type { VenueTimetable } from "../../src/core/schema.ts";
import { type SiteData, toSiteData } from "../../src/core/site-data.ts";

let cached: Promise<SiteData> | null = null;

/** Loads venues and timetables from the data directory (SWIMTIMES_DATA, default `data`) at build time. */
export function loadSiteData(): Promise<SiteData> {
  cached ??= (async () => {
    const store = new JsonFileStore(process.env["SWIMTIMES_DATA"] ?? "data");
    const venues = await store.loadVenues();
    const timetables = new Map<string, VenueTimetable>();
    for (const v of venues) {
      const t = await store.loadTimetable(v.id);
      if (t) timetables.set(v.id, t);
    }
    return toSiteData(venues, timetables, new Date().toISOString());
  })();
  return cached;
}

export const venuePath = (venueId: string): string => withBase(`/venues/${venueId}/`);

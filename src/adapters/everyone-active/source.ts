import { type Clock, type HttpClient, SourceError, type TimetableSource } from "../../core/ports.ts";
import type { ScrapeResult, Venue } from "../../core/schema.ts";
import { EaTimetable, timetableUrl } from "./api.ts";
import { mapTimetable } from "./map.ts";

/** Reads Everyone Active centres' usual weekly timetables. Venue config needs `adapterConfig.siteId`. */
export class EveryoneActiveSource implements TimetableSource {
  readonly name = "everyone-active";
  readonly #http: HttpClient;
  readonly #clock: Clock;

  constructor(http: HttpClient, clock: Clock) {
    this.#http = http;
    this.#clock = clock;
  }

  async fetchTimetable(venue: Venue): Promise<ScrapeResult> {
    const siteId = venue.adapterConfig["siteId"];
    if (typeof siteId !== "string" || !/^\d{4}$/.test(siteId)) {
      throw new SourceError(`Venue ${venue.id} needs adapterConfig.siteId, a 4-digit Everyone Active centre ID`);
    }
    const url = timetableUrl(siteId);
    const response = await this.#http.getJson(url);
    if (response.status !== 200) {
      throw new SourceError(`Everyone Active timetable returned HTTP ${response.status} for centre ${siteId}`, response.status);
    }
    const parsed = EaTimetable.safeParse(response.body);
    if (!parsed.success) {
      throw new SourceError(`Everyone Active timetable has an unexpected shape: ${parsed.error.issues[0]?.message ?? "unknown"}`);
    }
    const { sessions, warnings } = mapTimetable(parsed.data);
    return { fetchedAt: this.#clock.now().toString(), sourceUrl: url, sessions, warnings };
  }
}

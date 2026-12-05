import type { ScrapeResult, ScrapeRun, Venue, VenueTimetable } from "./schema.ts";

/** Fetches one venue's timetable from an operator. One implementation per operator platform. */
export interface TimetableSource {
  readonly name: string;
  fetchTimetable(venue: Venue): Promise<ScrapeResult>;
}

/** Minimal HTTP access, so adapters can be replayed from fixtures in tests. */
export interface HttpClient {
  getJson(url: string): Promise<{ status: number; body: unknown }>;
}

export interface Clock {
  now(): Temporal.Instant;
}

export interface Store {
  loadVenues(): Promise<Venue[]>;
  loadTimetable(venueId: string): Promise<VenueTimetable | null>;
  saveTimetable(timetable: VenueTimetable): Promise<void>;
  appendRun(run: ScrapeRun): Promise<void>;
}

export interface Alert {
  venueId: string;
  outcome: ScrapeRun["outcome"];
  message: string;
  run: ScrapeRun;
}

export interface Notifier {
  notify(alert: Alert): Promise<void>;
  /** Called after a good run, so an open alert for the venue can be closed. */
  resolve(venueId: string, run: ScrapeRun): Promise<void>;
}

export class SourceError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "SourceError";
    this.status = status;
  }
}

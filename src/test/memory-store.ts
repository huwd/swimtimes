import type { Alert, Notifier, Store } from "../core/ports.ts";
import type { ScrapeRun, Venue, VenueTimetable } from "../core/schema.ts";

export class MemoryStore implements Store {
  venues: Venue[] = [];
  timetables = new Map<string, VenueTimetable>();
  runs: ScrapeRun[] = [];
  async loadVenues() {
    return this.venues;
  }
  async loadTimetable(venueId: string) {
    return this.timetables.get(venueId) ?? null;
  }
  async saveTimetable(t: VenueTimetable) {
    this.timetables.set(t.venueId, structuredClone(t));
  }
  async appendRun(run: ScrapeRun) {
    this.runs.push(run);
  }
}

export class RecordingNotifier implements Notifier {
  alerts: Alert[] = [];
  resolved: string[] = [];
  async notify(alert: Alert) {
    this.alerts.push(alert);
  }
  async resolve(venueId: string) {
    this.resolved.push(venueId);
  }
}

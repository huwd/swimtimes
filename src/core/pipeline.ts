import { normalise } from "./normalise.ts";
import type { Clock, Notifier, Store, TimetableSource } from "./ports.ts";
import { ScrapeResult, Session, type RunOutcome, type ScrapeRun, type Venue, type VenueTimetable } from "./schema.ts";
import { windowDates } from "./time.ts";

export interface PipelineDeps {
  clock: Clock;
  store: Store;
  notifier: Notifier;
  sources: ReadonlyMap<string, TimetableSource>;
  windowDays: number;
}

export interface SanityResult {
  outcome: RunOutcome;
  problems: string[];
}

/** Checks a parsed scrape against the venue's last good data, to catch breakage that doesn't throw. */
export function checkSanity(sessions: readonly Session[], days: number, previous: VenueTimetable | null): SanityResult {
  const problems: string[] = [];
  if (sessions.length === 0) {
    return { outcome: "failed", problems: ["No sessions found"] };
  }
  if (previous && previous.status === "ok" && previous.window && previous.sessions.length > 0) {
    const prevDays =
      Temporal.PlainDate.from(previous.window.from).until(Temporal.PlainDate.from(previous.window.to)).days + 1;
    const before = previous.sessions.length / prevDays;
    const now = sessions.length / days;
    if (now < before / 2) {
      problems.push(`Sessions per day fell from ${before.toFixed(1)} to ${now.toFixed(1)}`);
    }
  }
  return { outcome: problems.length ? "suspect" : "ok", problems };
}

const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Scrapes one venue. A venue's published sessions are replaced only by a good run;
 * otherwise the previous sessions are kept and marked stale.
 */
export async function runVenue(venue: Venue, deps: PipelineDeps): Promise<ScrapeRun> {
  const started = deps.clock.now();
  const runId = `${started.toString()}/${venue.id}`;
  const previous = await deps.store.loadTimetable(venue.id);
  const dates = windowDates(started, venue.timeZone, deps.windowDays);
  const window = { from: dates[0]!.toString(), to: dates.at(-1)!.toString() };

  let outcome: RunOutcome = "failed";
  let warnings: string[] = [];
  let error: string | null = null;
  let sourceUrl: string | null = null;
  let sessions: Session[] = [];

  const source = deps.sources.get(venue.adapter);
  try {
    if (!source) throw new Error(`No adapter called "${venue.adapter}"`);
    const result = ScrapeResult.parse(await source.fetchTimetable(venue));
    sourceUrl = result.sourceUrl;
    const normalised = normalise(venue, result.sessions, dates, runId);
    sessions = normalised.sessions.map((s) => Session.parse(s));
    warnings = [...result.warnings, ...normalised.warnings];
    const sanity = checkSanity(sessions, deps.windowDays, previous);
    outcome = sanity.outcome;
    if (sanity.problems.length) error = sanity.problems.join("; ");
  } catch (e) {
    outcome = "failed";
    error = errorMessage(e);
  }

  const finished = deps.clock.now().toString();
  const run: ScrapeRun = {
    id: runId,
    venueId: venue.id,
    adapter: venue.adapter,
    startedAt: started.toString(),
    finishedAt: finished,
    outcome,
    sessionCount: sessions.length,
    warnings,
    error,
    sourceUrl,
  };

  const timetable: VenueTimetable =
    outcome === "ok"
      ? {
          schemaVersion: 1,
          venueId: venue.id,
          status: "ok",
          lastAttemptAt: finished,
          lastSuccessAt: finished,
          lastRunId: runId,
          lastError: null,
          window,
          sessions,
        }
      : {
          schemaVersion: 1,
          venueId: venue.id,
          status: previous && previous.sessions.length > 0 ? "stale" : "no-data",
          lastAttemptAt: finished,
          lastSuccessAt: previous?.lastSuccessAt ?? null,
          lastRunId: runId,
          lastError: error,
          window: previous?.window ?? null,
          sessions: previous?.sessions ?? [],
        };

  await deps.store.saveTimetable(timetable);
  await deps.store.appendRun(run);
  if (outcome === "ok") {
    await deps.notifier.resolve(venue.id, run);
  } else {
    await deps.notifier.notify({ venueId: venue.id, outcome, message: error ?? outcome, run });
  }
  return run;
}

export async function runAll(venues: readonly Venue[], deps: PipelineDeps): Promise<ScrapeRun[]> {
  const runs: ScrapeRun[] = [];
  for (const venue of venues.filter((v) => v.enabled)) {
    runs.push(await runVenue(venue, deps));
  }
  return runs;
}

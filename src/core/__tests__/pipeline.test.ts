import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EveryoneActiveSource } from "../../adapters/everyone-active/source.ts";
import { ReplayHttpClient } from "../../adapters/http/replay-client.ts";
import { fixedClock } from "../../adapters/system/clock.ts";
import { MemoryStore, RecordingNotifier } from "../../test/memory-store.ts";
import type { TimetableSource } from "../ports.ts";
import { runVenue } from "../pipeline.ts";
import { type Session, Venue } from "../schema.ts";

const root = new URL("../../../", import.meta.url);
const venue = (name: string) =>
  Venue.parse(JSON.parse(readFileSync(new URL(`data/venues/everyone-active/${name}.json`, root), "utf8")));
const flitwick = venue("flitwick");

function setup(manifest: string, now = "2026-12-07T08:00:00Z", store = new MemoryStore()) {
  const clock = fixedClock(now);
  const notifier = new RecordingNotifier();
  const source = new EveryoneActiveSource(new ReplayHttpClient(new URL(`fixtures/${manifest}`, root).pathname), clock);
  const sources = new Map<string, TimetableSource>([["everyone-active", source]]);
  return { store, notifier, deps: { clock, store, notifier, sources, windowDays: 7 } };
}

/** One line per session: easy to read in review and to compare with the operator's website. */
const describeWeek = (sessions: Session[]) =>
  sessions
    .map((s) => {
      const structured = s.rules.flatMap((r) => (r.structured ? [r.structured.type] : []));
      return [
        `${s.date} ${s.localStart}-${s.localEnd}`,
        (s.poolId ?? "-").padEnd(8),
        s.activity.padEnd(12),
        s.sourceName,
        s.tags.length ? `[${s.tags.join(", ")}]` : "",
        structured.length ? `{${structured.join(", ")}}` : "",
      ]
        .filter(Boolean)
        .join("  ");
    })
    .join("\n");

describe("runVenue", () => {
  it("publishes a week of dated sessions from Everyone Active's usual timetable", async () => {
    const { store, notifier, deps } = setup("replay.json");
    const run = await runVenue(flitwick, deps);

    expect(run).toMatchObject({ outcome: "ok", error: null, warnings: [] });
    const t = store.timetables.get(flitwick.id)!;
    expect(t).toMatchObject({ status: "ok", window: { from: "2026-12-07", to: "2026-12-13" }, lastError: null });
    expect(new Set(t.sessions.map((s) => s.id)).size).toBe(t.sessions.length);
    expect(t.sessions.every((s) => s.basis === "weekly-pattern")).toBe(true);
    expect(notifier.resolved).toEqual([flitwick.id]);
    await expect(describeWeek(t.sessions)).toMatchFileSnapshot("__snapshots__/flitwick-week-2026-12-07.txt");
  });

  it("converts to summer time offsets", async () => {
    const { store, deps } = setup("replay.json", "2026-07-06T08:00:00Z");
    await runVenue(flitwick, deps);
    const s = store.timetables.get(flitwick.id)!.sessions.find((x) => x.localStart === "09:00")!;
    expect(s.start).toBe(`${s.date}T09:00:00+01:00`);
  });

  it("keeps the last good sessions, marked stale, when the operator fails", async () => {
    const good = setup("replay.json");
    await runVenue(flitwick, good.deps);
    const before = good.store.timetables.get(flitwick.id)!;

    const outage = setup("replay-outage.json", "2026-12-07T20:00:00Z", good.store);
    const run = await runVenue(flitwick, outage.deps);

    expect(run.outcome).toBe("failed");
    expect(run.error).toContain("HTTP 500");
    const after = outage.store.timetables.get(flitwick.id)!;
    expect(after).toMatchObject({ status: "stale", lastSuccessAt: before.lastSuccessAt, lastError: run.error });
    expect(after.sessions).toEqual(before.sessions);
    expect(outage.notifier.alerts.map((a) => a.outcome)).toEqual(["failed"]);
    expect(outage.store.runs.map((r) => r.outcome)).toEqual(["ok", "failed"]);
  });

  it("records no data when the first run fails", async () => {
    const { store, deps } = setup("replay-outage.json");
    await runVenue(flitwick, deps);
    expect(store.timetables.get(flitwick.id)).toMatchObject({ status: "no-data", sessions: [], lastSuccessAt: null });
  });

  it("flags a run as suspect when sessions per day halve, and keeps the old data", async () => {
    const good = setup("replay.json");
    await runVenue(flitwick, good.deps);
    const before = good.store.timetables.get(flitwick.id)!;

    const thin: TimetableSource = {
      name: "everyone-active",
      fetchTimetable: async (v) => {
        const full = await good.deps.sources.get("everyone-active")!.fetchTimetable(v);
        return { ...full, sessions: full.sessions.filter((s) => s.sourceName === "Adult Swimming") };
      },
    };
    const run = await runVenue(flitwick, { ...good.deps, sources: new Map([["everyone-active", thin]]) });

    expect(run.outcome).toBe("suspect");
    expect(run.error).toMatch(/Sessions per day fell from/);
    expect(good.store.timetables.get(flitwick.id)).toMatchObject({ status: "stale", sessions: before.sessions });
  });

  it("fails a venue whose adapter is unknown", async () => {
    const { deps } = setup("replay.json");
    const run = await runVenue({ ...flitwick, adapter: "nobody" }, deps);
    expect(run).toMatchObject({ outcome: "failed", error: 'No adapter called "nobody"' });
  });

  it("warns about pools missing from the venue config", async () => {
    const { deps } = setup("replay.json");
    const run = await runVenue({ ...flitwick, pools: [] }, deps);
    expect(run.outcome).toBe("ok");
    expect(run.warnings).toContain('Pool "Main Pool" is not in the venue config');
  });
});

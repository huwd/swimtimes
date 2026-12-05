import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Venue } from "../../../core/schema.ts";
import { ReplayHttpClient } from "../../http/replay-client.ts";
import { fixedClock } from "../../system/clock.ts";
import { EaTimetable } from "../api.ts";
import { mapTimetable } from "../map.ts";
import { EveryoneActiveSource } from "../source.ts";

const fixture = (path: string) => EaTimetable.parse(JSON.parse(readFileSync(new URL(`../../../../fixtures/everyone-active/${path}`, import.meta.url), "utf8")));
const flitwick = Venue.parse(JSON.parse(readFileSync(new URL("../../../../data/venues/everyone-active/flitwick.json", import.meta.url), "utf8")));
const manifest = (name: string) => new URL(`../../../../fixtures/${name}`, import.meta.url).pathname;
const clock = fixedClock("2026-12-07T08:00:00Z");

describe("mapTimetable", () => {
  const { sessions, warnings } = mapTimetable(fixture("2026-12-05/timetable-0295.json"));
  const named = (name: string) => sessions.filter((s) => s.sourceName === name);

  it("keeps pool sessions and drops gym, classes and booking windows", () => {
    expect(warnings).toEqual([]);
    const names = new Set(sessions.map((s) => s.sourceName));
    expect(names).toContain("Public Swimming");
    expect(names).toContain("Stage 4 Swimming Lessons");
    expect(names).toContain("Aqua Aerobics");
    expect(names).not.toContain("Squash - 45 Minutes");
    expect([...names].some((n) => /private swimming lesson/i.test(n))).toBe(false);
  });

  it("maps the weekly slots, pool, prices, lanes and rules of a session", () => {
    const family = named("Family Swimming");
    expect(family.every((s) => s.poolName === "Teaching Pool" && s.when.kind === "weekly")).toBe(true);
    expect(family.find((s) => s.when.kind === "weekly" && s.when.weekday === 1 && s.when.start === "09:00")).toBeDefined();
    const one = family[0]!;
    expect(one).toMatchObject({
      sourceCategory: "Swimming Timetable",
      sourceGroup: "Family & Public Swimming",
      sourceAudience: "Everyone Welcome",
      booking: "bookable",
      capacity: 34,
      hasLanes: false,
      currency: "GBP",
    });
    expect(one.prices).toContainEqual({ band: "adult", amount: 6.15, offPeakAmount: null });
    expect(one.rules.map((r) => r.label)).toEqual(["Under 8s", "Infants", "Bookees", "Swim Nappies", "Please Note"]);
    expect(named("Lane Swimming in Fast Lanes")[0]!.hasLanes).toBe(true);
  });
});

describe("EveryoneActiveSource", () => {
  it("reads a centre's timetable", async () => {
    const result = await new EveryoneActiveSource(new ReplayHttpClient(manifest("replay.json")), clock).fetchTimetable(flitwick);
    expect(result.sourceUrl).toBe("https://api.everyoneactive.com/v1.0/centres/0295/timetable");
    expect(result.fetchedAt).toBe("2026-12-07T08:00:00Z");
    expect(result.sessions.length).toBeGreaterThan(100);
  });

  it("reports the operator's server errors", async () => {
    const source = new EveryoneActiveSource(new ReplayHttpClient(manifest("replay-outage.json")), clock);
    await expect(source.fetchTimetable(flitwick)).rejects.toThrow("HTTP 500 for centre 0295");
  });

  it("rejects venues without a centre ID", async () => {
    const source = new EveryoneActiveSource(new ReplayHttpClient(manifest("replay.json")), clock);
    await expect(source.fetchTimetable({ ...flitwick, adapterConfig: {} })).rejects.toThrow("adapterConfig.siteId");
  });
});

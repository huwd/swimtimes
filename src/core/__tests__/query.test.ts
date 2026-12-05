import { describe, expect, it } from "vitest";
import { canTakeChild, FILTERS, formatDuration, fromMinutes, localNow, whatsOn } from "../query.ts";
import type { SiteSession } from "../site-data.ts";

const session = (over: Partial<SiteSession>): SiteSession => ({
  id: over.name ?? "s",
  venueId: "op/venue",
  poolId: "main",
  poolName: "Main pool",
  date: "2026-12-07",
  start: "09:00",
  end: "10:00",
  activity: "general-swim",
  tags: [],
  name: "Public Swimming",
  basis: "weekly-pattern",
  bookingUrl: null,
  hasLanes: false,
  adultPrice: null,
  juniorPrice: null,
  supervision: null,
  ...over,
});

describe("whatsOn", () => {
  const sessions = [
    session({ name: "early", start: "06:00", end: "09:30" }),
    session({ name: "long", start: "08:00", end: "16:00" }),
    session({ name: "soon", start: "10:00", end: "11:00" }),
    session({ name: "later", start: "12:30", end: "13:00" }),
    session({ name: "tomorrow", date: "2026-12-08", start: "09:00", end: "10:00" }),
    session({ name: "lesson", start: "09:00", end: "10:00", activity: "lessons" }),
  ];

  it("splits sessions into running and starting within the look-ahead", () => {
    const on = whatsOn(sessions, { date: "2026-12-07", time: "09:15" });
    expect(on.running.map((r) => [r.session.name, r.minutesLeft])).toEqual([
      ["long", 405],
      ["lesson", 45],
      ["early", 15],
    ]);
    expect(on.starting.map((s) => [s.session.name, s.minutesUntil])).toEqual([["soon", 45]]);
  });

  it("treats the end time as exclusive and applies filters", () => {
    const on = whatsOn(sessions, { date: "2026-12-07", time: "09:30" }, { filter: FILTERS.swims.test, lookAheadMinutes: 240 });
    expect(on.running.map((r) => r.session.name)).toEqual(["long"]);
    expect(on.starting.map((s) => s.session.name)).toEqual(["soon", "later"]);
  });
});

describe("canTakeChild", () => {
  it.each([
    [{ activity: "general-swim" }, true],
    [{ activity: "family-swim", tags: ["under-5s"] }, true],
    [{ activity: "general-swim", tags: ["adults", "quiet"] }, false],
    [{ activity: "general-swim", tags: ["women-only"] }, false],
    [{ activity: "lane-swim", tags: ["lane-slow"] }, false],
    [{ activity: "lessons", tags: ["juniors"] }, false],
  ] as const)("%o → %s", (over, expected) => {
    expect(canTakeChild(session(over as Partial<SiteSession>))).toBe(expected);
  });
});

describe("time helpers", () => {
  it("reads local time in a venue's time zone", () => {
    expect(localNow("Europe/London", new Date("2026-07-06T23:30:00Z"))).toEqual({ date: "2026-07-07", time: "00:30" });
    expect(localNow("Europe/London", new Date("2026-12-07T08:05:00Z"))).toEqual({ date: "2026-12-07", time: "08:05" });
  });

  it("formats minutes", () => {
    expect(fromMinutes(65)).toBe("01:05");
    expect(fromMinutes(1500)).toBe("01:00");
    expect([formatDuration(45), formatDuration(60), formatDuration(135)]).toEqual(["45m", "1h", "2h 15m"]);
  });
});

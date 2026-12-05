import { describe, expect, it } from "vitest";
import { windowDates, zonedIso } from "../time.ts";

describe("zonedIso", () => {
  it("uses GMT in winter and BST in summer", () => {
    expect(zonedIso("2026-12-05", "07:00", "Europe/London")).toBe("2026-12-05T07:00:00+00:00");
    expect(zonedIso("2026-07-05", "07:00", "Europe/London")).toBe("2026-07-05T07:00:00+01:00");
  });
});

describe("windowDates", () => {
  it("starts on the local day of the given instant", () => {
    const dates = windowDates(Temporal.Instant.from("2026-12-06T23:30:00Z"), "Europe/London", 2);
    expect(dates.map(String)).toEqual(["2026-12-06", "2026-12-07"]);
  });
});

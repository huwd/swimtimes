import { describe, expect, it } from "vitest";
import { joinSlots } from "../slots.ts";

const slot = (start: string, end: string, key = "public", date = "2026-12-07") => ({ key, date, start, end });

describe("joinSlots", () => {
  it("joins back-to-back hourly slots, in any order", () => {
    expect(joinSlots([slot("10:00", "11:00"), slot("09:00", "10:00"), slot("11:00", "12:00")])).toEqual([
      slot("09:00", "12:00"),
    ]);
  });

  it("keeps gaps, other dates and other keys apart", () => {
    expect(
      joinSlots([
        slot("09:00", "10:00"),
        slot("12:00", "13:00"),
        slot("10:00", "11:00", "lanes"),
        slot("10:00", "11:00", "public", "2026-12-08"),
      ]),
    ).toEqual([
      slot("10:00", "11:00", "lanes"),
      slot("09:00", "10:00"),
      slot("12:00", "13:00"),
      slot("10:00", "11:00", "public", "2026-12-08"),
    ]);
  });

  it("drops exact duplicates and absorbs overlaps", () => {
    expect(joinSlots([slot("09:00", "10:00"), slot("09:00", "10:00"), slot("09:30", "10:45")])).toEqual([
      slot("09:00", "10:45"),
    ]);
  });
});

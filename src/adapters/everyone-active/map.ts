import type { Price, RawSession } from "../../core/schema.ts";
import type { EaItem, EaTimetable } from "./api.ts";

const WEEKDAYS: Record<string, number> = {
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
  Sunday: 7,
};

/** Highlights that are marketing or booking notes rather than rules about the session. */
const IGNORED_HIGHLIGHTS = new Set([
  "More Information",
  "Lanes",
  "Payment Method",
  "Payment Information",
  // "Times are subject to change"; sessions carry `basis: "weekly-pattern"` instead.
  "Days & Times",
]);

/**
 * Items that list when something can be booked (parties, private lessons) rather than when the pool is in use.
 * Their slots cover whole days, so including them would show the pool as busy all day.
 */
const EXCLUDED_CATEGORIES = new Set(["Birthday Parties"]);
const EXCLUDED_GROUPS = new Set(["Private / Small Group Lessons", "Swim Parties"]);

const isPoolItem = (item: EaItem): boolean =>
  !EXCLUDED_CATEGORIES.has(item.category) &&
  !EXCLUDED_GROUPS.has(item.what ?? "") &&
  (/swim/i.test(item.category) || /pool/i.test(item.location ?? ""));

const toAmount = (value: unknown): number | null => {
  if (value === false || value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

function mapPrices(item: EaItem): Price[] {
  const prices: Price[] = [];
  for (const [band, value] of Object.entries(item.prices ?? {})) {
    if (Array.isArray(value)) continue;
    const peak = toAmount(value.peak);
    const offPeak = toAmount(value.off_peak);
    if (peak === null && offPeak === null) continue;
    prices.push({
      band: band.toLowerCase(),
      amount: (peak ?? offPeak)!,
      offPeakAmount: offPeak !== null && offPeak !== peak ? offPeak : null,
    });
  }
  return prices;
}

function mapHasLanes(highlights: Record<string, string>): boolean | null {
  const lanes = highlights["Lanes"];
  if (!lanes) return null;
  if (/\bno lanes\b/i.test(lanes)) return false;
  if (/\blanes are available\b/i.test(lanes)) return true;
  return null;
}

const toLocalTime = (time: string): string | null => {
  const m = time.trim().match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null;
};

/** Maps Everyone Active's weekly timetable to raw sessions. Pure, so it is tested against saved responses. */
export function mapTimetable(timetable: EaTimetable): { sessions: RawSession[]; warnings: string[] } {
  const sessions: RawSession[] = [];
  const warnings: string[] = [];

  for (const item of timetable.items.filter(isPoolItem)) {
    const highlights = item.highlights && !Array.isArray(item.highlights) ? item.highlights : {};
    const capacity = Number.parseInt(String(item.spaces?.capacity ?? ""), 10);
    const bookingUrl = item.booking_url && URL.canParse(item.booking_url) ? item.booking_url : null;
    const base = {
      sourceId: item.uid,
      sourceName: item.description.trim(),
      sourceCategory: item.category,
      sourceGroup: item.what ?? null,
      sourceAudience: item.who ?? null,
      poolName: item.location?.trim() || null,
      booking: bookingUrl?.includes("book.everyoneactive.com") ? ("bookable" as const) : ("unknown" as const),
      bookingUrl,
      capacity: Number.isFinite(capacity) ? capacity : null,
      hasLanes: mapHasLanes(highlights),
      currency: "GBP",
      prices: mapPrices(item),
      rules: Object.entries(highlights)
        .filter(([label, text]) => !IGNORED_HIGHLIGHTS.has(label) && text.trim() !== "")
        .map(([label, text]) => ({ label, text })),
      description: item.full_description?.trim() || null,
    };

    for (const [day, slots] of Object.entries(item.times)) {
      const weekday = WEEKDAYS[day];
      if (!weekday) {
        warnings.push(`Unknown day "${day}" in "${item.description}"`);
        continue;
      }
      for (const slot of slots) {
        const start = toLocalTime(slot.start);
        const end = toLocalTime(slot.end);
        if (!start || !end) {
          warnings.push(`Unreadable time ${slot.start}–${slot.end} in "${item.description}"`);
          continue;
        }
        sessions.push({ ...base, when: { kind: "weekly", weekday, start, end } });
      }
    }
  }
  return { sessions, warnings };
}

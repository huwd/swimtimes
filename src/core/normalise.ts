import { classify } from "./classify.ts";
import { toRule } from "./rules.ts";
import type { RawSession, Session, Venue } from "./schema.ts";
import { joinSlots, type Slot } from "./slots.ts";
import { zonedIso } from "./time.ts";

export interface NormaliseResult {
  sessions: Session[];
  warnings: string[];
}

const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function resolvePool(venue: Venue, poolName: string | null): { id: string | null; name: string | null; known: boolean } {
  if (!poolName) return { id: null, name: null, known: true };
  const wanted = poolName.trim().toLowerCase();
  const pool = venue.pools.find((p) => p.sourceNames.some((n) => n.toLowerCase() === wanted));
  return pool ? { id: pool.id, name: pool.name, known: true } : { id: slug(poolName), name: poolName, known: false };
}

/**
 * Turns an adapter's raw sessions into dated, classified sessions for the given dates.
 * Weekly-pattern sessions are expanded onto every matching weekday; slots are joined.
 */
export function normalise(
  venue: Venue,
  raw: readonly RawSession[],
  dates: readonly Temporal.PlainDate[],
  runId: string,
): NormaliseResult {
  const warnings = new Set<string>();
  const byWeekday = new Map<number, string[]>();
  for (const d of dates) byWeekday.set(d.dayOfWeek, [...(byWeekday.get(d.dayOfWeek) ?? []), d.toString()]);
  const inWindow = new Set(dates.map(String));

  type Occurrence = Slot & { raw: RawSession };
  const occurrences: Occurrence[] = [];
  for (const r of raw) {
    if (r.when.end <= r.when.start) {
      warnings.add(`Skipped "${r.sourceName}" ${r.when.start}–${r.when.end}: ends before it starts`);
      continue;
    }
    const onDates = r.when.kind === "weekly" ? (byWeekday.get(r.when.weekday) ?? []) : inWindow.has(r.when.date) ? [r.when.date] : [];
    for (const date of onDates) {
      occurrences.push({ key: `${r.sourceId}|${r.poolName ?? ""}`, date, start: r.when.start, end: r.when.end, raw: r });
    }
  }

  const sessions: Session[] = joinSlots(occurrences).map((o) => {
    const r = o.raw;
    const pool = resolvePool(venue, r.poolName);
    if (!pool.known) warnings.add(`Pool "${r.poolName}" is not in the venue config`);
    const c = classify({ name: r.sourceName, category: r.sourceCategory, group: r.sourceGroup, audience: r.sourceAudience });
    if (!c.recognised) warnings.add(`Unrecognised session "${r.sourceName}" classified as other`);
    return {
      id: `${venue.id}/${o.date}T${o.start}/${pool.id ?? "venue"}/${slug(r.sourceName)}`,
      venueId: venue.id,
      poolId: pool.id,
      poolName: pool.name,
      date: o.date,
      localStart: o.start,
      localEnd: o.end,
      start: zonedIso(o.date, o.start, venue.timeZone),
      end: zonedIso(o.date, o.end, venue.timeZone),
      activity: c.activity,
      tags: c.tags,
      sourceName: r.sourceName,
      sourceCategory: r.sourceCategory,
      basis: r.when.kind === "weekly" ? "weekly-pattern" : "dated",
      booking: r.booking,
      bookingUrl: r.bookingUrl,
      capacity: r.capacity,
      hasLanes: r.hasLanes,
      currency: r.currency,
      prices: r.prices,
      rules: r.rules.map(toRule),
      description: r.description,
      runId,
    };
  });

  sessions.sort(
    (a, b) => a.date.localeCompare(b.date) || a.localStart.localeCompare(b.localStart) || a.id.localeCompare(b.id),
  );
  return { sessions, warnings: [...warnings] };
}

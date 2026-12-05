import { type SiteLayout, venueLayout } from "./layout.ts";
import type { Activity, Session, StructuredRule, Venue, VenueTimetable } from "./schema.ts";

/** Compact, browser-safe view of the published data, for the site and its client scripts. */
export interface SiteVenue {
  id: string;
  name: string;
  url: string | null;
  address: string | null;
  timeZone: string;
  status: VenueTimetable["status"];
  lastSuccessAt: string | null;
  lastError: string | null;
  window: { from: string; to: string } | null;
  /** The venue's pools drawn to scale, when their layout is known. */
  layout: SiteLayout | null;
}

export interface SiteSession {
  id: string;
  venueId: string;
  poolId: string | null;
  poolName: string | null;
  date: string;
  start: string;
  end: string;
  activity: Activity;
  tags: string[];
  name: string;
  basis: Session["basis"];
  bookingUrl: string | null;
  hasLanes: boolean | null;
  adultPrice: number | null;
  juniorPrice: number | null;
  supervision: Extract<StructuredRule, { type: "supervision-ratio" }> | null;
}

export interface SiteData {
  generatedAt: string;
  venues: SiteVenue[];
  sessions: SiteSession[];
}

const price = (s: Session, band: string) => s.prices.find((p) => p.band === band)?.amount ?? null;

export function toSiteSession(s: Session): SiteSession {
  const supervision = s.rules.find((r) => r.structured?.type === "supervision-ratio")?.structured;
  return {
    id: s.id,
    venueId: s.venueId,
    poolId: s.poolId,
    poolName: s.poolName,
    date: s.date,
    start: s.localStart,
    end: s.localEnd,
    activity: s.activity,
    tags: s.tags,
    name: s.sourceName,
    basis: s.basis,
    bookingUrl: s.bookingUrl,
    hasLanes: s.hasLanes,
    adultPrice: price(s, "adult"),
    juniorPrice: price(s, "junior"),
    supervision: supervision?.type === "supervision-ratio" ? supervision : null,
  };
}

export function toSiteData(
  venues: readonly Venue[],
  timetables: ReadonlyMap<string, VenueTimetable>,
  generatedAt: string,
): SiteData {
  const enabled = venues.filter((v) => v.enabled).sort((a, b) => a.name.localeCompare(b.name));
  return {
    generatedAt,
    venues: enabled.map((v) => {
      const t = timetables.get(v.id);
      return {
        id: v.id,
        name: v.name,
        url: v.url,
        address: v.address,
        timeZone: v.timeZone,
        status: t?.status ?? "no-data",
        lastSuccessAt: t?.lastSuccessAt ?? null,
        lastError: t?.lastError ?? null,
        window: t?.window ?? null,
        layout: venueLayout(v),
      };
    }),
    sessions: enabled.flatMap((v) => (timetables.get(v.id)?.sessions ?? []).map(toSiteSession)),
  };
}

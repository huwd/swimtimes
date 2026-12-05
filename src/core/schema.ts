import { z } from "zod";

/** Local calendar date, `YYYY-MM-DD`. */
export const LocalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Local wall-clock time, `HH:MM`. */
export const LocalTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/**
 * Where a fact came from. Higher in this list wins when sources disagree: manual > dataset > operator > planning > osm > ai.
 * `dataset` is a published, structured dataset such as Sport England's Active Places.
 * `planning` is a planning application's drawings or statements: the design as approved, which the built pool may differ from.
 */
export const FactSource = z.enum(["manual", "dataset", "operator", "planning", "osm", "ai", "unknown"]);
export type FactSource = z.infer<typeof FactSource>;

export const Fact = z.object({
  value: z.unknown(),
  source: FactSource,
  /** The source's own words, quoted, so the value can be checked. */
  evidence: z.string().optional(),
  sourceUrl: z.url().optional(),
  /** When the source was read, `YYYY-MM-DD`. */
  checked: LocalDate.optional(),
  /** Anything inferred rather than stated, or caveats about the value. */
  note: z.string().optional(),
  /** Attribution the source's licence requires wherever the value is shown, for example "Contains Data © Sport England". */
  attribution: z.string().optional(),
});
export type Fact = z.infer<typeof Fact>;

export const StructuredRule = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("supervision-ratio"),
    /** Children younger than this age need a supervising adult in the water. */
    underAge: z.number().int(),
    adultMinAge: z.number().int(),
    childrenPerAdult: z.number().int(),
  }),
  z.object({
    type: z.literal("lane-speed"),
    minSecondsPer25m: z.number().nullable(),
    maxSecondsPer25m: z.number().nullable(),
  }),
]);
export type StructuredRule = z.infer<typeof StructuredRule>;

export const Rule = z.object({
  label: z.string().nullable(),
  text: z.string(),
  source: FactSource,
  structured: StructuredRule.nullable(),
});
export type Rule = z.infer<typeof Rule>;

export const Activity = z.enum([
  "lane-swim",
  "general-swim",
  "family-swim",
  "fun-session",
  "aqua-fitness",
  "lessons",
  "club",
  "closed",
  "other",
]);
export type Activity = z.infer<typeof Activity>;

export const Pool = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  /** Names the operator uses for this pool, matched case-insensitively. */
  sourceNames: z.array(z.string()).default([]),
  /** Sport England Active Places `facilityid`, when the pool is recorded there. */
  activePlacesId: z.number().int().optional(),
  features: z.record(z.string(), Fact).default({}),
});
export type Pool = z.infer<typeof Pool>;

/** One pool's rectangle on a venue's floor plan, in metres. The plan's x axis points right and its y axis down. */
export const PoolPlacement = z.object({
  poolId: z.string(),
  x: z.number(),
  y: z.number(),
  /** Size along the plan's x axis. */
  w: z.number().positive(),
  /** Size along the plan's y axis. */
  h: z.number().positive(),
  /** Which plan axis the lanes run along, for pools with lanes. Lane 1 is at the smaller coordinate across the lanes. */
  lanesAlong: z.enum(["x", "y"]).optional(),
  /** Lanes used for each lane-speed tag, such as `{ "lane-fast": [7, 8] }`, when known. */
  laneUse: z.record(z.string(), z.array(z.number().int().positive())).default({}),
});
export type PoolPlacement = z.infer<typeof PoolPlacement>;

/** Where a venue's pools sit relative to each other, for drawing them to scale with north up. */
export const VenueLayout = z.object({
  /** Compass bearing, in degrees clockwise from north, of the plan's x axis. */
  planBearingDeg: z.number(),
  /** Whether the bearing has been checked, for example against the building outline in OpenStreetMap or on a visit. */
  bearingChecked: z.boolean(),
  source: FactSource,
  /** Where the positions came from and how the bearing was found. */
  note: z.string(),
  /** A plan point, in metres, pinned to a place on the map. Everything else is placed relative to it. */
  anchor: z.object({ plan: z.tuple([z.number(), z.number()]), lon: z.number(), lat: z.number() }),
  /** The building's outline from OpenStreetMap, as [lon, lat] points, when it is mapped. */
  building: z
    .object({
      osmId: z.string(),
      ring: z.array(z.tuple([z.number(), z.number()])).min(4),
      checked: LocalDate,
      attribution: z.string(),
    })
    .nullable()
    .default(null),
  pools: z.array(PoolPlacement),
});
export type VenueLayout = z.infer<typeof VenueLayout>;

export const Venue = z.object({
  id: z.string().regex(/^[a-z0-9-]+\/[a-z0-9-]+$/),
  name: z.string(),
  operator: z.string(),
  adapter: z.string(),
  adapterConfig: z.record(z.string(), z.unknown()).default({}),
  address: z.string().nullable().default(null),
  location: z.object({ lat: z.number(), lon: z.number() }).nullable().default(null),
  timeZone: z.string(),
  url: z.url().nullable().default(null),
  pools: z.array(Pool).default([]),
  facilities: z.record(z.string(), Fact).default({}),
  layout: VenueLayout.nullable().default(null),
  enabled: z.boolean().default(true),
});
export type Venue = z.infer<typeof Venue>;
export type VenueInput = z.input<typeof Venue>;

export const Price = z.object({
  band: z.string(),
  amount: z.number(),
  offPeakAmount: z.number().nullable(),
});
export type Price = z.infer<typeof Price>;

export const Booking = z.enum(["turn-up", "bookable", "unknown"]);
export const Basis = z.enum(["dated", "weekly-pattern"]);

/** What an adapter returns: the operator's data mapped to fields, but not yet classified or dated. */
export const RawSession = z.object({
  when: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("weekly"), weekday: z.number().int().min(1).max(7), start: LocalTime, end: LocalTime }),
    z.object({ kind: z.literal("dated"), date: LocalDate, start: LocalTime, end: LocalTime }),
  ]),
  sourceId: z.string(),
  sourceName: z.string(),
  sourceCategory: z.string().nullable(),
  sourceGroup: z.string().nullable(),
  sourceAudience: z.string().nullable(),
  poolName: z.string().nullable(),
  booking: Booking,
  bookingUrl: z.url().nullable(),
  capacity: z.number().int().nullable(),
  hasLanes: z.boolean().nullable(),
  currency: z.string().nullable(),
  prices: z.array(Price),
  rules: z.array(z.object({ label: z.string().nullable(), text: z.string() })),
  description: z.string().nullable(),
});
export type RawSession = z.infer<typeof RawSession>;

export const ScrapeResult = z.object({
  fetchedAt: z.string(),
  sourceUrl: z.url(),
  sessions: z.array(RawSession),
  warnings: z.array(z.string()),
});
export type ScrapeResult = z.infer<typeof ScrapeResult>;

export const Session = z.object({
  id: z.string(),
  venueId: z.string(),
  poolId: z.string().nullable(),
  poolName: z.string().nullable(),
  date: LocalDate,
  localStart: LocalTime,
  localEnd: LocalTime,
  start: z.string(),
  end: z.string(),
  activity: Activity,
  tags: z.array(z.string()),
  sourceName: z.string(),
  sourceCategory: z.string().nullable(),
  basis: Basis,
  booking: Booking,
  bookingUrl: z.url().nullable(),
  capacity: z.number().int().nullable(),
  hasLanes: z.boolean().nullable(),
  currency: z.string().nullable(),
  prices: z.array(Price),
  rules: z.array(Rule),
  description: z.string().nullable(),
  runId: z.string(),
});
export type Session = z.infer<typeof Session>;

export const RunOutcome = z.enum(["ok", "suspect", "failed"]);
export type RunOutcome = z.infer<typeof RunOutcome>;

export const ScrapeRun = z.object({
  id: z.string(),
  venueId: z.string(),
  adapter: z.string(),
  startedAt: z.string(),
  finishedAt: z.string(),
  outcome: RunOutcome,
  sessionCount: z.number().int(),
  warnings: z.array(z.string()),
  error: z.string().nullable(),
  sourceUrl: z.string().nullable(),
});
export type ScrapeRun = z.infer<typeof ScrapeRun>;

/** The published file for one venue: its sessions and how fresh they are. */
export const VenueTimetable = z.object({
  schemaVersion: z.literal(1),
  venueId: z.string(),
  status: z.enum(["ok", "stale", "no-data"]),
  lastAttemptAt: z.string(),
  lastSuccessAt: z.string().nullable(),
  lastRunId: z.string(),
  lastError: z.string().nullable(),
  window: z.object({ from: LocalDate, to: LocalDate }).nullable(),
  sessions: z.array(Session),
});
export type VenueTimetable = z.infer<typeof VenueTimetable>;

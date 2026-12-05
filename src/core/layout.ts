import type { Venue, VenueLayout } from "./schema.ts";

/** A point in metres east and north of a venue layout's anchor. */
export type Point = [east: number, north: number];

export interface LaneShape {
  number: number;
  outline: Point[];
}

export interface PoolShape {
  poolId: string;
  name: string;
  outline: Point[];
  centre: Point;
  /** One strip per lane, numbered from 1, when the pool's lane count and direction are known. */
  lanes: LaneShape[];
  /** Lanes used for each lane-speed tag, when known. */
  laneUse: Record<string, number[]>;
}

/** A venue's pools, and its building outline if mapped, ready to draw with north up. */
export interface SiteLayout {
  bearingChecked: boolean;
  note: string;
  building: Point[] | null;
  pools: PoolShape[];
  /** The box around the pools, not the building, so a drawing can fit the pools and crop the building. */
  bounds: { minE: number; maxE: number; minN: number; maxN: number };
  /** Credits that the sources of the outline and pool sizes require. */
  attributions: string[];
}

const METRES_PER_DEGREE_LAT = 110_540;
const METRES_PER_DEGREE_LON_AT_EQUATOR = 111_320;

/** Converts a longitude and latitude to metres from the anchor. Accurate enough over a few hundred metres. */
export function lonLatToLocal(lon: number, lat: number, anchor: { lon: number; lat: number }): Point {
  const east = (lon - anchor.lon) * METRES_PER_DEGREE_LON_AT_EQUATOR * Math.cos((anchor.lat * Math.PI) / 180);
  const north = (lat - anchor.lat) * METRES_PER_DEGREE_LAT;
  return [east, north];
}

/**
 * Converts a floor plan point to metres from the anchor. The plan's x axis points along `planBearingDeg`
 * and its y axis 90° clockwise from that, as on a drawing with y pointing down the page.
 */
export function planToLocal(x: number, y: number, layout: Pick<VenueLayout, "planBearingDeg" | "anchor">): Point {
  const b = (layout.planBearingDeg * Math.PI) / 180;
  const dx = x - layout.anchor.plan[0];
  const dy = y - layout.anchor.plan[1];
  return [dx * Math.sin(b) + dy * Math.cos(b), dx * Math.cos(b) - dy * Math.sin(b)];
}

const rect = (x: number, y: number, w: number, h: number, layout: VenueLayout): Point[] => [
  planToLocal(x, y, layout),
  planToLocal(x + w, y, layout),
  planToLocal(x + w, y + h, layout),
  planToLocal(x, y + h, layout),
];

function laneCount(venue: Venue, poolId: string): number | null {
  const value = venue.pools.find((p) => p.id === poolId)?.features["swimmingLanes"]?.value;
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

/** Builds the drawable layout for a venue, or null if it has none. */
export function venueLayout(venue: Venue): SiteLayout | null {
  const layout = venue.layout;
  if (!layout) return null;

  const pools: PoolShape[] = layout.pools.map((p) => {
    const lanes = p.lanesAlong ? laneCount(venue, p.poolId) : null;
    const strips: LaneShape[] = [];
    if (lanes) {
      for (let i = 0; i < lanes; i++) {
        strips.push({
          number: i + 1,
          outline:
            p.lanesAlong === "x"
              ? rect(p.x, p.y + (i * p.h) / lanes, p.w, p.h / lanes, layout)
              : rect(p.x + (i * p.w) / lanes, p.y, p.w / lanes, p.h, layout),
        });
      }
    }
    return {
      poolId: p.poolId,
      name: venue.pools.find((vp) => vp.id === p.poolId)?.name ?? p.poolId,
      outline: rect(p.x, p.y, p.w, p.h, layout),
      centre: planToLocal(p.x + p.w / 2, p.y + p.h / 2, layout),
      lanes: strips,
      laneUse: p.laneUse,
    };
  });

  const building = layout.building ? layout.building.ring.map(([lon, lat]) => lonLatToLocal(lon, lat, layout.anchor)) : null;

  // The pools alone set the bounds, so they fill the drawing; the building may run past its edges.
  const all = pools.flatMap((p) => p.outline);
  const bounds = {
    minE: Math.min(...all.map((p) => p[0])),
    maxE: Math.max(...all.map((p) => p[0])),
    minN: Math.min(...all.map((p) => p[1])),
    maxN: Math.max(...all.map((p) => p[1])),
  };

  const attributions = new Set<string>();
  if (layout.building) attributions.add(layout.building.attribution);
  for (const p of venue.pools) {
    if (!layout.pools.some((lp) => lp.poolId === p.id)) continue;
    for (const f of Object.values(p.features)) if (f.attribution) attributions.add(f.attribution);
  }

  return {
    bearingChecked: layout.bearingChecked,
    note: layout.note,
    building,
    pools,
    bounds,
    attributions: [...attributions].sort(),
  };
}

/** Lanes a session uses, from its lane-speed tags and the pool's known lane use. Empty when not known. */
export function lanesForSession(pool: Pick<PoolShape, "laneUse">, tags: readonly string[]): number[] {
  const lanes = new Set<number>();
  for (const t of tags) for (const n of pool.laneUse[t] ?? []) lanes.add(n);
  return [...lanes].sort((a, b) => a - b);
}

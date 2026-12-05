import { describe, expect, it } from "vitest";
import { lanesForSession, lonLatToLocal, planToLocal, venueLayout } from "../layout.ts";
import { Venue } from "../schema.ts";

const close = (p: [number, number]) => p.map((n) => Math.round(n * 1000) / 1000);

const venue = (planBearingDeg: number) =>
  Venue.parse({
    id: "test/venue",
    name: "Test",
    operator: "Test",
    adapter: "test",
    timeZone: "UTC",
    pools: [
      {
        id: "main",
        name: "Main pool",
        features: { swimmingLanes: { value: 4, source: "manual" }, lengthM: { value: 25, source: "dataset", attribution: "Contains Data © Sport England" } },
      },
      { id: "small", name: "Small pool" },
    ],
    layout: {
      planBearingDeg,
      bearingChecked: true,
      source: "manual",
      note: "test",
      anchor: { plan: [0, 0], lon: 0, lat: 0 },
      pools: [
        { poolId: "main", x: 0, y: 0, w: 25, h: 10, lanesAlong: "x", laneUse: { "lane-fast": [4], "lane-slow": [1, 2] } },
        { poolId: "small", x: 0, y: 12, w: 8, h: 5 },
      ],
    },
  });

describe("planToLocal", () => {
  const anchor = { plan: [0, 0] as [number, number], lon: 0, lat: 0 };

  it("points the plan's x axis along the bearing and its y axis 90° clockwise", () => {
    expect(close(planToLocal(10, 0, { planBearingDeg: 0, anchor }))).toEqual([0, 10]);
    expect(close(planToLocal(0, 10, { planBearingDeg: 0, anchor }))).toEqual([10, 0]);
    expect(close(planToLocal(10, 0, { planBearingDeg: 90, anchor }))).toEqual([10, 0]);
    expect(close(planToLocal(0, 10, { planBearingDeg: 90, anchor }))).toEqual([0, -10]);
  });

  it("measures from the anchor's plan point", () => {
    expect(close(planToLocal(15, 5, { planBearingDeg: 0, anchor: { ...anchor, plan: [5, 5] } }))).toEqual([0, 10]);
  });
});

describe("lonLatToLocal", () => {
  it("converts small offsets to metres", () => {
    const [e, n] = lonLatToLocal(0.001, 52.001, { lon: 0, lat: 52 });
    expect(Math.round(e)).toBe(69);
    expect(Math.round(n)).toBe(111);
  });
});

describe("venueLayout", () => {
  it("returns null for a venue without a layout", () => {
    expect(venueLayout({ ...venue(0), layout: null })).toBeNull();
  });

  it("splits a pool with lanes into numbered strips", () => {
    const layout = venueLayout(venue(90))!;
    const main = layout.pools.find((p) => p.poolId === "main")!;
    expect(main.name).toBe("Main pool");
    expect(main.lanes.map((l) => l.number)).toEqual([1, 2, 3, 4]);
    // With the plan's x axis pointing east, lane 1 is the northernmost 2.5 m strip.
    expect(main.lanes[0]!.outline.map(close)).toEqual([
      [0, 0],
      [25, 0],
      [25, -2.5],
      [0, -2.5],
    ]);
    expect(layout.pools.find((p) => p.poolId === "small")!.lanes).toEqual([]);
  });

  it("covers every pool in its bounds and collects attributions", () => {
    const layout = venueLayout(venue(90))!;
    const rounded = Object.fromEntries(Object.entries(layout.bounds).map(([k, v]) => [k, Math.round(v * 1000) / 1000 + 0]));
    expect(rounded).toEqual({ minE: 0, maxE: 25, minN: -17, maxN: 0 });
    expect(layout.attributions).toEqual(["Contains Data © Sport England"]);
    expect(layout.building).toBeNull();
  });
});

describe("lanesForSession", () => {
  it("returns the lanes for a session's lane-speed tags", () => {
    const pool = { laneUse: { "lane-fast": [7, 8], "lane-slow": [1, 2] } };
    expect(lanesForSession(pool, ["lane-slow", "lane-fast"])).toEqual([1, 2, 7, 8]);
    expect(lanesForSession(pool, ["adults"])).toEqual([]);
  });
});

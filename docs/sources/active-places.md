# Sport England Active Places

Active Places is Sport England's database of sports facilities in England. It is the best source found so far for pool dimensions. Checked on 5 December 2026.

## What it has

Each pool is a separate record with `length`, `width`, `lanes`, `minimumdepth`, `maximumdepth`, `movablefloor`, `accessiblepoolentrysystem`, spectator seating, `yearbuilt`, `facstatus` (operational or closed) and `dimensionsestimate`, which says whether the size is estimated.

Records have no venue name, so the query is by distance from the venue's coordinates (400 m). Closed pools from old buildings on nearby sites come back too, so only `facstatus = Operational` is used.

## How to query it

The data is published as an ArcGIS feature service, with no key needed:

```text
https://services-eu1.arcgis.com/s9MgJChYyPlPX2Nk/ArcGIS/rest/services/GIS_Active_Places_Power_Swimming_Pools/FeatureServer/16/query
  ?geometry={lon},{lat}&geometryType=esriGeometryPoint&inSR=4326
  &distance=400&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects
  &outFields=*&returnGeometry=false&f=json
```

Responses from 5 December 2026 are in [`fixtures/active-places/2026-12-05/`](../../fixtures/active-places/2026-12-05/).

## Licence

Active Places data is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), according to the dataset's ArcGIS item (`9dbfd1b9c3db4d30b8325b9e345e5f96`). Any copy or modification must carry the statement "Contains Data © Sport England". Facts from Active Places carry that statement in their `attribution` field, and the site must show it wherever it shows them.

OpenStreetMap does not accept CC BY 4.0 data without an explicit waiver from the publisher, so these facts must not be uploaded to OpenStreetMap.

## What it showed for our venues

| Venue | Pool | Size | Depth | Notes |
| --- | --- | --- | --- | --- |
| Flitwick | Main | 25 × 17 m, 8 lanes | 1–1.8 m | Accessible entry |
| Flitwick | Teaching | 13 × 8 m | 0.89–1.8 m | Movable floor |
| Leighton | Main | 25 × 17 m, 8 lanes | 0.9–1.8 m | 130 spectator seats |
| Leighton | Teaching | 17 × 10 m | 0.1–2 m | Movable floor |
| Houghton Regis | Main | 25 × 21 m, 8 lanes | 1–1.8 m | Estimated size; movable floor recorded |
| Houghton Regis | Teaching | 21 × 7 m | 0.9 m | Estimated size; movable floor |

Neither centre's water confidence pool is recorded.

Houghton Regis's figures are marked as estimated and are doubtful:

- a 21 m wide main pool is unusual for 8 lanes
- Everyone Active's website mentions a movable floor only in the teaching pool
- the council's 2022 consultation page gives the learner pool as 16 × 10 m, so the venue file uses that instead

They should be checked on a visit.

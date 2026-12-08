# Swimtimes plan

Swimtimes collects public swimming timetables from leisure operators' websites, stores them in one standard format, and serves a simple static site that answers questions such as "if we went swimming in an hour, where could we go, and would it suit us?", "what's on at this pool today?" and "when is the next women-only session?".

This plan sets out the build order, the architecture, the data format and the main decisions still open. The product needs and open questions are in [docs/product.md](docs/product.md).

## Design rules

- **No place is special.** The code, defaults, fixtures and UI never assume a town or region. Pools are data. Location comes from the person using the site.
- **Operators are adapters.** One adapter per booking platform or operator website, not per pool. Adding a pool run by a supported operator is a config change.
- **Stale data is shown as stale.** A failed scrape never deletes known sessions. The site always says when each pool's data was last confirmed.
- **Static first.** The site can be built from files with no server or database, until a feature needs one.
- **Personal data stays in the browser.** Location and household details never leave the device.

## Stack

TypeScript throughout, so the scrapers, the core rules and the site share one set of types and one suitability function.

| Concern | Choice | Reason |
| --- | --- | --- |
| Runtime | Node.js 26 or later, run through devenv; one npm package for now | Node runs TypeScript directly and has `Temporal` for time zones. `src/core`, `src/adapters` and `src/cli` keep the ports-and-adapters boundary; the package splits into workspaces when the site arrives |
| Schema | Zod, with JSON Schema generated from it | One definition validates scrapes and documents the format |
| Tests | Vitest | Fast, TypeScript-native, snapshot support |
| Fetching and parsing | Built-in `fetch`; Cheerio for HTML; Playwright only if a site needs a real browser | Keep the light path unless forced |
| Site | Astro, static output, small client-side islands for filtering | Static files, little JavaScript, easy to host |
| Calendar | Generated `.ics` files | Any calendar app can subscribe |
| Venue detail extraction | Anthropic TypeScript SDK, `claude-opus-5-5`, structured outputs validated by the same Zod schema | Turns facility pages and PDFs into feature values at build time |
| Address lookup and drive time | Nominatim (OpenStreetMap) for addresses, postcodes.io for UK postcodes, OSRM for drive times, all called from the browser | Free, no API key, works from a static site |
| Hosting and schedule | A Cloudflare Worker serving static files, rebuilt on a schedule by a Worker that also relays scraper requests | Everyone Active refuses GitHub's runners but accepts requests from Workers; no servers |

## First adapters

The first adapters cover two operators, chosen because they run pools the project owner uses. They are a starting point, not a boundary.

| Operator | Sites to configure first | Notes |
| --- | --- | --- |
| [Everyone Active](https://www.everyoneactive.com/) | Flitwick Leisure Centre, Leighton Leisure and Community Centre (opened June 2026, replacing Tiddenfoot), Houghton Regis Leisure & Community Centre | National operator. An unauthenticated JSON API gives all 320 centres and each centre's usual weekly timetable, so one adapter covers them all. See [findings](docs/adapters/everyone-active.md). |
| [Active Luton](https://www.activeluton.co.uk/) | Lewsey Sports Park and Pool, Lea Manor Recreation Centre, Inspire: Luton Sports Village | Council leisure trust with its own site. Most swims are turn-up-and-swim, with some bookable sessions. |

Active Luton's data source still needs investigating: a JSON API behind the timetable page is far better than parsing HTML or PDFs. See [Getting sample data](#getting-sample-data).

## Architecture

The system follows a ports and adapters (hexagonal) layout. The core knows nothing about any operator's website.

```text
adapters (in)           core (pure, no I/O)                    outputs
Everyone Active  ──►    normalise → validate → merge → store   ──►  static JSON
Active Luton     ──►    domain: Venue, Pool, Session,          ──►  site build
Fixture replay   ──►            Activity, ScrapeRun            ──►  alerts
                        ports:  TimetableSource, Store,
                                Clock, Notifier
```

### Ports

- **`TimetableSource`**: given a venue config and a date range, returns raw sessions plus provenance. One implementation per operator, plus a fixture-backed one for tests.
- **`Store`**: reads and writes venues, sessions and scrape runs. Starts as JSON files in the repository; can become SQLite later without touching adapters.
- **`Notifier`**: sends alerts when a scrape fails or looks wrong.
- **`VenueDetailsSource`**: given a venue config, returns what the operator publishes about the venue and its pools (facilities, pool sizes, opening hours). Optional for each adapter.
- **`Geocoder`**: turns a typed home address or postcode into coordinates. Runs in the browser.
- **`TravelEstimator`**: given an origin and a list of venues, returns drive times. Runs in the browser. Implemented with OSRM, with a straight-line estimate as the fallback.
- **`FeatureExtractor`**: given a venue's facility pages and documents, proposes pool and facility feature values with evidence. Runs at build time. Implemented with Claude; a no-op implementation is used in tests and when no API key is set.
- **`Clock`**: injected so tests can fix "now", which matters for "in an hour", "next session" and "today" queries.

### Adapter responsibilities

An adapter only fetches and maps. It:

1. fetches the operator's data (API, HTML or PDF)
2. maps each entry to a `RawSession` with the operator's own activity name kept verbatim
3. returns a `ScrapeResult` with the sessions, the source URLs and any warnings

Classification into standard activity types (lane swim, family, women-only and so on) happens in the core, using per-operator mapping tables, so the same rules apply everywhere and are testable without network access. Where an operator's session name says which pool or what depth ("Learner Pool – Floor at 0.9m"), the classifier extracts it.

### Pipeline

1. **Fetch** each enabled venue's next 14 days through its adapter.
2. **Normalise** times to the venue's time zone, and activity names to standard types.
3. **Validate** against the schema and sanity rules (see below).
4. **Merge** into the store. A venue's sessions are replaced only when its scrape passes validation; otherwise the previous data stays, marked stale.
5. **Publish** static JSON and rebuild the site.

Runs on a schedule, for example twice a day, using a scheduled CI job (GitHub Actions cron) to start with.

## When scrapers fail

Operator sites change without notice, so failure is normal and must be visible.

### Kinds of failure

| Failure | Detected by | Response |
| --- | --- | --- |
| Network error or HTTP error | Adapter exception | Retry with back-off, then record a failed run |
| Page or API shape changed | Schema validation fails, or parser finds nothing | Keep old data, mark venue stale, alert |
| Silent breakage | Sanity checks (below) | Keep old data, mark suspect, alert |
| Temporary closure | Operator states it, or zero sessions on a day that normally has many | Show the closure if stated; otherwise flag for review |
| Operator blocks scraping | 403, CAPTCHA, rate limiting | Alert; reduce frequency; consider asking the operator for a feed |

### Sanity checks

A scrape that parses cleanly can still be wrong. Each run is compared with the venue's recent history:

- session count for the period falls by more than half compared with the last good run
- no sessions at all for a day that had sessions in each of the last 4 weeks
- sessions outside the venue's opening hours, or ending before they start (long sessions are normal: Everyone Active's public swims can run all day once hourly slots are joined)
- an activity name the classifier has never seen (warning, not failure)

### Alerting

Every run writes a `ScrapeRun` record: venue, adapter, start and finish times, outcome, session count, warnings and error. From those:

- the site shows "last updated" per venue, and a clear stale banner after 48 hours without a good run
- a failed or suspect run raises an alert through the `Notifier` port; the first implementation opens or updates a GitHub issue per venue (deduplicated, closed automatically on the next good run), with email or a push service as later options
- a `status` page lists every venue's last run and outcome

## Getting sample data

Tests must never hit live sites. The approach is record, then replay:

1. **Investigate each operator by hand** in a browser's developer tools to find the request that returns timetable data. Record the endpoint, parameters and any IDs a venue needs.
2. **Capture fixtures** with a small `record` command that saves raw responses (JSON, HTML or PDF) to `fixtures/<operator>/<venue>/<date>/`, along with the request that produced them.
3. **Write adapter tests against the fixtures**: given this saved response, the adapter returns exactly these sessions. Use snapshot files for the expected output, reviewed by hand the first time.
4. **Keep fixtures from awkward weeks** such as bank holidays, school holidays, closures and clock changes, as they arrive.
5. **Run a separate, scheduled "canary" test** against the live sites that only checks the adapter still parses something sensible. It reports drift without making the main test suite flaky.

Fixtures may contain operator content, so they stay small and are used only for testing.

## Data format

All times are stored as local wall-clock time with the venue's IANA time zone, plus a UTC instant, so "today" and clock changes are handled correctly. The schema is defined once (JSON Schema, generated from the domain types) and versioned.

### Venue

```json
{
  "id": "everyone-active/flitwick",
  "name": "Flitwick Leisure Centre",
  "operator": "everyone-active",
  "adapter": "everyone-active",
  "adapterConfig": { "centreId": "TBC" },
  "address": { "line1": "...", "postcode": "..." },
  "location": { "lat": 0, "lon": 0 },
  "timeZone": "Europe/London",
  "url": "https://www.everyoneactive.com/centre/flitwick-leisure-centre",
  "pools": [
    {
      "id": "main",
      "name": "Main pool",
      "features": {
        "lengthM": { "value": 25, "source": "operator" },
        "lanes": { "value": 8, "source": "operator" },
        "depthM": { "value": { "min": 1.0, "max": 2.0 }, "source": "manual" },
        "movableFloor": { "value": false, "source": "manual" },
        "temperatureC": { "value": null, "source": "unknown" }
      }
    },
    {
      "id": "learner",
      "name": "Learner pool",
      "features": {
        "movableFloor": { "value": true, "source": "operator" }
      }
    }
  ],
  "facilities": {
    "changingVillage": { "value": true, "source": "manual" },
    "heatedChangingFloors": { "value": null, "source": "unknown" },
    "accessibleChanging": { "value": true, "source": "operator" },
    "poolHoist": { "value": true, "source": "operator" },
    "parking": { "value": "free", "source": "manual" }
  }
}
```

Every feature records where its value came from:

- `manual`: entered by hand, for example after a visit or a call to the centre
- `dataset`: from a published, structured dataset such as Sport England's Active Places; see [docs/sources/active-places.md](docs/sources/active-places.md)
- `operator`: read from the operator's data or website by `VenueDetailsSource`
- `planning`: read from a planning application's drawings or statements, which show the design as approved; see [docs/sources/planning.md](docs/sources/planning.md)
- `osm`: read from OpenStreetMap
- `ai`: proposed by the `FeatureExtractor` from the operator's pages, with the quoted text and source URL kept as evidence
- `unknown`: no value yet

Each fact can also keep the source's own words, the date it was checked, a note on anything inferred, and the attribution its licence requires.

When several sources give a value, they rank in the order above, from `manual` down to `ai`. A lower-ranked value can still be kept when it is more precise, with a note saying why. Hand-entered values live in a separate overrides file, so a scrape never erases them. The feature list is open: new keys can be added without a schema version change, but each known key has a fixed type. Hand-entered values live in a separate overrides file, so a scrape never erases them. The feature list is open: new keys can be added without a schema version change, but each known key has a fixed type.

### Getting venue and pool details

Details change rarely, so they are refreshed weekly rather than with every timetable scrape:

1. **Scrape** the operator's facility page, pool pages and any linked PDFs through `VenueDetailsSource`, and take what is in structured form.
2. **Extract** the rest with the `FeatureExtractor`. It sends the page text and PDFs to Claude with the feature schema as a structured output format, and asks for each value with a short supporting quote. Any value without a quote that appears in the source is discarded. Extraction only runs when a source page's content hash has changed, which keeps cost to a few pence a month.
3. **Review**: new or changed `ai` values are listed in a pull request opened by the scheduled job, so they can be checked before they reach the site. The site marks `ai` values as unconfirmed until reviewed.
4. **Fill gaps by hand** in the overrides file.

Features fall into 2 groups:

- **pool features**: length, lanes, depth range, movable floor, shallow or splash area, temperature, flumes or play equipment
- **venue facilities**: changing village or separate rooms, heated changing floors, family or accessible changing, pool hoist, lockers, parking, café

### Session

```json
{
  "id": "everyone-active/flitwick/2026-12-05T07:00/main/lane-swim",
  "venueId": "everyone-active/flitwick",
  "poolId": "main",
  "start": "2026-12-05T07:00:00+00:00",
  "end": "2026-12-05T08:30:00+00:00",
  "activity": "lane-swim",
  "tags": ["adults"],
  "sourceName": "Lane Swimming (Fast/Medium/Slow)",
  "booking": "turn-up",
  "basis": "weekly-pattern",
  "lanes": 4,
  "floorDepthM": null,
  "ageRestriction": { "min": 16, "max": null },
  "rules": [
    {
      "text": "Children under 8 must be accompanied in the water by an adult aged 16 or over, maximum 2 children per adult.",
      "source": "operator",
      "sourceUrl": "https://...",
      "structured": { "type": "supervision-ratio", "underAge": 8, "adultMinAge": 16, "childrenPerAdult": 2 }
    }
  ],
  "price": null,
  "notes": null,
  "provenance": {
    "runId": "2026-12-04T06:00:00Z/everyone-active/flitwick",
    "sourceUrl": "https://...",
    "fetchedAt": "2026-12-04T06:00:12Z"
  }
}
```

- **`activity`** is one value from a small controlled list: `lane-swim`, `general-swim`, `family-swim`, `fun-session` (inflatables), `aqua-fitness`, `lessons`, `club`, `closed`, `other`.
- **`tags`** carry everything that cuts across activities: `women-only`, `men-only`, `adults`, `over-50s`, `disability`, `quiet` (sensory-friendly), `under-8s-with-adult`, and so on.
- **`sourceName`** keeps the operator's wording, so nothing is lost if classification is wrong.
- **`booking`** is `turn-up`, `bookable` or `unknown`.
- **`basis`** is `dated` when the operator publishes the session for that date, or `weekly-pattern` when it was expanded from the operator's usual week. Weekly-pattern sessions are shown as "usual timetable – check before you go", because they don't reflect holidays or cancellations. See [the Everyone Active findings](docs/adapters/everyone-active.md).
- **`floorDepthM`** is set when the session states the floor depth of a movable-floor pool.
- **`ageRestriction`** and the tags let the suitability rules decide who can come.
- **`rules`** hold admission and supervision rules. Rules can come from a session, a pool or the venue (for example a venue-wide supervision policy), and the venue and pool records have the same `rules` field. Every rule keeps its original text, which the site always shows. A rule also gets a `structured` form once there is a known rule type for it. Rules start as text only and are turned into data over time: when the same wording recurs, a new rule type is added to the core with tests, and the classifier starts filling `structured`. The suitability check uses only structured rules, and lists the text-only rules as "check before you go".
- Lessons and club bookings are stored too, with `activity` set to `lessons` or `club`, so the site can show a pool as unavailable to the public.

Storage layout to start with:

```text
data/
  venues/<operator>/<venue>.json       hand-maintained venue config
  overrides/<operator>/<venue>.json    hand-entered features, win over scraped ones (not built yet)
  details/<operator>/<venue>.json      generated from VenueDetailsSource (not built yet)
  timetables/<operator>/<venue>.json   generated: status, freshness and every session in the window
  runs/<date>.jsonl                    generated scrape run log
```

Each timetable file holds whole session records, repeating rules and prices on every session, so each record can be used on its own. A venue's 14 days is about 1 MB of JSON but 35 to 47 KB compressed, which is fine to serve. Generated files are not committed to the main branch, because they change twice a day; where scheduled runs keep them (a data branch or the published site) is decided when scheduling is built.

## User interface

The site is built around one main question, "if we went swimming at a given time, where could we go, and would it suit us?", with supporting views for browsing.

### Household profile

The person sets up a profile once, stored only in the browser:

- **home address**: typed as a full address or postcode, looked up through the `Geocoder` and confirmed on a small map, or taken from browser geolocation
- **people**: each with a name or label and an age band (adult, teenager, child 8 to 15, child under 8, baby)
- **wants**, per person or for the whole group: lanes, play and fun, warm water, shallow water, quiet, women-only and so on
- **minimum useful swim**, for example 30 minutes

The person can pick who is going on each search ("just me" or "me and the kids"). The profile can be exported as a link or file to copy onto another device.

### Suitability

A pure function in the core, `assess(session, pool, venue, group, arrival)`, returns a verdict (`good`, `possible` or `no`) and its reasons. Structured rules, such as a supervision ratio, are checked against the people going; text-only rules are shown alongside the verdict. Example reasons are "under-8s need an adult in the water", "adults only", "lanes", "floor raised to 0.9 m", or "only 25 minutes left when you arrive". The site and the calendar feeds use the same function, and it is tested with table-driven cases.

### Views

| Question | View |
| --- | --- |
| If we left at a given time, where could we swim? | **Go swimming** (home page): a time picker defaulting to "now", with quick choices like "in 1 hour" and "after school". Shows each venue with its drive time, arrival time and the sessions running then, ordered by verdict then arrival. Each result explains its verdict. |
| What's on at this venue today? | **Venue day view**: a timeline with one row per pool, showing every session including lessons and club use, plus the venue's features and data freshness. |
| When is the next session of a given type? | **Next by type**: pick an activity or tag, see the next few occurrences across venues, with verdicts for the selected group. |
| What are the pools like? | **Compare venues**: a table of venues and pools by feature, with the source of each value shown. |

Filters live in the URL, so any view can be bookmarked or shared. Household details are never put in the URL.

### Drive time

Drive times come from OpenStreetMap data, called from the browser, so the site stays static:

1. When the home address is saved, the `Geocoder` looks it up. UK postcodes go to postcodes.io; full addresses go to Nominatim. The person confirms the pin on a map.
2. The `TravelEstimator` makes one OSRM `table` request from home to every venue, which returns all the drive times at once.
3. The results are cached in the browser, keyed by the home coordinates and the venue list, so routing only happens again when either changes.
4. Arrival time is the departure time plus drive time plus a parking allowance (default 5 minutes, adjustable).

Limits and safeguards:

- OSRM returns free-flow times with no traffic. Traffic is deliberately ignored.
- The public OSRM and Nominatim servers are free but have fair-use policies. One household making a handful of requests when the profile changes is well within them. Wider use would need a hosted alternative (for example OpenRouteService with a free key, or a self-hosted OSRM), which the ports allow without other changes.
- If routing fails, the estimator falls back to straight-line distance with a road factor and average speed, and labels the times as rough.
- The typed address goes to the geocoding service; only coordinates, rounded to about 100 m, go to the routing service. Neither is stored anywhere except the browser.

### Calendar feeds

Feeds are `.ics` files, so any calendar app can subscribe. Two kinds:

- **published feeds**, built with the site, which update every time the scrape runs, so subscriptions stay current:
  - **"Swims you can take a child to"**, across all venues and for each venue: public, general, family and fun sessions with no adult-only or age restriction that excludes children. This is the first feed to build.
  - one feed per venue, and per venue and activity (for example "lane swims at one venue")
- **one-off downloads**: from any filtered view, the browser generates an `.ics` of the current results, including personal suitability filters. These don't update, because the household profile never leaves the browser.

If personal subscribed feeds become important, a later option is a profile stored in the repository's config, so the build can generate that household's feeds.

### Options considered

1. **Static site from JSON (chosen).** Astro builds pages from the published JSON; filtering and suitability run in the browser. Free to host, nothing to keep running, fast on a phone. A few dozen venues is well under 1 MB for a fortnight.
2. **Server-rendered app with a database.** Needed only if the site grows to many users, accounts or hundreds of venues. Deferred.
3. **Natural-language question box.** Could map typed questions to the same filters using an LLM. Deferred; possible later on top of the same query layer.

## Build order

1. **Investigate** both operators' data sources and record the findings in `docs/adapters/`.
2. **Done: workspace and domain.** Zod schema, activity classifier and rule structuring, with tests.
3. **Fixture capture** tool. First fixtures were captured by hand.
4. **Done: Everyone Active timetable adapter**, tested against fixtures, covering 3 venues. Venue details still to do.
5. **Done: pipeline and store** with slot joining, validation, sanity checks, stale handling and run log. Overrides still to do.
6. **More providers**, starting with Active Luton, once the output format has been reviewed.
7. **Scheduled runs and alerting** through GitHub Actions and issues.
8. **Static site, first cut**: household profile, Go swimming view, venue day view.
9. **Address lookup and drive times**: Geocoder and TravelEstimator ports, OSRM and Nominatim adapters, fallback estimate.
10. **Calendar feeds**, starting with swims you can take a child to.
11. **Venue details**: VenueDetailsSource, FeatureExtractor with review pull requests, overrides; Compare venues view.
12. **Next by type view, status page and live canary tests.**

## Later

- **OpenStreetMap as a data source and destination.** OSM already tags some swimming pools and leisure centres with facts such as wheelchair access and opening hours. A `VenueDetailsSource` backed by the Overpass API could read those as another source (`osm`). Facts confirmed in person could also be contributed back to OSM. Only first-hand observations can go to OSM, not data copied from operators' websites, because of copyright and the OSM licence.
- **Richer household profiles**, such as accessibility needs.

## Open decisions

- The remaining product questions in [docs/product.md](docs/product.md#later).
- Whether to ask operators for permission or a data feed before scraping, and how to respect each site's terms and `robots.txt`.
- How far ahead to scrape: 7, 14 or 28 days.

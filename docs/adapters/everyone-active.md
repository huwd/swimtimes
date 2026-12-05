# Everyone Active data sources

This note records where Everyone Active publishes its venue and timetable data, what the data contains, and what it means for the Everyone Active adapter. It was written from an investigation on 5 December 2026. Sample responses from that day are in [`fixtures/everyone-active/2026-12-05/`](../../fixtures/everyone-active/2026-12-05/).

## Summary

- Everyone Active's website loads its data from an unauthenticated JSON API at `https://api.everyoneactive.com/v1.0/`. No HTML parsing is needed.
- One endpoint lists all 320 centres with coordinates, address, opening hours and facilities. It covers venue discovery and part of the venue details.
- One endpoint per centre returns the **usual weekly timetable**: sessions by weekday, with pool, audience, prices and admission rules. It has **no dates**, so it can't show holiday changes or cancellations.
- Dated sessions and live availability are only in the booking system, which needs a customer login. The adapter does not use it.
- The timetable endpoint failed for every centre (HTTP 500) a few minutes after working. The adapter must expect this.

## Endpoints

### Centre list

`GET https://api.everyoneactive.com/v1.0/centres?page={n}`

Paginated, 10 centres a page; 32 pages on 5 December 2026. The response also includes the lists of facility names used across all centres.

Each centre has:

| Field | Use |
| --- | --- |
| `site_id` | 4-digit centre ID used by every other endpoint, for example `0295` |
| `name`, `address` | Venue name and address (address can be empty for retired centres) |
| `lat`, `lon` | Venue location |
| `opening_times.standard` | Opening hours by weekday (`mon` to `sun`, `[open, close]`) |
| `opening_times.other` | Exceptions; empty in the sample, needs a capture over a holiday |
| `highlighted_facilities`, `filterable_facilities_web` | Facility names such as "Swimming Pool", "Teaching Pool", "Small Pool", "Pool Inflatable", "Sauna" |
| `wordpress_url` | The centre's page on the website |
| `contact_telephone`, `contact_email` | Contact details |

Retired centres stay in the list. For example `0294` Tiddenfoot Leisure Centre, which closed in June 2026, and `0297`, the old Houghton Regis centre, which has no address. Venue config must name the current centre ID explicitly.

### Centre timetable

`GET https://api.everyoneactive.com/v1.0/centres/{site_id}/timetable`

Returns `{ filters, items }`. Each item is one activity at that centre, across every category (gym, classes, squash, swimming). Flitwick had 107 items, 10 of them in the "Swimming Timetable" category.

| Field | Example | Use |
| --- | --- | --- |
| `uid` | `5faca210…` | Stable activity ID |
| `category` | `Swimming Timetable`, `Swimming Lessons` | First filter for pool activities |
| `description` | `Lane Swimming in Medium Lanes` | Operator's session name, kept as `sourceName` |
| `what` | `Family & Public Swimming`, `Adult Swimming`, `Specialities` | Input to the activity classifier |
| `who` | `Everyone Welcome`, `Adults Only`, `Women Only`, `Those aged 50 and over` | Mapped to tags; contains typos such as `Eveyone Welcome` |
| `location` | `Main Pool`, `Teaching Pool` | Pool within the venue |
| `times.{Weekday}[]` | `{ start: "09:00", end: "10:00", description }` | Weekly pattern of slots |
| `prices` | `adult.peak: "6.15"`, `junior.peak: "3.30"` | Prices; `false` when a price band doesn't apply |
| `spaces.capacity` | `8`, `20`, `34` | Capacity per slot; `available` was always 0, so it isn't live |
| `highlights` | `{ "Under 8s": "Children under the age of 8…" }` | Rules and notes, as labelled text |
| `full_description` | Free text | Extra detail, for example what toys are allowed |
| `booking_url` | `https://book.everyoneactive.com/Connect/landing.aspx?Site=0295&Activities=…` | Link for the "book" button |
| `is_holiday` | `false` | Possibly marks holiday-only activities; needs a capture over a holiday |

Swimming lessons and other pool use are in other categories (`Swimming Lessons`, `Adult & Child`). Filtering by `location` containing "Pool" as well as by category catches them.

### Booking system

The `booking_url` links go to Everyone Active's online booking system, built by Gladstone (`book.everyoneactive.com/Connect/`). Every page redirects to a login form. Using it would mean storing a customer's credentials and acting as that customer, so the adapter doesn't. It is linked to, not scraped.

## What the timetable data looks like

### Weekly pattern, not dated sessions

The timetable is the centre's usual week. Each item's `highlights` says days and times "are subject to change – please follow Check Availability & Book below for exact session availability". So:

- school holiday programmes, closures and one-off cancellations don't show up, unless `is_holiday` or `opening_times.other` carry them (not yet seen)
- the adapter expands the pattern into dated sessions for the scrape window, and marks them as coming from a weekly pattern, so the site can say "usual timetable – check before you go"

### Hourly slots

Sessions are listed as bookable hourly slots, not as continuous sessions. Public Swimming at Flitwick on a Monday is 10 separate one-hour slots. The core should merge back-to-back slots of the same activity and pool into one session for display, keeping the slot boundaries for booking.

Slots are not in time order, and some appear twice with identical times: 41 of 79 medium-lane slots at Flitwick are doubled. This is likely one entry per lane, so the count would give the number of medium lanes in that hour. That is a guess, to be checked against the booking system or a visit before the site relies on it.

### Rules in highlights

`highlights` holds admission rules as labelled text. Labels seen at Flitwick:

| Label | Example text | Structured rule |
| --- | --- | --- |
| `Under 8s` | Children under 8 must be supervised by their parent or an adult aged 18 or over, maximum 2 children per supervisor in the water | `supervision-ratio`: under 8, adult 18+, 2 children per adult |
| `Ability` | Must swim continuously; slow lane is over 45 seconds per 25 m | `lane-speed`: seconds per 25 m |
| `Swim Nappies` | Must be worn by children who are not toilet trained | Text only for now |
| `Lanes` | "Lanes are available" or "No Lanes are available" | Sets whether a session has lanes |
| `Please Note` | Session only in the pool shown | Text only |
| `Bookees`, `Days & Times`, `More Information`, `Lesson Members`, `Infants` | Booking and pricing notes | Text only |

The labels make a good starting point for turning rules into data: each label maps to one rule type, and the text under one label was the same across sessions.

### Flitwick swimming sessions (sample)

| Session | `what` | `who` | Pool | Capacity |
| --- | --- | --- | --- | --- |
| Public Swimming | Family & Public Swimming | Everyone Welcome | Main Pool | 20 |
| Lane Swimming in Slow, Medium and Fast Lanes | Family & Public Swimming | Everyone Welcome | Main Pool | 8 |
| Family Swimming | Family & Public Swimming | Everyone Welcome | Teaching Pool | 34 |
| Under 5's Fun Swimming | Family & Public Swimming | Everyone Welcome | Teaching Pool | 34 |
| Adult Swimming | Adult Swimming | Adults Only | Main Pool | 20 |
| Inclusive Quiet Adult Swimming | Adult Swimming | Adults Only | Main Pool | 20 |
| Disability Swimming | Specialities | Everyone Welcome | Main Pool | 10 |
| Good Boost Aquanatal | Specialities | Women Only | Teaching Pool | 20 |

## Centres to configure first

| `site_id` | Centre | Notes |
| --- | --- | --- |
| `0295` | Flitwick Leisure Centre | Timetable captured |
| `0399` | Leighton Leisure and Community Centre | Timetable captured later on 5 December 2026; pools are "Main Pool" and "Teaching Pool" |
| `0370` | Houghton Regis Leisure & Community Centre | Timetable captured later on 5 December 2026; the current centre (`0297` is the old one) |

Houghton Regis uses 3 pool names: "Main Pool", "Teaching Pool" (lessons only) and "Learner Pool" (family and under-5s swims, aqua aerobics). The centre is described as having a main pool, a learner pool with a movable floor and a shallow pool for young children, so "Teaching Pool" and "Learner Pool" may be the same pool under 2 names. The venue config keeps them separate until that is confirmed.

## Reliability and politeness

- At about 00:05 on 5 December 2026 the timetable endpoint returned Flitwick's data. By 00:10 it returned `{"message": "Server Error"}` with HTTP 500 for every centre tried, Flitwick included. The centre list endpoint kept working. A sample of the error is in the fixtures, so the failure path can be tested.
- The website's own timetable section fails the same way ("No results right now, sorry about that!"), so this is the operator's outage, not blocking.
- The endpoint had recovered by about 13:00 the same day.
- A run needs one request per configured centre, plus the centre list once a week. Requests are spaced at least 1 second apart, with a descriptive user agent.

### Caching headers

Checked on 5 December 2026, the timetable endpoint supports no conditional requests, so the only way to detect a change is to fetch and compare:

- no `ETag` or `Last-Modified`; `HEAD` returns 200 with neither
- `Cache-Control: max-age=0, must-revalidate, no-store, nocache, private`, `Pragma: no-cache` and `Expires: Fri, 01 Jan 1990 00:00:00 GMT`
- `x-ratelimit-limit: 240` and `x-ratelimit-remaining`, over an unknown window
- a `laravel_session` cookie on every response, which the scraper doesn't need or keep

Two requests a few seconds apart returned byte-identical bodies, so a hash of the body works as a change fingerprint.

## What the adapter keeps

The adapter keeps items in a swimming category or in a pool location, including lessons and aqua classes, so the site can show when a pool is in use. It drops:

- birthday parties and private lessons: their slots are windows when they can be booked, covering whole days, not times the pool is in use
- the highlights "More Information", "Payment Method", "Payment Information" and "Days & Times"; "Lanes" becomes the `hasLanes` field instead of a rule

## Effect on the plan

- **Sessions need a `basis` field**: `weekly-pattern` for sessions expanded from a usual week, `dated` for sessions an operator publishes for a specific date. The site shows the difference.
- **The adapter merges hourly slots** into sessions, keeping slot times for booking.
- **The centre list feeds `VenueDetailsSource`** for coordinates, addresses, opening hours and facility names.
- **Lane counts per speed** are possible if the doubled-slot theory holds.

## Still to find out

- Whether `is_holiday` items or `opening_times.other` carry school holiday and closure changes. This needs captures during a holiday period.
- What the doubled slots mean.

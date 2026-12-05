# Swimtimes product brief

This brief sets out who Swimtimes is for, the problems it solves and what it does not try to do. The technical plan is in [PLAN.md](../PLAN.md). Decisions were last updated on 4 December 2026.

## The problem

Someone who swims at several public pools cannot easily answer "where can I go swimming today?". Each operator publishes its timetable differently, on different websites, often behind a booking flow. Comparing pools means opening several sites, choosing each centre, then each day, and reading activity names that differ by operator ("Lane Swimming", "Swim for Fitness", "Adult Swim"). Timetables change often, at short notice, and holiday or closure changes are easy to miss.

Timetables also don't say whether a session suits the people going. A family with a toddler needs a warm, shallow pool or a session with the floor raised; an adult wanting a training swim needs lanes. That information is spread across facility pages, if it is published at all.

## Who it is for

The first audience is one family, using a static site they host themselves. Nothing in the design should stop it serving more people later.

Within that, the people it serves are:

- **regular swimmers** with a few pools in reach, who want to fit a swim into the day
- **parents** who need sessions and pools suitable for young children
- **people who need a specific session type**, such as women-only, adults-only, disability or sensory-friendly sessions, or aqua fitness

Not in scope for now: swim clubs, lesson booking and pool operators.

## The core question

The question the product exists to answer is: **"if I went swimming in an hour, where could I go, and would it suit us?"**

Answering it needs 3 things together:

- **the sessions** that will be running when the person arrives
- **the journey**: each venue is a separate drive, so the time to get there decides which sessions are reachable
- **the person's circumstances**: who is going (adults, children and their ages) and what they want (lanes, fun, warm water), matched against session type and pool features

## User needs

| As a... | I need to... | So that... |
| --- | --- | --- |
| swimmer | see every session I could reach if I left at a given time, allowing for the drive | I can decide where to go without visiting several sites |
| parent | see whether a session and pool suit my children (pool depth, teaching pool, family session, warmth) | we don't arrive at an adults-only lane swim |
| swimmer | tell individual pools apart within a venue (main, learner, splash pool) | I know exactly what I'm driving to |
| swimmer | see a pool's features: length, lanes, depth, movable floor, temperature, changing facilities | I can choose the pool that suits the swim |
| swimmer | see everything on at one venue today | I can plan around one place I like |
| swimmer needing a session type | find the next occurrence of that type nearby | I don't have to check each pool's week |
| swimmer | subscribe to a calendar of the sessions I care about | they appear alongside the rest of my plans |
| swimmer | know how fresh each venue's data is | I don't travel to a session that was cancelled |
| swimmer | set my own location and household | results are relevant to me, wherever I am |
| maintainer | get a GitHub issue when an operator's site changes and a scraper breaks | data stays trustworthy |
| contributor | add an operator or venue without touching the core | coverage can grow |

## What success looks like

- The core question is answered in one view, in under 10 seconds on a phone.
- Data for each venue is less than 24 hours old on a normal day.
- A broken scraper raises a GitHub issue within a day, and never silently shows wrong data as current.

## Decisions

| Topic | Decision |
| --- | --- |
| Session types | Cover every session type operators publish, including lessons and club use, so the site can show when a pool is unavailable as well as when it's open. |
| Audience and hosting | One family first, as a self-hosted static site. Iterate from there. |
| Stack | TypeScript (Ruby was the alternative; Python is not wanted). |
| Alerts | GitHub issues are enough. |
| Pool detail | Identify each pool within a venue, and record its features. |
| Calendar feeds | Wanted. The first feed is "swims you can take a child to": public, general, family and fun sessions open to children. |
| Drive time | The person enters a home address, which is looked up and confirmed on a map. Drive times come from OpenStreetMap-based routing, called from the browser, so the site stays static. |
| Pool and facility details | Scraped first, then extracted from operator pages and PDFs with AI, then filled by hand where still missing. Every value shows its source. |
| Static site | Yes. Everything personal, including routing, runs in the browser. |
| Traffic | Ignored. Drive times are free-flow estimates. |
| Admission rules | Always show operators' rules (age limits, supervision ratios) as written. Turn recurring rules into data over time, so the site can check them against the people going. |

## Out of scope

- Booking or payment. The site links to the operator's own booking page.
- Accounts and server-side personal data. Location and household details stay in the browser.
- Live pool occupancy.

## Later

- **Richer household profiles**, such as accessibility needs. A possible route is to read venue facts from OpenStreetMap, and to contribute facts confirmed in person back to it.

There are no open questions for the first version.

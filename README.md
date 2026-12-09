# Swimtimes

Swimtimes collects public swimming timetables from leisure operators into one format, so you can ask where you could swim at a given time. [PLAN.md](PLAN.md) has the design and [docs/product.md](docs/product.md) the product brief.

## Set up

The development environment uses [devenv](https://devenv.sh/). It provides Node.js 26 and `typescript-language-server`.

```sh
direnv allow     # or: devenv shell
```

`npm install` runs automatically when the shell starts.

## Commands

| Command | What it does |
| --- | --- |
| `npm run scrape` | Scrapes every enabled venue in `data/venues/` and writes `data/timetables/` and `data/runs/` |
| `npm run scrape -- --replay fixtures/replay.json --now 2026-12-07T08:00:00Z` | Runs the same from saved responses, without the network |
| `npm run scrape -- --help` | Lists all options |
| `npm run dev` | Serves the site from `data/timetables/` with live reload |
| `npm run build` | Builds the static site into `dist/` |
| `npm run preview` | Serves the built site from `dist/` |
| `npm test` | Runs the tests |
| `npm run check` | Type-checks, then runs the tests |

## Publishing

The site is published at <https://swimtimes.huwdiprose.co.uk/> by the Cloudflare Worker `swimtimes`, which serves `dist/` as static files (see `wrangler.jsonc`). Workers Builds builds it from this repository with `scripts/cloudflare-build.sh`, which:

1. restores the last pushed timetables from the `data` branch
2. scrapes every venue
3. builds the site into `dist/`

Workers Builds then deploys it with `npx wrangler deploy`.

Workers Builds deploys every push to `main`, and uploads a preview version for other branches. The relay Worker in `workers/relay/` also starts a build at 05:17 and 15:17 UTC each day by calling the site Worker's deploy hook.

Everyone Active refuses requests from GitHub's runners with HTTP 403, and probably from other cloud build machines, so the build scrapes through the relay Worker, whose requests it accepts. The site Worker's build variables set `SWIMTIMES_RELAY_URL` and `SWIMTIMES_RELAY_TOKEN` for this. Without them, `npm run scrape` fetches directly, as it does on your own machine.

If a venue's scrape fails, the site shows its sessions from the `data` branch, marked with the time they were last scraped. To update that branch, scrape on your own machine and push the result:

```sh
npm run scrape
scripts/push-data.sh
```

`push-data.sh` only touches the `data` branch. A venue with no data on that branch and no successful scrape is published with no timetable.

### The relay Worker

The relay fetches only from hosts listed in `ALLOWED_HOSTS` in `workers/relay/src/index.ts`, and only for requests that carry its token. Every request it makes carries a `CF-Worker` header naming the Cloudflare account's workers.dev subdomain, so operators can see where it comes from. If an operator blocks it, don't work around the block: the site falls back to the `data` branch.

To deploy it, run these from `workers/relay/` in the devenv shell, which provides `wrangler`:

```sh
wrangler deploy
wrangler secret put RELAY_TOKEN       # the same value as the SWIMTIMES_RELAY_TOKEN build variable
wrangler secret put DEPLOY_HOOK_URL   # from the site Worker's Settings > Builds > Deploy Hooks
```

The site can be built for a sub-path by setting `SWIMTIMES_BASE`, for example `SWIMTIMES_BASE=/swimtimes`, before `npm run build`.

## Layout

| Path | Contents |
| --- | --- |
| `src/core/` | Domain schema, ports, classification, rules and the scrape pipeline. No network or file access. |
| `src/adapters/` | Operator adapters, HTTP clients, the JSON file store and system services |
| `src/cli/` | Command-line entry points |
| `site/` | The Astro site: pages, components, browser scripts and styles |
| `data/venues/` | Hand-maintained venue config |
| `fixtures/` | Saved operator responses for tests, with replay manifests |
| `wrangler.jsonc` | Config for the Worker that serves the site |
| `workers/relay/` | Cloudflare Worker that relays scraper requests and schedules rebuilds |
| `.github/` | CI and Dependabot. `actions.lock` pins every action to a commit; `gh actions-lock` updates it. |
| `docs/adapters/` | What each operator publishes and how its adapter reads it |

The readable week in `src/core/__tests__/__snapshots__/flitwick-week-2026-12-07.txt` shows the normalised output for one venue. Review it when classification or slot joining changes.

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
| `npm test` | Runs the tests |
| `npm run check` | Type-checks, then runs the tests |

## Layout

| Path | Contents |
| --- | --- |
| `src/core/` | Domain schema, ports, classification, rules and the scrape pipeline. No network or file access. |
| `src/adapters/` | Operator adapters, HTTP clients, the JSON file store and system services |
| `src/cli/` | Command-line entry points |
| `data/venues/` | Hand-maintained venue config |
| `fixtures/` | Saved operator responses for tests, with replay manifests |
| `docs/adapters/` | What each operator publishes and how its adapter reads it |

The readable week in `src/core/__tests__/__snapshots__/flitwick-week-2026-12-07.txt` shows the normalised output for one venue. Review it when classification or slot joining changes.

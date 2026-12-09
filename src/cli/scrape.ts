import { parseArgs } from "node:util";
import { EveryoneActiveSource } from "../adapters/everyone-active/source.ts";
import { FetchHttpClient } from "../adapters/http/fetch-client.ts";
import { ReplayHttpClient } from "../adapters/http/replay-client.ts";
import { JsonFileStore } from "../adapters/store/json-file-store.ts";
import { ConsoleNotifier } from "../adapters/system/console-notifier.ts";
import { fixedClock, systemClock } from "../adapters/system/clock.ts";
import type { HttpClient, TimetableSource } from "../core/ports.ts";
import { runAll } from "../core/pipeline.ts";

const HELP = `Usage: npm run scrape -- [options]

Scrapes every enabled venue and writes timetables under the data directory.

Options:
  --data <dir>        Data directory (default: data)
  --replay <file>     Answer requests from a saved-response manifest instead of the network
  --now <instant>     Pretend it is this instant, for example 2026-12-07T08:00:00Z
  --days <n>          Days ahead to cover (default: 14)
  --venue <id>        Only this venue; can be repeated
  -h, --help          Show this help

Environment:
  SWIMTIMES_RELAY_URL, SWIMTIMES_RELAY_TOKEN
                      Fetch through the relay Worker in workers/relay; set both or neither

Exit code is 1 if any venue's run failed or looked suspect.`;

const { values } = parseArgs({
  options: {
    data: { type: "string", default: "data" },
    replay: { type: "string" },
    now: { type: "string" },
    days: { type: "string", default: "14" },
    venue: { type: "string", multiple: true },
    help: { type: "boolean", short: "h" },
  },
});

if (values.help) {
  console.log(HELP);
  process.exit(0);
}

const clock = values.now ? fixedClock(values.now) : systemClock;
const relayUrl = process.env["SWIMTIMES_RELAY_URL"];
const relayToken = process.env["SWIMTIMES_RELAY_TOKEN"];
if (!relayUrl !== !relayToken) {
  console.error("Set both SWIMTIMES_RELAY_URL and SWIMTIMES_RELAY_TOKEN, or neither");
  process.exit(2);
}
const relay = relayUrl && relayToken ? { url: relayUrl, token: relayToken } : undefined;
const http: HttpClient = values.replay ? new ReplayHttpClient(values.replay) : new FetchHttpClient({ relay });
const store = new JsonFileStore(values.data);
const sources = new Map<string, TimetableSource>([["everyone-active", new EveryoneActiveSource(http, clock)]]);
const windowDays = Number.parseInt(values.days, 10);
if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 60) {
  console.error("--days must be a whole number from 1 to 60");
  process.exit(2);
}

const venues = (await store.loadVenues()).filter((v) => !values.venue || values.venue.includes(v.id));
const runs = await runAll(venues, { clock, store, notifier: new ConsoleNotifier(), sources, windowDays });

for (const run of runs) {
  console.log(`${run.outcome.padEnd(8)} ${run.venueId}: ${run.sessionCount} sessions${run.error ? ` (${run.error})` : ""}`);
  for (const w of run.warnings) console.log(`         warning: ${w}`);
}
process.exit(runs.every((r) => r.outcome === "ok") ? 0 : 1);

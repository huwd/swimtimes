#!/usr/bin/env bash
# Build command for the site Worker (wrangler.jsonc) in Workers Builds. It runs
# on every push and when the relay Worker's schedule calls the deploy hook.
# Workers Builds then deploys dist/ with `npx wrangler deploy`.
#
# 1. Restores the last pushed timetables from the `data` branch, so a failed
#    scrape still publishes sessions, marked stale.
# 2. Scrapes. Set SWIMTIMES_RELAY_URL and SWIMTIMES_RELAY_TOKEN as build
#    variables to fetch through workers/relay; Everyone Active refuses GitHub's
#    runners and may refuse Cloudflare's build machines. A failed scrape doesn't
#    stop the build.
# 3. Builds the site into dist/.
set -euo pipefail

repo=${SWIMTIMES_DATA_REPO:-https://github.com/huwd/swimtimes.git}

if git fetch -q --depth=1 "$repo" data 2>/dev/null; then
  rm -rf data/timetables data/runs
  git archive FETCH_HEAD timetables runs | tar -x -C data
  echo "Restored timetables from the data branch."
else
  echo "No data branch; venues without a successful scrape will show no timetable."
fi

npm run scrape || echo "Scrape failed for at least one venue; publishing the last good timetables for those."
npm run build

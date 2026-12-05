#!/usr/bin/env bash
# Pushes the local scrape output (data/timetables and data/runs) to the
# `data` branch, which the Pages workflow builds from when its own scrape
# fails. Run it after `npm run scrape` on a machine the operators accept.
set -euo pipefail

root=$(git rev-parse --show-toplevel)
cd "$root"
[ -d data/timetables ] || { echo "No data/timetables: run npm run scrape first." >&2; exit 1; }

work=$(mktemp -d)
trap 'git worktree remove --force "$work" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT

if git fetch -q origin data 2>/dev/null; then
  git worktree add -q --detach "$work" FETCH_HEAD
else
  git worktree add -q --detach "$work"
  git -C "$work" checkout -q --orphan data-new
  git -C "$work" rm -rq --cached . && git -C "$work" clean -fdxq
fi

rm -rf "$work/timetables" "$work/runs"
cp -R data/timetables data/runs "$work/"
git -C "$work" add -A timetables runs
if git -C "$work" diff --cached --quiet; then
  echo "The data branch is already up to date."
  exit 0
fi
git -C "$work" commit -q -m "data: scrape of $(date -u +%Y-%m-%dT%H:%MZ)"
git -C "$work" push -q origin HEAD:refs/heads/data
echo "Pushed $(git -C "$work" rev-parse --short HEAD) to the data branch."

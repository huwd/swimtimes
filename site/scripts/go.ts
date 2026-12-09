import { FILTERS, type FilterId, fromMinutes, localNow, toMinutes, whatsOn } from "../../src/core/query.ts";
import type { SiteData } from "../../src/core/site-data.ts";
import { withBase } from "../lib/paths.ts";
import { el } from "./dom.ts";
import { freshnessNotice, runningLabel, sessionItem, startingLabel } from "./render.ts";

const LOOK_AHEAD = 120;
const root = document.querySelector<HTMLElement>("#go")!;
const results = root.querySelector<HTMLElement>("#results")!;
const daySelect = root.querySelector<HTMLSelectElement>("#day")!;
const timeInput = root.querySelector<HTMLInputElement>("#time")!;
const filterRow = root.querySelector<HTMLElement>("#filters")!;
const quickRow = root.querySelector<HTMLElement>("#quick")!;

const data: SiteData = await (await fetch(withBase("/data/site.json"))).json();
const zone = data.venues[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

/** State lives in the URL so any view can be bookmarked; no time means "now". */
const params = new URLSearchParams(location.search);
let filter: FilterId = (params.get("filter") as FilterId) in FILTERS ? (params.get("filter") as FilterId) : "swims";
let chosen: { date: string; time: string } | null =
  params.get("date") && params.get("time") ? { date: params.get("date")!, time: params.get("time")! } : null;

const at = () => chosen ?? localNow(zone);

function saveUrl() {
  const p = new URLSearchParams();
  if (filter !== "swims") p.set("filter", filter);
  if (chosen) {
    p.set("date", chosen.date);
    p.set("time", chosen.time);
  }
  history.replaceState(null, "", p.size ? `?${p}` : location.pathname);
}

function dayLabel(date: string, today: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const diff = Math.round((d.getTime() - new Date(`${today}T12:00:00Z`).getTime()) / 86_400_000);
  const name = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return diff === 0 ? `Today (${name})` : diff === 1 ? `Tomorrow (${name})` : name;
}

function buildControls() {
  const today = localNow(zone).date;
  const dates = [...new Set(data.sessions.map((s) => s.date))].filter((d) => d >= today).sort();
  if (!dates.includes(today)) dates.unshift(today);
  daySelect.replaceChildren(...dates.map((d) => el("option", { value: d }, dayLabel(d, today))));

  filterRow.replaceChildren(
    ...Object.entries(FILTERS).map(([id, f]) => {
      const b = el("button", { type: "button", "aria-pressed": String(id === filter) }, f.label);
      b.addEventListener("click", () => {
        filter = id as FilterId;
        for (const other of filterRow.querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === b));
        update();
      });
      return b;
    }),
  );

  const quick: Array<[string, () => void]> = [
    ["Now", () => (chosen = null)],
    ["In 1 hour", () => (chosen = shift(60))],
    ["In 2 hours", () => (chosen = shift(120))],
  ];
  quickRow.replaceChildren(
    ...quick.map(([label, action]) => {
      const b = el("button", { type: "button" }, label);
      b.addEventListener("click", () => {
        action();
        update();
      });
      return b;
    }),
  );

  daySelect.addEventListener("change", () => {
    chosen = { date: daySelect.value, time: timeInput.value || at().time };
    update();
  });
  timeInput.addEventListener("change", () => {
    if (!timeInput.value) return;
    chosen = { date: daySelect.value, time: timeInput.value };
    update();
  });
}

/** Now plus some minutes, rolling over to the next day. */
function shift(minutes: number) {
  const now = localNow(zone);
  const total = toMinutes(now.time) + minutes;
  const date = total >= 1440 ? addDay(now.date) : now.date;
  return { date, time: fromMinutes(total) };
}
const addDay = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

function update() {
  saveUrl();
  const when = at();
  const runningHeading = chosen ? `On at ${when.time}` : "On now";
  const startingHeading = chosen ? `Starting not long after ${when.time}` : "Starting soon";
  daySelect.value = when.date;
  timeInput.value = when.time;

  const cards = data.venues.map((v) => {
    const on = whatsOn(
      data.sessions.filter((s) => s.venueId === v.id),
      when,
      { lookAheadMinutes: LOOK_AHEAD, filter: FILTERS[filter].test },
    );
    const card = el(
      "section",
      { class: "card" },
      el(
        "div",
        { class: "card-head" },
        el("h2", {}, el("a", { href: withBase(`/venues/${v.id}/?date=${when.date}`) }, v.name)),
        v.address ? el("span", { class: "muted small" }, v.address) : null,
      ),
      freshnessNotice(v),
      on.running.length
        ? el("div", {}, el("h3", {}, runningHeading), el("ul", { class: "sessions" }, ...on.running.map((r) => sessionItem(r.session, runningLabel(r.minutesLeft)))))
        : null,
      on.starting.length
        ? el("div", {}, el("h3", {}, startingHeading), el("ul", { class: "sessions" }, ...on.starting.map((r) => sessionItem(r.session, startingLabel(r.minutesUntil)))))
        : null,
      !on.running.length && !on.starting.length
        ? el("p", { class: "empty" }, `Nothing matching from ${when.time} for the next ${LOOK_AHEAD / 60} hours.`)
        : null,
    );
    return { card, score: on.running.length * 100 + on.starting.length };
  });
  cards.sort((a, b) => b.score - a.score);
  results.replaceChildren(...cards.map((c) => c.card));
}

buildControls();
update();
setInterval(() => {
  if (!chosen) update();
}, 60_000);

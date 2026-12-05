import { formatDuration } from "../../src/core/query.ts";
import type { SiteSession, SiteVenue } from "../../src/core/site-data.ts";
import { el } from "./dom.ts";

const TAG_LABELS: Record<string, string> = {
  adults: "adults",
  juniors: "juniors",
  "women-only": "women only",
  "men-only": "men only",
  "over-50s": "50+",
  "over-60s": "60+",
  quiet: "quiet",
  inclusive: "inclusive",
  disability: "disability",
  "under-5s": "under 5s",
  "lane-slow": "slow lanes",
  "lane-medium": "medium lanes",
  "lane-fast": "fast lanes",
  private: "private",
  pregnancy: "pregnancy",
};

const BUSY = new Set(["lessons", "club", "closed"]);
const money = (n: number | null) => (n === null ? null : `£${n.toFixed(2)}`);

export function sessionItem(s: SiteSession, right: string | null): HTMLLIElement {
  const tags = s.tags.map((t) => el("span", { class: "tag" }, TAG_LABELS[t] ?? t));
  const meta = [
    s.poolName,
    s.adultPrice !== null ? `adult ${money(s.adultPrice)}` : null,
    s.juniorPrice !== null ? `junior ${money(s.juniorPrice)}` : null,
    s.supervision
      ? `under ${s.supervision.underAge}s need an adult (${s.supervision.adultMinAge}+), up to ${s.supervision.childrenPerAdult} children each`
      : null,
  ].filter((x): x is string => Boolean(x));
  return el(
    "li",
    { class: `session${BUSY.has(s.activity) ? " busy" : ""}` },
    el("span", { class: "time" }, `${s.start}–${s.end}`),
    el("span", { class: "what" }, el("span", { class: "name" }, s.name), tags.length ? el("span", { class: "tags" }, ...tags) : null),
    right ? el("span", { class: "left" }, right) : el("span"),
    el(
      "span",
      { class: "meta" },
      meta.join(" · "),
      s.bookingUrl ? " · " : "",
      s.bookingUrl ? el("a", { href: s.bookingUrl, rel: "noopener", target: "_blank" }, "Book") : null,
    ),
  );
}

export const runningLabel = (minutesLeft: number) => `${formatDuration(minutesLeft)} left`;
export const startingLabel = (minutesUntil: number) => `in ${formatDuration(minutesUntil)}`;

export function freshnessNotice(v: SiteVenue): HTMLElement | null {
  if (v.status === "ok") return null;
  if (v.status === "no-data") {
    return el("p", { class: "notice" }, "No timetable yet: the operator's site hasn't returned data for this venue.");
  }
  const since = v.lastSuccessAt ? new Date(v.lastSuccessAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "an unknown time";
  return el("p", { class: "notice" }, `Not updated since ${since}, because the operator's site is failing. Times may be out of date.`);
}

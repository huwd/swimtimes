import type { SiteSession } from "./site-data.ts";

/** Session filters offered by the site. Calendar feeds will reuse them. */
export const FILTERS = {
  swims: { label: "Public swims", test: (s: SiteSession) => PUBLIC.has(s.activity) },
  kids: { label: "Can take a child", test: (s: SiteSession) => canTakeChild(s) },
  lanes: { label: "Lanes", test: (s: SiteSession) => s.activity === "lane-swim" },
  adults: {
    label: "Adults only",
    test: (s: SiteSession) => PUBLIC.has(s.activity) && s.tags.some((t) => ADULT_TAGS.has(t)),
  },
  fitness: { label: "Aqua fitness", test: (s: SiteSession) => s.activity === "aqua-fitness" },
  busy: {
    label: "Lessons and clubs",
    test: (s: SiteSession) => s.activity === "lessons" || s.activity === "club" || s.activity === "closed",
  },
  all: { label: "Everything", test: () => true },
} as const;
export type FilterId = keyof typeof FILTERS;

const PUBLIC = new Set(["general-swim", "family-swim", "lane-swim", "fun-session"]);
const ADULT_TAGS = new Set(["adults", "over-50s", "over-60s"]);
const NOT_FOR_CHILDREN = new Set(["adults", "over-50s", "over-60s", "women-only", "men-only"]);

/** A public, general, family or fun swim that doesn't exclude children. Lane swims are for adults in practice. */
export function canTakeChild(s: SiteSession): boolean {
  return (
    (s.activity === "general-swim" || s.activity === "family-swim" || s.activity === "fun-session") &&
    !s.tags.some((t) => NOT_FOR_CHILDREN.has(t))
  );
}

export const toMinutes = (time: string): number => {
  const [h, m] = time.split(":").map(Number);
  return h! * 60 + m!;
};

export const fromMinutes = (minutes: number): string => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export interface WhatsOn {
  /** Running at the chosen time, with minutes left. */
  running: Array<{ session: SiteSession; minutesLeft: number }>;
  /** Starting after the chosen time, within the look-ahead, with minutes until it starts. */
  starting: Array<{ session: SiteSession; minutesUntil: number }>;
}

/**
 * Sessions running at, or starting soon after, a local date and time.
 * Times are wall-clock times at the venue, so one chosen time works across venues.
 */
export function whatsOn(
  sessions: readonly SiteSession[],
  at: { date: string; time: string },
  options: { lookAheadMinutes?: number; filter?: (s: SiteSession) => boolean } = {},
): WhatsOn {
  const t = toMinutes(at.time);
  const ahead = options.lookAheadMinutes ?? 120;
  const filter = options.filter ?? (() => true);
  const running: WhatsOn["running"] = [];
  const starting: WhatsOn["starting"] = [];
  for (const s of sessions) {
    if (s.date !== at.date || !filter(s)) continue;
    const start = toMinutes(s.start);
    const end = toMinutes(s.end);
    if (start <= t && t < end) running.push({ session: s, minutesLeft: end - t });
    else if (t < start && start <= t + ahead) starting.push({ session: s, minutesUntil: start - t });
  }
  running.sort((a, b) => b.minutesLeft - a.minutesLeft);
  starting.sort((a, b) => a.minutesUntil - b.minutesUntil);
  return { running, starting };
}

/** Local date and time now in a time zone, without Temporal so it runs in any browser. */
export function localNow(timeZone: string, now: Date = new Date()): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

export const formatDuration = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
};

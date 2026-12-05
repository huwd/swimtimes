import { z } from "zod";

/** Everyone Active's public API, as used by its website. See docs/adapters/everyone-active.md. */
export const API_BASE = "https://api.everyoneactive.com/v1.0";

export const timetableUrl = (siteId: string): string => `${API_BASE}/centres/${encodeURIComponent(siteId)}/timetable`;
export const centresUrl = (page: number): string => `${API_BASE}/centres?page=${page}`;

const priceValue = z.union([z.string(), z.number(), z.literal(false), z.null()]).optional();
const priceBand = z.union([z.object({ peak: priceValue, off_peak: priceValue }).loose(), z.array(z.unknown())]);

export const EaSlot = z.object({
  start: z.string(),
  end: z.string(),
  description: z.string().nullish(),
});

export const EaItem = z
  .object({
    uid: z.string(),
    site_id: z.string(),
    description: z.string(),
    short_description: z.string().nullish(),
    full_description: z.string().nullish(),
    category: z.string(),
    what: z.string().nullish(),
    who: z.string().nullish(),
    location: z.string().nullish(),
    prices: z.record(z.string(), priceBand).nullish(),
    times: z.record(z.string(), z.array(EaSlot)),
    spaces: z.object({ capacity: z.union([z.string(), z.number()]).nullish() }).loose().nullish(),
    booking_url: z.string().nullish(),
    is_holiday: z.boolean().nullish(),
    highlights: z.union([z.record(z.string(), z.string()), z.array(z.unknown())]).nullish(),
  })
  .loose();
export type EaItem = z.infer<typeof EaItem>;

export const EaTimetable = z.object({ items: z.array(EaItem) }).loose();
export type EaTimetable = z.infer<typeof EaTimetable>;

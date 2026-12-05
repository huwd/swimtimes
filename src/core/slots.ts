/** A session occurrence on one local date, before slots are joined. */
export interface Slot {
  key: string;
  date: string;
  start: string;
  end: string;
}

/**
 * Joins back-to-back or overlapping slots with the same key and date into one, and drops exact duplicates.
 * Operators such as Everyone Active publish public swims as hourly bookable slots;
 * people think of 09:00–12:00 as one session.
 */
export function joinSlots<T extends Slot>(slots: readonly T[]): T[] {
  const sorted = [...slots].sort(
    (a, b) => a.key.localeCompare(b.key) || a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
  );
  const joined: T[] = [];
  for (const slot of sorted) {
    const last = joined.at(-1);
    if (last && last.key === slot.key && last.date === slot.date && slot.start <= last.end) {
      if (slot.end > last.end) joined[joined.length - 1] = { ...last, end: slot.end };
      continue;
    }
    joined.push({ ...slot });
  }
  return joined;
}

import type { Clock } from "../../core/ports.ts";

export const systemClock: Clock = { now: () => Temporal.Now.instant() };

/** A clock stuck at one instant, for tests and replays. */
export const fixedClock = (instant: string): Clock => {
  const at = Temporal.Instant.from(instant);
  return { now: () => at };
};

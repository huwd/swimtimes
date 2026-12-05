/** Converts a local date and wall-clock time in a time zone to an ISO 8601 string with offset. */
export function zonedIso(date: string, time: string, timeZone: string): string {
  return Temporal.PlainDateTime.from(`${date}T${time}`)
    .toZonedDateTime(timeZone)
    .toString({ timeZoneName: "never" });
}

/** Lists the local dates in a window starting on the given instant's local day. */
export function windowDates(now: Temporal.Instant, timeZone: string, days: number): Temporal.PlainDate[] {
  const today = now.toZonedDateTimeISO(timeZone).toPlainDate();
  return Array.from({ length: days }, (_, i) => today.add({ days: i }));
}

import type { Alert, Notifier } from "../../core/ports.ts";
import type { ScrapeRun } from "../../core/schema.ts";

/** Prints alerts. The GitHub issues notifier replaces this in scheduled runs. */
export class ConsoleNotifier implements Notifier {
  async notify(alert: Alert): Promise<void> {
    console.error(`[${alert.outcome}] ${alert.venueId}: ${alert.message}`);
  }
  async resolve(_venueId: string, _run: ScrapeRun): Promise<void> {}
}

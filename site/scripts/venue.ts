import { localNow } from "../../src/core/query.ts";

const root = document.querySelector<HTMLElement>("#venue-days");
if (root) {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("button[data-day]")];
  const sections = [...root.querySelectorAll<HTMLElement>("section[data-date]")];
  const hideBusy = root.querySelector<HTMLInputElement>("#hide-busy")!;

  const show = (date: string) => {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset["day"] === date));
    for (const s of sections) s.hidden = s.dataset["date"] !== date;
    const url = new URL(location.href);
    url.searchParams.set("date", date);
    history.replaceState(null, "", url);
  };
  for (const b of buttons) b.addEventListener("click", () => show(b.dataset["day"]!));

  const applyHideBusy = () => {
    for (const li of root.querySelectorAll<HTMLElement>("li.busy")) li.hidden = hideBusy.checked;
  };
  hideBusy.addEventListener("change", applyHideBusy);
  // Browsers can restore the checkbox state on reload without firing "change".
  applyHideBusy();

  const wanted = new URLSearchParams(location.search).get("date") ?? localNow(root.dataset["timeZone"] ?? Intl.DateTimeFormat().resolvedOptions().timeZone).date;
  const available = buttons.map((b) => b.dataset["day"]!);
  show(available.includes(wanted) ? wanted : available.find((d) => d >= wanted) ?? available[0]!);
}

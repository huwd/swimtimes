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

// Pool map: pointing at a session lights up its pool, or its lanes when known; pointing at a pool lights up its sessions.
const map = document.querySelector<SVGSVGElement>(".pool-map svg");
const status = document.querySelector<HTMLElement>("#pool-map-status");
if (map && status && root) {
  const idle = status.textContent ?? "";
  const pools = new Map([...map.querySelectorAll<SVGGElement>("g.pool")].map((g) => [g.dataset["poolId"]!, g]));

  const clear = () => {
    for (const el of map.querySelectorAll(".active")) el.classList.remove("active");
    for (const li of root.querySelectorAll(".pool-match")) li.classList.remove("pool-match");
    status.textContent = idle;
  };

  const describe = (li: HTMLElement, lanes: number[]): string => {
    const name = li.querySelector(".name")?.textContent ?? "This session";
    const where = li.dataset["poolName"] ?? "this pool";
    if (lanes.length > 0) return `${name}: ${where}, lane${lanes.length > 1 ? "s" : ""} ${lanes.join(", ")}`;
    if (li.dataset["laneSession"] !== undefined) return `${name}: ${where}. Which lanes it uses isn't published.`;
    return `${name}: ${where}`;
  };

  const showSession = (li: HTMLElement) => {
    clear();
    const pool = pools.get(li.dataset["poolId"] ?? "");
    if (!pool) return;
    const lanes = (li.dataset["lanes"] ?? "").split(",").filter(Boolean).map(Number);
    if (lanes.length > 0) {
      for (const n of lanes) pool.querySelector(`.lane[data-lane="${n}"]`)?.classList.add("active");
    } else {
      pool.classList.add("active");
    }
    status.textContent = describe(li, lanes);
  };

  const showPool = (poolId: string) => {
    clear();
    pools.get(poolId)?.classList.add("active");
    const visible = root.querySelector<HTMLElement>("section[data-date]:not([hidden])");
    const rows = [...(visible?.querySelectorAll<HTMLElement>(`li[data-pool-id="${CSS.escape(poolId)}"]`) ?? [])].filter((li) => !li.hidden);
    for (const li of rows) li.classList.add("pool-match");
    const name = pools.get(poolId)?.dataset["poolName"] ?? "This pool";
    status.textContent = `${name}: ${rows.length} session${rows.length === 1 ? "" : "s"} on this day`;
  };

  for (const li of root.querySelectorAll<HTMLElement>("li[data-pool-id]")) {
    li.addEventListener("mouseenter", () => showSession(li));
    li.addEventListener("focus", () => showSession(li));
    li.addEventListener("mouseleave", clear);
    li.addEventListener("blur", clear);
  }
  for (const [poolId, g] of pools) {
    g.addEventListener("mouseenter", () => showPool(poolId));
    g.addEventListener("mouseleave", clear);
  }
}

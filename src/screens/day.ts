// A working day: briefing, then pickup → sort → train → delivery, then the results.
import { afterRound } from "../kit/adplan";
import { core } from "../kit/core";
import { keepAwake } from "../kit/native";
import { sfx } from "../kit/sound";
import { go, h, sheet, toast, type Screen } from "../kit/ui";
import type { DayResult, Plan, Results } from "../types";
import { CODE_COLORS, CODE_STATIONS, today } from "../types";
import { hubScreen, playMoreScreen, weekday } from "./menus";
import { pickupScreen } from "./pickup";
import { resultsScreen } from "./results";

export interface Run {
  plan: Plan;
  result: DayResult;
}

export let run: Run | null = null;

function blank(): DayResult {
  return {
    pickup: { stops: [] },
    sort: { correct: 0, wrong: 0, missed: 0, best_streak: 0 },
    train: { good: 0, ok: 0, miss: 0 },
    delivery: { delivered: 0, total: 0, hits: 0, last_minute: 0, late: 0 },
  };
}

export async function startDay(mode: "story" | "daily"): Promise<void> {
  try {
    const plan = await core<Plan>("start", { mode, date: today() });
    run = { plan, result: blank() };
    go(briefingScreen(run));
  } catch (e) {
    toast(String((e as Error).message || e));
  }
}

/** Asks before leaving a day half done. Returns true (the back press is handled either way). */
export function confirmLeave(onStay?: () => void): boolean {
  void sheet(h("div", { class: "col" }, h("h2", {}, "Leave this day?"), h("p", { class: "muted" }, "The tiffins go back to the kitchens and today starts again next time.")), [
    { label: "Keep going", value: "stay", kind: "primary" },
    { label: "Leave the day", value: "leave" },
  ]).then((v) => {
    if (v === "leave") {
      keepAwake(false);
      const mode = run?.plan.mode;
      run = null;
      go(mode === "daily" ? playMoreScreen() : hubScreen());
    } else onStay?.();
  });
  return true;
}

export async function finishDay(): Promise<void> {
  if (!run) return;
  keepAwake(false);
  const r = run;
  try {
    const res = await core<Results>("finish", { result: r.result });
    await afterRound();
    run = null;
    go(resultsScreen(res, r.plan));
  } catch (e) {
    toast(String((e as Error).message || e));
    go(hubScreen());
  }
}

function countCodes(plan: Plan): Array<{ code: string; tiffins: number; offices: number }> {
  const by: Record<string, { tiffins: number; offices: Set<number> }> = {};
  for (const home of plan.pickup.homes)
    for (const t of home.tiffins) {
      const c = t[0];
      by[c] ??= { tiffins: 0, offices: new Set() };
      by[c].tiffins++;
      by[c].offices.add(Number(t.slice(1)));
    }
  return plan.codes.filter((c) => by[c]).map((c) => ({ code: c, tiffins: by[c].tiffins, offices: by[c].offices.size }));
}

export function briefingScreen(r: Run): Screen {
  const p = r.plan;
  const total = p.pickup.homes.reduce((n, x) => n + x.tiffins.length, 0);
  const phases = [
    { n: "1", name: "Pickup", time: "9:00" },
    { n: "2", name: "Sort", time: "9:40" },
    { n: "3", name: "Train", time: "10:05" },
    { n: "4", name: "Deliver", time: "by 12:30" },
  ];
  return {
    banner: false,
    render() {
      return h(
        "div",
        { class: "screen" },
        h(
          "div",
          { class: "row" },
          h("span", { class: "eyebrow grow" }, p.mode === "daily" ? "Daily challenge" : `Day ${p.day} briefing · ${weekday(p.day)}`),
          h("button", { class: "btn", style: { minHeight: "40px" }, onclick: () => confirmLeave() }, "Back"),
        ),
        h("h1", { style: { marginTop: "4px" } }, p.title),
        h("p", { class: "muted", style: { marginTop: "4px" } }, p.subtitle),
        h(
          "div",
          { class: "row", style: { margin: "14px 0", gap: "6px" } },
          phases.map((x) =>
            h(
              "div",
              { class: "grow", style: { background: "#fff", border: "1.5px solid var(--line)", borderRadius: "14px", padding: "8px 6px", textAlign: "center" } },
              h("div", { style: { fontFamily: "var(--head)", fontWeight: "800", color: "var(--chili)" } }, x.n),
              h("div", { style: { fontWeight: "600", fontSize: "14px" } }, x.name),
              h("div", { class: "muted", style: { fontSize: "12px" } }, x.time),
            ),
          ),
        ),
        h(
          "div",
          { class: "card" },
          h("div", { class: "row" }, h("h3", { class: "grow" }, "Today's orders"), h("span", { class: "chip" }, `${total} tiffins`)),
          h("p", { class: "muted", style: { fontSize: "14.5px", margin: "6px 0 10px" } }, `Pick up from ${p.pickup.homes.length} homes. The code on each lid tells you where it goes.`),
          h(
            "div",
            { class: "col", style: { gap: "8px" } },
            countCodes(p).map((c) =>
              h(
                "div",
                { class: "row" },
                h("span", { class: "avatar", style: { width: "34px", height: "34px", fontSize: "16px", background: CODE_COLORS[c.code] } }, c.code),
                h("b", { class: "grow" }, CODE_STATIONS[c.code]),
                h("span", { class: "muted", style: { fontSize: "14px" } }, `${c.tiffins} tiffins · ${c.offices} offices`),
              ),
            ),
          ),
        ),
        h(
          "div",
          { class: "card", style: { marginTop: "10px" } },
          h("h3", {}, "Goals"),
          h("ul", { style: { margin: "6px 0 0", paddingLeft: "20px", lineHeight: "1.6" } }, p.goals.map((g) => h("li", {}, g))),
          h("p", { class: "muted", style: { fontSize: "13.5px", marginTop: "6px" } }, "Three mistakes and a family files a complaint."),
        ),
        h("div", { class: "spacer" }),
        h("button", { class: "btn primary wide", id: "btn-pickup", onclick: () => (sfx.tap(), keepAwake(true), go(pickupScreen(r))) }, "Start the pickup"),
      );
    },
    back: () => confirmLeave(),
  };
}

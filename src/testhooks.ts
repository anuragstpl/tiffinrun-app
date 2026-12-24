// Hooks for the emulator smoke test and the store screenshot run (debug builds drive them
// over DevTools). They only press the same buttons a player would.
import { core } from "./kit/core";
import { go, wait } from "./kit/ui";
import { hubScreen, playMoreScreen, titleScreen, crewScreen, recipesScreen, notesScreen } from "./screens/menus";
import { startDay } from "./screens/day";

type W = Window & Record<string, any>;

async function until(f: () => boolean, ms = 20000): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (f()) return true;
    await wait(100);
  }
  return false;
}

const click = (sel: string) => (document.querySelector(sel) as HTMLElement | null)?.click();
const text = () => (document.querySelector("#app .screen") as HTMLElement | null)?.innerText.slice(0, 400) ?? "";

export function installTestHooks(): void {
  const w = window as W;
  w.__g = {
    core,
    text,
    go: { title: () => go(titleScreen()), hub: () => go(hubScreen()), more: () => go(playMoreScreen()), crew: () => go(crewScreen()), recipes: () => go(recipesScreen()), notes: () => go(notesScreen()) },
    /** Plays a whole day the way a careful player would. `slips` wrong crates on purpose. */
    async autoDay(mode: "story" | "daily" = "story", slips = 0, stopAt = "") {
      await startDay(mode);
      if (!(await until(() => !!document.querySelector("#btn-pickup")))) return "no briefing: " + text();
      if (stopAt === "briefing") return text();
      click("#btn-pickup");
      if (!(await until(() => !!w.__pickup && !!document.querySelector("#btn-ride")))) return "no pickup";
      const order = await core<number[]>("best_route");
      await w.__pickup.set(order);
      if (stopAt === "pickup") return text();
      await w.__pickup.ride();
      if (!(await until(() => !!document.querySelector(".crate"), 15000))) return "no sort: " + text();
      w.__sort.state();
      let n = 0;
      while (await until(() => w.__sort.state().countIn <= 0, 4000)) {
        const st = w.__sort.state();
        if (st.i >= st.total) break;
        if (stopAt === "sort" && st.i >= Math.min(4, st.total - 1)) return text();
        if (n < slips) {
          (document.querySelectorAll(".crate")[0] as HTMLElement).dispatchEvent(new PointerEvent("pointerdown"));
          const after = w.__sort.state();
          if (after.wrong === st.wrong) w.__sort.pickRight();
          n++;
        } else w.__sort.pickRight();
        await wait(320);
      }
      if (!(await until(() => !!w.__train && document.querySelector("#btn-handoff") !== null, 8000))) return "no train: " + text();
      while (!(document.querySelector(".stage canvas[aria-label='The road']"))) {
        const st = w.__train.state();
        if (st.phase === "handoff") {
          if (stopAt === "train") return text();
          await wait(500);
          w.__train.perfect();
        }
        await wait(150);
        if (!document.querySelector("#btn-handoff") && !document.querySelector(".stage canvas[aria-label='The road']")) {
          if (!(await until(() => !!document.querySelector(".stage canvas[aria-label='The road']") || !!document.querySelector("#btn-handoff"), 8000))) break;
        }
      }
      if (!(await until(() => !!w.__road, 8000))) return "no road: " + text();
      w.__road.auto();
      if (stopAt.startsWith("road")) {
        await wait(Number(stopAt.split(":")[1] || 5500));
        return text();
      }
      if (!(await until(() => !!document.querySelector("#btn-next-day, #btn-restart, .stats") && !document.querySelector(".stage"), 120000))) return "no results: " + text();
      await wait(800);
      return text();
    },
  };
}

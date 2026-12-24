// Phase 1, the pickup round: tap homes in the order you'll ride to them; the route follows the
// lanes to the station. It has to reach the station before the 9:40 train.
import { core } from "../kit/core";
import { Loop, Stage, rr } from "../kit/loop";
import { sfx, vibrate } from "../kit/sound";
import { go, h, sheet, toast, type Screen } from "../kit/ui";
import { rewardedReady, showRewarded } from "../kit/native";
import { icon } from "../icons";
import type { RouteView } from "../types";
import { clock } from "../types";
import { CREAM, INK, cyclist, house } from "../draw";
import { confirmLeave, type Run } from "./day";
import { sortScreen } from "./sort";

const HOUSE_COLORS = ["#F2A81D", "#E58E6B", "#8FB3D9", "#B9D38A", "#E6B8D0", "#F0D27A", "#9ED3C8"];

export function pickupScreen(r: Run): Screen {
  const p = r.plan.pickup;
  const total = p.homes.reduce((n, x) => n + x.tiffins.length, 0);
  let stops: number[] = [];
  let route: RouteView | null = null;
  let stage: Stage;
  let loop: Loop;
  let riding = false;
  let rideT = 0; // 0..1 along the path
  let collected = new Set<number>();
  let flash = 0;
  const els: Record<string, HTMLElement> = {};

  const pos = (i: number) => {
    const pad = 34;
    const n = p.nodes[i];
    return { x: pad + n.x * (stage.w - pad * 2), y: pad + n.y * (stage.h - pad * 2) };
  };

  const pathLen = () => {
    if (!route) return 0;
    let s = 0;
    for (let i = 1; i < route.path.length; i++) {
      const a = pos(route.path[i - 1]);
      const b = pos(route.path[i]);
      s += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return s;
  };

  const pointAt = (t: number) => {
    const path = route!.path;
    const total = pathLen();
    let want = t * total;
    for (let i = 1; i < path.length; i++) {
      const a = pos(path[i - 1]);
      const b = pos(path[i]);
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (want <= l || i === path.length - 1) {
        const k = l ? Math.min(1, want / l) : 1;
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, node: k > 0.98 ? path[i] : -1, dir: Math.sign(b.x - a.x) || 1 };
      }
      want -= l;
    }
    const e = pos(path[path.length - 1]);
    return { x: e.x, y: e.y, node: path[path.length - 1], dir: 1 };
  };

  const update = async () => {
    route = await core<RouteView>("route", { stops });
    const tiffins = route.tiffins;
    els.count.textContent = `${tiffins}/${total}`;
    const arrive = 9 * 60 + route.minutes;
    els.arrive.textContent = stops.length ? clock(arrive) : "—";
    els.arrive.style.color = route.ok ? "" : "var(--chili)";
    const missing = p.homes.length - stops.length;
    els.hint.textContent = !stops.length
      ? "Tap the homes in the order you'll ride to them"
      : !route.ok
        ? `You'd reach the station at ${clock(arrive)} and miss the 9:40`
        : missing
          ? `${missing} home${missing === 1 ? "" : "s"} still waiting`
          : "Every home on the route. Ride!";
    els.hint.style.background = route.ok ? "" : "var(--chili)";
    (els.ride as HTMLButtonElement).disabled = !stops.length || !route.ok;
    (els.undo as HTMLButtonElement).disabled = !stops.length;
  };

  const tap = (e: PointerEvent) => {
    if (riding) return;
    const at = stage.at(e);
    let best = -1;
    let bd = 34;
    p.homes.forEach((hm) => {
      const q = pos(hm.node);
      const d = Math.hypot(q.x - at.x, q.y - at.y);
      if (d < bd) {
        bd = d;
        best = hm.node;
      }
    });
    if (best < 0) return;
    const i = stops.indexOf(best);
    if (i >= 0) stops.splice(i, 1);
    else stops.push(best);
    sfx.tap();
    void update();
  };

  const ride = async () => {
    const missing = p.homes.length - stops.length;
    if (missing > 0) {
      const v = await sheet(
        h("div", { class: "col" }, h("h2", {}, `Leave ${missing} home${missing === 1 ? "" : "s"} waiting?`), h("p", { class: "muted" }, "Every home left out counts as a mistake. Three mistakes and a family complains.")),
        [
          { label: "Plan more stops", value: "plan", kind: "primary" },
          { label: "Ride anyway", value: "ride" },
        ],
      );
      if (v !== "ride") return;
    }
    riding = true;
    rideT = 0;
    els.hint.style.opacity = "0";
    (els.ride as HTMLButtonElement).disabled = true;
    (els.undo as HTMLButtonElement).disabled = true;
    sfx.whoosh();
  };

  const draw = () => {
    const c = stage.ctx;
    c.clearRect(0, 0, stage.w, stage.h);
    c.fillStyle = "#EFE3C8";
    c.fillRect(0, 0, stage.w, stage.h);
    // lanes
    c.lineCap = "round";
    for (const [a, b] of p.edges) {
      const A = pos(a);
      const B = pos(b);
      c.strokeStyle = "#D9C9A6";
      c.lineWidth = 20;
      c.beginPath();
      c.moveTo(A.x, A.y);
      c.lineTo(B.x, B.y);
      c.stroke();
      c.strokeStyle = "#FBF6EA";
      c.lineWidth = 15;
      c.stroke();
    }
    // planned route
    if (route && route.path.length > 1) {
      c.strokeStyle = route.ok ? "#C23B27" : "#E07B6A";
      c.lineWidth = 5;
      c.setLineDash([10, 8]);
      c.beginPath();
      route.path.forEach((n, i) => {
        const q = pos(n);
        if (i) c.lineTo(q.x, q.y);
        else c.moveTo(q.x, q.y);
      });
      c.stroke();
      c.setLineDash([]);
    }
    // station
    const st = pos(p.station);
    c.fillStyle = "#1F7A72";
    rr(c, st.x - 36, st.y - 14, 72, 28, 8);
    c.fill();
    c.fillStyle = "#fff";
    c.font = `700 13px "Hind", sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("Station 9:40", st.x, st.y + 1);
    // depot
    const dp = pos(p.depot);
    c.fillStyle = INK;
    rr(c, dp.x - 28, dp.y - 13, 56, 26, 8);
    c.fill();
    c.fillStyle = CREAM;
    c.fillText("Start", dp.x, dp.y + 1);
    // homes
    p.homes.forEach((hm, k) => {
      const q = pos(hm.node);
      const order = stops.indexOf(hm.node);
      const done = collected.has(hm.node);
      house(c, q.x, q.y - 4, 15, HOUSE_COLORS[k % HOUSE_COLORS.length], done);
      c.font = `600 11px "Hind", sans-serif`;
      c.fillStyle = INK;
      c.textAlign = "center";
      c.fillText(hm.family, q.x, q.y + 22);
      // tiffin count
      c.fillStyle = done ? "#2E7D5B" : "#fff";
      c.strokeStyle = INK;
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(q.x + 15, q.y - 18, 9, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = done ? "#fff" : INK;
      c.font = `800 11px "Baloo 2", sans-serif`;
      c.fillText(String(hm.tiffins.length), q.x + 15, q.y - 17);
      if (order >= 0 && !riding) {
        c.fillStyle = "#C23B27";
        c.beginPath();
        c.arc(q.x - 16, q.y - 18, 10, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#fff";
        c.fillText(String(order + 1), q.x - 16, q.y - 17);
      }
    });
    // rider
    if (riding && route) {
      const q = pointAt(rideT);
      cyclist(c, q.x, q.y - 6, 13);
    } else {
      cyclist(c, dp.x + 36, dp.y - 4, 11);
    }
    if (flash > 0) {
      c.fillStyle = `rgba(242,168,29,${flash * 0.25})`;
      c.fillRect(0, 0, stage.w, stage.h);
    }
  };

  const step = (dt: number) => {
    flash = Math.max(0, flash - dt * 3);
    if (riding && route) {
      const secs = Math.min(6, 2.5 + route.path.length * 0.18);
      rideT = Math.min(1, rideT + dt / secs);
      const q = pointAt(rideT);
      els.clock.textContent = clock(9 * 60 + route.minutes * rideT);
      if (q.node >= 0 && stops.includes(q.node) && !collected.has(q.node)) {
        collected.add(q.node);
        sfx.coin();
        vibrate(10);
        flash = 1;
      }
      if (rideT >= 1) {
        riding = false;
        loop.pause();
        r.result.pickup.stops = [...stops];
        sfx.whistle();
        setTimeout(() => go(sortScreen(r)), 650);
      }
    }
    draw();
  };

  const s: Screen = {
    banner: false,
    render() {
      const canvas = h("canvas", { "aria-label": "Map of the lanes and homes" });
      els.hint = h("div", { class: "hint" }, "Tap the homes in the order you'll ride to them");
      els.count = h("b", { class: "big" }, `0/${total}`);
      els.arrive = h("b", { class: "big" }, "—");
      els.clock = h("span", {}, "9:00");
      els.hintBtn = h("button", {
        class: "btn",
        "aria-label": "Hint: watch an ad to see a good route",
        html: `${icon.ad} Hint`,
        onclick: async () => {
          if (riding) return;
          if (!rewardedReady()) return toast("No ad is ready yet. Try again in a moment.");
          if (await showRewarded()) {
            stops = await core<number[]>("best_route");
            sfx.good();
            await update();
            els.hintBtn.remove();
          }
        },
      });
      els.undo = h("button", { class: "btn", html: `${icon.undo} Undo`, disabled: true, onclick: () => (stops.pop(), sfx.soft(), update()) });
      els.ride = h("button", { class: "btn primary grow", id: "btn-ride", disabled: true, onclick: () => ride() }, "Ride");
      return h(
        "div",
        { class: "screen play" },
        h(
          "div",
          { class: "hud" },
          h("button", { class: "icon-btn", "aria-label": "Pause", html: icon.pause, onclick: () => confirmLeave() }),
          h("div", { class: "grow" }, h("div", { class: "eyebrow" }, `Pickup · `, els.clock), h("div", { class: "big" }, "Collect the tiffins")),
        ),
        h(
          "div",
          { class: "row", style: { marginTop: "8px" } },
          h("div", { class: "card grow", style: { padding: "8px 12px" } }, h("div", { class: "muted", style: { fontSize: "12.5px" } }, "Tiffins"), els.count),
          h("div", { class: "card grow", style: { padding: "8px 12px" } }, h("div", { class: "muted", style: { fontSize: "12.5px" } }, "At the station"), els.arrive),
          h("div", { class: "card grow", style: { padding: "8px 12px" } }, h("div", { class: "muted", style: { fontSize: "12.5px" } }, "Train"), h("b", { class: "big" }, "9:40")),
        ),
        h("div", { class: "stage", onpointerdown: tap }, canvas, els.hint),
        h("div", { class: "row" }, els.undo, els.hintBtn, els.ride),
      );
    },
    mounted(root) {
      stage = new Stage(root.querySelector("canvas")!, () => draw());
      loop = new Loop(step);
      loop.start();
      void update();
      (window as unknown as { __pickup: unknown }).__pickup = {
        homes: () => p.homes.map((x) => x.node),
        set: async (order: number[]) => {
          stops = [...order];
          await update();
          return route;
        },
        ride: () => ride(),
      };
    },
    leave() {
      loop?.stop();
      stage?.dispose();
    },
    back: () => confirmLeave(),
  };
  // keep `collected` fresh if the screen is rebuilt
  collected = new Set();
  return s;
}

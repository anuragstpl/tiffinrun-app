// Phase 2, the platform: each tiffin's lid has a code (C·7 is office 7 at Churchgate). Tap the
// crate it belongs in before the ring runs out.
import { Loop, Stage } from "../kit/loop";
import { sfx, vibrate } from "../kit/sound";
import { go, h, type Screen } from "../kit/ui";
import { icon } from "../icons";
import type { Crate } from "../types";
import { tiffin } from "../draw";
import { confirmLeave, type Run } from "./day";
import { trainScreen } from "./train";

function shuffleSeeded<T>(a: T[], seed: number): T[] {
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export function fits(code: string, c: Crate): boolean {
  const n = Number(code.slice(1));
  return code[0] === c.code && n >= c.lo && n <= c.hi;
}

export function sortScreen(r: Run): Screen {
  const plan = r.plan;
  const codes = plan.pickup.homes.filter((x) => r.result.pickup.stops.includes(x.node)).flatMap((x) => x.tiffins);
  const queue = shuffleSeeded(codes, plan.seed % 100000);
  const win = plan.sort.window;
  let i = 0;
  let left = win;
  let streak = 0;
  let best = 0;
  let correct = 0;
  let wrong = 0;
  let missed = 0;
  let countIn = 2.4;
  let fly: { code: string; t: number; tx: number; ty: number; ok: boolean } | null = null;
  let drop = 0; // falling animation for a missed tiffin
  let stage: Stage;
  let loop: Loop;
  let done = false;
  const els: Record<string, HTMLElement> = {};
  const crateEls: HTMLElement[] = [];

  const hud = () => {
    els.left.textContent = `${Math.max(0, queue.length - i)} left`;
    els.streak.textContent = streak >= 2 ? `Perfect ×${streak}` : correct ? `${correct} sorted` : "Ready";
  };

  const next = () => {
    i++;
    left = win;
    hud();
    if (i >= queue.length && !done) {
      done = true;
      r.result.sort = { correct, wrong, missed, best_streak: best };
      setTimeout(() => {
        loop.stop();
        go(trainScreen(r));
      }, 700);
    }
  };

  const pick = (k: number) => {
    if (countIn > 0 || i >= queue.length || fly) return;
    const code = queue[i];
    const c = plan.sort.crates[k];
    const ok = fits(code, c);
    const el = crateEls[k];
    el.classList.remove("ok", "bad");
    void el.offsetWidth;
    el.classList.add(ok ? "ok" : "bad");
    setTimeout(() => el.classList.remove("ok", "bad"), 260);
    if (ok) {
      correct++;
      streak++;
      best = Math.max(best, streak);
      streak % 5 === 0 ? sfx.great() : sfx.good();
    } else {
      wrong++;
      streak = 0;
      sfx.bad();
      vibrate(40);
      els.stage.classList.remove("shake");
      void els.stage.offsetWidth;
      els.stage.classList.add("shake");
    }
    const sr = els.stage.getBoundingClientRect();
    const cr = el.getBoundingClientRect();
    fly = { code, t: 0, tx: cr.left + cr.width / 2 - sr.left, ty: cr.top - sr.top + 20, ok };
    next();
  };

  const draw = () => {
    const c = stage.ctx;
    const w = stage.w;
    const hgt = stage.h;
    c.clearRect(0, 0, w, hgt);
    // platform edge and track
    c.fillStyle = "#2B3354";
    c.fillRect(0, 0, w, hgt);
    c.fillStyle = "#F2C14E";
    c.fillRect(0, hgt - 16, w, 6);
    c.fillStyle = "#3A4366";
    for (let x = 0; x < w; x += 26) c.fillRect(x, hgt - 8, 14, 8);
    const cx = w / 2;
    const cy = hgt * 0.58;
    const size = Math.min(150, w * 0.36, hgt * 0.42);
    if (countIn > 0) {
      c.fillStyle = "#FBF4E6";
      c.font = `800 64px "Baloo 2", sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(countIn > 1.6 ? "3" : countIn > 0.8 ? "2" : "1", cx, cy - size * 0.4);
      return;
    }
    if (i < queue.length) {
      // timer ring
      const frac = Math.max(0, left / win);
      c.lineWidth = 9;
      c.strokeStyle = "rgba(255,255,255,0.12)";
      c.beginPath();
      c.arc(cx, cy - size * 0.55, size * 0.78, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = frac < 0.3 ? "#FF8A7A" : "#7FE0A8";
      c.beginPath();
      c.arc(cx, cy - size * 0.55, size * 0.78, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      c.stroke();
      tiffin(c, cx, cy + size * 0.05 + drop * 40, size, queue[i], 1 - drop);
      // next in line
      const nxt = queue.slice(i + 1, i + 4);
      c.fillStyle = "rgba(251,244,230,0.6)";
      c.font = `600 12px "Hind", sans-serif`;
      c.textAlign = "left";
      if (nxt.length) c.fillText("Next", 14, 22);
      nxt.forEach((code, k) => tiffin(c, 30 + k * 44, 78, 34, code, 0.75 - k * 0.15));
    }
    if (fly) {
      const t = fly.t;
      const x = cx + (fly.tx - cx) * t;
      const y = cy + (fly.ty - cy) * t;
      tiffin(c, x, y, size * (1 - 0.6 * t), fly.code, 1 - t * 0.6);
    }
  };

  const step = (dt: number) => {
    if (countIn > 0) {
      const before = countIn;
      countIn -= dt;
      if (Math.floor(before / 0.8) !== Math.floor(Math.max(0, countIn) / 0.8)) sfx.tick();
    } else if (i < queue.length && !fly) {
      left -= dt;
      if (left <= 0) {
        missed++;
        streak = 0;
        sfx.thud();
        vibrate(30);
        drop = 0.01;
        next();
      }
    }
    if (drop > 0) drop = drop >= 1 ? 0 : Math.min(1, drop + dt * 4);
    if (fly) {
      fly.t += dt * 5.5;
      if (fly.t >= 1) fly = null;
    }
    draw();
  };

  return {
    banner: false,
    render() {
      els.left = h("span", { class: "pill" }, `${queue.length} left`);
      els.streak = h("span", { class: "pill", style: { color: "#F2C14E" } }, "Ready");
      els.stage = h("div", { class: "stage", style: { background: "#2B3354" } }, h("canvas", { "aria-label": "The tiffin to sort" }));
      const many = plan.sort.crates.length > 4;
      const crates = h(
        "div",
        { class: `crates ${many ? "many" : ""}` },
        plan.sort.crates.map((c, k) => {
          const b = h("button", { class: "crate", "data-crate": c.label, onpointerdown: (e: Event) => (e.preventDefault(), pick(k)) }, c.label, h("small", {}, cratePlace(c.code)));
          b.style.borderBottom = `6px solid ${codeColor(c.code)}`;
          crateEls.push(b);
          return b;
        }),
      );
      return h(
        "div",
        { class: "screen play dark" },
        h(
          "div",
          { class: "hud" },
          h("button", { class: "icon-btn", "aria-label": "Pause", html: icon.pause, onclick: () => confirmLeave() }),
          h("div", { class: "grow" }, h("div", { class: "eyebrow" }, "Platform · 9:40"), h("div", { class: "big" }, "Sort the tiffins")),
          els.streak,
        ),
        h("div", { class: "row", style: { marginTop: "6px" } }, els.left, h("span", { class: "muted", style: { fontSize: "13.5px" } }, "Letter is the station, number is the office")),
        els.stage,
        crates,
      );
    },
    mounted(root) {
      stage = new Stage(root.querySelector("canvas")!, () => draw());
      loop = new Loop(step);
      loop.start();
      (window as unknown as { __sort: unknown }).__sort = {
        current: () => queue[i] ?? null,
        crates: () => plan.sort.crates.map((c) => c.label),
        pickRight: () => {
          if (countIn > 0 || i >= queue.length) return false;
          const k = plan.sort.crates.findIndex((c) => fits(queue[i], c));
          fly = null;
          pick(k);
          return true;
        },
        state: () => ({ i, total: queue.length, correct, wrong, missed, countIn }),
      };
    },
    leave() {
      loop?.stop();
      stage?.dispose();
    },
    back: () => confirmLeave(),
  };
}

const PLACE: Record<string, string> = { C: "Churchgate", D: "Dadar", B: "Bandra", G: "Grant Road" };
const COLOR: Record<string, string> = { C: "#1F7A72", D: "#F2A81D", B: "#5B4BA8", G: "#C23B27" };
function cratePlace(code: string): string {
  return PLACE[code] || "";
}
function codeColor(code: string): string {
  return COLOR[code] || "#888";
}

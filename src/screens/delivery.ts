// Phase 4, the delivery run through the Fort area on the bike: swipe or tap left/right to change
// lane, dodge cows, autos and handcarts, and ride on the kerb side of each office to drop its
// lunches. A missed office comes round again later, which costs time. The bell rings at 12:30.
// Rush Hour reuses the same road, endless, with three bumps allowed.
import { core } from "../kit/core";
import { Loop, Stage, rr } from "../kit/loop";
import { keepAwake } from "../kit/native";
import { sfx, vibrate } from "../kit/sound";
import { go, h, sheet, toast, type Screen } from "../kit/ui";
import { icon } from "../icons";
import type { Delivery, RoadEvent } from "../types";
import { clock } from "../types";
import { INK, obstacle, office, rider } from "../draw";
import { confirmLeave, finishDay, type Run } from "./day";
import { playMoreScreen } from "./menus";

const RUN_START = 11 * 60 + 40;
const BELL = 12 * 60 + 30;

interface Ev extends RoadEvent {
  done?: boolean;
  hit?: boolean;
}

interface RunnerOpts {
  delivery: Delivery;
  events: Ev[];
  endless: boolean;
  title: string;
  eyebrow: string;
  onEnd: (r: { delivered: number; total: number; hits: number; lastMinute: number; late: number }) => void;
  onBack: () => boolean;
}

function runnerScreen(o: RunnerOpts): Screen {
  const dv = o.delivery;
  const events: Ev[] = o.events.map((e) => ({ ...e }));
  let length = dv.length;
  const total = events.filter((e) => e.kind === "office").reduce((n, e) => n + (e.office?.boxes || 0), 0);
  let d = 0;
  let t = 0;
  let speed = dv.speed;
  let stall = 0;
  let lane = 1;
  let laneX = 1; // animated
  let delivered = 0;
  let hits = 0;
  let penalty = 0;
  let lastMinute = 0;
  let countIn = 2.4;
  let flash = 0;
  let ended = false;
  let laps = 0;
  let pops: Array<{ x: number; y: number; t: number; text: string }> = [];
  let stage: Stage;
  let loop: Loop;
  const els: Record<string, HTMLElement> = {};
  const pxPerM = () => stage.h / 70;
  const roadX = () => {
    const w = stage.w;
    const kerb = Math.max(70, w * 0.2);
    return { left: kerb, right: w - kerb, laneW: (w - kerb * 2) / 3 };
  };
  const laneCenter = (l: number) => {
    const r = roadX();
    return r.left + r.laneW * (l + 0.5);
  };
  const minutes = () => RUN_START + d * dv.min_per_m + penalty;

  const move = (dir: number) => {
    if (countIn > 0 || ended) return;
    const n = Math.max(0, Math.min(2, lane + dir));
    if (n !== lane) {
      lane = n;
      sfx.tap();
    }
  };

  const hud = () => {
    els.clock.textContent = o.endless ? `${delivered}` : clock(minutes());
    els.count.textContent = o.endless ? `${3 - hits} ♥` : `${delivered}/${total}`;
    const nxt = events.find((e) => e.kind === "office" && !e.done && e.at >= d - 2);
    els.next.textContent = nxt ? `Next: ${nxt.office!.name} · ${nxt.lane === 0 ? "left" : "right"} kerb` : o.endless ? "" : "All lunches delivered";
  };

  const end = (late: number) => {
    if (ended) return;
    ended = true;
    loop.stop();
    keepAwake(false);
    setTimeout(() => o.onEnd({ delivered, total, hits, lastMinute: lastMinute || minutes(), late }), 600);
  };

  const step = (dt: number) => {
    if (countIn > 0) {
      const before = countIn;
      countIn -= dt;
      if (Math.floor(before / 0.8) !== Math.floor(Math.max(0, countIn) / 0.8)) sfx.tick();
      draw();
      return;
    }
    t += dt;
    stall = Math.max(0, stall - dt);
    flash = Math.max(0, flash - dt * 2);
    const sp = (speed + dv.accel * t * (o.endless ? 3 : 1)) * (stall > 0 ? 0.35 : 1);
    d += sp * dt;
    laneX += (lane - laneX) * Math.min(1, dt * 14);
    const effLane = Math.round(laneX);
    for (const e of events) {
      if (e.done || e.hit) continue;
      if (e.kind === "office") {
        if (d >= e.at) {
          e.done = true;
          if (effLane === e.lane) {
            delivered += e.office!.boxes;
            lastMinute = minutes();
            sfx.coin();
            vibrate(12);
            pops.push({ x: laneCenter(e.lane), y: stage.h * 0.62, t: 1, text: `+${e.office!.boxes} lunch${e.office!.boxes > 1 ? "es" : ""}` });
          } else {
            // comes round again further on
            sfx.soft();
            pops.push({ x: stage.w / 2, y: stage.h * 0.5, t: 1.2, text: "Missed! Going round again" });
            const again: Ev = { ...e, done: false, at: Math.max(length, d + 60) + 30 };
            events.push(again);
            length = again.at + 30;
          }
        }
      } else if (Math.abs(e.at - d) < 1.6 && effLane === e.lane) {
        e.hit = true;
        hits++;
        penalty += dv.hit_cost;
        stall = 0.7;
        flash = 1;
        sfx.thud();
        vibrate(60);
        pops.push({ x: laneCenter(e.lane), y: stage.h * 0.7, t: 1, text: o.endless ? "Bump!" : `+${Math.round(dv.hit_cost)} min` });
        if (o.endless && hits >= 3) end(0);
      }
    }
    pops = pops.filter((p) => (p.t -= dt) > 0);
    if (o.endless) {
      if (d > length - 80) {
        // more road, a little faster each time
        laps++;
        const base = length;
        for (const e of o.events) events.push({ ...e, at: e.at + base, done: false, hit: false });
        length += dv.length;
        speed += 1.5;
      }
    } else {
      const remaining = events.filter((e) => e.kind === "office" && !e.done).reduce((n, e) => n + (e.office?.boxes || 0), 0);
      if (remaining === 0 && d >= length - 20) end(0);
      else if (remaining === 0 && events.every((e) => e.kind !== "office" || e.done)) {
        if (d > Math.max(...events.filter((e) => e.kind === "office").map((e) => e.at), 0) + 10) end(0);
      }
      if (minutes() >= BELL && remaining > 0) {
        sfx.bell();
        end(remaining);
      }
    }
    hud();
    draw();
  };

  const draw = () => {
    const c = stage.ctx;
    const w = stage.w;
    const hh = stage.h;
    const R = roadX();
    const px = pxPerM();
    const py = hh * 0.8;
    c.clearRect(0, 0, w, hh);
    // pavements
    c.fillStyle = "#D8CDB6";
    c.fillRect(0, 0, R.left, hh);
    c.fillRect(R.right, 0, w - R.right, hh);
    // pavement trees and lamp posts, moving with the road
    const gap = 16;
    const first = Math.floor((d - 12) / gap);
    for (let k = first; k < first + Math.ceil(hh / px / gap) + 3; k++) {
      const y = py - (k * gap - d) * px;
      const lx = R.left * 0.35;
      c.fillStyle = "#86B46F";
      c.beginPath();
      c.arc(lx, y, Math.min(15, R.left * 0.2), 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#679A55";
      c.beginPath();
      c.arc(lx + 4, y + 4, Math.min(8, R.left * 0.11), 0, Math.PI * 2);
      c.fill();
      const rx2 = R.right + (w - R.right) * 0.62;
      c.fillStyle = k % 2 ? "#86B46F" : "#5E6478";
      c.beginPath();
      c.arc(rx2, y + gap * px * 0.5, k % 2 ? Math.min(13, (w - R.right) * 0.18) : 4, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = "rgba(29,36,64,0.08)";
    c.lineWidth = 1;
    for (let y = (d * px) % 24 - 24; y < hh; y += 24) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(R.left - 4, y);
      c.moveTo(R.right + 4, y);
      c.lineTo(w, y);
      c.stroke();
    }
    // road
    c.fillStyle = "#5B6274";
    c.fillRect(R.left, 0, R.right - R.left, hh);
    c.fillStyle = "#F2C14E";
    c.fillRect(R.left - 4, 0, 4, hh);
    c.fillRect(R.right, 0, 4, hh);
    // lane dashes
    c.fillStyle = "rgba(255,255,255,0.7)";
    const off = (d * px) % 46;
    for (let k = 1; k < 3; k++) {
      const x = R.left + R.laneW * k - 2;
      for (let y = -46 + off; y < hh; y += 46) c.fillRect(x, y, 4, 24);
    }
    // events (far first)
    const vis = events.filter((e) => e.at > d - 12 && e.at < d + hh / px + 10).sort((a, b) => b.at - a.at);
    for (const e of vis) {
      const y = py - (e.at - d) * px;
      if (e.kind === "office") {
        const bw = R.left - 8;
        const x = e.lane === 0 ? 4 : R.right + 4;
        office(c, x, y, bw, 92, e.lane, `C${e.office!.num}`, e.office!.name, !!e.done);
        if (!e.done) {
          // drop zone hint on the road
          c.fillStyle = "rgba(242,168,29,0.25)";
          c.fillRect(e.lane === 0 ? R.left : R.left + R.laneW * 2, y - 26, R.laneW, 52);
        }
      } else {
        c.globalAlpha = e.hit ? 0.4 : 1;
        obstacle(c, e.kind, laneCenter(e.lane), y, Math.min(26, R.laneW * 0.36));
        c.globalAlpha = 1;
      }
    }
    // rider
    const rx = R.left + R.laneW * (laneX + 0.5);
    rider(c, rx, py, Math.min(30, R.laneW * 0.4), (lane - laneX) * -0.5, flash > 0 && Math.floor(flash * 10) % 2 === 0);
    // pops
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const p of pops) {
      c.globalAlpha = Math.min(1, p.t);
      c.fillStyle = INK;
      const tw = c.measureText(p.text).width + 26;
      c.font = `700 15px "Hind", sans-serif`;
      rr(c, p.x - tw / 2, p.y - 16 - (1 - p.t) * 30, tw, 30, 15);
      c.fill();
      c.fillStyle = "#fff";
      c.fillText(p.text, p.x, p.y - 1 - (1 - p.t) * 30);
      c.globalAlpha = 1;
    }
    if (countIn > 0) {
      c.fillStyle = "rgba(251,244,230,0.55)";
      c.fillRect(0, 0, w, hh);
      c.fillStyle = INK;
      c.font = `800 72px "Baloo 2", sans-serif`;
      c.fillText(countIn > 1.6 ? "3" : countIn > 0.8 ? "2" : "1", w / 2, hh * 0.42);
      c.font = `600 16px "Hind", sans-serif`;
      c.fillText("Swipe or tap left and right to change lane", w / 2, hh * 0.42 + 60);
    }
  };

  let sx = 0;
  let sy = 0;
  let swiped = false;
  const down = (e: PointerEvent) => {
    sx = e.clientX;
    sy = e.clientY;
    swiped = false;
  };
  const moveP = (e: PointerEvent) => {
    if (swiped || !(e.buttons || e.pointerType === "touch")) return;
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(e.clientY - sy)) {
      swiped = true;
      move(dx > 0 ? 1 : -1);
    }
  };
  const up = (e: PointerEvent) => {
    if (swiped) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    move(e.clientX - r.left < r.width / 2 ? -1 : 1);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") move(-1);
    if (e.key === "ArrowRight") move(1);
  };

  return {
    banner: false,
    render() {
      els.clock = h("b", { class: "big" }, o.endless ? "0" : "11:40");
      els.count = h("b", { class: "big" }, o.endless ? "3 ♥" : `0/${total}`);
      els.next = h("div", { class: "muted", style: { fontSize: "13.5px", minHeight: "20px" } }, "");
      return h(
        "div",
        { class: "screen play" },
        h(
          "div",
          { class: "hud" },
          h("button", { class: "icon-btn", "aria-label": "Pause", html: icon.pause, onclick: () => o.onBack() }),
          h("div", { class: "grow" }, h("div", { class: "eyebrow" }, o.eyebrow), h("div", { class: "big" }, o.title)),
        ),
        h(
          "div",
          { class: "row", style: { marginTop: "8px" } },
          h("div", { class: "card grow", style: { padding: "8px 12px" } }, h("div", { class: "muted", style: { fontSize: "12.5px" } }, o.endless ? "Lunches" : "Clock"), els.clock),
          o.endless ? null : h("div", { class: "card grow", style: { padding: "8px 12px" } }, h("div", { class: "muted", style: { fontSize: "12.5px" } }, "Lunch bell"), h("b", { class: "big", style: { color: "var(--chili)" } }, "12:30")),
          h("div", { class: "card grow", style: { padding: "8px 12px" } }, h("div", { class: "muted", style: { fontSize: "12.5px" } }, o.endless ? "Lives" : "Delivered"), els.count),
        ),
        h("div", { style: { marginTop: "6px" } }, els.next),
        h("div", { class: "stage", style: { margin: "6px 0 0" }, onpointerdown: down, onpointermove: moveP, onpointerup: up }, h("canvas", { "aria-label": "The road" })),
      );
    },
    mounted(root) {
      stage = new Stage(root.querySelector("canvas")!, () => draw());
      loop = new Loop(step);
      window.addEventListener("keydown", key);
      keepAwake(true);
      hud();
      loop.start();
      (window as unknown as { __road: unknown }).__road = {
        state: () => ({ d, lane, delivered, total, hits, minutes: minutes(), ended, laps }),
        // autopilot for tests and store screenshots: head for the next office's kerb, avoid obstacles
        auto: (on = true) => {
          if (!on) return;
          const tick = () => {
            if (ended) return;
            const ahead = events.filter((e) => !e.done && !e.hit && e.at > d && e.at < d + 35).sort((a, b) => a.at - b.at);
            const officeAhead = ahead.find((e) => e.kind === "office");
            const danger = (l: number) => ahead.some((e) => e.kind !== "office" && e.lane === l && e.at < d + 14);
            let want = officeAhead ? officeAhead.lane : 1;
            if (danger(want)) want = [0, 1, 2].filter((l) => !danger(l)).sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane))[0] ?? lane;
            if (want !== lane && !danger(lane + Math.sign(want - lane))) move(Math.sign(want - lane));
            else if (danger(lane)) {
              const alt = [lane - 1, lane + 1].find((l) => l >= 0 && l <= 2 && !danger(l));
              if (alt !== undefined) move(alt - lane);
            }
            setTimeout(tick, 60);
          };
          tick();
        },
      };
    },
    leave() {
      loop?.stop();
      stage?.dispose();
      window.removeEventListener("keydown", key);
    },
    back: () => o.onBack(),
  };
}

export function deliveryScreen(r: Run): Screen {
  // Only the Churchgate lunches that were actually picked up today
  const got: Record<number, number> = {};
  for (const home of r.plan.pickup.homes)
    if (r.result.pickup.stops.includes(home.node)) for (const t of home.tiffins) if (t[0] === "C") got[Number(t.slice(1))] = (got[Number(t.slice(1))] || 0) + 1;
  const events = r.plan.delivery.events
    .filter((e) => e.kind !== "office" || got[e.office!.num])
    .map((e) => (e.kind === "office" ? { ...e, office: { ...e.office!, boxes: got[e.office!.num] } } : e));
  return runnerScreen({
    delivery: r.plan.delivery,
    events,
    endless: false,
    title: "Deliver the lunches",
    eyebrow: "Fort, Churchgate",
    onBack: () => confirmLeave(),
    onEnd: (x) => {
      r.result.delivery = { delivered: x.delivered, total: x.total, hits: x.hits, last_minute: x.lastMinute, late: x.late };
      void finishDay();
    },
  });
}

export async function startRush(): Promise<void> {
  try {
    const dv = await core<Delivery>("rush_plan", { seed: Date.now() % 100000 });
    go(
      runnerScreen({
        delivery: dv,
        events: dv.events,
        endless: true,
        title: "Rush Hour",
        eyebrow: "Endless lunchtime",
        onBack: () => {
          void sheet(h("div", { class: "col" }, h("h2", {}, "End this run?")), [
            { label: "Keep riding", value: "stay", kind: "primary" },
            { label: "End the run", value: "end" },
          ]).then((v) => v === "end" && go(playMoreScreen()));
          return true;
        },
        onEnd: async (x) => {
          const res = await core<{ best: number; newBest: boolean }>("rush_end", { score: x.delivered });
          await sheet(
            h("div", { class: "col" }, h("span", { class: "eyebrow" }, "Rush Hour"), h("h1", {}, `${x.delivered} lunches`), h("p", { class: "muted" }, res.newBest ? "A new best!" : `Your best is ${res.best}.`)),
            [{ label: "Done", value: "ok", kind: "primary" }],
          );
          go(playMoreScreen());
        },
      }),
    );
  } catch (e) {
    toast(String((e as Error).message || e));
  }
}

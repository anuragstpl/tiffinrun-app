// Phase 3, the local train south: at each station, pass the right crate to the team on the
// platform. Tap "Hand off" while the marker is in the green.
import { Loop, Stage, rr } from "../kit/loop";
import { sfx, vibrate } from "../kit/sound";
import { go, h, type Screen } from "../kit/ui";
import { icon } from "../icons";
import { confirmLeave, type Run } from "./day";
import { deliveryScreen } from "./delivery";

const TEAM: Record<string, string> = { Bandra: "Arif's team", Dadar: "Salim's team", "Grant Road": "Meena's cousins" };

export function trainScreen(r: Run): Screen {
  const plan = r.plan;
  const stations = plan.train.stations;
  // only crates that actually carry boxes from today's pickup
  const carried = new Set(plan.pickup.homes.filter((x) => r.result.pickup.stops.includes(x.node)).flatMap((x) => x.tiffins));
  const handoffs = plan.train.handoffs.filter((hf) => {
    const [code, range] = hf.crate_label.split(" ");
    const [lo, hi] = range.split("–").map(Number);
    return [...carried].some((t) => t[0] === code && Number(t.slice(1)) >= lo && Number(t.slice(1)) <= hi);
  });
  let at = 0; // station index (float while moving)
  let target = 0;
  let hIdx = 0; // next handoff
  let phase: "moving" | "handoff" | "arrived" = "moving";
  let mark = 0;
  let dir = 1;
  let wait = 0;
  let scroll = 0;
  let good = 0;
  let ok = 0;
  let miss = 0;
  let feedback = "";
  let feedbackT = 0;
  let stage: Stage;
  let loop: Loop;
  const els: Record<string, HTMLElement> = {};

  const nextStop = () => {
    // the next station that has a handoff, else Churchgate
    const want = hIdx < handoffs.length ? stations.indexOf(handoffs[hIdx].station) : stations.length - 1;
    target = Math.max(target, want);
    phase = "moving";
    els.panel.style.visibility = "hidden";
  };

  const showHandoff = () => {
    const hf = handoffs[hIdx];
    phase = "handoff";
    mark = 0;
    dir = 1;
    wait = 6.5;
    els.panel.style.visibility = "visible";
    els.who.textContent = `${hf.station} · ${TEAM[hf.station] || "the next team"}`;
    els.what.textContent = `Hand over crate ${hf.crate_label}`;
    els.zone.style.left = `${(hf.zone - hf.half) * 100}%`;
    els.zone.style.width = `${hf.half * 200}%`;
    sfx.bell();
  };

  const strip = () => {
    els.strip.replaceChildren(
      ...stations.map((s, k) => {
        const cls = k < Math.round(at) ? "done" : k === Math.round(at) ? "now" : "";
        return h("div", { class: `s ${cls}` }, s === "Grant Road" ? "Grant Rd" : s);
      }),
    );
  };

  const handOff = () => {
    if (phase !== "handoff") return;
    const hf = handoffs[hIdx];
    const d = Math.abs(mark - hf.zone);
    if (d <= hf.half * 0.5) {
      good++;
      feedback = "Perfect handoff!";
      sfx.great();
    } else if (d <= hf.half) {
      ok++;
      feedback = "Caught it";
      sfx.good();
    } else {
      miss++;
      feedback = "Missed! The crate rides on";
      sfx.bad();
      vibrate(40);
    }
    feedbackT = 1.4;
    hIdx++;
    if (hIdx < handoffs.length && handoffs[hIdx].station === hf.station) {
      phase = "arrived";
      setTimeout(showHandoff, 500);
    } else nextStop();
  };

  const draw = () => {
    const c = stage.ctx;
    const w = stage.w;
    const hh = stage.h;
    c.clearRect(0, 0, w, hh);
    // coach interior
    c.fillStyle = "#DDE6E4";
    c.fillRect(0, 0, w, hh);
    // windows with scenery
    const winY = hh * 0.12;
    const winH = hh * 0.34;
    for (let k = 0; k < 2; k++) {
      const x = 16 + k * (w / 2);
      const ww = w / 2 - 32;
      c.save();
      rr(c, x, winY, ww, winH, 12);
      c.clip();
      c.fillStyle = "#BFE0EF";
      c.fillRect(x, winY, ww, winH);
      // buildings scrolling
      for (let b = -1; b < 8; b++) {
        const bx = x + ((b * 54 - (scroll % 54)) % (ww + 60));
        const bh = 30 + ((b * 37 + Math.floor(scroll / 54) * 13) % 50);
        c.fillStyle = b % 2 ? "#8FA6B8" : "#A9B9C6";
        c.fillRect(bx, winY + winH - bh, 40, bh);
      }
      c.fillStyle = "#6E7F8E";
      c.fillRect(x, winY + winH - 8, ww, 8);
      c.restore();
      c.strokeStyle = "#1D2440";
      c.lineWidth = 4;
      rr(c, x, winY, ww, winH, 12);
      c.stroke();
    }
    // handrail and grab handles
    c.strokeStyle = "#9AA6A4";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(0, winY - 6);
    c.lineTo(w, winY - 6);
    c.stroke();
    // floor and crates
    c.fillStyle = "#B8C2BF";
    c.fillRect(0, hh * 0.72, w, hh * 0.28);
    const crates = plan.sort.crates;
    crates.forEach((cr, k) => {
      const gone = handoffs.slice(0, hIdx).some((hf) => hf.crate_label === cr.label);
      if (gone) return;
      const cw = Math.min(70, (w - 40) / crates.length - 8);
      const x = 20 + k * (cw + 8);
      const y = hh * 0.72 - 34;
      c.fillStyle = "#C23B27";
      rr(c, x, y, cw, 40, 6);
      c.fill();
      c.fillStyle = "#fff";
      c.font = `700 12px "Hind", sans-serif`;
      c.textAlign = "center";
      c.fillText(cr.label, x + cw / 2, y + 24);
    });
    // station sign when stopped
    if (phase !== "moving") {
      const name = stations[Math.round(at)];
      c.fillStyle = "#F2C14E";
      rr(c, w / 2 - 80, hh * 0.52, 160, 40, 8);
      c.fill();
      c.strokeStyle = "#1D2440";
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = "#1D2440";
      c.font = `800 20px "Baloo 2", sans-serif`;
      c.textBaseline = "middle";
      c.fillText(name.toUpperCase(), w / 2, hh * 0.52 + 21);
    }
    if (feedbackT > 0) {
      c.globalAlpha = Math.min(1, feedbackT);
      c.fillStyle = "#1D2440";
      rr(c, w / 2 - 110, hh * 0.04, 220, 34, 17);
      c.fill();
      c.fillStyle = "#fff";
      c.font = `700 15px "Hind", sans-serif`;
      c.textBaseline = "middle";
      c.fillText(feedback, w / 2, hh * 0.04 + 18);
      c.globalAlpha = 1;
    }
  };

  const step = (dt: number) => {
    feedbackT = Math.max(0, feedbackT - dt);
    if (phase === "moving") {
      scroll += dt * 260;
      at = Math.min(target, at + dt / 1.1);
      if (Math.abs(at - target) < 1e-6) {
        at = target;
        strip();
        if (hIdx < handoffs.length && stations[target] === handoffs[hIdx].station) {
          phase = "arrived";
          setTimeout(showHandoff, 350);
        } else if (target >= stations.length - 1) {
          phase = "arrived";
          r.result.train = { good, ok, miss };
          sfx.whistle();
          setTimeout(() => {
            loop.stop();
            go(deliveryScreen(r));
          }, 900);
        } else nextStop();
      } else if (Math.floor(at) !== Math.floor(at - dt / 1.1)) strip();
    } else if (phase === "handoff") {
      const hf = handoffs[hIdx];
      mark += dir * dt * hf.speed;
      if (mark >= 1) {
        mark = 1;
        dir = -1;
      } else if (mark <= 0) {
        mark = 0;
        dir = 1;
      }
      els.mark.style.left = `${mark * 100}%`;
      wait -= dt;
      (els.leave as HTMLElement).style.width = `${Math.max(0, (wait / 6.5) * 100)}%`;
      if (wait <= 0) {
        mark = 5; // far outside: a miss
        handOff();
      }
    }
    draw();
  };

  return {
    banner: false,
    render() {
      els.strip = h("div", { class: "strip" });
      els.zone = h("div", { class: "zone" }, h("i"));
      els.mark = h("div", { class: "mark" });
      els.who = h("h3", {}, "");
      els.what = h("p", { class: "muted" }, "");
      els.leave = h("i", { style: { background: "var(--chili)" } });
      els.panel = h(
        "div",
        { class: "card", style: { visibility: "hidden" } },
        els.who,
        els.what,
        h("div", { class: "meter", style: { margin: "10px 0" } }, els.zone, els.mark),
        h("div", { class: "row" }, h("span", { class: "muted", style: { fontSize: "12.5px" } }, "Train leaves"), h("div", { class: "timebar grow" }, els.leave)),
        h("button", { class: "btn primary wide", id: "btn-handoff", style: { marginTop: "10px" }, onpointerdown: (e: Event) => (e.preventDefault(), handOff()) }, "Hand off"),
      );
      return h(
        "div",
        { class: "screen play" },
        h(
          "div",
          { class: "hud" },
          h("button", { class: "icon-btn", "aria-label": "Pause", html: icon.pause, onclick: () => confirmLeave() }),
          h("div", { class: "grow" }, h("div", { class: "eyebrow" }, "Western line · 10:05"), h("div", { class: "big" }, "Ride to Churchgate")),
          h("span", { class: "pill" }, `${handoffs.length} handoff${handoffs.length === 1 ? "" : "s"}`),
        ),
        h("div", { style: { margin: "10px 0 0" } }, els.strip),
        h("div", { class: "stage", style: { background: "#DDE6E4", flex: "1" } }, h("canvas", { "aria-label": "Inside the train" })),
        els.panel,
      );
    },
    mounted(root) {
      stage = new Stage(root.querySelector("canvas")!, () => draw());
      loop = new Loop(step);
      strip();
      nextStop();
      loop.start();
      (window as unknown as { __train: unknown }).__train = {
        state: () => ({ phase, at, hIdx, total: handoffs.length, good, ok, miss }),
        perfect: () => {
          if (phase !== "handoff") return false;
          mark = handoffs[hIdx].zone;
          handOff();
          return true;
        },
      };
    },
    leave() {
      loop?.stop();
      stage?.dispose();
    },
    back: () => confirmLeave(),
  };
}

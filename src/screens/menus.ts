// Title, the city hub, Play more (daily challenge and Rush Hour), crew, recipe book, notes
// album and settings.
import heroSvg from "../hero.svg.txt?raw";
import { core } from "../kit/core";
import { rewardedReady, showRewarded } from "../kit/native";
import { isMuted, setMuted, sfx } from "../kit/sound";
import { go, h, sheet, svg, toast, type Screen } from "../kit/ui";
import { icon } from "../icons";
import type { HubState, Upgrade } from "../types";
import { today } from "../types";
import { startDay } from "./day";
import { startRush } from "./delivery";

export let hub: HubState | null = null;

export async function refresh(): Promise<HubState> {
  hub = await core<HubState>("state", { date: today() });
  return hub;
}

function topBar(title: string, onBack: () => void, right?: HTMLElement): HTMLElement {
  return h(
    "div",
    { class: "row", style: { marginBottom: "12px" } },
    h("button", { class: "icon-btn", "aria-label": "Back", html: icon.back, onclick: () => (sfx.tap(), onBack()) }),
    h("h2", { class: "grow" }, title),
    right || null,
  );
}

function money(n: number): HTMLElement {
  return h("span", { class: "pill", "aria-label": `${n} rupees in tips` }, `₹${n.toLocaleString("en-IN")}`);
}

// Dabbawalas work Monday to Saturday; Day 1 is a Monday.
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function weekday(day: number): string {
  return WEEK[(Math.max(1, day) - 1) % 6];
}

// ---- Title -----------------------------------------------------------------------------

export function titleScreen(): Screen {
  let root: HTMLElement;
  const s: Screen = {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    async mounted() {
      const st = hub || (await refresh().catch(() => null));
      const day = st?.day ?? 1;
      root.append(
        h(
          "div",
          { class: "row" },
          h("span", { class: "pill", html: `${icon.clock} Day ${day}` }),
          h("div", { class: "grow" }),
          h("button", { class: "icon-btn", "aria-label": "Settings", html: icon.gear, onclick: () => go(settingsScreen()) }),
        ),
        h("div", { class: "title-art" }, svg(heroSvg)),
        h("h1", { class: "big-title", html: "Tiffin <em>Run</em>" }),
        h("p", { class: "muted", style: { fontSize: "17px", marginTop: "6px" } }, "Lunch on time, every time. Run a Mumbai dabbawala crew from home kitchens to office desks."),
        h("div", { class: "spacer" }),
        h(
          "div",
          { class: "col" },
          h("button", { class: "btn primary wide", id: "btn-continue", html: `${icon.play} ${day === 1 && !st?.delivered ? "Start · Day 1" : `Continue · Day ${day}`}`, onclick: () => (sfx.tap(), go(hubScreen())) }),
          h(
            "div",
            { class: "row" },
            h("button", { class: "btn grow", onclick: () => go(playMoreScreen()) }, "Daily challenge"),
            st?.rushUnlocked
              ? h("button", { class: "btn grow", onclick: () => startRush() }, "Rush Hour")
              : h("button", { class: "btn ghost grow", html: `${icon.lock} Rush Hour`, onclick: () => go(playMoreScreen()) }),
          ),
        ),
      );
    },
    back: () => false,
  };
  return s;
}

// ---- Hub -------------------------------------------------------------------------------

export function hubScreen(): Screen {
  let root: HTMLElement;
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    async mounted() {
      const st = await refresh();
      const open = st.stations.filter((x) => x.open && x.code).length;
      root.append(
        topBar("Your city", () => go(titleScreen()), money(st.money)),
        h("div", { class: "eyebrow" }, `Day ${st.day} · ${weekday(st.day)}`),
        h(
          "div",
          { class: "card", style: { marginTop: "10px" } },
          h("div", { class: "row" }, h("h3", { class: "grow" }, "Western line"), h("span", { class: "muted", style: { fontSize: "14px" } }, `${open} of 4 drop-off stations`)),
          h(
            "div",
            { class: "line", style: { marginTop: "6px" } },
            st.stations.map((x) =>
              h(
                "div",
                { class: `stn ${x.open ? "" : "off"}` },
                h("div", {}, h("b", {}, x.name), h("div", { class: "muted", style: { fontSize: "13px" } }, x.note)),
                x.code ? h("span", { class: `chip ${x.open ? x.code.toLowerCase() : ""}` }, x.code) : null,
              ),
            ),
          ),
        ),
        st.monsoon
          ? h(
              "div",
              { class: "event", style: { marginTop: "12px" } },
              h("div", { html: icon.rain }),
              h("div", {}, h("h3", {}, "Monsoon Monday"), h("p", { style: { fontSize: "14.5px", opacity: "0.9" } }, "Puddles on every lane and a slower ride. Rain covers help.")),
            )
          : "",
        h(
          "div",
          { class: "tiles", style: { marginTop: "12px" } },
          h("button", { class: "tile", onclick: () => go(crewScreen()) }, h("b", {}, "Crew"), h("span", {}, st.fourthRider ? "4 riders" : "3 riders")),
          h("button", { class: "tile", onclick: () => go(recipesScreen()) }, h("b", {}, "Recipes"), h("span", {}, `${st.recipesFound} of ${st.recipesTotal}`)),
          h("button", { class: "tile", onclick: () => go(notesScreen()) }, h("b", {}, "Notes"), h("span", {}, `${st.notesFound} of ${st.notesTotal}`)),
        ),
        h("div", { class: "spacer" }),
        h("button", { class: "btn primary wide", id: "btn-start-day", onclick: () => (sfx.tap(), startDay("story")) }, `Start Day ${st.day}`),
      );
    },
    back: () => (go(titleScreen()), true),
  };
}

// ---- Play more -------------------------------------------------------------------------

export function playMoreScreen(): Screen {
  let root: HTMLElement;
  const draw = async () => {
    const st = await refresh();
    const d = st.daily!;
    const now = new Date();
    const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const left = Math.max(0, mid.getTime() - now.getTime());
    const hrs = Math.floor(left / 3600000);
    const mins = Math.floor((left % 3600000) / 60000);
    const extra = h("button", {
      class: "btn reward wide",
      html: `${icon.ad} Watch an ad for one more try`,
      onclick: async () => {
        if (!rewardedReady()) return toast("No ad is ready yet. Try again in a moment.");
        if (await showRewarded()) {
          await core("daily_extra", { date: today() });
          sfx.good();
          toast("One more try unlocked");
          rebuild();
        }
      },
    });
    root.replaceChildren(
      topBar("Play more", () => go(titleScreen())),
      h(
        "div",
        { class: "card", style: { borderColor: "var(--marigold)", borderWidth: "2px" } },
        h("div", { class: "row" }, h("span", { class: "eyebrow grow", style: { color: "var(--chili)" } }, "Daily challenge"), h("span", { class: "muted", style: { fontSize: "13px" } }, `New in ${hrs}h ${mins}m`)),
        h("h2", { style: { margin: "6px 0 4px" } }, d.name),
        h("p", { class: "muted" }, `${d.blurb} One day, the same for every player.`),
        h(
          "div",
          { class: "row", style: { margin: "10px 0" } },
          h("span", { class: "chip" }, d.triesLeft > 0 ? `${d.triesLeft} ${d.triesLeft === 1 ? "try" : "tries"} left` : "No tries left"),
          d.best ? h("span", { class: "chip" }, `Best today ₹${d.best}`) : null,
        ),
        d.triesLeft > 0
          ? h("button", { class: "btn primary wide", id: "btn-daily", onclick: () => startDay("daily") }, "Play today's challenge")
          : d.canExtra
            ? extra
            : h("p", { class: "muted" }, "Come back tomorrow for a new challenge."),
      ),
      h(
        "div",
        { class: "card", style: { marginTop: "12px" } },
        h("div", { class: "row" }, h("h2", { class: "grow" }, "Rush Hour"), st.rushUnlocked ? null : h("span", { class: "chip", html: `${icon.lock} After Day ${st.rushUnlockDay}` })),
        h("p", { class: "muted", style: { margin: "6px 0 10px" } }, "Endless lunchtime on the delivery bike. Offices keep coming faster until three bumps end the run."),
        st.rushUnlocked
          ? h("div", { class: "col" }, h("div", { class: "row" }, h("span", { class: "chip" }, `Best: ${st.rushBest} lunches`)), h("button", { class: "btn wide", onclick: () => startRush() }, "Ride Rush Hour"))
          : h("div", { class: "timebar" }, h("i", { style: { width: `${Math.min(100, ((st.day - 1) / st.rushUnlockDay) * 100)}%` } })),
      ),
    );
  };
  const rebuild = () => void draw();
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    mounted: rebuild,
    back: () => (go(titleScreen()), true),
  };
}

// ---- Crew ------------------------------------------------------------------------------

const AVATAR: Record<string, string> = { raju: "#1F7A72", salim: "#F2A81D", meena: "#5B4BA8", cycle: "#C23B27", crates: "#5E6478", covers: "#2B4A7A" };

export function crewScreen(): Screen {
  let root: HTMLElement;
  const row = (u: Upgrade, st: HubState) =>
    h(
      "div",
      { class: "item" },
      h("div", { class: "avatar", style: { background: AVATAR[u.id] } }, u.name[0]),
      h(
        "div",
        { class: "grow" },
        h("div", { class: "row", style: { gap: "6px" } }, h("b", { style: { fontFamily: "var(--head)", fontSize: "17px" } }, u.name), h("span", { class: "muted", style: { fontSize: "13px" } }, `Lv ${u.level}`)),
        h("div", { class: "muted", style: { fontSize: "13.5px" } }, u.perk),
        h("div", { class: "dots" }, Array.from({ length: u.max }, (_, i) => h("i", { class: i < u.level ? "on" : "" }))),
      ),
      u.cost === null
        ? h("span", { class: "chip c" }, "Max")
        : h(
            "button",
            {
              class: "btn",
              style: { minHeight: "44px", padding: "0 12px" },
              disabled: st.money < u.cost ? true : undefined,
              onclick: async () => {
                try {
                  hub = await core<HubState>("upgrade", { id: u.id });
                  sfx.coin();
                  draw();
                } catch (e) {
                  toast(String((e as Error).message || e));
                }
              },
            },
            `₹${u.cost}`,
          ),
    );
  const draw = async () => {
    const st = hub || (await refresh());
    root.replaceChildren(
      topBar("Crew and gear", () => go(hubScreen()), money(st.money)),
      h("h3", { style: { margin: "4px 0 8px" } }, "Your dabbawalas"),
      h("div", { class: "list" }, st.crew.map((u) => row(u, st))),
      h("p", { class: "muted", style: { fontSize: "14px", margin: "8px 0 14px" } }, st.fourthRider ? "Arif joined on Day 8 and takes the Bandra boxes." : "A fourth rider joins on Day 8, with Bandra."),
      h("h3", { style: { marginBottom: "8px" } }, "Gear"),
      h("div", { class: "list" }, st.gear.map((u) => row(u, st))),
    );
  };
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    mounted: () => void draw(),
    back: () => (go(hubScreen()), true),
  };
}

// ---- Recipe book -----------------------------------------------------------------------

interface Recipe {
  id: number;
  found: boolean;
  name: string;
  text: string;
}

export function recipesScreen(): Screen {
  let root: HTMLElement;
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    async mounted() {
      const list = await core<Recipe[]>("recipes");
      const found = list.filter((r) => r.found);
      const latest = found[found.length - 1];
      root.append(
        topBar("Recipe book", () => go(hubScreen()), h("span", { class: "pill" }, `${found.length} of ${list.length}`)),
        latest
          ? h(
              "div",
              { class: "card sand", style: { marginBottom: "12px" } },
              h("div", { class: "row" }, h("div", { html: icon.bowl, style: { color: "var(--chili)" } }), h("span", { class: "eyebrow" }, "Latest find")),
              h("h2", { style: { margin: "6px 0" } }, latest.name),
              h("p", {}, latest.text),
            )
          : h("p", { class: "muted", style: { marginBottom: "12px" } }, "Recipes come from families on good days. Deliver on time to find the first one."),
        h(
          "div",
          { class: "grid3" },
          list.map((r) =>
            h(
              "button",
              {
                class: `dish ${r.found ? "" : "locked"}`,
                onclick: () => r.found && sheet(h("div", { class: "col" }, h("h2", {}, r.name), h("p", {}, r.text)), [{ label: "Close", value: "x" }]),
              },
              h("div", { html: r.found ? icon.bowl : icon.lock, style: { color: r.found ? "var(--chili)" : "var(--muted)" } }),
              r.found ? r.name : "Not found yet",
            ),
          ),
        ),
      );
    },
    back: () => (go(hubScreen()), true),
  };
}

// ---- Notes album -----------------------------------------------------------------------

interface NoteRow {
  id: number;
  found: boolean;
  from: string;
  text: string;
}

export function notesScreen(): Screen {
  let root: HTMLElement;
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    async mounted() {
      const list = await core<NoteRow[]>("notes");
      const n = list.filter((x) => x.found).length;
      root.append(
        topBar("Notes", () => go(hubScreen()), h("span", { class: "pill" }, `${n} of ${list.length}`)),
        h("p", { class: "muted", style: { marginBottom: "12px" } }, "Families tuck notes into the tiffins. You find one on every good day."),
        h(
          "div",
          { class: "list" },
          list.map((x) =>
            x.found
              ? h("div", { class: "note-row" }, `“${x.text}”`, h("div", { class: "who" }, `— ${x.from}`))
              : h("div", { class: "note-row locked" }, `Note ${x.id + 1} · not found yet`),
          ),
        ),
      );
    },
    back: () => (go(hubScreen()), true),
  };
}

// ---- Settings --------------------------------------------------------------------------

export function settingsScreen(): Screen {
  let root: HTMLElement;
  const draw = () => {
    const t = h("button", { class: `toggle ${isMuted() ? "" : "on"}`, "aria-label": "Sound", onclick: () => (setMuted(!isMuted()), draw(), sfx.tap()) });
    root.replaceChildren(
      topBar("Settings", () => go(titleScreen())),
      h("div", { class: "switch" }, h("span", {}, "Sound effects"), t),
      h(
        "div",
        { class: "switch" },
        h("span", {}, "Start over from Day 1"),
        h(
          "button",
          {
            class: "btn",
            style: { minHeight: "40px" },
            onclick: async () => {
              const ok = await sheet(h("div", { class: "col" }, h("h2", {}, "Start over?"), h("p", {}, "Your days, tips, crew, notes and recipes will be cleared. This can't be undone.")), [
                { label: "Start over", value: "yes", kind: "primary" },
                { label: "Keep my progress", value: "no" },
              ]);
              if (ok === "yes") {
                hub = await core<HubState>("reset");
                toast("Progress cleared");
              }
            },
          },
          "Start over",
        ),
      ),
      h(
        "div",
        { class: "card sand", style: { marginTop: "16px" } },
        h("h3", {}, "About"),
        h("p", { class: "muted", style: { marginTop: "6px", fontSize: "14.5px" } }, "Tiffin Run is a game about Mumbai's dabbawalas, who carry home-cooked lunches from kitchens to office desks every working day. The game is free and shows ads from Google AdMob."),
        h("p", { class: "muted", style: { marginTop: "8px", fontSize: "14.5px" } }, "Privacy policy: anuragstpl.github.io/tiffinrun/privacy"),
      ),
    );
  };
  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      return root;
    },
    mounted: draw,
    back: () => (go(titleScreen()), true),
  };
}

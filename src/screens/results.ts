// After the day: results (tips, a note, a recipe), or a complaint after three mistakes.
import { core } from "../kit/core";
import { rewardedReady, showRewarded } from "../kit/native";
import { askIfDue, noteGoodMoment } from "../kit/review";
import { sfx } from "../kit/sound";
import { go, h, toast, type Screen } from "../kit/ui";
import { icon } from "../icons";
import type { Found, Plan, Results } from "../types";
import { refresh, hubScreen, playMoreScreen, weekday } from "./menus";
import { startDay } from "./day";

function stat(value: string | number, label: string): HTMLElement {
  return h("div", { class: "stat" }, h("b", {}, String(value)), h("span", {}, label));
}

export function noteScreen(n: Found, back: () => void): Screen {
  return {
    banner: true,
    render() {
      return h(
        "div",
        { class: "screen" },
        h("div", { class: "row" }, h("span", { class: "eyebrow grow" }, `Note ${n.found} of ${n.total}`), h("button", { class: "icon-btn", "aria-label": "Close", html: icon.back, onclick: back })),
        h("div", { class: "spacer" }),
        h("div", { class: "paper-note pop" }, `“${n.text}”`, h("div", { class: "from" }, `— ${n.from}`)),
        h("p", { class: "muted", style: { textAlign: "center", marginTop: "22px" } }, "Found tucked inside a tiffin today."),
        h("div", { class: "spacer" }),
        h("button", { class: "btn primary wide", onclick: () => (sfx.soft(), back()) }, "Keep it in the album"),
      );
    },
    back: () => (back(), true),
  };
}

export function resultsScreen(res: Results, plan: Plan): Screen {
  let root: HTMLElement;
  let tips = res.tips;

  const story = () => {
    const self = () => go(resultsScreen({ ...res, tips }, plan));
    const tipsEl = h("b", {}, `₹${tips}`);
    const doubleBtn = res.canDouble
      ? h("button", {
          class: "btn reward wide",
          id: "btn-double",
          html: `${icon.ad} Watch an ad: double to ₹${tips * 2}`,
          onclick: async () => {
            if (!rewardedReady()) return toast("No ad is ready yet. Try again in a moment.");
            if (await showRewarded()) {
              try {
                const r = await core<{ tips: number }>("double_tips");
                tips = r.tips;
                res.canDouble = false;
                tipsEl.textContent = `₹${tips}`;
                tipsEl.classList.add("pop");
                doubleBtn?.remove();
                sfx.coin();
              } catch (e) {
                toast(String((e as Error).message || e));
              }
            }
          },
        })
      : null;
    return [
      h("div", { class: "eyebrow" }, `Day ${res.day} · ${plan.title === "Monsoon Monday" ? "Monsoon Monday" : weekday(res.day)}`),
      h("h1", { style: { marginTop: "4px" } }, res.onTime ? "Lunch was on time" : "Lunch was a little late"),
      h("p", { class: "muted", style: { marginTop: "2px" } }, `Last box ${res.lastBox}${res.mistakes ? ` · ${res.mistakes} mistake${res.mistakes === 1 ? "" : "s"}` : " · not one mistake"}`),
      h(
        "div",
        { class: "stats", style: { marginTop: "12px" } },
        stat(`${res.collected}/${res.tiffins}`, "tiffins"),
        stat(res.sortedRight, "sorted right"),
        stat(res.handoffs ? `${res.handoffsGood}/${res.handoffs}` : "—", "handoffs"),
        stat(`${res.delivered}/${res.boxes}`, "delivered"),
        stat(res.bestStreak, "best streak"),
        stat(res.hits, "bumps"),
      ),
      h("div", { class: "card", style: { marginTop: "12px" } }, h("div", { class: "tips" }, h("div", {}, h("h3", {}, "Tips earned"), h("span", { class: "muted", style: { fontSize: "13.5px" } }, "Spend them on your crew and gear")), tipsEl), doubleBtn ? h("div", { style: { marginTop: "10px" } }, doubleBtn) : null),
      res.note
        ? h(
            "button",
            { class: "notecard", style: { marginTop: "10px" }, onclick: () => go(noteScreen(res.note!, self)) },
            h("div", { html: icon.note, style: { color: "var(--marigold)" } }),
            h("div", { class: "grow" }, h("b", {}, "A note was tucked inside"), h("div", { class: "muted", style: { fontSize: "13.5px" } }, `From ${res.note.from} · open it`)),
          )
        : null,
      res.recipe
        ? h(
            "div",
            { class: "notecard", style: { marginTop: "8px", borderLeftColor: "var(--chili)" } },
            h("div", { html: icon.bowl, style: { color: "var(--chili)" } }),
            h("div", { class: "grow" }, h("b", {}, `New recipe: ${res.recipe.name}`), h("div", { class: "muted", style: { fontSize: "13.5px" } }, res.recipe.text)),
          )
        : null,
      h("div", { class: "spacer" }),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: () => go(hubScreen()) }, "City"), h("button", { class: "btn primary grow", id: "btn-next-day", onclick: () => (sfx.tap(), startDay("story")) }, `Next: Day ${res.nextDay}`)),
    ];
  };

  const complaint = () => {
    const forgive = h("button", {
      class: "btn reward wide",
      id: "btn-forgive",
      html: `${icon.ad} Watch an ad: the families forgive you`,
      onclick: async () => {
        if (!rewardedReady()) return toast("No ad is ready yet. Try again in a moment.");
        if (await showRewarded()) {
          try {
            const f = await core<{ tips: number; nextDay: number; note: Found | null; recipe: Found | null }>("forgive");
            sfx.good();
            go(resultsScreen({ ...res, complaint: false, onTime: false, tips: f.tips, canDouble: false, note: f.note, recipe: f.recipe, nextDay: f.nextDay }, plan));
          } catch (e) {
            toast(String((e as Error).message || e));
          }
        }
      },
    });
    return [
      h("div", { class: "eyebrow", style: { color: "var(--chili)" } }, `Day ${res.day} · ${res.mistakes} mistakes`),
      h("h1", { style: { marginTop: "4px" } }, "A complaint was filed"),
      h("p", { class: "muted", style: { marginTop: "4px" } }, "Three mistakes in one day and the families notice. The day doesn't count yet."),
      h(
        "div",
        { class: "card", style: { marginTop: "14px" } },
        res.mistakeList.map((m, k) => h("div", { class: "mistake" }, h("i", {}, String(k + 1)), h("span", {}, m))),
      ),
      h("div", { class: "spacer" }),
      h(
        "div",
        { class: "col" },
        forgive,
        h("button", { class: "btn primary wide", id: "btn-restart", onclick: () => startDay("story") }, `Restart Day ${res.day}`),
        h("button", { class: "btn wide", onclick: () => go(hubScreen()) }, "Back to the city"),
      ),
    ];
  };

  const daily = () => [
    h("div", { class: "eyebrow" }, "Daily challenge"),
    h("h1", { style: { marginTop: "4px" } }, plan.title),
    h("p", { class: "muted" }, res.complaint ? "Three mistakes: half the score counts." : res.onTime ? "Every lunch on time." : "A little late, but done."),
    h(
      "div",
      { class: "stats", style: { marginTop: "12px" } },
      stat(`₹${res.daily?.score ?? 0}`, "score"),
      stat(`₹${res.daily?.best ?? 0}`, "best today"),
      stat(res.mistakes, "mistakes"),
    ),
    res.daily?.newBest ? h("div", { class: "card sand", style: { marginTop: "12px" } }, h("h3", {}, "A new best for today!")) : null,
    h("div", { class: "spacer" }),
    h("button", { class: "btn primary wide", onclick: () => go(playMoreScreen()) }, "Done"),
  ];

  return {
    banner: true,
    render() {
      root = h("div", { class: "screen" });
      const parts = res.mode === "daily" ? daily() : res.complaint ? complaint() : story();
      root.append(...parts.filter(Boolean) as HTMLElement[]);
      return root;
    },
    mounted() {
      void refresh();
      if (res.mode === "story" && !res.complaint) {
        res.onTime ? sfx.great() : sfx.good();
        if (res.onTime) noteGoodMoment();
        askIfDue(5);
      } else if (res.complaint) sfx.bad();
    },
    back: () => (go(res.mode === "daily" ? playMoreScreen() : hubScreen()), true),
  };
}

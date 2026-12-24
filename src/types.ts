// Shapes of what the Rust core sends (crates/tiffinrun-core).

export interface NodeP {
  x: number;
  y: number;
}
export interface Home {
  node: number;
  family: string;
  tiffins: string[];
}
export interface Pickup {
  nodes: NodeP[];
  edges: [number, number][];
  depot: number;
  station: number;
  homes: Home[];
  pace: number;
  par: number;
}
export interface Crate {
  code: string;
  lo: number;
  hi: number;
  label: string;
}
export interface Handoff {
  station: string;
  crate_label: string;
  zone: number;
  half: number;
  speed: number;
}
export interface Office {
  num: number;
  name: string;
  boxes: number;
}
export interface RoadEvent {
  at: number;
  kind: "office" | "cow" | "auto" | "cart" | "puddle";
  lane: number;
  office: Office | null;
}
export interface Delivery {
  events: RoadEvent[];
  speed: number;
  accel: number;
  min_per_m: number;
  hit_cost: number;
  length: number;
}
export interface Plan {
  mode: "story" | "daily";
  day: number;
  seed: number;
  weather: string;
  title: string;
  subtitle: string;
  codes: string[];
  pickup: Pickup;
  sort: { crates: Crate[]; window: number };
  train: { stations: string[]; handoffs: Handoff[] };
  delivery: Delivery;
  goals: string[];
}
export interface RouteView {
  path: number[];
  minutes: number;
  legs: number[];
  ok: boolean;
  tiffins: number;
}
export interface Upgrade {
  id: string;
  name: string;
  role: string;
  level: number;
  max: number;
  cost: number | null;
  perk: string;
}
export interface Station {
  name: string;
  code: string | null;
  open: boolean;
  note: string;
}
export interface Daily {
  date: string;
  name: string;
  blurb: string;
  triesLeft: number;
  canExtra: boolean;
  best: number;
}
export interface HubState {
  day: number;
  money: number;
  monsoon: boolean;
  codes: string[];
  stations: Station[];
  notesFound: number;
  notesTotal: number;
  recipesFound: number;
  recipesTotal: number;
  bestStreak: number;
  daysOnTime: number;
  delivered: number;
  rushUnlocked: boolean;
  rushBest: number;
  rushUnlockDay: number;
  daily: Daily | null;
  fourthRider: boolean;
  crew: Upgrade[];
  gear: Upgrade[];
}
export interface Found {
  id: number;
  from?: string;
  name?: string;
  text: string;
  found: number;
  total: number;
}
export interface Results {
  mode: "story" | "daily";
  day: number;
  complaint: boolean;
  onTime: boolean;
  mistakes: number;
  mistakeList: string[];
  lastBox: string;
  tiffins: number;
  collected: number;
  sortedRight: number;
  bestStreak: number;
  handoffs: number;
  handoffsGood: number;
  delivered: number;
  boxes: number;
  hits: number;
  tips: number;
  possibleTips: number;
  canDouble: boolean;
  note: Found | null;
  recipe: Found | null;
  money: number;
  nextDay: number;
  daily: { score: number; best: number; newBest: boolean } | null;
}

/** What the four phases of a day report back. */
export interface DayResult {
  pickup: { stops: number[] };
  sort: { correct: number; wrong: number; missed: number; best_streak: number };
  train: { good: number; ok: number; miss: number };
  delivery: { delivered: number; total: number; hits: number; last_minute: number; late: number };
}

export const CODE_COLORS: Record<string, string> = {
  C: "#1F7A72",
  D: "#F2A81D",
  B: "#5B4BA8",
  G: "#C23B27",
};
export const CODE_STATIONS: Record<string, string> = {
  C: "Churchgate",
  D: "Dadar",
  B: "Bandra",
  G: "Grant Road",
};

export function clock(min: number): string {
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${h > 12 ? h - 12 : h}:${String(mm).padStart(2, "0")}`;
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

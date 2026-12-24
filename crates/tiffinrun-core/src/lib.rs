//! Tiffin Run core: the days, the rules and scoring, and the player's progress.
//!
//! The screens call [`Game::dispatch`] with a command name and JSON arguments:
//! - `state {date?}` – the city hub: day, money, crew and gear, album counts, daily challenge
//! - `start {mode: "story"|"daily", date?}` – generates the day's [`day::Plan`] and remembers it
//! - `route {stops}` – the ride through the tapped homes to the station, and its minutes
//! - `best_route` – a good order for all the homes (the rewarded hint)
//! - `finish {result}` – scores the day, awards tips, a note and a recipe, saves progress
//! - `forgive` – after a complaint, a rewarded ad lets the day count with half the tips
//! - `double_tips` – after a rewarded ad, doubles the last day's tips (once)
//! - `upgrade {id}`, `notes`, `recipes`, `daily_extra {date}`, `rush_end {score}`, `reset`

pub mod content;
pub mod day;
pub mod rng;

use day::{Mods, Plan};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub const COSTS: [u32; 3] = [300, 800, 1600];
pub const RUSH_UNLOCK_DAY: u32 = 30;

#[derive(Serialize, Deserialize, Clone, Default, Debug)]
#[serde(default)]
pub struct Save {
    pub version: u32,
    pub day: u32,
    pub money: u32,
    pub notes: Vec<u32>,
    pub recipes: Vec<u32>,
    pub raju: u8,
    pub salim: u8,
    pub meena: u8,
    pub cycle: u8,
    pub crates: u8,
    pub covers: u8,
    pub best_streak: u32,
    pub days_on_time: u32,
    pub delivered: u32,
    pub rush_best: u32,
    pub daily_date: String,
    pub daily_tries: u8,
    pub daily_bonus: u8,
    pub daily_best: u32,
    /// The last finished day, for doubling its tips or forgiving a complaint.
    pub last: Option<Last>,
}

#[derive(Serialize, Deserialize, Clone, Default, Debug)]
pub struct Last {
    pub mode: String,
    pub day: u32,
    pub tips: u32,
    pub doubled: bool,
    pub complaint: bool,
    pub forgiven: bool,
    pub mistakes: u32,
    pub perfect: bool,
    /// Tips the day earned before any complaint.
    pub possible: u32,
}

pub struct Game {
    pub save: Save,
    pub plan: Option<Plan>,
    dirty: bool,
}

#[derive(Deserialize, Default, Debug)]
#[serde(default)]
pub struct PickupResult {
    pub stops: Vec<usize>,
}

#[derive(Deserialize, Default, Debug)]
#[serde(default)]
pub struct SortResult {
    pub correct: u32,
    pub wrong: u32,
    pub missed: u32,
    pub best_streak: u32,
}

#[derive(Deserialize, Default, Debug)]
#[serde(default)]
pub struct TrainResult {
    pub good: u32,
    pub ok: u32,
    pub miss: u32,
}

#[derive(Deserialize, Default, Debug)]
#[serde(default)]
pub struct DeliveryResult {
    pub delivered: u32,
    pub total: u32,
    pub hits: u32,
    /// Clock time of the last box, in minutes after midnight.
    pub last_minute: f64,
    pub late: u32,
}

#[derive(Deserialize, Default, Debug)]
#[serde(default)]
pub struct DayResult {
    pub pickup: PickupResult,
    pub sort: SortResult,
    pub train: TrainResult,
    pub delivery: DeliveryResult,
}

fn arg_str<'a>(a: &'a Value, k: &str) -> &'a str {
    a.get(k).and_then(|v| v.as_str()).unwrap_or("")
}

pub fn clock(min: f64) -> String {
    let m = min.round().max(0.0) as u32;
    let (h, mm) = (m / 60, m % 60);
    let h12 = if h > 12 { h - 12 } else { h };
    format!("{h12}:{mm:02}")
}

impl Game {
    pub fn load(json: Option<&str>) -> Game {
        let mut save: Save = json.and_then(|j| serde_json::from_str(j).ok()).unwrap_or_default();
        if save.day == 0 {
            save.day = 1;
        }
        save.version = 1;
        Game { save, plan: None, dirty: false }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(&self.save).unwrap()
    }

    pub fn take_dirty(&mut self) -> bool {
        std::mem::take(&mut self.dirty)
    }

    fn mods(&self) -> Mods {
        let s = &self.save;
        Mods { cycle: s.cycle, crates: s.crates, covers: s.covers, raju: s.raju, salim: s.salim, meena: s.meena }
    }

    fn roll_daily(&mut self, date: &str) {
        if !date.is_empty() && self.save.daily_date != date {
            self.save.daily_date = date.to_string();
            self.save.daily_tries = 0;
            self.save.daily_bonus = 0;
            self.save.daily_best = 0;
            self.dirty = true;
        }
    }

    pub fn challenge_for(date: &str) -> &'static content::Challenge {
        let i = (rng::seed_of(date) % content::CHALLENGES.len() as u64) as usize;
        &content::CHALLENGES[i]
    }

    pub fn dispatch(&mut self, cmd: &str, a: &Value) -> Result<Value, String> {
        match cmd {
            "state" => {
                self.roll_daily(arg_str(a, "date"));
                Ok(self.state(arg_str(a, "date")))
            }
            "start" => {
                let mode = arg_str(a, "mode");
                let plan = if mode == "daily" {
                    let date = arg_str(a, "date");
                    if date.is_empty() {
                        return Err("No date for the daily challenge".into());
                    }
                    self.roll_daily(date);
                    if self.save.daily_tries >= 1 + self.save.daily_bonus {
                        return Err("No tries left today".into());
                    }
                    self.save.daily_tries += 1;
                    self.dirty = true;
                    let ch = Self::challenge_for(date);
                    // everyone gets the same day: the player's upgrades do not apply
                    let none = Mods { cycle: 0, crates: 0, covers: 0, raju: 0, salim: 0, meena: 0 };
                    day::generate("daily", 12, rng::seed_of(date), &none, Some(ch))
                } else {
                    let d = self.save.day;
                    day::generate("story", d, 7919 * d as u64 + 17, &self.mods(), None)
                };
                let v = serde_json::to_value(&plan).unwrap();
                self.plan = Some(plan);
                Ok(v)
            }
            "route" => {
                let p = self.plan.as_ref().ok_or("No day started")?;
                let stops: Vec<usize> = serde_json::from_value(a.get("stops").cloned().unwrap_or(json!([]))).map_err(|e| e.to_string())?;
                Ok(serde_json::to_value(day::route(&p.pickup, &stops)).unwrap())
            }
            "best_route" => {
                let p = &self.plan.as_ref().ok_or("No day started")?.pickup;
                let (d, _) = day::shortest(&p.nodes, &p.edges);
                let stops: Vec<usize> = p.homes.iter().map(|h| h.node).collect();
                let (tour, _) = day::good_tour(&d, p.depot, p.station, &stops);
                Ok(json!(tour))
            }
            "finish" => {
                let r: DayResult = serde_json::from_value(a.get("result").cloned().unwrap_or(json!({}))).map_err(|e| e.to_string())?;
                self.finish(r)
            }
            "forgive" => self.forgive(),
            "double_tips" => {
                let last = self.save.last.as_mut().ok_or("Nothing to double")?;
                if last.doubled || last.complaint && !last.forgiven || last.mode != "story" {
                    return Err("These tips cannot be doubled".into());
                }
                last.doubled = true;
                let extra = last.tips;
                last.tips *= 2;
                self.save.money += extra;
                self.dirty = true;
                Ok(json!({ "tips": self.save.last.as_ref().unwrap().tips, "money": self.save.money }))
            }
            "upgrade" => {
                let id = arg_str(a, "id");
                let s = &mut self.save;
                let lvl = match id {
                    "raju" => &mut s.raju,
                    "salim" => &mut s.salim,
                    "meena" => &mut s.meena,
                    "cycle" => &mut s.cycle,
                    "crates" => &mut s.crates,
                    "covers" => &mut s.covers,
                    _ => return Err("Unknown upgrade".into()),
                };
                if *lvl as usize >= COSTS.len() {
                    return Err("Already at the top level".into());
                }
                let cost = COSTS[*lvl as usize];
                if s.money < cost {
                    return Err(format!("You need ₹{cost}"));
                }
                s.money -= cost;
                *lvl += 1;
                self.dirty = true;
                Ok(self.state(""))
            }
            "notes" => Ok(json!(content::NOTES
                .iter()
                .enumerate()
                .map(|(i, (from, text))| {
                    let found = self.save.notes.contains(&(i as u32));
                    json!({ "id": i, "found": found, "from": if found { *from } else { "" }, "text": if found { *text } else { "" } })
                })
                .collect::<Vec<_>>())),
            "recipes" => Ok(json!(content::RECIPES
                .iter()
                .enumerate()
                .map(|(i, (name, text))| {
                    let found = self.save.recipes.contains(&(i as u32));
                    json!({ "id": i, "found": found, "name": *name, "text": if found { *text } else { "" } })
                })
                .collect::<Vec<_>>())),
            "daily_extra" => {
                self.roll_daily(arg_str(a, "date"));
                if self.save.daily_bonus >= 1 {
                    return Err("Only one extra try a day".into());
                }
                self.save.daily_bonus += 1;
                self.dirty = true;
                Ok(self.state(arg_str(a, "date")))
            }
            "rush_end" => {
                let score = a.get("score").and_then(|v| v.as_u64()).unwrap_or(0).min(10_000) as u32;
                let new_best = score > self.save.rush_best;
                if new_best {
                    self.save.rush_best = score;
                    self.dirty = true;
                }
                Ok(json!({ "best": self.save.rush_best, "newBest": new_best }))
            }
            "rush_plan" => {
                if self.save.day <= RUSH_UNLOCK_DAY {
                    return Err(format!("Rush Hour opens after Day {RUSH_UNLOCK_DAY}"));
                }
                let seed = a.get("seed").and_then(|v| v.as_u64()).unwrap_or(1);
                let p = day::generate("rush", 40, seed, &self.mods(), Some(&content::CHALLENGES[0]));
                Ok(serde_json::to_value(&p.delivery).unwrap())
            }
            "reset" => {
                self.save = Save { day: 1, version: 1, ..Default::default() };
                self.plan = None;
                self.dirty = true;
                Ok(self.state(""))
            }
            _ => Err(format!("Unknown command {cmd}")),
        }
    }

    fn crew_view(&self) -> Value {
        let s = &self.save;
        let row = |id: &str, name: &str, role: &str, lvl: u8, perk: &str| {
            json!({ "id": id, "name": name, "role": role, "level": lvl, "max": COSTS.len(),
                    "cost": COSTS.get(lvl as usize).copied(), "perk": perk })
        };
        json!({
            "crew": [
                row("raju", "Raju", "Sorts on the platform", s.raju, "More time for each box"),
                row("salim", "Salim", "Hands over at the stations", s.salim, "Wider handoff window"),
                row("meena", "Meena", "Rides the delivery round", s.meena, "Faster bike, softer bumps"),
            ],
            "gear": [
                row("cycle", "Cycle", "Pickup round", s.cycle, "Ride the lanes faster"),
                row("crates", "Crates", "Platform", s.crates, "Wider crates, easier sorting"),
                row("covers", "Rain covers", "Monsoon days", s.covers, "Puddles slow you less"),
            ],
        })
    }

    fn state(&self, date: &str) -> Value {
        let s = &self.save;
        let d = s.day;
        let stations: Vec<Value> = content::LINE
            .iter()
            .map(|st| {
                let (code, from) = match *st {
                    "Churchgate" => (Some('C'), 1),
                    "Dadar" => (Some('D'), 1),
                    "Bandra" => (Some('B'), 8),
                    "Grant Road" => (Some('G'), 18),
                    _ => (None, 0),
                };
                let note = match (code, *st) {
                    (_, "Borivali") => "Pickups start here".to_string(),
                    (Some('C'), _) => "Your delivery round".to_string(),
                    (Some(c), _) if d >= from => format!("Boxes marked {c} handed over"),
                    (Some(_), _) => format!("Opens on Day {from}"),
                    _ => "Train stops".to_string(),
                };
                json!({ "name": st, "code": code.map(|c| c.to_string()), "open": code.map(|_| d >= from).unwrap_or(true), "note": note })
            })
            .collect();
        let ch = if date.is_empty() { None } else { Some(Self::challenge_for(date)) };
        let daily = ch.map(|c| {
            let left = (1 + s.daily_bonus).saturating_sub(s.daily_tries);
            json!({ "date": date, "name": c.name, "blurb": c.blurb, "triesLeft": left, "canExtra": s.daily_bonus == 0 && left == 0, "best": s.daily_best })
        });
        let mut v = json!({
            "day": d,
            "money": s.money,
            "monsoon": day::is_monsoon(d),
            "codes": day::codes_for(d).iter().map(|c| c.to_string()).collect::<Vec<_>>(),
            "stations": stations,
            "notesFound": s.notes.len(),
            "notesTotal": content::NOTES.len(),
            "recipesFound": s.recipes.len(),
            "recipesTotal": content::RECIPES.len(),
            "bestStreak": s.best_streak,
            "daysOnTime": s.days_on_time,
            "delivered": s.delivered,
            "rushUnlocked": d > RUSH_UNLOCK_DAY,
            "rushBest": s.rush_best,
            "rushUnlockDay": RUSH_UNLOCK_DAY,
            "daily": daily,
            "fourthRider": d >= 8,
        });
        if let (Some(o), Some(c)) = (v.as_object_mut(), self.crew_view().as_object()) {
            for (k, x) in c {
                o.insert(k.clone(), x.clone());
            }
        }
        v
    }

    fn finish(&mut self, r: DayResult) -> Result<Value, String> {
        let plan = self.plan.take().ok_or("No day started")?;
        let p = &plan.pickup;
        let total_tiffins: usize = p.homes.iter().map(|h| h.tiffins.len()).sum();
        let collected_homes: Vec<&day::Home> = p.homes.iter().filter(|h| r.pickup.stops.contains(&h.node)).collect();
        let collected: usize = collected_homes.iter().map(|h| h.tiffins.len()).sum();
        let missed_homes = p.homes.len() - collected_homes.len();
        let sort = SortResult {
            correct: r.sort.correct.min(collected as u32),
            wrong: r.sort.wrong.min(collected as u32),
            missed: r.sort.missed.min(collected as u32),
            best_streak: r.sort.best_streak.min(collected as u32),
        };
        let nh = plan.train.handoffs.len() as u32;
        let train = TrainResult { good: r.train.good.min(nh), ok: r.train.ok.min(nh), miss: r.train.miss.min(nh) };
        let boxes = r.delivery.total.min(total_tiffins as u32);
        let delivered = r.delivery.delivered.min(boxes);
        let late = r.delivery.late.min(boxes).max(boxes - delivered);

        let mut list = vec![];
        if missed_homes > 0 {
            list.push(format!("{missed_homes} home{} left waiting", if missed_homes == 1 { "" } else { "s" }));
        }
        let bad_sort = sort.wrong + sort.missed;
        if bad_sort > 0 {
            list.push(format!("{bad_sort} box{} in the wrong crate", if bad_sort == 1 { "" } else { "es" }));
        }
        if train.miss > 0 {
            list.push(format!("{} handoff{} missed", train.miss, if train.miss == 1 { "" } else { "s" }));
        }
        if late > 0 {
            list.push(format!("{late} lunch{} after the bell", if late == 1 { "" } else { "es" }));
        }
        let mistakes = missed_homes as u32 + bad_sort + train.miss + late;
        let complaint = mistakes >= 3;
        let perfect = mistakes == 0;
        let mut tips = delivered * 25 + sort.correct * 4 + train.good * 15 + train.ok * 5 + if perfect { 100 } else { 0 };
        tips += plan.day * 3;
        let last_box = if r.delivery.last_minute > 0.0 { r.delivery.last_minute } else { day::BELL };

        let s = &mut self.save;
        s.best_streak = s.best_streak.max(sort.best_streak);
        let mut note = None;
        let mut recipe = None;
        let mut daily = Value::Null;
        if plan.mode == "daily" {
            let score = if complaint { tips / 2 } else { tips };
            let new_best = score > s.daily_best;
            s.daily_best = s.daily_best.max(score);
            daily = json!({ "score": score, "best": s.daily_best, "newBest": new_best });
        } else if !complaint {
            s.money += tips;
            s.delivered += delivered;
            if late == 0 {
                s.days_on_time += 1;
            }
            s.day = plan.day + 1;
            (note, recipe) = Self::award(s, plan.day, perfect);
        }
        s.last = Some(Last {
            mode: plan.mode.clone(),
            day: plan.day,
            tips: if complaint && plan.mode == "story" { 0 } else { tips },
            doubled: false,
            complaint,
            forgiven: false,
            mistakes,
            perfect,
            possible: tips,
        });
        self.dirty = true;
        Ok(json!({
            "mode": plan.mode,
            "day": plan.day,
            "complaint": complaint,
            "onTime": !complaint && late == 0,
            "mistakes": mistakes,
            "mistakeList": list,
            "lastBox": clock(last_box),
            "tiffins": total_tiffins,
            "collected": collected,
            "sortedRight": sort.correct,
            "bestStreak": sort.best_streak,
            "handoffs": nh,
            "handoffsGood": train.good + train.ok,
            "delivered": delivered,
            "boxes": boxes,
            "hits": r.delivery.hits,
            "tips": if complaint { 0 } else { tips },
            "possibleTips": tips,
            "canDouble": !complaint && plan.mode == "story",
            "note": note,
            "recipe": recipe,
            "money": self.save.money,
            "nextDay": self.save.day,
            "daily": daily,
        }))
    }

    fn award(s: &mut Save, day: u32, perfect: bool) -> (Option<Value>, Option<Value>) {
        let mut note = None;
        let mut recipe = None;
        if let Some(i) = (0..content::NOTES.len() as u32).find(|i| !s.notes.contains(i)) {
            s.notes.push(i);
            let (from, text) = content::NOTES[i as usize];
            note = Some(json!({ "id": i, "from": from, "text": text, "found": s.notes.len(), "total": content::NOTES.len() }));
        }
        if day % 3 == 0 || (perfect && day % 2 == 0) {
            if let Some(i) = (0..content::RECIPES.len() as u32).find(|i| !s.recipes.contains(i)) {
                s.recipes.push(i);
                let (name, text) = content::RECIPES[i as usize];
                recipe = Some(json!({ "id": i, "name": name, "text": text, "found": s.recipes.len(), "total": content::RECIPES.len() }));
            }
        }
        (note, recipe)
    }

    /// A rewarded ad after a complaint: the customers forgive the mistakes and the day counts,
    /// with half the tips it earned.
    fn forgive(&mut self) -> Result<Value, String> {
        let s = &mut self.save;
        let last = s.last.clone().ok_or("Nothing to forgive")?;
        if !last.complaint || last.forgiven || last.mode != "story" {
            return Err("Nothing to forgive".into());
        }
        let half = last.possible / 2;
        s.money += half;
        s.day = last.day + 1;
        let (note, recipe) = Self::award(s, last.day, false);
        if let Some(l) = s.last.as_mut() {
            l.forgiven = true;
            l.tips = half;
            l.doubled = true; // no doubling on top of a forgiven day
        }
        self.dirty = true;
        Ok(json!({ "tips": half, "money": self.save.money, "nextDay": self.save.day, "note": note, "recipe": recipe }))
    }
}

#[cfg(test)]
mod tests;

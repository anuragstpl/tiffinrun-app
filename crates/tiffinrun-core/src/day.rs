//! One working day: the lanes and homes of the pickup round, the sorting queue on the
//! platform, the handoffs on the train and the delivery run, all generated from a seed.

use crate::content::{self, Challenge};
use crate::rng::Rng;
use serde::Serialize;

pub const TRAIN_AT: f64 = 40.0; // minutes after 9:00
pub const RUN_START: f64 = 11.0 * 60.0 + 40.0; // delivery starts 11:40
pub const BELL: f64 = 12.0 * 60.0 + 30.0; // lunch bell 12:30

#[derive(Serialize, Clone, Debug)]
pub struct Node {
    pub x: f64,
    pub y: f64,
}

#[derive(Serialize, Clone, Debug)]
pub struct Home {
    pub node: usize,
    pub family: String,
    /// Codes on the lids, e.g. "C7".
    pub tiffins: Vec<String>,
}

#[derive(Serialize, Clone, Debug)]
pub struct Pickup {
    pub nodes: Vec<Node>,
    pub edges: Vec<(usize, usize)>,
    pub depot: usize,
    pub station: usize,
    pub homes: Vec<Home>,
    /// Minutes per unit of map distance.
    pub pace: f64,
    /// Length of a good route (nearest neighbour + 2-opt), for the briefing.
    pub par: f64,
}

#[derive(Serialize, Clone, Debug)]
pub struct Crate {
    pub code: char,
    pub lo: u8,
    pub hi: u8,
    pub label: String,
}

#[derive(Serialize, Clone, Debug)]
pub struct Sort {
    pub crates: Vec<Crate>,
    /// Seconds each tiffin waits before it falls.
    pub window: f64,
}

#[derive(Serialize, Clone, Debug)]
pub struct Handoff {
    pub station: String,
    pub crate_label: String,
    /// Centre and half-width of the green zone on a 0..1 bar.
    pub zone: f64,
    pub half: f64,
    /// Sweeps of the marker per second.
    pub speed: f64,
}

#[derive(Serialize, Clone, Debug)]
pub struct Train {
    pub stations: Vec<String>,
    pub handoffs: Vec<Handoff>,
}

#[derive(Serialize, Clone, Debug)]
pub struct Event {
    /// Metres from the start of the run.
    pub at: f64,
    pub kind: String,
    /// 0..2 for obstacles; 0 (left kerb) or 2 (right kerb) for offices.
    pub lane: u8,
    pub office: Option<Office>,
}

#[derive(Serialize, Clone, Debug)]
pub struct Office {
    pub num: u8,
    pub name: String,
    pub boxes: u32,
}

#[derive(Serialize, Clone, Debug)]
pub struct Delivery {
    pub events: Vec<Event>,
    /// Metres per second at the start, and per second gained over the run.
    pub speed: f64,
    pub accel: f64,
    /// Game minutes per metre (11:40 at 0 m).
    pub min_per_m: f64,
    /// Minutes lost when hitting something.
    pub hit_cost: f64,
    pub length: f64,
}

#[derive(Serialize, Clone, Debug)]
pub struct Plan {
    pub mode: String,
    pub day: u32,
    pub seed: u64,
    pub weather: String,
    pub title: String,
    pub subtitle: String,
    pub codes: Vec<char>,
    pub pickup: Pickup,
    pub sort: Sort,
    pub train: Train,
    pub delivery: Delivery,
    pub goals: Vec<String>,
}

pub struct Mods {
    pub cycle: u8,
    pub crates: u8,
    pub covers: u8,
    pub raju: u8,
    pub salim: u8,
    pub meena: u8,
}

pub fn codes_for(day: u32) -> Vec<char> {
    let mut c = vec!['C', 'D'];
    if day >= 8 {
        c.push('B');
    }
    if day >= 18 {
        c.push('G');
    }
    c
}

/// Monsoon Mondays (the week runs Monday to Saturday, Day 1 is a Monday), from the second week.
pub fn is_monsoon(day: u32) -> bool {
    day >= 7 && (day - 1) % 6 == 0
}

fn dist(a: &Node, b: &Node) -> f64 {
    ((a.x - b.x).powi(2) + (a.y - b.y).powi(2)).sqrt()
}

/// All-pairs shortest path lengths and next hops over the lanes (Floyd–Warshall; maps are small).
pub fn shortest(nodes: &[Node], edges: &[(usize, usize)]) -> (Vec<Vec<f64>>, Vec<Vec<usize>>) {
    let n = nodes.len();
    let mut d = vec![vec![f64::INFINITY; n]; n];
    let mut nx = vec![vec![usize::MAX; n]; n];
    for i in 0..n {
        d[i][i] = 0.0;
        nx[i][i] = i;
    }
    for &(a, b) in edges {
        let w = dist(&nodes[a], &nodes[b]);
        d[a][b] = w;
        d[b][a] = w;
        nx[a][b] = b;
        nx[b][a] = a;
    }
    for k in 0..n {
        for i in 0..n {
            for j in 0..n {
                if d[i][k] + d[k][j] < d[i][j] - 1e-12 {
                    d[i][j] = d[i][k] + d[k][j];
                    nx[i][j] = nx[i][k];
                }
            }
        }
    }
    (d, nx)
}

fn connected(n: usize, edges: &[(usize, usize)]) -> bool {
    let mut seen = vec![false; n];
    let mut stack = vec![0];
    seen[0] = true;
    while let Some(v) = stack.pop() {
        for &(a, b) in edges {
            let w = if a == v { b } else if b == v { a } else { continue };
            if !seen[w] {
                seen[w] = true;
                stack.push(w);
            }
        }
    }
    seen.iter().all(|&s| s)
}

/// A good visiting order from depot through all stops to the station.
pub fn good_tour(d: &[Vec<f64>], depot: usize, station: usize, stops: &[usize]) -> (Vec<usize>, f64) {
    let mut left: Vec<usize> = stops.to_vec();
    let mut tour = vec![];
    let mut at = depot;
    while !left.is_empty() {
        let (i, _) = left.iter().enumerate().min_by(|a, b| d[at][*a.1].partial_cmp(&d[at][*b.1]).unwrap()).unwrap();
        at = left.remove(i);
        tour.push(at);
    }
    let len = |t: &[usize]| {
        let mut s = 0.0;
        let mut p = depot;
        for &v in t {
            s += d[p][v];
            p = v;
        }
        s + d[p][station]
    };
    let mut best = len(&tour);
    let mut improved = true;
    while improved {
        improved = false;
        for i in 0..tour.len() {
            for j in i + 1..tour.len() {
                let mut t = tour.clone();
                t[i..=j].reverse();
                let l = len(&t);
                if l < best - 1e-9 {
                    best = l;
                    tour = t;
                    improved = true;
                }
            }
        }
    }
    (tour, best)
}

pub fn generate(mode: &str, day: u32, seed: u64, m: &Mods, ch: Option<&Challenge>) -> Plan {
    let mut r = Rng::new(seed);
    let rain = ch.map(|c| c.rain).unwrap_or(false) || (mode == "story" && is_monsoon(day));
    let codes = codes_for(day.max(if ch.is_some() { 10 } else { 0 }));

    // ---- Lanes: a jittered grid, a few lanes closed, kept connected
    let (cols, rows) = (5usize, 6usize);
    let mut nodes = vec![];
    for j in 0..rows {
        for i in 0..cols {
            let x = 0.1 + 0.8 * i as f64 / (cols - 1) as f64 + (r.f() - 0.5) * 0.08;
            let y = 0.08 + 0.84 * j as f64 / (rows - 1) as f64 + (r.f() - 0.5) * 0.06;
            nodes.push(Node { x, y });
        }
    }
    let id = |i: usize, j: usize| j * cols + i;
    let mut edges = vec![];
    for j in 0..rows {
        for i in 0..cols {
            if i + 1 < cols {
                edges.push((id(i, j), id(i + 1, j)));
            }
            if j + 1 < rows {
                edges.push((id(i, j), id(i, j + 1)));
            }
        }
    }
    let closures = (edges.len() as f64 * 0.22) as usize;
    let mut tries = 0;
    let mut closed = 0;
    while closed < closures && tries < 200 {
        tries += 1;
        let k = r.range(0, edges.len() as i64 - 1) as usize;
        let e = edges.remove(k);
        if connected(nodes.len(), &edges) {
            closed += 1;
        } else {
            edges.insert(k, e);
        }
    }
    let depot = id(r.range(0, 1) as usize, 0);
    let station = id(r.range(2, 3) as usize, rows - 1);

    // ---- Homes and the codes on their tiffins
    let n_homes = ((6 + (day.saturating_sub(1)) / 2) as usize).min(13) + ch.map(|c| c.extra_homes).unwrap_or(0);
    let mut free: Vec<usize> = (0..nodes.len()).filter(|&v| v != depot && v != station).collect();
    r.shuffle(&mut free);
    let mut fam: Vec<&str> = content::FAMILIES.to_vec();
    r.shuffle(&mut fam);
    let mut homes = vec![];
    let mut all_codes = vec![];
    for (k, &node) in free.iter().take(n_homes).enumerate() {
        let count = if day >= 3 && r.chance(0.45) { 2 } else { 1 };
        let mut tiffins = vec![];
        for _ in 0..count {
            // About half the boxes go to Churchgate, the player's own delivery round.
            let code = if r.chance(0.5) { 'C' } else { *r.pick(&codes[1..]) };
            let num = r.range(1, 9) as u8;
            tiffins.push(format!("{code}{num}"));
            all_codes.push((code, num));
        }
        homes.push(Home { node, family: fam[k % fam.len()].to_string(), tiffins });
    }
    let (d, _) = shortest(&nodes, &edges);
    let stops: Vec<usize> = homes.iter().map(|h| h.node).collect();
    let (_, par) = good_tour(&d, depot, station, &stops);
    let slack = 1.22 - (day as f64 * 0.004).min(0.1);
    let mut pace = TRAIN_AT / (par * slack);
    pace /= 1.0 + 0.07 * m.cycle as f64;
    if rain {
        pace *= 1.08 - 0.025 * m.covers as f64;
    }
    let pickup = Pickup { nodes, edges, depot, station, homes, pace, par: par * pace };

    // ---- Crates: low and high office numbers for each code
    let mut crates = vec![];
    for &c in &codes {
        crates.push(Crate { code: c, lo: 1, hi: 4, label: format!("{c} 1–4") });
        crates.push(Crate { code: c, lo: 5, hi: 9, label: format!("{c} 5–9") });
    }
    let mut window = (3.4 - day as f64 * 0.05).max(1.6) + 0.25 * m.raju as f64 + 0.15 * m.crates as f64;
    if ch.map(|c| c.fast_sort).unwrap_or(false) {
        window *= 0.62;
    }
    let sort = Sort { crates, window };

    // ---- Train: hand the other codes' crates over at their stations
    let mut handoffs = vec![];
    let half_base = (0.17 - day as f64 * 0.003).max(0.07) + 0.025 * m.salim as f64;
    for st in content::LINE {
        for &c in &codes {
            if c != 'C' && content::station_of(c) == *st {
                for (lo, hi) in [(1, 4), (5, 9)] {
                    if all_codes.iter().any(|&(cc, n)| cc == c && n >= lo && n <= hi) {
                        handoffs.push(Handoff {
                            station: st.to_string(),
                            crate_label: format!("{c} {lo}–{hi}"),
                            zone: 0.25 + r.f() * 0.5,
                            half: half_base * (0.85 + r.f() * 0.3),
                            speed: 0.55 + (day as f64 * 0.012).min(0.5) + r.f() * 0.15,
                        });
                    }
                }
            }
        }
    }
    let train = Train { stations: content::LINE.iter().map(|s| s.to_string()).collect(), handoffs };

    // ---- Delivery: the Churchgate boxes, one stop per office, obstacles in between
    let mut offices: Vec<(u8, u32)> = vec![];
    for &(c, n) in &all_codes {
        if c == 'C' {
            if let Some(o) = offices.iter_mut().find(|o| o.0 == n) {
                o.1 += 1;
            } else {
                offices.push((n, 1));
            }
        }
    }
    r.shuffle(&mut offices);
    let mut onames: Vec<&str> = content::OFFICES.to_vec();
    r.shuffle(&mut onames);
    let crowd = ch.map(|c| c.crowd).unwrap_or(0.0);
    let gap = 70.0;
    let mut events = vec![];
    let mut at = 60.0;
    let kinds = ["cow", "auto", "cart", "puddle"];
    for (k, &(num, boxes)) in offices.iter().enumerate() {
        // obstacles before each office
        let n_obs = 1 + (day as f64 / 6.0).min(3.0) as i64 + if crowd > 0.0 && r.chance(crowd) { 1 } else { 0 };
        for o in 0..n_obs {
            let mut kind = *r.pick(&kinds);
            if rain && r.chance(0.4) {
                kind = "puddle";
            }
            let lane = r.range(0, 2) as u8;
            events.push(Event { at: at + gap * (o as f64 + 0.5) / (n_obs as f64 + 0.5), kind: kind.into(), lane, office: None });
            // later days: sometimes a pair, leaving one lane open
            if day >= 6 && r.chance(0.18 + crowd * 0.3) {
                let other = (lane + r.range(1, 2) as u8) % 3;
                events.push(Event { at: at + gap * (o as f64 + 0.5) / (n_obs as f64 + 0.5), kind: (*r.pick(&kinds)).into(), lane: other, office: None });
            }
        }
        at += gap;
        let side = if r.chance(0.5) { 0 } else { 2 };
        events.push(Event {
            at,
            kind: "office".into(),
            lane: side,
            office: Some(Office { num, name: onames[k % onames.len()].to_string(), boxes }),
        });
        at += 20.0;
    }
    let length = at + 40.0;
    let speed = 15.0 + (day as f64 * 0.25).min(6.0) + 1.2 * m.meena as f64;
    // the run takes about 40 game minutes when ridden clean
    let min_per_m = 40.0 / length.max(1.0);
    let delivery = Delivery { events, speed, accel: 0.06, min_per_m, hit_cost: 3.0 - 0.4 * m.meena as f64, length };

    let weather = if rain { "Monsoon" } else { "Clear" }.to_string();
    let (title, subtitle) = match (mode, ch) {
        ("daily", Some(c)) => (c.name.to_string(), c.blurb.to_string()),
        _ if rain => ("Monsoon Monday".to_string(), "Puddles on every lane. Leave a little early.".to_string()),
        _ => (format!("Day {day}"), "Lunch must be on every desk by 12:30.".to_string()),
    };
    let goals = vec![
        "Collect every tiffin before the 9:40".to_string(),
        "Sort each box into the right crate".to_string(),
        "Last box delivered before 12:30".to_string(),
    ];
    Plan { mode: mode.into(), day, seed, weather, title, subtitle, codes, pickup, sort, train, delivery, goals }
}

#[derive(Serialize)]
pub struct RouteView {
    pub path: Vec<usize>,
    pub minutes: f64,
    pub legs: Vec<f64>,
    pub ok: bool,
    pub tiffins: usize,
}

/// The ride for the stops the player tapped, in order, ending at the station.
pub fn route(p: &Pickup, stops: &[usize]) -> RouteView {
    let (d, nx) = shortest(&p.nodes, &p.edges);
    let mut path = vec![p.depot];
    let mut legs = vec![];
    let mut at = p.depot;
    let mut targets: Vec<usize> = stops.iter().copied().filter(|&s| s < p.nodes.len()).collect();
    targets.push(p.station);
    let mut minutes = 0.0;
    for t in targets {
        minutes += d[at][t] * p.pace;
        legs.push(minutes);
        let mut v = at;
        while v != t {
            v = nx[v][t];
            if v == usize::MAX {
                break;
            }
            path.push(v);
        }
        at = t;
    }
    let tiffins = p.homes.iter().filter(|h| stops.contains(&h.node)).map(|h| h.tiffins.len()).sum();
    RouteView { path, minutes, legs, ok: minutes <= TRAIN_AT + 1e-9, tiffins }
}

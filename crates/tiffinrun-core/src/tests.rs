use super::*;

fn game() -> Game {
    Game::load(None)
}

fn perfect_result(g: &Game) -> Value {
    let p = g.plan.as_ref().unwrap();
    let stops: Vec<usize> = p.pickup.homes.iter().map(|h| h.node).collect();
    let tiffins: usize = p.pickup.homes.iter().map(|h| h.tiffins.len()).sum();
    let boxes: u32 = p.delivery.events.iter().filter_map(|e| e.office.as_ref()).map(|o| o.boxes).sum();
    json!({
        "pickup": { "stops": stops },
        "sort": { "correct": tiffins, "wrong": 0, "missed": 0, "best_streak": tiffins },
        "train": { "good": p.train.handoffs.len(), "ok": 0, "miss": 0 },
        "delivery": { "delivered": boxes, "total": boxes, "hits": 0, "last_minute": 12.0 * 60.0 + 20.0, "late": 0 }
    })
}

#[test]
fn days_are_deterministic_and_grow() {
    let mut g = game();
    let a = g.dispatch("start", &json!({"mode": "story"})).unwrap();
    let b = g.dispatch("start", &json!({"mode": "story"})).unwrap();
    assert_eq!(a, b);
    let homes1 = a["pickup"]["homes"].as_array().unwrap().len();
    g.save.day = 20;
    let c = g.dispatch("start", &json!({"mode": "story"})).unwrap();
    assert!(c["pickup"]["homes"].as_array().unwrap().len() > homes1);
    assert_eq!(c["codes"].as_array().unwrap().len(), 4);
    assert!(c["sort"]["window"].as_f64().unwrap() < a["sort"]["window"].as_f64().unwrap());
}

#[test]
fn a_good_route_makes_the_train() {
    for d in [1, 5, 12, 25, 40] {
        let mut g = game();
        g.save.day = d;
        g.dispatch("start", &json!({"mode": "story"})).unwrap();
        let p = g.plan.as_ref().unwrap().pickup.clone();
        let (dd, _) = day::shortest(&p.nodes, &p.edges);
        let stops: Vec<usize> = p.homes.iter().map(|h| h.node).collect();
        let (tour, _) = day::good_tour(&dd, p.depot, p.station, &stops);
        let r = g.dispatch("route", &json!({"stops": tour})).unwrap();
        assert!(r["ok"].as_bool().unwrap(), "day {d}: {} min", r["minutes"]);
        let path = r["path"].as_array().unwrap();
        assert_eq!(path[0].as_u64().unwrap() as usize, p.depot);
        assert_eq!(path.last().unwrap().as_u64().unwrap() as usize, p.station);
        // every step of the path is along a lane
        for w in path.windows(2) {
            let (a, b) = (w[0].as_u64().unwrap() as usize, w[1].as_u64().unwrap() as usize);
            assert!(p.edges.iter().any(|&(x, y)| (x, y) == (a, b) || (x, y) == (b, a)));
        }
        // the plain order the homes were listed in is usually slower than the good tour
        let slow = g.dispatch("route", &json!({"stops": stops})).unwrap();
        assert!(slow["minutes"].as_f64().unwrap() >= r["minutes"].as_f64().unwrap() - 1e-9);
    }
}

#[test]
fn perfect_day_pays_and_advances() {
    let mut g = game();
    g.dispatch("start", &json!({"mode": "story"})).unwrap();
    let res = perfect_result(&g);
    let out = g.dispatch("finish", &json!({"result": res})).unwrap();
    assert_eq!(out["complaint"], false);
    assert_eq!(out["onTime"], true);
    assert_eq!(out["mistakes"], 0);
    assert!(out["tips"].as_u64().unwrap() > 100);
    assert!(out["note"].is_object());
    assert_eq!(g.save.day, 2);
    assert!(g.take_dirty());
    let tips = out["tips"].as_u64().unwrap() as u32;
    let money = g.save.money;
    let d = g.dispatch("double_tips", &json!({})).unwrap();
    assert_eq!(d["tips"].as_u64().unwrap() as u32, tips * 2);
    assert_eq!(g.save.money, money + tips);
    assert!(g.dispatch("double_tips", &json!({})).is_err());
}

#[test]
fn three_mistakes_bring_a_complaint_that_can_be_forgiven() {
    let mut g = game();
    g.dispatch("start", &json!({"mode": "story"})).unwrap();
    let mut res = perfect_result(&g);
    res["sort"]["wrong"] = json!(2);
    res["delivery"]["late"] = json!(1);
    let out = g.dispatch("finish", &json!({"result": res})).unwrap();
    assert_eq!(out["complaint"], true);
    assert_eq!(out["tips"], 0);
    assert_eq!(g.save.day, 1);
    assert_eq!(g.save.money, 0);
    assert!(g.dispatch("double_tips", &json!({})).is_err());
    let f = g.dispatch("forgive", &json!({})).unwrap();
    assert_eq!(g.save.day, 2);
    assert!(f["tips"].as_u64().unwrap() > 0);
    assert!(g.dispatch("forgive", &json!({})).is_err());
}

#[test]
fn results_are_clamped_to_the_day() {
    let mut g = game();
    g.dispatch("start", &json!({"mode": "story"})).unwrap();
    let mut res = perfect_result(&g);
    res["delivery"]["delivered"] = json!(9999);
    res["sort"]["correct"] = json!(9999);
    let out = g.dispatch("finish", &json!({"result": res})).unwrap();
    assert!(out["tips"].as_u64().unwrap() < 2000);
}

#[test]
fn upgrades_cost_money_and_cap() {
    let mut g = game();
    assert!(g.dispatch("upgrade", &json!({"id": "raju"})).is_err());
    g.save.money = 10_000;
    for _ in 0..3 {
        g.dispatch("upgrade", &json!({"id": "raju"})).unwrap();
    }
    assert_eq!(g.save.raju, 3);
    assert_eq!(g.save.money, 10_000 - 300 - 800 - 1600);
    assert!(g.dispatch("upgrade", &json!({"id": "raju"})).is_err());
    assert!(g.dispatch("upgrade", &json!({"id": "nope"})).is_err());
}

#[test]
fn daily_challenge_tries() {
    let mut g = game();
    let st = g.dispatch("state", &json!({"date": "2026-12-25"})).unwrap();
    assert_eq!(st["daily"]["triesLeft"], 1);
    g.dispatch("start", &json!({"mode": "daily", "date": "2026-12-25"})).unwrap();
    let res = perfect_result(&g);
    let out = g.dispatch("finish", &json!({"result": res})).unwrap();
    assert!(out["daily"]["score"].as_u64().unwrap() > 0);
    assert_eq!(g.save.day, 1, "the daily challenge does not move the story");
    assert!(g.dispatch("start", &json!({"mode": "daily", "date": "2026-12-25"})).is_err());
    g.dispatch("daily_extra", &json!({"date": "2026-12-25"})).unwrap();
    assert!(g.dispatch("start", &json!({"mode": "daily", "date": "2026-12-25"})).is_ok());
    assert!(g.dispatch("daily_extra", &json!({"date": "2026-12-25"})).is_err());
    // a new date resets
    let st = g.dispatch("state", &json!({"date": "2026-12-26"})).unwrap();
    assert_eq!(st["daily"]["triesLeft"], 1);
}

#[test]
fn notes_and_recipes_fill_the_album() {
    let mut g = game();
    for _ in 0..12 {
        g.dispatch("start", &json!({"mode": "story"})).unwrap();
        let res = perfect_result(&g);
        g.dispatch("finish", &json!({"result": res})).unwrap();
    }
    assert_eq!(g.save.notes.len(), 12);
    assert!(g.save.recipes.len() >= 4);
    let notes = g.dispatch("notes", &json!({})).unwrap();
    assert_eq!(notes.as_array().unwrap().len(), content::NOTES.len());
    assert_eq!(notes[0]["found"], true);
    assert_eq!(notes[39]["found"], false);
    assert_eq!(notes[39]["text"], "");
}

#[test]
fn save_round_trips() {
    let mut g = game();
    g.save.money = 1234;
    g.save.notes = vec![0, 1, 2];
    let j = g.to_json();
    let h = Game::load(Some(&j));
    assert_eq!(h.save.money, 1234);
    assert_eq!(h.save.notes, vec![0, 1, 2]);
    let bad = Game::load(Some("not json"));
    assert_eq!(bad.save.day, 1);
}

#[test]
fn delivery_has_an_office_for_every_churchgate_box() {
    let mut g = game();
    g.save.day = 9;
    let p = g.dispatch("start", &json!({"mode": "story"})).unwrap();
    let c_boxes: usize = p["pickup"]["homes"].as_array().unwrap().iter()
        .flat_map(|h| h["tiffins"].as_array().unwrap().iter())
        .filter(|t| t.as_str().unwrap().starts_with('C')).count();
    let office_boxes: u64 = p["delivery"]["events"].as_array().unwrap().iter()
        .filter(|e| e["kind"] == "office").map(|e| e["office"]["boxes"].as_u64().unwrap()).sum();
    assert_eq!(c_boxes as u64, office_boxes);
    // events are in order along the road
    let ats: Vec<f64> = p["delivery"]["events"].as_array().unwrap().iter().map(|e| e["at"].as_f64().unwrap()).collect();
    assert!(ats.windows(2).all(|w| w[0] <= w[1] + 1e-9));
}

#[test]
fn rush_hour_unlocks_after_day_30() {
    let mut g = game();
    assert!(g.dispatch("rush_plan", &json!({"seed": 3})).is_err());
    g.save.day = 31;
    let d = g.dispatch("rush_plan", &json!({"seed": 3})).unwrap();
    assert!(d["events"].as_array().unwrap().len() > 10);
    let r = g.dispatch("rush_end", &json!({"score": 12})).unwrap();
    assert_eq!(r["newBest"], true);
    let r = g.dispatch("rush_end", &json!({"score": 5})).unwrap();
    assert_eq!(r["newBest"], false);
    assert_eq!(r["best"], 12);
}

#[test]
fn best_route_visits_every_home_in_time() {
    let mut g = game();
    g.save.day = 15;
    g.dispatch("start", &json!({"mode": "story"})).unwrap();
    let tour = g.dispatch("best_route", &json!({})).unwrap();
    let n = g.plan.as_ref().unwrap().pickup.homes.len();
    assert_eq!(tour.as_array().unwrap().len(), n);
    let r = g.dispatch("route", &json!({"stops": tour})).unwrap();
    assert_eq!(r["ok"], true);
}

# Tiffin Run

A game about Mumbai's dabbawalas, for Android and iOS. Every working day has four short
phases: plan a cycle route through the lanes to collect tiffins from home kitchens before
the 9:40 train, sort each box into the right crate by the code on its lid, hand crates to
the teams waiting at the stations on the ride south, and weave the delivery bike through
cows, autos and handcarts to drop every lunch at its office before the 12:30 bell. Good
days pay tips for your crew and gear and turn up handwritten notes and family recipes.
There is a daily challenge (the same day for every player) and an endless Rush Hour mode
after Day 30.

Free, with ads from Google AdMob: a banner on menu screens only (never during play), an
optional video for a reward (double tips, a route hint, a forgiven complaint), and an
occasional full-screen ad between days (never in the first three, at most every third).

Built with [Tauri 2](https://tauri.app): a Rust core shared by Android and iOS, and an
HTML/TypeScript interface drawn on canvas.

## Layout

| Path | What |
| --- | --- |
| `crates/tiffinrun-core` | Day generation (lanes, homes, crates, handoffs, the road), routing, scoring, progress (with tests) |
| `src-tauri` | One `core` command into the Rust rules, and the progress file |
| `src/screens` | Title, city, briefing, the four phases, results, crew, recipes, notes, Play more |
| `src/kit` | Shared game kit: ads (banner, rewarded, interstitial pacing), sound, screens, loop |
| `plugins/mobilekit` | Native side (Kotlin/Swift): AdMob, safe-area insets, system bars, rating prompt |
| `scripts/smoke` | Emulator smoke test and store screenshot run |

## Build

```sh
npm ci
cargo test --manifest-path crates/tiffinrun-core/Cargo.toml
npm run tauri android build -- --debug --apk --target aarch64
```

Try the screens in a desktop browser against the real Rust rules:

```sh
npm run build && python3 path/to/harness.py .   # serves dist/ and answers /core
```

## Privacy

See [PRIVACY.md](PRIVACY.md). No account, no permissions; progress stays on the phone.

# TUMBLEYARD — Build it. Break it. Launch it.

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/bergtvrs/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/bergtvrs/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox game for the [make.fun](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
competition `best-physics-sandbox-game-20261129-0300`, by
[bergtvrs](https://github.com/bergtvrs).

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: every file the game loads lives under `game/`.

## How it plays

Drag parts, drop crates, balls, wheels and planks, pin things in place, tie
ropes, and blow it all up with the bomb. A hand-rolled Verlet engine
(particles + distance constraints, written from scratch, no libraries) gives
every structure real weight: towers wobble, bridges sag and snap, wheels roll.

Three challenges with stars, beyond free play:

1. **Topple the Tower** — knock the crate tower down (a wrecking ball helps).
2. **Bridge the Gap** — drive the cart across the pit without falling in.
3. **Launch into Target** — fire the catapult and land the crate in the
   starred zone.

Quick-build buttons drop a Tower, a Bridge or a Catapult in one click. The
gravity slider, pause, and sound toggle sit in the top bar; keyboard shortcuts
are shown in the HUD.

## Structure

| File | Job |
| --- | --- |
| `game/index.html` | Page + DOM shell (top bar, toolbar, challenge panel, HUD) |
| `game/styles.css` | Warm workshop styling for every panel and button |
| `game/src/config.js` | Constants, colours, tool and challenge definitions |
| `game/src/physics.js` | Verlet engine: particles, constraints, collisions, friction |
| `game/src/tools.js` | Toolbar tools, spawning, dragging, quick builds |
| `game/src/scenes.js` | Deterministic scenes, challenges and shot setups |
| `game/src/render.js` | Canvas drawing: sky, ground, materials, dust, trails, flashes |
| `game/src/audio.js` | WebAudio synth: thuds, pops, clicks, chimes, booms |
| `game/src/ui.js` | DOM toolbar, challenge panel and HUD updates |
| `game/src/main.js` | Boot, fixed-timestep loop, input wiring, shot mode |
| `main.ts` | Copies `game/` + `screenshots/` and writes `dossier.json` |

## Determinism

Screenshots are rendered from fixed seeds (`?shot=tower|bridge|launch|build&seed=1`):
each shot runs a fixed number of simulation steps synchronously and then
freezes, so the same URL always paints the same frame. The simulation uses a
seeded RNG (mulberry32) and a fixed 1/60 timestep — no `Math.random` or
`Date.now` in the simulation or shot paths.

## License

MIT — see [LICENSE](LICENSE).

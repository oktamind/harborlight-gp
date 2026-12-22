# harborlight-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/oktamind/harborlight-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/oktamind/harborlight-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Harborlight GP** — an original top-down kart racer on a harbor island
circuit. Eight karts, three laps, one trophy: start fifth on the grid, drift
the hairpins to charge a mini-turbo, grab item boxes for a boost, a homing
rocket, an oil slick or a star shield, hit the boost pads, and cross the
checkered finish first. Live position, lap counter, standings, minimap and
best-lap clock keep the race readable at a glance, and the results board
ranks all eight racers when you finish.

- **Controls:** WASD / arrow keys drive; Shift drifts (release for a
  mini-turbo); Space or E uses your item; mouse/touch zones steer, gas,
  brake and fire items; P pause, M mute, R restart.
- **Tech:** plain static files under `game/` — vanilla canvas 2D, no
  libraries, no network requests, every surface drawn procedurally and every
  sound (engine, countdown, items, fanfare) synthesized with the Web Audio
  API. `?shot=cover|grid|items|finish` stages the screenshot scenes by
  simulating the real race with an autopilot driver.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand-in (Node 22): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`
with the vendored `vendor/makefun-game.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=rrts6br6&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>

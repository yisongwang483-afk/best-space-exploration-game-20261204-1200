# Aureline Drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/yisongwang483-afk/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/yisongwang483-afk/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A space exploration game built for make.fun's "Make the best space exploration game" bounty ($175 in USDC).

## The game

Pilot a survey ship across the Aureline star system. Scan all 6 survey sites — Thalos (desert), Mirelle (ocean), Cinder (volcanic), Glasmere (ice), Sylvara (garden world), and The Hollow Signal (a derelict ark) — then return to home port Haven Ring to complete the mission. Harvest alloy, helium-3 and data along the way, and watch out for the asteroid belt, solar flares, and running out of fuel.

## How to play

Open `game/index.html` in a desktop browser — no install, no network needed. Or serve the folder statically, e.g. `python3 -m http.server` and open `http://localhost:8000/game/`.

Controls: WASD / arrow keys to thrust, click a planet to set it as your navigation target, M to mute, P to pause. Win by scanning all 6 sites and docking at Haven Ring; lose if your hull is destroyed or you run out of fuel and drift away.

Built with plain HTML, CSS and JavaScript — no libraries, no network requests. All sound effects are synthesized with WebAudio.

Try make.fun yourself: https://make.fun/r/9mssna6h

# EMBERFALL — Survive the Wilds

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/albar-maker/survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/albar-maker/survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

EMBERFALL is a complete, original top-down survival game that runs offline in a desktop browser from static files. You wake up alone on a seeded wild island: gather wood, stone, fiber, berries and mushrooms, craft a stone axe, a spear, a torch, a campfire, spike walls, a shelter and a signal fire, cook meat, and outlast 5 days of hunger, cold and wolves — or light the signal fire and be rescued at dawn.

- **Day/night cycle** with dusk, a moonlit night, fire-light and torch-light in the dark, and rain that makes fires burn faster.
- **Needs:** health, hunger, warmth and stamina readouts, with cold and starvation damage and slow healing when fed and warm.
- **Gather & build:** 5 gatherable resources, 9 crafting recipes, campfire fuel you feed with wood, walls that block wolves, a shelter that slows the cold.
- **Threats:** wolf packs that hunt at night (firelight slows them), a roaming bear from day 2, and the cold itself.
- **Full HUD:** needs bars, day/clock/weather, objective tracker, minimap (you, fires, wolves, bear), 9-slot hotbar with counts, equipped tools, event log, wolf-near warning.
- **Screens:** title, pause, rescued (win) and did-not-survive (lose), each with run stats and restart; synthesised WebAudio sound effects, no audio files, no network.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Then serve the `out/game` folder (or `game/`) with any static server and open `index.html`, or open `game/index.html` directly in a desktop browser. Controls: WASD/arrows move, Shift sprint, hold E or mouse to gather, Space or click to attack, Q eat, B bandage, F feed fire, T torch, 1–9 craft, P pause, M sound, R restart.

---

<sub>Entered on [make.fun](https://make.fun/?ref=q1b2v57w&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>

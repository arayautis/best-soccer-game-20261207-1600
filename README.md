# best-soccer-game-20261207-1600

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/arayautis/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/arayautis/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**VOLTA KINGS** is a 5-a-side street soccer game: 4 clubs with their own kits, chants and star players, pass / shoot / through-ball, sprint stamina that punishes endless running, AI that presses in pairs and a keeper who reads shots and dives, two 2-minute halves with a clock that ends matches, penalties when it is level, a Volta Cup bracket (semi-final then final), night floodlights and street rain, and a crowd that roars when the ball crosses the line. Pick a club, win the cup.

## Run it

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests — every file the game loads lives under `game/`.

## How to play

- **WASD / Arrows** — move (the game auto-switches to the teammate nearest the ball)
- **X** — pass to the teammate in the most space · **Z** — through ball into space
- **C / Space** — shoot (hold to charge; aim with the mouse) · **Click** — shoot toward the pointer
- **Shift** — sprint (drains stamina; tired players slow down) · **V** — tackle
- **P / Esc** — pause · **R** — restart · **M** — mute

Modes: Quick Match (two 2-minute halves, penalties on a draw), Volta Cup (semi-final then final — lift the cup), Shooting Practice (ten shots, one keeper, beat your best). Weather: sunny day, golden dusk, night floodlights, street rain — rain makes the ball skid and die sooner.

All art is drawn in code (canvas) and all sound is synthesized with WebAudio — no borrowed assets.

---

Entered on [make.fun](https://make.fun/?ref=jm3nw0tn&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards

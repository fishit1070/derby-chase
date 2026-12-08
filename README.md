# Derby Chase — PERSADA vs BINTANG

[![Make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/fishit1070/derby-chase/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/fishit1070/derby-chase/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

An original 11 v 11 soccer game for the make.fun bounty
**“Make the best soccer game”** (`best-soccer-game-20261207-1600`).
PERSADA (red, 4-3-3) hosts BINTANG (blue, 5-3-2) in a full 90-minute
derby compressed into 4 real minutes — two halves, kick-off, goals,
half-time, full-time debrief and rematch.

## How it plays

- **Chase-cam 2.5D** — the camera rides behind and above the player you
  control, looking toward the goal you attack. Players grow as they
  near the lens; shots rise (the ball has real height, a shadow and a
  trail) and the net shakes when one goes in.
- **Depth, not chasing** — pass (Q) to the best lane, press with the
  nearest outfielder, charge a shot (hold Space, release to shoot —
  more power, less accuracy), sprint (Shift) at the cost of stamina,
  slide tackle (E), switch player (T). Tired players slow down, pass
  wide, and get subbed for fresh legs automatically.
- **Feel** — a pass that travels with a trail, a shot that climbs,
  a crowd that ripples in a wave and roars (synthesized WebAudio, no
  audio files), whistles for kick-off and full-time.
- **HUD** — scoreboard + match clock, stamina bar, shot-charge meter,
  radar minimap with all 22 players + ball + both goals, goal-direction
  arrow, event ticker, printed controls, breadth footer.
- **Tactical cam** — press C for a top-down view of the whole pitch.

## Controls

| Key | Action |
| --- | ------ |
| WASD / arrows | Move |
| Q | Pass to the best lane |
| Space (hold, release) | Charge and shoot |
| Shift | Sprint (drains stamina) |
| E | Slide tackle |
| T | Switch to the player nearest the ball |
| C | Toggle tactical (top-down) camera |
| P | Pause · R | Restart · Enter | Kick off |

## Run it

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open the page in desktop Chrome. No network, no build step, no
libraries — plain ES modules under `game/src/`, one job per file:

- `config.js` — tunables, teams, formations
- `world.js` — pitch, match phases, clock, stats
- `physics.js` — ball, rising shots, goal-line crossing
- `players.js` — the 22 footballers, stamina, subs
- `ai.js` — teammates, pressing opponents, keepers
- `input.js` — keyboard intents
- `camera.js` — chase-cam projection
- `render.js` — pitch, crowd, players, ball, goals
- `hud.js` — scoreboard, radar, ticker, debrief
- `audio.js` — synthesized whistles, kicks, crowd
- `shots.js` — deterministic screenshot mode (`?shot=cover|wide|goal|fulltime`)
- `main.js` — the match loop

## Screenshots

`?shot=cover` (78′, 2–1, shot charging), `?shot=wide` (tactical
top-down), `?shot=goal` (the ball over the line, GOAL! banner),
`?shot=fulltime` (debrief: possession, shots, passes, tackles,
stamina, man of the match). All four are real renders of this code.

## License

MIT — see [LICENSE](LICENSE).

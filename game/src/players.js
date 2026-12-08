// players.js — the 22 footballers: who they are, where they stand,
// how fast they run and how stamina bends their game.
import { CFG, clamp, dist } from './config.js';

export function makeTeams() {
  const teams = {};
  for (const key of ['home', 'away']) {
    const def = CFG.teams[key];
    const list = [];
    for (let i = 0; i < 11; i++) {
      list.push({
        id: `${key}${i}`, team: key, index: i,
        number: CFG.numbers[i], name: CFG.names[key][i],
        keeper: i === 0,
        x: 0, y: 0, vx: 0, vy: 0, face: key === 'home' ? 0 : Math.PI,
        stamina: 100, speed: 1, tackleCd: 0, sliding: 0, subbed: false,
        protect: 0, // seconds of grace after winning the ball: cannot be tackled
        homeX: 0, homeY: 0, // formation anchor (world coords)
      });
    }
    teams[key] = { key, def, players: list };
  }
  return teams;
}

// Place every player on their formation anchor. `dir` is the home team's
// attack direction this half (+1 half 1, -1 half 2): teams swap ends at
// half-time, so each anchor is measured from the goal that team defends
// THIS half, and mirrored when the half flips.
export function placeFormation(teams, dir) {
  for (const key of ['home', 'away']) {
    const base = CFG.formations[key];
    const ownGoalX = (key === 'home' ? -dir : dir) * (CFG.pitchW / 2);
    const inward = key === 'home' ? dir : -dir; // from own goal toward the other
    teams[key].players.forEach((p, i) => {
      const [fx, fy] = base[i];
      p.homeX = ownGoalX + inward * fx;
      p.homeY = fy;
      // Kickoff shape: pull everyone slightly toward their own half.
      p.x = p.homeX; p.y = p.homeY;
      p.vx = 0; p.vy = 0;
      p.face = inward;
      if (p.keeper) { p.x = ownGoalX + inward * 1.5; p.y = 0; p.homeX = p.x; p.homeY = 0; }
    });
  }
}

export function teamSpeed(p, sprinting) {
  const tired = p.stamina < 30 ? 0.72 : 1;
  const base = sprinting && p.stamina > 1 ? CFG.sprintSpeed : CFG.walkSpeed;
  return base * tired;
}

export function drainStamina(p, dt, sprinting) {
  if (sprinting && p.stamina > 0) p.stamina = Math.max(0, p.stamina - CFG.sprintDrain * dt);
  else p.stamina = Math.min(100, p.stamina + CFG.staminaRegen * dt);
  p.speed = p.stamina < 30 ? 0.72 : 1;
}

export function movePlayer(p, dx, dy, dt, sprinting) {
  const len = Math.hypot(dx, dy);
  if (len < 0.01) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const sp = teamSpeed(p, sprinting);
  p.vx = (dx / len) * sp; p.vy = (dy / len) * sp;
  p.x = clamp(p.x + p.vx * dt, -CFG.pitchW / 2 - 1, CFG.pitchW / 2 + 1);
  p.y = clamp(p.y + p.vy * dt, -CFG.pitchH / 2 - 1, CFG.pitchH / 2 + 1);
  p.face = Math.atan2(dy, dx);
  drainStamina(p, dt, sprinting);
}

// Nearest player of a team to a point (optionally skipping keepers).
export function nearestTo(team, x, y, skipKeeper) {
  let best = null, bd = Infinity;
  for (const p of team.players) {
    if (skipKeeper && p.keeper) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return { player: best, dist: bd };
}

// A tired outfield player is swapped for a fresh one (same shirt, fresh legs).
export function autoSub(team, world) {
  for (const p of team.players) {
    if (!p.keeper && !p.subbed && p.stamina <= 5) {
      p.stamina = 100; p.subbed = true;
      world.subCount[team.key]++;
      return p;
    }
  }
  return null;
}

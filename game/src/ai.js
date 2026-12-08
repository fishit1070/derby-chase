// ai.js — the brains off the ball: teammates hold shape and run into space,
// opponents press the carrier, keepers guard their line and dive at shots.
// Everything here is deterministic given the same game state.
import { CFG, clamp, dist } from './config.js';
import { nearestTo, movePlayer } from './players.js';
import { kick } from './physics.js';
import { pushTicker } from './world.js';

const attackGoalX = (teamKey, world) => {
  const dir = teamKey === 'home' ? world.attackDir : -world.attackDir;
  return dir > 0 ? CFG.pitchW / 2 : -CFG.pitchW / 2;
};

// Where a player should stand when his team has the ball: formation anchor
// shifted upfield toward the ball, plus a run into the space ahead of it.
function attackingSpot(p, ball, world) {
  const dir = p.team === 'home' ? world.attackDir : -world.attackDir;
  const shift = clamp((ball.x - p.homeX) * 0.35, -18, 18) * dir;
  let x = clamp(p.homeX + shift, -CFG.pitchW / 2 + 2, CFG.pitchW / 2 - 2);
  let y = clamp(p.homeY + (ball.y - p.homeY) * 0.25, -CFG.pitchH / 2 + 2, CFG.pitchH / 2 - 2);
  // Wingers and strikers make a run in behind when the ball is on their side.
  if (!p.keeper && p.index >= 8 && Math.sign(ball.y) === Math.sign(p.homeY)) {
    x = clamp(x + dir * 10, -CFG.pitchW / 2 + 2, CFG.pitchW / 2 - 2);
  }
  return { x, y };
}

function defendingSpot(p, ball, world) {
  // Fall back between ball and own goal — but HOLD THE SHAPE: only a
  // small shift toward the ball, or all ten defenders collapse onto the
  // carrier and no lane ever opens.
  const dir = p.team === 'home' ? world.attackDir : -world.attackDir;
  const ownGoalX = -dir * CFG.pitchW / 2;
  const depth = Math.abs(p.homeX - ownGoalX); // how far upfield the anchor sits
  const gx = ownGoalX + dir * depth * 0.8;
  const x = clamp(gx + (ball.x - gx) * 0.2, -CFG.pitchW / 2 + 2, CFG.pitchW / 2 - 2);
  const y = clamp(p.homeY * 0.75 + ball.y * 0.25, -CFG.pitchH / 2 + 2, CFG.pitchH / 2 - 2);
  return { x, y };
}

export function stepAI(teams, ball, world, dt, controlled) {
  const carrier = ball.owner;
  // A keeper holding the ball clears it upfield after a beat — a keeper
  // who keeps the ball forever would stall the match.
  if (carrier && carrier.keeper && Math.random() < dt * 0.8) {
    const upX = carrier.team === 'home' ? CFG.pitchW * 0.3 : -CFG.pitchW * 0.3;
    kick(ball, upX, (Math.random() - 0.5) * 40, 24, 4);
    pushTicker(world, `CLEARANCE — #1 ${carrier.name.toUpperCase()}`);
    return;
  }
  // The away carrier plays football too: shoot in range, pass when pressed.
  // (The home carrier is always the human-controlled player, so the home
  // side needs no carrier AI here.)
  if (carrier && carrier.team === 'away' && !carrier.keeper && !carrier.sliding) {
    const gx = attackGoalX('away', world);
    const dGoal = dist(carrier.x, carrier.y, gx, 0);
    const presser = nearestTo(teams.home, ball.x, ball.y, false);
    if (dGoal < 30 && Math.random() < dt * 1.6) {
      const aimY = (Math.random() - 0.5) * CFG.goalW * 0.7;
      kick(ball, gx, aimY, CFG.shotSpeed * (0.7 + Math.random() * 0.3), 3 + Math.random() * 5);
      world.stats.shots.away++;
      pushTicker(world, `SHOT — #${carrier.number} BINTANG`);
    } else if (presser.dist < 2.5 && Math.random() < dt * 4) {
      const target = bestPassTarget(teams.away, carrier, Math.sign(gx - carrier.x), 0, teams.home);
      if (target) {
        kick(ball, target.x, target.y, CFG.passSpeed, 0.6);
        ball.target = target;
        world.stats.passes.away++;
        world.stats.passOk.away++;
      }
    }
  }
  for (const key of ['home', 'away']) {
    const team = teams[key];
    const hasBall = carrier && carrier.team === key;
    const press = nearestTo(team, ball.x, ball.y, true);
    for (const p of team.players) {
      if (p === controlled) continue;
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.protect > 0) p.protect -= dt;
      if (p.sliding > 0) { p.sliding -= dt; continue; }
      if (p.keeper) { stepKeeper(p, ball, world, dt); continue; }
      let tx, ty, sprint = false;
      // Loose ball: the nearest outfielder of each team hunts it down.
      // (Without this, a ball that stops in midfield is ignored forever
      // — the press only fires when someone carries it.)
      if (!carrier && p === press.player && press.dist < 30) {
        const dx = ball.x - p.x, dy = ball.y - p.y;
        if (Math.hypot(dx, dy) > 1.2) movePlayer(p, dx, dy, dt, true);
        else { p.vx *= 0.85; p.vy *= 0.85; }
        continue;
      }
      // Tackle: a defender tight on the carrier lunges for the ball.
      // Only the presser tries, and only with a cooldown, so steals are
      // earned, not constant. A carrier fresh off winning the ball has
      // a grace window — tackles during it whiff.
      if (!hasBall && carrier && carrier.protect <= 0 && p.tackleCd <= 0 && dist(p.x, p.y, ball.x, ball.y) < 1.8) {
        p.tackleCd = 2.5;
        p.sliding = 0.35;
        if (Math.random() < 0.35) {
          ball.owner = p;
          ball.vx = 0; ball.vy = 0;
          p.protect = 1.2;
          world.stats.tackles[key]++;
          pushTicker(world, `TACKLE — #${p.number} ${p.name.toUpperCase()} WINS IT`);
        }
        continue;
      }
      if (p === carrier) {
        // The carrier dribbles at the goal he attacks, veering away from
        // the nearest opponent when one closes in — he does not shuffle
        // back to his formation anchor with the ball.
        const gx = attackGoalX(key, world);
        const opp = nearestTo(teams[key === 'home' ? 'away' : 'home'], p.x, p.y, false);
        let ty = p.y * 0.6;
        if (opp.dist < 5) ty = clamp(p.y + (p.y >= opp.player.y ? 7 : -7), -CFG.pitchH / 2 + 3, CFG.pitchH / 2 - 3);
        const cdx = gx - p.x, cdy = ty - p.y;
        if (Math.hypot(cdx, cdy) > 1.2) movePlayer(p, cdx, cdy, dt, p.stamina > 40);
        else { p.vx *= 0.85; p.vy *= 0.85; }
        continue;
      }
      if (hasBall) {
        const spot = attackingSpot(p, ball, world);
        tx = spot.x; ty = spot.y;
      } else if (carrier && p === press.player && press.dist < 26) {
        // Press: the nearest outfielder hunts the carrier — but he only
        // sprints once close in, so the carrier can build in midfield
        // instead of being run down from 25 metres every time.
        tx = ball.x; ty = ball.y; sprint = press.dist < 10;
      } else {
        const spot = defendingSpot(p, ball, world);
        tx = spot.x; ty = spot.y;
      }
      const dx = tx - p.x, dy = ty - p.y;
      if (Math.hypot(dx, dy) > 1.2) movePlayer(p, dx, dy, dt, sprint);
      else { p.vx *= 0.85; p.vy *= 0.85; }
    }
  }
}

function stepKeeper(p, ball, world, dt) {
  const dir = p.team === 'home' ? world.attackDir : -world.attackDir;
  const ownGoalX = -dir * CFG.pitchW / 2; // the goal this keeper defends this half
  // Challenge: a carrier dribbling onto the keeper gets challenged —
  // nobody walks the ball over the line unopposed.
  if (ball.owner && ball.owner.team !== p.team && ball.owner.protect <= 0 && dist(p.x, p.y, ball.x, ball.y) < 2.5 && Math.random() < dt * 2) {
    ball.owner = p;
    ball.vx = 0; ball.vy = 0;
    p.protect = 1.2;
    world.stats.tackles[p.team]++;
    pushTicker(world, `SMOTHERED — #1 ${p.name.toUpperCase()}`);
    return;
  }
  const ballComing = Math.abs(ball.vx) > 8 && Math.sign(ball.vx) === -dir;
  const danger = Math.abs(ball.x - ownGoalX) < 26;
  let tx = ownGoalX + dir * 1.6;
  let ty = clamp(ball.y * 0.45, -CFG.goalW / 2 + 0.5, CFG.goalW / 2 - 0.5);
  if (ballComing && danger) {
    // Dive: charge at the ball's line to cut the shot down.
    tx = ball.x - dir * 1.2;
    ty = ball.y;
  }
  const dx = tx - p.x, dy = ty - p.y;
  if (Math.hypot(dx, dy) > 0.3) movePlayer(p, dx, dy, dt, ballComing && danger);
  else { p.vx *= 0.85; p.vy *= 0.85; }
}

// Best pass target: the teammate furthest upfield in the facing direction
// who is not marked tight, preferring a lane toward goal. Direction is a
// score, not a filter: a defender who just won the ball deep must be
// allowed to play it backwards to a free teammate — a hard forward-only
// filter left him with no target at all.
export function bestPassTarget(team, from, faceX, faceY, opponents) {
  let best = null, bs = -Infinity;
  for (const p of team.players) {
    if (p === from || p.keeper) continue;
    const dx = p.x - from.x, dy = p.y - from.y;
    const d = Math.hypot(dx, dy);
    if (d < 3 || d > 48) continue;
    const align = (dx * faceX + dy * faceY) / d; // 1 = straight where we face
    let mark = 0;
    for (const o of opponents.players) mark = Math.max(mark, 8 - dist(o.x, o.y, p.x, p.y));
    const progress = dx * faceX + dy * faceY; // metres gained toward goal
    // Forward lanes are worth far more than safety: a marked forward pass
    // still beats a free backward one, or the ball never leaves midfield.
    const score = align * 2.5 + progress * 0.05 + (d > 12 ? 0.4 : 0) - Math.max(0, mark) * 0.2;
    if (score > bs) { bs = score; best = p; }
  }
  return best;
}

// Keeper save check on a shot: can the keeper reach the ball's line in time?
export function keeperSaveChance(keeper, ball, goalY) {
  const d = dist(keeper.x, keeper.y, ball.x, ball.y);
  const reach = 6.5 + (keeper.stamina / 100) * 2.5;
  return d < reach ? clamp(1 - d / (reach + 6), 0.15, 0.85) : 0;
}
export const goalXFor = attackGoalX;

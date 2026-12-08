// main.js — the match itself: kickoff, the live loop, passing, shooting,
// tackling, switching, goals, halves and full-time. Also the play-test
// hook (?test=play) that plays a whole match hands-free and reports it.
import { CFG, clamp, dist } from './config.js';
import { makeWorld, PHASE, matchMinute, clockText, pushTicker, recordGoal, isFullTime, isHalfTime } from './world.js';
import { makeBall, resetBall, kick, stepBall, goalCrossed, collidePlayerBall, ballSpeed } from './physics.js';
import { makeTeams, placeFormation, nearestTo, autoSub, drainStamina } from './players.js';
import { stepAI, bestPassTarget, keeperSaveChance } from './ai.js';
import { makeInput } from './input.js';
import { makeCamera, updateCamera, project } from './camera.js';
import { render } from './render.js';
import { drawHUD, drawMenu, drawGoalBanner, drawFullTime } from './hud.js';
import { makeAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const TEST = params.get('test');

function resize() {
  canvas.width = 1280; canvas.height = 720;
  canvas.style.width = '100vw'; canvas.style.height = '100vh';
}
resize();

const game = {
  world: makeWorld(),
  teams: makeTeams(),
  ball: makeBall(),
  cam: makeCamera(),
  input: makeInput(),
  audio: makeAudio(),
  controlled: null,
  charge: 0, chargeT: 0,
  wide: false,
  shotMode: null, shotFrozen: false,
  auto: null, // autopilot for the play-test hook
  testLog: [],
};
game.controlled = game.teams.home.players[9];
placeFormation(game.teams, 1);
resetBall(game.ball, 0, 0);

function logTest(msg) {
  game.testLog.push(msg);
  const el = document.getElementById('test-result');
  if (el) el.textContent = JSON.stringify({ log: game.testLog, score: game.world.score, clock: clockText(game.world), phase: game.world.phase });
}

function kickoff(teamKey) {
  const w = game.world;
  placeFormation(game.teams, w.attackDir);
  resetBall(game.ball, 0, 0);
  const taker = game.teams[teamKey].players[9];
  taker.x = -1.5; taker.y = 0;
  game.ball.owner = taker;
  game.controlled = teamKey === 'home' ? taker : game.teams.home.players[9];
  w.phase = PHASE.PLAY; w.phaseT = 0;
  pushTicker(w, teamKey === 'home' ? 'KICK-OFF — PERSADA' : 'KICK-OFF — BINTANG');
  game.audio.whistle(false);
}

function startMatch() {
  const w = game.world;
  w.score = { home: 0, away: 0 };
  w.clockReal = 0; w.half = 1; w.attackDir = 1;
  w.ticker = []; w.events = []; w.goalFlash = 0; w.lastGoal = null;
  w.stats = {
    possession: { home: 50, away: 50 }, shots: { home: 0, away: 0 },
    passes: { home: 0, away: 0 }, passOk: { home: 0, away: 0 },
    tackles: { home: 0, away: 0 }, goals: { home: [], away: [] },
    staminaAvg: { home: 100, away: 100 },
  };
  for (const key of ['home', 'away']) for (const p of game.teams[key].players) { p.stamina = 100; p.goals = 0; p.subbed = false; }
  game.charge = 0;
  kickoff('home');
  logTest('match started');
}

function doPass() {
  const c = game.controlled, ball = game.ball;
  if (!c || ball.owner !== c) return;
  const team = game.teams[c.team];
  const opp = game.teams[c.team === 'home' ? 'away' : 'home'];
  const fx = Math.cos(c.face), fy = Math.sin(c.face);
  const target = bestPassTarget(team, c, fx, fy, opp);
  const w = game.world;
  w.stats.passes[c.team]++;
  if (target) {
    const tired = c.stamina < 30;
    const err = tired ? 3.5 : 1.2;
    kick(ball, target.x + (Math.random() - 0.5) * err * 2, target.y + (Math.random() - 0.5) * err * 2, CFG.passSpeed, 0.6);
    ball.target = target;
    w.stats.passOk[c.team]++;
    pushTicker(w, `PASS — #${c.number} → #${target.number}`);
    game.audio.pass();
    game.controlled = target;
  } else {
    kick(ball, c.x + fx * 14, c.y + fy * 14, CFG.passSpeed * 0.7, 0.5);
    game.audio.pass();
  }
}

function doShoot(power) {
  const c = game.controlled, ball = game.ball;
  if (!c || ball.owner !== c) return;
  const w = game.world;
  const dir = c.team === 'home' ? w.attackDir : -w.attackDir;
  const gx = dir > 0 ? CFG.pitchW / 2 : -CFG.pitchW / 2;
  const aimY = (Math.random() - 0.5) * CFG.goalW * (0.35 + power * 0.5); // power costs accuracy
  const speed = CFG.shotSpeed * (0.7 + power * 0.5);
  kick(ball, gx, aimY, speed, 5 + power * 8);
  w.stats.shots[c.team]++;
  pushTicker(w, `SHOT — #${c.number} ${power > 0.7 ? 'POWER' : 'PLACED'}`);
  game.audio.kick(power);
  game.cam.shake = 0.5;
}

function doTackle() {
  const c = game.controlled, ball = game.ball;
  if (!c || c.tackleCd > 0) return;
  c.tackleCd = 1.2; c.sliding = 0.45;
  const w = game.world;
  if (ball.owner && ball.owner.team !== c.team && dist(c.x, c.y, ball.x, ball.y) < 3.2) {
    // A tackle is a gamble, not a guarantee: a mistimed lunge slides
    // past and leaves the tackler out of the play. A carrier fresh off
    // winning the ball cannot be tackled during the grace window.
    if (ball.owner.protect > 0) {
      pushTicker(w, `TACKLE MISSED — #${c.number}`);
    } else if (Math.random() < 0.65) {
      ball.owner = c;
      ball.vx = 0; ball.vy = 0;
      c.protect = 1.2;
      w.stats.tackles[c.team]++;
      pushTicker(w, `TACKLE — #${c.number} WINS IT`);
      game.audio.kick(0.4);
    } else {
      pushTicker(w, `TACKLE MISSED — #${c.number}`);
    }
  }
}

function switchPlayer() {
  const ball = game.ball;
  const team = game.teams.home;
  const near = nearestTo(team, ball.x, ball.y, false);
  if (near.player && near.player !== game.controlled) {
    game.controlled = near.player;
    pushTicker(game.world, `SWITCH — #${near.player.number} ${near.player.name.toUpperCase()}`);
  }
}

function stepMatch(dt) {
  const w = game.world, ball = game.ball;
  if (w.phase === PHASE.PLAY) {
    w.clockReal += dt;
    w.goalFlash = Math.max(0, w.goalFlash - dt * 0.25);
    // Possession ledger: who holds the ball.
    if (ball.owner) {
      const k = ball.owner.team;
      w.stats.possession[k] = clamp(w.stats.possession[k] + dt * 0.25, 0, 100);
      w.stats.possession[k === 'home' ? 'away' : 'home'] = 100 - w.stats.possession[k];
    }
  }
  if (w.phase === PHASE.GOAL) {
    w.phaseT += dt;
    w.goalFlash = Math.max(0, w.goalFlash - dt * 0.2);
    if (w.phaseT > 4) kickoff(w.lastGoal && w.lastGoal.team === 'home' ? 'away' : 'home');
    return;
  }
  if (w.phase === PHASE.HALF) {
    w.phaseT += dt;
    if (w.phaseT > 3) { w.half = 2; w.attackDir = -1; kickoff('away'); }
    return;
  }
  if (w.phase !== PHASE.PLAY) return;

  // --- controlled player + the rest of the pitch ---
  stepControlled(dt);
  stepAI(game.teams, ball, w, dt, game.controlled);
  // Control follows the ball: if a home teammate wins it far from the
  // player you control, you take over the new carrier.
  if (ball.owner && ball.owner.team === 'home' && game.controlled !== ball.owner
      && dist(game.controlled.x, game.controlled.y, ball.x, ball.y) > 12) {
    game.controlled = ball.owner;
  }

  // Ball: dribble with its owner, else physics.
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.face) * 1.1;
    ball.y = o.y + Math.sin(o.face) * 1.1;
    ball.z = 0;
    ball.vx = o.vx; ball.vy = o.vy;
    ball.trail.unshift({ x: ball.x, y: ball.y, z: 0 });
    if (ball.trail.length > 14) ball.trail.pop();
  } else {
    stepBall(ball, dt);
    // Loose-ball pickup: the nearest player in range takes it — but a
    // fast ball cannot be trapped. Only a slow ball, or a pass arriving
    // at its intended receiver, can be picked up; a rocket flies on.
    let picker = null, pd = Infinity;
    for (const key of ['home', 'away']) {
      const near = nearestTo(game.teams[key], ball.x, ball.y, false);
      if (near.dist < pd) { pd = near.dist; picker = near.player; }
    }
    if (picker && pd < 1.6 && ball.z < 1.2 && (ballSpeed(ball) < 10 || ball.target === picker)) {
      ball.owner = picker;
      picker.protect = 0.8; // a receiver gets a beat to play the ball
      if (ball.target && ball.target === picker) pushTicker(w, `PASS COMPLETE — #${picker.number}`);
      ball.target = null;
      if (picker.team === 'home') game.controlled = picker;
    }
    for (const key of ['home', 'away']) for (const p of game.teams[key].players) collidePlayerBall(p, ball);
  }
  // Keeper save: ONE roll per shot, as the ball closes on the line —
  // a roll every step would save nearly everything.
  if (!ball.owner && ballSpeed(ball) > 14) {
    for (const key of ['home', 'away']) {
      const k = game.teams[key].players[0];
      // The goal this keeper defends flips at half-time.
      const ownGoalX = (key === 'home' ? -w.attackDir : w.attackDir) * CFG.pitchW / 2;
      if (Math.abs(ball.x - ownGoalX) < 3.5 && Math.abs(ball.y) < CFG.goalW / 2 + 1 && !ball.saveRolled) {
        ball.saveRolled = true;
        const ch = keeperSaveChance(k, ball, ball.y) * 0.6;
        if (Math.random() < ch) {
          kick(ball, ball.x + (Math.random() - 0.5) * 20, ball.y + (Math.random() < 0.5 ? -14 : 14), 12, 2);
          pushTicker(w, `SAVE! — #1 ${k.name.toUpperCase()}`);
          game.audio.kick(0.5);
        }
        break;
      }
    }
  }
  // Goal? goalCrossed names the goal by its end ('home' = -x goal,
  // 'away' = +x goal); which team scores depends on who attacks that
  // end this half — the ends swap at half-time.
  const crossed = goalCrossed(ball);
  if (crossed) {
    const scoring = crossed === 'away'
      ? (w.attackDir > 0 ? 'home' : 'away')
      : (w.attackDir < 0 ? 'home' : 'away');
    const scorer = ball.owner || game.controlled || game.teams[scoring].players[9];
    const shooter = game.teams[scoring].players.find((p) => dist(p.x, p.y, ball.x - Math.sign(ball.x) * 20, ball.y) < 30) || scorer;
    shooter.goals = (shooter.goals || 0) + 1;
    recordGoal(w, scoring, shooter, ball.z > 2 ? 'VOLLEY' : 'FINISH');
    w.phase = PHASE.GOAL; w.phaseT = 0;
    game.cam.shake = 1;
    game.audio.cheer();
    game.audio.whistle(false);
    logTest(`GOAL ${scoring} ${w.score.home}-${w.score.away} at ${clockText(w)}`);
    return;
  }
  // Half-time / full-time.
  if (isFullTime(w)) {
    w.phase = PHASE.FULL;
    game.audio.whistle(true);
    game.audio.cheer();
    finishStats();
    pushTicker(w, `FULL-TIME — PERSADA ${w.score.home}–${w.score.away} BINTANG`);
    logTest(`FULL-TIME ${w.score.home}-${w.score.away}`);
  } else if (isHalfTime(w)) {
    w.phase = PHASE.HALF; w.phaseT = 0;
    pushTicker(w, 'HALF-TIME');
    game.audio.whistle(true);
    logTest(`HALF-TIME ${w.score.home}-${w.score.away}`);
  }
  // Stamina subs.
  for (const key of ['home', 'away']) {
    const sub = autoSub(game.teams[key], w);
    if (sub) pushTicker(w, `SUB — #${sub.number} FRESH LEGS (${key === 'home' ? 'PRS' : 'BJK'})`);
  }
}

function finishStats() {
  const w = game.world;
  for (const key of ['home', 'away']) {
    let sum = 0;
    for (const p of game.teams[key].players) sum += p.stamina;
    w.stats.staminaAvg[key] = sum / 11;
  }
}

function stepControlled(dt) {
  const inp = game.input, c = game.controlled, ball = game.ball;
  if (!c) return;
  if (c.tackleCd > 0) c.tackleCd -= dt;
  if (c.protect > 0) c.protect -= dt;
  if (c.sliding > 0) {
    c.sliding -= dt;
    c.x = clamp(c.x + Math.cos(c.face) * 14 * dt, -CFG.pitchW / 2 - 1, CFG.pitchW / 2 + 1);
    c.y = clamp(c.y + Math.sin(c.face) * 14 * dt, -CFG.pitchH / 2 - 1, CFG.pitchH / 2 + 1);
    return;
  }
  // Import movePlayer lazily via the module scope (defined below).
  moveControlled(c, inp.moveX, inp.moveY, dt, inp.sprint);
  if (inp.consume('passQueued')) doPass();
  if (inp.consume('tackleQueued')) doTackle();
  if (inp.consume('switchQueued')) switchPlayer();
  // Shooting: hold Space to charge, release to shoot.
  const charging = inp.shootHeld && ball.owner === c;
  if (charging) {
    game.chargeT = Math.min(CFG.maxCharge, game.chargeT + dt);
    game.charge = game.chargeT / CFG.maxCharge;
  } else if (game.chargeT > 0.08 && ball.owner === c) {
    doShoot(clamp(game.chargeT / CFG.maxCharge, 0.1, 1));
    game.chargeT = 0; game.charge = 0;
  } else {
    game.chargeT = 0; game.charge = 0;
  }
}

// Movement helper kept separate so stepMatch stays readable.
import { movePlayer as _movePlayer } from './players.js';
function moveControlled(c, dx, dy, dt, sprint) {
  if (Math.hypot(dx, dy) < 0.01) { c.vx *= 0.8; c.vy *= 0.8; drainStamina(c, dt, false); return; }
  _movePlayer(c, dx, dy, dt, sprint);
}

// --- Autopilot (play-test only): drives the home team toward goal,
// passes when marked, shoots in range — proves a match can be played
// start to finish with no human at the keyboard. ---
function autopilot(dt) {
  const c = game.controlled, ball = game.ball, w = game.world;
  if (!c || w.phase !== PHASE.PLAY) return;
  if (game.auto.passCd > 0) game.auto.passCd -= dt;
  const dir = w.attackDir;
  const gx = dir > 0 ? CFG.pitchW / 2 : -CFG.pitchW / 2;
  const inp = game.input;
  const opp = game.teams.away;
  const nearestOpp = nearestTo(opp, c.x, c.y, false).dist;
  if (ball.owner === c) {
    const dGoal = dist(c.x, c.y, gx, 0);
    if (dGoal < 26) {
      // Charge a shot briefly, then release — keep dribbling at the goal
      // while charging, or the presser walks up and takes it.
      if (!game.auto.charging) { game.auto.charging = true; game.auto.t = 0; inp.keys.add('Space'); inp.shootHeld = true; inp.shootStart = performance.now() - 500; }
      game.auto.t += dt;
      if (game.auto.t > 0.3) { inp.keys.delete('Space'); inp.shootHeld = false; game.auto.charging = false; }
      inp.moveX = clamp(gx - c.x, -1, 1); inp.moveY = clamp((0 - c.y) * 0.2, -1, 1);
      inp.sprint = false;
    } else if (nearestOpp < 4 && game.auto.passCd <= 0) {
      // Pressed: lay it off — but at most once every 1.5 s, so the defence
      // gets a real chance to win the ball between passes.
      inp.passQueued = true;
      game.auto.passCd = 1.5;
      inp.moveX = dir; inp.moveY = 0;
    } else {
      // Dribble at the goal like the AI carrier does: veer away from the
      // nearest opponent instead of running straight into the defence.
      const oppNear = nearestTo(opp, c.x, c.y, false);
      let ty = c.y * 0.6;
      if (oppNear.dist < 5) ty = clamp(c.y + (c.y >= oppNear.player.y ? 7 : -7), -CFG.pitchH / 2 + 3, CFG.pitchH / 2 - 3);
      inp.moveX = clamp(gx - c.x, -1, 1); inp.moveY = clamp(ty - c.y, -1, 1);
      inp.sprint = c.stamina > 40;
    }
  } else {
    // Chase the ball — always, not only when nearest: a loose ball in
    // midfield must be hunted, or the match stalls. Slide-tackle when
    // close enough to win it.
    inp.moveX = clamp(ball.x - c.x, -1, 1); inp.moveY = clamp(ball.y - c.y, -1, 1);
    inp.sprint = c.stamina > 40;
    if (ball.owner && ball.owner.team !== 'home' && dist(c.x, c.y, ball.x, ball.y) < 3) {
      inp.tackleQueued = true;
    }
  }
}

// --- Main loop ---
let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const w = game.world;
  if (game.shotFrozen) {
    // Frozen deterministic frame for screenshots.
    updateCamera(game.cam, game.controlled.x, game.controlled.y, game.ball.x, game.ball.y, game.cam.dir, 0.016, game.cam.wide);
    render(ctx, game, now / 1000);
    drawHUD(ctx, game);
    if (w.phase === PHASE.GOAL) drawGoalBanner(ctx, game, now / 1000);
    if (w.phase === PHASE.FULL) drawFullTime(ctx, game);
    return;
  }
  if (TEST === 'play' && !game.auto) {
    game.auto = { charging: false, t: 0, passCd: 0 };
    startMatch();
    logTest('autopilot on');
  }
  // Global keys.
  if (game.input.wasPressed('KeyP') && (w.phase === PHASE.PLAY || w.phase === PHASE.PAUSED)) {
    w.phase = w.phase === PHASE.PAUSED ? PHASE.PLAY : PHASE.PAUSED;
  }
  if (game.input.wasPressed('KeyR') && (w.phase === PHASE.FULL || w.phase === PHASE.PLAY || w.phase === PHASE.PAUSED)) startMatch();
  if (game.input.wasPressed('Enter') && w.phase === PHASE.MENU) startMatch();
  if (game.input.wasPressed('KeyC')) game.wide = !game.wide;
  if (w.phase === PHASE.MENU || w.phase === PHASE.PAUSED) {
    render(ctx, game, now / 1000);
    drawHUD(ctx, game);
    if (w.phase === PHASE.MENU) drawMenu(ctx, game);
    else { ctx.fillStyle = 'rgba(2,6,23,0.6)'; ctx.fillRect(0, 0, 1280, 720); ctx.fillStyle = '#fff'; ctx.font = 'bold 40px Arial'; ctx.textAlign = 'center'; ctx.fillText('PAUSED — press P to resume', 640, 360); }
    return;
  }
  if (w.phase === PHASE.FULL) {
    render(ctx, game, now / 1000);
    drawHUD(ctx, game);
    drawFullTime(ctx, game);
    return;
  }
  if (TEST === 'play') autopilot(dt);
  else game.input.poll(); // real keyboard: refresh move/sprint intents
  // Fast-forward the play-test: simulate in fixed steps so virtual time
  // in headless Chrome finishes a 4-minute match quickly.
  if (TEST === 'play') {
    acc += dt * 14; // 14x fast-forward
    const step = 1 / 60;
    let n = 0;
    while (acc >= step && n < 4000) { stepMatch(step); acc -= step; n++; }
    if (w.phase === PHASE.FULL) {
      const el = document.getElementById('test-result');
      if (el && !el.dataset.done) {
        el.dataset.done = '1';
        logTest(`DONE score=${w.score.home}-${w.score.away} clock=${clockText(w)} events=${w.events.length}`);
      }
    }
  } else {
    stepMatch(dt);
  }
  const c = game.controlled || game.teams.home.players[9];
  const dir = c.team === 'home' ? w.attackDir : -w.attackDir;
  updateCamera(game.cam, c.x, c.y, game.ball.x, game.ball.y, dir, dt, game.wide);
  render(ctx, game, now / 1000);
  drawHUD(ctx, game);
  if (w.phase === PHASE.GOAL) drawGoalBanner(ctx, game, now / 1000);
  if (w.phase === PHASE.HALF) {
    ctx.fillStyle = 'rgba(2,6,23,0.55)'; ctx.fillRect(0, 300, 1280, 120);
    ctx.fillStyle = '#facc15'; ctx.font = 'bold 52px Arial'; ctx.textAlign = 'center';
    ctx.fillText('HALF-TIME', 640, 360);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 26px Arial';
    ctx.fillText(`PERSADA ${w.score.home} – ${w.score.away} BINTANG`, 640, 398);
  }
}

// Mouse: menu + full-time buttons.
canvas.addEventListener('click', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * (1280 / r.width);
  const y = (e.clientY - r.top) * (720 / r.height);
  const w = game.world;
  if (w.phase === PHASE.MENU && x > 530 && x < 750 && y > 392 && y < 444) startMatch();
  if (w.phase === PHASE.FULL && x > 530 && x < 750 && y > 624 && y < 676) startMatch();
});

// --- Synchronous play-test (runs at boot when ?test=play) ---
// Drives the whole match with the autopilot in fixed 1/60 steps, so the
// result does not depend on rAF timing in headless Chrome: the page
// reports DONE (or NOT-FULL) in #test-result as soon as it loads.
function runPlayTestSync() {
  game.auto = { charging: false, t: 0, passCd: 0 };
  startMatch();
  logTest('autopilot on');
  const step = 1 / 60;
  let n = 0;
  let lastSnap = -1;
  while (game.world.phase !== PHASE.FULL && n < 30000) {
    autopilot(step);
    stepMatch(step);
    n++;
    // Snapshot every 30 real seconds so a scoreless stretch can be read.
    const bucket = Math.floor(game.world.clockReal / 30);
    if (bucket !== lastSnap) {
      lastSnap = bucket;
      const b = game.ball;
      logTest(`SNAP t=${clockText(game.world)} score=${game.world.score.home}-${game.world.score.away} shots=${game.world.stats.shots.home}-${game.world.stats.shots.away} ball=(${b.x.toFixed(0)},${b.y.toFixed(0)}) owner=${b.owner ? b.owner.team + '#' + b.owner.number : 'loose'} ctrl=#${game.controlled.number} stam=${Math.round(game.controlled.stamina)}`);
    }
  }
  const w = game.world;
  if (w.phase === PHASE.FULL) {
    logTest(`DONE steps=${n} score=${w.score.home}-${w.score.away} clock=${clockText(w)} shots=${w.stats.shots.home}-${w.stats.shots.away} passes=${w.stats.passes.home}-${w.stats.passes.away} tackles=${w.stats.tackles.home}-${w.stats.tackles.away} events=${w.events.length}`);
  } else {
    logTest(`NOT-FULL steps=${n} phase=${w.phase} score=${w.score.home}-${w.score.away} clock=${clockText(w)}`);
  }
  document.title = `DERBY CHASE — playtest ${w.score.home}-${w.score.away} ${w.phase}`;
}

// Boot.
if (TEST === 'play') {
  runPlayTestSync();
} else if (SHOT) {
  applyShot(game, SHOT);
} else {
  // Idle attract scene behind the menu: teams in shape, ball at centre.
  game.world.phase = PHASE.MENU;
  game.cam.x = -14; game.cam.y = 0; game.cam.dir = 1;
  game.ball.x = 0; game.ball.y = 0;
}
document.getElementById('test-result').textContent = JSON.stringify(TEST === 'play'
  ? { phase: game.world.phase, shot: SHOT || null, test: TEST || null, log: game.testLog, score: game.world.score, clock: clockText(game.world) }
  : { phase: game.world.phase, shot: SHOT || null, test: TEST || null });
requestAnimationFrame(frame);

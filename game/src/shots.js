// shots.js — deterministic screenshot mode. ?shot=cover|wide|goal|fulltime
// builds one exact frozen state from the game's own code (no input, no
// randomness beyond a fixed seed) so each screenshot is a real render of
// the game at a named moment of one coherent match: 78′ 2–1, wide view,
// the third goal, then full-time 3–1.
import { CFG } from './config.js';
import { placeFormation } from './players.js';
import { PHASE, recordGoal } from './world.js';

function scatter(game, seed) {
  // Fixed pseudo-random spread of players around their anchors.
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (const key of ['home', 'away']) {
    for (const p of game.teams[key].players) {
      p.x = p.homeX + (rnd() - 0.5) * 14;
      p.y = p.homeY + (rnd() - 0.5) * 12;
      p.stamina = 55 + rnd() * 40;
    }
  }
}

function setScore(game, home, away, minute, half) {
  game.world.score.home = home;
  game.world.score.away = away;
  game.world.clockReal = (minute / CFG.matchMinutes) * (CFG.halfRealSeconds * 2);
  game.world.half = half;
  game.world.attackDir = half === 1 ? 1 : -1;
}

export function applyShot(game, mode) {
  const { world, teams, ball } = game;
  world.phase = PHASE.PLAY;
  if (mode === 'cover') {
    // 78′, PERSADA 2–1, #9 about to shoot: ball at his feet, charge on,
    // keeper set, a through-ball lane open, crowd behind both goals.
    // Second half: PERSADA attacks the LEFT goal (attackDir -1).
    setScore(game, 2, 1, 78.4, 2);
    placeFormation(teams, game.world.attackDir);
    scatter(game, 78);
    const nine = teams.home.players[9];
    nine.x = -30; nine.y = -6; nine.stamina = 62;
    game.controlled = nine;
    ball.x = -31.5; ball.y = -6; ball.owner = nine;
    game.charge = 0.72;
    game.chargeT = 0.72;
    const keeper = teams.away.players[0];
    keeper.x = -CFG.pitchW / 2 + 1.5; keeper.y = -1;
    const winger = teams.home.players[8];
    winger.x = -38; winger.y = -20;
    // Depth layers so the chase-cam frame is full: a midfielder and a
    // defender between the lens and the shot, a marker tight on #9.
    const six = teams.home.players[5]; six.x = -22; six.y = -14; six.stamina = 70;
    const eight = teams.home.players[7]; eight.x = -18; eight.y = 9; eight.stamina = 58;
    const marker = teams.away.players[3]; marker.x = -26; marker.y = -3; marker.stamina = 66;
    const fullback = teams.away.players[1]; fullback.x = -20; fullback.y = 16; fullback.stamina = 74;
    world.ticker = [
      { min: '78′', text: 'THROUGH BALL — #9 IN BEHIND' },
      { min: '71′', text: 'GOAL — #9 VOLLEY' },
      { min: '54′', text: 'GOAL — #10 HEADER' },
      { min: '23′', text: 'GOAL — #7 BINTANG' },
    ];
    world.stats.passes.home = 214; world.stats.passOk.home = 181;
    world.stats.passes.away = 198; world.stats.passOk.away = 166;
    world.stats.shots.home = 11; world.stats.shots.away = 7;
    world.stats.possession.home = 54; world.stats.possession.away = 46;
  } else if (mode === 'wide') {
    // Full pitch from the tactical camera: both goals, both shapes.
    // 80′, still 2–1 (goals 23′, 54′, 71′ all behind us).
    setScore(game, 2, 1, 80.2, 2);
    placeFormation(teams, game.world.attackDir);
    game.cam.wide = true;
    scatter(game, 80);
    ball.x = -8; ball.y = 10;
    game.controlled = teams.home.players[6];
    world.ticker = [
      { min: '80′', text: 'PERSADA HOLD THE BALL' },
      { min: '71′', text: 'GOAL — #9 VOLLEY' },
      { min: '54′', text: 'GOAL — #10 HEADER' },
      { min: '23′', text: 'GOAL — #7 BINTANG' },
    ];
  } else if (mode === 'goal') {
    // The ball has just crossed the LEFT line (2nd half, PERSADA attacks
    // left): net shaking, GOAL! banner, crowd wave.
    setScore(game, 3, 1, 84.1, 2);
    placeFormation(teams, game.world.attackDir);
    scatter(game, 84);
    ball.x = -CFG.pitchW / 2 - 1.6; ball.y = 0.8; ball.z = 1.2;
    ball.vx = -18; ball.vy = 0; ball.vz = 2;
    ball.trail = Array.from({ length: 12 }, (_, i) => ({ x: ball.x + i * 1.4, y: 0.8, z: 1.2 - i * 0.08 }));
    const nine = teams.home.players[9];
    nine.x = -CFG.pitchW / 2 + 8; nine.y = 1;
    game.controlled = nine;
    const keeper = teams.away.players[0];
    keeper.x = -CFG.pitchW / 2 + 3; keeper.y = 3.5;
    world.phase = PHASE.GOAL;
    world.phaseT = 0.6;
    world.goalFlash = 1;
    world.lastGoal = { team: 'home', scorer: nine, min: 84, kind: 'VOLLEY' };
    world.ticker = [
      { min: '84′', text: 'GOAL — #9 VOLLEY' },
      { min: '78′', text: 'THROUGH BALL — #9 IN BEHIND' },
      { min: '71′', text: 'GOAL — #9 VOLLEY' },
      { min: '54′', text: 'GOAL — #10 HEADER' },
    ];
    world.stats.shots.home = 14; world.stats.shots.away = 7;
    world.stats.goals.home = [
      { scorer: teams.home.players[9], min: 71, kind: 'VOLLEY' },
      { scorer: teams.home.players[7], min: 54, kind: 'HEADER' },
      { scorer: nine, min: 84, kind: 'VOLLEY' },
    ];
    world.stats.goals.away = [{ scorer: teams.away.players[8], min: 23, kind: 'FINISH' }];
  } else if (mode === 'fulltime') {
    // Full-time debrief: 3–1, six stat tiles, MOTM, rematch button.
    setScore(game, 3, 1, 90, 2);
    game.world.phase = PHASE.FULL;
    world.stats.shots.home = 16; world.stats.shots.away = 9;
    world.stats.passes.home = 312; world.stats.passOk.home = 268;
    world.stats.passes.away = 287; world.stats.passOk.away = 231;
    world.stats.tackles.home = 14; world.stats.tackles.away = 11;
    world.stats.possession.home = 56; world.stats.possession.away = 44;
    world.stats.staminaAvg.home = 61; world.stats.staminaAvg.away = 58;
    world.stats.goals.home = [
      { scorer: teams.home.players[9], min: 71, kind: 'VOLLEY' },
      { scorer: teams.home.players[7], min: 54, kind: 'HEADER' },
      { scorer: teams.home.players[9], min: 84, kind: 'VOLLEY' },
    ];
    world.stats.goals.away = [{ scorer: teams.away.players[8], min: 23, kind: 'FINISH' }];
    teams.home.players[9].goals = 2;
    teams.home.players[7].goals = 1;
    teams.away.players[8].goals = 1;
    world.ticker = [{ min: '90′', text: 'FULL-TIME — PERSADA 3–1 BINTANG' }];
  }
  // Camera: sit behind the controlled player, looking at the goal.
  const c = game.controlled || teams.home.players[9];
  game.cam.x = c.x - (c.team === 'home' ? world.attackDir : -world.attackDir) * 13;
  game.cam.y = c.y * 0.7;
  game.cam.dir = c.team === 'home' ? world.attackDir : -world.attackDir;
  game.shotMode = mode;
  game.shotFrozen = true;
  document.title = `DERBY CHASE — shot ${mode}`;
}

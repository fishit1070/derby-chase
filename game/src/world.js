// world.js — the pitch, the two teams and their formations.
// Owns the match state machine: kickoff -> playing -> goal -> kickoff ->
// half-time -> second half -> full-time, plus the stats ledger.
import { CFG, clamp } from './config.js';

export const PHASE = { MENU: 'menu', PLAY: 'play', GOAL: 'goal', HALF: 'half', FULL: 'full', PAUSED: 'paused' };

export function makeWorld() {
  const w = {
    phase: PHASE.MENU, phaseT: 0, half: 1,
    clockReal: 0,                 // real seconds played (excludes celebrations)
    score: { home: 0, away: 0 },
    attackDir: 1,                // home attacks +x in half 1, swaps at half-time
    ticker: [],                  // {min, text} newest first, max 5
    stats: {
      possession: { home: 50, away: 50 }, shots: { home: 0, away: 0 },
      passes: { home: 0, away: 0 }, passOk: { home: 0, away: 0 },
      tackles: { home: 0, away: 0 }, goals: { home: [], away: [] },
      staminaAvg: { home: 100, away: 100 },
    },
    goalFlash: 0,                // 0..1 crowd-wave energy after a goal
    lastGoal: null,              // {team, scorer, min, kind}
    subCount: { home: 0, away: 0 },
    events: [],                  // plain log for the play-test hook
  };
  return w;
}

// Game clock: 0..90 minutes compressed from 240 real seconds.
export function matchMinute(world) {
  return clamp((world.clockReal / (CFG.halfRealSeconds * 2)) * CFG.matchMinutes, 0, 90);
}
export function clockText(world) {
  const m = Math.floor(matchMinute(world));
  const s = Math.floor((matchMinute(world) - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
export function minuteLabel(world) {
  return `${Math.floor(matchMinute(world)) + 1}′`;
}

export function pushTicker(world, text) {
  world.ticker.unshift({ min: minuteLabel(world), text });
  if (world.ticker.length > 5) world.ticker.pop();
  world.events.push(`${clockText(world)} ${text}`);
}

export function recordGoal(world, teamKey, scorer, kind) {
  world.score[teamKey]++;
  world.stats.goals[teamKey].push({ scorer, min: Math.floor(matchMinute(world)), kind });
  world.lastGoal = { team: teamKey, scorer, min: Math.floor(matchMinute(world)), kind };
  world.goalFlash = 1;
  pushTicker(world, `GOAL — #${scorer.number} ${scorer.name.toUpperCase()} ${kind}`);
}

export function isFullTime(world) {
  return world.clockReal >= CFG.halfRealSeconds * 2;
}
export function isHalfTime(world) {
  return world.half === 1 && world.clockReal >= CFG.halfRealSeconds;
}

// physics.js — the ball: ground roll, rising shots (z height), bounces,
// goal-line crossing and player collisions. Pure numbers, no drawing.
import { CFG, clamp } from './config.js';

export function makeBall() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, trail: [], spin: 0 };
}

export function resetBall(ball, x, y) {
  ball.x = x; ball.y = y; ball.z = 0;
  ball.vx = 0; ball.vy = 0; ball.vz = 0;
  ball.owner = null; ball.trail.length = 0; ball.saveRolled = false;
}

// Kick the ball toward (tx,ty) with ground speed and an optional rise (z speed).
export function kick(ball, tx, ty, speed, rise) {
  const d = Math.hypot(tx - ball.x, ty - ball.y) || 1;
  ball.vx = ((tx - ball.x) / d) * speed;
  ball.vy = ((ty - ball.y) / d) * speed;
  ball.vz = rise || 0;
  ball.owner = null;
  ball.saveRolled = false; // the keeper gets one roll at this shot, not one per step
}

export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= 22 * dt;          // gravity pulls a rising shot down
  if (ball.z < 0) { ball.z = 0; ball.vz = -ball.vz * 0.35; } // bounce, losing energy
  const drag = ball.z > 0 ? 0.35 : 1.1;        // air drag small, ground friction moderate
  const f = Math.max(0, 1 - drag * dt);
  ball.vx *= f; ball.vy *= f;
  if (Math.hypot(ball.vx, ball.vy) < 0.4) { ball.vx = 0; ball.vy = 0; }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.35;
  ball.trail.unshift({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.pop();
  // Keep the ball inside the pitch walls (except through the goal mouths).
  const inMouth = Math.abs(ball.y) < CFG.goalW / 2;
  if (ball.x < -CFG.pitchW / 2 && !(inMouth && ball.x > -CFG.pitchW / 2 - CFG.goalDepth)) ball.x = -CFG.pitchW / 2;
  if (ball.x > CFG.pitchW / 2 && !(inMouth && ball.x < CFG.pitchW / 2 + CFG.goalDepth)) ball.x = CFG.pitchW / 2;
  if (ball.y < -CFG.pitchH / 2) ball.y = -CFG.pitchH / 2;
  if (ball.y > CFG.pitchH / 2) ball.y = CFG.pitchH / 2;
}

// Which goal, if any, has the ball just crossed? 'home' = ball in home's goal
// (away scores), 'away' = ball in away's goal (home scores), null otherwise.
export function goalCrossed(ball) {
  if (Math.abs(ball.y) > CFG.goalW / 2) return null;
  if (ball.x <= -CFG.pitchW / 2 - 0.4) return 'home';
  if (ball.x >= CFG.pitchW / 2 + 0.4) return 'away';
  return null;
}

export function ballSpeed(ball) { return Math.hypot(ball.vx, ball.vy); }

// Soft body collision: a running player nudges a loose ball — but only a
// slow one. A shot or a driven pass blasts past; letting a defender shove
// a 100 km/h ball a metre per step would kill every shot on goal.
export function collidePlayerBall(p, ball) {
  if (ball.owner) return;
  if (ballSpeed(ball) > 12) return;
  const d = Math.hypot(ball.x - p.x, ball.y - p.y);
  const min = CFG.playerRadius + CFG.ballRadius;
  if (d < min && d > 0.001) {
    const push = (min - d) * 0.6;
    ball.x += ((ball.x - p.x) / d) * push;
    ball.y += ((ball.y - p.y) / d) * push;
    ball.vx += p.vx * 0.35; ball.vy += p.vy * 0.35;
  }
}
export const clampNum = clamp;

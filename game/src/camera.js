// camera.js — the chase-cam: a pure 2D perspective projection.
// The camera sits behind and above the controlled player, looking toward
// the goal he attacks. The ground plane maps with true perspective:
// a point d metres from the lens sits at horizon + (H-horizon)*5/d, so
// near grass fills the bottom of the screen and far grass gathers at the
// horizon; things ahead shrink with distance; the ball's height (z)
// lifts it off the ground on screen, with its shadow below.
// Points behind the lens (fwd < -6) are flagged `behind`: discrete
// objects there must be skipped, never drawn huge at the horizon.
import { CFG, clamp } from './config.js';

export function makeCamera() {
  return { x: 0, y: 0, dir: 1, zoom: 1, wide: false, shake: 0 };
}

// Project a world point (x, y, z metres) to screen pixels.
// Returns {sx, sy, s, d, behind} where s is the perspective scale at
// that depth and d the distance from the lens in metres.
export function project(cam, W, H, x, y, z) {
  if (cam.wide) {
    const s = Math.min(W / (CFG.pitchW + 16), H / (CFG.pitchH + 22));
    return { sx: W / 2 + x * s, sy: H / 2 + y * s * 0.96 - 8, s: s / 2.2, d: 40, behind: false };
  }
  const fwd = (x - cam.x) * cam.dir;   // metres ahead of the camera
  const side = (y - cam.y);            // metres across the pitch
  const behind = fwd < -6;
  const d = Math.max(7, fwd + 13);     // lens sits 13 m behind the focus
  const s = (520 * cam.zoom) / d;
  const horizon = H * 0.30;
  const sy = horizon + (H - horizon) * 5 / d - (z || 0) * s * 1.9;
  const sx = W / 2 + side * s;
  return { sx, sy, s: clamp(s, 0.5, 60), d, behind };
}

export function updateCamera(cam, focusX, focusY, ballX, ballY, dir, dt, wide) {
  cam.wide = wide;
  cam.dir = dir;
  // Chase: hover a few metres behind the focus, biased toward the ball.
  const tx = focusX * 0.72 + ballX * 0.28 - dir * 13;
  const ty = focusY * 0.6 + ballY * 0.4;
  const k = 1 - Math.pow(0.001, dt); // smooth follow
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  // Never let the lens cross the goal line into the end stands.
  cam.x = clamp(cam.x, -CFG.pitchW / 2 - 4, CFG.pitchW / 2 + 4);
  cam.y = clamp(cam.y, -CFG.pitchH / 2 + 2, CFG.pitchH / 2 - 2);
  if (cam.shake > 0) cam.shake = Math.max(0, cam.shake - dt * 2.2);
}

export function shakeOffset(cam, t) {
  if (cam.shake <= 0) return { x: 0, y: 0 };
  const a = cam.shake * 7;
  return { x: Math.sin(t * 47) * a, y: Math.cos(t * 39) * a };
}

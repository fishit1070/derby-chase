// render.js — everything the eye sees: striped pitch with full markings,
// two goals with nets, the crowd stands, the 22 players with big numbers,
// and the ball with its shadow and trail. Chase-cam and top-down wide mode.
import { CFG, clamp } from './config.js';
import { project, shakeOffset } from './camera.js';

function drawPitchGround(ctx, cam, W, H, t) {
  // Mown stripes: alternating bands across the pitch, drawn as quads
  // between projected points so the perspective stays honest.
  const bands = 14;
  for (let i = 0; i < bands; i++) {
    const x0 = -CFG.pitchW / 2 + (i * CFG.pitchW) / bands;
    const x1 = -CFG.pitchW / 2 + ((i + 1) * CFG.pitchW) / bands;
    const a = project(cam, W, H, x0, -CFG.pitchH / 2 - 6, 0);
    const b = project(cam, W, H, x1, -CFG.pitchH / 2 - 6, 0);
    const c = project(cam, W, H, x1, CFG.pitchH / 2 + 6, 0);
    const d = project(cam, W, H, x0, CFG.pitchH / 2 + 6, 0);
    ctx.fillStyle = i % 2 ? '#2f9e44' : '#34b14b';
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.lineTo(c.sx, c.sy); ctx.lineTo(d.sx, d.sy);
    ctx.closePath(); ctx.fill();
  }
  // No apron fill here: render() paints the outfield green first, then the
  // sky gradient above it, so the far stand sits against sky, not grass.
}

function line(ctx, cam, W, H, x1, y1, x2, y2, w) {
  const a = project(cam, W, H, x1, y1, 0), b = project(cam, W, H, x2, y2, 0);
  if (a.behind && b.behind) return; // a line wholly behind the lens is not drawn
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = Math.max(1, w || 2);
  ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
}

function arc(ctx, cam, W, H, cx, cy, r, a0, a1) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  let pen = false;
  for (let i = 0; i <= 24; i++) {
    const a = a0 + ((a1 - a0) * i) / 24;
    const p = project(cam, W, H, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0);
    if (p.behind) { pen = false; continue; }
    if (!pen) { ctx.moveTo(p.sx, p.sy); pen = true; }
    else ctx.lineTo(p.sx, p.sy);
  }
  ctx.stroke();
}

function drawMarkings(ctx, cam, W, H) {
  const PW = CFG.pitchW / 2, PH = CFG.pitchH / 2;
  // Touchlines + goal lines.
  line(ctx, cam, W, H, -PW, -PH, PW, -PH);
  line(ctx, cam, W, H, -PW, PH, PW, PH);
  line(ctx, cam, W, H, -PW, -PH, -PW, PH);
  line(ctx, cam, W, H, PW, -PH, PW, PH);
  line(ctx, cam, W, H, 0, -PH, 0, PH); // halfway
  arc(ctx, cam, W, H, 0, 0, 9.15, 0, Math.PI * 2); // centre circle
  // Centre spot (skipped when behind the lens, else it balloons).
  const c = project(cam, W, H, 0, 0, 0);
  if (!c.behind) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.sx, c.sy, Math.max(2, c.s * 0.4), 0, 7); ctx.fill();
  }
  for (const s of [-1, 1]) {
    const gx = s * PW;
    const dir = -s; // boxes reach inward from each goal line
    line(ctx, cam, W, H, gx, -CFG.boxH / 2, gx + dir * CFG.boxW, -CFG.boxH / 2);
    line(ctx, cam, W, H, gx, CFG.boxH / 2, gx + dir * CFG.boxW, CFG.boxH / 2);
    line(ctx, cam, W, H, gx + dir * CFG.boxW, -CFG.boxH / 2, gx + dir * CFG.boxW, CFG.boxH / 2);
    line(ctx, cam, W, H, gx, -CFG.sixH / 2, gx + dir * CFG.sixW, -CFG.sixH / 2);
    line(ctx, cam, W, H, gx, CFG.sixH / 2, gx + dir * CFG.sixW, CFG.sixH / 2);
    line(ctx, cam, W, H, gx + dir * CFG.sixW, -CFG.sixH / 2, gx + dir * CFG.sixW, CFG.sixH / 2);
    arc(ctx, cam, W, H, gx + dir * 11, 0, 9.15, s > 0 ? Math.PI * 0.62 : -Math.PI * 0.38, s > 0 ? Math.PI * 1.38 : Math.PI * 0.38);
    const pen = project(cam, W, H, gx + dir * 11, 0, 0);
    if (!pen.behind) {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(pen.sx, pen.sy, Math.max(2, pen.s * 0.35), 0, 7); ctx.fill();
    }
    // Corner arcs.
    for (const cy of [-PH, PH]) arc(ctx, cam, W, H, gx, cy, 1, s > 0 ? Math.PI : Math.PI / 2, s > 0 ? Math.PI * 1.5 : 0);
  }
}

function drawGoals(ctx, cam, W, H, world, t) {
  const PW = CFG.pitchW / 2;
  for (const s of [-1, 1]) {
    const gx = s * PW;
    // A goal behind the lens is not drawn at all.
    const centre = project(cam, W, H, gx, 0, 0);
    if (centre.behind) continue;
    const depth = CFG.goalDepth;
    const top = 2.6;
    const pL = project(cam, W, H, gx, -CFG.goalW / 2, 0);
    const pR = project(cam, W, H, gx, CFG.goalW / 2, 0);
    const pLt = project(cam, W, H, gx, -CFG.goalW / 2, top);
    const pRt = project(cam, W, H, gx, CFG.goalW / 2, top);
    const pLb = project(cam, W, H, gx + s * depth, -CFG.goalW / 2, 0);
    const pRb = project(cam, W, H, gx + s * depth, CFG.goalW / 2, 0);
    const pLbt = project(cam, W, H, gx + s * depth, -CFG.goalW / 2, top);
    const pRbt = project(cam, W, H, gx + s * depth, CFG.goalW / 2, top);
    // Net: shaken when a goal just went in at this end. The goal a team
    // scores in is the one it attacks: attackDir picks the side.
    const goalSide = world.lastGoal
      ? (world.lastGoal.team === 'home' ? world.attackDir : -world.attackDir) : 0;
    const shake = world.lastGoal && s === goalSide
      ? Math.sin(t * 30) * world.goalFlash * 3 : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(pL.sx, pL.sy); ctx.lineTo(pR.sx, pR.sy); ctx.lineTo(pRb.sx, pRb.sy + shake); ctx.lineTo(pLb.sx, pLb.sy + shake);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const f = i / 4;
      line(ctx, cam, W, H, gx + s * depth * f, -CFG.goalW / 2, gx + s * depth * f, CFG.goalW / 2, 1);
    }
    // Frame: posts + crossbar.
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, pL.s * 0.9);
    ctx.beginPath();
    ctx.moveTo(pLt.sx, pLt.sy); ctx.lineTo(pL.sx, pL.sy);
    ctx.moveTo(pRt.sx, pRt.sy); ctx.lineTo(pR.sx, pR.sy);
    ctx.moveTo(pLt.sx, pLt.sy); ctx.lineTo(pRt.sx, pRt.sy);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    for (const p of [pL, pR]) { ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.max(2.5, p.s * 0.5), 0, 7); ctx.fill(); }
  }
}

// The crowd: side stands of dots that ripple in a wave after a goal,
// plus end stands behind each goal so the goal you attack has fans
// behind it. Dots far ahead gather near the horizon, as perspective says.
function drawCrowd(ctx, cam, W, H, world, t) {
  const PW = CFG.pitchW / 2, PH = CFG.pitchH / 2;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 90; i++) {
      const x = -PW - 4 + (i % 30) * 3.7;
      const row = Math.floor(i / 30);
      const y = side * (PH + 4 + row * 2.2);
      const wave = world.goalFlash > 0 ? Math.sin(x * 0.35 - t * 9) * world.goalFlash * 1.6 : 0;
      const p = project(cam, W, H, x, y, 1.1 + wave * 0.3);
      if (p.behind || p.d < 10) continue; // too close to read as crowd
      const hue = ['#f87171', '#fbbf24', '#60a5fa', '#f472b6', '#a3e635', '#fff'][(i + row) % 6];
      ctx.fillStyle = hue;
      ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.min(6, Math.max(1.2, p.s * 0.55)), 0, 7); ctx.fill();
    }
  }
  // End stands: two rows behind each goal line.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 44; i++) {
      const y = -14 + (i % 22) * 1.35;
      const row = Math.floor(i / 22);
      const x = s * (PW + 4.5 + row * 2.4);
      const wave = world.goalFlash > 0 ? Math.sin(y * 0.5 - t * 9) * world.goalFlash * 1.6 : 0;
      const p = project(cam, W, H, x, y, 1.1 + wave * 0.3);
      if (p.behind || p.d < 10) continue;
      const hue = ['#f87171', '#fbbf24', '#60a5fa', '#f472b6', '#a3e635', '#fff'][(i + row) % 6];
      ctx.fillStyle = hue;
      ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.min(6, Math.max(1.2, p.s * 0.55)), 0, 7); ctx.fill();
    }
  }
}

function drawPlayer(ctx, cam, W, H, p, isControlled, t) {
  const pr = project(cam, W, H, p.x, p.y, 0);
  if (pr.behind) return; // behind the lens: not drawn, never giant
  const r = Math.max(4, pr.s * CFG.playerRadius * 1.15);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy + r * 0.25, r * 1.05, r * 0.32, 0, 0, 7); ctx.fill();
  const team = CFG.teams[p.team];
  const col = p.keeper ? CFG.teams.keeper.color : team.color;
  const dark = p.keeper ? CFG.teams.keeper.dark : team.dark;
  // Body: kit circle with a darker ring, number big and white.
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.arc(pr.sx, pr.sy - r * 0.55, r, 0, 7); ctx.fill();
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(pr.sx, pr.sy - r * 0.55, r * 0.85, 0, 7); ctx.fill();
  // Head.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(pr.sx, pr.sy - r * 1.75, r * 0.42, 0, 7); ctx.fill();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(9, r * 0.95)}px Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), pr.sx, pr.sy - r * 0.55);
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(pr.sx, pr.sy - r * 0.55);
  ctx.lineTo(pr.sx + Math.cos(p.face) * r * 1.15, pr.sy - r * 0.55 + Math.sin(p.face) * r * 0.5);
  ctx.stroke();
  // Controlled-player ring + name tag.
  if (isControlled) {
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = Math.max(2, r * 0.18);
    ctx.beginPath(); ctx.ellipse(pr.sx, pr.sy + r * 0.25, r * 1.35, r * 0.45, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    const label = `#${p.number} ${p.name.toUpperCase()}`;
    ctx.font = `bold ${Math.max(10, r * 0.5)}px Arial, sans-serif`;
    const w = ctx.measureText(label).width + 12;
    ctx.fillRect(pr.sx - w / 2, pr.sy - r * 2.9, w, Math.max(15, r * 0.72));
    ctx.fillStyle = '#facc15';
    ctx.fillText(label, pr.sx, pr.sy - r * 2.9 + Math.max(15, r * 0.72) / 2);
  }
  // Sliding tackle dust.
  if (p.sliding > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(pr.sx - Math.cos(p.face) * r, pr.sy, r * 0.7, 0, 7); ctx.fill();
  }
}

function drawBall(ctx, cam, W, H, ball, t) {
  const ground0 = project(cam, W, H, ball.x, ball.y, 0);
  if (ground0.behind) return; // behind the lens: not drawn
  // Trail: fading white puffs along the path.
  for (let i = ball.trail.length - 1; i >= 0; i--) {
    const tp = ball.trail[i];
    const p = project(cam, W, H, tp.x, tp.y, tp.z);
    ctx.fillStyle = `rgba(255,255,255,${0.28 * (1 - i / ball.trail.length)})`;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.max(1.5, p.s * 0.5), 0, 7); ctx.fill();
  }
  const ground = project(cam, W, H, ball.x, ball.y, 0);
  const air = project(cam, W, H, ball.x, ball.y, ball.z);
  // Shadow on the grass, shrinking as the ball climbs.
  const shR = Math.max(2, ground.s * 0.6 * (1 - Math.min(0.6, ball.z * 0.08)));
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(ground.sx, ground.sy, shR, shR * 0.35, 0, 0, 7); ctx.fill();
  const r = Math.max(3, air.s * 0.75);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(air.sx, air.sy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#111827'; ctx.lineWidth = Math.max(1, r * 0.18);
  ctx.stroke();
  // Pentagon patches spinning with the ball.
  ctx.fillStyle = '#111827';
  for (let i = 0; i < 3; i++) {
    const a = ball.spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(air.sx + Math.cos(a) * r * 0.45, air.sy + Math.sin(a) * r * 0.45, r * 0.22, 0, 7);
    ctx.fill();
  }
  // Height marker: a thin line from shadow to ball when it flies.
  if (ball.z > 0.4) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ground.sx, ground.sy); ctx.lineTo(air.sx, air.sy); ctx.stroke();
  }
}

export function render(ctx, game, t) {
  const { cam, world, teams, ball, controlled } = game;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const sh = shakeOffset(cam, t);
  ctx.save();
  ctx.translate(sh.x, sh.y);
  // Outfield green under everything, then sky above the far stand.
  ctx.fillStyle = '#14532d'; ctx.fillRect(-10, -10, W + 20, H + 20);
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.3);
  sky.addColorStop(0, '#7dd3fc'); sky.addColorStop(1, '#bae6fd');
  ctx.fillStyle = sky; ctx.fillRect(-10, -10, W + 20, H * 0.32);
  drawPitchGround(ctx, cam, W, H, t);
  drawCrowd(ctx, cam, W, H, world, t);
  drawMarkings(ctx, cam, W, H);
  drawGoals(ctx, cam, W, H, world, t);
  // Players far-to-near so the chase-cam overlaps read correctly.
  const all = [...teams.home.players, ...teams.away.players];
  const fwd = (p) => (p.x - cam.x) * cam.dir;
  all.sort((a, b) => fwd(b) - fwd(a));
  for (const p of all) drawPlayer(ctx, cam, W, H, p, p === controlled, t);
  drawBall(ctx, cam, W, H, ball, t);
  // Goal direction arrow for the controlled player (chase-cam only,
  // and only when the goal is ahead of the lens and on screen).
  if (world.phase !== 'full' && controlled && !cam.wide) {
    const dir = controlled.team === 'home' ? world.attackDir : -world.attackDir;
    const gx = dir > 0 ? CFG.pitchW / 2 : -CFG.pitchW / 2;
    const g = project(cam, W, H, gx, 0, 3);
    if (!g.behind && g.sx > 40 && g.sx < W - 40 && g.sy > 30 && g.sy < H - 30) {
      ctx.fillStyle = 'rgba(250,204,21,0.9)';
      ctx.font = 'bold 15px Arial, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('▲ GOAL', clamp(g.sx, 50, W - 50), clamp(g.sy - 8, 24, H - 8));
    }
  }
  ctx.restore();
}

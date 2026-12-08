// hud.js — the readable layer: scoreboard + clock, stamina and shot-charge
// meters, the pitch radar (all 22 players + ball + both goals), the event
// ticker, the controls strip and the breadth footer. Drawn in screen space.
import { CFG, clamp } from './config.js';
import { clockText, matchMinute } from './world.js';

function pill(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
}

export function drawHUD(ctx, game) {
  const { world, controlled, charge, teams, ball } = game;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // ---- Scoreboard, top centre ----
  const bw = 340, bh = 46, bx = (W - bw) / 2, by = 10;
  pill(ctx, bx, by, bw, bh, 'rgba(2,6,23,0.88)');
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 8); ctx.stroke();
  ctx.fillStyle = '#e63946'; ctx.fillRect(bx + 8, by + 8, 38, 30);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText('PRS', bx + 27, by + 24);
  ctx.fillStyle = '#2563eb'; ctx.fillRect(bx + bw - 46, by + 8, 38, 30);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('BJK', bx + bw - 27, by + 24);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText(`${world.score.home} – ${world.score.away}`, W / 2, by + 22);
  // Clock + half in their own dark pill so the yellow clock reads on sky.
  const cw = 120, ch = 40, cx = (W - cw) / 2, cy = by + bh + 6;
  pill(ctx, cx, cy, cw, ch, 'rgba(2,6,23,0.88)');
  ctx.fillStyle = '#facc15'; ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText(clockText(world), W / 2, cy + 14);
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = 'bold 11px Arial, sans-serif';
  ctx.fillText(world.half === 1 ? '1ST HALF' : '2ND HALF', W / 2, cy + 30);
  // ---- Stamina + shot charge, bottom left ----
  const mx = 14, my = H - 96;
  pill(ctx, mx, my, 250, 84, 'rgba(2,6,23,0.82)');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText(controlled ? `#${controlled.number} ${controlled.name.toUpperCase()} — STAMINA` : 'STAMINA', mx + 10, my + 15);
  const st = controlled ? controlled.stamina / 100 : 1;
  ctx.fillStyle = '#1e293b'; ctx.fillRect(mx + 10, my + 26, 230, 12);
  ctx.fillStyle = st > 0.5 ? '#22c55e' : st > 0.25 ? '#facc15' : '#ef4444';
  ctx.fillRect(mx + 10, my + 26, 230 * st, 12);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText(controlled ? `${Math.round(controlled.stamina)}%` : '', mx + 10, my + 54);
  if (charge > 0) {
    ctx.fillStyle = '#facc15'; ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText('SHOT POWER', mx + 10, my + 70 - 4);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(mx + 120, my + 62, 120, 10);
    ctx.fillStyle = '#f97316'; ctx.fillRect(mx + 120, my + 62, 120 * clamp(charge, 0, 1), 10);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '12px Arial, sans-serif';
    ctx.fillText('Hold SPACE to charge a shot', mx + 10, my + 68);
  }
  // ---- Radar minimap, bottom right ----
  const rw = 210, rh = 128, rx = W - rw - 14, ry = H - rh - 14;
  pill(ctx, rx, ry, rw, rh, 'rgba(2,6,23,0.85)');
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
  ctx.strokeRect(rx + 8, ry + 8, rw - 16, rh - 16);
  ctx.beginPath(); ctx.moveTo(rx + rw / 2, ry + 8); ctx.lineTo(rx + rw / 2, ry + rh - 8); ctx.stroke();
  ctx.beginPath(); ctx.arc(rx + rw / 2, ry + rh / 2, 12, 0, 7); ctx.stroke();
  const px = (x) => rx + 8 + ((x + CFG.pitchW / 2) / CFG.pitchW) * (rw - 16);
  const py = (y) => ry + 8 + ((y + CFG.pitchH / 2) / CFG.pitchH) * (rh - 16);
  // Goals on the radar.
  ctx.fillStyle = '#fff';
  ctx.fillRect(px(-CFG.pitchW / 2) - 2, py(0) - 6, 4, 12);
  ctx.fillRect(px(CFG.pitchW / 2) - 2, py(0) - 6, 4, 12);
  for (const key of ['home', 'away']) {
    ctx.fillStyle = CFG.teams[key].color;
    for (const p of teams[key].players) {
      ctx.beginPath(); ctx.arc(px(p.x), py(p.y), p === controlled ? 5 : 3.2, 0, 7); ctx.fill();
      if (p === controlled) { ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2; ctx.stroke(); }
    }
  }
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(px(ball.x), py(ball.y), 4.5, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = 'bold 11px Arial, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('RADAR', rx + 10, ry + rh - 10);
  // ---- Event ticker, top left ----
  let ty = 66;
  ctx.textAlign = 'left';
  for (const ev of world.ticker.slice(0, 4)) {
    const label = `${ev.min}  ${ev.text}`;
    ctx.font = 'bold 13px Arial, sans-serif';
    const w = ctx.measureText(label).width + 16;
    pill(ctx, 12, ty, w, 22, 'rgba(2,6,23,0.78)');
    ctx.fillStyle = ev.text.startsWith('GOAL') ? '#facc15' : '#fff';
    ctx.fillText(label, 20, ty + 11);
    ty += 26;
  }
  // ---- Controls strip + breadth footer ----
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(2,6,23,0.8)';
  ctx.fillRect(0, H - 22, W, 22);
  ctx.fillStyle = '#e2e8f0'; ctx.font = '12px Arial, sans-serif';
  ctx.fillText('WASD move · Q pass · SPACE hold = shoot · SHIFT sprint · E slide tackle · T switch player · P pause · R restart · C tactical cam', W / 2, H - 11);
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillText('11 v 11 · 4-3-3 vs 5-3-2 · PASSING LANES · PRESS · STAMINA · DERBY CHASE', W / 2, H - 118);
}

// ---- Full-screen overlays ----

export function drawMenu(ctx, game) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.fillStyle = 'rgba(2,6,23,0.72)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#facc15'; ctx.font = 'bold 54px Arial, sans-serif';
  ctx.fillText('DERBY CHASE', W / 2, H / 2 - 96);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('PERSADA  vs  BINTANG  ·  11 v 11  ·  90 MINUTES IN 4', W / 2, H / 2 - 56);
  ctx.font = '16px Arial, sans-serif'; ctx.fillStyle = '#e2e8f0';
  ctx.fillText('Chase the ball. Shape the move. Pass, press, shoot — stamina decides who lasts.', W / 2, H / 2 - 24);
  ctx.fillText('WASD move · Q pass · SPACE hold to shoot · SHIFT sprint · E tackle · T switch · C tactical cam', W / 2, H / 2 + 6);
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.roundRect(W / 2 - 110, H / 2 + 32, 220, 52, 10); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('▶  KICK OFF', W / 2, H / 2 + 59);
  ctx.fillStyle = '#94a3b8'; ctx.font = '13px Arial, sans-serif';
  ctx.fillText('Click KICK OFF or press ENTER — full match, two halves, full-time debrief.', W / 2, H / 2 + 108);
}

export function drawGoalBanner(ctx, game, t) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const a = clamp(game.world.goalFlash, 0, 1);
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(2,6,23,0.45)'; ctx.fillRect(0, H * 0.32, W, 120);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#facc15'; ctx.font = 'bold 72px Arial, sans-serif';
  ctx.fillText('GOAL!', W / 2, H * 0.32 + 72);
  const g = game.world.lastGoal;
  if (g) {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText(`#${g.scorer.number} ${g.scorer.name.toUpperCase()}  ·  ${g.kind}  ·  ${g.min}′`, W / 2, H * 0.32 + 104);
  }
  ctx.restore();
}

export function drawFullTime(ctx, game) {
  const { world, teams } = game;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.fillStyle = 'rgba(2,6,23,0.82)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#facc15'; ctx.font = 'bold 44px Arial, sans-serif';
  ctx.fillText('FULL-TIME', W / 2, 92);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText(`PERSADA ${world.score.home} – ${world.score.away} BINTANG`, W / 2, 148);
  ctx.fillStyle = '#94a3b8'; ctx.font = '15px Arial, sans-serif';
  ctx.fillText('90:00 · Derby Chase · two halves, no extra time', W / 2, 178);
  // Six stat tiles.
  const s = world.stats;
  const possH = Math.round(s.possession.home);
  const passAcc = (k) => s.passes[k] ? Math.round((100 * s.passOk[k]) / s.passes[k]) : 100;
  const motm = [...teams.home.players, ...teams.away.players]
    .sort((a, b) => (b.goals || 0) - (a.goals || 0) || b.stamina - a.stamina)[0];
  const tiles = [
    ['POSSESSION', `${possH}% – ${100 - possH}%`],
    ['SHOTS', `${s.shots.home} – ${s.shots.away}`],
    ['PASSES', `${s.passes.home} (${passAcc('home')}%) – ${s.passes.away} (${passAcc('away')}%)`],
    ['TACKLES', `${s.tackles.home} – ${s.tackles.away}`],
    ['STAMINA AVG', `${Math.round(s.staminaAvg.home)}% – ${Math.round(s.staminaAvg.away)}%`],
    ['MAN OF THE MATCH', `#${motm.number} ${motm.name.toUpperCase()} (${motm.team === 'home' ? 'PRS' : 'BJK'})`],
  ];
  const tw = 360, th = 64, gap = 16;
  const x0 = (W - (tw * 2 + gap)) / 2, y0 = 210;
  tiles.forEach((tile, i) => {
    const x = x0 + (i % 2) * (tw + gap), y = y0 + Math.floor(i / 2) * (th + gap);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath(); ctx.roundRect(x, y, tw, th, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(250,204,21,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText(tile[0], x + tw / 2, y + 22);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText(tile[1], x + tw / 2, y + 48);
  });
  // Goalscorers.
  ctx.fillStyle = '#e2e8f0'; ctx.font = '15px Arial, sans-serif';
  const scorers = [...s.goals.home.map((g) => ({ min: g.min, text: `PRS ${g.min}′ #${g.scorer.number} ${g.scorer.name}` })),
    ...s.goals.away.map((g) => ({ min: g.min, text: `BJK ${g.min}′ #${g.scorer.number} ${g.scorer.name}` }))]
    .sort((a, b) => a.min - b.min).map((g) => g.text);
  ctx.fillText(scorers.length ? `Goals: ${scorers.join('  ·  ')}` : 'No goals — a derby decided by the defence.', W / 2, y0 + 3 * (th + gap) + 8);
  ctx.fillStyle = '#22c55e';
  ctx.beginPath(); ctx.roundRect(W / 2 - 110, H - 96, 220, 52, 10); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('↻  REMATCH', W / 2, H - 69);
  ctx.fillStyle = '#94a3b8'; ctx.font = '13px Arial, sans-serif';
  ctx.fillText('Click REMATCH or press R — the derby starts again.', W / 2, H - 28);
}

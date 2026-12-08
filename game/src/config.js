// config.js — every tunable number of Derby Chase in one place.
// Pitch is measured in metres (105 x 68, real size); the clock compresses
// a 90-minute match into 4 real minutes (two 2-minute halves).
export const CFG = {
  pitchW: 105, pitchH: 68,
  goalW: 7.32, goalDepth: 2.5,
  boxW: 16.5, boxH: 40.32, sixW: 5.5, sixH: 18.32,
  halfRealSeconds: 120,           // one real half = 45 game minutes
  matchMinutes: 90,
  playerRadius: 0.9,
  ballRadius: 0.55,
  walkSpeed: 6.5, sprintSpeed: 10.5, tiredSpeed: 5.0,
  staminaMax: 100, sprintDrain: 6, staminaRegen: 6,
  passSpeed: 26, shotSpeed: 34, maxCharge: 1.4,
  teams: {
    home: { key: 'home', name: 'PERSADA', short: 'PRS', color: '#e63946', dark: '#a8232f', kit: '#e63946', trim: '#ffffff' },
    away: { key: 'away', name: 'BINTANG', short: 'BJK', color: '#2563eb', dark: '#173f9e', kit: '#2563eb', trim: '#ffffff' },
    keeper: { color: '#facc15', dark: '#a16207' },
  },
  // 4-3-3 (home) vs 5-3-2 (away), coordinates in metres from each team's own goal.
  formations: {
    home: [[0, 0], [12, -22], [12, -8], [12, 8], [12, 22], [30, -18], [28, 0], [30, 18], [52, -20], [52, 0], [52, 20]],
    away: [[0, 0], [12, -26], [12, -13], [12, 0], [12, 13], [12, 26], [30, -14], [30, 0], [30, 14], [52, -10], [52, 10]],
  },
  names: {
    home: ['Raka', 'Dimas', 'Bagas', 'Fajar', 'Yoga', 'Rizky', 'Agus', 'Budi', 'Eko', 'Joko', 'Arif'],
    away: ['Surya', 'Wawan', 'Dedi', 'Hendra', 'Tono', 'Slamet', 'Andi', 'Bambang', 'Irfan', 'Putra', 'Made'],
  },
  numbers: [1, 2, 3, 4, 5, 6, 8, 10, 7, 9, 11],
};
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
// Deterministic RNG (mulberry32) so screenshot mode replays exactly.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

// audio.js — every sound is synthesized with WebAudio: no audio files.
// Whistle (kickoff / full-time), kick thump, crowd roar on goals, a soft
// click for UI. Created lazily so a headless screenshot run stays silent.
export function makeAudio() {
  const a = { ctx: null, muted: false, crowd: null };
  a.ensure = () => {
    if (a.ctx) return a.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      a.ctx = new AC();
    } catch { a.ctx = null; }
    return a.ctx;
  };
  function tone(freq, dur, type, gain, slideTo) {
    const ctx = a.ensure(); if (!ctx || a.muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }
  a.kick = (power) => { tone(140, 0.09, 'triangle', 0.10 + power * 0.12, 60); };
  a.pass = () => { tone(220, 0.07, 'triangle', 0.08, 140); };
  a.whistle = (long) => {
    tone(2350, long ? 0.9 : 0.35, 'square', 0.05);
    tone(2480, long ? 0.9 : 0.35, 'square', 0.04);
    if (long) setTimeout(() => tone(2350, 0.7, 'square', 0.05), 1000);
  };
  a.click = () => { tone(660, 0.05, 'sine', 0.06); };
  // Crowd roar: filtered noise that swells, then settles to a murmur.
  a.cheer = () => {
    const ctx = a.ensure(); if (!ctx || a.muted) return;
    const len = ctx.sampleRate * 2.2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2.2);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start();
  };
  return a;
}

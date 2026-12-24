// WebAudio synth: season chord on rotate, hit / quest / loot blips. No assets.
let ctx = null, muted = false;
export function toggleMute() { muted = !muted; return muted; }
function ensure() {
  if (typeof window === 'undefined' || muted) return null;
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur = 0.18, type = 'sine', gain = 0.08, when = 0) {
  const c = ensure(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, c.currentTime + when);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + when + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + when); o.stop(c.currentTime + when + dur + 0.02);
}
const SEASON_CHORD = { spring: [523, 659, 784], summer: [587, 740, 880], autumn: [440, 554, 659], winter: [392, 494, 587] };
export function seasonChord(season) { (SEASON_CHORD[season] || []).forEach((f, i) => tone(f, 0.5, 'triangle', 0.07, i * 0.07)); }
export function hitSound() { tone(180, 0.08, 'square', 0.05); }
export function questSound() { tone(784, 0.16, 'triangle', 0.07); tone(1047, 0.24, 'triangle', 0.07, 0.1); }
export function lootSound() { tone(1319, 0.12, 'sine', 0.06); tone(1568, 0.18, 'sine', 0.06, 0.07); }

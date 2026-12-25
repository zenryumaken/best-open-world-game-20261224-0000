// Game juice: particles, floating text, screen shake, weather layer.
// Frozen at peak in staged shots; never obscures HUD text.
import { hash2 } from './data.js';

export function burst(state, x, y, color, n = 18, speed = 3) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + hash2(i, Math.floor(x * 10)) * 0.5;
    state.particles.push({
      x, y, vx: Math.cos(a) * speed * (0.4 + hash2(i, 3)), vy: Math.sin(a) * speed * 0.6 - 1,
      life: 0.7, maxLife: 0.7, color, size: 3 + hash2(i, 5) * 5,
    });
  }
}
export function floater(state, x, y, text, color = '#ffffff', size = 30) {
  state.floaters.push({ x, y, text, color, size, life: 1.6, maxLife: 1.6 });
}
export function toast(state, text) {
  state.toasts.push({ text, life: 3 });
  if (state.toasts.length > 3) state.toasts.shift();
}
export function updateJuice(state, dt) {
  for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 4 * dt; p.life -= dt; }
  state.particles = state.particles.filter(p => p.life > 0);
  for (const f of state.floaters) { f.y -= dt * 0.7; f.life -= dt; }
  state.floaters = state.floaters.filter(f => f.life > 0);
  for (const t of state.toasts) t.life -= dt;
  state.toasts = state.toasts.filter(t => t.life > 0);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
}
// Deterministic weather specks (snow / petals / leaves / embers) per season.
export function weatherSpecks(season, t, w, h) {
  const colors = { winter: '#ffffff', spring: '#ffc7dd', autumn: '#ff9a3c', summer: '#ffe45e' };
  const out = [];
  for (let i = 0; i < 62; i++) {
    const hx = hash2(i, 17), hy = hash2(i, 29);
    const fall = season === 'winter' ? 26 : 16;
    out.push({
      x: (hx * w + Math.sin(t * 0.7 + i) * 22 + t * (season === 'autumn' ? 30 : 8)) % w,
      y: (hy * h + t * fall * (0.5 + hx)) % h,
      r: 2 + hx * 3.4, color: colors[season] || '#fff', a: 0.35 + hy * 0.55,
    });
  }
  return out;
}

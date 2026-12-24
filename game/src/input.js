// Keyboard + touch input. WASD/arrows move, Space/J attack, K ability,
// Shift dash, E interact, Q rotate season, Tab map, I inventory, M mute.
export const keys = new Set();
export const pressed = new Set();
export const touch = { dx: 0, dy: 0, buttons: {} };
export function installInput(canvas) {
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (['tab', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  // Touch buttons are drawn in HUD zones; map taps to the same actions.
  canvas.addEventListener('touchstart', e => handleTouch(e, canvas, true), { passive: false });
  canvas.addEventListener('touchmove', e => handleTouch(e, canvas, true), { passive: false });
  canvas.addEventListener('touchend', e => { touch.dx = 0; touch.dy = 0; touch.buttons = {}; e.preventDefault(); }, { passive: false });
}
function handleTouch(e, canvas, down) {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  touch.buttons = {};
  for (const t of e.touches) {
    const x = (t.clientX - r.left) / r.width * 1280;
    const y = (t.clientY - r.top) / r.height * 720;
    if (x < 300 && y > 420) { // virtual stick zone
      touch.dx = Math.max(-1, Math.min(1, (x - 140) / 80));
      touch.dy = Math.max(-1, Math.min(1, (y - 570) / 80));
    } else if (x > 1080 && y > 520) touch.buttons.attack = true;
    else if (x > 960 && y > 600) touch.buttons.rotate = true;
    else if (x > 1080 && y > 400) touch.buttons.interact = true;
  }
}
export function moveVector() {
  let dx = touch.dx, dy = touch.dy;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  const len = Math.hypot(dx, dy);
  return len > 1 ? { dx: dx / len, dy: dy / len } : { dx, dy };
}
export function consumePressed() { const p = new Set(pressed); pressed.clear(); return p; }

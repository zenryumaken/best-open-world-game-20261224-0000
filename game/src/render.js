// Renderer: oblique 2.5D canvas. Close camera (hero ~110px), extruded houses
// and trees, Y-sorted entities, season wave transforming the frame mid-sweep,
// frontend-craft HUD (one gold accent, thin borders, soft shadows).
import { PALETTE, SEASON_LABEL, COURTS } from './config.js';
import { tileAt, propAt, isRoad } from './worldgen.js';
import { regionAt, courtStandings, hash2 } from './data.js';
import { weatherSpecks } from './juice.js';
import { trackedQuest, questCounts } from './quests.js';

export const VIEW_W = 1280, VIEW_H = 720, TILE = 64;
const GOLD = '#e3b341';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
  ctx.fillStyle = `rgba(9,20,28,${alpha})`; rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,232,190,0.20)'; ctx.lineWidth = 1.2; rr(ctx, x, y, w, h, 10); ctx.stroke();
  ctx.restore();
}
function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = 'rgba(10,15,30,0.75)';
  ctx.strokeText(str, x, y); ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function shadow(ctx, x, y, rx, ry) {
  // long ink-teal shadow raking to the right: golden-hour sun from the left
  ctx.fillStyle = 'rgba(7,28,34,0.20)';
  ctx.beginPath(); ctx.ellipse(x + rx * 0.85, y + ry * 0.55, rx * 1.45, ry * 1.05, -0.10, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(7,28,34,0.38)';
  ctx.beginPath(); ctx.ellipse(x + rx * 0.34, y + 2, rx, ry, -0.05, 0, 6.29); ctx.fill();
}

export function seasonAtScreen(state, sx, sy, wx, wy) {
  const m = state.groundMode;
  if (m) {
    if (m.type === 'wave' || m.type === 'split') return sx < m.x + (sy - 360) * 0.52 ? m.left : m.right;
    if (m.type === 'quadrants') { const u = sx + (sy - 360) * 0.42, v = sy - (sx - 640) * 0.20; return v < 360 ? (u < 640 ? 'winter' : 'spring') : (u < 640 ? 'autumn' : 'summer'); }
  }
  return regionAt(state.world.regions, wx, wy).season;
}

function waveFrontX(m, y, t) { return m.x + (y - 360) * 0.52 + Math.sin(y / 46 + t * 2) * 15; }

function groundDetail(ctx, season, sx, sy, tx, ty, seed) {
  // deterministic per-tile scatter: tufts, flowers, snow sparkle, leaf
  // litter, ember specks — ground is never one flat colour (kart v1 lesson)
  for (let i = 0; i < 5; i++) {
    const hx = hash2(tx * 7 + i, ty * 13 + i, seed), hy = hash2(ty * 11 + i, tx * 5 + i, seed);
    const px = sx + 6 + hx * 52, py = sy + 8 + hy * 50;
    if (season === 'spring' || season === 'summer') {
      // grass tuft: 3 blades
      ctx.strokeStyle = season === 'spring' ? 'rgba(24,58,34,0.6)' : 'rgba(34,72,26,0.6)';
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let b = -1; b <= 1; b++) {
        ctx.beginPath(); ctx.moveTo(px + b * 3, py);
        ctx.quadraticCurveTo(px + b * 4, py - 7, px + b * 6, py - 11 - hx * 5); ctx.stroke();
      }
      if (i === 0) { // one flower head per tile, not wallpaper
        ctx.fillStyle = season === 'spring' ? (i % 2 ? '#d99ab0' : '#f2ead8') : '#e8d488';
        for (let pet = 0; pet < 5; pet++) {
          const a = pet / 5 * 6.28;
          ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(px + Math.cos(a) * 2.4, py - 12 + Math.sin(a) * 2.4, 1.9, 0, 6.29); ctx.fill(); ctx.globalAlpha = 1;
        }
        ctx.fillStyle = '#c9962e'; ctx.beginPath(); ctx.arc(px, py - 12, 2.0, 0, 6.29); ctx.fill();
      }
      if (season === 'summer' && i % 4 === 1) { // ember / pollen specks drifting in heat
        ctx.fillStyle = 'rgba(255,190,60,0.85)';
        ctx.beginPath(); ctx.arc(px, py - 18 - hy * 14, 2.1, 0, 6.29); ctx.fill();
      }
    } else if (season === 'autumn') {
      // leaf litter: layered fallen leaves + twig
      const cols = ['#b3541e', '#d99a4e', '#7d3418', '#9a5a1e'];
      ctx.fillStyle = cols[i % 4]; ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.ellipse(px, py, 4.6, 2.5, hx * 6.28, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
      if (i % 3 === 0) { ctx.strokeStyle = 'rgba(90,50,20,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px - 7, py + 4); ctx.lineTo(px + 8, py + 1); ctx.stroke(); }
      if (i % 4 === 2) { ctx.fillStyle = 'rgba(255,150,50,0.9)'; // ember speck
        ctx.beginPath(); ctx.arc(px, py - 14 - hy * 16, 2, 0, 6.29); ctx.fill(); }
    } else { // winter: drift shading + snow sparkle crosses
      ctx.fillStyle = 'rgba(120,160,185,0.38)';
      ctx.beginPath(); ctx.ellipse(px, py + 3, 11, 3.6, 0, 0, 6.29); ctx.fill();
      if (i % 3 === 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
        const r = 2.6 + hx * 1.8;
        ctx.beginPath();
        ctx.moveTo(px - r, py - 8); ctx.lineTo(px + r, py - 8);
        ctx.moveTo(px, py - 8 - r); ctx.lineTo(px, py - 8 + r); ctx.stroke();
      }
    }
  }
}

function drawDirtPath(ctx, state) {
  // winding dirt road across the frame, re-coloured by the season it crosses
  const pts = [];
  for (let x = -40; x <= VIEW_W + 40; x += 36) pts.push([x, 492 + Math.sin(x / 240) * 46 + Math.sin(x / 91) * 12]);
  for (const [x, y] of pts) {
    const season = seasonAtScreen(state, x, y, 128, 128);
    ctx.fillStyle = PALETTE[season].path; ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.ellipse(x, y, 34, 14, 0, 0, 6.29); ctx.fill();
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#8a6a44';
    ctx.beginPath(); ctx.ellipse(x, y + 9, 30, 8, 0, 0, 6.29); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // wheel ruts + edge pebbles
  ctx.strokeStyle = 'rgba(110,82,50,0.45)'; ctx.lineWidth = 3; ctx.setLineDash([16, 13]);
  for (const off of [-9, 9]) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y + off) : ctx.lineTo(x, y + off));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let i = 0; i < 42; i++) {
    const x = hash2(i, 71) * VIEW_W, y = 492 + Math.sin(x / 240) * 46 + (hash2(i, 73) - 0.5) * 44;
    ctx.fillStyle = i % 2 ? 'rgba(120,100,80,0.8)' : 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(x, y, 3.4, 2.2, 0, 0, 6.29); ctx.fill();
  }
}

function drawGround(ctx, state, cam) {
  const x0 = Math.floor(cam.x - 11), x1 = Math.ceil(cam.x + 11);
  const y0 = Math.floor(cam.y - 7), y1 = Math.ceil(cam.y + 7);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const sx = (tx - cam.x) * TILE + 640, sy = (ty - cam.y) * TILE + 360;
    const season = seasonAtScreen(state, sx + 32, sy + 32, tx, ty);
    const pal = PALETTE[season];
    const t = state.shot ? 0 : tileAt(tx, ty, state.seed);
    const h = hash2(tx, ty, state.seed);
    let fill = pal.ground;
    if (!state.shot && isRoad(tx, ty, state.world.towns)) fill = pal.path;
    else if (t === 2) fill = pal.water;
    else if (t === 3) fill = season === 'winter' ? '#c7d8e4' : '#8a7a68';
    else if (t === 5) fill = pal.path;
    ctx.fillStyle = fill;
    ctx.fillRect(sx - 1, sy - 1, TILE + 2, TILE + 2);
    if (fill === pal.ground && ((tx + ty) & 1)) { // woven two-tone wash
      ctx.globalAlpha = 0.07; ctx.fillStyle = pal.ground2;
      ctx.fillRect(sx - 1, sy - 1, TILE + 2, TILE + 2); ctx.globalAlpha = 1;
    }
    // painterly patches (2 per tile, offset by hash)
    for (let k = 0; k < 3; k++) {
      const hk = hash2(tx + k * 31, ty - k * 17, state.seed);
      ctx.fillStyle = hk > 0.55 ? 'rgba(255,226,170,0.10)' : hk > 0.25 ? 'rgba(8,34,36,0.13)' : 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.ellipse(sx + 8 + hk * 48, sy + 10 + hash2(ty + k, tx) * 44, 26, 11, hk * 3, 0, 6.29);
      ctx.fill();
    }
    if (t === 2) { // water ripple lines
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        ctx.ellipse(sx + 16 + hash2(tx, r) * 32, sy + 14 + r * 18, 13, 3.4, 0, 0.15, 2.9);
        ctx.stroke();
      }
    } else if (t !== 3) groundDetail(ctx, season, sx, sy, tx, ty, state.seed);
  }
  if (state.groundMode && state.groundMode.type === 'quadrants') {
    ctx.save(); ctx.translate(640, 360); ctx.rotate(-0.20);
    const gv = ctx.createLinearGradient(-46, 0, 46, 0);
    gv.addColorStop(0, 'rgba(255,246,200,0)'); gv.addColorStop(0.5, 'rgba(255,246,200,0.40)'); gv.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = gv; ctx.fillRect(-46, -560, 92, 1120);
    const gh2 = ctx.createLinearGradient(0, -40, 0, 40);
    gh2.addColorStop(0, 'rgba(255,246,200,0)'); gh2.addColorStop(0.5, 'rgba(255,246,200,0.34)'); gh2.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = gh2; ctx.fillRect(-760, -40, 1520, 80);
    ctx.restore();
  }
  if (state.shot) drawDirtPath(ctx, state);
  // staged lake / river ellipse with cracking ice on the winter side
  if (state.lake) {
    const L = state.lake;
    const lx = (L.x - cam.x) * TILE + 640, ly = (L.y - cam.y) * TILE + 360;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(lx, ly, L.rx, L.ry, 0, 0, 6.29); ctx.clip();
    const splitX = (state.groundMode && state.groundMode.x ? state.groundMode.x : lx) + (ly - 360) * 0.52;
    const iceG = ctx.createLinearGradient(lx - L.rx, 0, splitX, 0);
    iceG.addColorStop(0, '#a9c2d2'); iceG.addColorStop(1, '#d7e5ee');
    ctx.fillStyle = iceG; ctx.fillRect(lx - L.rx, ly - L.ry, splitX - lx + L.rx, L.ry * 2); // frozen left
    const grad = ctx.createLinearGradient(splitX, 0, lx + L.rx, 0);
    grad.addColorStop(0, '#3d8b9b'); grad.addColorStop(0.5, '#1f6478'); grad.addColorStop(1, '#123f57');
    ctx.fillStyle = grad; ctx.fillRect(splitX, ly - L.ry, lx + L.rx - splitX, L.ry * 2);    // thawed right
    // golden sun-path reflection on the thawed water
    const refl = ctx.createLinearGradient(splitX, 0, lx + L.rx, 0);
    refl.addColorStop(0, 'rgba(255,205,130,0.20)'); refl.addColorStop(1, 'rgba(255,205,130,0)');
    ctx.fillStyle = refl;
    ctx.beginPath(); ctx.ellipse(splitX + (L.rx) * 0.34, ly - 6, L.rx * 0.42, L.ry * 0.42, -0.08, 0, 6.29); ctx.fill();
    // branching ice cracks (dark core + white highlight) from the wave line
    for (let i = 0; i < 11; i++) {
      const yStart = ly - L.ry + i * L.ry / 5;
      const xEnd = lx - 70 - hash2(i, 4) * 220, yEnd = yStart + (hash2(i, 8) - 0.5) * 52;
      const mx = (lx + xEnd) / 2, my = (yStart + yEnd) / 2 + (hash2(i, 9) - 0.5) * 26;
      for (const [col, w, off] of [['rgba(70,140,180,0.75)', 3.4, 2], ['rgba(255,255,255,0.95)', 2.2, 0]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(splitX, yStart + off); ctx.lineTo(mx, my + off); ctx.lineTo(xEnd, yEnd + off); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx, my + off); ctx.lineTo(mx - 34, my - 22 + off); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx, my + off); ctx.lineTo(mx - 26, my + 26 + off); ctx.stroke();
      }
    }
    // thawed-side ripple arcs + sparkle
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 14; i++) {
      const rx2 = splitX + 36 + hash2(i, 21) * Math.max(60, lx + L.rx - splitX - 80), ry2 = ly - L.ry + 16 + hash2(i, 23) * (L.ry * 2 - 32);
      ctx.beginPath(); ctx.ellipse(rx2, ry2, 22 + hash2(i, 25) * 22, 5, 0, 0.2, 2.9); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      ctx.arc(splitX + 16 + hash2(i, 27) * Math.max(50, lx + L.rx - splitX - 40), ly - L.ry + hash2(i, 29) * L.ry * 2, 1.8, 0, 6.29);
      ctx.fill();
    }
    // foam scallops where the wave meets the water
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let y = ly - L.ry + 8; y < ly + L.ry; y += 17) {
      ctx.beginPath(); ctx.arc(splitX + (y - ly) * 0.52 + Math.sin(y / 30) * 7, y, 6.4, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(splitX + (y - ly) * 0.52 + 13 + Math.sin(y / 30 + 1) * 6, y + 8, 4.8, 0, 6.29); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(lx, ly, L.rx, L.ry, 0, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,70,45,0.35)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(lx, ly + 4, L.rx + 4, L.ry + 3, 0, 0.15, 2.95); ctx.stroke(); // muddy shore
  }
  // the season wave itself: a glowing transforming front, not a label
  const m = state.groundMode;
  if (m && m.type === 'wave') drawWaveFront(ctx, state, m);
}

function drawWaveFront(ctx, state, m) {
  ctx.save();
  ctx.translate(m.x, 360); ctx.rotate(Math.atan(0.52));
  const grad = ctx.createLinearGradient(-120, 0, 120, 0);
  grad.addColorStop(0, 'rgba(227,179,65,0)'); grad.addColorStop(0.5, 'rgba(227,179,65,0.58)'); grad.addColorStop(1, 'rgba(227,179,65,0)');
  ctx.fillStyle = grad; ctx.fillRect(-120, -460, 240, 920);
  ctx.restore();
  // three crest strokes: wide soft glow, gold body, white-hot core
  for (const [col, w] of [['rgba(217,164,65,0.45)', 22], ['rgba(227,179,65,0.92)', 10], ['#fff3d0', 4.6]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let y = -10; y <= VIEW_H + 10; y += 18) {
      const xx = waveFrontX(m, y, state.time);
      y <= -10 ? ctx.moveTo(xx, y) : ctx.lineTo(xx, y);
    }
    ctx.stroke();
  }
  // foam scallops riding the crest
  for (let y = 6; y < VIEW_H; y += 21) {
    const xx = waveFrontX(m, y, state.time);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.arc(xx + 7, y, 4.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,236,190,0.55)';
    ctx.beginPath(); ctx.arc(xx - 8, y + 10, 3.2, 0, 6.29); ctx.fill();
  }
  // sweep chevrons: the front is visibly travelling
  ctx.fillStyle = 'rgba(255,248,214,0.95)';
  for (let y = 56; y < VIEW_H; y += 118) {
    const xx = waveFrontX(m, y, state.time);
    ctx.beginPath();
    ctx.moveTo(xx - 6, y - 21); ctx.lineTo(xx + 24, y); ctx.lineTo(xx - 6, y + 21);
    ctx.lineTo(xx + 3, y); ctx.closePath(); ctx.fill();
  }
  drawWaveParticles(ctx, state, m);
}

function drawWaveParticles(ctx, state, m) {
  // boundary burst: outgoing season sheds, incoming season blooms —
  // petals/snow/embers/leaves depending on the two seasons meeting
  const shed = { winter: '#e8f0f6', spring: '#d99ab0', summer: '#e8d488', autumn: '#d98a4e' };
  for (let i = 0; i < 58; i++) {
    const yy = hash2(i, 31) * VIEW_H;
    const side = i % 2 ? 1 : -1;
    const xx = waveFrontX(m, yy, state.time) + side * (8 + hash2(i, 47) * 74);
    const col = side < 0 ? shed[m.left] : shed[m.right];
    ctx.fillStyle = col; ctx.globalAlpha = 0.55 + hash2(i, 53) * 0.45;
    const r = 2.2 + hash2(i, 3) * 3.4;
    if ((side < 0 ? m.left : m.right) === 'spring' || (side < 0 ? m.left : m.right) === 'autumn') {
      ctx.beginPath(); ctx.ellipse(xx, yy, r * 1.5, r * 0.72, hash2(i, 59) * 6.28, 0, 6.29); ctx.fill(); // petal / leaf
    } else {
      ctx.beginPath(); ctx.arc(xx, yy, r, 0, 6.29); ctx.fill(); // snow / ember mote
      if ((side < 0 ? m.left : m.right) === 'winter') {
        ctx.strokeStyle = col; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(xx - r * 1.7, yy); ctx.lineTo(xx + r * 1.7, yy);
        ctx.moveTo(xx, yy - r * 1.7); ctx.lineTo(xx, yy + r * 1.7); ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  // dense burst clusters at intervals along the front
  for (let c = 0; c < 7; c++) {
    const cy = 44 + c * 104 + hash2(c, 61) * 30;
    const cx = waveFrontX(m, cy, state.time);
    for (let i = 0; i < 12; i++) {
      const a = hash2(c * 12 + i, 67) * 6.28, d = 12 + hash2(c * 12 + i, 69) * 44;
      ctx.fillStyle = i % 2 ? shed[m.right] : shed[m.left];
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 4.4, 2.4, a, 0, 6.29); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}


// ---- v2 art helpers: outlined shapes, facets, organic silhouettes ----
function poly(ctx, pts, fill, stroke, lw) {
  ctx.beginPath();
  pts.forEach(([px, py], i) => i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2.5; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function limb(ctx, pts, w, col) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach(([px, py], i) => i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py));
  ctx.stroke();
}
const OUTLINE = 'rgba(9,26,32,0.62)';

function drawBackdrop(ctx, state) {
  // Golden-hour horizon: dusk sky, low sun glow, three hazed mountain
  // layers, dark hill + far town silhouettes with lit windows. Season tint
  // rides on each side of the wave but the light stays one low sun.
  if (!state.shot) return;
  const m = state.groundMode || {};
  const leftSeason = m.type === 'quadrants' ? 'winter' : (m.left || state.season);
  const rightSeason = m.type === 'quadrants' ? 'spring' : (m.right || state.season);
  const splitX = m.type === 'wave' ? m.x : m.type === 'quadrants' ? 640 : 1280;
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, 228);
  sky.addColorStop(0, '#22364e'); sky.addColorStop(0.45, '#4a5d72');
  sky.addColorStop(0.78, '#b98a5e'); sky.addColorStop(1, '#e3b87e');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW_W, 228);
  // low sun + glow, left of centre (matches long shadows raking right)
  const sun = ctx.createRadialGradient(302, 198, 6, 302, 198, 330);
  sun.addColorStop(0, 'rgba(255,236,190,0.95)'); sun.addColorStop(0.16, 'rgba(255,205,130,0.55)');
  sun.addColorStop(0.55, 'rgba(240,170,100,0.18)'); sun.addColorStop(1, 'rgba(240,170,100,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, 700, 300);
  ctx.fillStyle = '#ffedc4'; ctx.beginPath(); ctx.arc(302, 198, 25, 0, 6.29); ctx.fill();
  // thin dusk cloud bands
  for (let i = 0; i < 7; i++) {
    const cy = 30 + i * 24 + hash2(i, 7) * 10, cx = hash2(i, 11) * 1050 + 80;
    ctx.fillStyle = i % 2 ? 'rgba(38,52,74,0.42)' : 'rgba(255,205,150,0.30)';
    ctx.beginPath(); ctx.ellipse(cx, cy, 130 + hash2(i, 13) * 150, 7 + hash2(i, 17) * 6, 0, 0, 6.29); ctx.fill();
  }
  const range = (baseY, amp, col, alpha, seedOff, capCol) => {
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(-30, baseY);
    for (let x = -30; x <= 1310; x += 62) {
      const idx = Math.floor((x + 400) / 62) + seedOff;
      const peak = baseY - amp * (0.45 + hash2(idx, seedOff * 3 + 1) * 0.85);
      ctx.lineTo(x + 31, peak); ctx.lineTo(x + 62, baseY - amp * 0.18 * hash2(idx, 5));
    }
    ctx.lineTo(1310, baseY + 40); ctx.lineTo(-30, baseY + 40); ctx.closePath(); ctx.fill();
    if (capCol) { // snow / blossom caps only on the tallest peaks
      ctx.fillStyle = capCol;
      for (let x = -30; x <= 1310; x += 62) {
        const idx = Math.floor((x + 400) / 62) + seedOff;
        const hgt = 0.45 + hash2(idx, seedOff * 3 + 1) * 0.85;
        if (hgt < 0.95) continue;
        const peak = baseY - amp * hgt, px = x + 31;
        poly(ctx, [[px - 15, peak + 24], [px, peak], [px + 15, peak + 24], [px + 5, peak + 16], [px, peak + 25], [px - 6, peak + 15]], capCol);
      }
    }
    ctx.restore();
  };
  range(212, 168, '#5d7488', 0.55, 3, 'rgba(238,244,248,0.8)');   // far, hazed
  // season wash on far range, split by the wave
  for (const [season, xFrom, xTo] of [[leftSeason, 0, splitX], [rightSeason, splitX, 1280]]) {
    const tint = { winter: 'rgba(150,190,215,0.20)', spring: 'rgba(201,123,146,0.16)',
      summer: 'rgba(217,164,65,0.16)', autumn: 'rgba(194,94,42,0.20)' }[season];
    ctx.fillStyle = tint; ctx.fillRect(xFrom, 40, Math.max(0, xTo - xFrom), 180);
  }
  range(226, 128, '#3d5468', 0.78, 17, 'rgba(230,238,244,0.65)'); // mid
  // haze band between ranges
  const haze = ctx.createLinearGradient(0, 168, 0, 238);
  haze.addColorStop(0, 'rgba(227,184,126,0)'); haze.addColorStop(0.6, 'rgba(227,184,126,0.28)'); haze.addColorStop(1, 'rgba(227,184,126,0)');
  ctx.fillStyle = haze; ctx.fillRect(0, 168, VIEW_W, 70);
  range(244, 92, '#24382f', 0.96, 41, null);                       // near, dark
  // far town silhouette on the near ridge: dark roofs, warm windows
  const townBase = 232;
  for (let i = 0; i < 11; i++) {
    const hx = 700 + i * 44 + hash2(i, 23) * 14, hw = 26 + hash2(i, 29) * 16;
    const hh = 20 + hash2(i, 31) * 22, hy = townBase - Math.abs(i - 5) * 2.4;
    ctx.fillStyle = '#1c2a30'; ctx.fillRect(hx - hw / 2, hy - hh, hw, hh);
    poly(ctx, [[hx - hw / 2 - 5, hy - hh], [hx, hy - hh - 17 - hash2(i, 37) * 9], [hx + hw / 2 + 5, hy - hh]], '#14222a');
    ctx.fillStyle = 'rgba(255,205,110,0.95)';
    ctx.fillRect(hx - 6, hy - hh + 8, 5, 7); ctx.fillRect(hx + 3, hy - hh + 12, 5, 7);
  }
  // watchtower silhouette with banner, left ridge
  const tx = 250, ty = 238;
  ctx.fillStyle = '#1c2a30'; ctx.fillRect(tx - 13, ty - 84, 26, 84);
  poly(ctx, [[tx - 20, ty - 82], [tx, ty - 116], [tx + 20, ty - 82]], '#14222a');
  ctx.fillStyle = 'rgba(255,205,110,0.95)'; ctx.fillRect(tx - 4, ty - 66, 8, 11);
  ctx.strokeStyle = '#14222a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(tx, ty - 116); ctx.lineTo(tx, ty - 140); ctx.stroke();
  poly(ctx, [[tx, ty - 140], [tx + 34, ty - 131], [tx, ty - 121]], PALETTE[leftSeason].roof);
  // pine silhouettes along the ridge
  ctx.fillStyle = '#16261f';
  for (let i = 0; i < 17; i++) {
    const px = 16 + i * 76 + hash2(i, 43) * 38, ph = 24 + hash2(i, 47) * 34;
    const py = 246 - hash2(i, 53) * 10;
    poly(ctx, [[px - ph * 0.34, py], [px, py - ph], [px + ph * 0.34, py]], '#16261f');
  }
  // birds against the dusk
  ctx.strokeStyle = 'rgba(16,28,38,0.8)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const bx = 140 + hash2(i, 59) * 980, by = 52 + hash2(i, 61) * 84, r = 8 + hash2(i, 67) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - r, by); ctx.quadraticCurveTo(bx - r / 2, by - r * 0.85, bx, by);
    ctx.quadraticCurveTo(bx + r / 2, by - r * 0.85, bx + r, by); ctx.stroke();
  }
  // rolling hill shoulder overlapping the ground's top edge (no straight seam)
  ctx.fillStyle = 'rgba(24,44,40,0.92)';
  ctx.beginPath(); ctx.moveTo(-20, 306);
  for (let x = -20; x <= 1300; x += 90) {
    ctx.quadraticCurveTo(x + 45, 238 + hash2(Math.floor(x / 90), 71) * 34, x + 90, 272 + hash2(Math.floor(x / 90), 73) * 22);
  }
  ctx.lineTo(1300, 316); ctx.quadraticCurveTo(640, 292, -20, 316); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,205,140,0.16)';
  ctx.beginPath(); ctx.moveTo(-20, 300);
  for (let x = -20; x <= 1300; x += 90) {
    ctx.quadraticCurveTo(x + 45, 234 + hash2(Math.floor(x / 90), 71) * 34, x + 90, 268 + hash2(Math.floor(x / 90), 73) * 22);
  }
  ctx.lineTo(1300, 282); ctx.quadraticCurveTo(640, 258, -20, 282); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, x, y, s, season) {
  shadow(ctx, x, y, 22 * s, 7 * s);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#8b97a5'; ctx.beginPath(); ctx.ellipse(0, -2, 17, 7, 0, 0, 6.29); ctx.fill();
  limb(ctx, [[0, 0], [0, -128]], 6, '#5a3a22');
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(0, -132, 6, 0, 6.29); ctx.fill();
  const col = PALETTE[season].roof;
  // waving swallow-tail banner with season emblem
  ctx.beginPath();
  ctx.moveTo(0, -126);
  ctx.quadraticCurveTo(30, -134, 58, -120);
  ctx.quadraticCurveTo(44, -106, 56, -88);
  ctx.quadraticCurveTo(28, -100, 0, -90);
  ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.moveTo(0, -126); ctx.quadraticCurveTo(28, -133, 52, -121); ctx.quadraticCurveTo(26, -114, 0, -108); ctx.closePath(); ctx.fill();
  drawYearwheel(ctx, 24, -108, 10, 0.4);
  ctx.restore();
}
function drawBridge(ctx, x, y, w, season) {
  // arched plank bridge with rails + posts, for lake/river crossings.
  // Support piers drop into the water with ripples + a soft reflection so
  // the span reads grounded, not floating over the lake.
  ctx.save(); ctx.translate(x, y);
  // reflection + shadow on the water below the deck
  ctx.strokeStyle = 'rgba(18,44,54,0.30)'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w / 2 + 6, 64); ctx.quadraticCurveTo(0, 86, w / 2 - 6, 64); ctx.stroke();
  ctx.strokeStyle = 'rgba(18,44,54,0.18)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-w / 2 + 22, 76); ctx.quadraticCurveTo(0, 94, w / 2 - 22, 76); ctx.stroke();
  ctx.strokeStyle = 'rgba(230,244,248,0.4)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 9; i++) {
    const rx = -w / 2 + 24 + i * (w - 48) / 8, ry = 66 + Math.sin(i / 8 * Math.PI) * 12 + (i % 2) * 7;
    ctx.beginPath(); ctx.moveTo(rx - 13, ry); ctx.quadraticCurveTo(rx, ry + 3, rx + 13, ry); ctx.stroke();
  }
  // piers: paired posts from the deck underside into the water, crossbar,
  // diagonal brace, stone footing + ripple rings at the waterline
  for (const f of [0.2, 0.5, 0.8]) {
    const px = -w / 2 + f * w, deckY = -Math.sin(f * Math.PI) * 17;
    for (const off of [-8, 8]) {
      ctx.fillStyle = '#5d3d22'; ctx.fillRect(px + off - 4.5, deckY + 2, 9, 62 - deckY);
      ctx.strokeStyle = 'rgba(38,24,10,0.65)'; ctx.lineWidth = 1.8;
      ctx.strokeRect(px + off - 4.5, deckY + 2, 9, 62 - deckY);
      ctx.fillStyle = 'rgba(255,214,150,0.28)'; ctx.fillRect(px + off - 4.5, deckY + 2, 3, 62 - deckY);
    }
    ctx.strokeStyle = '#4e331e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px - 13, deckY + 16); ctx.lineTo(px + 13, 52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 13, deckY + 16); ctx.lineTo(px - 13, 52); ctx.stroke();
    ctx.fillStyle = '#6b4630'; ctx.fillRect(px - 15, 30, 30, 7);
    ctx.fillStyle = '#7e8b96';
    ctx.beginPath(); ctx.ellipse(px, 63, 24, 8, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(38,50,60,0.55)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(230,244,248,0.55)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(px, 64, 34, 10, 0, 0.15, Math.PI - 0.15); ctx.stroke();
    ctx.strokeStyle = 'rgba(230,244,248,0.32)';
    ctx.beginPath(); ctx.ellipse(px, 66, 46, 13, 0, 0.2, Math.PI - 0.2); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(70,48,26,0.9)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.quadraticCurveTo(0, -34, w / 2, 0); ctx.stroke();
  for (let i = 0; i <= 12; i++) {
    const f = i / 12, px = -w / 2 + f * w, py = -Math.sin(f * Math.PI) * 17;
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.cos(f * Math.PI) * -0.32);
    ctx.fillStyle = i % 2 ? '#a06a38' : '#8a5a2e'; ctx.fillRect(-13, -5, 26, 10);
    ctx.strokeStyle = 'rgba(50,30,12,0.5)'; ctx.lineWidth = 1.6; ctx.strokeRect(-13, -5, 26, 10);
    ctx.restore();
    if (i % 3 === 0) { ctx.fillStyle = '#6b4630'; ctx.fillRect(px - 3.4, py - 34, 7, 34); }
  }
  ctx.strokeStyle = '#7a5236'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-w / 2, -30); ctx.quadraticCurveTo(0, -62, w / 2, -30); ctx.stroke();
  for (const dir of [-1, 1]) { // stone abutments grounding both ends
    ctx.fillStyle = '#7e8b96'; ctx.fillRect(dir * w / 2 - 14, -8, 28, 44);
    ctx.strokeStyle = 'rgba(38,50,60,0.6)'; ctx.lineWidth = 2;
    ctx.strokeRect(dir * w / 2 - 14, -8, 28, 44);
    ctx.beginPath();
    ctx.moveTo(dir * w / 2 - 14, 6); ctx.lineTo(dir * w / 2 + 14, 6);
    ctx.moveTo(dir * w / 2 - 14, 21); ctx.lineTo(dir * w / 2 + 14, 21);
    ctx.moveTo(dir * w / 2, -8); ctx.lineTo(dir * w / 2, 6);
    ctx.moveTo(dir * w / 2 - 7, 6); ctx.lineTo(dir * w / 2 - 7, 21);
    ctx.moveTo(dir * w / 2 + 7, 21); ctx.lineTo(dir * w / 2 + 7, 36);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(dir * w / 2 - 14, -8, 28, 6);
  }
  ctx.restore();
}


function drawTree(ctx, x, y, s, season) {
  const pal = PALETTE[season];
  shadow(ctx, x, y, 36 * s, 10 * s);
  // roots + tapered trunk with bark
  ctx.fillStyle = '#6e4a2e';
  for (const dir of [-1, 1]) poly(ctx, [[x + dir * 3 * s, y - 12 * s], [x + dir * 20 * s, y + 2 * s], [x + dir * 5 * s, y + 3 * s]], '#6e4a2e');
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, y); ctx.quadraticCurveTo(x - 6 * s, y - 34 * s, x - 3.6 * s, y - 54 * s);
  ctx.lineTo(x + 3.6 * s, y - 54 * s); ctx.quadraticCurveTo(x + 6 * s, y - 34 * s, x + 9 * s, y);
  ctx.quadraticCurveTo(x, y + 4 * s, x - 9 * s, y); ctx.closePath();
  const tg = ctx.createLinearGradient(x - 9 * s, 0, x + 9 * s, 0);
  tg.addColorStop(0, '#8a5f3a'); tg.addColorStop(0.6, '#6e4a2e'); tg.addColorStop(1, '#4e331e');
  ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2 * s; ctx.stroke();
  ctx.strokeStyle = 'rgba(40,24,10,0.55)'; ctx.lineWidth = 1.8 * s; ctx.lineCap = 'round';
  for (const dx of [-4, 0, 4]) {
    ctx.beginPath(); ctx.moveTo(x + dx * s, y - 5 * s);
    ctx.quadraticCurveTo(x + (dx + 1.4) * s, y - 28 * s, x + dx * 0.6 * s, y - 50 * s); ctx.stroke();
  }
  if (season === 'winter') {
    // snow pine: tiered triangular boughs, not a lollipop
    limb(ctx, [[x, y - 44 * s], [x - 26 * s, y - 62 * s]], 5 * s, '#4e331e');
    limb(ctx, [[x, y - 46 * s], [x + 26 * s, y - 64 * s]], 5 * s, '#4e331e');
    const tiers = [[62, -52], [50, -84], [37, -114], [23, -140]];
    tiers.forEach(([half, ty], ti) => {
      const col = ti % 2 ? '#274b5e' : '#33566b';
      ctx.beginPath();
      ctx.moveTo(x - half * s, y + ty * s);
      for (let k = 0; k < 6; k++) {
        const fx = -half + (k + 0.5) * half / 3;
        ctx.quadraticCurveTo(x + fx * s, y + (ty + 13) * s, x + (fx + half / 3) * s, y + ty * s);
      }
      ctx.lineTo(x, y + (ty - 44) * s); ctx.closePath();
      ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2 * s; ctx.stroke();
      // snow resting on each tier
      ctx.fillStyle = 'rgba(226,236,244,0.88)';
      ctx.beginPath();
      ctx.moveTo(x - half * 0.62 * s, y + (ty - 15) * s);
      ctx.quadraticCurveTo(x, y + (ty - 30) * s, x + half * 0.62 * s, y + (ty - 15) * s);
      ctx.quadraticCurveTo(x, y + (ty - 6) * s, x - half * 0.62 * s, y + (ty - 15) * s);
      ctx.fill();
    });
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y - 172 * s, 7 * s, 0, 6.29); ctx.fill();
    return;
  }
  // branches reaching into canopy
  limb(ctx, [[x, y - 46 * s], [x - 30 * s, y - 72 * s]], 6 * s, '#5d3d24');
  limb(ctx, [[x, y - 48 * s], [x + 30 * s, y - 74 * s]], 6 * s, '#5d3d24');
  limb(ctx, [[x, y - 50 * s], [x - 6 * s, y - 88 * s]], 5 * s, '#5d3d24');
  // scalloped canopy: many small leaf clusters around a shaded core
  const cx = x, cy = y - 92 * s;
  ctx.fillStyle = 'rgba(8,30,30,0.55)';
  ctx.beginPath(); ctx.ellipse(cx + 7 * s, cy + 14 * s, 54 * s, 41 * s, 0, 0, 6.29); ctx.fill();
  const clusters = [];
  for (let i = 0; i < 15; i++) {
    const a = i / 15 * 6.28 + hash2(i, Math.floor(x)) * 0.4;
    const rx = (28 + hash2(i, 7) * 20) * s, ry = (20 + hash2(i, 11) * 15) * s;
    clusters.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, (14 + hash2(i, 13) * 9) * s]);
  }
  clusters.push([cx, cy - 15 * s, 25 * s], [cx - 18 * s, cy - 4 * s, 21 * s], [cx + 19 * s, cy - 5 * s, 21 * s]);
  clusters.forEach(([px, py, r], i) => {
    ctx.fillStyle = i % 2 === 0 ? pal.tree2 : pal.tree;
    ctx.beginPath(); ctx.arc(px, py, r, 0, 6.29); ctx.fill();
  });
  // outline scallops + sunlit caps + fruit/blossom dots
  clusters.forEach(([px, py, r], i) => {
    ctx.fillStyle = 'rgba(255,214,150,0.30)';
    ctx.beginPath(); ctx.ellipse(px - r * 0.40, py - r * 0.46, r * 0.52, r * 0.30, -0.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(8,30,30,0.28)';
    ctx.beginPath(); ctx.ellipse(px + r * 0.30, py + r * 0.42, r * 0.55, r * 0.34, -0.4, 0, 6.29); ctx.fill();
    if (i % 2 === 0) {
      ctx.fillStyle = pal.accent;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(px + (hash2(i * 3 + k, 21) - 0.5) * r * 1.2, py + (hash2(i * 3 + k, 23) - 0.5) * r, 3.4 * s, 0, 6.29);
        ctx.fill();
      }
    }
  });
  ctx.strokeStyle = 'rgba(20,40,24,0.35)'; ctx.lineWidth = 2.2 * s;
  ctx.beginPath(); ctx.ellipse(cx, cy, 50 * s, 39 * s, 0, 0, 6.29); ctx.stroke();
  if (season === 'autumn') {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#b3541e' : '#d99a4e'; ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(x + (hash2(i, Math.floor(y)) - 0.5) * 82 * s, y + 3 + hash2(i, 3) * 8, 5.5 * s, 3 * s, i, 0, 6.29);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
function drawHouse(ctx, x, y, w, season, label) {
  const pal = PALETTE[season];
  const h = w * 0.72;
  shadow(ctx, x, y, w * 0.62, 14);
  // stone foundation + plaster wall with warm gradient shading
  ctx.fillStyle = '#8b97a5'; ctx.fillRect(x - w / 2 - 3, y - 12, w + 6, 12);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 6; i++) ctx.fillRect(x - w / 2 + i * w / 6 + 3, y - 10, w / 6 - 7, 3);
  const wall = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  wall.addColorStop(0, season === 'winter' ? '#d9e4ec' : '#e6d3ac');
  wall.addColorStop(0.62, season === 'winter' ? '#b9c9d6' : '#cdb088');
  wall.addColorStop(1, season === 'winter' ? '#8ba2b4' : '#a37f56');
  ctx.fillStyle = wall; ctx.fillRect(x - w / 2, y - h, w, h);
  // timber framing
  ctx.strokeStyle = 'rgba(90,60,35,0.65)'; ctx.lineWidth = 4;
  ctx.strokeRect(x - w / 2, y - h, w, h);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - h * 0.52); ctx.lineTo(x + w / 2, y - h * 0.52);
  ctx.moveTo(x - w * 0.28, y - h); ctx.lineTo(x - w * 0.28, y);
  ctx.moveTo(x + w * 0.28, y - h); ctx.lineTo(x + w * 0.28, y);
  ctx.stroke();
  // chimney + smoke puffs (behind roof ridge)
  ctx.fillStyle = '#9a6a58'; ctx.fillRect(x + w * 0.24, y - h - w * 0.44, 17, w * 0.34);
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x + w * 0.24 + 10, y - h - w * 0.44, 7, w * 0.34);
  ctx.fillStyle = 'rgba(220,226,232,0.55)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x + w * 0.24 + 9 + i * 9, y - h - w * 0.44 - 12 - i * 15, 8 + i * 4.5, 0, 6.29);
    ctx.fill();
  }
  // extruded roof: lit left slope, shaded right slope, ridge highlight
  const ridgeY = y - h - w * 0.46, eaveY = y - h + 4;
  ctx.fillStyle = pal.roof;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.64, eaveY); ctx.lineTo(x, ridgeY); ctx.lineTo(x + w * 0.64, eaveY); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,214,150,0.30)';
  ctx.beginPath(); ctx.moveTo(x - w * 0.64, eaveY); ctx.lineTo(x, ridgeY); ctx.lineTo(x, eaveY); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(8,26,32,0.38)';
  ctx.beginPath(); ctx.moveTo(x, ridgeY); ctx.lineTo(x + w * 0.64, eaveY); ctx.lineTo(x, eaveY); ctx.closePath(); ctx.fill();
  // shingle rows following both slopes
  ctx.strokeStyle = 'rgba(0,0,0,0.20)'; ctx.lineWidth = 2.4;
  for (let r = 1; r <= 3; r++) {
    const f = r / 4, yy = ridgeY + (eaveY - ridgeY) * f, half = w * 0.64 * f;
    ctx.beginPath(); ctx.moveTo(x - half, yy); ctx.lineTo(x + half, yy); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 3, ridgeY + 2); ctx.lineTo(x + 3, ridgeY + 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(60,35,18,0.7)'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(x - w * 0.64, eaveY); ctx.lineTo(x + w * 0.64, eaveY); ctx.stroke();
  if (season === 'winter') {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(x - w * 0.32, y - h - w * 0.235); ctx.lineTo(x, ridgeY); ctx.lineTo(x + w * 0.32, y - h - w * 0.235); ctx.lineTo(x, y - h - w * 0.155); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(190,220,240,0.8)';
    for (let i = 0; i < 5; i++) { // icicles on eave
      const ix = x - w * 0.5 + i * w * 0.25;
      ctx.beginPath(); ctx.moveTo(ix - 3.4, eaveY); ctx.lineTo(ix, eaveY + 13); ctx.lineTo(ix + 3.4, eaveY); ctx.closePath(); ctx.fill();
    }
  }
  // door with arch shading + step; glowing cross windows with flower boxes
  ctx.fillStyle = '#6b4630'; rr(ctx, x - 13, y - 46, 26, 46, 11); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(ctx, x - 13, y - 46, 10, 46, 8); ctx.fill();
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x + 7, y - 23, 3.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#a8b4bf'; ctx.fillRect(x - 19, y - 4, 38, 5);
  for (const wx of [x - w * 0.38, x + w * 0.24]) {
    ctx.shadowColor = 'rgba(255,205,80,0.85)'; ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffd76a'; ctx.fillRect(wx, y - h * 0.68, 18, 18);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 2.4;
    ctx.strokeRect(wx, y - h * 0.68, 18, 18);
    ctx.beginPath();
    ctx.moveTo(wx + 9, y - h * 0.68); ctx.lineTo(wx + 9, y - h * 0.68 + 18);
    ctx.moveTo(wx, y - h * 0.68 + 9); ctx.lineTo(wx + 18, y - h * 0.68 + 9);
    ctx.stroke();
    ctx.fillStyle = '#7a4a24'; ctx.fillRect(wx - 2, y - h * 0.68 + 19, 22, 6);
    ctx.fillStyle = pal.accent;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(wx + 2 + i * 5.4, y - h * 0.68 + 18, 2.8, 0, 6.29); ctx.fill(); }
  }
  if (label) text(ctx, label, x, ridgeY - 16, 17, '#fff', 'center');
}
function drawShrine(ctx, x, y, season, t) {
  shadow(ctx, x, y, 74, 15);
  ctx.fillStyle = '#9aa7b4';
  ctx.fillRect(x - 62, y - 118, 20, 118); ctx.fillRect(x + 42, y - 118, 20, 118);
  ctx.fillStyle = '#7e8b99'; ctx.fillRect(x - 76, y - 142, 152, 26);
  ctx.fillStyle = PALETTE[season].roof; ctx.fillRect(x - 76, y - 150, 152, 10);
  drawYearwheel(ctx, x, y - 196 + Math.sin(t * 1.6) * 5, 44, t * 0.9);
  ctx.fillStyle = 'rgba(227,179,65,0.20)';
  ctx.beginPath(); ctx.ellipse(x, y - 4, 86, 18, 0, 0, 6.29); ctx.fill();
}
export function drawYearwheel(ctx, x, y, r, rot) {
  const cols = ['#c97b92', '#d9a441', '#c25e2a', '#6fa8c4'];
  ctx.save();
  ctx.shadowColor = 'rgba(227,179,65,0.85)'; ctx.shadowBlur = 16;
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = cols[i]; ctx.lineWidth = r * 0.27;
    ctx.beginPath(); ctx.arc(x, y, r, rot + i * Math.PI / 2 + 0.10, rot + (i + 1) * Math.PI / 2 - 0.10); ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r * 1.18, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.82, 0, 6.29); ctx.stroke();
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x, y, r * 0.20, 0, 6.29); ctx.fill();
  ctx.restore();
}

// Person ~128px at scale 1: real face, shaped hair per character, shoulders,
// arms with hands holding a shaped blade/staff/bow, belt, boots. Distinct
// silhouettes: hero long hair + circlet, Wren braid + flower, Sol sun hood,
// Sef spiky + headband, Noor pale bob + earmuffs; NPCs vary by phase hash.
export function drawPerson(ctx, x, y, s, cloak, opts = {}) {
  const bob = Math.sin((opts.phase || 0) * 2.2) * 2.6 * s;
  shadow(ctx, x, y, 34 * s, 10 * s);
  if (opts.glow) {
    const g = ctx.createRadialGradient(x, y - 74 * s, 8, x, y - 74 * s, 108 * s);
    g.addColorStop(0, 'rgba(255,226,130,0.5)'); g.addColorStop(0.55, 'rgba(227,179,65,0.18)'); g.addColorStop(1, 'rgba(227,179,65,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 74 * s, 108 * s, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(227,179,65,0.85)'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(x, y + 2, 44 * s, 12 * s, 0, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = 'rgba(227,179,65,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y + 2, 56 * s, 15 * s, 0, 0, 6.29); ctx.stroke();
  }
  const name = opts.name || '';
  const style = opts.hairStyle || (name === 'Wren' ? 'braid' : name === 'Sol' ? 'hood'
    : name === 'Sef' ? 'spiky' : name === 'Noor' ? 'bob'
    : opts.glow ? 'hero' : ['long', 'bun', 'short', 'bob'][Math.floor(hash2(Math.floor((opts.phase || 0) * 10), 31) * 4)]);
  const skins = ['#f2c79b', '#e8b088', '#c98a5e', '#8a5a3a', '#f6d3ae'];
  const skin = opts.skin || (opts.glow ? '#f2c79b' : skins[Math.floor(hash2(Math.floor((opts.phase || 1) * 7), 37) * skins.length)]);
  const hair = opts.hair || (style === 'hood' ? cloak : ['#3a2a1c', '#7a3a1c', '#241a12', '#a86a2e', '#5a4632'][Math.floor(hash2(Math.floor((opts.phase || 2) * 13), 41) * 5)]);
  ctx.save(); ctx.translate(x, y + bob); ctx.scale((opts.facing || 1) * s * 0.90, s * 1.14);
  if (opts.halo) drawYearwheel(ctx, 0, -156, 28, opts.time || 0);
  const atk = !!opts.attack;
  // cape behind body, offset to the trailing side
  ctx.beginPath();
  ctx.moveTo(-12, -90);
  ctx.quadraticCurveTo(-46, -78, -58, -34);
  ctx.quadraticCurveTo(-64, -8, -46, 2);
  ctx.quadraticCurveTo(-34, -8, -26, 0);
  ctx.quadraticCurveTo(-18, -10, -12, -4);
  ctx.quadraticCurveTo(-16, -46, -4, -88);
  ctx.closePath(); ctx.fillStyle = cloak; ctx.fill();
  ctx.fillStyle = 'rgba(7,24,32,0.55)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.45)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-14, -88); ctx.quadraticCurveTo(-44, -76, -56, -36); ctx.stroke();
  // boots + legs (stride when attacking)
  const legSwing = atk ? 15 : 6 + Math.sin((opts.phase || 0) * 2.2) * 4;
  for (const [lx, sw] of [[-9, legSwing], [9, -legSwing]]) {
    limb(ctx, [[lx, -38], [lx + sw * 0.55, -19], [lx + sw, -3]], 9.5, '#2c2c38');
    // boot with toe + cuff
    poly(ctx, [[lx + sw - 7, -9], [lx + sw + 8, -9], [lx + sw + 13, -1], [lx + sw + 12, 2], [lx + sw - 7, 2]], '#5a3a22', OUTLINE, 2);
    ctx.fillStyle = GOLD; ctx.fillRect(lx + sw - 7, -11, 15, 4);
  }
  // cloak / tunic body: shoulders, tapered waist, flared hem with folds
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(-24, -86);
    ctx.quadraticCurveTo(-22, -64, -16, -52);
    ctx.quadraticCurveTo(-19, -30, -27, -8);
    ctx.quadraticCurveTo(-20, -3, -12, -8);
    ctx.quadraticCurveTo(-4, -3, 4, -8);
    ctx.quadraticCurveTo(13, -3, 21, -9);
    ctx.quadraticCurveTo(19, -30, 16, -52);
    ctx.quadraticCurveTo(22, -64, 24, -86);
    ctx.quadraticCurveTo(11, -94, 0, -94);
    ctx.quadraticCurveTo(-11, -94, -24, -86);
    ctx.closePath();
  };
  const bg = ctx.createLinearGradient(-28, 0, 28, 0);
  bg.addColorStop(0, cloak); bg.addColorStop(0.45, cloak); bg.addColorStop(1, 'rgba(0,0,0,0.001)');
  bodyPath(); ctx.fillStyle = cloak; ctx.fill();
  bodyPath(); ctx.fillStyle = 'rgba(255,214,150,0.20)';
  ctx.save(); ctx.clip(); ctx.fillRect(-30, -96, 19, 98);
  ctx.fillStyle = 'rgba(7,24,32,0.34)'; ctx.fillRect(7, -96, 24, 98);
  // fold shading
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (const fx of [-14, -6, 6, 14]) {
    ctx.beginPath(); ctx.moveTo(fx, -48); ctx.quadraticCurveTo(fx + 2, -26, fx + (fx < 0 ? -3 : 3), -8); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath(); ctx.moveTo(-13, -52); ctx.quadraticCurveTo(-15, -28, -13, -10); ctx.stroke();
  ctx.restore();
  bodyPath(); ctx.strokeStyle = OUTLINE; ctx.lineWidth = opts.glow ? 3.6 : 3; ctx.stroke();
  // chest panel + collar V + clasp
  poly(ctx, [[-11, -90], [11, -90], [6, -60], [-6, -60]], 'rgba(255,236,200,0.16)');
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-14, -88); ctx.lineTo(0, -70); ctx.lineTo(14, -88); ctx.stroke();
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(0, -68, 5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#8a4a63'; ctx.beginPath(); ctx.arc(0, -68, 2.6, 0, 6.29); ctx.fill();
  // belt with buckle + pouch
  ctx.fillStyle = '#3d2812'; ctx.fillRect(-17, -54, 34, 9);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.strokeRect(-17, -54, 34, 9);
  ctx.fillStyle = GOLD; rr(ctx, -6, -55, 12, 11, 3); ctx.fill();
  ctx.fillStyle = '#6e4520'; rr(ctx, 10, -47, 12, 14, 4); ctx.fill();
  ctx.strokeStyle = OUTLINE; rr(ctx, 10, -47, 12, 14, 4); ctx.stroke();
  // hem trim
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(-26, -9); ctx.quadraticCurveTo(0, -2, 20, -10); ctx.stroke();
  // centre slit + stepping legs over the hem (no bell-dress silhouette)
  poly(ctx, [[-4, -34], [5, -34], [2, -6], [-2, -6]], 'rgba(7,24,32,0.55)');
  for (const [lx, sw] of [[-9, legSwing], [9, -legSwing]]) {
    limb(ctx, [[lx, -36], [lx + sw * 0.55, -19], [lx + sw, -3]], 9, '#2c2c38');
    poly(ctx, [[lx + sw - 7, -9], [lx + sw + 8, -9], [lx + sw + 13, -1], [lx + sw + 12, 2], [lx + sw - 7, 2]], '#4a3220', OUTLINE, 2);
  }
  // pauldrons (hero + companions) / shoulder pads
  for (const dir of [-1, 1]) {
    ctx.fillStyle = opts.glow || name ? '#93a5b2' : cloak;
    ctx.beginPath(); ctx.ellipse(dir * 21, -86, 11, 8.4, dir * 0.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(dir * 18, -90, 5.4, 3.2, dir * 0.5, 0, 6.29); ctx.fill();
    if (opts.glow || name) { ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(dir * 24, -82, 2.8, 0, 6.29); ctx.fill(); }
  }
  // arms: sleeved upper + forearm + skin hand. Right arm holds weapon.
  const handR = atk ? [44, -104] : [34, -60];
  const handL = opts.staff ? [-36, -68] : [-37, -54 + Math.sin((opts.phase || 0) * 2.2) * 3];
  limb(ctx, [[-20, -84], [-31, -70], handL], 10.5, cloak);
  limb(ctx, [[20, -84], [33, atk ? -90 : -72], handR], 10.5, cloak);
  limb(ctx, [[-22, -82], [-32, -68], handL], 12, 'rgba(0,0,0,0.001)');
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(handL[0] + 4, handL[1] - 7); ctx.lineTo(handL[0] - 2, handL[1] + 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(handR[0] - 6, handR[1] + 4); ctx.lineTo(handR[0] + 1, handR[1] - 6); ctx.stroke();
  for (const [hx2, hy2] of [handL, handR]) {
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(hx2, hy2, 6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  }
  // weapon: shaped blade with fuller, guard, grip, pommel (or bow for Wren)
  if (name === 'Wren' && opts.weapon !== 'none') {
    ctx.strokeStyle = '#6b4630'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(handR[0] - 4, handR[1] - 42);
    ctx.quadraticCurveTo(handR[0] + 26, handR[1] - 6, handR[0] - 2, handR[1] + 34); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(handR[0] - 4, handR[1] - 42); ctx.lineTo(handR[0] + (atk ? -16 : 2), handR[1] - 4); ctx.lineTo(handR[0] - 2, handR[1] + 34); ctx.stroke();
    if (atk) limb(ctx, [[handR[0] - 14, handR[1] - 4], [handR[0] + 52, handR[1] - 12]], 3.4, '#e8eef4');
    ctx.fillStyle = '#c97b92'; ctx.beginPath(); ctx.arc(handR[0] - 4, handR[1] - 44, 4.4, 0, 6.29); ctx.fill();
  } else if (opts.weapon !== 'none') {
    ctx.save(); ctx.translate(handR[0], handR[1]); ctx.rotate(atk ? -0.85 : 0.5);
    // grip + pommel behind hand
    limb(ctx, [[-13, 0], [2, 0]], 6, '#4e331e');
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(-16, 0, 5.4, 0, 6.29); ctx.fill();
    // guard
    ctx.fillStyle = GOLD; rr(ctx, 1, -13, 6, 26, 3); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; rr(ctx, 1, -13, 6, 26, 3); ctx.stroke();
    // blade: tapered polygon with lit top edge + fuller
    poly(ctx, [[7, -5.6], [68, -3.6], [88, 0], [68, 4.2], [7, 5.6]], '#dfe7ee', OUTLINE, 2);
    poly(ctx, [[7, -5.6], [68, -3.6], [88, 0], [7, 0]], 'rgba(255,240,210,0.8)');
    ctx.strokeStyle = 'rgba(90,110,135,0.7)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(70, 0); ctx.stroke();
    ctx.restore();
    if (atk) { // slash arc with sparkle
      ctx.strokeStyle = 'rgba(255,243,176,0.6)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(18, -78, 66, -1.9, 0.35); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(18, -78, 74, -1.7, 0.15); ctx.stroke();
    }
  }
  if (opts.staff) {
    limb(ctx, [[handL[0], handL[1] + 44], [handL[0] - 5, handL[1] - 62]], 6, '#6b4630');
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(handL[0] - 5, handL[1] - 70, 12, 0, 6.29); ctx.stroke();
    const sg = ctx.createRadialGradient(handL[0] - 5, handL[1] - 70, 2, handL[0] - 5, handL[1] - 70, 20);
    sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.4, opts.staff); sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(handL[0] - 5, handL[1] - 70, 20, 0, 6.29); ctx.fill();
    ctx.fillStyle = opts.staff; ctx.beginPath(); ctx.arc(handL[0] - 5, handL[1] - 70, 8, 0, 6.29); ctx.fill();
  }
  // ---- head + face ----
  const hy = -116;
  // long hair behind shoulders first
  if (style === 'hero' || style === 'long' || style === 'braid') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-15, hy - 8);
    ctx.quadraticCurveTo(-21, hy + 30, -17, hy + 52);
    ctx.quadraticCurveTo(-11, hy + 40, -10, hy + 20);
    ctx.lineTo(10, hy + 20);
    ctx.quadraticCurveTo(11, hy + 40, 17, hy + 52);
    ctx.quadraticCurveTo(21, hy + 30, 15, hy - 8);
    ctx.quadraticCurveTo(0, hy - 24, -15, hy - 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-12, hy - 4); ctx.quadraticCurveTo(-16, hy + 24, -13, hy + 44); ctx.stroke();
  }
  if (style === 'braid') { // side braid with bands
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? hair : 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(17 + (i % 2 ? 3 : -1), hy + 24 + i * 11, 6.4, 8, 0.4, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = '#c97b92'; ctx.beginPath(); ctx.arc(19, hy + 80, 4.4, 0, 6.29); ctx.fill();
  }
  // ears + face oval with chin
  ctx.fillStyle = skin;
  for (const dir of [-1, 1]) { ctx.beginPath(); ctx.ellipse(dir * 13.5, hy + 2, 4, 6, 0, 0, 6.29); ctx.fill(); }
  ctx.beginPath();
  ctx.moveTo(-13, hy - 10);
  ctx.quadraticCurveTo(-14, hy + 9, -7, hy + 19);
  ctx.quadraticCurveTo(0, hy + 25, 7, hy + 19);
  ctx.quadraticCurveTo(14, hy + 9, 13, hy - 10);
  ctx.quadraticCurveTo(7, hy - 19, 0, hy - 19);
  ctx.quadraticCurveTo(-7, hy - 19, -13, hy - 10);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  ctx.beginPath(); ctx.ellipse(8, hy + 6, 5.6, 12, 0.2, 0, 6.29); ctx.fill();
  // blush + nose + mouth
  ctx.fillStyle = 'rgba(210,130,140,0.28)';
  for (const dir of [-1, 1]) { ctx.beginPath(); ctx.ellipse(dir * 8.6, hy + 10, 3.6, 2.2, 0, 0, 6.29); ctx.fill(); }
  ctx.strokeStyle = 'rgba(140,90,60,0.8)'; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(1.5, hy + 3); ctx.quadraticCurveTo(3.4, hy + 7, 1, hy + 9); ctx.stroke();
  // mouth: firm line with a confident smirk (never a surprised O)
  ctx.strokeStyle = '#6e3527'; ctx.lineWidth = 1.7;
  ctx.beginPath();
  if (atk) { ctx.moveTo(-4.4, hy + 15.2); ctx.quadraticCurveTo(0.4, hy + 15.9, 4.8, hy + 14.2); }
  else { ctx.moveTo(-3.8, hy + 14.7); ctx.quadraticCurveTo(0.2, hy + 15.8, 4.4, hy + 13.9); }
  ctx.stroke();
  // eyes: almond, white, iris, pupil, highlight, flatter upper lid
  const iris = opts.glow ? '#2b6cb0' : name === 'Wren' ? '#2e8b4a' : name === 'Noor' ? '#4aa8d8' : name === 'Sef' ? '#b25a12' : '#5a3a1c';
  for (const dir of [-1, 1]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(dir * 6.0, hy + 1, 3.4, 2.25, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = iris; ctx.beginPath(); ctx.arc(dir * 6.0 + 0.7, hy + 1.2, 2.05, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#16202c'; ctx.beginPath(); ctx.arc(dir * 6.0 + 0.7, hy + 1.3, 1.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(dir * 6.0 + 1.6, hy + 0.1, 0.85, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#2a1e14'; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.arc(dir * 6.0, hy + 1.3, 3.5, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  }
  // hair top / hood / headband, shaped per style
  if (style === 'hood') {
    ctx.beginPath();
    ctx.moveTo(-21, hy + 16);
    ctx.quadraticCurveTo(-25, hy - 18, 0, hy - 27);
    ctx.quadraticCurveTo(25, hy - 18, 21, hy + 16);
    ctx.quadraticCurveTo(14, hy + 6, 13, hy - 6);
    ctx.quadraticCurveTo(6, hy - 15, 0, hy - 15);
    ctx.quadraticCurveTo(-6, hy - 15, -13, hy - 6);
    ctx.quadraticCurveTo(-14, hy + 6, -21, hy + 16);
    ctx.closePath(); ctx.fillStyle = cloak; ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-14, hy + 8); ctx.quadraticCurveTo(-16, hy - 12, 0, hy - 19); ctx.quadraticCurveTo(16, hy - 12, 14, hy + 8); ctx.stroke();
    // sun disc on hood
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(0, hy - 24, 6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.28;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8, hy - 24 + Math.sin(a) * 8);
      ctx.lineTo(Math.cos(a) * 12, hy - 24 + Math.sin(a) * 12); ctx.stroke();
    }
  } else if (style === 'spiky') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-17, hy - 4);
    const spikes = [[-19, -16], [-11, -12], [-8, -22], [-1, -14], [3, -23], [9, -13], [16, -19], [17, -4], [10, -11], [0, -13], [-10, -11]];
    spikes.forEach(([px, py]) => ctx.lineTo(px, hy + py));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2; ctx.stroke();
    // ember headband with tails
    ctx.fillStyle = '#7d3418'; ctx.fillRect(-14, hy - 13, 28, 6.4);
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.strokeRect(-14, hy - 13, 28, 6.4);
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(0, hy - 9.5, 4, 0, 6.29); ctx.fill();
    poly(ctx, [[-17, hy - 10], [-30, hy + 8], [-20, hy + 10], [-15, hy - 4]], '#a83a12', OUTLINE, 1.8);
  } else {
    // swept fringe with side locks
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-15, hy + 8);
    ctx.quadraticCurveTo(-17, hy - 15, -5, hy - 21);
    ctx.quadraticCurveTo(7, hy - 25, 14, hy - 13);
    ctx.quadraticCurveTo(16, hy - 3, 14, hy + 10);
    ctx.quadraticCurveTo(11, hy - 3, 7.5, hy - 8);
    ctx.quadraticCurveTo(3, hy - 2, -2, hy - 9);
    ctx.quadraticCurveTo(-7, hy - 3, -10, hy - 9);
    ctx.quadraticCurveTo(-13, hy - 1, -15, hy + 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-9, hy - 15); ctx.quadraticCurveTo(0, hy - 21, 9, hy - 14); ctx.stroke();
    if (style === 'bun') {
      ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(0, hy - 27, 10, 0, 6.29); ctx.fill();
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(0, hy - 27, 3.4, 0, 6.29); ctx.fill();
    }
    if (style === 'bob') { // Noor: pale bob + frost earmuffs
      ctx.fillStyle = hair;
      for (const dir of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(dir * 17, hy + 8, 6.5, 15, dir * 0.12, 0, 6.29); ctx.fill();
        ctx.fillStyle = '#a9c8d8'; ctx.beginPath(); ctx.arc(dir * 18, hy - 2, 7.5, 0, 6.29); ctx.fill();
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = hair;
      }
      ctx.strokeStyle = '#7fd4ff'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(0, hy - 4, 19, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    }
    if (style === 'braid') { // flower in hair
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * 6.28;
        ctx.fillStyle = '#ff9ec4';
        ctx.beginPath(); ctx.arc(-11 + Math.cos(a) * 3.8, hy - 14 + Math.sin(a) * 3.8, 3.3, 0, 6.29); ctx.fill();
      }
      ctx.fillStyle = '#e3b341'; ctx.beginPath(); ctx.arc(-11, hy - 14, 2.7, 0, 6.29); ctx.fill();
    }
  }
  // brows last (over fringe): angled down toward the nose = determined,
  // not raised arches. Inner end low, outer end higher, firm weight.
  ctx.strokeStyle = hair === cloak ? '#7a4a12' : hair; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 2.5, hy - 3.9);
    ctx.quadraticCurveTo(dir * 6.0, hy - 5.6, dir * 9.7, hy - 6.1);
    ctx.stroke();
  }
  if (opts.glow || style === 'hero') { // gold circlet with gem
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, hy - 6, 13.8, Math.PI * 1.14, Math.PI * 1.86); ctx.stroke();
    ctx.fillStyle = '#6fa8c4';
    poly(ctx, [[0, hy - 24], [4.4, hy - 18], [0, hy - 12.5], [-4.4, hy - 18]], '#6fa8c4', OUTLINE, 1.6);
  }
  ctx.restore();
  if (opts.name) {
    ctx.save();
    ctx.font = "800 17px system-ui, 'Segoe UI', sans-serif";
    const tw = ctx.measureText(opts.name).width;
    ctx.fillStyle = 'rgba(9,20,28,0.52)';
    rr(ctx, x - tw / 2 - 8, y - 172 * s + bob - 11, tw + 16, 22, 11); ctx.fill();
    ctx.restore();
    text(ctx, opts.name, x, y - 172 * s + bob, 16, '#f2ead8', 'center');
  }
}

function drawBeast(ctx, x, y, s, kind, t, phase) {
  // Believable quadruped in profile: jointed legs with hooves/paws, neck,
  // shaped head with snout/eye/ear, antlers (stag) or ruff (wolf), tail.
  const palettes = {
    wolf: { body: '#3d5a70', dark: '#263d4e', light: '#7494aa', belly: '#b4c8d4' },
    stag: { body: '#a86a3a', dark: '#7a4a24', light: '#d9a05e', belly: '#f0dcbc' },
    fox: { body: '#c25e24', dark: '#8a3d12', light: '#f0a05e', belly: '#fbe8d0' },
    boar: { body: '#6b5a4a', dark: '#453a2e', light: '#9a8468', belly: '#c9b498' },
  };
  const P = palettes[kind] || palettes.stag;
  const bob = Math.sin(t * 3.2 + (phase || 0)) * 2;
  ctx.save(); ctx.translate(x, y + bob); ctx.scale(s, s);
  // far legs (darker, behind body)
  for (const [lx, bend] of [[-30, 6], [24, -6]]) {
    limb(ctx, [[lx, -34], [lx + bend, -18], [lx + bend * 0.4, -3]], 9, P.dark);
    poly(ctx, [[lx + bend * 0.4 - 5, -6], [lx + bend * 0.4 + 8, -6], [lx + bend * 0.4 + 9, 0], [lx + bend * 0.4 - 5, 0]], '#2e2418');
  }
  // tail
  if (kind === 'wolf' || kind === 'fox') {
    ctx.fillStyle = P.dark;
    ctx.beginPath();
    ctx.moveTo(-42, -52);
    ctx.quadraticCurveTo(-70, -58, -74, -30);
    ctx.quadraticCurveTo(-62, -16, -48, -26);
    ctx.quadraticCurveTo(-40, -38, -42, -52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = P.belly;
    ctx.beginPath(); ctx.ellipse(-68, -28, 9, 12, 0.5, 0, 6.29); ctx.fill();
  } else {
    limb(ctx, [[-44, -54], [-58, -38], [-54, -22]], 7, P.dark);
    ctx.fillStyle = P.dark; ctx.beginPath(); ctx.ellipse(-54, -18, 6, 10, 0.3, 0, 6.29); ctx.fill();
  }
  // body: chest, barrel, haunch
  ctx.beginPath();
  ctx.moveTo(-46, -58);
  ctx.quadraticCurveTo(-50, -34, -34, -26);
  ctx.quadraticCurveTo(-6, -18, 22, -24);
  ctx.quadraticCurveTo(44, -28, 46, -48);
  ctx.quadraticCurveTo(44, -66, 24, -70);
  ctx.quadraticCurveTo(-16, -76, -38, -68);
  ctx.quadraticCurveTo(-45, -64, -46, -58);
  ctx.closePath();
  const bg2 = ctx.createLinearGradient(0, -76, 0, -18);
  bg2.addColorStop(0, P.light); bg2.addColorStop(0.45, P.body); bg2.addColorStop(1, P.dark);
  ctx.fillStyle = bg2; ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6; ctx.stroke();
  // belly + haunch/shoulder shading + spots (stag) / saddle (wolf)
  ctx.fillStyle = P.belly; ctx.globalAlpha = 0.75;
  ctx.beginPath(); ctx.ellipse(0, -28, 30, 10, 0, 0, 6.29); ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-30, -46, 17, 0.4, 2.4); ctx.stroke();
  ctx.beginPath(); ctx.arc(30, -46, 15, 0.7, 2.7); ctx.stroke();
  if (kind === 'stag') {
    ctx.fillStyle = 'rgba(240,226,196,0.5)';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.arc(-34 + (i % 5) * 16 + hash2(i, 3) * 6, -58 + Math.floor(i / 5) * 16 + hash2(i, 5) * 6, 3.4, 0, 6.29);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath(); ctx.ellipse(-4, -62, 34, 11, -0.06, 0, 6.29); ctx.fill();
  }
  // near legs with joints + hooves/paws
  for (const [lx, bend] of [[-20, -5], [34, 5]]) {
    limb(ctx, [[lx, -32], [lx + bend, -17], [lx + bend * 0.3, -3]], 10, P.body);
    limb(ctx, [[lx, -32], [lx + bend, -17]], 10, 'rgba(255,255,255,0.14)');
    poly(ctx, [[lx + bend * 0.3 - 5, -6], [lx + bend * 0.3 + 9, -6], [lx + bend * 0.3 + 10, 0], [lx + bend * 0.3 - 5, 0]], '#2e2418', OUTLINE, 1.6);
  }
  // neck rising to head
  ctx.fillStyle = P.body;
  ctx.beginPath();
  ctx.moveTo(28, -64);
  ctx.quadraticCurveTo(48, -84, 54, -102);
  ctx.lineTo(72, -94);
  ctx.quadraticCurveTo(62, -66, 48, -42);
  ctx.quadraticCurveTo(36, -48, 28, -64);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = P.belly; ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.moveTo(48, -44); ctx.quadraticCurveTo(60, -68, 66, -92); ctx.lineTo(72, -94);
  ctx.quadraticCurveTo(62, -66, 52, -42); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  if (kind === 'wolf' || kind === 'fox') { // cheek ruff spikes
    ctx.fillStyle = P.dark;
    for (let i = 0; i < 4; i++) {
      poly(ctx, [[44 + i * 3, -78 + i * 9], [30 + i * 2, -70 + i * 10], [46 + i * 3, -64 + i * 9]], P.dark);
    }
  }
  if (kind === 'boar') { // bristle mane
    ctx.strokeStyle = P.dark; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath(); ctx.moveTo(-30 + i * 11, -72);
      ctx.lineTo(-34 + i * 11, -88 - hash2(i, 7) * 8); ctx.stroke();
    }
  }
  // head in profile: skull, tapered snout, jaw, nose, eye, ear
  const hx = 62, hy = -104;
  ctx.fillStyle = P.body;
  ctx.beginPath();
  ctx.moveTo(hx - 14, hy - 10);
  ctx.quadraticCurveTo(hx + 2, hy - 20, hx + 14, hy - 12);
  ctx.quadraticCurveTo(hx + 34, hy - 6, hx + 42, hy + 2);   // snout top
  ctx.quadraticCurveTo(hx + 44, hy + 8, hx + 36, hy + 10);  // nose bridge end
  ctx.lineTo(hx + 16, hy + 14);                              // jaw underside
  ctx.quadraticCurveTo(hx - 6, hy + 18, hx - 13, hy + 6);
  ctx.quadraticCurveTo(hx - 18, hy - 2, hx - 14, hy - 10);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = P.belly; ctx.globalAlpha = 0.85; // muzzle
  ctx.beginPath(); ctx.ellipse(hx + 30, hy + 6, 14, 7.5, 0.15, 0, 6.29); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#241a14'; // nose
  ctx.beginPath(); ctx.ellipse(hx + 41, hy + 3, 5.4, 4.4, 0.3, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.arc(hx + 39.4, hy + 1.4, 1.6, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(30,20,14,0.75)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; // mouth
  ctx.beginPath(); ctx.moveTo(hx + 38, hy + 10); ctx.quadraticCurveTo(hx + 28, hy + 13, hx + 18, hy + 12); ctx.stroke();
  if (kind === 'wolf' || kind === 'fox') { // fang
    poly(ctx, [[hx + 32, hy + 11], [hx + 35.4, hy + 11], [hx + 33.6, hy + 18]], '#fff', OUTLINE, 1.2);
  }
  if (kind === 'boar') { // tusk + flat snout disc
    ctx.strokeStyle = '#f2e6c8'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(hx + 30, hy + 12); ctx.quadraticCurveTo(hx + 42, hy + 8, hx + 42, hy - 4); ctx.stroke();
  }
  // eye with brow
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(hx + 8, hy - 4, 5.4, 6, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = kind === 'wolf' ? '#d98a1c' : '#3a2412';
  ctx.beginPath(); ctx.arc(hx + 9.4, hy - 4, 3.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#140f0a'; ctx.beginPath(); ctx.arc(hx + 9.8, hy - 4, 2, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx + 11, hy - 6, 1.3, 0, 6.29); ctx.fill();
  ctx.strokeStyle = P.dark; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(hx + 1, hy - 12); ctx.quadraticCurveTo(hx + 9, hy - 15, hx + 16, hy - 11); ctx.stroke();
  // ear (small, swept back — never cat-ear triangles on the body)
  ctx.fillStyle = P.dark;
  ctx.beginPath();
  ctx.moveTo(hx - 8, hy - 14);
  ctx.quadraticCurveTo(hx - 16, hy - 30, hx - 4, hy - 32);
  ctx.quadraticCurveTo(hx + 4, hy - 26, hx + 2, hy - 14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = kind === 'fox' ? '#f6c8a8' : P.belly;
  ctx.beginPath(); ctx.ellipse(hx - 5, hy - 21, 3.6, 6.4, 0.35, 0, 6.29); ctx.fill();
  if (kind === 'stag') {
    // branched antlers, bone colour, swept up-back
    ctx.strokeStyle = '#e8dcc0'; ctx.lineCap = 'round';
    for (const [ox, sc] of [[-6, 0.8], [5, 1]]) {
      ctx.lineWidth = 5.4 * sc;
      ctx.beginPath();
      ctx.moveTo(hx + ox, hy - 16);
      ctx.quadraticCurveTo(hx + ox - 8 * sc, hy - 44 * sc, hx + ox - 2 * sc, hy - 68 * sc);
      ctx.stroke();
      ctx.lineWidth = 4 * sc;
      for (const [fx, fy, tx2, ty2] of [[-6, -34, -24, -48], [-5, -50, -20, -68], [-3, -62, 8, -82]]) {
        ctx.beginPath();
        ctx.moveTo(hx + ox + fx * sc, hy + fy * sc);
        ctx.quadraticCurveTo(hx + ox + (fx + tx2) / 2 * sc, hy + (fy + ty2) / 2 * sc - 4, hx + ox + tx2 * sc, hy + ty2 * sc);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
function drawCreature(ctx, c, x, y, t) {
  const s = c.size || 1;
  shadow(ctx, x, y, 52 * s, 11 * s);
  const kind = c.kind || (c.season === 'winter' ? 'wolf' : c.season === 'autumn' ? 'stag' : c.season === 'spring' ? 'fox' : 'boar');
  ctx.save();
  if ((c.facing || 1) < 0) { ctx.translate(x * 2, 0); ctx.scale(-1, 1); }
  drawBeast(ctx, x, y, s, kind, t, c.phase);
  ctx.restore();
  if (c.hitFlash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.ellipse(x, y - 52 * s, 58 * s, 44 * s, 0, 0, 6.29); ctx.fill();
  }
  if (c.maxHp) {
    ctx.fillStyle = 'rgba(10,15,30,0.7)'; rr(ctx, x - 30, y - 128 * s, 60, 8, 4); ctx.fill();
    ctx.fillStyle = '#7da95c'; rr(ctx, x - 28, y - 126 * s, 56 * Math.max(0, c.hp / c.maxHp), 4, 2); ctx.fill();
  }
}

function drawBoss(ctx, boss, x, y, t) {
  // Frost Warden: towering horned ice titan — faceted armour, broad spiked
  // pauldrons, clawed arms (one raised to slam), glowing core in a cracked
  // chest cavity, robe of hanging ice shards. Summer heat melts it.
  const bs = boss.scale || 1;
  shadow(ctx, x, y, 165 * bs, 30 * bs);
  ctx.save(); ctx.translate(x, y); ctx.scale(bs, bs);
  const ice = '#a9c6d6', mid = '#5d93b3', deep = '#2e5d7d', dark = '#173d55', ink = 'rgba(6,30,46,0.72)';
  // shard cape behind shoulders
  for (let i = 0; i < 7; i++) {
    const cx = -108 + i * 36, len = 150 + hash2(i, 3) * 90;
    poly(ctx, [[cx - 17, -300], [cx + 17, -300], [cx + (hash2(i, 5) - 0.5) * 22, -300 + len]], i % 2 ? 'rgba(93,147,179,0.8)' : 'rgba(46,93,125,0.8)', ink, 2);
  }
  // robe of hanging ice shards (no rectangle legs)
  for (let i = 0; i < 9; i++) {
    const cx = -88 + i * 22, len = 118 + hash2(i, 7) * 46 - Math.abs(i - 4) * 7;
    const col = [ice, mid, deep][i % 3];
    poly(ctx, [[cx - 15, -158], [cx + 15, -158], [cx + 5, -158 + len], [cx - 6, -158 + len - 14]], col, ink, 2.4);
    poly(ctx, [[cx - 15, -158], [cx, -158], [cx - 4, -158 + len - 20]], 'rgba(255,255,255,0.5)');
  }
  // clawed feet gripping fractured ground
  for (const dir of [-1, 1]) {
    poly(ctx, [[dir * 34, -34], [dir * 86, -30], [dir * 92, -6], [dir * 40, -2]], deep, ink, 2.6);
    for (let c = 0; c < 3; c++) {
      poly(ctx, [[dir * (78 + c * 4), -16 + c * 7], [dir * (112 + c * 6), -8 + c * 7], [dir * (80 + c * 4), -2 + c * 6]], '#d7e5ee', ink, 2);
    }
  }
  // torso: broad chest tapering to waist, faceted plates
  const torso = [[-104, -318], [-58, -344], [58, -344], [104, -318], [82, -210], [52, -148], [-52, -148], [-82, -210]];
  poly(ctx, torso, mid, ink, 3.4);
  // facet shading: lit left plates, shadow right plates
  poly(ctx, [[-104, -318], [-58, -344], [-18, -344], [-30, -220], [-82, -210]], 'rgba(255,220,170,0.34)');
  poly(ctx, [[58, -344], [104, -318], [82, -210], [38, -224], [30, -344]], 'rgba(10,40,60,0.5)');
  poly(ctx, [[-82, -210], [-30, -220], [-18, -150], [-52, -148]], 'rgba(255,220,170,0.22)');
  poly(ctx, [[82, -210], [38, -224], [26, -150], [52, -148]], 'rgba(10,40,60,0.44)');
  // plate seams
  ctx.strokeStyle = ink; ctx.lineWidth = 2.8; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-96, -268); ctx.lineTo(-34, -282); ctx.lineTo(34, -282); ctx.lineTo(96, -268); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-86, -208); ctx.lineTo(0, -220); ctx.lineTo(86, -208); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-58, -344); ctx.lineTo(-44, -282); ctx.moveTo(58, -344); ctx.lineTo(44, -282); ctx.stroke();
  // belt of ice teeth
  for (let i = 0; i < 7; i++) {
    const cx = -54 + i * 18;
    poly(ctx, [[cx - 9, -152], [cx + 9, -152], [cx, -124 - (i % 2) * 10]], '#d7e5ee', ink, 2);
  }
  // pauldrons: layered spiked shoulder armour
  for (const dir of [-1, 1]) {
    poly(ctx, [[dir * 62, -352], [dir * 128, -330], [dir * 138, -276], [dir * 92, -252], [dir * 64, -286]], deep, ink, 3);
    poly(ctx, [[dir * 62, -352], [dir * 104, -342], [dir * 92, -286], [dir * 64, -300]], 'rgba(255,220,170,0.30)');
    for (let i = 0; i < 4; i++) {
      const bx = dir * (76 + i * 17), by = -344 + i * 6;
      poly(ctx, [[bx - 9, by], [bx + dir * 6, by - 52 - (3 - i) * 9], [bx + 11, by + 4]], '#d7e5ee', ink, 2.2);
    }
  }
  // arms: tapered ice limbs with elbow spike + clawed hands.
  // Left arm raised overhead to slam; right arm reaching toward party.
  const arm = (sx, sy, ex, ey, hx2, hy2, clawAngle) => {
    limb(ctx, [[sx, sy], [ex, ey]], 46, deep);
    limb(ctx, [[sx, sy], [ex, ey]], 46, 'rgba(0,0,0,0.001)');
    limb(ctx, [[sx - 8, sy - 6], [ex - 8, ey - 6]], 15, 'rgba(255,255,255,0.5)');
    limb(ctx, [[ex, ey], [hx2, hy2]], 36, mid);
    limb(ctx, [[ex - 7, ey - 5], [hx2 - 7, hy2 - 5]], 12, 'rgba(255,255,255,0.55)');
    // elbow spike
    poly(ctx, [[ex - 12, ey - 8], [ex + (ex < 0 ? -44 : 44), ey + 16], [ex + 10, ey + 12]], '#d7e5ee', ink, 2.2);
    // clawed hand: palm + 4 talons
    ctx.fillStyle = ice; ctx.beginPath(); ctx.ellipse(hx2, hy2, 33, 27, clawAngle * 0.4, 0, 6.29); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.ellipse(hx2 - 8, hy2 - 9, 10, 6.4, -0.6, 0, 6.29); ctx.fill();
    for (let c = 0; c < 4; c++) {
      const a = clawAngle + (c / 3 - 0.5) * 1.15;
      const bend = 0.42;
      const mx = hx2 + Math.cos(a) * 40, my = hy2 + Math.sin(a) * 40;
      const tx2 = hx2 + Math.cos(a + bend) * 64, ty2 = hy2 + Math.sin(a + bend) * 64;
      ctx.fillStyle = '#d7e5ee'; ctx.strokeStyle = ink; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(hx2 + Math.cos(a + 0.74) * 26, hy2 + Math.sin(a + 0.74) * 26);
      ctx.quadraticCurveTo(mx + Math.cos(a + 0.3) * 8, my + Math.sin(a + 0.3) * 8, tx2, ty2);
      ctx.quadraticCurveTo(mx - Math.cos(a - 0.2) * 4, my - Math.sin(a - 0.2) * 4,
        hx2 + Math.cos(a - 0.74) * 26, hy2 + Math.sin(a - 0.74) * 26);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  };
  arm(104, -312, 168, -392, 138, -448, Math.PI * 0.42); // raised slam arm, talons down
  arm(-104, -312, -176, -238, -214, -168, Math.PI * 0.78); // reaching claw toward party
  // head: angular skull, heavy brow, glowing eyes, fanged jaw, horned crown
  poly(ctx, [[-42, -344], [-50, -398], [-26, -424], [26, -424], [50, -398], [42, -344], [18, -330], [-18, -330]], ice, ink, 3.2);
  poly(ctx, [[-46, -398], [-24, -424], [0, -424], [-6, -348], [-40, -344]], 'rgba(255,255,255,0.55)');
  poly(ctx, [[24, -424], [46, -398], [40, -344], [16, -346]], 'rgba(31,111,158,0.35)');
  // curved horns sweeping out and up
  for (const dir of [-1, 1]) {
    ctx.fillStyle = '#d7e5ee';
    ctx.beginPath();
    ctx.moveTo(dir * 34, -410);
    ctx.quadraticCurveTo(dir * 96, -428, dir * 118, -486);
    ctx.quadraticCurveTo(dir * 84, -452, dir * 52, -392);
    ctx.quadraticCurveTo(dir * 40, -398, dir * 34, -410);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(31,111,158,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(dir * 52, -414); ctx.quadraticCurveTo(dir * 82, -432, dir * 100, -462); ctx.stroke();
  }
  // crown spikes between horns
  for (const [dx, h] of [[-24, 30], [0, 42], [24, 30]]) {
    poly(ctx, [[dx - 13, -418], [dx, -418 - h], [dx + 13, -418]], '#d7e5ee', ink, 2.2);
  }
  // brow ridge + glowing eyes in shadow sockets
  poly(ctx, [[-42, -400], [42, -400], [34, -380], [0, -390], [-34, -380]], '#0d3249', ink, 2.6);
  for (const dir of [-1, 1]) {
    ctx.fillStyle = '#062a44';
    ctx.beginPath(); ctx.ellipse(dir * 19, -382, 14, 9, dir * -0.22, 0, 6.29); ctx.fill();
    ctx.shadowColor = '#9fd4ee'; ctx.shadowBlur = 26;
    ctx.fillStyle = '#c4e6f6';
    ctx.beginPath(); ctx.ellipse(dir * 19, -382, 8, 5, dir * -0.22, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(dir * 19, -382, 3.4, 2.4, dir * -0.22, 0, 6.29); ctx.fill();
    ctx.shadowBlur = 0;
  }
  // nose ridge + fanged jaw
  poly(ctx, [[-4, -374], [4, -374], [6, -358], [-6, -358]], mid, ink, 1.8);
  poly(ctx, [[-29, -354], [29, -354], [20, -324], [-20, -324]], '#0e4a6e', ink, 2.6);
  for (let i = 0; i < 5; i++) {
    const tx2 = -22 + i * 11;
    poly(ctx, [[tx2, -353], [tx2 + 8, -353], [tx2 + 4, -336 - (i % 2) * 5]], '#fff');
    poly(ctx, [[tx2 + 2, -326], [tx2 + 9, -326], [tx2 + 5.5, -338]], '#dff4ff');
  }
  // beard shards
  for (let i = 0; i < 3; i++) {
    const cx = -18 + i * 18;
    poly(ctx, [[cx - 8, -328], [cx + 8, -328], [cx, -302 - hash2(i, 9) * 10]], mid, ink, 2);
  }
  // glowing core in cracked chest cavity
  ctx.fillStyle = '#0e4a6e';
  ctx.beginPath(); ctx.ellipse(0, -248, 40, 46, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.stroke();
  const cg = ctx.createRadialGradient(0, -248, 4, 0, -248, 52);
  cg.addColorStop(0, '#fff6c8'); cg.addColorStop(0.42, '#e3b341'); cg.addColorStop(0.78, 'rgba(240,100,35,0.85)'); cg.addColorStop(1, 'rgba(240,100,35,0)');
  ctx.shadowColor = '#ffb703'; ctx.shadowBlur = 38;
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, -248, 34, 0, 6.29); ctx.fill();
  ctx.shadowBlur = 0;
  // core ring shards + heat cracks radiating
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28 + 0.4;
    poly(ctx, [[Math.cos(a - 0.24) * 38, -248 + Math.sin(a - 0.24) * 42],
      [Math.cos(a) * 56, -248 + Math.sin(a) * 60],
      [Math.cos(a + 0.24) * 38, -248 + Math.sin(a + 0.24) * 42]], ice, ink, 2);
  }
  ctx.strokeStyle = '#d97b2e'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28 + 0.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 44, -248 + Math.sin(a) * 48);
    ctx.lineTo(Math.cos(a) * (72 + hash2(i, 6) * 34), -248 + Math.sin(a) * (66 + hash2(i, 2) * 38));
    ctx.stroke();
  }
  // branching melt cracks: dark core + white lip
  const cracks = [
    [[-88, -306], [-56, -262], [-72, -206], [-48, -162]],
    [[86, -300], [58, -252], [76, -198], [52, -158]],
    [[-98, -238], [-62, -228], [-44, -238]],
    [[96, -232], [64, -222], [46, -234]],
  ];
  for (const line of cracks) {
    for (const [col, w, off] of [['rgba(255,255,255,0.9)', 4.6, 2.4], [dark, 2.8, 0]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      line.forEach(([cx, cy], i) => i === 0 ? ctx.moveTo(cx + off, cy) : ctx.lineTo(cx + off, cy));
      ctx.stroke();
    }
    const [mx, my] = line[1];
    ctx.strokeStyle = dark; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - 24, my + 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + 22, my + 22); ctx.stroke();
  }
  // melt drips + steam + flying shards
  ctx.fillStyle = 'rgba(140,190,220,0.92)';
  for (let i = 0; i < 10; i++) {
    const dx = -84 + i * 18.5, dy = -168 - hash2(i, 83) * 54;
    ctx.beginPath(); ctx.ellipse(dx, dy, 3.6, 9 + hash2(i, 85) * 10, 0, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.arc(-130 + hash2(i, 93) * 260, -308 - hash2(i, 95) * 34, 12 + hash2(i, 97) * 14, 0, 6.29);
    ctx.fill();
  }
  for (let i = 0; i < 16; i++) {
    const a = hash2(i, 87) * 6.28, d = 150 + hash2(i, 89) * 100;
    const sx2 = Math.cos(a) * d, sy2 = -250 + Math.sin(a) * d * 0.95;
    if (sy2 < -336 && Math.abs(sx2) < 150) continue; // keep the face clear
    const r = 6 + hash2(i, 91) * 12;
    poly(ctx, [[sx2, sy2 - r], [sx2 + r * 0.62, sy2 + r * 0.7], [sx2 - r * 0.62, sy2 + r * 0.7]],
      i % 2 ? 'rgba(230,247,255,0.95)' : 'rgba(127,212,255,0.9)', ink, 1.4);
  }
  // ember motes rising off the melt + steam wreath at the waist
  for (let i = 0; i < 26; i++) {
    const ex = -190 + hash2(i, 107) * 380, ey = -30 - hash2(i, 109) * 330;
    ctx.fillStyle = i % 3 ? 'rgba(255,170,80,0.9)' : 'rgba(255,220,150,0.95)';
    ctx.beginPath(); ctx.arc(ex, ey, 1.8 + hash2(i, 111) * 2.6, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = 'rgba(230,238,244,0.13)';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(-120 + i * 40, -120 - hash2(i, 113) * 40, 34, 13, 0, 0, 6.29); ctx.fill();
  }
  ctx.restore();
  // fractured frozen ground + fallen shards + melt pool
  ctx.fillStyle = 'rgba(120,175,205,0.42)';
  ctx.beginPath(); ctx.ellipse(x, y + 4, 185 * bs, 26 * bs, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(230,247,255,0.9)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 6.28 + 0.3;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 52, y - 2 + Math.sin(a) * 10);
    ctx.lineTo(x + Math.cos(a) * (140 + hash2(i, 99) * 70), y + Math.sin(a) * 26);
    ctx.stroke();
  }
  for (let i = 0; i < 15; i++) {
    const sx2 = x + (hash2(i, 101) - 0.5) * 360, sy2 = y + 4 + hash2(i, 103) * 18;
    const r = 6 + hash2(i, 105) * 10;
    poly(ctx, [[sx2, sy2 - r], [sx2 + r * 0.7, sy2], [sx2 - r * 0.7, sy2]], i % 2 ? '#e6f7ff' : '#9fd8f2', ink, 1.4);
  }
}

function drawDragon(ctx, x, y, t, scale = 1.07) {
  // Year Dragon: majestic serpent coiled around the calendar throne — huge
  // membranous wings, S-curved neck, horned head with open jaw, scaled body,
  // clawed foreleg, tail wrapping the throne to a spade tip.
  shadow(ctx, x, y, 250, 38);
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  const body = '#17452f', darkG = '#0b2c1e', lightG = '#256b47', belly = '#d9c9a0';
  // ---- calendar throne behind coils ----
  ctx.fillStyle = '#46525e'; rr(ctx, -48, -246, 96, 246, 10); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3; rr(ctx, -48, -246, 96, 246, 10); ctx.stroke();
  ctx.fillStyle = '#37434e'; rr(ctx, -66, -276, 132, 38, 8); ctx.fill();
  ctx.strokeStyle = OUTLINE; rr(ctx, -66, -276, 132, 38, 8); ctx.stroke();
  // carved season glyphs down the throne back
  const glyphCols = ['#c97b92', '#d9a441', '#c25e2a', '#6fa8c4'];
  glyphCols.forEach((col, i) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, -216 + i * 48, 13, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,45,0.5)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(-4, -220 + i * 48, 4, 0, 6.29); ctx.fill();
  });
  // season drapes down the throne sides + stone steps
  for (const dir of [-1, 1]) {
    poly(ctx, [[dir * 48, -240], [dir * 74, -228], [dir * 70, -120], [dir * 52, -140]],
      dir < 0 ? 'rgba(138,74,99,0.94)' : 'rgba(51,86,107,0.94)', OUTLINE, 2.2);
    drawYearwheel(ctx, dir * 62, -196, 11, 0.4);
  }
  ctx.fillStyle = '#55636f';
  ctx.fillRect(-86, -26, 172, 16); ctx.fillRect(-104, -10, 208, 14);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4;
  ctx.strokeRect(-86, -26, 172, 16); ctx.strokeRect(-104, -10, 208, 14);
  drawYearwheel(ctx, 0, -330, 58, t * 0.5);
  // dusk backlight halo so the membranes read translucent
  const halo = ctx.createRadialGradient(0, -250, 30, 0, -250, 400);
  halo.addColorStop(0, 'rgba(255,214,150,0.42)'); halo.addColorStop(0.6, 'rgba(255,190,120,0.16)');
  halo.addColorStop(1, 'rgba(255,190,120,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, -250, 400, 0, 6.29); ctx.fill();
  // ---- wings behind everything: arm + finger bones + scalloped membrane ----
  for (const dir of [-1, 1]) {
    const wg = ctx.createLinearGradient(dir * 30, -330, dir * 310, -120);
    if (dir < 0) { wg.addColorStop(0, 'rgba(196,132,152,0.86)'); wg.addColorStop(0.55, 'rgba(122,58,84,0.90)'); wg.addColorStop(1, 'rgba(64,28,46,0.93)'); }
    else { wg.addColorStop(0, 'rgba(150,190,210,0.88)'); wg.addColorStop(0.55, 'rgba(66,110,138,0.90)'); wg.addColorStop(1, 'rgba(24,52,74,0.92)'); }
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(dir * 26, -196);
    ctx.quadraticCurveTo(dir * 150, -348, dir * 316, -368);          // leading edge to tip
    ctx.quadraticCurveTo(dir * 268, -292, dir * 292, -226);          // scallop 1
    ctx.quadraticCurveTo(dir * 232, -262, dir * 238, -176);         // scallop 2
    ctx.quadraticCurveTo(dir * 176, -214, dir * 168, -128);         // scallop 3
    ctx.quadraticCurveTo(dir * 96, -158, dir * 34, -112);           // trailing edge to body
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(18,32,28,0.6)'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
    // membrane shading between fingers
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.moveTo(dir * 60, -210);
    ctx.quadraticCurveTo(dir * 200, -300, dir * 292, -226);
    ctx.quadraticCurveTo(dir * 180, -220, dir * 90, -150);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,224,170,0.30)';
    ctx.beginPath();
    ctx.moveTo(dir * 44, -220);
    ctx.quadraticCurveTo(dir * 170, -340, dir * 300, -360);
    ctx.quadraticCurveTo(dir * 170, -290, dir * 70, -190);
    ctx.closePath(); ctx.fill();
    // arm bone along leading edge + finger bones to each scallop point
    ctx.strokeStyle = darkG; ctx.lineCap = 'round';
    ctx.lineWidth = 15;
    ctx.beginPath(); ctx.moveTo(dir * 30, -198);
    ctx.quadraticCurveTo(dir * 150, -344, dir * 312, -364); ctx.stroke();
    ctx.lineWidth = 7;
    for (const [fx, fy] of [[292, -226], [238, -176], [168, -128]]) {
      ctx.beginPath(); ctx.moveTo(dir * 52, -206);
      ctx.quadraticCurveTo(dir * (fx * 0.66), (fy - 206) * 0.6 - 206, dir * fx, fy);
      ctx.stroke();
    }
    // membrane veins radiating from the shoulder
    ctx.strokeStyle = 'rgba(20,16,24,0.35)'; ctx.lineWidth = 3;
    for (const [vx, vy] of [[300, -352], [272, -268], [226, -206], [168, -150]]) {
      ctx.beginPath(); ctx.moveTo(dir * 40, -200);
      ctx.quadraticCurveTo(dir * vx * 0.55, (vy - 200) * 0.55 - 200, dir * vx, vy); ctx.stroke();
    }
    // wing claw at the wrist
    poly(ctx, [[dir * 150, -338], [dir * 182, -372], [dir * 168, -330]], '#f2e6c8', OUTLINE, 2.2);
    poly(ctx, [[dir * 308, -370], [dir * 344, -384], [dir * 322, -352]], '#f2e6c8', OUTLINE, 2.2);
  }
  // ---- coiled body: thick serpent loops with scale rows + season bands ----
  const coils = [[-8, -34, 204, 52], [10, -76, 172, 46], [-4, -114, 140, 40]];
  coils.forEach(([cx, cy, rx, ry], i) => {
    ctx.strokeStyle = [body, lightG, body][i]; ctx.lineWidth = 48 - i * 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.04, Math.PI * 1.04); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.30)'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.ellipse(cx, cy - 15, rx, ry, 0, Math.PI * 0.16, Math.PI * 0.86); ctx.stroke();
    ctx.strokeStyle = 'rgba(14,60,34,0.55)'; ctx.lineWidth = 3.4;
    for (let k = 0; k < 15; k++) {
      const a = Math.PI * (0.08 + k * 0.062);
      const px = cx + Math.cos(a) * rx, py = cy - Math.sin(a) * ry;
      ctx.beginPath(); ctx.arc(px, py + 12, 15, 0.3, 2.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(px, py - 8, 12, 0.3, 2.85); ctx.stroke();
    }
    // season band painted on the coil
    ctx.strokeStyle = glyphCols[i]; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.78, Math.PI * 0.94); ctx.stroke();
    ctx.strokeStyle = glyphCols[(i + 2) % 4]; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.10, Math.PI * 0.24); ctx.stroke();
  });
  // front-coil definition: underside shadow, segment bands, scale scallops
  ctx.strokeStyle = 'rgba(10,45,25,0.38)'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(-8, -20, 204, 52, 0, Math.PI * 0.20, Math.PI * 0.80); ctx.stroke();
  ctx.strokeStyle = 'rgba(14,60,34,0.55)'; ctx.lineWidth = 4.4;
  for (let k = 0; k < 13; k++) {
    const a = Math.PI * (0.10 + k * 0.066);
    const px = -8 + Math.cos(a) * 204, py = -34 + Math.sin(a) * 52;
    ctx.beginPath(); ctx.moveTo(px - Math.cos(a) * 8, py - 21);
    ctx.quadraticCurveTo(px + 7, py, px - Math.cos(a) * 8, py + 21); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + 16, py - 7, 14, 0.25, 2.9); ctx.stroke();
  }
  // belly plates on front coil: filled cream plates, clearly not a hose
  for (let k = 0; k < 12; k++) {
    const a = Math.PI * (0.10 + k * 0.072);
    const px = -8 + Math.cos(a) * 204, py = -34 + Math.sin(a) * 52;
    ctx.save(); ctx.translate(px, py + 11); ctx.rotate(-Math.cos(a) * 0.45);
    ctx.fillStyle = k % 2 ? '#c9b586' : '#b39a68';
    ctx.beginPath(); ctx.ellipse(0, 0, 13.5, 9.5, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(60,44,20,0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,210,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, -2, 12, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.restore();
  }
  // tail wrapping front to a spade tip at lower-left
  ctx.strokeStyle = body; ctx.lineWidth = 27; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(196, -30);
  ctx.quadraticCurveTo(120, 26, -30, 18);
  ctx.quadraticCurveTo(-170, 12, -238, -26);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.30)'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(180, -40); ctx.quadraticCurveTo(60, 12, -120, 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(14,60,34,0.55)'; ctx.lineWidth = 3.2;
  for (let k = 0; k < 10; k++) {
    const px = 150 - k * 40, py = 6 - Math.sin(k / 9 * Math.PI) * 8;
    ctx.beginPath(); ctx.arc(px, py, 13, 0.3, 2.85); ctx.stroke();
  }
  // dorsal spikes along tail
  for (let k = 0; k < 6; k++) {
    const px = 120 - k * 52, py = -10 - Math.sin(k / 5 * Math.PI) * 6;
    poly(ctx, [[px - 9, py], [px + 2, py - 19], [px + 11, py + 2]], darkG, OUTLINE, 1.6);
  }
  // spade tail tip
  poly(ctx, [[-238, -26], [-282, -58], [-272, -14], [-296, 8], [-248, 2]], '#f06423', OUTLINE, 2.6);
  // clawed foreleg gripping the coil front-right
  limb(ctx, [[128, -104], [168, -58], [176, -14]], 34, body);
  limb(ctx, [[120, -108], [158, -62]], 12, 'rgba(255,255,255,0.3)');
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(180, -10, 27, 17, 0.2, 0, 6.29); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6; ctx.stroke();
  for (let c = 0; c < 4; c++) {
    poly(ctx, [[192 + c * 4, -20 + c * 9], [232 + c * 3, -12 + c * 10], [194 + c * 4, -4 + c * 9]], '#f2e6c8', OUTLINE, 2);
  }
  // ---- S-curved neck: filled tapered shape, belly plates, gold spikes ----
  ctx.beginPath();
  ctx.moveTo(96, -108);
  ctx.quadraticCurveTo(196, -168, 188, -268);
  ctx.quadraticCurveTo(186, -316, 158, -348);
  ctx.lineTo(104, -330);
  ctx.quadraticCurveTo(128, -262, 108, -196);
  ctx.quadraticCurveTo(94, -146, 62, -118);
  ctx.closePath();
  const ng = ctx.createLinearGradient(60, 0, 200, 0);
  ng.addColorStop(0, lightG); ng.addColorStop(0.55, body); ng.addColorStop(1, darkG);
  ctx.fillStyle = ng; ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3.2; ctx.stroke();
  // belly plates down the throat
  ctx.strokeStyle = 'rgba(240,226,182,0.85)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const f = i / 8;
    const px = 104 + Math.sin(f * 2.2) * 30 + f * 26, py = -140 - f * 186;
    ctx.beginPath(); ctx.arc(px, py, 17 - f * 4, 0.55, 2.5); ctx.stroke();
  }
  // scale arcs on neck
  ctx.strokeStyle = 'rgba(14,60,34,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) {
    const f = i / 7;
    const px = 132 + Math.sin(f * 2.2) * 34 + f * 22, py = -150 - f * 176;
    ctx.beginPath(); ctx.arc(px, py, 15, 0.3, 2.85); ctx.stroke();
  }
  // gold dorsal spikes along neck back
  ctx.fillStyle = GOLD;
  for (let i = 0; i < 7; i++) {
    const f = i / 6;
    const px = 168 + Math.sin(f * 2.0) * 26 - f * 14, py = -152 - f * 188;
    poly(ctx, [[px - 6, py + 14], [px + 30 - f * 8, py - 12], [px + 8, py + 20]], GOLD, OUTLINE, 2);
  }
  // ---- head: horned, open jaw, gold eye, whiskers, ear fins ----
  const hx = 138, hy = -356;
  // ear fins
  for (const [fx, fy, col] of [[-38, -6, 'rgba(122,58,84,0.92)'], [-30, 22, 'rgba(150,84,106,0.92)']]) {
    poly(ctx, [[hx + fx + 26, hy + fy], [hx + fx - 30, hy + fy - 22], [hx + fx - 12, hy + fy + 18]], col, OUTLINE, 2.2);
  }
  // swept horns
  for (const [ox, len, col] of [[-16, 92, '#d9c9a0'], [12, 112, '#f2e6c8']]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(hx + ox - 11, hy - 30);
    ctx.quadraticCurveTo(hx + ox - 34, hy - 30 - len * 0.62, hx + ox - 58, hy - 34 - len);
    ctx.quadraticCurveTo(hx + ox - 6, hy - 44 - len * 0.5, hx + ox + 13, hy - 26);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(140,115,70,0.7)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx + ox - 8, hy - 48);
    ctx.quadraticCurveTo(hx + ox - 26, hy - 60 - len * 0.4, hx + ox - 44, hy - 40 - len * 0.82); ctx.stroke();
  }
  // skull + snout
  ctx.beginPath();
  ctx.moveTo(hx - 34, hy - 26);
  ctx.quadraticCurveTo(hx - 6, hy - 48, hx + 30, hy - 40);
  ctx.quadraticCurveTo(hx + 74, hy - 30, hx + 96, hy - 8);   // snout ridge
  ctx.quadraticCurveTo(hx + 104, hy + 4, hx + 90, hy + 10); // nose
  ctx.lineTo(hx + 34, hy + 14);
  ctx.quadraticCurveTo(hx - 16, hy + 22, hx - 30, hy + 2);
  ctx.quadraticCurveTo(hx - 40, hy - 12, hx - 34, hy - 26);
  ctx.closePath();
  const hg = ctx.createLinearGradient(hx - 40, hy - 50, hx + 60, hy + 24);
  hg.addColorStop(0, lightG); hg.addColorStop(0.6, body); hg.addColorStop(1, darkG);
  ctx.fillStyle = hg; ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 3.2; ctx.stroke();
  // brow plate + nostril + smoke curls
  poly(ctx, [[hx - 2, hy - 40], [hx + 44, hy - 34], [hx + 38, hy - 20], [hx + 2, hy - 24]], darkG, OUTLINE, 2.2);
  ctx.fillStyle = '#123524';
  ctx.beginPath(); ctx.ellipse(hx + 88, hy - 2, 6.4, 4.6, 0.4, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(hx + 108 + i * 17, hy - 16 - i * 15, 8 + i * 4.5, Math.PI * 0.2, Math.PI * 1.55);
    ctx.stroke();
  }
  // upper fangs
  for (let i = 0; i < 5; i++) {
    const tx2 = hx + 40 + i * 13;
    poly(ctx, [[tx2, hy + 12], [tx2 + 9, hy + 12], [tx2 + 4, hy + 30 - (i === 4 ? 8 : 0)]], '#fff', OUTLINE, 1.4);
  }
  // open lower jaw + tongue + lower teeth
  ctx.beginPath();
  ctx.moveTo(hx - 22, hy + 16);
  ctx.quadraticCurveTo(hx + 30, hy + 34, hx + 84, hy + 30);
  ctx.quadraticCurveTo(hx + 92, hy + 42, hx + 76, hy + 50);
  ctx.quadraticCurveTo(hx + 16, hy + 60, hx - 26, hy + 40);
  ctx.closePath(); ctx.fillStyle = darkG; ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.fillStyle = '#8a3a4a';
  ctx.beginPath();
  ctx.moveTo(hx + 6, hy + 34);
  ctx.quadraticCurveTo(hx + 52, hy + 30, hx + 84, hy + 38);
  ctx.quadraticCurveTo(hx + 60, hy + 52, hx + 24, hy + 50);
  ctx.quadraticCurveTo(hx + 2, hy + 46, hx + 6, hy + 34);
  ctx.closePath(); ctx.fill();
  for (let i = 0; i < 4; i++) {
    const tx2 = hx + 46 + i * 12;
    poly(ctx, [[tx2, hy + 34], [tx2 + 8, hy + 34], [tx2 + 4, hy + 20]], '#fff', OUTLINE, 1.2);
  }
  // gold eye with slit pupil under brow
  ctx.fillStyle = '#e8e2cc'; ctx.beginPath(); ctx.ellipse(hx + 24, hy - 14, 8.4, 9.2, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#d99a2e'; ctx.beginPath(); ctx.arc(hx + 26, hy - 14, 6.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#140f0a';
  ctx.beginPath(); ctx.ellipse(hx + 26.5, hy - 14, 2.2, 5.8, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx + 29.5, hy - 19, 2.6, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#123524'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx + 8, hy - 26); ctx.quadraticCurveTo(hx + 26, hy - 32, hx + 42, hy - 24); ctx.stroke();
  // whisker barbels
  ctx.strokeStyle = '#f2e6c8'; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(hx + 84, hy + 8);
  ctx.quadraticCurveTo(hx + 128, hy + 26, hx + 118, hy + 62); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx + 76, hy + 16);
  ctx.quadraticCurveTo(hx + 108, hy + 44, hx + 92, hy + 74); ctx.stroke();
  ctx.restore();
}
function drawCaravan(ctx, x, y, s, season) {
  shadow(ctx, x, y, 104 * s, 14 * s);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  // wagon bed with plank shading + side rail
  const wg = ctx.createLinearGradient(0, -56, 0, -10);
  wg.addColorStop(0, '#a06a38'); wg.addColorStop(1, '#6e4520');
  ctx.fillStyle = wg; rr(ctx, -68, -54, 122, 42, 6); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6; rr(ctx, -68, -54, 122, 42, 6); ctx.stroke();
  ctx.strokeStyle = 'rgba(50,30,12,0.55)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-68, -43 + i * 10); ctx.lineTo(54, -43 + i * 10); ctx.stroke(); }
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-52 + i * 26, -54); ctx.lineTo(-52 + i * 26, -12); ctx.stroke(); }
  // cargo: crates, sacks, barrel, rolled rug
  ctx.fillStyle = '#c98a3c'; rr(ctx, -58, -72, 30, 22, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(80,50,16,0.7)'; ctx.lineWidth = 2.2; rr(ctx, -58, -72, 30, 22, 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-58, -72); ctx.lineTo(-28, -50); ctx.moveTo(-28, -72); ctx.lineTo(-58, -50); ctx.stroke();
  ctx.fillStyle = '#e8d9b0';
  ctx.beginPath(); ctx.ellipse(-12, -62, 17, 13, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#8a5a2e'; rr(ctx, 8, -74, 24, 26, 7); ctx.fill();
  ctx.strokeStyle = '#4e331e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(8, -66); ctx.lineTo(32, -66); ctx.moveTo(8, -56); ctx.lineTo(32, -56); ctx.stroke();
  ctx.fillStyle = PALETTE[season].roof;
  ctx.beginPath(); ctx.ellipse(44, -60, 9, 15, 0.25, 0, 6.29); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; ctx.stroke();
  // canopy on hoops, striped, scalloped edge
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-72, -52);
  ctx.quadraticCurveTo(-66, -96, -6, -100);
  ctx.quadraticCurveTo(54, -96, 60, -52);
  ctx.quadraticCurveTo(-6, -40, -72, -52);
  ctx.closePath(); ctx.clip();
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = i % 2 ? '#e0d0aa' : PALETTE[season].roof;
    ctx.fillRect(-72 + i * 19, -104, 19, 66);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(-72, -104, 132, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-72, -58, 132, 20);
  ctx.restore();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-72, -52);
  ctx.quadraticCurveTo(-66, -96, -6, -100);
  ctx.quadraticCurveTo(54, -96, 60, -52);
  ctx.stroke();
  ctx.fillStyle = PALETTE[season].roof;
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-62 + i * 19, -48, 8.5, 0, Math.PI); ctx.fill(); }
  // lantern hanging at rear
  limb(ctx, [[-68, -66], [-80, -58]], 3.4, '#4e331e');
  ctx.fillStyle = '#ffd76a'; rr(ctx, -87, -58, 13, 17, 4); ctx.fill();
  ctx.strokeStyle = '#4e331e'; ctx.lineWidth = 2.2; rr(ctx, -87, -58, 13, 17, 4); ctx.stroke();
  ctx.shadowColor = 'rgba(255,205,80,0.9)'; ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(255,230,150,0.8)'; ctx.beginPath(); ctx.arc(-80, -49, 5, 0, 6.29); ctx.fill();
  ctx.shadowBlur = 0;
  // spoked wheels with hub + mudguard arc
  for (const wx of [-44, 34]) {
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(wx, -6, 20, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = '#c9a15e'; ctx.lineWidth = 3.4;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.28;
      ctx.beginPath(); ctx.moveTo(wx, -6); ctx.lineTo(wx + Math.cos(a) * 18, -6 + Math.sin(a) * 18); ctx.stroke();
    }
    ctx.fillStyle = '#6e4520'; ctx.beginPath(); ctx.arc(wx, -6, 6.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(wx, -6, 3, 0, 6.29); ctx.fill();
  }
  // shafts + harness to the stag
  limb(ctx, [[54, -30], [96, -38]], 5, '#5a3a22');
  limb(ctx, [[54, -18], [92, -26]], 4, '#5a3a22');
  ctx.restore();
  // stag in profile (same beast renderer, natural russet)
  drawBeast(ctx, x + 132 * s, y, s * 1.0, 'stag', 0, 1.7);
  // collar + reins over stag neck
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = '#a83a12'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(158, -78); ctx.quadraticCurveTo(168, -58, 160, -40); ctx.stroke();
  ctx.strokeStyle = 'rgba(90,58,34,0.85)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(52, -52); ctx.quadraticCurveTo(120, -84, 196, -96); ctx.stroke();
  ctx.restore();
}

function drawThornwall(ctx, x, y, w, burning) {
  shadow(ctx, x, y + 6, w * 0.52, 16);
  if (burning) {
    const g = ctx.createRadialGradient(x, y - 44, 10, x, y - 44, w * 0.56);
    g.addColorStop(0, 'rgba(255,140,40,0.36)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y - 44, w * 0.56, 92, 0, 0, 6.29); ctx.fill();
  }
  ctx.save(); ctx.translate(x, y);
  // root mound + scattered stones
  ctx.fillStyle = '#4a3520';
  ctx.beginPath(); ctx.ellipse(0, 2, w * 0.52, 17, 0, Math.PI, 6.29); ctx.fill();
  ctx.fillStyle = '#6b4a2a';
  ctx.beginPath(); ctx.ellipse(-w * 0.18, -4, w * 0.3, 11, 0, Math.PI, 6.29); ctx.fill();
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#8b97a5' : '#6d7a88';
    ctx.beginPath();
    ctx.ellipse(-w / 2 + hash2(i, 31) * w, 2 + hash2(i, 33) * 8, 8 + hash2(i, 35) * 8, 5 + hash2(i, 37) * 4, 0, 0, 6.29);
    ctx.fill();
  }
  // gnarled canes: thick twisted trunks arching and crossing, spiral highlight
  const canes = 11;
  for (let i = 0; i < canes; i++) {
    const bx = -w / 2 + 14 + i * (w - 28) / (canes - 1);
    const lean = (hash2(i, 41) - 0.5) * 130;
    const topY = -118 - hash2(i, 43) * 62;
    const midX = bx + lean * 0.3 + Math.sin(i * 2.1) * 22;
    ctx.strokeStyle = i % 2 ? '#3a2818' : '#4a3220';
    ctx.lineWidth = 13 - (i % 3); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, 4);
    ctx.quadraticCurveTo(midX, topY * 0.55, bx + lean, topY);
    ctx.stroke();
    // spiral bark highlight
    ctx.strokeStyle = 'rgba(190,140,90,0.55)'; ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let k = 0; k <= 8; k++) {
      const f = k / 8;
      const px = bx + (midX - bx) * f * 1.4 + Math.sin(f * 12 + i) * 6 + lean * f * f * 0.6;
      const py = 4 + (topY - 4) * f;
      k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
    // side branches with thorn spikes
    for (const f of [0.42, 0.68]) {
      const px = bx + lean * f * f + Math.sin(i * 2.1) * 12 * f;
      const py = topY * f;
      const dir = i % 2 ? 1 : -1;
      limb(ctx, [[px, py], [px + dir * 34, py - 26]], 6, '#3a2818');
      for (let th = 0; th < 3; th++) {
        const tx2 = px + dir * (10 + th * 11), ty2 = py - 8 - th * 8;
        poly(ctx, [[tx2, ty2], [tx2 + dir * 13, ty2 - 9], [tx2 + dir * 4, ty2 + 5]], '#e8dcc0', OUTLINE, 1.2);
      }
    }
    // thorns along main cane
    for (let th = 0; th < 4; th++) {
      const f = 0.25 + th * 0.2;
      const px = bx + lean * f * f, py = topY * f;
      const dir = th % 2 ? 1 : -1;
      poly(ctx, [[px, py], [px + dir * 16, py - 7], [px + dir * 3, py + 7]], '#e8dcc0', OUTLINE, 1.2);
    }
  }
  // horizontal weaving vines binding the canes
  for (const [wy, amp] of [[-52, 16], [-96, 20], [-132, 14]]) {
    ctx.strokeStyle = '#54381f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let px = -w / 2 + 6; px <= w / 2 - 6; px += 28) {
      const py = wy + Math.sin(px / 52 + wy) * amp * 0.5;
      px <= -w / 2 + 7 ? ctx.moveTo(px, py) : ctx.quadraticCurveTo(px - 14, py + amp * 0.4, px, py);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190,140,90,0.5)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let px = -w / 2 + 6; px <= w / 2 - 6; px += 28) {
      const py = wy - 3 + Math.sin(px / 52 + wy) * amp * 0.5;
      px <= -w / 2 + 7 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // ember leaves / berries in the tangle
  for (let i = 0; i < 26; i++) {
    const px = -w / 2 + hash2(i, 47) * w, py = -24 - hash2(i, 49) * 128;
    ctx.fillStyle = burning ? (i % 3 ? '#e85d1f' : '#ffb347') : '#5d7d3a';
    ctx.beginPath(); ctx.ellipse(px, py, 7, 4, hash2(i, 51) * 6.28, 0, 6.29); ctx.fill();
  }
  if (burning) {
    // layered flames: outer orange, inner gold, white-hot core + smoke
    for (let i = 0; i < 13; i++) {
      const fx = -w / 2 + 16 + hash2(i, 53) * (w - 32);
      const fh = 52 + hash2(i, 57) * 118, fw = 14 + hash2(i, 59) * 13;
      const sway = Math.sin(i * 2.7) * 12;
      for (const [col, sc] of [['rgba(194,94,42,0.88)', 1], ['rgba(227,160,60,0.92)', 0.66], ['rgba(255,240,200,0.92)', 0.36]]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(fx - fw * sc, -4);
        ctx.quadraticCurveTo(fx - fw * sc * 0.7, -fh * sc * 0.55, fx + sway * sc, -fh * sc);
        ctx.quadraticCurveTo(fx + fw * sc * 0.8, -fh * sc * 0.5, fx + fw * sc, -4);
        ctx.quadraticCurveTo(fx, 4, fx - fw * sc, -4);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(70,60,60,0.30)';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(-w / 2 + hash2(i, 61) * w, -150 - hash2(i, 63) * 56, 13 + hash2(i, 65) * 15, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd76a';
    for (let i = 0; i < 30; i++) {
      ctx.beginPath();
      ctx.arc(-w / 2 + hash2(i, 67) * w, -18 - hash2(i, 69) * 150, 2 + hash2(i, 71) * 2.2, 0, 6.29);
      ctx.fill();
    }
  }
  ctx.restore();
}
function drawChestLoot(ctx, x, y, t) {
  // Open chest low, Yearwheel Crown floating well above it in the beam,
  // coins bursting around the chest mouth only — three separate reads,
  // nothing muddled together in the middle.
  shadow(ctx, x, y, 70, 14);
  ctx.save(); ctx.translate(x, y);
  // light beam: narrow at the chest mouth, widening up past the crown
  ctx.shadowColor = 'rgba(227,179,65,0.9)'; ctx.shadowBlur = 34;
  ctx.fillStyle = 'rgba(255,226,110,0.44)';
  ctx.beginPath(); ctx.moveTo(-20, -50); ctx.lineTo(20, -50); ctx.lineTo(62, -212); ctx.lineTo(-62, -212); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,240,180,0.38)';
  ctx.beginPath(); ctx.moveTo(-10, -50); ctx.lineTo(10, -50); ctx.lineTo(34, -212); ctx.lineTo(-34, -212); ctx.closePath(); ctx.fill();
  // open lid hinged back-left: dark wood, iron bands, gold trim
  ctx.save(); ctx.translate(-50, -50); ctx.rotate(-1.02);
  ctx.fillStyle = '#6e4520'; rr(ctx, 0, -32, 102, 32, 11); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6; rr(ctx, 0, -32, 102, 32, 11); ctx.stroke();
  ctx.fillStyle = 'rgba(255,214,150,0.20)'; ctx.fillRect(4, -32, 94, 8);
  ctx.fillStyle = '#3d3d4a';
  for (const bx of [14, 46, 78]) ctx.fillRect(bx, -32, 9, 32);
  ctx.fillStyle = GOLD; ctx.fillRect(0, -5, 102, 5);
  ctx.restore();
  // chest body with plank lines + iron corner bands
  ctx.fillStyle = '#7a4a24'; rr(ctx, -52, -52, 104, 52, 8); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.6; rr(ctx, -52, -52, 104, 52, 8); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,22,8,0.55)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-52, -38 + i * 15); ctx.lineTo(52, -38 + i * 15); ctx.stroke(); }
  ctx.fillStyle = '#3d3d4a';
  ctx.fillRect(-52, -52, 10, 52); ctx.fillRect(42, -52, 10, 52);
  // glowing interior at the mouth
  const ig = ctx.createRadialGradient(0, -52, 4, 0, -52, 52);
  ig.addColorStop(0, '#fff3b0'); ig.addColorStop(0.6, '#e3b341'); ig.addColorStop(1, 'rgba(227,179,65,0)');
  ctx.fillStyle = ig;
  ctx.beginPath(); ctx.ellipse(0, -52, 50, 13, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -52, 50, 13, 0, 0.1, Math.PI - 0.1); ctx.stroke();
  // small padlock plate on the front (not a gold arrow)
  ctx.fillStyle = GOLD; rr(ctx, -8, -36, 16, 20, 4); ctx.fill();
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2; rr(ctx, -8, -36, 16, 20, 4); ctx.stroke();
  ctx.fillStyle = '#4e331e'; ctx.beginPath(); ctx.arc(0, -28, 3.4, 0, 6.29); ctx.fill();
  ctx.fillRect(-1.6, -28, 3.2, 7);
  // Yearwheel Crown floating high in the beam, clear of chest and coins:
  // deep gold + firm outline + soft dark halo so it separates from the beam
  ctx.save(); ctx.translate(0, -146 + Math.sin(t * 2) * 4);
  ctx.fillStyle = 'rgba(52,32,6,0.20)';
  ctx.beginPath(); ctx.ellipse(0, -4, 58, 40, 0, 0, 6.29); ctx.fill();
  ctx.scale(1.38, 1.38);
  ctx.shadowColor = 'rgba(227,179,65,0.95)'; ctx.shadowBlur = 22;
  poly(ctx, [[-34, 12], [-34, -16], [-18, 2], [-8, -26], [0, 0], [9, -30], [18, 2], [34, -16], [34, 12]], '#d99a16', OUTLINE, 2.8);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#b97e0e'; ctx.fillRect(-34, 5, 68, 10);
  ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.8; ctx.strokeRect(-34, 5, 68, 10);
  for (const [gx, col] of [[-20, '#c97b92'], [0, '#6fa8c4'], [20, '#c25e2a']]) {
    poly(ctx, [[gx, 1], [gx + 5.5, 10], [gx, 19], [gx - 5.5, 10]], col, OUTLINE, 1.6);
  }
  for (const gx of [-34, -8, 9, 34]) {
    ctx.fillStyle = '#f2dfae'; ctx.beginPath(); ctx.arc(gx, gx === -8 ? -28 : gx === 9 ? -32 : -18, 4.4, 0, 6.29); ctx.fill();
    ctx.strokeStyle = OUTLINE; ctx.lineWidth = 1.4; ctx.stroke();
  }
  ctx.restore();
  // coins burst around the chest mouth and sides only, below the crown
  for (let i = 0; i < 20; i++) {
    const a = hash2(i, 19) * 6.28, r = 58 + hash2(i, 23) * 72;
    const cx = Math.cos(a) * r, cy = -52 - Math.abs(Math.sin(a)) * 44 - hash2(i, 5) * 14;
    ctx.fillStyle = i % 3 ? '#e3b341' : '#f2dfae';
    ctx.beginPath(); ctx.arc(cx, cy, 4.5 + hash2(i, 11) * 4.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#d97b06'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.restore();
}

function drawEntities(ctx, state, cam) {
  const toScreen = (wx, wy) => [(wx - cam.x) * TILE + 640, (wy - cam.y) * TILE + 360];
  const drawables = [];
  // props from tiles
  const x0 = Math.floor(cam.x - 11), x1 = Math.ceil(cam.x + 11);
  const y0 = Math.floor(cam.y - 7), y1 = Math.ceil(cam.y + 8);
  if (!state.shot) {
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const p = propAt(tx, ty, state.seed);
      if (!p) continue;
      const [sx, sy] = toScreen(tx + 0.5, ty + 0.9);
      const season = seasonAtScreen(state, sx, sy, tx, ty);
      drawables.push({ y: sy, fn: () => {
        if (p === 'tree') drawTree(ctx, sx, sy, 0.85 + hash2(tx, ty) * 0.4, season);
        else if (p === 'rock') { shadow(ctx, sx, sy, 26, 8); ctx.fillStyle = '#8b97a5'; ctx.beginPath(); ctx.moveTo(sx - 28, sy); ctx.lineTo(sx - 8, sy - 40); ctx.lineTo(sx + 20, sy - 30); ctx.lineTo(sx + 30, sy); ctx.closePath(); ctx.fill(); }
        else if (p === 'flowers') { ctx.fillStyle = PALETTE[season].accent; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(sx - 18 + i * 8, sy - 6 - (i % 3) * 6, 4, 0, 6.29); ctx.fill(); } }
        else { ctx.fillStyle = '#a8b4bf'; ctx.beginPath(); ctx.ellipse(sx, sy - 6, 16, 9, 0, 0, 6.29); ctx.fill(); }
      }});
    }
    for (const town of state.world.towns) {
      if (Math.abs(town.x - cam.x) > 18 || Math.abs(town.y - cam.y) > 14) continue;
      for (const b of town.buildings) {
        const [sx, sy] = toScreen(town.x + b.dx, town.y + b.dy + 2);
        const season = seasonAtScreen(state, sx, sy, town.x + b.dx, town.y + b.dy);
        drawables.push({ y: sy, fn: () => drawHouse(ctx, sx, sy, 118, season, b.kind === 'hall' ? town.name : null) });
      }
    }
    for (const s of state.world.shrines) {
      if (Math.abs(s.x - cam.x) > 13 || Math.abs(s.y - cam.y) > 9) continue;
      const [sx, sy] = toScreen(s.x, s.y + 2);
      drawables.push({ y: sy, fn: () => s.kind === 'shrine'
        ? drawShrine(ctx, sx, sy, seasonAtScreen(state, sx, sy, s.x, s.y), state.time)
        : drawThornwall(ctx, sx, sy, 150, false) });
    }
    for (const npc of state.world.npcs) {
      if (Math.abs(npc.x - cam.x) > 12 || Math.abs(npc.y - cam.y) > 8) continue;
      const [sx, sy] = toScreen(npc.x + Math.sin(state.time * 0.4 + npc.phase) * 0.7, npc.y + 1);
      const court = COURTS.find(c => c.id === state.world.towns[npc.townId].court);
      drawables.push({ y: sy, fn: () => drawPerson(ctx, sx, sy, 0.78, court.color, { phase: npc.phase + state.time, weapon: 'none' }) });
    }
  }
  for (const p of state.extraProps || []) {
    const [sx, sy] = toScreen(p.x, p.y);
    drawables.push({ y: sy, fn: () => {
      if (p.kind === 'tree') drawTree(ctx, sx, sy, p.scale || 1, p.season);
      else if (p.kind === 'house') drawHouse(ctx, sx, sy, p.w || 130, p.season, p.label);
      else if (p.kind === 'shrine') drawShrine(ctx, sx, sy, p.season, state.time);
      else if (p.kind === 'caravan') drawCaravan(ctx, sx, sy, p.scale || 1, p.season);
      else if (p.kind === 'thornwall') drawThornwall(ctx, sx, sy, p.w || 420, p.burning);
      else if (p.kind === 'chest') drawChestLoot(ctx, sx, sy, state.time);
      else if (p.kind === 'banner') drawBanner(ctx, sx, sy, p.scale || 1, p.season);
      else if (p.kind === 'bridge') drawBridge(ctx, sx, sy, p.w || 300, p.season);
      else if (p.kind === 'market') { // stall: awning + crates
        shadow(ctx, sx, sy, 74, 13);
        ctx.fillStyle = '#8a5a34'; ctx.fillRect(sx - 62, sy - 52, 124, 52);
        ctx.save();
        ctx.beginPath(); ctx.moveTo(sx - 74, sy - 52); ctx.quadraticCurveTo(sx - 68, sy - 94, sx, sy - 98);
        ctx.quadraticCurveTo(sx + 68, sy - 94, sx + 74, sy - 52); ctx.quadraticCurveTo(sx, sy - 42, sx - 74, sy - 52);
        ctx.closePath(); ctx.clip();
        for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#c9b088' : PALETTE[p.season].roof; ctx.fillRect(sx - 74 + i * 19, sy - 100, 19, 60); }
        ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(sx - 74, sy - 60, 148, 18);
        ctx.restore();
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(sx - 74, sy - 52); ctx.quadraticCurveTo(sx - 68, sy - 94, sx, sy - 98);
        ctx.quadraticCurveTo(sx + 68, sy - 94, sx + 74, sy - 52); ctx.stroke();
        ctx.fillStyle = '#b3541e'; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(sx - 44 + i * 13, sy - 40, 7, 0, 6.29); ctx.fill(); }
        ctx.fillStyle = '#5d8547'; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(sx - 44 + i * 13, sy - 20, 7, 0, 6.29); ctx.fill(); }
      }
    }});
  }
  for (const npc of state.extraNpcs || []) {
    const [sx, sy] = toScreen(npc.x, npc.y);
    drawables.push({ y: sy, fn: () => drawPerson(ctx, sx, sy, npc.scale || 0.82, npc.color, { phase: npc.phase, weapon: 'none', name: npc.name }) });
  }
  for (const c of state.creatures) {
    const [sx, sy] = toScreen(c.x, c.y + 1);
    drawables.push({ y: sy, fn: () => drawCreature(ctx, c, sx, sy, state.time) });
  }
  state.party.forEach((comp, i) => {
    const [sx, sy] = toScreen(comp.x, comp.y + 1);
    drawables.push({ y: sy, fn: () => drawPerson(ctx, sx, sy, comp.scale || 0.92, comp.color, {
      phase: comp.phase + state.time, attack: comp.attacking, name: comp.name,
      staff: comp.court === 'winter' ? '#6fa8c4' : null,
      hair: ['#7a3a1c', '#e8b13c', '#2e2018', '#dfe9f2'][comp.id], skin: ['#f2c79b', '#c98a5e', '#e8b088', '#f6d3ae'][comp.id],
    })});
  });
  if (state.boss) {
    const [sx, sy] = toScreen(state.boss.x, state.boss.y + 2.4);
    drawables.push({ y: sy, fn: () => drawBoss(ctx, state.boss, sx, sy, state.time) });
  }
  if (state.dragon) {
    const [sx, sy] = toScreen(state.dragon.x, state.dragon.y + 2.6);
    drawables.push({ y: sy - 40, fn: () => drawDragon(ctx, sx, sy, state.time, state.dragon.scale || 1.07) });
  }
  // hero last-ish (Y-sort still applies vs boss/dragon feet)
  const [hx, hy] = toScreen(state.hero.x, state.hero.y + 1);
  drawables.push({ y: hy + 6, fn: () => {
    if (state.riding) drawCaravan(ctx, hx - 30, hy + 6, 0.9, state.season);
    drawPerson(ctx, hx, hy, state.hero.scale || 1, '#1d2c4e', {
      phase: state.time, facing: state.hero.facing, attack: state.hero.attackT > 0,
      halo: state.hero.halo, time: state.time * 1.4, hair: '#241a12', glow: true,
    });
    if (state.hero.abilityT > 0) { // season ability arc
      ctx.strokeStyle = PALETTE[state.season].tree; ctx.globalAlpha=0.6; ctx.lineWidth = 13; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(hx, hy - 84, 128, -2.4, 0.7); ctx.stroke(); ctx.globalAlpha=1;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(hx, hy - 84, 146, -2.2, 0.5); ctx.stroke();
      // hit flash where the arc lands
      const fx = hx + 196, fy = hy - 196;
      const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, 96);
      fg.addColorStop(0, 'rgba(255,250,220,0.95)'); fg.addColorStop(0.4, 'rgba(255,205,110,0.55)'); fg.addColorStop(1, 'rgba(255,205,110,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fy, 96, 0, 6.29); ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,214,0.95)'; ctx.lineWidth = 6;
      for (const a of [-0.9, -0.35, 0.25, 0.8]) {
        ctx.beginPath(); ctx.moveTo(fx + Math.cos(a) * 26, fy + Math.sin(a) * 26);
        ctx.lineTo(fx + Math.cos(a) * 78, fy + Math.sin(a) * 78); ctx.stroke();
      }
    }
  }});
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  // particles + floaters above world
  for (const p of state.particles) {
    const [sx, sy] = toScreen(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(sx, sy, p.size, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const [sx, sy] = toScreen(f.x, f.y);
    ctx.globalAlpha = Math.min(1, f.life / (f.maxLife * 0.6));
    text(ctx, f.text, sx, sy, f.size, f.color, 'center', 900);
  }
  ctx.globalAlpha = 1;
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color; rr(ctx, x, y, Math.max(h, w * Math.max(0, Math.min(1, frac))), h, h / 2); ctx.fill();
  if (label) text(ctx, label, x + w / 2, y + h / 2 + 1, 14, '#fff', 'center', 800);
}

function drawMinimap(ctx, state, x, y, w, h) {
  // Organic mini-continent: blended season washes inside an irregular coast,
  // never a spreadsheet grid. Town dots + hero ring stay readable.
  panel(ctx, x - 6, y - 6, w + 12, h + 12, 0.55);
  ctx.save();
  rr(ctx, x, y, w, h, 12); ctx.clip();
  const sea = ctx.createLinearGradient(x, y, x, y + h);
  sea.addColorStop(0, '#17455c'); sea.addColorStop(1, '#0c2c3e');
  ctx.fillStyle = sea; ctx.fillRect(x, y, w, h);
  // continent blob
  const coast = [];
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * 6.28;
    const rr2 = 0.86 + hash2(i, 77) * 0.16;
    coast.push([x + w / 2 + Math.cos(a) * w * 0.47 * rr2, y + h / 2 + Math.sin(a) * h * 0.46 * rr2]);
  }
  ctx.beginPath();
  coast.forEach(([px, py], i) => {
    const [nx, ny] = coast[(i + 1) % coast.length];
    const mx = (px + nx) / 2, my = (py + ny) / 2;
    i === 0 ? ctx.moveTo(mx, my) : ctx.quadraticCurveTo(px, py, mx, my);
  });
  ctx.closePath();
  ctx.fillStyle = '#d8c294'; ctx.fill();
  ctx.save(); ctx.clip();
  // season washes by region centre, radial-blended
  const cols = { spring: '201,123,146', summer: '150,170,80', autumn: '194,94,42', winter: '160,195,215' };
  for (const r of state.world.regions) {
    const cx = x + (r.col + 0.5) / 8 * w, cy = y + (r.row + 0.5) / 6 * h;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, w / 8 * 1.25);
    g.addColorStop(0, `rgba(${cols[r.season]},0.95)`);
    g.addColorStop(1, `rgba(${cols[r.season]},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(cx - w / 8 * 1.3, cy - h / 6 * 1.3, w / 4, h / 3);
  }
  // river + mountain ticks
  ctx.strokeStyle = 'rgba(70,160,210,0.9)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + w * 0.42, y + 8);
  ctx.quadraticCurveTo(x + w * 0.52, y + h * 0.45, x + w * 0.44, y + h - 8); ctx.stroke();
  ctx.fillStyle = 'rgba(90,80,80,0.85)';
  for (let i = 0; i < 7; i++) {
    const mx = x + w * (0.24 + i * 0.085), my = y + h * (0.30 + hash2(i, 5) * 0.14);
    poly(ctx, [[mx - 7, my + 6], [mx, my - 8], [mx + 7, my + 6]], 'rgba(90,80,80,0.85)');
    poly(ctx, [[mx - 3, my - 2], [mx, my - 8], [mx + 3, my - 2]], '#fff');
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,240,200,0.85)'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  coast.forEach(([px, py], i) => {
    const [nx, ny] = coast[(i + 1) % coast.length];
    const mx = (px + nx) / 2, my = (py + ny) / 2;
    i === 0 ? ctx.moveTo(mx, my) : ctx.quadraticCurveTo(px, py, mx, my);
  });
  ctx.closePath(); ctx.stroke();
  ctx.fillStyle = '#fff';
  for (const t of state.world.towns) {
    ctx.beginPath(); ctx.arc(x + (t.x / 256) * w, y + (t.y / 256) * h, 3, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,45,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  const hx = x + (state.hero.x / 256) * w, hy = y + (state.hero.y / 256) * h;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(hx, hy, 7.5, 0, 6.29); ctx.stroke();
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(hx, hy, 3.4, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawHUD(ctx, state) {
  // Slim HUD: same readable text, tighter panels, more world visible.
  panel(ctx, 14, 12, 304, 80, 0.58);
  ctx.fillStyle = 'rgba(227,179,65,0.92)'; rr(ctx, 24, 22, 64, 34, 8); ctx.fill();
  text(ctx, `Lv ${state.level}`, 56, 40, 21, '#33270a', 'center', 900);
  bar(ctx, 98, 24, 204, 17, state.hp / state.maxHp, '#c23b47', `${Math.ceil(state.hp)} / ${state.maxHp}`);
  bar(ctx, 98, 46, 204, 11, state.mp / state.maxMp, '#4e7d9b', null);
  text(ctx, `Yearbearer · ${state.gold} gold`, 26, 76, 16, '#e8dfc8');
  drawYearwheel(ctx, 292, 74, 13, state.time * 1.2);
  const q = trackedQuest(state);
  const qc = questCounts(state);
  panel(ctx, 14, 100, 304, 70, 0.58);
  text(ctx, `QUEST  ${qc.done}/${qc.total}`, 26, 117, 15, GOLD);
  if (q) {
    text(ctx, q.title.length > 36 ? q.title.slice(0, 35) + '…' : q.title, 26, 139, 17, '#f4eedd');
    text(ctx, `${q.progress}/${q.need} · ${state.world.regions[q.regionId].name}`, 26, 158, 15, '#c9c2ae');
  } else text(ctx, 'Talk to a townsperson (E)', 26, 140, 17, '#f4eedd');
  drawMinimap(ctx, state, 1106, 18, 148, 108);
  panel(ctx, 1106, 134, 148, 40, 0.58);
  drawYearwheel(ctx, 1130, 154, 13, state.time);
  text(ctx, SEASON_LABEL[state.season], 1152, 154, 19, '#f4eedd');
  const st = courtStandings(state.world.regions);
  panel(ctx, 14, 642, 428, 66, 0.58);
  text(ctx, 'COURT WAR · regions held', 26, 658, 14, '#c9c2ae');
  COURTS.forEach((court, i) => {
    const cx = 26 + i * 103;
    ctx.fillStyle = 'rgba(255,240,210,0.10)'; rr(ctx, cx, 670, 95, 30, 8); ctx.fill();
    ctx.strokeStyle = court.color; ctx.lineWidth = 1.6; rr(ctx, cx, 670, 95, 30, 8); ctx.stroke();
    ctx.fillStyle = court.color; ctx.beginPath(); ctx.arc(cx + 12, 685, 5, 0, 6.29); ctx.fill();
    text(ctx, `${SEASON_LABEL[court.id]} ${st[court.id]}`, cx + 59, 686, 14.5, '#f4eedd', 'center', 900);
  });
  panel(ctx, 934, 642, 332, 66, 0.58);
  text(ctx, 'YEARCHARGE', 948, 658, 14, '#c9c2ae');
  bar(ctx, 948, 672, 178, 15, state.yearcharge / 100, GOLD, `${Math.floor(state.yearcharge)}`);
  text(ctx, 'Q · TURN YEAR', 1138, 680, 16, GOLD);
  text(ctx, 'WASD move · Space attack · E talk · Tab map', 948, 698, 13.5, '#a89f88');
  if (state.boss) {
    panel(ctx, 430, 12, 420, 56, 0.60);
    text(ctx, state.boss.name.toUpperCase(), 640, 29, 20, '#dcebf4', 'center', 900);
    bar(ctx, 450, 42, 380, 15, state.boss.hp / state.boss.maxHp, '#6fa8c4', `${Math.ceil(state.boss.hp)} / ${state.boss.maxHp}`);
  } else if (state.banner) {
    panel(ctx, 396, 12, 516, 54, 0.52);
    text(ctx, state.banner, 654, 40, 24, GOLD, 'center', 900);
  }
  state.toasts.forEach((t, i) => {
    panel(ctx, 330, 560 - i * 48, 620, 40, 0.8);
    text(ctx, t.text, 640, 581 - i * 48, 19, '#fff', 'center');
  });
  if (state.dialogue) {
    panel(ctx, 290, 520, 700, 96, 0.9);
    text(ctx, state.dialogue.name, 318, 546, 20, GOLD);
    text(ctx, state.dialogue.line, 318, 578, 20, '#fff');
  }
}

function drawMapPanel(ctx, state) {
  // Painted world map over live gameplay: irregular continent with blended
  // season washes, 48 jittered region polygons, mountain ranges, forests,
  // rivers, roads, roofed town icons, compass rose. Counts stay readable:
  // 48 regions / 16 towns / quest progress / court standings.
  const x = 34, y = 40, w = 712, h = 640;
  panel(ctx, x, y, w, h, 0.96);
  text(ctx, 'VAELMERE — 4 SEASONS AT ONCE', x + 24, y + 32, 22.5, '#fff');
  text(ctx, '48 regions · 16 towns · 4 courts', x + w - 24, y + 32, 17, GOLD, 'right');
  const gx = x + 20, gy = y + 52, gw = w - 40, gh = 424;
  ctx.save();
  rr(ctx, gx, gy, gw, gh, 18); ctx.clip();
  // ocean: deep teal gradient + wave marks + shallows
  const sea = ctx.createLinearGradient(gx, gy, gx, gy + gh);
  sea.addColorStop(0, '#1a4a61'); sea.addColorStop(0.55, '#123a4e'); sea.addColorStop(1, '#0a2838');
  ctx.fillStyle = sea; ctx.fillRect(gx, gy, gw, gh);
  ctx.strokeStyle = 'rgba(200,235,250,0.35)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const wx = gx + hash2(i, 101) * gw, wy = gy + hash2(i, 103) * gh;
    ctx.beginPath(); ctx.arc(wx, wy, 9 + hash2(i, 105) * 8, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  }
  // continent coastline (irregular blob, shared by fill + stroke)
  const coast = [];
  const NC = 30;
  for (let i = 0; i < NC; i++) {
    const a = i / NC * 6.28;
    const bulge = 0.88 + hash2(i, 107) * 0.17 + Math.sin(i * 2.3) * 0.035 + (i % 5 === 2 ? 0.05 : 0);
    coast.push([gx + gw / 2 + Math.cos(a) * gw * 0.475 * bulge,
                gy + gh / 2 + Math.sin(a) * gh * 0.485 * bulge]);
  }
  const coastPath = () => {
    ctx.beginPath();
    coast.forEach(([px, py], i) => {
      const [nx, ny] = coast[(i + 1) % NC];
      const mx = (px + nx) / 2, my = (py + ny) / 2;
      i === 0 ? ctx.moveTo(mx, my) : ctx.quadraticCurveTo(px, py, mx, my);
    });
    ctx.closePath();
  };
  // shallow shelf glow around coast
  coastPath();
  ctx.strokeStyle = 'rgba(140,215,235,0.45)'; ctx.lineWidth = 15; ctx.stroke();
  coastPath();
  const parch = ctx.createRadialGradient(gx + gw / 2, gy + gh / 2, 60, gx + gw / 2, gy + gh / 2, gw * 0.62);
  parch.addColorStop(0, '#e8d5a8'); parch.addColorStop(0.75, '#d9bf8a'); parch.addColorStop(1, '#b99a62');
  ctx.fillStyle = parch; ctx.fill();
  ctx.save(); coastPath(); ctx.clip();
  // parchment mottling
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(160,120,60,0.10)' : 'rgba(255,252,235,0.12)';
    ctx.beginPath();
    ctx.ellipse(gx + hash2(i, 109) * gw, gy + hash2(i, 111) * gh, 26 + hash2(i, 113) * 44, 13 + hash2(i, 115) * 20, hash2(i, 117) * 3, 0, 6.29);
    ctx.fill();
  }
  // parchment relief: soft hill shading, lit NW / shaded SE
  for (let i = 0; i < 34; i++) {
    const hx2 = gx + hash2(i, 151) * gw, hy2 = gy + hash2(i, 153) * gh;
    ctx.fillStyle = 'rgba(255,240,200,0.16)';
    ctx.beginPath(); ctx.ellipse(hx2 - 12, hy2 - 8, 44 + hash2(i, 155) * 40, 17, -0.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(96,70,38,0.16)';
    ctx.beginPath(); ctx.ellipse(hx2 + 14, hy2 + 10, 44 + hash2(i, 155) * 40, 17, -0.5, 0, 6.29); ctx.fill();
  }
  // 48 regions: jittered shared-corner polygons, season wash blended at edges
  const cols = { spring: '201,123,146', summer: '150,170,80', autumn: '194,94,42', winter: '160,195,215' };
  const cw = gw / 8, ch = gh / 6;
  const vertex = (vx, vy) => {
    if (vx === 0 || vy === 0 || vx === 8 || vy === 6) return [gx + vx * cw, gy + vy * ch];
    return [gx + vx * cw + (hash2(vx * 9, vy * 7) - 0.5) * cw * 0.52,
            gy + vy * ch + (hash2(vy * 11, vx * 5) - 0.5) * ch * 0.52];
  };
  for (const r of state.world.regions) {
    const corners = [vertex(r.col, r.row), vertex(r.col + 1, r.row), vertex(r.col + 1, r.row + 1), vertex(r.col, r.row + 1)];
    // extra mid-edge points for organic borders
    const pts = [];
    corners.forEach(([px, py], i) => {
      const [nx, ny] = corners[(i + 1) % 4];
      pts.push([px, py]);
      pts.push([(px + nx) / 2 + (hash2(r.col * 4 + i, r.row * 3) - 0.5) * 15,
                (py + ny) / 2 + (hash2(r.row * 4 + i, r.col * 3) - 0.5) * 13]);
    });
    const cx = gx + (r.col + 0.5) * cw, cy = gy + (r.row + 0.5) * ch;
    const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, cw * 0.92);
    g.addColorStop(0, `rgba(${cols[r.season]},0.80)`);
    g.addColorStop(0.72, `rgba(${cols[r.season]},0.60)`);
    g.addColorStop(1, `rgba(${cols[r.season]},0.30)`);
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      const [nx, ny] = pts[(i + 1) % pts.length];
      const mx = (px + nx) / 2, my = (py + ny) / 2;
      i === 0 ? ctx.moveTo(mx, my) : ctx.quadraticCurveTo(px, py, mx, my);
    });
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(96,70,38,0.42)'; ctx.lineWidth = 1.7; ctx.stroke();
  }
  // soft season-quarter glow so the 4-at-once read survives blending
  for (const [qx, qy, col] of [[0.72, 0.26, '201,123,146'], [0.72, 0.76, '150,170,80'], [0.26, 0.76, '194,94,42'], [0.26, 0.26, '160,195,215']]) {
    const g = ctx.createRadialGradient(gx + gw * qx, gy + gh * qy, 10, gx + gw * qx, gy + gh * qy, gw * 0.34);
    g.addColorStop(0, `rgba(${col},0.20)`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.fillRect(gx, gy, gw, gh);
  }
  // ---- terrain: mountain ranges (snow peaks), forests, rivers, lake ----
  const mountain = (mx, my, s, snow) => {
    poly(ctx, [[mx - 17 * s, my + 11 * s], [mx, my - 19 * s], [mx + 17 * s, my + 11 * s]], '#7d7468', 'rgba(60,48,36,0.65)', 1.8);
    poly(ctx, [[mx, my - 19 * s], [mx + 17 * s, my + 11 * s], [mx + 3 * s, my + 11 * s]], 'rgba(0,0,0,0.26)');
    if (snow) poly(ctx, [[mx - 7 * s, my - 8 * s], [mx, my - 19 * s], [mx + 7 * s, my - 8 * s], [mx + 2.6 * s, my - 11.4 * s], [mx, my - 7 * s], [mx - 3 * s, my - 11.4 * s]], '#ffffff');
    ctx.strokeStyle = 'rgba(60,48,36,0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(mx - 10 * s, my + 11 * s); ctx.lineTo(mx + 12 * s, my + 11 * s); ctx.stroke();
  };
  // northern range + central spine
  for (let i = 0; i < 9; i++) {
    mountain(gx + gw * (0.16 + i * 0.085) + (hash2(i, 121) - 0.5) * 22,
             gy + gh * (0.17 + hash2(i, 123) * 0.07), 0.78 + hash2(i, 125) * 0.42, true);
  }
  for (let i = 0; i < 6; i++) {
    mountain(gx + gw * (0.40 + i * 0.045), gy + gh * (0.34 + i * 0.075), 0.8 + hash2(i, 127) * 0.4, i < 3);
  }
  for (let i = 0; i < 4; i++) {
    mountain(gx + gw * (0.14 + i * 0.06), gy + gh * (0.62 + hash2(i, 129) * 0.08), 0.7 + hash2(i, 131) * 0.35, false);
  }
  const pine = (px, py, s, col) => {
    ctx.fillStyle = '#6e4a2e'; ctx.fillRect(px - 1.6 * s, py - 3 * s, 3.2 * s, 5 * s);
    poly(ctx, [[px - 8 * s, py - 2 * s], [px, py - 17 * s], [px + 8 * s, py - 2 * s]], col, 'rgba(30,50,30,0.45)', 1.2);
    poly(ctx, [[px - 6 * s, py - 9 * s], [px, py - 22 * s], [px + 6 * s, py - 9 * s]], col);
  };
  const blossom = (px, py, s, col) => {
    ctx.strokeStyle = '#6e4a2e'; ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px, py + 3 * s); ctx.lineTo(px, py - 7 * s); ctx.stroke();
    ctx.fillStyle = col;
    for (const [dx, dy, r] of [[0, -14, 9], [-8, -8, 7], [8, -8, 7]]) {
      ctx.beginPath(); ctx.arc(px + dx * s, py + dy * s, r * s, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.arc(px - 3 * s, py - 17 * s, 4 * s, 0, 6.29); ctx.fill();
  };
  // forests per quarter flavour
  const forestCols = { spring: '#b87a90', summer: '#3d7038', autumn: '#a85a28', winter: '#3d6478' };
  for (const r of state.world.regions) {
    const n = 2 + Math.floor(hash2(r.col * 3, r.row * 7) * 3);
    for (let i = 0; i < n; i++) {
      const px = gx + (r.col + 0.18 + hash2(r.col * 10 + i, r.row) * 0.64) * cw;
      const py = gy + (r.row + 0.30 + hash2(r.row * 10 + i, r.col) * 0.55) * ch;
      if (r.season === 'spring') blossom(px, py, 0.78, forestCols.spring);
      else if (r.season === 'winter') pine(px, py, 0.85, forestCols.winter);
      else if (r.season === 'autumn') blossom(px, py, 0.78, forestCols.autumn);
      else pine(px, py, 0.9, forestCols.summer);
    }
  }
  // rivers from ranges to coast + central lake
  const river = (pts, wdt) => {
    ctx.strokeStyle = 'rgba(46,140,200,0.92)'; ctx.lineWidth = wdt; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([px, py], i) => i === 0 ? ctx.moveTo(px, py) : ctx.quadraticCurveTo(pts[i - 1][0], pts[i - 1][1], (pts[i - 1][0] + px) / 2, (pts[i - 1][1] + py) / 2));
    ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210,240,252,0.75)'; ctx.lineWidth = wdt * 0.38;
    ctx.beginPath();
    pts.forEach(([px, py], i) => i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py));
    ctx.stroke();
  };
  river([[gx + gw * 0.46, gy + gh * 0.16], [gx + gw * 0.52, gy + gh * 0.34], [gx + gw * 0.47, gy + gh * 0.52], [gx + gw * 0.54, gy + gh * 0.72], [gx + gw * 0.50, gy + gh * 0.94]], 6.5);
  river([[gx + gw * 0.24, gy + gh * 0.18], [gx + gw * 0.20, gy + gh * 0.38], [gx + gw * 0.26, gy + gh * 0.55], [gx + gw * 0.16, gy + gh * 0.78]], 5);
  river([[gx + gw * 0.70, gy + gh * 0.20], [gx + gw * 0.78, gy + gh * 0.40], [gx + gw * 0.72, gy + gh * 0.60], [gx + gw * 0.84, gy + gh * 0.82]], 5);
  const lakeG = ctx.createRadialGradient(gx + gw * 0.50, gy + gh * 0.52, 4, gx + gw * 0.50, gy + gh * 0.52, 52);
  lakeG.addColorStop(0, '#5d9db4'); lakeG.addColorStop(1, '#2e6478');
  ctx.fillStyle = lakeG;
  ctx.beginPath(); ctx.ellipse(gx + gw * 0.50, gy + gh * 0.52, 38, 21, -0.24, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(240,250,255,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  // roads connecting towns (dashed caravan routes under town icons)
  const pinPx = state.world.towns.map(t => [gx + (0.07 + 0.86 * t.x / 256) * gw, gy + (0.09 + 0.82 * t.y / 256) * gh]);
  ctx.strokeStyle = 'rgba(122,84,44,0.85)'; ctx.lineWidth = 3.4; ctx.setLineDash([8, 6]); ctx.lineCap = 'round';
  const roadPairs = new Set();
  pinPx.forEach(([px, py], i) => {
    const near = pinPx.map(([qx, qy], j) => [Math.hypot(px - qx, py - qy), j])
      .filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 2);
    for (const [d, j] of near) if (d < gw * 0.34) roadPairs.add(i < j ? i + '-' + j : j + '-' + i);
  });
  ctx.beginPath();
  [...roadPairs].forEach((key, i) => {
    const [a, b] = key.split('-').map(Number);
    const [px, py] = pinPx[a], [qx, qy] = pinPx[b];
    const mx = (px + qx) / 2 + (hash2(i, 139) - 0.5) * 34;
    const my = (py + qy) / 2 + (hash2(i, 141) - 0.5) * 26;
    ctx.moveTo(px, py); ctx.quadraticCurveTo(mx, my, qx, qy);
  });
  ctx.stroke(); ctx.setLineDash([]);
  // quest route: gold dotted trail with waypoints
  const route = [[1.5, 1.2], [3.6, 2.0], [5.4, 1.4], [6.8, 2.8], [5.2, 4.4], [3.4, 5.0]];
  const routePx = route.map(([c, r]) => [gx + c * cw, gy + r * ch]);
  ctx.strokeStyle = 'rgba(80,56,18,0.85)'; ctx.lineWidth = 7; ctx.setLineDash([1, 11]); ctx.lineCap = 'round';
  ctx.beginPath();
  routePx.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(px, py);
    else {
      const [qx, qy] = routePx[i - 1];
      ctx.quadraticCurveTo((px + qx) / 2 + (hash2(i, 143) - 0.5) * 40, (py + qy) / 2 + (hash2(i, 145) - 0.5) * 34, px, py);
    }
  });
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,120,0.98)'; ctx.lineWidth = 4.2;
  ctx.beginPath();
  routePx.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(px, py);
    else {
      const [qx, qy] = routePx[i - 1];
      ctx.quadraticCurveTo((px + qx) / 2 + (hash2(i, 143) - 0.5) * 40, (py + qy) / 2 + (hash2(i, 145) - 0.5) * 34, px, py);
    }
  });
  ctx.stroke(); ctx.setLineDash([]);
  ctx.restore(); // unclip continent
  // coastline ink + beach highlight
  coastPath(); ctx.strokeStyle = 'rgba(96,70,38,0.85)'; ctx.lineWidth = 3.2; ctx.stroke();
  coastPath(); ctx.strokeStyle = 'rgba(255,246,214,0.75)'; ctx.lineWidth = 1.6; ctx.stroke();
  // offshore islets
  for (const [fx, fy, s] of [[0.045, 0.30, 1], [0.955, 0.62, 1.25], [0.90, 0.10, 0.8], [0.08, 0.86, 0.9]]) {
    const ix = gx + gw * fx, iy = gy + gh * fy;
    ctx.fillStyle = '#e6d29e';
    ctx.beginPath(); ctx.ellipse(ix, iy, 21 * s, 12 * s, 0.3, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(96,70,38,0.8)'; ctx.lineWidth = 2.2; ctx.stroke();
    pine(ix, iy + 3 * s, 0.72 * s, '#3f8a3a');
  }
  // compass rose top-right of map
  const compX = gx + gw - 52, compY = gy + 52;
  ctx.save(); ctx.translate(compX, compY);
  ctx.fillStyle = 'rgba(246,234,210,0.92)';
  ctx.beginPath(); ctx.arc(0, 0, 34, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(96,70,38,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28, len = i % 2 ? 17 : 29;
    poly(ctx, [[Math.cos(a + 0.30) * 6, Math.sin(a + 0.30) * 6],
      [Math.cos(a) * len, Math.sin(a) * len],
      [Math.cos(a - 0.30) * 6, Math.sin(a - 0.30) * 6]],
      i === 6 ? '#8a4a63' : i % 2 ? '#b09a68' : '#6e5636');
  }
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(0, 0, 5.4, 0, 6.29); ctx.fill();
  ctx.restore();
  text(ctx, 'N', compX, compY - 44, 17, '#fff', 'center', 900);
  // town icons: roofed house cluster + court flag (16 towns)
  state.world.towns.forEach((t, i) => {
    const [px, py] = pinPx[i];
    const courtCol = COURTS.find(c => c.id === t.court).color;
    ctx.fillStyle = 'rgba(60,42,20,0.30)';
    ctx.beginPath(); ctx.ellipse(px + 2, py + 9, 17, 5, 0, 0, 6.29); ctx.fill();
    // two side houses
    for (const [ox, s] of [[-13, 0.72], [13, 0.72]]) {
      ctx.fillStyle = '#f6ead2'; ctx.fillRect(px + ox - 7 * s, py - 8 * s, 14 * s, 13 * s);
      poly(ctx, [[px + ox - 9.5 * s, py - 7 * s], [px + ox, py - 17 * s], [px + ox + 9.5 * s, py - 7 * s]], courtCol, 'rgba(60,42,20,0.6)', 1.4);
    }
    // main hall
    ctx.fillStyle = '#fdf4dc'; ctx.fillRect(px - 10, py - 13, 20, 19);
    ctx.strokeStyle = 'rgba(60,42,20,0.65)'; ctx.lineWidth = 1.7; ctx.strokeRect(px - 10, py - 13, 20, 19);
    poly(ctx, [[px - 14, py - 12], [px, py - 28], [px + 14, py - 12]], courtCol, 'rgba(60,42,20,0.65)', 1.8);
    ctx.fillStyle = '#6b4630'; rr(ctx, px - 3.6, py - 4, 7.2, 10, 3); ctx.fill();
    ctx.fillStyle = '#ffd76a'; ctx.fillRect(px - 8, py - 9, 4.6, 4.6); ctx.fillRect(px + 3.6, py - 9, 4.6, 4.6);
    // flag
    ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(px, py - 28); ctx.lineTo(px, py - 40); ctx.stroke();
    poly(ctx, [[px, py - 40], [px + 14, py - 35.4], [px, py - 30.6]], courtCol, 'rgba(60,42,20,0.55)', 1.3);
  });
  // hero marker: gold ring + yearwheel + pulse
  const hx = gx + (0.07 + 0.86 * state.hero.x / 256) * gw, hy = gy + (0.09 + 0.82 * state.hero.y / 256) * gh;
  ctx.strokeStyle = 'rgba(227,179,65,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(hx, hy, 20, 0, 6.29); ctx.stroke();
  ctx.fillStyle = 'rgba(18,28,48,0.88)';
  ctx.beginPath(); ctx.arc(hx, hy, 13.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(hx, hy, 13.5, 0, 6.29); ctx.stroke();
  drawYearwheel(ctx, hx, hy, 8, state.time);
  // region labels LAST on parchment pills, avoiding town icons + hero
  const labelIdx = [1, 5, 10, 14, 25, 29, 34, 38];
  ctx.font = "900 14.5px system-ui, 'Segoe UI', sans-serif";
  for (const i of labelIdx) {
    const r = state.world.regions[i];
    const tw = ctx.measureText(r.name).width;
    const pw = tw + 20, ph = 26;
    const cellX = gx + r.col * cw, cellY = gy + r.row * ch;
    let best = null;
    const fxs = r.col === 0 ? [0.62, 0.85] : r.col === 7 ? [0.38, 0.15] : [0.5, 0.28, 0.72];
    const fys = r.row === 0 ? [0.58, 0.82] : r.row === 5 ? [0.42, 0.18] : [0.5, 0.24, 0.76];
    for (const fx of fxs) for (const fy of fys) {
      const cx = Math.max(gx + pw / 2 + 4, Math.min(gx + gw - pw / 2 - 4, cellX + cw * fx));
      const cy = Math.max(gy + ph / 2 + 4, Math.min(gy + gh - ph / 2 - 4, cellY + ch * fy));
      let minD = Infinity;
      for (const [px, py] of [...pinPx, [hx, hy], [compX, compY]]) {
        const dx = Math.max(Math.abs(px - cx) - pw / 2, 0);
        const dy = Math.max(Math.abs(py - cy) - ph / 2, 0);
        minD = Math.min(minD, Math.hypot(dx, dy));
      }
      const score = minD - Math.hypot(fx - 0.5, fy - 0.5) * 26;
      if (!best || score > best.score) best = { cx, cy, score };
    }
    ctx.save();
    ctx.shadowColor = 'rgba(40,28,12,0.4)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.fillStyle = 'rgba(252,246,228,0.96)';
    rr(ctx, best.cx - pw / 2, best.cy - ph / 2, pw, ph, 9); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(110,82,44,0.75)'; ctx.lineWidth = 1.8;
    rr(ctx, best.cx - pw / 2, best.cy - ph / 2, pw, ph, 9); ctx.stroke();
    ctx.font = "900 14.5px system-ui, 'Segoe UI', sans-serif";
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3d2c14'; ctx.fillText(r.name, best.cx, best.cy + 1);
  }
  ctx.restore(); // unclip map rect
  // double frame around map
  ctx.strokeStyle = 'rgba(227,179,65,0.75)'; ctx.lineWidth = 3;
  rr(ctx, gx, gy, gw, gh, 18); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.6;
  rr(ctx, gx + 6, gy + 6, gw - 12, gh - 12, 14); ctx.stroke();
  // progress strip
  const qc = questCounts(state);
  const townsVisited = state.townsVisited ?? 11;
  text(ctx, `${qc.done}/${qc.total} quests · ${townsVisited}/16 towns · ${state.flags.wardensDown}/12 Wardens · 4 courts at war`,
    x + w / 2, y + h - 88, 21.5, '#fff', 'center', 900);
  COURTS.forEach((court, i) => {
    const cx = x + 20 + i * 169;
    ctx.fillStyle = 'rgba(255,240,210,0.10)'; rr(ctx, cx, y + h - 62, 160, 38, 9); ctx.fill();
    ctx.strokeStyle = court.color; ctx.lineWidth = 1.8; rr(ctx, cx, y + h - 62, 160, 38, 9); ctx.stroke();
    ctx.fillStyle = court.color; ctx.beginPath(); ctx.arc(cx + 15, y + h - 43, 6, 0, 6.29); ctx.fill();
    text(ctx, `${court.name} ${courtStandings(state.world.regions)[court.id]}`, cx + 90, y + h - 42, 15, '#f4eedd', 'center', 900);
  });
}

function drawForeground(ctx, state) {
  // Cinematic frame: dark foliage/rock silhouettes raking in from the lower
  // corners, warm-to-teal grade, light shaft, vignette. Over the world,
  // under the HUD. Map shot keeps it feather-light (panel is the subject).
  const mapShot = state.shot === 'map';
  const ink = 'rgba(7,24,28,0.88)';
  const cluster = (cx, cy, flip, seed) => {
    ctx.fillStyle = ink;
    for (let i = 0; i < 9; i++) {
      const px = cx + flip * hash2(i, seed) * 128, py = cy - hash2(i, seed + 2) * 102;
      const r = 30 + hash2(i, seed + 4) * 42;
      ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.62, flip * 0.5, 0, 6.29); ctx.fill();
    }
    // short leafy sprigs hugging the corner only: they must never rake
    // across characters as long black diagonals (read as glitch/scratch)
    ctx.strokeStyle = ink; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const bx = cx + flip * (6 + i * 20), by = cy + 34;
      const reachX = 88 + i * 24, reachY = 72 + i * 20;
      ctx.lineWidth = 4.5 - i;
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + flip * reachX * 0.45, by - reachY * 0.55, bx + flip * reachX, by - reachY);
      ctx.stroke();
      ctx.fillStyle = 'rgba(7,24,28,0.80)';
      for (let k = 0; k < 10; k++) {
        const f = 0.18 + k * 0.085;
        const lx = bx + flip * reachX * f + (k % 2 ? flip * 10 : -flip * 8);
        const ly = by - reachY * f * f - 26 * f + (k % 3 - 1) * 7;
        ctx.beginPath(); ctx.ellipse(lx, ly, 15, 7, flip * (0.7 + k * 0.22), 0, 6.29); ctx.fill();
      }
      ctx.fillStyle = ink;
    }
    // golden rim on the sun side of the silhouette
    ctx.strokeStyle = 'rgba(255,205,130,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx + flip * 60, cy - 66, 74, flip > 0 ? Math.PI * 1.05 : Math.PI * 1.55, flip > 0 ? Math.PI * 1.5 : Math.PI * 1.98);
    ctx.stroke();
  };
  if (!mapShot) { cluster(-46, 716, 1, 201); cluster(1326, 716, -1, 301); }
  else cluster(1336, 726, -1, 301);
  // drifting atmosphere motes catching the light
  for (let i = 0; i < 34; i++) {
    const mx = hash2(i, 401) * VIEW_W, my = 120 + hash2(i, 403) * 520;
    ctx.fillStyle = i % 3 ? 'rgba(255,224,170,0.30)' : 'rgba(220,240,248,0.30)';
    ctx.beginPath(); ctx.arc(mx, my, 1.6 + hash2(i, 405) * 2.6, 0, 6.29); ctx.fill();
  }
  // diagonal light shaft from the low sun
  ctx.save();
  ctx.translate(430, 190); ctx.rotate(0.62);
  const shaft = ctx.createLinearGradient(-190, 0, 190, 0);
  shaft.addColorStop(0, 'rgba(255,214,150,0)'); shaft.addColorStop(0.5, 'rgba(255,214,150,0.13)');
  shaft.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = shaft; ctx.fillRect(-190, 0, 380, 900);
  ctx.restore();
  // warm top / teal bottom grade
  const grade = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grade.addColorStop(0, 'rgba(255,190,120,0.13)'); grade.addColorStop(0.45, 'rgba(0,0,0,0)');
  grade.addColorStop(1, 'rgba(6,34,40,0.32)');
  ctx.fillStyle = grade; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawListPanel(ctx, state, title, lines) {
  panel(ctx, 340, 110, 600, 500, 0.94);
  text(ctx, title, 640, 152, 30, GOLD, 'center', 900);
  lines.slice(0, 13).forEach((line, i) => text(ctx, line, 384, 200 + i * 34, 20, i % 2 ? '#cbd5e1' : '#fff'));
}
export function render(ctx, state) {
  const cam = {
    x: state.camera.x + (state.shake ? (hash2(Math.floor(state.time * 30), 1) - 0.5) * state.shake / TILE : 0),
    y: state.camera.y,
  };
  drawGround(ctx, state, cam);
  drawBackdrop(ctx, state);
  // horizon haze where ground meets the ranges
  const hz = ctx.createLinearGradient(0, 196, 0, 300);
  hz.addColorStop(0, 'rgba(227,184,126,0.30)'); hz.addColorStop(1, 'rgba(227,184,126,0)');
  ctx.fillStyle = hz; ctx.fillRect(0, 196, VIEW_W, 104);
  drawEntities(ctx, state, cam);
  // crest foam + boundary burst in front of entities: the wave visibly
  // washes over the hero/companions instead of hiding behind them
  if (state.groundMode && state.groundMode.type === 'wave') {
    const m = state.groundMode;
    for (let y = 14; y < VIEW_H; y += 26) {
      const xx = waveFrontX(m, y, state.time);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(xx + 10, y, 3.6, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(255,236,190,0.5)';
      ctx.beginPath(); ctx.arc(xx - 11, y + 13, 2.8, 0, 6.29); ctx.fill();
    }
  }
  // weather foreground layer
  for (const s of weatherSpecks(state.season, state.time, VIEW_W, VIEW_H)) {
    ctx.globalAlpha = s.a; ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // day/night tint
  const night = Math.max(0, state.dayPhase - 0.62) * 0.9;
  if (night > 0) { ctx.fillStyle = `rgba(12,18,48,${night})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
  if (state.shot) drawForeground(ctx, state);
  const vg = ctx.createRadialGradient(640, 350, 330, 640, 350, 820);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(5,18,24,0.60)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (state.bigText) {
    const by = state.bigTextY || 150;
    ctx.font = "900 46px system-ui, 'Segoe UI', sans-serif";
    const bw = ctx.measureText(state.bigText).width + 56;
    panel(ctx, 700 - bw / 2, by - 34, bw, 68, 0.55);
    text(ctx, state.bigText, 700, by + 2, 46, '#fff3d8', 'center', 900);
  }
  if (!state.mapOpen) drawHUD(ctx, state);
  if (state.mapOpen) drawMapPanel(ctx, state);
  if (state.journalOpen) {
    const lines = state.world.quests.filter(q => q.state !== 'available').slice(0, 13)
      .map(q => `${q.state === 'complete' ? '✓' : '›'} ${q.title}  ${q.progress}/${q.need}`);
    drawListPanel(ctx, state, 'JOURNAL', lines.length ? lines : ['No quests yet — talk to a townsperson (E).']);
  }
  if (state.inventoryOpen) {
    const lines = state.inventory.slice(0, 13).map(i => `${i.name} · ${i.rarity} · power ${i.power}`);
    drawListPanel(ctx, state, `INVENTORY · ${state.gold} gold`, lines);
  }
  if (state.shopOpen) {
    const lines = state.world.items.slice(0, 13).map(i => `${i.name} — ${i.price} gold`);
    drawListPanel(ctx, state, 'SHOP (E to buy best affordable)', lines);
  }
}

// Renderer: oblique 2.5D canvas. Close camera (hero ~110px), extruded houses
// and trees, Y-sorted entities, season wave transforming the frame mid-sweep,
// frontend-craft HUD (one gold accent, thin borders, soft shadows).
import { PALETTE, SEASON_LABEL, COURTS } from './config.js';
import { tileAt, propAt, isRoad } from './worldgen.js';
import { regionAt, courtStandings, hash2 } from './data.js';
import { weatherSpecks } from './juice.js';
import { trackedQuest, questCounts } from './quests.js';

export const VIEW_W = 1280, VIEW_H = 720, TILE = 64;
const GOLD = '#ffd23f';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  ctx.fillStyle = `rgba(15,23,42,${alpha})`; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; rr(ctx, x, y, w, h, 14); ctx.stroke();
  ctx.restore();
}
function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = 'rgba(10,15,30,0.75)';
  ctx.strokeText(str, x, y); ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function shadow(ctx, x, y, rx, ry) {
  // soft two-layer contact shadow, offset down-right like low sun
  ctx.fillStyle = 'rgba(10,20,35,0.13)';
  ctx.beginPath(); ctx.ellipse(x + rx * 0.18, y + 3, rx * 1.22, ry * 1.35, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(10,20,35,0.30)';
  ctx.beginPath(); ctx.ellipse(x + rx * 0.08, y + 1, rx, ry, 0, 0, 6.29); ctx.fill();
}

export function seasonAtScreen(state, sx, sy, wx, wy) {
  const m = state.groundMode;
  if (m) {
    if (m.type === 'wave' || m.type === 'split') return sx < m.x ? m.left : m.right;
    if (m.type === 'quadrants') return sy < 360 ? (sx < 640 ? 'winter' : 'spring') : (sx < 640 ? 'autumn' : 'summer');
  }
  return regionAt(state.world.regions, wx, wy).season;
}

function waveFrontX(m, y, t) { return m.x + Math.sin(y / 46 + t * 2) * 16; }

function groundDetail(ctx, season, sx, sy, tx, ty, seed) {
  // deterministic per-tile scatter: tufts, flowers, snow sparkle, leaf
  // litter, ember specks — ground is never one flat colour (kart v1 lesson)
  for (let i = 0; i < 7; i++) {
    const hx = hash2(tx * 7 + i, ty * 13 + i, seed), hy = hash2(ty * 11 + i, tx * 5 + i, seed);
    const px = sx + 6 + hx * 52, py = sy + 8 + hy * 50;
    if (season === 'spring' || season === 'summer') {
      // grass tuft: 3 blades
      ctx.strokeStyle = season === 'spring' ? 'rgba(34,110,44,0.55)' : 'rgba(46,120,30,0.55)';
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let b = -1; b <= 1; b++) {
        ctx.beginPath(); ctx.moveTo(px + b * 3, py);
        ctx.quadraticCurveTo(px + b * 4, py - 7, px + b * 6, py - 11 - hx * 5); ctx.stroke();
      }
      if (i % 3 === 0) { // flower head with pale centre
        ctx.fillStyle = season === 'spring' ? (i % 2 ? '#ff8fc0' : '#ffffff') : '#ffe45e';
        for (let pet = 0; pet < 5; pet++) {
          const a = pet / 5 * 6.28;
          ctx.beginPath(); ctx.arc(px + Math.cos(a) * 3, py - 12 + Math.sin(a) * 3, 2.4, 0, 6.29); ctx.fill();
        }
        ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.arc(px, py - 12, 2.2, 0, 6.29); ctx.fill();
      }
      if (season === 'summer' && i % 4 === 1) { // ember / pollen specks drifting in heat
        ctx.fillStyle = 'rgba(255,190,60,0.85)';
        ctx.beginPath(); ctx.arc(px, py - 18 - hy * 14, 2.1, 0, 6.29); ctx.fill();
      }
    } else if (season === 'autumn') {
      // leaf litter: layered fallen leaves + twig
      const cols = ['#e85d1f', '#ffb347', '#b23a12', '#d97b06'];
      ctx.fillStyle = cols[i % 4]; ctx.globalAlpha = 0.75;
      ctx.beginPath(); ctx.ellipse(px, py, 5.5, 3, hx * 6.28, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
      if (i % 3 === 0) { ctx.strokeStyle = 'rgba(90,50,20,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px - 7, py + 4); ctx.lineTo(px + 8, py + 1); ctx.stroke(); }
      if (i % 4 === 2) { ctx.fillStyle = 'rgba(255,150,50,0.9)'; // ember speck
        ctx.beginPath(); ctx.arc(px, py - 14 - hy * 16, 2, 0, 6.29); ctx.fill(); }
    } else { // winter: drift shading + snow sparkle crosses
      ctx.fillStyle = 'rgba(170,205,230,0.35)';
      ctx.beginPath(); ctx.ellipse(px, py + 3, 11, 3.6, 0, 0, 6.29); ctx.fill();
      if (i % 2 === 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
        const r = 3.4 + hx * 2.4;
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
      ctx.globalAlpha = 0.34; ctx.fillStyle = pal.ground2;
      ctx.fillRect(sx - 1, sy - 1, TILE + 2, TILE + 2); ctx.globalAlpha = 1;
    }
    // painterly patches (2 per tile, offset by hash)
    for (let k = 0; k < 2; k++) {
      const hk = hash2(tx + k * 31, ty - k * 17, state.seed);
      ctx.fillStyle = hk > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
      ctx.beginPath();
      ctx.ellipse(sx + 12 + hk * 40, sy + 14 + hash2(ty + k, tx) * 36, 19, 8.5, hk * 3, 0, 6.29);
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
  if (state.shot) drawDirtPath(ctx, state);
  // staged lake / river ellipse with cracking ice on the winter side
  if (state.lake) {
    const L = state.lake;
    const lx = (L.x - cam.x) * TILE + 640, ly = (L.y - cam.y) * TILE + 360;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(lx, ly, L.rx, L.ry, 0, 0, 6.29); ctx.clip();
    ctx.fillStyle = '#bfe9f7'; ctx.fillRect(lx - L.rx, ly - L.ry, L.rx, L.ry * 2);          // frozen left
    const grad = ctx.createLinearGradient(lx, 0, lx + L.rx, 0);
    grad.addColorStop(0, '#7fd8ef'); grad.addColorStop(1, '#1593c4');
    ctx.fillStyle = grad; ctx.fillRect(lx, ly - L.ry, L.rx, L.ry * 2);                      // thawed right
    // branching ice cracks (dark core + white highlight) from the wave line
    for (let i = 0; i < 11; i++) {
      const yStart = ly - L.ry + i * L.ry / 5;
      const xEnd = lx - 70 - hash2(i, 4) * 220, yEnd = yStart + (hash2(i, 8) - 0.5) * 52;
      const mx = (lx + xEnd) / 2, my = (yStart + yEnd) / 2 + (hash2(i, 9) - 0.5) * 26;
      for (const [col, w, off] of [['rgba(70,140,180,0.75)', 3.4, 2], ['rgba(255,255,255,0.95)', 2.2, 0]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(lx, yStart + off); ctx.lineTo(mx, my + off); ctx.lineTo(xEnd, yEnd + off); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx, my + off); ctx.lineTo(mx - 34, my - 22 + off); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mx, my + off); ctx.lineTo(mx - 26, my + 26 + off); ctx.stroke();
      }
    }
    // thawed-side ripple arcs + sparkle
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 14; i++) {
      const rx2 = lx + 46 + hash2(i, 21) * (L.rx - 90), ry2 = ly - L.ry + 16 + hash2(i, 23) * (L.ry * 2 - 32);
      ctx.beginPath(); ctx.ellipse(rx2, ry2, 22 + hash2(i, 25) * 22, 5, 0, 0.2, 2.9); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      ctx.arc(lx + 20 + hash2(i, 27) * (L.rx - 40), ly - L.ry + hash2(i, 29) * L.ry * 2, 1.8, 0, 6.29);
      ctx.fill();
    }
    // foam scallops where the wave meets the water
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let y = ly - L.ry + 8; y < ly + L.ry; y += 17) {
      ctx.beginPath(); ctx.arc(lx + Math.sin(y / 30) * 7, y, 6.5, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(lx + 11 + Math.sin(y / 30 + 1) * 6, y + 8, 4.2, 0, 6.29); ctx.fill();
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
  const grad = ctx.createLinearGradient(m.x - 110, 0, m.x + 110, 0);
  grad.addColorStop(0, 'rgba(255,210,63,0)'); grad.addColorStop(0.5, 'rgba(255,210,63,0.6)'); grad.addColorStop(1, 'rgba(255,210,63,0)');
  ctx.fillStyle = grad; ctx.fillRect(m.x - 110, 0, 220, VIEW_H);
  // three crest strokes: wide soft glow, gold body, white-hot core
  for (const [col, w] of [['rgba(255,183,3,0.4)', 17], ['rgba(255,210,63,0.85)', 8], ['#fff8d6', 3.6]]) {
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
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(xx + 7, y, 5.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,243,176,0.9)';
    ctx.beginPath(); ctx.arc(xx - 8, y + 10, 4, 0, 6.29); ctx.fill();
  }
  // sweep chevrons: the front is visibly travelling
  ctx.fillStyle = 'rgba(255,248,214,0.95)';
  for (let y = 56; y < VIEW_H; y += 118) {
    const xx = waveFrontX(m, y, state.time);
    ctx.beginPath();
    ctx.moveTo(xx - 4, y - 15); ctx.lineTo(xx + 17, y); ctx.lineTo(xx - 4, y + 15);
    ctx.lineTo(xx + 3, y); ctx.closePath(); ctx.fill();
  }
  drawWaveParticles(ctx, state, m);
}

function drawWaveParticles(ctx, state, m) {
  // boundary burst: outgoing season sheds, incoming season blooms —
  // petals/snow/embers/leaves depending on the two seasons meeting
  const shed = { winter: '#eaf7ff', spring: '#ff9ec4', summer: '#ffe45e', autumn: '#ff9a3c' };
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

function drawTree(ctx, x, y, s, season) {
  const pal = PALETTE[season];
  shadow(ctx, x, y, 34 * s, 10 * s);
  // trunk: tapered, shaded right side, bark lines, root flare
  ctx.fillStyle = '#7a5236';
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, y); ctx.quadraticCurveTo(x - 5 * s, y - 30 * s, x - 3.4 * s, y - 50 * s);
  ctx.lineTo(x + 3.4 * s, y - 50 * s); ctx.quadraticCurveTo(x + 5 * s, y - 30 * s, x + 9 * s, y);
  ctx.quadraticCurveTo(x, y + 4 * s, x - 9 * s, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(40,22,10,0.38)';
  ctx.beginPath();
  ctx.moveTo(x + 1 * s, y); ctx.quadraticCurveTo(x + 4 * s, y - 28 * s, x + 3.4 * s, y - 50 * s);
  ctx.lineTo(x + 3.4 * s, y - 50 * s); ctx.quadraticCurveTo(x + 5 * s, y - 30 * s, x + 9 * s, y);
  ctx.quadraticCurveTo(x + 4 * s, y + 3 * s, x + 1 * s, y); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(50,30,14,0.55)'; ctx.lineWidth = 1.8 * s; ctx.lineCap = 'round';
  for (const dx of [-4, 0, 4]) {
    ctx.beginPath(); ctx.moveTo(x + dx * s, y - 4 * s);
    ctx.quadraticCurveTo(x + (dx + 1) * s, y - 26 * s, x + dx * 0.6 * s, y - 46 * s); ctx.stroke();
  }
  // branches into canopy
  ctx.strokeStyle = '#5d3d24'; ctx.lineWidth = 5 * s;
  ctx.beginPath(); ctx.moveTo(x, y - 44 * s); ctx.lineTo(x - 24 * s, y - 66 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 46 * s); ctx.lineTo(x + 24 * s, y - 68 * s); ctx.stroke();
  // canopy: dark underside first, mid blobs, sunlit highlight caps top-left
  const blobs = [[0, -80, 39], [-29, -59, 28], [29, -59, 28], [0, -107, 27], [-16, -92, 24], [17, -93, 23]];
  blobs.forEach(([dx, dy, r]) => {
    ctx.fillStyle = 'rgba(18,42,26,0.34)';
    ctx.beginPath(); ctx.arc(x + dx * s + 3 * s, y + dy * s + 7 * s, r * s, 0, 6.29); ctx.fill();
  });
  blobs.forEach(([dx, dy, r], i) => {
    ctx.fillStyle = i % 2 ? pal.tree2 : pal.tree;
    ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, 6.29); ctx.fill();
  });
  blobs.forEach(([dx, dy, r], i) => {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.30)';
    ctx.beginPath(); ctx.ellipse(x + (dx - r * 0.34) * s, y + (dy - r * 0.42) * s, r * 0.52 * s, r * 0.34 * s, -0.5, 0, 6.29); ctx.fill();
  });
  // scalloped leaf-cluster speckle
  for (let i = 0; i < 16; i++) {
    const a = hash2(i, Math.floor(x)) * 6.28, r = (10 + hash2(i, 9) * 38) * s;
    ctx.fillStyle = i % 3 ? 'rgba(0,0,0,0.10)' : pal.accent;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y - 78 * s + Math.sin(a) * r * 0.82, (i % 3 ? 5 : 3.6) * s, 0, 6.29);
    ctx.fill();
  }
  ctx.fillStyle = pal.accent;
  for (let i = 0; i < 9; i++) {
    const a = hash2(i + 40, Math.floor(x)) * 6.28, r = (14 + hash2(i, 9) * 30) * s;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y - 74 * s + Math.sin(a) * r * 0.8, 3.6 * s, 0, 6.29); ctx.fill();
  }
  if (season === 'winter') {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(x, y - 122 * s, 23 * s, 8.5 * s, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x - 28 * s, y - 80 * s, 16 * s, 6 * s, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 28 * s, y - 80 * s, 16 * s, 6 * s, 0, 0, 6.29); ctx.fill();
  }
  if (season === 'autumn') { // fallen leaves at base
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 ? '#e85d1f' : '#ffb347'; ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.ellipse(x + (hash2(i, Math.floor(y)) - 0.5) * 74 * s, y + 3 + hash2(i, 3) * 7, 5 * s, 2.8 * s, i, 0, 6.29);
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
  wall.addColorStop(0, season === 'winter' ? '#f2f7fb' : '#f8ead0');
  wall.addColorStop(0.62, season === 'winter' ? '#dde8f1' : '#eed9b4');
  wall.addColorStop(1, season === 'winter' ? '#bccfde' : '#d9bd8d');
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
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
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
  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  ctx.beginPath(); ctx.moveTo(x - w * 0.64, eaveY); ctx.lineTo(x, ridgeY); ctx.lineTo(x, eaveY); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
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
  ctx.fillStyle = 'rgba(255,210,63,0.20)';
  ctx.beginPath(); ctx.ellipse(x, y - 4, 86, 18, 0, 0, 6.29); ctx.fill();
}
export function drawYearwheel(ctx, x, y, r, rot) {
  const cols = ['#ff7fb0', '#ffb703', '#f06423', '#7fd4ff'];
  ctx.save();
  ctx.shadowColor = 'rgba(255,210,63,0.9)'; ctx.shadowBlur = 26;
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = cols[i]; ctx.lineWidth = r * 0.34;
    ctx.beginPath(); ctx.arc(x, y, r, rot + i * Math.PI / 2 + 0.10, rot + (i + 1) * Math.PI / 2 - 0.10); ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r * 1.18, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.82, 0, 6.29); ctx.stroke();
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x, y, r * 0.20, 0, 6.29); ctx.fill();
  ctx.restore();
}
// Person ~110px at scale 1: cloak, head, hair, weapon, readable silhouette.
export function drawPerson(ctx, x, y, s, cloak, opts = {}) {
  const bob = Math.sin((opts.phase || 0) * 2.2) * 3 * s;
  shadow(ctx, x, y, 32 * s, 10 * s);
  if (opts.glow) { // hero aura: warm radial glow + gold ground ring
    const g = ctx.createRadialGradient(x, y - 72 * s, 8, x, y - 72 * s, 104 * s);
    g.addColorStop(0, 'rgba(255,226,130,0.5)'); g.addColorStop(0.55, 'rgba(255,210,63,0.18)'); g.addColorStop(1, 'rgba(255,210,63,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 72 * s, 104 * s, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,63,0.85)'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(x, y + 2, 42 * s, 12 * s, 0, 0, 6.29); ctx.stroke();
  }
  ctx.save(); ctx.translate(x, y + bob); ctx.scale((opts.facing || 1) * s, s);
  if (opts.halo) drawYearwheel(ctx, 0, -168, 52, opts.time || 0);
  // cloak body
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-24, 0); ctx.quadraticCurveTo(-30, -58, -13, -82);
  ctx.lineTo(13, -82); ctx.quadraticCurveTo(30, -58, 24, 0);
  ctx.quadraticCurveTo(0, 8, -24, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.moveTo(-13, -82); ctx.lineTo(0, -82); ctx.lineTo(-4, 0); ctx.lineTo(-24, 0); ctx.quadraticCurveTo(-30, -58, -13, -82); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.20)'; // shaded right fold
  ctx.beginPath(); ctx.moveTo(6, -82); ctx.lineTo(13, -82); ctx.quadraticCurveTo(30, -58, 24, 0); ctx.lineTo(10, 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2.4; // cloth fold lines
  for (const fx of [-15, -6, 14]) {
    ctx.beginPath(); ctx.moveTo(fx, -40); ctx.quadraticCurveTo(fx + 2, -18, fx + (fx < 0 ? -3 : 3), -2); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(12,18,34,0.55)'; ctx.lineWidth = opts.glow ? 4 : 3; // silhouette outline
  ctx.beginPath();
  ctx.moveTo(-24, 0); ctx.quadraticCurveTo(-30, -58, -13, -82);
  ctx.lineTo(13, -82); ctx.quadraticCurveTo(30, -58, 24, 0);
  ctx.quadraticCurveTo(0, 8, -24, 0); ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4; // hem trim
  ctx.beginPath(); ctx.moveTo(-23, -3); ctx.quadraticCurveTo(0, 5, 23, -3); ctx.stroke();
  ctx.fillStyle = GOLD; ctx.fillRect(-14, -46, 28, 7); // belt
  ctx.strokeStyle = 'rgba(255,210,63,0.9)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-12, -80); ctx.lineTo(0, -62); ctx.lineTo(12, -80); ctx.stroke(); // collar trim
  // arms + weapon
  const swing = opts.attack ? -1.9 : 0.45;
  ctx.strokeStyle = cloak; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(14, -74); ctx.lineTo(30, -52 + (opts.attack ? -22 : 0)); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-14, -74); ctx.lineTo(-28, -50); ctx.stroke();
  if (opts.weapon !== 'none') {
    ctx.save(); ctx.translate(30, -52 + (opts.attack ? -22 : 0)); ctx.rotate(swing);
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(52, -8); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(2, -11); ctx.lineTo(2, 9); ctx.stroke();
    ctx.restore();
    if (opts.attack) { // slash arc
      ctx.strokeStyle = 'rgba(255,243,176,0.55)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(16, -66, 62, -1.7, 0.5); ctx.stroke();
    }
  }
  if (opts.staff) {
    ctx.strokeStyle = '#6b4630'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-28, -8); ctx.lineTo(-34, -116); ctx.stroke();
    ctx.fillStyle = opts.staff; ctx.beginPath(); ctx.arc(-34, -124, 11, 0, 6.29); ctx.fill();
  }
  // head + hair + circlet
  ctx.fillStyle = opts.skin || '#f2c79b';
  ctx.beginPath(); ctx.arc(0, -98, 17, 0, 6.29); ctx.fill();
  ctx.fillStyle = opts.hair || '#3a2a1c';
  ctx.beginPath(); ctx.arc(0, -104, 17.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(-17, -106, 7, 26); ctx.fillRect(10, -106, 7, 26);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, -104, 16, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.fillStyle = '#26303c';
  ctx.beginPath(); ctx.arc(6, -97, 2.4, 0, 6.29); ctx.fill();
  ctx.restore();
  if (opts.name) text(ctx, opts.name, x, y - 138 * s + bob, 18, '#fff', 'center');
}
function drawCreature(ctx, c, x, y, t) {
  const s = c.size || 1;
  shadow(ctx, x, y, 34 * s, 10 * s);
  const cols = { spring: '#c2437c', summer: '#d97b06', autumn: '#a83a12', winter: '#2b7fb8' };
  const col = c.hitFlash > 0 ? '#ffffff' : cols[c.season];
  ctx.save(); ctx.translate(x, y + Math.sin(t * 4 + c.phase) * 3);
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.ellipse(0, -30 * s, 38 * s, 26 * s, 0, 0, 6.29); ctx.fill(); // body
  ctx.beginPath(); ctx.arc(36 * s, -52 * s, 19 * s, 0, 6.29); ctx.fill();          // head
  ctx.beginPath(); // ears / horns
  ctx.moveTo(24 * s, -66 * s); ctx.lineTo(18 * s, -92 * s); ctx.lineTo(34 * s, -70 * s);
  ctx.moveTo(44 * s, -68 * s); ctx.lineTo(50 * s, -94 * s); ctx.lineTo(54 * s, -64 * s); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 9 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-36 * s, -38 * s); ctx.quadraticCurveTo(-62 * s, -58 * s, -56 * s, -84 * s); ctx.stroke(); // tail
  ctx.lineWidth = 10 * s;
  for (const lx of [-24, -8, 16, 30]) { ctx.beginPath(); ctx.moveTo(lx * s, -14 * s); ctx.lineTo(lx * s, 0); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(-6 * s, -44 * s, 24 * s, 12 * s, -0.3, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; // shaded belly + back stripe
  ctx.beginPath(); ctx.ellipse(2 * s, -16 * s, 30 * s, 11 * s, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 6 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-30 * s, -50 * s); ctx.quadraticCurveTo(0, -60 * s, 28 * s, -50 * s); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.4)'; // flank spots
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc((-22 + i * 13) * s, (-34 + (i % 2) * 9) * s, 3.6 * s, 0, 6.29);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(12,18,34,0.35)'; ctx.lineWidth = 2.6 * s; // body outline
  ctx.beginPath(); ctx.ellipse(0, -30 * s, 38 * s, 26 * s, 0, 0, 6.29); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(42 * s, -56 * s, 5 * s, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#16202c'; ctx.beginPath(); ctx.arc(44 * s, -56 * s, 2.6 * s, 0, 6.29); ctx.fill();
  ctx.restore();
  if (c.maxHp) { // hp pip
    ctx.fillStyle = 'rgba(10,15,30,0.7)'; rr(ctx, x - 30, y - 104 * s, 60, 8, 4); ctx.fill();
    ctx.fillStyle = '#7be382'; rr(ctx, x - 28, y - 102 * s, 56 * Math.max(0, c.hp / c.maxHp), 4, 2); ctx.fill();
  }
}
function drawBoss(ctx, boss, x, y, t) {
  // Frost Warden: ice golem ~360px, armour cracking in forced summer heat.
  shadow(ctx, x, y, 130, 26);
  ctx.save(); ctx.translate(x, y);
  const ice = '#bfe9f7', deep = '#4aa8d8', dark = '#1f6f9e';
  ctx.fillStyle = deep; // legs
  ctx.beginPath(); ctx.moveTo(-78, 0); ctx.lineTo(-52, -150); ctx.lineTo(-14, -150); ctx.lineTo(-22, 0); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(78, 0); ctx.lineTo(52, -150); ctx.lineTo(14, -150); ctx.lineTo(22, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = ice; // torso slabs
  ctx.beginPath(); ctx.moveTo(-96, -140); ctx.lineTo(-74, -300); ctx.lineTo(74, -300); ctx.lineTo(96, -140); ctx.lineTo(40, -118); ctx.lineTo(-40, -118); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.moveTo(-74, -300); ctx.lineTo(0, -300); ctx.lineTo(-16, -130); ctx.lineTo(-96, -140); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e6f7ff'; // shoulder ice spikes
  for (const dir of [-1, 1]) for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(dir * (58 + i * 16), -296);
    ctx.lineTo(dir * (74 + i * 18), -352 - i * 14);
    ctx.lineTo(dir * (92 + i * 14), -292);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(31,111,158,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-88, -208); ctx.lineTo(88, -196); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-80, -158); ctx.lineTo(84, -166); ctx.stroke();
  // arms: one raised to slam
  ctx.fillStyle = deep;
  ctx.save(); ctx.translate(-88, -286); ctx.rotate(0.85 + Math.sin(t * 1.4) * 0.08);
  ctx.fillRect(-19, 0, 38, 158); ctx.fillStyle = ice; ctx.beginPath(); ctx.arc(0, 170, 34, 0, 6.29); ctx.fill(); ctx.restore();
  ctx.fillStyle = deep;
  ctx.save(); ctx.translate(88, -286); ctx.rotate(-2.35);
  ctx.fillRect(-19, 0, 38, 158); ctx.fillStyle = ice; ctx.beginPath(); ctx.arc(0, 170, 36, 0, 6.29); ctx.fill(); ctx.restore();
  // head + crown spikes
  ctx.fillStyle = ice;
  ctx.beginPath(); ctx.moveTo(-44, -300); ctx.lineTo(-36, -372); ctx.lineTo(36, -372); ctx.lineTo(44, -300); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e6f7ff';
  for (const [dx, h] of [[-38, 74], [-14, 104], [12, 92], [36, 66]]) {
    ctx.beginPath(); ctx.moveTo(dx - 11, -366); ctx.lineTo(dx, -366 - h); ctx.lineTo(dx + 11, -366); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#0b3550';
  ctx.beginPath(); ctx.ellipse(-18, -338, 9, 6, 0, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(18, -338, 9, 6, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7fd4ff';
  ctx.beginPath(); ctx.arc(-18, -338, 3.6, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(18, -338, 3.6, 0, 6.29); ctx.fill();
  // glowing core + melt cracks (summer breaking frost armour)
  ctx.shadowColor = '#ffb703'; ctx.shadowBlur = 34;
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, -222, 27, 0, 6.29); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#f06423'; ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 26, -222 + Math.sin(a) * 26);
    ctx.lineTo(Math.cos(a) * (66 + hash2(i, 6) * 40), -222 + Math.sin(a) * (56 + hash2(i, 2) * 44)); ctx.stroke();
  }
  // branching ice cracks across torso/head/legs: dark core + white lip
  const cracks = [
    [[-70, -292], [-34, -244], [-54, -184], [-30, -140]],
    [[66, -284], [36, -228], [60, -170], [40, -132]],
    [[-88, -210], [-46, -196], [-8, -206]],
    [[84, -196], [44, -184], [10, -196]],
    [[-30, -368], [-12, -330], [-24, -304]],
    [[28, -366], [14, -332], [30, -306]],
    [[-56, -140], [-40, -84], [-52, -24]],
    [[54, -138], [40, -80], [54, -22]],
  ];
  for (const line of cracks) {
    for (const [col, w, off] of [['rgba(255,255,255,0.9)', 4.6, 2.4], [dark, 2.8, 0]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      line.forEach(([cx, cy], i) => i === 0 ? ctx.moveTo(cx + off, cy) : ctx.lineTo(cx + off, cy));
      ctx.stroke();
    }
    // branch spurs off the middle joint
    const [mx, my] = line[1];
    ctx.strokeStyle = dark; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - 26, my + 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + 24, my + 22); ctx.stroke();
  }
  // melt drips running off the armour
  ctx.fillStyle = 'rgba(127,212,255,0.9)';
  for (let i = 0; i < 9; i++) {
    const dx = -76 + i * 19, dy = -150 - hash2(i, 83) * 60;
    ctx.beginPath(); ctx.ellipse(dx, dy, 3.4, 8 + hash2(i, 85) * 9, 0, 0, 6.29); ctx.fill();
  }
  // flying ice shards around the body + steam where summer hits frost
  for (let i = 0; i < 26; i++) {
    const a = hash2(i, 87) * 6.28, d = 108 + hash2(i, 89) * 96;
    const sx2 = Math.cos(a) * d, sy2 = -216 + Math.sin(a) * d * 0.92;
    const r = 6 + hash2(i, 91) * 11;
    ctx.fillStyle = i % 2 ? 'rgba(230,247,255,0.95)' : 'rgba(127,212,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(sx2, sy2 - r); ctx.lineTo(sx2 + r * 0.62, sy2 + r * 0.7); ctx.lineTo(sx2 - r * 0.62, sy2 + r * 0.7);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(-84 + hash2(i, 93) * 168, -316 - hash2(i, 95) * 44, 11 + hash2(i, 97) * 12, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
  // fractured frozen ground + fallen shards at the feet
  ctx.strokeStyle = 'rgba(230,247,255,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28 + 0.3;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 44, y - 4 + Math.sin(a) * 9);
    ctx.lineTo(x + Math.cos(a) * (118 + hash2(i, 99) * 60), y - 2 + Math.sin(a) * 22);
    ctx.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const sx2 = x + (hash2(i, 101) - 0.5) * 320, sy2 = y + 2 + hash2(i, 103) * 16;
    const r = 5 + hash2(i, 105) * 9;
    ctx.fillStyle = i % 2 ? '#e6f7ff' : '#9fd8f2';
    ctx.beginPath();
    ctx.moveTo(sx2, sy2 - r); ctx.lineTo(sx2 + r * 0.7, sy2); ctx.lineTo(sx2 - r * 0.7, sy2);
    ctx.closePath(); ctx.fill();
  }
}
function drawDragon(ctx, x, y, t) {
  // Year Dragon coiled around the broken calendar throne, all four seasons.
  shadow(ctx, x, y, 210, 34);
  ctx.save(); ctx.translate(x, y);
  // throne
  ctx.fillStyle = '#8b97a5'; ctx.fillRect(-58, -210, 116, 210);
  ctx.fillStyle = '#6d7a88'; ctx.fillRect(-74, -238, 148, 34);
  drawYearwheel(ctx, 0, -292, 56, t * 0.5);
  const cols = ['#2e8b6a', '#3f9e4d', '#2e7d5b', '#357a4a'];
  // coiled body: stacked arcs, season bands painted below
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = cols[i]; ctx.lineWidth = 38; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(0, -34 - i * 30, 188 - i * 26, 52 - i * 6, 0, Math.PI * 0.06, Math.PI * 1.02); ctx.stroke();
  }
  // scale arcs along each coil + season-band ticks
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = 'rgba(14,60,34,0.5)'; ctx.lineWidth = 3;
    for (let k = 0; k < 13; k++) {
      const a = Math.PI * (0.10 + k * 0.072);
      const cx = Math.cos(a) * (188 - i * 26), cy = -34 - i * 30 - Math.sin(a) * (52 - i * 6);
      ctx.beginPath(); ctx.arc(cx, cy + 8, 13, 0.25, 2.9); ctx.stroke();
    }
    ctx.strokeStyle = ['#ff7fb0', '#ffb703', '#f06423', '#7fd4ff'][i]; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(0, -34 - i * 30, 188 - i * 26, 52 - i * 6, 0, Math.PI * 0.80, Math.PI * 0.97); ctx.stroke();
  }
  // neck + head rising right
  ctx.strokeStyle = '#3f9e4d'; ctx.lineWidth = 46;
  ctx.beginPath(); ctx.moveTo(120, -90); ctx.quadraticCurveTo(196, -190, 168, -300); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(108, -96); ctx.quadraticCurveTo(178, -190, 154, -292); ctx.stroke();
  // belly plates + dorsal spikes along the neck
  ctx.strokeStyle = 'rgba(240,230,190,0.55)'; ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) {
    const f = i / 7, nx = 122 + Math.sin(f * 2.4) * 40 + f * 34, ny = -104 - f * 186;
    ctx.beginPath(); ctx.arc(nx - 4, ny, 13, 0.5, 2.4); ctx.stroke();
  }
  ctx.fillStyle = GOLD;
  for (let i = 0; i < 6; i++) {
    const f = i / 6, nx = 138 + Math.sin(f * 2.4) * 38 + f * 30, ny = -118 - f * 172;
    ctx.beginPath();
    ctx.moveTo(nx, ny); ctx.lineTo(nx + 26, ny - 16); ctx.lineTo(nx + 8, ny + 14);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#3f9e4d';
  ctx.beginPath(); ctx.ellipse(160, -322, 58, 36, -0.35, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.moveTo(196, -306); ctx.lineTo(252, -282); ctx.lineTo(192, -272); ctx.closePath(); ctx.fill(); // snout
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(206 + i * 13, -290 + i * 3); ctx.lineTo(212 + i * 13, -272 + i * 3); ctx.lineTo(218 + i * 13, -290 + i * 3); ctx.fill(); }
  ctx.fillStyle = GOLD; // horns
  ctx.beginPath(); ctx.moveTo(122, -348); ctx.lineTo(88, -402); ctx.lineTo(142, -360); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(158, -356); ctx.lineTo(140, -416); ctx.lineTo(176, -362); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.20)'; // jaw shade
  ctx.beginPath(); ctx.ellipse(168, -300, 44, 15, -0.3, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(14,60,34,0.65)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; // brow ridge
  ctx.beginPath(); ctx.moveTo(138, -344); ctx.quadraticCurveTo(160, -354, 182, -342); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; // nostril smoke
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(248 + i * 14, -296 - i * 12, 6 + i * 4, 0, 6.29); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(158, -330, 11, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#16202c'; ctx.beginPath(); ctx.arc(162, -330, 5.5, 0, 6.29); ctx.fill();
  // wings spread: gradient membrane, finger bones, scallop shading
  for (const dir of [-1, 1]) {
    const wg = ctx.createLinearGradient(dir * 40, -300, dir * 260, -130);
    if (dir < 0) { wg.addColorStop(0, 'rgba(226,110,164,0.92)'); wg.addColorStop(1, 'rgba(140,36,86,0.88)'); }
    else { wg.addColorStop(0, 'rgba(96,178,226,0.92)'); wg.addColorStop(1, 'rgba(24,84,140,0.88)'); }
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(dir * 40, -180);
    ctx.quadraticCurveTo(dir * 190, -318, dir * 262, -292);
    ctx.quadraticCurveTo(dir * 205, -238, dir * 232, -186);
    ctx.quadraticCurveTo(dir * 180, -220, dir * 196, -150);
    ctx.quadraticCurveTo(dir * 110, -180, dir * 40, -128);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,45,0.45)'; ctx.lineWidth = 4; ctx.stroke();
    // finger bones radiating from the shoulder
    ctx.strokeStyle = 'rgba(20,30,45,0.5)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const [fx, fy] of [[262, -292], [232, -186], [196, -150]]) {
      ctx.beginPath(); ctx.moveTo(dir * 46, -176);
      ctx.quadraticCurveTo(dir * (fx * 0.62), (fy - 176) * 0.55 - 176, dir * fx, fy);
      ctx.stroke();
    }
    // membrane highlight sheen
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath();
    ctx.moveTo(dir * 60, -196);
    ctx.quadraticCurveTo(dir * 170, -290, dir * 238, -282);
    ctx.quadraticCurveTo(dir * 160, -238, dir * 84, -168);
    ctx.closePath(); ctx.fill();
    // claw at wingtip
    ctx.fillStyle = '#f2e6c8';
    ctx.beginPath();
    ctx.moveTo(dir * 256, -296); ctx.lineTo(dir * 284, -312); ctx.lineTo(dir * 264, -282);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawCaravan(ctx, x, y, s, season) {
  shadow(ctx, x, y, 86 * s, 14 * s);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-64, -52, 118, 40);
  ctx.strokeStyle = 'rgba(50,30,12,0.5)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-64, -42 + i * 10); ctx.lineTo(54, -42 + i * 10); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(-64, -52, 118, 8);
  ctx.fillStyle = PALETTE[season].roof; // canopy
  ctx.beginPath(); ctx.moveTo(-70, -52); ctx.quadraticCurveTo(-6, -104, 60, -52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.moveTo(-70, -52); ctx.quadraticCurveTo(-6, -104, -6, -52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8b13c'; ctx.fillRect(-52, -46, 26, 24); ctx.fillRect(-18, -46, 26, 24); ctx.fillRect(16, -46, 26, 24);
  for (const wx of [-42, 34]) {
    ctx.fillStyle = '#4a3220'; ctx.beginPath(); ctx.arc(wx, -4, 19, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#c9a15e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(wx, -4, 12, 0, 6.29); ctx.stroke();
  }
  // stag pulling
  ctx.fillStyle = '#9a6a42';
  ctx.beginPath(); ctx.ellipse(104, -44, 42, 24, 0, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(146, -72, 17, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#9a6a42'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  for (const lx of [78, 96, 122, 136]) { ctx.beginPath(); ctx.moveTo(lx, -26); ctx.lineTo(lx, 0); ctx.stroke(); }
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(140, -86); ctx.lineTo(126, -122); ctx.moveTo(132, -104); ctx.lineTo(112, -112); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(152, -86); ctx.lineTo(158, -124); ctx.moveTo(156, -106); ctx.lineTo(176, -116); ctx.stroke();
  ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(54, -34); ctx.lineTo(76, -40); ctx.stroke();
  ctx.restore();
}
function drawThornwall(ctx, x, y, w, burning) {
  shadow(ctx, x, y + 4, w * 0.52, 15);
  if (burning) { // ember glow bed under the flames
    const g = ctx.createRadialGradient(x, y - 30, 10, x, y - 30, w * 0.55);
    g.addColorStop(0, 'rgba(255,140,40,0.34)'); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y - 30, w * 0.55, 74, 0, 0, 6.29); ctx.fill();
  }
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = '#2e2018'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const bx = -w / 2 + i * (w / 11);
    ctx.beginPath(); ctx.moveTo(bx, 0);
    ctx.quadraticCurveTo(bx + (hash2(i, 4) - 0.5) * 60, -70, bx + (hash2(i, 8) - 0.5) * 90, -118 - hash2(i, 2) * 50);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(bx, -44); ctx.lineTo(bx - 26, -72); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx, -66); ctx.lineTo(bx + 28, -96); ctx.stroke();
    ctx.lineWidth = 9;
  }
  if (burning) for (let i = 0; i < 16; i++) {
    const fx = -w / 2 + hash2(i, 13) * w, fh = 34 + hash2(i, 7) * 62;
    ctx.fillStyle = i % 2 ? 'rgba(240,100,35,0.92)' : 'rgba(255,183,3,0.92)';
    ctx.beginPath(); ctx.moveTo(fx - 13, -6); ctx.quadraticCurveTo(fx, -fh, fx + 13, -6); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawChestLoot(ctx, x, y, t) {
  shadow(ctx, x, y, 70, 14);
  ctx.save(); ctx.translate(x, y);
  ctx.shadowColor = 'rgba(255,210,63,0.95)'; ctx.shadowBlur = 42;
  ctx.fillStyle = 'rgba(255,226,110,0.5)';
  ctx.beginPath(); ctx.moveTo(-16, -44); ctx.lineTo(16, -44); ctx.lineTo(74, -190); ctx.lineTo(-74, -190); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#7a4a24'; rr(ctx, -52, -52, 104, 52, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(40,22,8,0.55)'; ctx.lineWidth = 2.6;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-52, -38 + i * 15); ctx.lineTo(52, -38 + i * 15); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(-52, -52, 104, 9);
  ctx.save(); ctx.translate(-52, -52); ctx.rotate(-0.62);
  ctx.fillStyle = '#96602f'; rr(ctx, 0, -34, 104, 34, 12); ctx.fill(); ctx.restore();
  ctx.fillStyle = GOLD; ctx.fillRect(-8, -58, 16, 30);
  for (let i = 0; i < 42; i++) { // coin explosion frozen mid-air
    const a = hash2(i, 19) * 6.28, r = 24 + hash2(i, 23) * 118;
    const cx = Math.cos(a) * r, cy = -58 - Math.abs(Math.sin(a)) * r * 0.95 - hash2(i, 5) * 40;
    ctx.fillStyle = i % 3 ? '#ffd23f' : '#fff3b0';
    ctx.beginPath(); ctx.arc(cx, cy, 5 + hash2(i, 11) * 5, 0, 6.29); ctx.fill();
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
      else if (p.kind === 'market') { // stall: awning + crates
        shadow(ctx, sx, sy, 74, 13);
        ctx.fillStyle = '#8a5a34'; ctx.fillRect(sx - 62, sy - 52, 124, 52);
        for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#fff' : PALETTE[p.season].roof; ctx.beginPath(); ctx.moveTo(sx - 72 + i * 24, sy - 52); ctx.lineTo(sx - 60 + i * 24, sy - 92); ctx.lineTo(sx - 48 + i * 24, sy - 52); ctx.closePath(); ctx.fill(); }
        ctx.fillStyle = '#e85d1f'; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(sx - 44 + i * 13, sy - 40, 7, 0, 6.29); ctx.fill(); }
        ctx.fillStyle = '#7be382'; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(sx - 44 + i * 13, sy - 20, 7, 0, 6.29); ctx.fill(); }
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
    drawables.push({ y: sy, fn: () => drawPerson(ctx, sx, sy, 0.92, comp.color, {
      phase: comp.phase + state.time, attack: comp.attacking, name: comp.name,
      staff: comp.court === 'winter' ? '#7fd4ff' : comp.court === 'spring' ? '#ff7fb0' : null,
      hair: ['#7a3a1c', '#e8b13c', '#2e2018', '#dfe9f2'][comp.id],
    })});
  });
  if (state.boss) {
    const [sx, sy] = toScreen(state.boss.x, state.boss.y + 2.4);
    drawables.push({ y: sy, fn: () => drawBoss(ctx, state.boss, sx, sy, state.time) });
  }
  if (state.dragon) {
    const [sx, sy] = toScreen(state.dragon.x, state.dragon.y + 2.6);
    drawables.push({ y: sy - 40, fn: () => drawDragon(ctx, sx, sy, state.time) });
  }
  // hero last-ish (Y-sort still applies vs boss/dragon feet)
  const [hx, hy] = toScreen(state.hero.x, state.hero.y + 1);
  drawables.push({ y: hy + 6, fn: () => {
    if (state.riding) drawCaravan(ctx, hx - 30, hy + 6, 0.9, state.season);
    drawPerson(ctx, hx, hy, state.hero.scale || 1, '#274690', {
      phase: state.time, facing: state.hero.facing, attack: state.hero.attackT > 0,
      halo: state.hero.halo, time: state.time * 1.4, hair: '#241a12', glow: true,
    });
    if (state.hero.abilityT > 0) { // season ability arc
      ctx.strokeStyle = PALETTE[state.season].tree; ctx.globalAlpha=0.55; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(hx, hy - 70, 92, -2.4, 0.7); ctx.stroke(); ctx.globalAlpha=1;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(hx, hy - 70, 104, -2.2, 0.5); ctx.stroke();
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
  panel(ctx, x - 8, y - 8, w + 16, h + 16, 0.72);
  const cw = w / 8, ch = h / 6;
  const cols = { spring: '#ff9ec4', summer: '#8fcf3a', autumn: '#e85d1f', winter: '#bfe6f5' };
  for (const r of state.world.regions) {
    ctx.fillStyle = cols[r.season];
    ctx.fillRect(x + r.col * cw + 1, y + r.row * ch + 1, cw - 2, ch - 2);
  }
  ctx.fillStyle = '#fff';
  for (const t of state.world.towns) {
    ctx.beginPath(); ctx.arc(x + (t.x / 256) * w, y + (t.y / 256) * h, 3.2, 0, 6.29); ctx.fill();
  }
  const hx = x + (state.hero.x / 256) * w, hy = y + (state.hero.y / 256) * h;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(hx, hy, 7, 0, 6.29); ctx.stroke();
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(hx, hy, 3.4, 0, 6.29); ctx.fill();
}
function drawHUD(ctx, state) {
  // top-left: level + bars
  panel(ctx, 18, 16, 348, 104);
  ctx.fillStyle = GOLD; rr(ctx, 32, 30, 76, 40, 10); ctx.fill();
  text(ctx, `Lv ${state.level}`, 70, 51, 24, '#3a2a00', 'center', 900);
  bar(ctx, 120, 32, 228, 19, state.hp / state.maxHp, '#e63946', `${Math.ceil(state.hp)} / ${state.maxHp}`);
  bar(ctx, 120, 57, 228, 15, state.mp / state.maxMp, '#3a86ff', null);
  text(ctx, `Yearbearer · ${state.gold} gold`, 34, 94, 18, '#e2e8f0');
  drawYearwheel(ctx, 322, 92, 17, state.time * 1.2);
  // quest tracker
  const q = trackedQuest(state);
  const qc = questCounts(state);
  panel(ctx, 18, 132, 348, 86);
  text(ctx, `QUEST  ${qc.done}/${qc.total}`, 34, 152, 17, GOLD);
  if (q) {
    text(ctx, q.title.length > 36 ? q.title.slice(0, 35) + '…' : q.title, 34, 180, 18, '#fff');
    text(ctx, `${q.progress}/${q.need} · ${state.world.regions[q.regionId].name}`, 34, 204, 17, '#cbd5e1');
  } else text(ctx, 'Talk to a townsperson (E)', 34, 184, 19, '#fff');
  // top-right: season dial + minimap (4 season colours)
  drawMinimap(ctx, state, 1086, 26, 168, 126);
  panel(ctx, 1086, 168, 168, 52);
  drawYearwheel(ctx, 1116, 194, 17, state.time);
  text(ctx, SEASON_LABEL[state.season], 1144, 194, 22, '#fff');
  // bottom-left: court-war standings — progress readable in every frame
  const st = courtStandings(state.world.regions);
  panel(ctx, 18, 612, 470, 92);
  text(ctx, 'COURT WAR · regions held', 34, 634, 16, '#cbd5e1');
  COURTS.forEach((court, i) => {
    const cx = 34 + i * 114;
    ctx.fillStyle = court.color; rr(ctx, cx, 652, 104, 38, 9); ctx.fill();
    text(ctx, `${SEASON_LABEL[court.id]} ${st[court.id]}`, cx + 52, 672, 17, '#16202c', 'center', 900);
  });
  // bottom-right: Yearcharge + rotate prompt
  panel(ctx, 892, 612, 370, 92);
  text(ctx, 'YEARCHARGE', 908, 634, 16, '#cbd5e1');
  bar(ctx, 908, 650, 210, 18, state.yearcharge / 100, GOLD, `${Math.floor(state.yearcharge)}`);
  text(ctx, 'Q · TURN YEAR', 1128, 660, 18, GOLD);
  text(ctx, 'WASD move · Space attack · E talk · Tab map', 908, 690, 15, '#94a3b8');
  // banner / boss bar top-centre
  if (state.boss) {
    panel(ctx, 400, 16, 480, 74);
    text(ctx, state.boss.name.toUpperCase(), 640, 38, 22, '#dff4ff', 'center', 900);
    bar(ctx, 424, 56, 432, 18, state.boss.hp / state.boss.maxHp, '#7fd4ff', `${Math.ceil(state.boss.hp)} / ${state.boss.maxHp}`);
  } else if (state.banner) {
    panel(ctx, 384, 16, 540, 66, 0.72);
    text(ctx, state.banner, 654, 50, 26, GOLD, 'center', 900);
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
  // World map <=65% width over live gameplay: 48 regions, 16 town pins, route.
  // Region labels are drawn LAST on opaque pills, positioned to avoid every
  // town pin, so no pin or route dash ever strikes through a label.
  const x = 56, y = 52, w = 800, h = 616;
  panel(ctx, x, y, w, h, 0.94);
  text(ctx, 'VAELMERE — 4 SEASONS AT ONCE', x + 28, y + 36, 26, '#fff');
  text(ctx, '48 regions · 16 towns · 4 courts', x + w - 28, y + 36, 19, GOLD, 'right');
  const gx = x + 28, gy = y + 62, gw = w - 56, gh = 400;
  const cw = gw / 8, ch = gh / 6;
  const cols = { spring: '#ff9ec4', summer: '#8fcf3a', autumn: '#e85d1f', winter: '#bfe6f5' };
  for (const r of state.world.regions) {
    ctx.fillStyle = cols[r.season];
    rr(ctx, gx + r.col * cw + 2, gy + r.row * ch + 2, cw - 4, ch - 4, 8); ctx.fill();
    // per-region texture: hash speckle + top highlight so cells aren't flat
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath();
    ctx.ellipse(gx + r.col * cw + cw * 0.34, gy + r.row * ch + ch * 0.28, cw * 0.26, ch * 0.16, -0.4, 0, 6.29);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const px = gx + r.col * cw + 9 + hash2(r.col * 8 + i, r.row * 6) * (cw - 18);
      const py = gy + r.row * ch + 8 + hash2(r.row * 8 + i, r.col * 6) * (ch - 16);
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(15,23,42,0.16)';
      ctx.beginPath(); ctx.arc(px, py, 2.4, 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(15,23,42,0.35)'; ctx.lineWidth = 1.5; rr(ctx, gx + r.col * cw + 2, gy + r.row * ch + 2, cw - 4, ch - 4, 8); ctx.stroke();
  }
  // quest route line across quarters (under pins and labels)
  const route = [[1.5, 1.2], [3.6, 2.0], [5.4, 1.4], [6.8, 2.8], [5.2, 4.4], [3.4, 5.0]];
  const routePx = route.map(([c, r]) => [gx + c * cw, gy + r * ch]);
  ctx.strokeStyle = 'rgba(22,32,44,0.78)'; ctx.lineWidth = 4; ctx.setLineDash([11, 8]); ctx.lineCap = 'round';
  ctx.beginPath();
  routePx.forEach(([px, py], i) => i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py));
  ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#16202c'; // route waypoints
  for (const [px, py] of routePx) { ctx.beginPath(); ctx.arc(px, py, 4.6, 0, 6.29); ctx.fill(); }
  // town pins: smaller, with court flag
  const pinPx = state.world.towns.map(t => [gx + (t.x / 256) * gw, gy + (t.y / 256) * gh]);
  state.world.towns.forEach((t, i) => {
    const [px, py] = pinPx[i];
    ctx.fillStyle = 'rgba(15,23,42,0.28)';
    ctx.beginPath(); ctx.ellipse(px + 2, py + 5, 8, 3.4, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#16202c'; ctx.beginPath(); ctx.arc(px, py, 7, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 4.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = COURTS.find(c => c.id === t.court).color;
    ctx.beginPath(); ctx.moveTo(px, py - 17); ctx.lineTo(px + 11, py - 11.5); ctx.lineTo(px, py - 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(22,32,44,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px, py - 17); ctx.lineTo(px, py - 4); ctx.stroke();
  });
  const hx = gx + (state.hero.x / 256) * gw, hy = gy + (state.hero.y / 256) * gh;
  ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(hx, hy, 15, 0, 6.29); ctx.stroke();
  drawYearwheel(ctx, hx, hy, 9, state.time);
  // region labels LAST, on opaque pills, best of 9 candidate spots per cell
  // scored by distance to every pin + hero marker (route passes under pill)
  const labelIdx = [1, 5, 10, 14, 25, 29, 34, 38];
  ctx.font = `900 16px system-ui, 'Segoe UI', sans-serif`;
  for (const i of labelIdx) {
    const r = state.world.regions[i];
    const tw = ctx.measureText(r.name).width;
    const pw = tw + 18, ph = 25;
    const cellX = gx + r.col * cw, cellY = gy + r.row * ch;
    let best = null;
    for (const fx of [0.5, 0.30, 0.70]) for (const fy of [0.5, 0.26, 0.74]) {
      const cx = Math.max(gx + pw / 2 + 3, Math.min(gx + gw - pw / 2 - 3, cellX + cw * fx));
      const cy = Math.max(gy + ph / 2 + 3, Math.min(gy + gh - ph / 2 - 3, cellY + ch * fy));
      let minD = Infinity;
      for (const [px, py] of [...pinPx, [hx, hy]]) {
        // distance from pin to pill rectangle (0 if pin would be covered)
        const dx = Math.max(Math.abs(px - cx) - pw / 2, 0);
        const dy = Math.max(Math.abs(py - cy) - ph / 2, 0);
        minD = Math.min(minD, Math.hypot(dx, dy));
      }
      const score = minD - Math.hypot(fx - 0.5, fy - 0.5) * 26; // prefer centre-ish
      if (!best || score > best.score) best = { cx, cy, score };
    }
    ctx.save();
    ctx.shadowColor = 'rgba(10,16,30,0.35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.fillStyle = 'rgba(255,252,244,0.94)';
    rr(ctx, best.cx - pw / 2, best.cy - ph / 2, pw, ph, 8); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(22,32,44,0.55)'; ctx.lineWidth = 1.6;
    rr(ctx, best.cx - pw / 2, best.cy - ph / 2, pw, ph, 8); ctx.stroke();
    ctx.font = `900 16px system-ui, 'Segoe UI', sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#16202c'; ctx.fillText(r.name, best.cx, best.cy + 1);
  }
  // progress strip
  const qc = questCounts(state);
  const townsVisited = state.townsVisited ?? 11;
  text(ctx, `${qc.done}/${qc.total} quests · ${townsVisited}/16 towns · ${state.flags.wardensDown}/12 Wardens · 4 courts at war`,
    x + w / 2, y + h - 84, 24, '#fff', 'center', 900);
  COURTS.forEach((court, i) => {
    const cx = x + 28 + i * 188;
    ctx.fillStyle = court.color; rr(ctx, cx, y + h - 58, 176, 36, 9); ctx.fill();
    text(ctx, `${court.name} ${courtStandings(state.world.regions)[court.id]}`, cx + 88, y + h - 39, 17, '#16202c', 'center', 900);
  });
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
  // distant parallax skyline tinted by quarter
  const sky = ctx.createLinearGradient(0, 0, 0, 150);
  sky.addColorStop(0, 'rgba(38,64,110,0.55)'); sky.addColorStop(1, 'rgba(38,64,110,0)');
  drawGround(ctx, state, cam);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW_W, 150);
  drawEntities(ctx, state, cam);
  // crest foam + boundary burst in front of entities: the wave visibly
  // washes over the hero/companions instead of hiding behind them
  if (state.groundMode && state.groundMode.type === 'wave') {
    const m = state.groundMode;
    for (let y = 14; y < VIEW_H; y += 26) {
      const xx = waveFrontX(m, y, state.time);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(xx + 10, y, 4.4, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(255,243,176,0.8)';
      ctx.beginPath(); ctx.arc(xx - 11, y + 13, 3.4, 0, 6.29); ctx.fill();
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
  const vg = ctx.createRadialGradient(640, 360, 420, 640, 360, 820);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,12,26,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (state.bigText) text(ctx, state.bigText, 660, state.bigTextY || 150, 37, '#ffffff', 'center', 900);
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

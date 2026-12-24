// Deterministic tile world: 256x256 = 65,536 tiles. Elevation/moisture value
// noise, rivers, roads between towns, season-obstacle gates. Pure functions
// of (x, y, seed) so the staged path never touches clock or unseeded random.
import { hash2 } from './data.js';

function noise(x, y, scale, seed) {
  const gx = x / scale, gy = y / scale;
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const fx = gx - x0, fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, seed), b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed), d = hash2(x0 + 1, y0 + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
export function elevation(x, y, seed = 7) {
  return noise(x, y, 42, seed) * 0.65 + noise(x, y, 13, seed + 5) * 0.35;
}
export function moisture(x, y, seed = 7) { return noise(x, y, 36, seed + 9); }

// Tile kinds: 0 grass, 1 forest, 2 water, 3 rock/cliff, 4 road, 5 sand/shore
export function tileAt(x, y, seed = 7) {
  if (x < 0 || y < 0 || x >= 256 || y >= 256) return 3;
  // Rivers: two winding bands crossing the Four Corners.
  const riverX = 128 + Math.sin(y / 19) * 14;
  const riverY = 128 + Math.cos(x / 23) * 11;
  if (Math.abs(x - riverX) < 2.2 || Math.abs(y - riverY) < 2.0) return 2;
  const e = elevation(x, y, seed), m = moisture(x, y, seed);
  if (e < 0.30) return 2;               // lakes in low ground
  if (e < 0.35) return 5;               // shore
  if (e > 0.78) return 3;               // cliffs (vine / frozen-falls gates)
  if (m > 0.58 && hash2(x, y, seed + 3) > 0.35) return 1;
  return 0;
}
export function isRoad(x, y, towns) {
  // Roads: L-shaped routes from each town toward the Four Corners shrine.
  for (const t of towns) {
    if (y === t.y && x >= Math.min(t.x, 128) && x <= Math.max(t.x, 128)) return true;
    if (x === 128 && y >= Math.min(t.y, 128) && y <= Math.max(t.y, 128)) return true;
  }
  return false;
}
export function walkable(x, y, season, seed = 7) {
  const t = tileAt(Math.floor(x), Math.floor(y), seed);
  if (t === 3) return season === 'spring';       // vine ladders grow in spring
  if (t === 2) return season === 'winter' || season === 'summer'; // ice bridge / drought bed
  return true;
}
// Decorative prop for a tile, deterministic: tree / rock / flowers / stones.
export function propAt(x, y, seed = 7) {
  const h = hash2(x, y, seed + 21);
  const t = tileAt(x, y, seed);
  if (t === 1 && h > 0.25) return 'tree';
  if (t === 0 && h > 0.93) return 'tree';
  if (t === 0 && h > 0.86) return 'flowers';
  if (t === 3 && h > 0.5) return 'rock';
  if (t === 5 && h > 0.8) return 'stones';
  return null;
}
export function countTiles(seed = 7) {
  const counts = [0, 0, 0, 0, 0, 0];
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) counts[tileAt(x, y, seed)]++;
  return counts;
}

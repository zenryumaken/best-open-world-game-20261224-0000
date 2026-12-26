// SEASONFALL — courts, seasons, palettes and tuning for Vaelmere.
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_LABEL = { spring: 'SPRING', summer: 'SUMMER', autumn: 'AUTUMN', winter: 'WINTER' };
// Opposite season breaks season-armour for x2; same season feeds regeneration.
export const OPPOSITE = { spring: 'autumn', autumn: 'spring', summer: 'winter', winter: 'summer' };
export const COURTS = [
  { id: 'spring', name: 'Blossom Court', ruler: 'Queen Maribel', color: '#c97b92', deep: '#8a4a63' },
  { id: 'summer', name: 'Sun Court', ruler: 'King Aldric', color: '#d9a441', deep: '#9a6b1e' },
  { id: 'autumn', name: 'Ember Court', ruler: 'Duchess Sefra', color: '#c25e2a', deep: '#7d3418' },
  { id: 'winter', name: 'Frost Court', ruler: 'Prince Corvin', color: '#6fa8c4', deep: '#33566b' },
];
// Per-season ground / canopy / roof / water palette: the frame must read as
// four seasons at once, so every surface (not just grass) changes colour.
export const PALETTE = {
  spring: { ground: '#527a45', ground2: '#3d6036', path: '#bfa678', tree: '#b87a90', tree2: '#2f5d3a', roof: '#7d3b54', water: '#2e7d8c', accent: '#e3c39a' },
  summer: { ground: '#758f3e', ground2: '#5a7430', path: '#c9ad76', tree: '#2e6b34', tree2: '#4d8547', roof: '#9a5a1e', water: '#1f7d8c', accent: '#e3cf8a' },
  autumn: { ground: '#85582e', ground2: '#6b4520', path: '#b99768', tree: '#b3541e', tree2: '#7d3418', roof: '#5d2f16', water: '#2e5d74', accent: '#d99a4e' },
  winter: { ground: '#b4c6d4', ground2: '#8fa6b8', path: '#93a9ba', tree: '#9fc3d4', tree2: '#33566b', roof: '#33566b', water: '#6fa0b8', accent: '#eef4f8' },
};
export const WORLD = { tiles: 256, tilePx: 64, regionCols: 8, regionRows: 6, regions: 48, towns: 16 };
export const TUNING = {
  heroSpeed: 4.6, dashSpeed: 11, attackRange: 96, attackDamage: 62,
  yearchargeMax: 100, rotateCost: 25, shrineRotateFree: true,
  maxLevel: 30, partyMax: 3, dayLengthSec: 240,
};
export const ENDINGS = [
  { id: 'restore', title: 'THE YEAR TURNS AGAIN', text: 'Restore the year: seasons flow in order once more.' },
  { id: 'crown', title: 'ONE SEASON CROWNED', text: 'Crown one court and let its season rule Vaelmere.' },
  { id: 'break', title: 'THE WHEEL BREAKS', text: 'Break the Yearwheel: no court can steal the year again.' },
  { id: 'fifth', title: 'THE FIFTH SEASON', text: 'Become the fifth season and stand outside the wheel.' },
];
export function nextSeason(s) { return SEASONS[(SEASONS.indexOf(s) + 1) % 4]; }
export function seasonIndex(s) { return SEASONS.indexOf(s); }

// SEASONFALL — courts, seasons, palettes and tuning for Vaelmere.
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_LABEL = { spring: 'SPRING', summer: 'SUMMER', autumn: 'AUTUMN', winter: 'WINTER' };
// Opposite season breaks season-armour for x2; same season feeds regeneration.
export const OPPOSITE = { spring: 'autumn', autumn: 'spring', summer: 'winter', winter: 'summer' };
export const COURTS = [
  { id: 'spring', name: 'Blossom Court', ruler: 'Queen Maribel', color: '#ff7fb0', deep: '#c2437c' },
  { id: 'summer', name: 'Sun Court', ruler: 'King Aldric', color: '#ffb703', deep: '#d97b06' },
  { id: 'autumn', name: 'Ember Court', ruler: 'Duchess Sefra', color: '#f06423', deep: '#a83a12' },
  { id: 'winter', name: 'Frost Court', ruler: 'Prince Corvin', color: '#7fd4ff', deep: '#2b7fb8' },
];
// Per-season ground / canopy / roof / water palette: the frame must read as
// four seasons at once, so every surface (not just grass) changes colour.
export const PALETTE = {
  spring: { ground: '#69c24a', ground2: '#57ab3c', path: '#e8d29a', tree: '#ff9ec4', tree2: '#3f9e4d', roof: '#c2437c', water: '#3ec6e0', accent: '#ffd7e8' },
  summer: { ground: '#8fcf3a', ground2: '#76b92e', path: '#f2dd9e', tree: '#2e8b3a', tree2: '#57b34a', roof: '#d97b06', water: '#1fb6d8', accent: '#ffe45e' },
  autumn: { ground: '#c47a2e', ground2: '#a96524', path: '#e6c188', tree: '#e85d1f', tree2: '#b23a12', roof: '#7a2d10', water: '#2e7fa8', accent: '#ffb347' },
  winter: { ground: '#eef6fb', ground2: '#d9eaf4', path: '#c9dbe8', tree: '#bfe6f5', tree2: '#4a7d96', roof: '#2b7fb8', water: '#a8dcf2', accent: '#ffffff' },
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

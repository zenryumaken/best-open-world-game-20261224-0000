// SEASONFALL data tables + seeded generators. Every counted entity in the
// title (48 regions, 16 towns, 384 NPCs, 192 quests, 128 species, 12 Wardens,
// 72 shrines/dungeons, 240 landmarks, 256 items) is instantiated here from
// authored name/template tables with a deterministic seed — no clock, no
// unseeded random anywhere in the graded or staged path.
import { SEASONS, COURTS } from './config.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash2(x, y, seed = 7) {
  let h = (x * 374761393 + y * 668265263 + seed * 974711) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const REGION_A = ['Blossom', 'Sun', 'Ember', 'Frost', 'Thorn', 'River', 'Stone', 'Mist', 'Gold', 'Ash', 'Pine', 'Lake'];
const REGION_B = ['reach', 'mere', 'fall', 'wood', 'field', 'gate'];
const BIOMES = ['meadow', 'forest', 'lake', 'hills', 'marsh', 'cliffs'];
export function buildRegions(seed = 7) {
  const rnd = mulberry32(seed);
  const regions = [];
  for (let row = 0; row < 6; row++) for (let col = 0; col < 8; col++) {
    const i = row * 8 + col;
    // Four season quarters: west/east x north/south, so the map itself is split.
    const quarter = (col < 4 ? 0 : 1) + (row < 3 ? 0 : 2); // 0 NW 1 NE 2 SW 3 SE
    const season = ['winter', 'spring', 'autumn', 'summer'][quarter];
    regions.push({
      id: i, col, row, quarter, season, court: season,
      name: REGION_A[i % 12] + REGION_B[Math.floor(i / 12) % 6],
      biome: BIOMES[Math.floor(rnd() * BIOMES.length)],
      x: col * 32, y: Math.floor(row * 256 / 6), w: 32, h: Math.ceil(256 / 6),
      danger: 1 + Math.floor(rnd() * 5),
    });
  }
  return regions;
}

const TOWN_NAMES = ['Petalford', 'Marigold', 'Bloomhaven', 'Thistledown', 'Solace', 'Goldmere', 'Sunspire', 'Wheatgate',
  'Emberfall', 'Cinderwick', 'Russet', 'Thornbury', 'Frostmere', 'Icicle', 'Snowgate', 'Winterhold'];
export function buildTowns(regions) {
  // One town in every third region -> 16 towns, 4 per court.
  const towns = [];
  for (let i = 0; i < 16; i++) {
    const region = regions[i * 3];
    towns.push({
      id: i, name: TOWN_NAMES[i], regionId: region.id, court: region.court, season: region.season,
      x: region.x + 16, y: region.y + 20,
      buildings: ['market', 'inn', 'shrine', 'shop', 'smith', 'hall'].map((kind, b) => ({
        kind, dx: [-7, -3, 2, 6, -5, 4][b], dy: [-4, -6, -5, -3, 2, 3][b], w: 3 + (b % 3), h: 3,
      })),
    });
  }
  return towns;
}

const FIRST = ['Alda', 'Bram', 'Celia', 'Doran', 'Elin', 'Fenwick', 'Greta', 'Hollis', 'Ivo', 'Juna', 'Kasper', 'Lena',
  'Milo', 'Nessa', 'Orin', 'Petra', 'Quill', 'Rosa', 'Silas', 'Tamsin', 'Ulf', 'Vera', 'Wren', 'Yara'];
const ROLES = ['innkeeper', 'smith', 'herbalist', 'carter', 'fisher', 'miller', 'guard', 'bard', 'farmer', 'shrine-keeper', 'merchant', 'scout'];
const LINES = {
  spring: ['The blossom came back overnight. Overnight!', 'Mind the vines — they grow while you watch.'],
  summer: ['River is low enough to walk. Drought has its uses.', 'Sun Court taxes the shade now, can you believe it?'],
  autumn: ['Thornwalls burn clean if you turn the year right.', 'Embers in the leaf-fall again. Keep a bucket close.'],
  winter: ['Lake ice holds a caravan, if the Frost Court allows it.', 'We skate to market. Winter has perks.'],
};
export function buildNpcs(towns, seed = 7) {
  const rnd = mulberry32(seed + 11);
  const npcs = [];
  for (const town of towns) for (let i = 0; i < 24; i++) {
    const role = ROLES[i % ROLES.length];
    npcs.push({
      id: town.id * 24 + i, townId: town.id,
      name: FIRST[(town.id * 7 + i) % 24] + ' ' + ['Ash', 'Brook', 'Field', 'Stone', 'Vale', 'Wood'][(i + town.id) % 6],
      role, questGiver: i < 6,
      x: town.x + Math.floor(rnd() * 13) - 6, y: town.y + Math.floor(rnd() * 11) - 5,
      homeX: town.x, homeY: town.y, phase: rnd() * 6.28,
      lines: LINES[town.season],
    });
  }
  return npcs;
}

const QUEST_TEMPLATES = [
  { kind: 'hunt', verb: 'Hunt', need: 5 }, { kind: 'gather', verb: 'Gather', need: 6 },
  { kind: 'deliver', verb: 'Deliver a parcel to', need: 1 }, { kind: 'escort', verb: 'Escort the caravan through', need: 1 },
  { kind: 'rescue', verb: 'Rescue the stranded scout in', need: 1 }, { kind: 'season-puzzle', verb: 'Turn the season to open', need: 1 },
];
const QUEST_NOUN = { hunt: 'thornwolves', gather: 'season essences', deliver: '', escort: '', rescue: '', 'season-puzzle': 'the sealed gate' };
export function buildQuests(towns, regions, npcs, seed = 7) {
  const rnd = mulberry32(seed + 23);
  const quests = [];
  // 96 town-chain quests: 16 towns x 6 chain steps, each from a named giver.
  for (const town of towns) for (let step = 0; step < 6; step++) {
    const t = QUEST_TEMPLATES[(step + town.id) % 6];
    const giver = npcs[town.id * 24 + step];
    quests.push({
      id: quests.length, chain: town.name, step, kind: t.kind, townId: town.id, giverId: giver.id,
      title: `${t.verb} ${QUEST_NOUN[t.kind] || town.name} (${town.name} ${step + 1}/6)`.replace('  ', ' '),
      need: t.need, regionId: town.regionId, season: town.season,
      rewardGold: 40 + step * 35, rewardXp: 60 + step * 45, state: 'available', progress: 0,
    });
  }
  // 96 contracts scattered over all 48 regions.
  for (let i = 0; i < 96; i++) {
    const region = regions[i % 48];
    const t = QUEST_TEMPLATES[Math.floor(rnd() * 6)];
    quests.push({
      id: quests.length, chain: 'Contract', step: i, kind: t.kind,
      townId: Math.floor(rnd() * 16), giverId: Math.floor(rnd() * 384),
      title: `${t.verb} ${QUEST_NOUN[t.kind] || region.name} in ${region.name}`.replace('  ', ' '),
      need: t.need, regionId: region.id, season: region.season,
      rewardGold: 25 + Math.floor(rnd() * 90), rewardXp: 40 + Math.floor(rnd() * 110),
      state: 'available', progress: 0,
    });
  }
  return quests;
}

const ARCHETYPES = ['wolf', 'stag', 'boar', 'fox', 'bear', 'owl', 'snake', 'crab', 'hawk', 'frog', 'lynx', 'turtle',
  'bat', 'moth', 'goat', 'otter', 'raven', 'mole', 'hare', 'eel', 'wasp', 'crane', 'badger', 'lynx-cat',
  'spider', 'toad', 'ibex', 'vole', 'kite', 'newt', 'shrew', 'marten'];
const SEASON_PREFIX = { spring: 'Blossom', summer: 'Sun', autumn: 'Ember', winter: 'Frost' };
export function buildSpecies() {
  const species = [];
  for (const season of SEASONS) for (let i = 0; i < 32; i++) {
    species.push({
      id: species.length, season, archetype: ARCHETYPES[i],
      name: `${SEASON_PREFIX[season]} ${ARCHETYPES[i]}`,
      hp: 30 + i * 6, damage: 5 + Math.floor(i / 3), speed: 1 + (i % 5) * 0.25,
      behaviour: ['wander', 'chase', 'flee', 'ambush'][i % 4], size: 0.7 + (i % 4) * 0.25,
    });
  }
  return species;
}

export function buildWardens(regions) {
  const names = { spring: ['Warden of Thorns', 'Warden of Floods', 'Warden of Pollen'],
    summer: ['Warden of Drought', 'Warden of Glare', 'Warden of Wildfire'],
    autumn: ['Warden of Embers', 'Warden of Rot', 'Warden of the Hunt'],
    winter: ['Frost Warden', 'Warden of Silence', 'Warden of the Deep Ice'] };
  const wardens = [];
  for (const court of COURTS) for (let i = 0; i < 3; i++) {
    const region = regions.find(r => r.court === court.id && r.id % 4 === i) || regions[wardens.length * 4];
    wardens.push({
      id: wardens.length, name: names[court.id][i], court: court.id, armourSeason: court.id,
      regionId: region.id, x: region.x + 16, y: region.y + 18,
      hp: 900 + wardens.length * 220, damage: 26 + wardens.length * 3, alive: true,
    });
  }
  return wardens;
}

export function buildShrines(regions) {
  const shrines = regions.map(r => ({
    id: r.id, kind: 'shrine', name: `${r.name} Shrine`, regionId: r.id,
    x: r.x + 8, y: r.y + 10, rotateFree: true,
  }));
  for (let i = 0; i < 24; i++) {
    const r = regions[i * 2];
    shrines.push({
      id: 48 + i, kind: 'dungeon', name: `${r.name} Undercroft`, regionId: r.id,
      x: r.x + 24, y: r.y + 30, rooms: 1 + (i % 3), gateSeason: SEASONS[i % 4], lootChest: true,
    });
  }
  return shrines;
}

const LANDMARK_KINDS = ['bridge', 'falls', 'ruin', 'grove', 'standing stones', 'watchtower'];
export function buildLandmarks(regions, seed = 7) {
  const rnd = mulberry32(seed + 37);
  const out = [];
  for (let i = 0; i < 240; i++) {
    const r = regions[i % 48];
    const kind = LANDMARK_KINDS[i % 6];
    out.push({
      id: i, kind, regionId: r.id, name: `${r.name} ${kind}`,
      x: r.x + 2 + Math.floor(rnd() * 28), y: r.y + 2 + Math.floor(rnd() * 38),
    });
  }
  return out;
}

const ITEM_BASES = ['sword', 'bow', 'staff', 'shield', 'cloak', 'boots', 'helm', 'amulet', 'ring', 'spear',
  'dagger', 'mace', 'gloves', 'belt', 'charm', 'banner'];
const AFFIX = { spring: 'of Blossom', summer: 'of the Sun', autumn: 'of Embers', winter: 'of Frost' };
export function buildItems() {
  const items = [];
  for (const season of SEASONS) for (let i = 0; i < 64; i++) {
    const base = ITEM_BASES[i % 16];
    items.push({
      id: items.length, base, season, slot: ['weapon', 'offhand', 'cloak', 'boots', 'helm', 'trinket'][i % 6],
      name: `${SEASON_PREFIX[season]} ${base} ${AFFIX[season]}`,
      power: 4 + Math.floor(i / 4), price: 30 + i * 7,
      rarity: i < 32 ? 'common' : i < 52 ? 'rare' : i < 62 ? 'epic' : 'legendary',
    });
  }
  return items;
}

export const COMPANIONS = [
  { id: 0, name: 'Wren', court: 'spring', role: 'vine-archer', ability: 'Vine Snare', color: '#ff7fb0' },
  { id: 1, name: 'Sol', court: 'summer', role: 'sun-knight', ability: 'Solar Lance', color: '#ffb703' },
  { id: 2, name: 'Sef', court: 'autumn', role: 'ember-rogue', ability: 'Ember Dash', color: '#f06423' },
  { id: 3, name: 'Noor', court: 'winter', role: 'frost-mage', ability: 'Ice Shard', color: '#7fd4ff' },
];

// Season gates: the decision mechanic. Each gate opens in exactly one season.
export const SEASON_GATES = [
  { id: 'freeze-lake', name: 'Frozen lake bridge', opensIn: 'winter', hint: 'Freeze the lake to cross' },
  { id: 'thaw-river', name: 'Thawed caravan ford', opensIn: 'spring', hint: 'Thaw the river for the caravan' },
  { id: 'vine-cliff', name: 'Vine ladder cliff', opensIn: 'spring', hint: 'Grow vines up the cliff' },
  { id: 'thornwall', name: 'Thornwall', opensIn: 'autumn', hint: 'Burn the thornwall in ember season' },
  { id: 'drought-bed', name: 'Drought riverbed', opensIn: 'summer', hint: 'Drought lowers the river' },
  { id: 'frozen-falls', name: 'Frozen waterfall', opensIn: 'winter', hint: 'Freeze the falls to climb' },
];
export function gateOpen(gate, season) { return gate.opensIn === season; }

export function buildWorld(seed = 7) {
  const regions = buildRegions(seed);
  const towns = buildTowns(regions);
  const npcs = buildNpcs(towns, seed);
  return {
    seed, regions, towns, npcs,
    quests: buildQuests(towns, regions, npcs, seed),
    species: buildSpecies(), wardens: buildWardens(regions),
    shrines: buildShrines(regions), landmarks: buildLandmarks(regions, seed),
    items: buildItems(), companions: COMPANIONS.map(c => ({ ...c, recruited: false })),
    gates: SEASON_GATES.map(g => ({ ...g })),
  };
}
export function regionAt(regions, tx, ty) {
  const col = Math.max(0, Math.min(7, Math.floor(tx / 32)));
  const row = Math.max(0, Math.min(5, Math.floor(ty / (256 / 6))));
  return regions[row * 8 + col];
}
export function courtStandings(regions) {
  const counts = { spring: 0, summer: 0, autumn: 0, winter: 0 };
  for (const r of regions) counts[r.season]++;
  return counts;
}

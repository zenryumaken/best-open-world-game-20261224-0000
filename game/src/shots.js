// Deterministic staged scenes for screenshots: real game states (party, quest,
// season wave, boss, map, dragon) frozen at peak moment via ?shot=&seed=7.
// Every shot shows before/after seasons side by side + readable progress.
import { recruit } from './state.js';
import { acceptQuest } from './quests.js';
import { spawnCreature } from './combat.js';
import { burst } from './juice.js';

function setProgress(state, done, title, need, progress) {
  state.world.quests.forEach((q, i) => {
    if (i < done) { q.state = 'complete'; q.progress = q.need; }
  });
  state.questsDone = done;
  const q = state.world.quests[done];
  q.title = title; q.need = need; q.progress = progress;
  acceptQuest(state, done);
  q.progress = progress;
  return q;
}
function flipRegions(state, plan) {
  // plan: {spring:14, summer:11, autumn:12, winter:11} target standings
  const seasons = ['spring', 'summer', 'autumn', 'winter'];
  const pool = [];
  for (const s of seasons) for (let i = 0; i < (plan[s] || 0); i++) pool.push(s);
  // Keep quarter identity mostly: assign in blocks but preserve map read.
  state.world.regions.forEach((r, i) => {
    // start from natural quarters, then flip the minimum to hit the plan
    r.season = r.court;
  });
  const counts = { spring: 0, summer: 0, autumn: 0, winter: 0 };
  state.world.regions.forEach(r => counts[r.season]++);
  for (const target of seasons) {
    while (counts[target] < plan[target]) {
      const donor = seasons.find(s => counts[s] > plan[s]);
      const region = state.world.regions.find(r => r.season === donor);
      region.season = target; counts[donor]--; counts[target]++;
    }
  }
  void pool;
}
function placeParty(state, spots) {
  state.party.forEach((c, i) => {
    const [dx, dy, scale] = spots[i] || [0, 0];
    c.x = state.hero.x + dx; c.y = state.hero.y + dy;
    if (scale) c.scale = scale;
    c.attacking = !!spots.attacking;
  });
}
function trees(state, list) {
  for (const [dx, dy, season, scale] of list) {
    state.extraProps.push({ kind: 'tree', x: state.hero.x + dx, y: state.hero.y + dy, season, scale: scale || 1 });
  }
}

export function stageShot(state, shot) {
  state.shot = shot;
  state.time = 2.4;
  state.extraProps = []; state.extraNpcs = [];
  state.hero.x = 128; state.hero.y = 128;
  state.camera.x = 128; state.camera.y = 128;
  state.yearcharge = 72;
  if (shot === 'cover') stageCover(state);
  else if (shot === 'warden') stageWarden(state);
  else if (shot === 'map') stageMap(state);
  else if (shot === 'finale') stageFinale(state);
  return state;
}

function stageCover(state) {
  // TURN THE YEAR: wave mid-sweep, winter left / spring right, hero huge centre.
  state.season = 'spring'; state.level = 14; state.hp = 386; state.maxHp = 430; state.mp = 96; state.maxMp = 120; state.gold = 1240;
  state.hero.x = 126.7; state.hero.scale = 1.78; state.hero.halo = true; state.hero.attackT = 0.2;
  state.groundMode = { type: 'wave', x: 655, left: 'winter', right: 'spring' };
  flipRegions(state, { spring: 14, summer: 11, autumn: 12, winter: 11 });
  setProgress(state, 37, 'The Ice Lets Go', 1, 1);
  recruit(state, 0); recruit(state, 2);
  placeParty(state, [[-3.6, 1.5, 1.02], [3.1, -0.9, 0.84]]);
  state.lake = { x: 128.6, y: 131.7, rx: 440, ry: 74 };
  state.extraProps.push(
    { kind: 'house', x: 121.2, y: 125.4, w: 104, season: 'winter' },
    { kind: 'house', x: 135.2, y: 125.4, w: 104, season: 'spring' },
    { kind: 'house', x: 119.6, y: 128.6, w: 88, season: 'winter' },
    { kind: 'house', x: 136.6, y: 128.2, w: 92, season: 'spring' },
    { kind: 'caravan', x: 124.6, y: 132.3, scale: 0.82, season: 'winter' },
    { kind: 'caravan', x: 131.8, y: 132.2, scale: 0.68, season: 'spring' },
  );
  trees(state, [
    [-9.8, 2.4, 'winter', 1.28], [-7.2, -2.6, 'winter', 0.95], [-5.2, -3.6, 'winter', 0.8],
    [9.9, 2.2, 'spring', 1.28], [7.6, -2.8, 'spring', 0.95], [5.6, -3.8, 'spring', 0.8],
    [-8.6, 5.2, 'winter', 1.1], [8.8, 5.0, 'spring', 1.1],
    [6.8, 0.6, 'spring', 0.85], [-6.6, 0.4, 'winter', 0.85],
  ]);
  const wolf = spawnCreature(state.world.species[96], 122.0, 130.4); wolf.size = 0.85; wolf.maxHp = null; wolf.kind = 'wolf'; wolf.facing = 1;
  const stag = spawnCreature(state.world.species[33], 136.6, 129.8); stag.size = 0.88; stag.maxHp = null; stag.season = 'autumn'; stag.kind = 'stag'; stag.facing = -1;
  // town life: villagers + court banners + bridge over the thawing lake edge
  state.extraProps.push(
    { kind: 'banner', x: 123.4, y: 127.6, scale: 0.85, season: 'winter' },
    { kind: 'banner', x: 132.6, y: 126.8, scale: 0.8, season: 'spring' },
    { kind: 'bridge', x: 128.4, y: 130.3, w: 300, season: 'spring' },
  );
  state.extraNpcs = [
    { x: 122.6, y: 126.9, color: '#4e7d9b', phase: 0.7, scale: 0.68 },
    { x: 134.2, y: 126.6, color: '#a85a76', phase: 1.4, scale: 0.68 },
    { x: 135.8, y: 128.9, color: '#3d6036', phase: 3.0, scale: 0.64 },
  ];
  state.creatures = [wolf, stag];
  state.bigText = '+SPRING — THE ICE LETS GO'; state.bigTextY = 94;
  burst(state, 126.2, 127.9, '#e3c39a', 22, 2.4);
  burst(state, 128.6, 127.9, '#a9c8d8', 16, 2);
}

function stageWarden(state) {
  // Frost Warden in ember autumn, summer heat forced in from the left.
  state.season = 'summer'; state.level = 18; state.hp = 452; state.maxHp = 520; state.mp = 88; state.maxMp = 140; state.gold = 1980;
  state.hero.x = 119.6; state.hero.y = 129.2;
  state.camera.x = 122.8; state.camera.y = 128;
  state.hero.scale = 1.42; state.hero.halo = true; state.hero.attackT = 0.2; state.hero.abilityT = 0.4;
  state.groundMode = { type: 'wave', x: 560, left: 'summer', right: 'autumn' };
  flipRegions(state, { spring: 12, summer: 14, autumn: 10, winter: 12 });
  setProgress(state, 58, 'Break the Frost Warden', 1, 0);
  recruit(state, 0); recruit(state, 1); recruit(state, 3);
  const spots = [[-3.1, 1.9, 1.0], [2.3, 2.2, 1.05], [-3.4, -0.7, 0.82]]; spots.attacking = true;
  placeParty(state, spots);
  const warden = state.world.wardens.find(w => w.name === 'Frost Warden');
  state.boss = { ...warden, x: 128.35, y: 128.7, hp: 1240, maxHp: 2100, scale: 1.14 };
  state.extraProps.push(
    { kind: 'thornwall', x: 130.6, y: 132.6, w: 520, burning: true },
    { kind: 'house', x: 114.9, y: 128.4, w: 88, season: 'summer' },
  );
  trees(state, [
    [-8.6, -2.2, 'summer', 1.05], [-6.0, -3.8, 'summer', 0.85], [-9.6, 1.6, 'summer', 1.3],
    [11.6, -2.6, 'autumn', 1.25], [9.8, 3.4, 'autumn', 1.0],
  ]);
  const wolf = spawnCreature(state.world.species[64], 122.6, 132.2); wolf.size = 0.95; wolf.hitFlash = 0; wolf.maxHp = null; wolf.kind = 'wolf'; wolf.facing = 1;
  state.extraProps.push(
    { kind: 'banner', x: 115.4, y: 130.8, scale: 0.85, season: 'summer' },
  );
  state.creatures = [wolf];
  state.floaters = [
    { x: 124.7, y: 124.4, text: '-248 ×2 SEASON BREAK', color: '#e3b341', size: 40, life: 1.6, maxLife: 1.6 },
    { x: 124.2, y: 126.4, text: '-124', color: '#ffffff', size: 34, life: 1.6, maxLife: 1.6 },
    { x: 118.4, y: 128.2, text: '-96', color: '#e3b7c4', size: 30, life: 1.6, maxLife: 1.6 },
  ];
  burst(state, 127.6, 125.8, '#d9a441', 30, 3);
  burst(state, 128.4, 128.2, '#a9c8d8', 22, 2.4);
}

function stageMap(state) {
  // World map over live spring-town gameplay at the right edge.
  state.season = 'spring'; state.level = 14; state.hp = 386; state.maxHp = 430; state.mp = 96; state.maxMp = 120; state.gold = 1240;
  state.hero.scale = 1.34; state.hero.halo = true;
  state.camera.x = 122.6; state.camera.y = 128;
  state.groundMode = { type: 'split', x: 900, left: 'spring', right: 'spring' };
  flipRegions(state, { spring: 14, summer: 11, autumn: 12, winter: 11 });
  setProgress(state, 37, 'The Ice Lets Go', 1, 1);
  state.townsVisited = 11; state.flags.wardensDown = 3;
  state.mapOpen = true;
  recruit(state, 0); recruit(state, 1);
  placeParty(state, [[2.2, 1.6, 0.98], [-0.8, 2.3, 1.04]]);
  state.extraProps.push(
    { kind: 'house', x: 131.0, y: 125.2, w: 122, season: 'spring' },
    { kind: 'market', x: 131.2, y: 129.4, season: 'spring' },
    { kind: 'house', x: 130.4, y: 133.4, w: 104, season: 'spring' },
  );
  trees(state, [[4.6, -3.4, 'spring', 1.05], [3.4, 4.6, 'spring', 0.95]]);
  const npcCols = ['#a85a76', '#b98a2e', '#a34e22', '#4e7d9b', '#3d6036', '#8a4a63'];
  state.extraNpcs = npcCols.map((color, i) => ({
    x: 129.9 + (i % 2) * 1.9, y: 126.4 + Math.floor(i / 2) * 2.6,
    color, phase: i * 1.3, scale: 0.67,
  }));
}

function stageFinale(state) {
  // Year Dragon payoff: four seasons restored, loot explosion, ending banner.
  state.season = 'spring'; state.level = 27; state.hp = 690; state.maxHp = 760; state.mp = 170; state.maxMp = 190; state.gold = 8420;
  state.hero.x = 123.6; state.hero.y = 128.8;
  state.camera.x = 127.0; state.camera.y = 128;
  state.hero.scale = 1.52; state.hero.halo = true; state.hero.attackT = 0.2;
  state.groundMode = { type: 'quadrants' };
  flipRegions(state, { spring: 12, summer: 12, autumn: 12, winter: 12 });
  setProgress(state, 141, 'Court chains complete', 16, 16);
  state.flags.wardensDown = 12; state.flags.ending = 'restore';
  state.banner = 'THE YEAR TURNS AGAIN · ENDING 1 OF 4';
  recruit(state, 0); recruit(state, 1); recruit(state, 3);
  placeParty(state, [[-3.2, 1.8, 1.02], [-5.2, 0.4, 0.9], [-3.0, -1.2, 0.8]]);
  state.dragon = { x: 130.7, y: 128.9, name: 'Year Dragon', scale: 1.07 };
  state.extraProps.push(
    { kind: 'chest', x: 125.8, y: 132.0 },
    { kind: 'banner', x: 118.7, y: 132.0, scale: 0.9, season: 'autumn' },
    { kind: 'banner', x: 136.4, y: 132.0, scale: 0.9, season: 'summer' },
  );
  trees(state, [
    [-6.4, 4.2, 'autumn', 1.2], [11.2, 3.8, 'summer', 1.15], [-5.6, -3.4, 'winter', 0.85],
  ]);
  state.floaters = [
    { x: 126.77, y: 132.5, text: '+ Yearwheel Crown (legendary)', color: '#e3b341', size: 30, life: 1.6, maxLife: 1.6 },
  ];
  burst(state, 126.2, 131.0, '#e3b341', 34, 3.2);
  burst(state, 130.7, 126.4, '#c97b92', 24, 2.6);
}

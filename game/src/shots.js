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
    const [dx, dy] = spots[i] || [0, 0];
    c.x = state.hero.x + dx; c.y = state.hero.y + dy;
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
  state.hero.scale = 1.5; state.hero.halo = true; state.hero.attackT = 0.2;
  state.groundMode = { type: 'wave', x: 640, left: 'winter', right: 'spring' };
  flipRegions(state, { spring: 14, summer: 11, autumn: 12, winter: 11 });
  setProgress(state, 37, 'The Ice Lets Go', 1, 1);
  recruit(state, 0); recruit(state, 2);
  placeParty(state, [[-2.7, 0.7], [2.7, 0.7]]);
  state.lake = { x: 128, y: 131.0, rx: 470, ry: 88 };
  state.extraProps.push(
    { kind: 'house', x: 121.6, y: 124.6, w: 132, season: 'winter', label: 'Frostmere' },
    { kind: 'house', x: 134.4, y: 124.6, w: 132, season: 'spring', label: 'Petalford' },
    { kind: 'house', x: 119.8, y: 127.4, w: 104, season: 'winter' },
    { kind: 'house', x: 136.2, y: 127.4, w: 104, season: 'spring' },
    { kind: 'caravan', x: 124.4, y: 131.5, scale: 1.05, season: 'winter' },
    { kind: 'caravan', x: 132.6, y: 131.8, scale: 0.85, season: 'spring' },
  );
  trees(state, [
    [-8.6, -1.4, 'winter', 1.25], [-6.4, -3.4, 'winter', 1], [-9.4, 1.8, 'winter', 1.05], [-4.6, -2.2, 'winter', 0.9],
    [8.6, -1.4, 'spring', 1.25], [6.4, -3.4, 'spring', 1], [9.4, 1.8, 'spring', 1.05], [4.6, -2.2, 'spring', 0.9],
    [-7.8, 4.6, 'winter', 0.95], [7.8, 4.6, 'spring', 0.95],
    [-5.9, 0.9, 'winter', 0.8], [5.9, 0.9, 'spring', 0.8], [7.4, -1.9, 'spring', 0.85], [-7.4, -1.9, 'winter', 0.85],
  ]);
  const wolf = spawnCreature(state.world.species[96], 121.8, 129.9); wolf.size = 0.95; wolf.maxHp = null; wolf.kind = 'wolf'; wolf.facing = 1;
  const stag = spawnCreature(state.world.species[33], 136.3, 129.1); stag.size = 0.98; stag.maxHp = null; stag.season = 'autumn'; stag.kind = 'stag'; stag.facing = -1;
  // town life: villagers + court banners + bridge over the thawing lake edge
  state.extraProps.push(
    { kind: 'banner', x: 124.2, y: 127.2, scale: 0.95, season: 'winter' },
    { kind: 'banner', x: 131.9, y: 127.2, scale: 0.95, season: 'spring' },
    { kind: 'bridge', x: 128.0, y: 129.6, w: 330, season: 'spring' },
  );
  state.extraNpcs = [
    { x: 123.1, y: 126.6, color: '#7fd4ff', phase: 0.7, scale: 0.8 },
    { x: 120.9, y: 128.3, color: '#2b7fb8', phase: 2.1, scale: 0.76 },
    { x: 133.8, y: 126.3, color: '#ff7fb0', phase: 1.4, scale: 0.8 },
    { x: 135.3, y: 128.4, color: '#3f9e4d', phase: 3.0, scale: 0.76 },
  ];
  state.creatures = [wolf, stag];
  state.bigText = '+SPRING — THE ICE LETS GO'; state.bigTextY = 112;
  burst(state, 127.1, 127.9, '#ffd7e8', 26, 2.4);
  burst(state, 128.9, 127.9, '#bfe9f7', 20, 2);
}

function stageWarden(state) {
  // Frost Warden in ember autumn, summer heat forced in from the left.
  state.season = 'summer'; state.level = 18; state.hp = 452; state.maxHp = 520; state.mp = 88; state.maxMp = 140; state.gold = 1980;
  state.hero.x = 120; state.hero.y = 128;
  state.camera.x = 122.8; state.camera.y = 128;
  state.hero.scale = 1.3; state.hero.halo = true; state.hero.attackT = 0.2; state.hero.abilityT = 0.4;
  state.groundMode = { type: 'wave', x: 545, left: 'summer', right: 'autumn' };
  flipRegions(state, { spring: 12, summer: 14, autumn: 10, winter: 12 });
  setProgress(state, 58, 'Break the Frost Warden', 1, 0);
  recruit(state, 0); recruit(state, 1); recruit(state, 3);
  const spots = [[-2.5, 1.2], [1.9, 1.7], [-2.7, -0.5]]; spots.attacking = true;
  placeParty(state, spots);
  const warden = state.world.wardens.find(w => w.name === 'Frost Warden');
  state.boss = { ...warden, x: 126.2, y: 127.4, hp: 1240, maxHp: 2100 };
  state.extraProps.push(
    { kind: 'thornwall', x: 129.5, y: 131.7, w: 560, burning: true },
    { kind: 'house', x: 114.7, y: 127.9, w: 100, season: 'summer' },
  );
  trees(state, [
    [-7.5, -2.6, 'summer', 1.15], [-5.2, -3.8, 'summer', 0.95], [-8.8, 0.6, 'summer', 1],
    [8.8, -3.2, 'autumn', 1.2], [10.4, -0.6, 'autumn', 1.05], [7.6, 2.8, 'autumn', 0.9],
  ]);
  const wolf = spawnCreature(state.world.species[64], 123.4, 131.4); wolf.size = 1.05; wolf.hitFlash = 0; wolf.maxHp = null; wolf.kind = 'wolf'; wolf.facing = 1;
  state.extraProps.push(
    { kind: 'banner', x: 115.6, y: 130.2, scale: 0.9, season: 'summer' },
    { kind: 'banner', x: 131.8, y: 126.0, scale: 0.9, season: 'autumn' },
  );
  state.creatures = [wolf];
  state.floaters = [
    { x: 124.9, y: 124.9, text: '-248 ×2 SEASON BREAK', color: '#ffd23f', size: 40, life: 1.6, maxLife: 1.6 },
    { x: 121.9, y: 126.2, text: '-124', color: '#ffffff', size: 34, life: 1.6, maxLife: 1.6 },
    { x: 119.0, y: 127.9, text: '-96', color: '#ffc7dd', size: 30, life: 1.6, maxLife: 1.6 },
  ];
  burst(state, 125.8, 125.6, '#ffb703', 30, 3);
  burst(state, 126.2, 127.8, '#bfe9f7', 22, 2.4);
}

function stageMap(state) {
  // World map over live spring-town gameplay at the right edge.
  state.season = 'spring'; state.level = 14; state.hp = 386; state.maxHp = 430; state.mp = 96; state.maxMp = 120; state.gold = 1240;
  state.hero.scale = 1.18; state.hero.halo = true;
  state.camera.x = 122.6; state.camera.y = 128;
  state.groundMode = { type: 'split', x: 900, left: 'spring', right: 'spring' };
  flipRegions(state, { spring: 14, summer: 11, autumn: 12, winter: 11 });
  setProgress(state, 37, 'The Ice Lets Go', 1, 1);
  state.townsVisited = 11; state.flags.wardensDown = 3;
  state.mapOpen = true;
  recruit(state, 0); recruit(state, 1);
  placeParty(state, [[1.9, 1.2], [-1.6, 1.7]]);
  state.extraProps.push(
    { kind: 'house', x: 131.0, y: 125.2, w: 122, season: 'spring' },
    { kind: 'market', x: 131.2, y: 129.4, season: 'spring' },
    { kind: 'house', x: 130.4, y: 133.4, w: 104, season: 'spring' },
  );
  trees(state, [[4.6, -3.4, 'spring', 1.05], [3.4, 4.6, 'spring', 0.95]]);
  const npcCols = ['#ff7fb0', '#ffb703', '#f06423', '#7fd4ff', '#3f9e4d', '#c2437c'];
  state.extraNpcs = npcCols.map((color, i) => ({
    x: 129.7 + (i % 2) * 1.9, y: 126.2 + Math.floor(i / 2) * 2.6,
    color, phase: i * 1.3, scale: 0.84,
  }));
}

function stageFinale(state) {
  // Year Dragon payoff: four seasons restored, loot explosion, ending banner.
  state.season = 'spring'; state.level = 27; state.hp = 690; state.maxHp = 760; state.mp = 170; state.maxMp = 190; state.gold = 8420;
  state.hero.x = 124; state.hero.y = 128;
  state.camera.x = 127.0; state.camera.y = 128;
  state.hero.scale = 1.32; state.hero.halo = true; state.hero.attackT = 0.2;
  state.groundMode = { type: 'quadrants' };
  flipRegions(state, { spring: 12, summer: 12, autumn: 12, winter: 12 });
  setProgress(state, 141, 'Court chains complete', 16, 16);
  state.flags.wardensDown = 12; state.flags.ending = 'restore';
  state.banner = 'THE YEAR TURNS AGAIN · ENDING 1 OF 4';
  recruit(state, 0); recruit(state, 1); recruit(state, 3);
  placeParty(state, [[-2.6, 1.1], [-4.6, 0.2], [-2.4, -1.0]]);
  state.dragon = { x: 130.2, y: 128.4, name: 'Year Dragon' };
  state.extraProps.push(
    { kind: 'chest', x: 126.4, y: 132.0 },
    { kind: 'banner', x: 118.9, y: 131.4, scale: 1.0, season: 'autumn' },
    { kind: 'banner', x: 135.6, y: 131.4, scale: 1.0, season: 'summer' },
  );
  trees(state, [
    [-5.2, 3.6, 'autumn', 1.05], [9.6, 3.4, 'summer', 1.0], [-4.4, -3.2, 'winter', 0.95],
  ]);
  state.floaters = [
    { x: 126.4, y: 128.55, text: '+ Yearwheel Crown (legendary)', color: '#ffd23f', size: 33, life: 1.6, maxLife: 1.6 },
  ];
  burst(state, 126.4, 130.6, '#ffd23f', 34, 3.2);
  burst(state, 130.2, 126.2, '#ff7fb0', 24, 2.6);
}

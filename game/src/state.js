// Game state: hero, party, seasons per region, reputation, inventory, flags.
// Save/load is a JSON snapshot (localStorage in browser, plain object in sim).
import { buildWorld, regionAt, courtStandings } from './data.js';
import { nextSeason, TUNING } from './config.js';

export function createState(seed = 7) {
  const world = buildWorld(seed);
  const state = {
    seed, world, time: 0, dayPhase: 0.35, // 0 dawn .. 1 night
    hero: { x: 124, y: 124, vx: 0, vy: 0, facing: 1, scale: 1, attackT: 0, dashT: 0, hurtT: 0 },
    hp: 240, maxHp: 240, mp: 80, maxMp: 80, level: 1, xp: 0, gold: 120,
    yearcharge: 100, season: 'spring',
    party: [], activeQuests: [], trackedQuestId: null, questsDone: 0,
    reputation: { spring: 0, summer: 0, autumn: 0, winter: 0 },
    inventory: [world.items[0], world.items[70], world.items[140]],
    gear: { weapon: world.items[8], offhand: null, cloak: world.items[20], boots: null, helm: null, trinket: null },
    essences: { spring: 3, summer: 2, autumn: 2, winter: 3 },
    creatures: [], floaters: [], particles: [], toasts: [],
    wave: null, // {fromSeason,toSeason,x (screen px),regionId} while rotating
    banner: null, boss: null, dragon: null, mapOpen: false, journalOpen: false,
    inventoryOpen: false, shopOpen: false, dialogue: null, mount: false, riding: false,
    flags: { wardensDown: 0, ending: null, courtsFreed: 0 },
    camera: { x: 124, y: 124 }, weather: 'petals', shot: null,
  };
  return state;
}
export function heroRegion(state) { return regionAt(state.world.regions, state.hero.x, state.hero.y); }
export function standings(state) { return courtStandings(state.world.regions); }

// Rotate the current region to the next season. Free at a shrine, costs
// Yearcharge in the field — which season, where, when is the core decision.
export function rotateSeason(state, opts = {}) {
  const region = opts.region || heroRegion(state);
  const nearShrine = state.world.shrines.some(s => Math.hypot(s.x - state.hero.x, s.y - state.hero.y) < 4);
  if (!nearShrine && !opts.free) {
    if (state.yearcharge < TUNING.rotateCost) return { ok: false, reason: 'Yearcharge too low — visit a shrine' };
    state.yearcharge -= TUNING.rotateCost;
  }
  const from = region.season;
  const to = opts.to || nextSeason(from);
  region.season = to; region.court = to;
  state.season = to;
  state.wave = { fromSeason: from, toSeason: to, regionId: region.id, x: opts.waveX ?? 640, t: 0 };
  state.weather = { spring: 'petals', summer: 'sunmotes', autumn: 'leaves', winter: 'snow' }[to];
  return { ok: true, from, to, region };
}
export function recruit(state, companionId) {
  const c = state.world.companions[companionId];
  if (!c || c.recruited || state.party.length >= TUNING.partyMax) return false;
  c.recruited = true;
  state.party.push({ ...c, x: state.hero.x - 2, y: state.hero.y + 1, hp: 160, maxHp: 160, damage: 30, phase: companionId * 1.7 });
  return true;
}
export function buyItem(state, itemId) {
  const item = state.world.items[itemId];
  if (!item || state.gold < item.price) return false;
  state.gold -= item.price;
  state.inventory.push(item);
  if (item.slot && !state.gear[item.slot]) state.gear[item.slot] = item;
  return true;
}
export function craft(state, season) {
  if ((state.essences[season] || 0) < 3) return null;
  state.essences[season] -= 3;
  const item = state.world.items.find(i => i.season === season && i.rarity === 'epic');
  state.inventory.push(item);
  return item;
}
export function chooseEnding(state, endingId) {
  state.flags.ending = endingId;
  return endingId;
}
export function saveGame(state) {
  return JSON.stringify({
    seed: state.seed, hero: { x: state.hero.x, y: state.hero.y },
    hp: state.hp, maxHp: state.maxHp, mp: state.mp, level: state.level, xp: state.xp,
    gold: state.gold, yearcharge: state.yearcharge, season: state.season,
    regionSeasons: state.world.regions.map(r => r.season),
    questStates: state.world.quests.map(q => [q.state, q.progress]),
    activeQuests: state.activeQuests, trackedQuestId: state.trackedQuestId,
    questsDone: state.questsDone, reputation: state.reputation,
    inventoryIds: state.inventory.map(i => i.id),
    partyIds: state.party.map(p => p.id), flags: state.flags, essences: state.essences,
    wardenAlive: state.world.wardens.map(w => w.alive),
  });
}
export function loadGame(json) {
  const s = JSON.parse(json);
  const state = createState(s.seed);
  state.hero.x = s.hero.x; state.hero.y = s.hero.y;
  state.hp = s.hp; state.maxHp = s.maxHp; state.mp = s.mp; state.level = s.level;
  state.xp = s.xp; state.gold = s.gold; state.yearcharge = s.yearcharge; state.season = s.season;
  s.regionSeasons.forEach((season, i) => { state.world.regions[i].season = season; state.world.regions[i].court = season; });
  s.questStates.forEach(([st, prog], i) => { state.world.quests[i].state = st; state.world.quests[i].progress = prog; });
  state.activeQuests = s.activeQuests; state.trackedQuestId = s.trackedQuestId;
  state.questsDone = s.questsDone; state.reputation = s.reputation;
  state.inventory = s.inventoryIds.map(id => state.world.items[id]);
  for (const id of s.partyIds) recruit(state, id);
  state.flags = s.flags; state.essences = s.essences;
  s.wardenAlive.forEach((alive, i) => { state.world.wardens[i].alive = alive; });
  return state;
}

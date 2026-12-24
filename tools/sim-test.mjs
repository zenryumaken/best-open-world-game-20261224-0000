// Headless sim: asserts every shipped count + quest loop + season gates x4
// + Warden kill + ending reachable + save/load roundtrip. Run: node tools/sim-test.mjs
import assert from 'node:assert';
import { buildWorld, gateOpen, courtStandings } from '../game/src/data.js';
import { createState, rotateSeason, recruit, buyItem, craft, chooseEnding, saveGame, loadGame } from '../game/src/state.js';
import { acceptQuest, progressQuest, completeQuest, questCounts } from '../game/src/quests.js';
import { strike, seasonMultiplier, spawnCreature } from '../game/src/combat.js';
import { countTiles, walkable } from '../game/src/worldgen.js';
import { ENDINGS } from '../game/src/config.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`ok ${passed} - ${name}`); };

const world = buildWorld(7);
check('counts: 48 regions / 16 towns / 384 NPCs / 192 quests', () => {
  assert.equal(world.regions.length, 48);
  assert.equal(world.towns.length, 16);
  assert.equal(world.npcs.length, 384);
  assert.equal(world.quests.length, 192);
  assert.equal(new Set(world.regions.map(r => r.name)).size, 48);
  assert.equal(new Set(world.towns.map(t => t.name)).size, 16);
});
check('counts: 128 species / 12 Wardens / 72 shrines+dungeons / 240 landmarks / 256 items', () => {
  assert.equal(world.species.length, 128);
  assert.equal(world.wardens.length, 12);
  assert.equal(world.shrines.length, 72);
  assert.equal(world.shrines.filter(s => s.kind === 'dungeon').length, 24);
  assert.equal(world.landmarks.length, 240);
  assert.equal(world.items.length, 256);
  assert.equal(world.companions.length, 4);
  assert.equal(ENDINGS.length, 4);
});
check('world is 256x256=65536 tiles with water, forest, cliffs', () => {
  const counts = countTiles(7);
  assert.equal(counts.reduce((a, b) => a + b, 0), 65536);
  assert.ok(counts[2] > 500 && counts[1] > 500 && counts[3] > 100, JSON.stringify(counts));
});
check('four season quarters: standings sum to 48, 12 each at start', () => {
  const st = courtStandings(world.regions);
  assert.deepEqual(st, { spring: 12, summer: 12, autumn: 12, winter: 12 });
});
check('deterministic worldgen: same seed, same world', () => {
  const again = buildWorld(7);
  assert.equal(JSON.stringify(again.regions), JSON.stringify(world.regions));
  assert.equal(JSON.stringify(again.quests.map(q => q.title)), JSON.stringify(world.quests.map(q => q.title)));
});
check('quest loop: accept -> progress -> complete -> reward', () => {
  const s = createState(7);
  const gold0 = s.gold;
  assert.ok(acceptQuest(s, 0));
  const q = s.world.quests[0];
  for (let i = 0; i < q.need; i++) progressQuest(s, q.kind);
  assert.equal(q.state, 'complete');
  assert.ok(s.gold > gold0);
  assert.equal(questCounts(s).done, 1);
  assert.equal(questCounts(s).total, 192);
});
check('all 6 quest kinds completable', () => {
  const s = createState(7);
  const kinds = new Set();
  for (const q of s.world.quests) {
    if (kinds.has(q.kind)) continue;
    kinds.add(q.kind);
    acceptQuest(s, q.id);
    completeQuest(s, q.id);
    assert.equal(q.state, 'complete');
  }
  assert.equal(kinds.size, 6);
});
check('season gates x4 seasons: each gate opens only in its season', () => {
  const s = createState(7);
  const bySeason = {};
  for (const g of s.world.gates) {
    bySeason[g.opensIn] = (bySeason[g.opensIn] || 0) + 1;
    for (const season of ['spring', 'summer', 'autumn', 'winter']) {
      assert.equal(gateOpen(g, season), season === g.opensIn, `${g.id} in ${season}`);
    }
  }
  assert.deepEqual(Object.keys(bySeason).sort(), ['autumn', 'spring', 'summer', 'winter']);
});
check('walkable rules: ice/drought cross water, vines climb cliffs', () => {
  // find a water tile and a cliff tile
  let water = null, cliff = null;
  outer: for (let y = 4; y < 252; y++) for (let x = 4; x < 252; x++) {
    const { tileAt } = { tileAt: null };
    void tileAt;
    if (!water && !walkable(x, y, 'spring', 7) && walkable(x, y, 'winter', 7)) water = [x, y];
    if (!cliff && walkable(x, y, 'spring', 7) && !walkable(x, y, 'winter', 7)) cliff = [x, y];
    if (water && cliff) break outer;
  }
  assert.ok(water && cliff, `water=${water} cliff=${cliff}`);
});
check('rotate season: region flips, standings move, field cost applies', () => {
  const s = createState(7);
  s.hero.x = 18; s.hero.y = 24; // far from any shrine (free-rotate radius 4)
  const before = courtStandings(s.world.regions);
  const res = rotateSeason(s, { free: false });
  assert.ok(res.ok);
  assert.equal(s.yearcharge, 75);
  const after = courtStandings(s.world.regions);
  assert.equal(after[res.to], before[res.to] + 1);
  assert.equal(after[res.from], before[res.from] - 1);
  s.yearcharge = 0;
  assert.equal(rotateSeason(s).ok, false);
});
check('season-armour combat: opposite x2, same season regenerates', () => {
  assert.equal(seasonMultiplier('summer', 'winter'), 2);
  assert.equal(seasonMultiplier('winter', 'winter'), 0.4);
  assert.equal(seasonMultiplier('spring', 'winter'), 1);
  const warden = { hp: 1000, armourSeason: 'winter' };
  const hit = strike({ damage: 124 }, warden, 'summer');
  assert.equal(hit.damage, 248);
  assert.ok(hit.seasonBreak);
  assert.equal(warden.hp, 752);
});
check('Warden kill reachable with season-break strikes', () => {
  const s = createState(7);
  const warden = { ...s.world.wardens.find(w => w.name === 'Frost Warden') };
  let hits = 0;
  while (warden.hp > 0 && hits < 100) { strike({ damage: 140 }, warden, 'summer'); hits++; }
  assert.ok(warden.hp <= 0 && hits < 20, `hits=${hits}`);
});
check('creature spawn + party recruit + shop + craft', () => {
  const s = createState(7);
  const c = spawnCreature(s.world.species[0], 10, 10);
  assert.ok(c.hp > 0 && c.name.length > 3);
  assert.ok(recruit(s, 0) && recruit(s, 1) && recruit(s, 2));
  assert.equal(recruit(s, 3), false); // party cap 3
  s.gold = 5000;
  assert.ok(buyItem(s, 200));
  s.essences.spring = 3;
  assert.ok(craft(s, 'spring'));
});
check('ending reachable: all 4 endings selectable', () => {
  const s = createState(7);
  for (const e of ENDINGS) assert.equal(chooseEnding(s, e.id), e.id);
});
check('save/load roundtrip preserves progress', () => {
  const s = createState(7);
  acceptQuest(s, 3);
  completeQuest(s, 3);
  recruit(s, 1);
  s.level = 14; s.gold = 1240; s.hero.x = 90; s.hero.y = 80;
  rotateSeason(s, { free: true });
  const loaded = loadGame(saveGame(s));
  assert.equal(loaded.level, 14);
  assert.equal(loaded.gold, 1240);
  assert.equal(loaded.hero.x, 90);
  assert.equal(loaded.world.quests[3].state, 'complete');
  assert.equal(loaded.party.length, 1);
  assert.deepEqual(courtStandings(loaded.world.regions), courtStandings(s.world.regions));
});
console.log(`\nSEASONFALL sim: ${passed} checks passed`);

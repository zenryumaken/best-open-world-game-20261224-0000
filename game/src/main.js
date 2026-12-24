// SEASONFALL boot + fixed-step loop. Explore Vaelmere, talk, quest, rotate
// seasons to solve gates and break season-armour, fell 12 Wardens, face the
// Year Dragon and choose one of 4 endings.
import { createState, rotateSeason, recruit, buyItem, craft, chooseEnding, saveGame, loadGame, heroRegion } from './state.js';
import { render } from './render.js';
import { installInput, moveVector, keys, pressed, touch, consumePressed } from './input.js';
import { acceptQuest, progressQuest, gainXp } from './quests.js';
import { spawnCreature, updateCreature, strike } from './combat.js';
import { burst, floater, toast, updateJuice } from './juice.js';
import { seasonChord, hitSound, questSound, lootSound, toggleMute } from './audio.js';
import { stageShot } from './shots.js';
import { walkable } from './worldgen.js';
import { gateOpen } from './data.js';
import { ENDINGS } from './config.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
let state = createState(seed);
const shot = params.get('shot');
if (shot) stageShot(state, shot);
else {
  recruit(state, 0);
  acceptQuest(state, 0);
  toast(state, 'Q turns the year — melt, freeze, grow, burn');
}
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
installInput(canvas);
if (shot) {
  render(ctx, state); // frozen peak frame, deterministic
} else {
  let last = performance.now(), acc = 0;
  const frame = now => {
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    while (acc >= 1 / 60) { update(1 / 60); acc -= 1 / 60; }
    render(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function nearest(list, maxDist) {
  let best = null, bd = maxDist;
  for (const e of list) {
    const d = Math.hypot(e.x - state.hero.x, e.y - state.hero.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
function spawnNear() {
  if (state.creatures.length >= 7) return;
  const region = heroRegion(state);
  const pool = state.world.species.filter(s => s.season === region.season);
  const sp = pool[Math.floor(Math.abs(Math.sin(state.time * 12.9898)) * pool.length) % pool.length];
  const a = state.time * 2.399;
  state.creatures.push(spawnCreature(sp, state.hero.x + Math.cos(a) * 9, state.hero.y + Math.sin(a) * 6));
}
function doRotate() {
  const res = rotateSeason(state);
  if (!res.ok) { toast(state, res.reason); return; }
  seasonChord(res.to);
  state.hero.halo = true;
  burst(state, state.hero.x, state.hero.y, '#ffd23f', 30, 3.4);
  floater(state, state.hero.x, state.hero.y - 2.4, `+${res.to.toUpperCase()}`, '#ffffff', 40);
  toast(state, `${res.region.name} is now ${res.to}`);
  progressQuest(state, 'season-puzzle');
  const gate = state.world.gates.find(g => gateOpen(g, res.to));
  if (gate) toast(state, `Open: ${gate.name} — ${gate.hint}`);
}
function doAttack(ability) {
  state.hero.attackT = 0.28;
  if (ability) {
    if (state.mp < 18) { toast(state, 'Not enough MP'); return; }
    state.mp -= 18; state.hero.abilityT = 0.4;
  }
  const targets = [...state.creatures];
  const warden = nearest(state.world.wardens.filter(w => w.alive), 4.2);
  if (warden) targets.push(warden);
  const hit = nearest(targets, ability ? 3.4 : 2.2);
  if (!hit) return;
  hitSound();
  const base = 46 + state.level * 5 + (ability ? 55 : 0);
  const res = strike({ damage: base }, hit, state.season);
  hit.hitFlash = 0.18;
  state.shake = res.seasonBreak ? 9 : 4;
  floater(state, hit.x, hit.y - 1.6,
    res.seasonBreak ? `-${res.damage} ×2 SEASON BREAK` : `-${res.damage}`,
    res.seasonBreak ? '#ffd23f' : '#ffffff', res.seasonBreak ? 36 : 28);
  burst(state, hit.x, hit.y, res.seasonBreak ? '#ffd23f' : '#ffffff', 16, 2.6);
  if (res.killed) killTarget(hit);
}
function killTarget(hit) {
  burst(state, hit.x, hit.y, '#ffd23f', 34, 3.6);
  lootSound();
  if (hit.armourSeason && hit.name && hit.name.includes('Warden')) {
    hit.alive = false;
    state.flags.wardensDown++;
    state.gold += 400; gainXp(state, 600);
    state.banner = `${hit.name.toUpperCase()} FALLS · ${state.flags.wardensDown}/12 WARDENS`;
    toast(state, state.flags.wardensDown >= 12 ? 'The Year Dragon wakes at the calendar throne (centre)' : 'Warden down — +400 gold');
    progressQuest(state, 'hunt', 5);
    if (state.flags.wardensDown >= 12) {
      state.dragon = { x: 132, y: 126, name: 'Year Dragon', hp: 3200, maxHp: 3200, armourSeason: 'winter' };
    }
  } else {
    state.creatures = state.creatures.filter(c => c !== hit);
    const gold = 12 + state.level * 2;
    state.gold += gold; gainXp(state, 34);
    state.essences[hit.season] = (state.essences[hit.season] || 0) + 1;
    floater(state, hit.x, hit.y - 2.2, `+${gold} gold · ${hit.season} essence`, '#ffe45e', 24);
    progressQuest(state, 'hunt');
    progressQuest(state, 'gather');
  }
  state.yearcharge = Math.min(100, state.yearcharge + 14);
}
function doInteract() {
  const npc = nearest(state.world.npcs, 2.6);
  const town = nearest(state.world.towns, 9);
  const shrine = nearest(state.world.shrines, 3);
  if (state.dragon && Math.hypot(state.dragon.x - state.hero.x, state.dragon.y - state.hero.y) < 7 && state.flags.wardensDown >= 12) {
    const ending = ENDINGS[state.flags.courtsFreed % 4];
    chooseEnding(state, ending.id);
    state.banner = `${ending.title} · ENDING ${ENDINGS.indexOf(ending) + 1} OF 4`;
    toast(state, ending.text);
    burst(state, state.hero.x, state.hero.y, '#ffd23f', 48, 4);
    return;
  }
  if (npc) {
    state.dialogue = { name: `${npc.name} · ${npc.role}`, line: npc.lines[0] };
    const quest = state.world.quests.find(q => q.giverId === npc.id && q.state === 'available');
    if (quest && acceptQuest(state, quest.id)) { toast(state, `Quest: ${quest.title}`); questSound(); }
    progressQuest(state, 'deliver'); progressQuest(state, 'escort'); progressQuest(state, 'rescue');
    const companion = state.world.companions.find(c => !c.recruited && town && c.court === town.court);
    if (companion && state.party.length < 3 && recruit(state, companion.id)) {
      toast(state, `${companion.name} joins your party — ${companion.ability}`);
    }
    return;
  }
  if (shrine && shrine.kind === 'dungeon') {
    if (gateOpen({ opensIn: shrine.gateSeason }, state.season)) {
      state.gold += 180; lootSound();
      toast(state, `${shrine.name}: chest opened +180 gold`);
      progressQuest(state, 'season-puzzle');
    } else toast(state, `${shrine.name} sealed — needs ${shrine.gateSeason}`);
    return;
  }
  if (town) {
    state.shopOpen = !state.shopOpen;
    if (state.shopOpen) {
      const affordable = [...state.world.items].reverse().find(i => i.price <= state.gold);
      if (affordable && buyItem(state, affordable.id)) toast(state, `Bought ${affordable.name}`);
    }
    state.hp = state.maxHp; state.mp = state.maxMp;
    toast(state, `${town.name} — rested, HP/MP restored`);
  }
}
function update(dt) {
  state.time += dt;
  state.dayPhase = (state.dayPhase + dt / 240) % 1;
  const p = consumePressed();
  if (p.has('q') || touch.buttons.rotate) doRotate();
  if (p.has(' ') || p.has('j') || touch.buttons.attack) doAttack(false);
  if (p.has('k')) doAttack(true);
  if (p.has('e') || touch.buttons.interact) doInteract();
  if (p.has('tab')) state.mapOpen = !state.mapOpen;
  if (p.has('i')) state.inventoryOpen = !state.inventoryOpen;
  if (p.has('m')) toast(state, toggleMute() ? 'Sound off' : 'Sound on');
  if (p.has('c')) { const item = craft(state, state.season); toast(state, item ? `Crafted ${item.name}` : 'Need 3 season essences to craft (C)'); }
  if (p.has('r')) { state.riding = !state.riding && state.flags.wardensDown >= 1; toast(state, state.riding ? 'Riding the stag' : 'On foot'); }
  if (p.has('f')) { try { localStorage.setItem('seasonfall-save', saveGame(state)); toast(state, 'Saved (F) · G loads'); } catch { toast(state, 'Save unavailable'); } }
  if (p.has('g')) {
    try {
      const raw = localStorage.getItem('seasonfall-save');
      if (raw) { state = loadGame(raw); toast(state, 'Loaded'); }
    } catch { toast(state, 'No save found'); }
  }
  if (state.dialogue && (p.has('e') || moveVector().dx || moveVector().dy)) {
    if (!p.has('e')) state.dialogue = null;
  }
  const { dx, dy } = moveVector();
  const dashing = keys.has('shift');
  const speed = (dashing ? 11 : 4.6) * (state.riding ? 1.7 : 1);
  const nx = state.hero.x + dx * speed * dt;
  const ny = state.hero.y + dy * speed * dt;
  const season = heroRegion(state).season;
  if (walkable(nx, state.hero.y, season, state.seed)) state.hero.x = Math.max(2, Math.min(254, nx));
  if (walkable(state.hero.x, ny, season, state.seed)) state.hero.y = Math.max(2, Math.min(254, ny));
  if (dx) state.hero.facing = dx > 0 ? 1 : -1;
  if (state.hero.attackT > 0) state.hero.attackT -= dt;
  if (state.hero.abilityT > 0) state.hero.abilityT -= dt;
  state.season = season;
  state.camera.x += (state.hero.x - state.camera.x) * Math.min(1, dt * 5);
  state.camera.y += (state.hero.y - state.camera.y) * Math.min(1, dt * 5);
  state.party.forEach((c, i) => {
    const tx = state.hero.x - state.hero.facing * (1.6 + i * 0.9);
    const ty = state.hero.y + 0.8 + i * 0.7;
    c.x += (tx - c.x) * Math.min(1, dt * 3.4);
    c.y += (ty - c.y) * Math.min(1, dt * 3.4);
    c.attacking = state.hero.attackT > 0;
  });
  if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) spawnNear();
  for (const c of [...state.creatures]) {
    const dist = updateCreature(c, state.hero, dt);
    if (dist < 1.1 && state.time % 1 < dt) {
      state.hp -= Math.max(1, c.damage - state.level);
      state.shake = 5;
      if (state.hp <= 0) { state.hp = state.maxHp; state.hero.x = 128; state.hero.y = 128; toast(state, 'You wake at the Four Corners shrine'); }
    }
    if (dist > 16) state.creatures = state.creatures.filter(x => x !== c);
  }
  const warden = nearest(state.world.wardens.filter(w => w.alive), 9);
  state.boss = warden ? { ...warden, maxHp: warden.hp > 900 ? warden.hp : 900 } : null;
  if (state.boss && !state.boss.maxHp) state.boss.maxHp = state.boss.hp;
  state.mp = Math.min(state.maxMp, state.mp + dt * 3);
  state.yearcharge = Math.min(100, state.yearcharge + dt * 1.2);
  updateJuice(state, dt);
}

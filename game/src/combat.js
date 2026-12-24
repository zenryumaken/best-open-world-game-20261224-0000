// Combat: season-armour is the decision. Hit a creature with the opposite
// season for x2 SEASON BREAK; hit it in its own season and it regenerates.
import { OPPOSITE } from './config.js';

export function seasonMultiplier(attackSeason, armourSeason) {
  if (OPPOSITE[armourSeason] === attackSeason) return 2;
  if (attackSeason === armourSeason) return 0.4;
  return 1;
}
export function strike(attacker, defender, attackSeason) {
  const mult = seasonMultiplier(attackSeason, defender.armourSeason || defender.season);
  const damage = Math.round((attacker.damage || 40) * mult);
  defender.hp -= damage;
  if (mult === 0.4) defender.hp += Math.round(damage * 0.8); // same-season regen
  return { damage, mult, seasonBreak: mult === 2, killed: defender.hp <= 0 };
}
export function spawnCreature(species, x, y) {
  return {
    speciesId: species.id, name: species.name, season: species.season,
    armourSeason: species.season, archetype: species.archetype,
    x, y, hp: species.hp, maxHp: species.hp, damage: species.damage,
    speed: species.speed, behaviour: species.behaviour, size: species.size,
    vx: 0, vy: 0, hitFlash: 0, phase: (x * 7 + y * 13) % 6.28,
  };
}
export function updateCreature(c, hero, dt) {
  const dx = hero.x - c.x, dy = hero.y - c.y;
  const dist = Math.hypot(dx, dy) || 1;
  let mx = 0, my = 0;
  if (c.behaviour === 'chase' && dist < 7) { mx = dx / dist; my = dy / dist; }
  else if (c.behaviour === 'flee' && dist < 5) { mx = -dx / dist; my = -dy / dist; }
  else if (c.behaviour === 'ambush' && dist < 3.5) { mx = dx / dist; my = dy / dist; }
  else { mx = Math.cos(c.phase) * 0.3; my = Math.sin(c.phase * 1.3) * 0.3; }
  if (dist > 0.9) { c.x += mx * c.speed * dt; c.y += my * c.speed * dt; }
  c.phase += dt * 2;
  if (c.hitFlash > 0) c.hitFlash -= dt;
  return dist;
}
export function partyDamage(state) {
  return state.party.reduce((sum, c) => sum + 18 + state.level * 2, 0);
}

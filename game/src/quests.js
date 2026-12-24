// Quest engine: accept -> track -> progress -> complete -> reward, for all
// 192 quests. Pure state transitions so the sim can prove the full loop.
export function acceptQuest(state, questId) {
  const q = state.world.quests[questId];
  if (!q || q.state !== 'available') return false;
  q.state = 'active'; q.progress = 0;
  if (!state.activeQuests.includes(questId)) state.activeQuests.push(questId);
  state.trackedQuestId = questId;
  return true;
}
export function progressQuest(state, kind, amount = 1) {
  let advanced = null;
  for (const id of state.activeQuests) {
    const q = state.world.quests[id];
    if (q.state === 'active' && q.kind === kind && q.progress < q.need) {
      q.progress = Math.min(q.need, q.progress + amount);
      advanced = q;
      if (q.progress >= q.need) completeQuest(state, id);
      break;
    }
  }
  return advanced;
}
export function completeQuest(state, questId) {
  const q = state.world.quests[questId];
  if (!q || q.state !== 'active') return null;
  q.state = 'complete'; q.progress = q.need;
  state.activeQuests = state.activeQuests.filter(id => id !== questId);
  state.gold += q.rewardGold;
  gainXp(state, q.rewardXp);
  state.questsDone++;
  const town = state.world.towns[q.townId];
  if (town) state.reputation[town.court] = (state.reputation[town.court] || 0) + 2;
  if (state.trackedQuestId === questId) state.trackedQuestId = state.activeQuests[0] ?? null;
  return q;
}
export function gainXp(state, xp) {
  state.xp += xp;
  while (state.level < 30 && state.xp >= state.level * 120) {
    state.xp -= state.level * 120;
    state.level++;
    state.maxHp += 18; state.hp = state.maxHp;
    state.maxMp += 6; state.mp = state.maxMp;
  }
}
export function trackedQuest(state) {
  if (state.trackedQuestId == null) return null;
  return state.world.quests[state.trackedQuestId] || null;
}
export function questCounts(state) {
  let done = 0, active = 0;
  for (const q of state.world.quests) {
    if (q.state === 'complete') done++;
    else if (q.state === 'active') active++;
  }
  return { done, active, total: state.world.quests.length };
}

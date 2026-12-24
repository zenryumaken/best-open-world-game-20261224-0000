# SEASONFALL — turn the year to melt, freeze, grow & burn: 48 regions, 16 towns, 192 quests, 12 Wardens

[![Make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounties/best-open-world-game-20261224-0000)
[![Rank](https://make.fun/badge/best-open-world-game-20261224-0000/zenryumaken/best-open-world-game-20261224-0000/rank.svg)](https://make.fun/bounties/best-open-world-game-20261224-0000/leaderboard)
[![Reward](https://make.fun/badge/best-open-world-game-20261224-0000/zenryumaken/best-open-world-game-20261224-0000/reward.svg)](https://make.fun/bounties/best-open-world-game-20261224-0000/leaderboard)

The year broke into four seasons at once. Spring, summer, autumn and winter
rule four quarters of Vaelmere at the same time, and the four Season Courts
war over the borderlands. You are the Yearbearer, carrying the stolen
Yearwheel: spin it and a season wave sweeps the land — lakes freeze into
bridges or thaw for caravans, vines grow up cliffs, thornwalls burn,
rivers drop in drought, waterfalls freeze into stairs.

Every zone, quest and enemy has a season answer and a season cost. Hit a
Frost Warden in forced summer heat for ×2 SEASON BREAK; fight it in winter
and it regenerates. Rotating is free at shrines, costly (Yearcharge) in the
field, so *which season, where, when* is the core decision.

## The world

- 48 named regions in 4 season quarters (256×256 = 65,536 tiles), 16 towns,
  384 named NPCs with roles and dialogue, 4 recruitable companions
- 192 quests (16 town chains × 6 + 96 contracts): accept → track → complete
  → reward, with journal and quest tracker
- 128 creature species (32 per season), 12 Warden bosses with season-armour,
  the Year Dragon finale and 4 endings (restore the year / crown one season /
  break the wheel / become the fifth season)
- 72 shrines & mini-dungeons, 240 landmarks, 256 loot items, levels 1–30,
  6 gear slots, crafting from season essences, shops, court reputation,
  rideable stag, day/night, per-season weather, minimap + world map,
  inventory, save/load

## Run

```sh
node serve.ts          # then open http://localhost:8080
```

Plain canvas, no libraries, no network, no external assets. Deterministic
seeded worldgen (`?seed=7` default).

## Controls

WASD/arrows move · Space/J attack · K season ability · Shift dash ·
E interact/talk · Q rotate season · Tab world map · I inventory ·
C craft · R ride stag (after first Warden) · F save · G load · M mute.
Touch: left stick zone + on-screen action zones.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Copies `game/` + `screenshots/` to the output dir and writes `dossier.json`
via the vendored make.fun library. Screenshots are staged real game states
(`?shot=cover|warden|map|finale&seed=7`, see `shots.json`); regenerate with
`node tools/shots.mjs`, verify counts and systems with `node tools/sim-test.mjs`.

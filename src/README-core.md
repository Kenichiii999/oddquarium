# Oddquarium Core — `src/core.js` (Adventure 1.0.0, Level 1)

Pure-logic ES module. **No Phaser, no DOM.** The scene layer owns rendering,
physics, positions and input; core owns state, economy, hunger/growth,
enemy/chest timers, completion, and exact save/resume.

Design source: `~/workspace/oddquarium/DESIGN-LEVEL1.md` +
`CHECKLIST-KURANG-SEBELUM-BUILD.md` (baseline approved 2026-12-26, playtest
numbers — not final balance).

## Quick start

```js
import { OddquariumCore } from './core.js';

const core = new OddquariumCore();        // uses localStorage if present
core.load();                              // restore profile + exact run (paused)
core.resumeAdventure();                   // Adventure button: resume last run
core.unpause();                           // scene ready -> gameplay runs

// per frame:
const events = core.tick(dtSeconds);      // spawn drops/enemies/chest, hunger...
for (const e of events) { /* play sfx, spawn sprites: e.type */ }

// player actions (all return {ok, reason?, ...}, never throw for gameplay):
core.dropPellet({x, y});                  // free pellet
core.eatPellet(fishId, pelletId);         // scene detects fish reaches pellet
core.collectDrop(dropId);                 // tap or Sapu: {by:'sapu'}
core.buyFish('jam'); core.buyEgg(); core.buyKeyPiece(); core.buyUpgrade('senter');
core.tapEnemy();                          // Senter tap
core.enemyEatsFish(fishId);               // scene: sedot swallowed / mochi grabbed
core.enemyCutsPellet(pelletId);           // gunting
core.tapChest();
core.pause();                             // panel open / tab hidden / exit
core.finishStage();                       // after 'complete', player taps Lanjut
```

State is plain JSON: `core.profile` (permanent) and `core.run` (current
stage). Fish/drop/pellet objects carry scene-owned `x/y/vx/vy/facing`
verbatim so resume restores positions exactly; core never moves anything.

## API

### Constants (frozen tables)
`CORE_VERSION`, `SAVE_VERSION`, `SAVE_KEYS`, `FISH`, `FISH_ORDER`, `EGG_ODDS`,
`KEY_PIECES` (`kepala/batang/gigi`), `STAGES` (1–6: capacity, eggPrice,
keyPrices, upgradeFactor, parTime, enemyInterval, enemies, extraGoal),
`MAX_STAGE`, `START_COINS`, `HUNGER`, `PELLET`, `DROP_LIFETIME`, `UPGRADES`,
`UPGRADE_ORDER`, `HELPERS`, `ENEMIES`, `CHEST`, `SHELL_REWARDS`, `ESCALATION`.

### Pure helpers
`mulberry32(seed)`, `unlockedFishForStage(stage)`, `helpersForStage(stage)`,
`helperStrength(id, stage)`, `upgradePrice(id, level, stage)`,
`eggProbabilities(stage)`, `rollEggSpecies(stage, rand)`,
`growthStageOf(points)`, `createProfile()`, `createRun(stage, seed)`,
`createMemoryStorage()`.

### `OddquariumCore`
Constructor opts: `{storage, rand, now}` — storage is any
localStorage-like `{getItem,setItem,removeItem}`; `rand` overrides RNG
(tests); `now` only stamps `savedAt`.

- Lifecycle: `startStage(stage, {seed, force})`, `resumeAdventure()`,
  `pause()`, `unpause()`, `abandonRun()`, `retryStage()`, `finishStage()`
- Shop: `shopState()`, `buyFish(species, pos)`, `buyEgg(pos)`,
  `buyKeyPiece()`, `buyUpgrade(id)`
- Feeding: `dropPellet(pos, {golden})`, `eatPellet(fishId, pelletId)`,
  `wantsFood(fish)`, `isHungry(fish)`, `pelletCapacity()`
- Drops/enemies/chest: `collectDrop(id, {by})`, `tapEnemy()`,
  `enemyEatsFish(fishId)`, `enemyCutsPellet(pelletId)`, `tapChest()`,
  `senterDamage()`, `hungerDrain()`, `escalationLevel()`, `extraGoalMet()`,
  `isComplete()`, `aliveFish()`
- Simulation: `tick(dt)` → events array (also `drainEvents()` for actions
  taken outside tick)
- Snapshots: `hudState()`, `stageSelectState()`
- Persistence: `save()`, `load()`, `serialize()`, `exportSave()`,
  `importSave(json)`, `wipeSave()`

Failure reasons are stable strings: `no-run`, `unknown-stage`,
`stage-locked`, `stage-complete`, `stage-failed`, `unknown-fish`,
`tier-locked`, `tank-full`, `not-enough-coins`, `key-complete`,
`unknown-upgrade`, `upgrade-maxed`, `pellet-capacity`, `no-golden-pellet`,
`unknown-pellet`, `eat-cooldown`, `unknown-drop`, `no-enemy`, `no-gunting`,
`no-chest`, `not-complete`, `reward-already-claimed`, `corrupt-save`,
`storage-error`.

### Events (`tick()` return + `drainEvents()`)
`stage-started`, `helper-unlocked`, `fish-hatched`, `fish-bought`,
`egg-hatched`, `key-piece-bought`, `upgrade-bought`, `pellet-dropped`,
`fish-ate`, `fish-grew`, `drop-spawned`, `drop-collected`, `drop-expired`,
`pellet-expired`, `pellet-cut`, `enemy-spawned` (with Bel
`warningSeconds`/`showsDirection`), `enemy-hit`, `enemy-defeated`,
`mochi-caught-fish`, `chest-appeared`, `chest-tapped`, `chest-opened`,
`fish-died` (`cause: starved|sedot|gunting|mochi`), `stage-complete`,
`stage-failed`, `stage-finished`.

## Rules implemented (locked baseline)

- **Stage reset:** 100 coins + 1 Sendok (Anak, fullness 40), upgrades Lv0,
  key 0/3. Permanent: shells (Kerang), unlocked stage, completed stages,
  helpers, Fishdex seen, settings, stats.
- **Fish/drop:** Sendok 50 → bronze 10/6s; Jam 150 → silver 20/8s; Lampu
  400 → gold 35/10s; Celengan 800 → burst 4× medal 30/30s; Koper 1800 →
  sticker 80/12s, 10% pearl 150. Growth multiplier Anak ×1 / Remaja ×1.5 /
  Dewasa ×2.5 (rounded; sprite tahap akhir tetap sprite Raja, id internal `raja`).
- **Egg:** 75/100/125/150/150/150 by stage; odds 55/25/12/6/2 renormalized
  over tiers unlocked in that stage; always hatches Anak.
- **Golden key:** 3 pieces in order, prices per stage S1 100/200/300 …
  S6 2500/5000/8000. Extra goals: S3 defeat 2 Sedot, S6 survive 3 Mochi
  paw attacks (driven off counts; a caught fish does not). Key + extra goal
  in any order → `complete`.
- **Hunger/growth:** fullness 0–100, drain 100/65 per s (full→death ≈65s),
  hatchling 40, eat cooldown 5s, growth Anak→Remaja 6 pts, →Dewasa 18 total.
  Non-Dewasa fish seek pellets even when not hungry; hungry fish are the
  scene's targeting priority (`isHungry` / `wantsFood`).
- **Pellets free**, limited by floating capacity only. Fullness
  30/40/50/65 and growth 1/2/3/5 by pellet level; golden pellet = full +
  10 growth pts (inventory from chests, `run.goldenPellets`).
- **Upgrades** (reset per stage, base × stage factor 1/1.5/2/3/4/5):
  Pelet 100/250/500, Senter 150/350/700 (damage Lv0-3 = 1/1.5/2/3), Kapasitas Pelet
  80/200/400 (cap 8/12/16), Filter Air 200/500/1000 (hunger interval
  +30/+60/+100%, never slows growth).
- **Helpers** free/permanent: Sapu from start, Kipas S3 (pellet fall slow
  30→40→50→65%), Bel S5 (warning 3s → 5s + direction at S6). Sapu speed/
  range rise per stage (`helperStrength`).
- **Enemies:** Sedot S3+ HP 20, Gunting S5+ HP 16 (cuts pellets), Mochi paw S6 HP 18.
  Spawn timers per stage; **anti-farming escalation**: +1 level/minute →
  spawn interval ×0.85/level (min 15s), enemy HP +2/level.
- **Chest:** S2+, ~every 90s, never while an enemy is active, 5 taps.
  Loot: coins / Kerang 3–5 / golden pellet / rare free egg.
- **Complete = calm tank:** status `complete` stops hunger, enemies and
  chest; collected drops gain 0 (coins not counted). `finishStage()` awards
  Kerang once (+10 first clear, +5 if within par time), unlocks next stage
  + its helper, clears the run. Replay clear pays reduced Kerang.
- **Fail:** all fish dead → `failed`, no penalty; `retryStage()` restarts.
- **Save/resume exact:** profile and run stored separately
  (`oddquarium.profile.v1` / `oddquarium.run.v1`), both versioned.
  **Offline = pause:** `savedAt` is informational; elapsed, hunger, timers,
  enemy, chest, positions and even the RNG sequence restore exactly and
  never advance while closed. Loaded runs always start `paused`. `tick()`
  is a no-op unless `playing`, and dt is clamped to 1s against tab-switch
  hitches (scene should still auto-pause on `visibilitychange`).
  Corrupt/tampered saves are sanitized (clamped/filtered), never crash.

## Assumptions (design left these open — tune at playtest, all in one place)

Marked `[ASSUMPTION]` in code: Koper pearl replaces the sticker (not in
addition); egg odds renormalize over unlocked tiers; Lv0 pellet capacity 5;
pellet lifetime 10s, drop lifetime 12s; hungry/critical
thresholds 30/15; Mochi = 40% of S6 spawns
until goal met; enemy intervals S3–S6 = 50/45/40/35s ±20% jitter;
escalation numbers; chest loot weights (55% 75 coins / 25% Kerang 3–5 /
15% golden pellet / 5% free egg; free egg → 5 Kerang if tank full);
par times 180–480s for the fast bonus; replay Kerang +2; Sapu/Kipas numeric
strengths beyond the design's stated arc.

## Tests

```bash
cd ~/workspace/oddquarium-build && node --test tests/core.test.mjs
# 21 tests: economy tables, egg odds, shop, capacity, hunger/growth,
# completion + extra goals, escalation, chest, exact save/resume, sanitization
```

`src/package.json` (`{"type":"module"}`) exists so Node treats `src/*.js`
as ESM for tests; harmless under Vite/Phaser bundlers.

// Oddquarium Adventure 1.0.0 — Core logic (Level 1: Akuarium Rumah)
// Pure ES module. NO Phaser / DOM dependency: the scene layer owns rendering,
// physics, positions and input; this file owns state, economy, hunger/growth,
// enemies/chest timers, stage completion, and exact save/resume.
//
// Design source: ~/workspace/oddquarium/DESIGN-LEVEL1.md +
// CHECKLIST-KURANG-SEBELUM-BUILD.md (baseline approved by Kenichi 2026-12-26,
// playtest numbers, NOT final balance). Every number the design locks is
// marked [LOCKED]; numbers the design leaves open are marked [ASSUMPTION]
// and listed again in README-core.md so playtest can tune them in one place.

export const CORE_VERSION = '1.0.0';
export const SAVE_VERSION = 1;
export const SAVE_KEYS = Object.freeze({
  profile: 'oddquarium.profile.v1',
  run: 'oddquarium.run.v1',
});

// ---------------------------------------------------------------------------
// Locked baseline tables [LOCKED 2026-12-26]
// ---------------------------------------------------------------------------

export const FISH = Object.freeze({
  sendok: Object.freeze({
    id: 'sendok', name: 'Ikan Sendok', tier: 'common', unlockStage: 1,
    price: 50, dropKind: 'bronze', dropValue: 10, dropInterval: 6, dropCount: 1,
  }),
  jam: Object.freeze({
    id: 'jam', name: 'Ikan Jam Dinding', tier: 'uncommon', unlockStage: 2,
    price: 150, dropKind: 'silver', dropValue: 20, dropInterval: 8, dropCount: 1,
  }),
  lampu: Object.freeze({
    id: 'lampu', name: 'Ikan Lampu Meja', tier: 'rare', unlockStage: 3,
    price: 400, dropKind: 'gold', dropValue: 35, dropInterval: 10, dropCount: 1,
  }),
  celengan: Object.freeze({
    id: 'celengan', name: 'Ikan Celengan', tier: 'epic', unlockStage: 4,
    price: 800, dropKind: 'medal', dropValue: 30, dropInterval: 30, dropCount: 4, // burst 4x30=120
  }),
  koper: Object.freeze({
    id: 'koper', name: 'Ikan Koper', tier: 'legendary', unlockStage: 5,
    price: 1800, dropKind: 'sticker', dropValue: 80, dropInterval: 12, dropCount: 1,
    pearlChance: 0.10, pearlValue: 150, // 10% of drops are a pearl instead of a sticker [ASSUMPTION: instead-of, not in addition]
  }),
});
export const FISH_ORDER = Object.freeze(['sendok', 'jam', 'lampu', 'celengan', 'koper']);

// Egg odds per tier [LOCKED]; renormalized over tiers unlocked in the stage.
export const EGG_ODDS = Object.freeze({ sendok: 55, jam: 25, lampu: 12, celengan: 6, koper: 2 });

export const KEY_PIECES = Object.freeze(['kepala', 'batang', 'gigi']);

// Per-stage config. keyPrices / eggPrice / capacity [LOCKED].
// parTime, enemyInterval: [ASSUMPTION] playtest values (stage target 3-6 min).
export const STAGES = Object.freeze({
  1: Object.freeze({ stage: 1, capacity: 4,  eggPrice: 75,  keyPrices: Object.freeze([100, 200, 300]),    upgradeFactor: 1,   parTime: 180, enemyInterval: 0,  enemies: Object.freeze([]),                 extraGoal: null }),
  2: Object.freeze({ stage: 2, capacity: 6,  eggPrice: 100, keyPrices: Object.freeze([200, 400, 600]),    upgradeFactor: 1.5, parTime: 240, enemyInterval: 0,  enemies: Object.freeze([]),                 extraGoal: null }),
  3: Object.freeze({ stage: 3, capacity: 8,  eggPrice: 125, keyPrices: Object.freeze([400, 800, 1200]),   upgradeFactor: 2,   parTime: 300, enemyInterval: 50, enemies: Object.freeze(['sedot']),          extraGoal: Object.freeze({ type: 'sedotKills', target: 2 }) }),
  4: Object.freeze({ stage: 4, capacity: 10, eggPrice: 150, keyPrices: Object.freeze([800, 1500, 2500]),  upgradeFactor: 3,   parTime: 360, enemyInterval: 45, enemies: Object.freeze(['sedot']),          extraGoal: null }),
  5: Object.freeze({ stage: 5, capacity: 12, eggPrice: 150, keyPrices: Object.freeze([1500, 3000, 5000]), upgradeFactor: 4,   parTime: 420, enemyInterval: 40, enemies: Object.freeze(['sedot', 'gunting']), extraGoal: null }),
  6: Object.freeze({ stage: 6, capacity: 14, eggPrice: 150, keyPrices: Object.freeze([2500, 5000, 8000]), upgradeFactor: 5,   parTime: 480, enemyInterval: 35, enemies: Object.freeze(['sedot', 'gunting', 'mochi']), extraGoal: Object.freeze({ type: 'mochiSurvived', target: 3 }) }),
});
export const MAX_STAGE = 6;

export const START_COINS = 100; // [LOCKED] + 1 Common fish, upgrades reset to Lv0

// Hunger / growth [LOCKED]: full(100) -> death in ~65s; hatchling starts at 40.
export const HUNGER = Object.freeze({
  max: 100,
  hatchFullness: 40,
  drainPerSecond: 100 / 65,
  seekAt: 65,     // fullness di bawah ini ikan mengejar pelet; >= ini kenyang -> wander (keputusan Kenichi 2026-12-27)
  hungryAt: 30,   // pale tint threshold [ASSUMPTION]
  criticalAt: 15, // urgent threshold [ASSUMPTION]
  eatCooldown: 5, // seconds [LOCKED]
  growthToDewasa: 6,          // growth points [LOCKED]
  growthToRajaTotal: 18,      // 6 + 12 [LOCKED]
  dropMultiplier: Object.freeze({ anak: 1, dewasa: 1.5, raja: 2.5 }), // [LOCKED]
});

// Pellets are FREE [LOCKED]; limited only by floating capacity.
// Index = pellet upgrade level 0..3.
export const PELLET = Object.freeze({
  fullness: Object.freeze([30, 40, 50, 65]),   // [LOCKED]
  growthPoints: Object.freeze([1, 2, 3, 5]),   // [LOCKED]
  goldenGrowthPoints: 10,                      // golden pellet: full + 10 pts [LOCKED]
  baseCapacity: 5,                             // [ASSUMPTION] Lv0 floating cap (upgrade gives 8/12/16)
  lifetime: 10,                                // seconds before a pellet dissolves [ASSUMPTION]
});
export const DROP_LIFETIME = 12; // seconds before an uncollected drop sinks away [ASSUMPTION]

// Upgrades: 4 tracks x 3 levels, reset every stage [LOCKED prices x stage factor].
export const UPGRADES = Object.freeze({
  pellet:   Object.freeze({ id: 'pellet',   name: 'Pelet',            basePrices: Object.freeze([100, 250, 500]) }),
  senter:   Object.freeze({ id: 'senter',   name: 'Senter',           basePrices: Object.freeze([150, 350, 700]), damage: Object.freeze([1, 1.5, 2, 3]) }), // senter Lv0-3 = 1/1.5/2/3 [LOCKED integrasi 1.0.0]
  capacity: Object.freeze({ id: 'capacity', name: 'Kapasitas Pelet',  basePrices: Object.freeze([80, 200, 400]),  caps: Object.freeze([PELLET.baseCapacity, 8, 12, 16]) }),
  filter:   Object.freeze({ id: 'filter',   name: 'Filter Air',       basePrices: Object.freeze([200, 500, 1000]), hungerSlowBonus: Object.freeze([0, 0.30, 0.60, 1.00]) }), // only slows hunger, never growth [LOCKED]
});
export const UPGRADE_ORDER = Object.freeze(['pellet', 'senter', 'capacity', 'filter']);

// Helpers: free, permanent, strength auto-rises per stage [LOCKED unlocks].
// Numeric strengths beyond the design's stated values are [ASSUMPTION].
export const HELPERS = Object.freeze({
  sapu:  Object.freeze({ id: 'sapu',  name: 'Ikan Sapu',       unlockStage: 1 }),
  kipas: Object.freeze({ id: 'kipas', name: 'Ikan Kipas Angin', unlockStage: 3 }),
  bel:   Object.freeze({ id: 'bel',   name: 'Ikan Bel',         unlockStage: 5 }),
});

// Enemies [LOCKED integrasi 1.0.0]: Sedot HP 20, Gunting HP 16, Mochi HP 18.
export const ENEMIES = Object.freeze({
  sedot:   Object.freeze({ id: 'sedot',   name: 'Ikan Sedot',   unlockStage: 3, hp: 20 }),
  gunting: Object.freeze({ id: 'gunting', name: 'Ikan Gunting', unlockStage: 5, hp: 16 }),
  mochi:   Object.freeze({ id: 'mochi',   name: 'Cakar Mochi',  unlockStage: 6, hp: 18 }), // paw taps to drive off
});

// Chest: from S2, ~every 90s, never while an enemy is active, 5 fast taps [LOCKED].
// Loot weights/values [ASSUMPTION] within the design's stated contents.
export const CHEST = Object.freeze({
  unlockStage: 2,
  interval: 90,
  tapsToOpen: 5,
  loot: Object.freeze([
    Object.freeze({ kind: 'coins', weight: 55, value: 75 }),        // koin besar (sering)
    Object.freeze({ kind: 'shells', weight: 25, min: 3, max: 5 }),  // Kerang 3-5 [LOCKED range]
    Object.freeze({ kind: 'goldenPellet', weight: 15 }),
    Object.freeze({ kind: 'freeEgg', weight: 5 }),                  // jarang telur gratis
  ]),
});

// Kerang (shells): permanent progression currency [LOCKED +10, fast +5].
// Replay reward reduced to prevent shell farming [ASSUMPTION].
export const SHELL_REWARDS = Object.freeze({ firstClear: 10, fastBonus: 5, replayClear: 2 });

// Anti-farming escalation [LOCKED principle, ASSUMPTION numbers]: the longer a
// stage runs, the more often/stronger enemies come. After completion the tank
// goes calm: no enemies, no hunger, coins no longer counted.
export const ESCALATION = Object.freeze({
  stepSeconds: 60,        // +1 escalation level per minute in-stage
  intervalFactor: 0.85,   // spawn interval multiplier per level
  minInterval: 15,
  hpBonusPerLevel: 2,
});

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const deepClone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

// mulberry32: tiny seedable RNG. The run stores its state so an exact resume
// also resumes the exact future roll sequence.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function unlockedFishForStage(stage) {
  return FISH_ORDER.filter((id) => FISH[id].unlockStage <= stage);
}
export function helpersForStage(stage) {
  return Object.values(HELPERS).filter((h) => h.unlockStage <= stage).map((h) => h.id);
}

/** Helper strength at a given stage (auto-rises, no levels to buy). */
export function helperStrength(helperId, stage) {
  switch (helperId) {
    case 'sapu': // faster + wider range each stage [ASSUMPTION numbers]
      return { speed: 60 + 15 * (stage - 1), range: 90 + 25 * (stage - 1) };
    case 'kipas': // pellet fall slow: 30% -> 50% -> near-floating [LOCKED arc]
      return { pelletFallSlow: stage < 3 ? 0 : [0, 0, 0, 0.30, 0.40, 0.50, 0.65][stage] };
    case 'bel': // early warning 3s -> 5s + direction [LOCKED arc]
      return { warningSeconds: stage < 5 ? 0 : stage === 5 ? 3 : 5, showsDirection: stage >= 6 };
    default:
      return null;
  }
}

/** Price of the next level of an upgrade in a stage, or null if maxed. */
export function upgradePrice(upgradeId, currentLevel, stage) {
  const up = UPGRADES[upgradeId];
  if (!up || currentLevel >= 3) return null;
  return Math.round(up.basePrices[currentLevel] * STAGES[stage].upgradeFactor);
}

/** Renormalized egg odds over tiers unlocked in `stage` (probabilities sum to 1). */
export function eggProbabilities(stage) {
  const ids = unlockedFishForStage(stage);
  const total = ids.reduce((s, id) => s + EGG_ODDS[id], 0);
  const out = {};
  for (const id of ids) out[id] = EGG_ODDS[id] / total;
  return out;
}

export function rollEggSpecies(stage, rand) {
  const probs = eggProbabilities(stage);
  let r = rand();
  for (const id of FISH_ORDER) {
    if (!(id in probs)) continue;
    r -= probs[id];
    if (r < 0) return id;
  }
  return unlockedFishForStage(stage).at(-1);
}

export function growthStageOf(growthPoints) {
  if (growthPoints >= HUNGER.growthToRajaTotal) return 'raja';
  if (growthPoints >= HUNGER.growthToDewasa) return 'dewasa';
  return 'anak';
}

// ---------------------------------------------------------------------------
// State factories
// ---------------------------------------------------------------------------

let fallbackIdCounter = 0;
function nextId(run, prefix) {
  run.idCounter = (run.idCounter || 0) + 1;
  return `${prefix}${run.idCounter}`;
}

export function createProfile() {
  return {
    version: SAVE_VERSION,
    shells: 0,                    // Kerang (permanent)
    unlockedStage: 1,             // highest stage selectable in stage select
    completedStages: [],          // stages cleared at least once
    helpersUnlocked: ['sapu'],    // permanent
    fishdexSeen: { sendok: true, sapu: true },// Sapu helper awal: langsung tampil Fishdex
    tutorialSeenStages: [],
    lastStage: 1,                 // Adventure button resumes the last run/stage
    stats: { totalCoinsEarned: 0, totalFishHatched: 0, stagesCleared: 0, enemiesDefeated: 0 },
    settings: { music: true, sfx: true },
  };
}

function makeFish(run, species, pos = {}) {
  return {
    id: nextId(run, 'f'),
    species,
    growthStage: 'anak',
    growthPoints: 0,
    fullness: HUNGER.hatchFullness,
    eatCooldown: 0,
    dropTimer: FISH[species].dropInterval,
    alive: true,
    // Scene-owned transform, carried verbatim so resume is exact:
    x: isFiniteNumber(pos.x) ? pos.x : 0,
    y: isFiniteNumber(pos.y) ? pos.y : 0,
    vx: isFiniteNumber(pos.vx) ? pos.vx : 0,
    vy: isFiniteNumber(pos.vy) ? pos.vy : 0,
    facing: pos.facing === -1 ? -1 : 1,
  };
}

export function createRun(stage, seed = (Date.now() ^ (fallbackIdCounter += 1)) >>> 0) {
  if (!STAGES[stage]) throw new RangeError(`Unknown stage: ${stage}`);
  const run = {
    version: SAVE_VERSION,
    stage,
    status: 'playing', // playing | paused | complete | failed
    coins: START_COINS,
    fish: [],
    drops: [],   // {id, kind, value, x, y, age, species}
    pellets: [], // {id, golden, x, y, age}
    goldenPellets: 0, // inventory from chests
    upgrades: { pellet: 0, senter: 0, capacity: 0, filter: 0 },
    keyPieces: 0, // 0..3 (kepala, batang, gigi in order)
    elapsed: 0,   // seconds actually played (offline time never counts)
    enemy: null,  // {kind, hp, maxHp, x, y, warned}
    enemyTimer: STAGES[stage].enemyInterval || 0,
    sedotKills: 0,
    guntingKills: 0,
    mochiSurvived: 0,
    chest: null,  // {taps, x, y}
    chestTimer: stage >= CHEST.unlockStage ? CHEST.interval : 0,
    rewardClaimed: false,
    idCounter: 0,
    rngState: seed >>> 0,
    stats: { coinsEarned: 0, fishBought: 0, eggsHatched: 0, fishLost: 0 },
  };
  run.fish.push(makeFish(run, 'sendok')); // 1 Common starter [LOCKED]
  return run;
}

// ---------------------------------------------------------------------------
// Validation / sanitization for loaded saves (never trust storage blindly)
// ---------------------------------------------------------------------------

function sanitizeProfile(raw) {
  const p = createProfile();
  if (!raw || typeof raw !== 'object') return p;
  if (isFiniteNumber(raw.shells)) p.shells = Math.max(0, Math.floor(raw.shells));
  if (isFiniteNumber(raw.unlockedStage)) p.unlockedStage = clamp(Math.floor(raw.unlockedStage), 1, MAX_STAGE);
  if (Array.isArray(raw.completedStages)) {
    p.completedStages = [...new Set(raw.completedStages.filter((s) => STAGES[s]))].sort((a, b) => a - b);
  }
  if (Array.isArray(raw.helpersUnlocked)) {
    p.helpersUnlocked = [...new Set(['sapu', ...raw.helpersUnlocked.filter((h) => HELPERS[h])])];
  }
  if (raw.fishdexSeen && typeof raw.fishdexSeen === 'object') {
    for (const k of Object.keys(raw.fishdexSeen)) if (raw.fishdexSeen[k]) p.fishdexSeen[k] = true;
  }
  // Migrasi save lama: helper yang sudah unlock wajib tampil di Fishdex
  // (Sapu awal dulu tidak pernah ditandai, Kipas/Bel bug yang sama).
  for (const h of p.helpersUnlocked) p.fishdexSeen[h] = true;
  if (Array.isArray(raw.tutorialSeenStages)) p.tutorialSeenStages = raw.tutorialSeenStages.filter((s) => STAGES[s]);
  if (STAGES[raw.lastStage]) p.lastStage = raw.lastStage;
  if (raw.stats && typeof raw.stats === 'object') {
    for (const k of Object.keys(p.stats)) if (isFiniteNumber(raw.stats[k])) p.stats[k] = Math.max(0, raw.stats[k]);
  }
  if (raw.settings && typeof raw.settings === 'object') {
    p.settings.music = raw.settings.music !== false;
    p.settings.sfx = raw.settings.sfx !== false;
  }
  return p;
}

function sanitizeRun(raw) {
  if (!raw || typeof raw !== 'object' || !STAGES[raw.stage]) return null;
  const run = createRun(raw.stage, isFiniteNumber(raw.rngState) ? raw.rngState >>> 0 : 1);
  run.status = ['playing', 'paused', 'complete', 'failed'].includes(raw.status) ? raw.status : 'playing';
  if (run.status === 'playing') run.status = 'paused'; // resume always starts paused until scene unpauses
  if (isFiniteNumber(raw.coins)) run.coins = Math.max(0, Math.floor(raw.coins));
  if (Array.isArray(raw.fish)) {
    run.fish = raw.fish
      .filter((f) => f && FISH[f.species])
      .slice(0, STAGES[raw.stage].capacity)
      .map((f) => ({
        id: typeof f.id === 'string' ? f.id : nextId(run, 'f'),
        species: f.species,
        growthPoints: isFiniteNumber(f.growthPoints) ? Math.max(0, f.growthPoints) : 0,
        growthStage: growthStageOf(isFiniteNumber(f.growthPoints) ? f.growthPoints : 0),
        fullness: isFiniteNumber(f.fullness) ? clamp(f.fullness, 0, HUNGER.max) : HUNGER.hatchFullness,
        eatCooldown: isFiniteNumber(f.eatCooldown) ? Math.max(0, f.eatCooldown) : 0,
        dropTimer: isFiniteNumber(f.dropTimer) ? Math.max(0, f.dropTimer) : FISH[f.species].dropInterval,
        alive: f.alive !== false,
        x: isFiniteNumber(f.x) ? f.x : 0, y: isFiniteNumber(f.y) ? f.y : 0,
        vx: isFiniteNumber(f.vx) ? f.vx : 0, vy: isFiniteNumber(f.vy) ? f.vy : 0,
        facing: f.facing === -1 ? -1 : 1,
      }));
  }
  const cleanItems = (arr, kinds) => (Array.isArray(arr) ? arr : [])
    .filter((d) => d && typeof d === 'object')
    .map((d) => ({
      id: typeof d.id === 'string' ? d.id : nextId(run, 'd'),
      ...(kinds ? { kind: typeof d.kind === 'string' ? d.kind : 'bronze', value: isFiniteNumber(d.value) ? Math.max(0, Math.floor(d.value)) : 0, species: FISH[d.species] ? d.species : null } : { golden: d.golden === true }),
      x: isFiniteNumber(d.x) ? d.x : 0, y: isFiniteNumber(d.y) ? d.y : 0,
      age: isFiniteNumber(d.age) ? Math.max(0, d.age) : 0,
    }));
  run.drops = cleanItems(raw.drops, true);
  run.pellets = cleanItems(raw.pellets, false);
  if (isFiniteNumber(raw.goldenPellets)) run.goldenPellets = Math.max(0, Math.floor(raw.goldenPellets));
  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (const id of UPGRADE_ORDER) {
      if (isFiniteNumber(raw.upgrades[id])) run.upgrades[id] = clamp(Math.floor(raw.upgrades[id]), 0, 3);
    }
  }
  if (isFiniteNumber(raw.keyPieces)) run.keyPieces = clamp(Math.floor(raw.keyPieces), 0, 3);
  if (isFiniteNumber(raw.elapsed)) run.elapsed = Math.max(0, raw.elapsed);
  if (raw.enemy && ENEMIES[raw.enemy.kind]) {
    run.enemy = {
      kind: raw.enemy.kind,
      hp: isFiniteNumber(raw.enemy.hp) ? Math.max(1, raw.enemy.hp) : ENEMIES[raw.enemy.kind].hp,
      maxHp: isFiniteNumber(raw.enemy.maxHp) ? Math.max(1, raw.enemy.maxHp) : ENEMIES[raw.enemy.kind].hp,
      x: isFiniteNumber(raw.enemy.x) ? raw.enemy.x : 0,
      y: isFiniteNumber(raw.enemy.y) ? raw.enemy.y : 0,
      warned: raw.enemy.warned === true,
    };
  }
  for (const k of ['enemyTimer', 'chestTimer']) if (isFiniteNumber(raw[k])) run[k] = Math.max(0, raw[k]);
  for (const k of ['sedotKills', 'guntingKills', 'mochiSurvived']) {
    if (isFiniteNumber(raw[k])) run[k] = Math.max(0, Math.floor(raw[k]));
  }
  if (raw.chest && typeof raw.chest === 'object') {
    run.chest = {
      taps: isFiniteNumber(raw.chest.taps) ? clamp(Math.floor(raw.chest.taps), 0, CHEST.tapsToOpen - 1) : 0,
      x: isFiniteNumber(raw.chest.x) ? raw.chest.x : 0,
      y: isFiniteNumber(raw.chest.y) ? raw.chest.y : 0,
    };
  }
  run.rewardClaimed = raw.rewardClaimed === true;
  if (isFiniteNumber(raw.idCounter)) run.idCounter = Math.max(run.idCounter, Math.floor(raw.idCounter));
  if (raw.stats && typeof raw.stats === 'object') {
    for (const k of Object.keys(run.stats)) if (isFiniteNumber(raw.stats[k])) run.stats[k] = Math.max(0, raw.stats[k]);
  }
  return run;
}

// ---------------------------------------------------------------------------
// Core game object
// ---------------------------------------------------------------------------

export class OddquariumCore {
  /**
   * @param {object} [opts]
   * @param {object} [opts.storage] localStorage-like {getItem,setItem,removeItem};
   *   defaults to globalThis.localStorage when present, else in-memory.
   * @param {function} [opts.rand] RNG override (tests); default uses run.rngState.
   * @param {function} [opts.now] clock for savedAt stamps (never advances gameplay).
   */
  constructor(opts = {}) {
    this.storage = opts.storage
      || (typeof globalThis !== 'undefined' && globalThis.localStorage)
      || createMemoryStorage();
    this.randOverride = typeof opts.rand === 'function' ? opts.rand : null;
    this.now = typeof opts.now === 'function' ? opts.now : () => Date.now();
    this.profile = createProfile();
    this.run = null;
    this.events = [];
  }

  // -- internal helpers ------------------------------------------------------
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drainEvents() { const e = this.events; this.events = []; return e; }

  rand() {
    if (this.randOverride) return this.randOverride();
    if (!this.run) return Math.random();
    // Advance the stored mulberry32 state so resume is roll-exact.
    let a = this.run.rngState | 0;
    a = (a + 0x6D2B79F5) | 0;
    this.run.rngState = a >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  get stageConfig() { return this.run ? STAGES[this.run.stage] : null; }
  aliveFish() { return this.run ? this.run.fish.filter((f) => f.alive) : []; }
  escalationLevel() {
    return this.run ? Math.floor(this.run.elapsed / ESCALATION.stepSeconds) : 0;
  }
  pelletCapacity() { return UPGRADES.capacity.caps[this.run.upgrades.capacity]; }
  senterDamage() { return UPGRADES.senter.damage[this.run.upgrades.senter]; }
  hungerDrain() {
    const bonus = UPGRADES.filter.hungerSlowBonus[this.run.upgrades.filter];
    return HUNGER.drainPerSecond / (1 + bonus);
  }
  extraGoalMet() {
    const goal = this.stageConfig?.extraGoal;
    if (!goal) return true;
    return this.run[goal.type] >= goal.target;
  }
  isComplete() {
    return !!this.run && this.run.keyPieces >= 3 && this.extraGoalMet();
  }

  // -- stage lifecycle -------------------------------------------------------

  /** Start a fresh run of an unlocked stage (also used for replay). */
  startStage(stage, opts = {}) {
    if (!STAGES[stage]) return { ok: false, reason: 'unknown-stage' };
    if (stage > this.profile.unlockedStage && !opts.force) {
      return { ok: false, reason: 'stage-locked', unlockedStage: this.profile.unlockedStage };
    }
    this.run = createRun(stage, opts.seed);
    this.profile.lastStage = stage;
    for (const h of helpersForStage(stage)) {
      this.profile.fishdexSeen[h] = true; // helper unlock = kartu Fishdex terbuka
      if (!this.profile.helpersUnlocked.includes(h)) {
        this.profile.helpersUnlocked.push(h);
        this.emit('helper-unlocked', { helper: h });
      }
    }
    for (const id of unlockedFishForStage(stage)) this.profile.fishdexSeen[id] = true;
    this.emit('stage-started', { stage, replay: this.profile.completedStages.includes(stage) });
    this.save();
    return { ok: true, stage, run: this.run };
  }

  /** Adventure button: resume the exact saved run, else start last stage. */
  resumeAdventure() {
    if (this.run && this.run.status !== 'complete' && this.run.status !== 'failed') {
      this.run.status = 'paused'; // scene unpauses when ready (offline = pause)
      return { ok: true, resumed: true, stage: this.run.stage };
    }
    return { ...this.startStage(this.profile.lastStage), resumed: false };
  }

  pause() {
    if (this.run && this.run.status === 'playing') {
      this.run.status = 'paused';
      this.save();
    }
    return { ok: true, status: this.run?.status ?? null };
  }

  unpause() {
    if (this.run && this.run.status === 'paused') this.run.status = 'playing';
    return { ok: true, status: this.run?.status ?? null };
  }

  /** Leave to menu/stage select. Run stays saved for exact resume. */
  abandonRun() {
    this.pause();
    this.save();
    return { ok: true };
  }

  // -- shop ------------------------------------------------------------------

  shopState() {
    if (!this.run) return null;
    const cfg = this.stageConfig;
    return {
      coins: this.run.coins,
      capacity: cfg.capacity,
      fishCount: this.aliveFish().length,
      egg: { price: cfg.eggPrice, probabilities: eggProbabilities(cfg.stage) },
      fish: unlockedFishForStage(cfg.stage).map((id) => ({
        id, price: FISH[id].price, affordable: this.run.coins >= FISH[id].price,
      })),
      nextKeyPiece: this.run.keyPieces < 3
        ? { piece: KEY_PIECES[this.run.keyPieces], index: this.run.keyPieces, price: cfg.keyPrices[this.run.keyPieces] }
        : null,
      keyPiecesOwned: this.run.keyPieces,
      upgrades: UPGRADE_ORDER.map((id) => ({
        id, level: this.run.upgrades[id],
        nextPrice: upgradePrice(id, this.run.upgrades[id], cfg.stage),
      })),
    };
  }

  #guardPlayable() {
    if (!this.run) return { ok: false, reason: 'no-run' };
    if (this.run.status === 'complete') return { ok: false, reason: 'stage-complete' };
    if (this.run.status === 'failed') return { ok: false, reason: 'stage-failed' };
    return null;
  }

  #addFish(species, pos) {
    const fish = makeFish(this.run, species, pos);
    this.run.fish.push(fish);
    this.profile.fishdexSeen[species] = true;
    this.profile.stats.totalFishHatched += 1;
    this.emit('fish-hatched', { fishId: fish.id, species, tier: FISH[species].tier });
    return fish;
  }

  buyFish(species, pos = {}) {
    const guard = this.#guardPlayable(); if (guard) return guard;
    const def = FISH[species];
    if (!def) return { ok: false, reason: 'unknown-fish' };
    if (def.unlockStage > this.run.stage) return { ok: false, reason: 'tier-locked', unlockStage: def.unlockStage };
    if (this.aliveFish().length >= this.stageConfig.capacity) return { ok: false, reason: 'tank-full' };
    if (this.run.coins < def.price) return { ok: false, reason: 'not-enough-coins', price: def.price, coins: this.run.coins };
    this.run.coins -= def.price;
    this.run.stats.fishBought += 1;
    const fish = this.#addFish(species, pos);
    this.emit('fish-bought', { species, price: def.price, coins: this.run.coins });
    this.save();
    return { ok: true, fish, price: def.price, coins: this.run.coins };
  }

  buyEgg(pos = {}) {
    const guard = this.#guardPlayable(); if (guard) return guard;
    const price = this.stageConfig.eggPrice;
    if (this.aliveFish().length >= this.stageConfig.capacity) return { ok: false, reason: 'tank-full' };
    if (this.run.coins < price) return { ok: false, reason: 'not-enough-coins', price, coins: this.run.coins };
    this.run.coins -= price;
    this.run.stats.eggsHatched += 1;
    const species = rollEggSpecies(this.run.stage, () => this.rand());
    const fish = this.#addFish(species, pos);
    this.emit('egg-hatched', { species, tier: FISH[species].tier, price, coins: this.run.coins });
    this.save();
    return { ok: true, fish, species, tier: FISH[species].tier, price, coins: this.run.coins };
  }

  buyKeyPiece() {
    const guard = this.#guardPlayable(); if (guard) return guard;
    if (this.run.keyPieces >= 3) return { ok: false, reason: 'key-complete' };
    const index = this.run.keyPieces;
    const price = this.stageConfig.keyPrices[index];
    if (this.run.coins < price) return { ok: false, reason: 'not-enough-coins', price, coins: this.run.coins };
    this.run.coins -= price;
    this.run.keyPieces += 1;
    this.emit('key-piece-bought', { piece: KEY_PIECES[index], index, price, owned: this.run.keyPieces });
    this.#checkCompletion();
    this.save();
    return { ok: true, piece: KEY_PIECES[index], owned: this.run.keyPieces, price, coins: this.run.coins, complete: this.run.status === 'complete' };
  }

  buyUpgrade(upgradeId) {
    const guard = this.#guardPlayable(); if (guard) return guard;
    if (!UPGRADES[upgradeId]) return { ok: false, reason: 'unknown-upgrade' };
    const level = this.run.upgrades[upgradeId];
    const price = upgradePrice(upgradeId, level, this.run.stage);
    if (price === null) return { ok: false, reason: 'upgrade-maxed' };
    if (this.run.coins < price) return { ok: false, reason: 'not-enough-coins', price, coins: this.run.coins };
    this.run.coins -= price;
    this.run.upgrades[upgradeId] = level + 1;
    this.emit('upgrade-bought', { upgrade: upgradeId, level: level + 1, price });
    this.save();
    return { ok: true, upgrade: upgradeId, level: level + 1, price, coins: this.run.coins };
  }

  // -- feeding / growth --------------------------------------------------------

  /** Free pellet [LOCKED]. Golden pellets come from chest inventory. */
  dropPellet(pos = {}, opts = {}) {
    const guard = this.#guardPlayable(); if (guard) return guard;
    if (opts.golden && this.run.goldenPellets <= 0) return { ok: false, reason: 'no-golden-pellet' };
    if (this.run.pellets.length >= this.pelletCapacity()) return { ok: false, reason: 'pellet-capacity' };
    if (opts.golden) this.run.goldenPellets -= 1;
    const pellet = {
      id: nextId(this.run, 'p'), golden: opts.golden === true,
      x: isFiniteNumber(pos.x) ? pos.x : 0, y: isFiniteNumber(pos.y) ? pos.y : 0, age: 0,
    };
    this.run.pellets.push(pellet);
    this.emit('pellet-dropped', { pelletId: pellet.id, golden: pellet.golden });
    return { ok: true, pellet };
  }

  /** Does this fish want to chase a pellet right now?
   *  Ikan kenyang (fullness >= seekAt) atau cooldown: wander saja,
   *  tidak menarget pelet (Kenichi bingung ikan habis makan nyamperin
   *  pelet tapi tidak makan). Lapar (fullness < seekAt) baru chase. */
  wantsFood(fish) {
    if (!fish.alive || fish.eatCooldown > 0) return false;
    return fish.fullness < HUNGER.seekAt;
  }
  isHungry(fish) { return fish.alive && fish.fullness <= HUNGER.hungryAt; }

  eatPellet(fishId, pelletId) {
    const guard = this.#guardPlayable(); if (guard) return guard;
    const fish = this.run.fish.find((f) => f.id === fishId && f.alive);
    const idx = this.run.pellets.findIndex((p) => p.id === pelletId);
    if (!fish) return { ok: false, reason: 'unknown-fish' };
    if (idx < 0) return { ok: false, reason: 'unknown-pellet' };
    if (fish.eatCooldown > 0) return { ok: false, reason: 'eat-cooldown', remaining: fish.eatCooldown };
    const [pellet] = this.run.pellets.splice(idx, 1);
    const before = fish.growthStage;
    if (pellet.golden) {
      fish.fullness = HUNGER.max;
      fish.growthPoints += PELLET.goldenGrowthPoints;
    } else {
      const lv = this.run.upgrades.pellet;
      fish.fullness = clamp(fish.fullness + PELLET.fullness[lv], 0, HUNGER.max);
      fish.growthPoints += PELLET.growthPoints[lv];
    }
    fish.eatCooldown = HUNGER.eatCooldown;
    fish.growthStage = growthStageOf(fish.growthPoints);
    this.emit('fish-ate', { fishId, golden: pellet.golden, fullness: fish.fullness, growthPoints: fish.growthPoints });
    if (fish.growthStage !== before) {
      this.emit('fish-grew', { fishId, species: fish.species, from: before, to: fish.growthStage });
    }
    return { ok: true, fish, grew: fish.growthStage !== before };
  }

  // -- drops -------------------------------------------------------------------

  #spawnDrops(fish) {
    const def = FISH[fish.species];
    const mult = HUNGER.dropMultiplier[fish.growthStage];
    const spawned = [];
    for (let i = 0; i < def.dropCount; i += 1) {
      let kind = def.dropKind;
      let value = Math.round(def.dropValue * mult);
      if (def.pearlChance && this.rand() < def.pearlChance) {
        kind = 'pearl';
        value = Math.round(def.pearlValue * mult);
      }
      const drop = {
        id: nextId(this.run, 'd'), kind, value, species: fish.species,
        x: fish.x, y: fish.y, age: 0,
      };
      this.run.drops.push(drop);
      spawned.push(drop);
      this.emit('drop-spawned', { dropId: drop.id, kind, value, fishId: fish.id });
    }
    return spawned;
  }

  /** Collect a drop (player tap or Sapu). After completion coins don't count. */
  collectDrop(dropId, opts = {}) {
    if (!this.run) return { ok: false, reason: 'no-run' };
    const idx = this.run.drops.findIndex((d) => d.id === dropId);
    if (idx < 0) return { ok: false, reason: 'unknown-drop' };
    const [drop] = this.run.drops.splice(idx, 1);
    const counted = this.run.status === 'playing' || this.run.status === 'paused';
    const gained = counted ? drop.value : 0;
    this.run.coins += gained;
    if (counted) {
      this.run.stats.coinsEarned += gained;
      this.profile.stats.totalCoinsEarned += gained;
    }
    this.emit('drop-collected', { dropId, kind: drop.kind, value: gained, counted, by: opts.by || 'player', coins: this.run.coins });
    return { ok: true, drop, gained, counted, coins: this.run.coins };
  }

  // -- enemies / mochi -----------------------------------------------------------

  #spawnEnemy() {
    const kinds = this.stageConfig.enemies.filter((k) => k !== 'mochi');
    const mochiDue = this.run.stage >= 6
      && this.run.mochiSurvived < 3
      && this.rand() < 0.4; // [ASSUMPTION] paw share of S6 spawns until goal met
    const kind = mochiDue ? 'mochi' : kinds[Math.floor(this.rand() * kinds.length)];
    const hp = ENEMIES[kind].hp + this.escalationLevel() * ESCALATION.hpBonusPerLevel;
    this.run.enemy = { kind, hp, maxHp: hp, x: 0, y: 0, warned: false };
    this.profile.fishdexSeen[kind] = true;
    const bel = helperStrength('bel', this.run.stage);
    this.emit('enemy-spawned', {
      kind, hp, maxHp: hp,
      warningSeconds: this.profile.helpersUnlocked.includes('bel') ? bel.warningSeconds : 0,
      showsDirection: bel.showsDirection,
    });
    return this.run.enemy;
  }

  /** Tap the active enemy with the Senter. Returns defeat info. */
  tapEnemy() {
    const guard = this.#guardPlayable(); if (guard) return guard;
    if (!this.run.enemy) return { ok: false, reason: 'no-enemy' };
    const enemy = this.run.enemy;
    enemy.hp -= this.senterDamage();
    this.emit('enemy-hit', { kind: enemy.kind, hp: Math.max(0, enemy.hp), maxHp: enemy.maxHp });
    if (enemy.hp > 0) return { ok: true, defeated: false, hp: enemy.hp };
    return { ok: true, defeated: true, ...this.#defeatEnemy() };
  }

  #defeatEnemy() {
    const { kind } = this.run.enemy;
    this.run.enemy = null;
    this.profile.stats.enemiesDefeated += 1;
    if (kind === 'sedot') this.run.sedotKills += 1;
    if (kind === 'gunting') this.run.guntingKills += 1;
    if (kind === 'mochi') this.run.mochiSurvived += 1; // driven off = survived
    this.emit('enemy-defeated', { kind, sedotKills: this.run.sedotKills, mochiSurvived: this.run.mochiSurvived });
    this.#checkCompletion();
    this.save();
    return { kind, sedotKills: this.run.sedotKills, mochiSurvived: this.run.mochiSurvived, complete: this.run.status === 'complete' };
  }

  /** Scene reports the enemy ate / cut a fish (sedot swallow, mochi grab). */
  enemyEatsFish(fishId) {
    const guard = this.#guardPlayable(); if (guard) return guard;
    const fish = this.run.fish.find((f) => f.id === fishId && f.alive);
    if (!fish) return { ok: false, reason: 'unknown-fish' };
    const by = this.run.enemy?.kind || 'enemy';
    this.#killFish(fish, by);
    if (by === 'mochi') {
      // Paw leaves with its catch; that attack was NOT survived.
      this.run.enemy = null;
      this.emit('mochi-caught-fish', { fishId, mochiSurvived: this.run.mochiSurvived });
    }
    if (by === 'sedot') {
      // Sedot kabur keluar aquarium bawa ikan: serangan selesai, BUKAN
      // kill (sedotKills tidak naik), enemy berikutnya spawn dari timer.
      this.run.enemy = null;
      this.emit('sedot-escaped', { fishId, sedotKills: this.run.sedotKills });
    }
    this.#checkFailure();
    this.save();
    return { ok: true, fishId, by, failed: this.run.status === 'failed' };
  }

  /** Gunting cuts a falling pellet [LOCKED behavior]. */
  enemyCutsPellet(pelletId) {
    if (!this.run || this.run.enemy?.kind !== 'gunting') return { ok: false, reason: 'no-gunting' };
    const idx = this.run.pellets.findIndex((p) => p.id === pelletId);
    if (idx < 0) return { ok: false, reason: 'unknown-pellet' };
    this.run.pellets.splice(idx, 1);
    this.emit('pellet-cut', { pelletId });
    return { ok: true };
  }

  // -- chest ---------------------------------------------------------------------

  tapChest() {
    const guard = this.#guardPlayable(); if (guard) return guard;
    if (!this.run.chest) return { ok: false, reason: 'no-chest' };
    this.run.chest.taps += 1;
    this.emit('chest-tapped', { taps: this.run.chest.taps, needed: CHEST.tapsToOpen });
    if (this.run.chest.taps < CHEST.tapsToOpen) {
      return { ok: true, opened: false, taps: this.run.chest.taps };
    }
    this.run.chest = null;
    const loot = this.#rollChestLoot();
    this.emit('chest-opened', { loot });
    this.save();
    return { ok: true, opened: true, loot };
  }

  #rollChestLoot() {
    const total = CHEST.loot.reduce((s, l) => s + l.weight, 0);
    let r = this.rand() * total;
    let entry = CHEST.loot.at(-1);
    for (const l of CHEST.loot) { r -= l.weight; if (r < 0) { entry = l; break; } }
    switch (entry.kind) {
      case 'coins':
        this.run.coins += entry.value;
        this.run.stats.coinsEarned += entry.value;
        this.profile.stats.totalCoinsEarned += entry.value;
        return { kind: 'coins', value: entry.value, coins: this.run.coins };
      case 'shells': {
        const value = entry.min + Math.floor(this.rand() * (entry.max - entry.min + 1));
        this.profile.shells += value;
        return { kind: 'shells', value, shells: this.profile.shells };
      }
      case 'goldenPellet':
        this.run.goldenPellets += 1;
        return { kind: 'goldenPellet', goldenPellets: this.run.goldenPellets };
      case 'freeEgg': {
        if (this.aliveFish().length >= this.stageConfig.capacity) {
          this.profile.shells += 5; // tank full: convert to shells [ASSUMPTION]
          return { kind: 'shells', value: 5, shells: this.profile.shells, convertedFrom: 'freeEgg' };
        }
        const species = rollEggSpecies(this.run.stage, () => this.rand());
        const fish = this.#addFish(species);
        return { kind: 'freeEgg', species, fishId: fish.id };
      }
      default:
        return { kind: 'coins', value: 0 };
    }
  }

  // -- completion / failure -------------------------------------------------------

  #killFish(fish, cause) {
    fish.alive = false;
    this.run.stats.fishLost += 1;
    this.emit('fish-died', { fishId: fish.id, species: fish.species, cause });
  }

  #checkFailure() {
    if (this.run.status === 'playing' || this.run.status === 'paused') {
      if (this.aliveFish().length === 0) {
        this.run.status = 'failed';
        this.run.enemy = null;
        this.emit('stage-failed', { stage: this.run.stage, elapsed: this.run.elapsed });
      }
    }
  }

  #checkCompletion() {
    if ((this.run.status === 'playing' || this.run.status === 'paused') && this.isComplete()) {
      this.run.status = 'complete'; // calm tank: no hunger/enemies, coins uncounted
      this.run.enemy = null;
      this.run.chest = null;
      this.emit('stage-complete', { stage: this.run.stage, elapsed: this.run.elapsed });
    }
  }

  /**
   * Player taps Lanjut/Hasil after completion: award Kerang once, unlock the
   * next stage, clear the run. Idempotent — a second call awards nothing.
   */
  finishStage() {
    if (!this.run || this.run.status !== 'complete') return { ok: false, reason: 'not-complete' };
    if (this.run.rewardClaimed) return { ok: false, reason: 'reward-already-claimed' };
    const stage = this.run.stage;
    const firstClear = !this.profile.completedStages.includes(stage);
    const fast = this.run.elapsed <= this.stageConfig.parTime;
    const shellsAwarded = firstClear
      ? SHELL_REWARDS.firstClear + (fast ? SHELL_REWARDS.fastBonus : 0)
      : SHELL_REWARDS.replayClear;
    this.run.rewardClaimed = true;
    this.profile.shells += shellsAwarded;
    if (firstClear) this.profile.completedStages.push(stage);
    this.profile.completedStages.sort((a, b) => a - b);
    this.profile.unlockedStage = Math.min(MAX_STAGE, Math.max(this.profile.unlockedStage, stage + 1));
    this.profile.stats.stagesCleared += 1;
    for (const h of helpersForStage(Math.min(MAX_STAGE, stage + 1))) {
      this.profile.fishdexSeen[h] = true;
      if (!this.profile.helpersUnlocked.includes(h)) {
        this.profile.helpersUnlocked.push(h);
        this.emit('helper-unlocked', { helper: h });
      }
    }
    const summary = {
      ok: true, stage, firstClear, fast, shellsAwarded,
      shells: this.profile.shells, unlockedStage: this.profile.unlockedStage,
      elapsed: this.run.elapsed, stats: deepClone(this.run.stats),
    };
    this.emit('stage-finished', summary);
    this.run = null;
    this.save();
    return summary;
  }

  /** Retry after failure: fresh run of the same stage, no penalty [LOCKED]. */
  retryStage() {
    if (!this.run) return { ok: false, reason: 'no-run' };
    return this.startStage(this.run.stage);
  }

  // -- simulation tick -------------------------------------------------------------

  /**
   * Advance gameplay by dt seconds. No-op unless status==='playing', so
   * paused / offline / complete / failed time never starves fish or earns
   * coins. dt is clamped to 1s so a tab-switch hitch can't mass-kill fish
   * (scene should also auto-pause on visibilitychange).
   * Returns the events emitted during this tick.
   */
  tick(dt) {
    if (!this.run || this.run.status !== 'playing' || !isFiniteNumber(dt) || dt <= 0) {
      return this.drainEvents();
    }
    const step = Math.min(dt, 1);
    const run = this.run;
    run.elapsed += step;
    const drain = this.hungerDrain();

    for (const fish of run.fish) {
      if (!fish.alive) continue;
      fish.fullness -= drain * step;
      if (fish.eatCooldown > 0) fish.eatCooldown = Math.max(0, fish.eatCooldown - step);
      if (fish.fullness <= 0) {
        fish.fullness = 0;
        this.#killFish(fish, 'starved');
        continue;
      }
      fish.dropTimer -= step;
      if (fish.dropTimer <= 0) {
        fish.dropTimer += FISH[fish.species].dropInterval;
        this.#spawnDrops(fish);
      }
    }
    run.fish = run.fish.filter((f) => f.alive);

    for (const drop of run.drops) drop.age += step;
    const expiredDrops = run.drops.filter((d) => d.age >= DROP_LIFETIME);
    for (const d of expiredDrops) this.emit('drop-expired', { dropId: d.id, kind: d.kind });
    run.drops = run.drops.filter((d) => d.age < DROP_LIFETIME);

    for (const pellet of run.pellets) pellet.age += step;
    const expiredPellets = run.pellets.filter((p) => p.age >= PELLET.lifetime);
    for (const p of expiredPellets) this.emit('pellet-expired', { pelletId: p.id });
    run.pellets = run.pellets.filter((p) => p.age < PELLET.lifetime);

    // Enemy schedule + anti-farming escalation.
    const cfg = this.stageConfig;
    if (cfg.enemyInterval > 0 && !run.enemy) {
      run.enemyTimer -= step;
      if (run.enemyTimer <= 0) {
        this.#spawnEnemy();
        const interval = Math.max(
          ESCALATION.minInterval,
          cfg.enemyInterval * (ESCALATION.intervalFactor ** this.escalationLevel()),
        );
        run.enemyTimer = interval * (0.8 + this.rand() * 0.4); // ±20% jitter [ASSUMPTION]
      }
    }

    // Chest schedule: never while an enemy is active [LOCKED].
    if (run.stage >= CHEST.unlockStage && !run.chest && !run.enemy) {
      run.chestTimer -= step;
      if (run.chestTimer <= 0) {
        run.chest = { taps: 0, x: 0, y: 0 };
        run.chestTimer = CHEST.interval * (0.85 + this.rand() * 0.3);
        this.emit('chest-appeared', {});
      }
    }

    this.#checkFailure();
    return this.drainEvents();
  }

  // -- HUD snapshot ------------------------------------------------------------------

  hudState() {
    if (!this.run) return null;
    const cfg = this.stageConfig;
    const goal = cfg.extraGoal;
    return {
      stage: cfg.stage,
      status: this.run.status,
      coins: this.run.coins,
      shells: this.profile.shells,
      keyPieces: this.run.keyPieces,
      keyPiecesNeeded: 3,
      nextKeyPrice: this.run.keyPieces < 3 ? cfg.keyPrices[this.run.keyPieces] : null,
      extraGoal: goal ? { type: goal.type, progress: this.run[goal.type], target: goal.target, met: this.extraGoalMet() } : null,
      fishCount: this.aliveFish().length,
      capacity: cfg.capacity,
      elapsed: this.run.elapsed,
      escalationLevel: this.escalationLevel(),
      enemy: this.run.enemy ? { kind: this.run.enemy.kind, hp: this.run.enemy.hp, maxHp: this.run.enemy.maxHp } : null,
      chestActive: !!this.run.chest,
      goldenPellets: this.run.goldenPellets,
    };
  }

  stageSelectState() {
    return Array.from({ length: MAX_STAGE }, (_, i) => {
      const stage = i + 1;
      return {
        stage,
        unlocked: stage <= this.profile.unlockedStage,
        completed: this.profile.completedStages.includes(stage),
        isResumePoint: !!this.run && this.run.stage === stage
          && this.run.status !== 'complete' && this.run.status !== 'failed',
        fishUnlocked: unlockedFishForStage(stage),
        helpers: helpersForStage(stage),
      };
    });
  }

  // -- persistence: profile and run saved separately, both versioned ----------------

  serialize() {
    return {
      version: SAVE_VERSION,
      savedAt: this.now(),
      profile: deepClone(this.profile),
      run: deepClone(this.run),
    };
  }

  save() {
    try {
      const data = this.serialize();
      this.storage.setItem(SAVE_KEYS.profile, JSON.stringify({ version: SAVE_VERSION, savedAt: data.savedAt, profile: data.profile }));
      if (data.run) {
        this.storage.setItem(SAVE_KEYS.run, JSON.stringify({ version: SAVE_VERSION, savedAt: data.savedAt, run: data.run }));
      } else {
        this.storage.removeItem(SAVE_KEYS.run);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: 'storage-error', error: String(err) };
    }
  }

  /**
   * Load profile + run. Offline = pause: savedAt is informational only,
   * elapsed/hunger/timers are restored exactly and never advanced.
   */
  load() {
    try {
      const rawProfile = this.storage.getItem(SAVE_KEYS.profile);
      const rawRun = this.storage.getItem(SAVE_KEYS.run);
      if (rawProfile) {
        const parsed = JSON.parse(rawProfile);
        this.profile = sanitizeProfile(parsed.profile ?? parsed);
      }
      this.run = null;
      if (rawRun) {
        const parsed = JSON.parse(rawRun);
        this.run = sanitizeRun(parsed.run ?? parsed);
      }
      return { ok: true, hasRun: !!this.run, stage: this.run?.stage ?? null };
    } catch (err) {
      this.profile = createProfile();
      this.run = null;
      return { ok: false, reason: 'corrupt-save', error: String(err) };
    }
  }

  /** Single-string backup export/import (same sanitization as load). */
  exportSave() { return JSON.stringify(this.serialize()); }
  importSave(json) {
    try {
      const parsed = JSON.parse(json);
      this.profile = sanitizeProfile(parsed.profile);
      this.run = sanitizeRun(parsed.run);
      this.save();
      return { ok: true, hasRun: !!this.run };
    } catch (err) {
      return { ok: false, reason: 'corrupt-save', error: String(err) };
    }
  }

  wipeSave() {
    this.storage.removeItem(SAVE_KEYS.profile);
    this.storage.removeItem(SAVE_KEYS.run);
    this.profile = createProfile();
    this.run = null;
    return { ok: true };
  }
}

export function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _map: map,
  };
}

export default OddquariumCore;

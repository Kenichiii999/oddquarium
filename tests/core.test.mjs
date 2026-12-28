// QA: node --test tests/core.test.mjs   (run from ~/workspace/oddquarium-build)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OddquariumCore, createMemoryStorage, FISH, STAGES, eggProbabilities,
  upgradePrice, helperStrength, HUNGER,
} from '../src/core.js';

const newCore = (opts = {}) => new OddquariumCore({ storage: createMemoryStorage(), ...opts });
const tickFor = (core, seconds) => { for (let t = 0; t < seconds; t += 0.5) core.tick(0.5); };

test('stage 1 start: 100 coins + 1 sendok, locked stages rejected', () => {
  const c = newCore();
  assert.equal(c.startStage(2).reason, 'stage-locked');
  assert.equal(c.startStage(1, { seed: 42 }).ok, true);
  assert.equal(c.run.coins, 100);
  assert.equal(c.run.fish.length, 1);
  assert.equal(c.run.fish[0].species, 'sendok');
  assert.equal(c.run.fish[0].fullness, 40);
});

test('locked economy tables', () => {
  assert.deepEqual([FISH.sendok.price, FISH.jam.price, FISH.lampu.price, FISH.celengan.price, FISH.koper.price],
    [50, 150, 400, 800, 1800]);
  assert.deepEqual(STAGES[1].keyPrices, [100, 200, 300]);
  assert.deepEqual(STAGES[6].keyPrices, [2500, 5000, 8000]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((s) => STAGES[s].eggPrice), [75, 100, 125, 150, 150, 150]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((s) => STAGES[s].capacity), [4, 6, 8, 10, 12, 14]);
  assert.equal(upgradePrice('pellet', 0, 1), 100);
  assert.equal(upgradePrice('pellet', 0, 2), 150);   // x1.5
  assert.equal(upgradePrice('filter', 2, 6), 5000);  // 1000 x5
  assert.equal(upgradePrice('pellet', 3, 1), null);  // maxed
});

test('egg odds renormalize over unlocked tiers', () => {
  assert.deepEqual(eggProbabilities(1), { sendok: 1 });
  const s6 = eggProbabilities(6);
  assert.ok(Math.abs(Object.values(s6).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(Math.abs(s6.sendok - 0.55) < 1e-9 && Math.abs(s6.koper - 0.02) < 1e-9);
  const s2 = eggProbabilities(2);
  assert.ok(Math.abs(s2.sendok - 55 / 80) < 1e-9);
});

test('buy fish / egg / key / upgrade with coin checks', () => {
  const c = newCore({ rand: () => 0 }); // egg always lowest tier
  c.startStage(1, { seed: 1 });
  assert.equal(c.buyFish('jam').reason, 'tier-locked');
  assert.equal(c.buyFish('sendok').ok, true);
  assert.equal(c.run.coins, 50);
  assert.equal(c.buyEgg().reason, 'not-enough-coins'); // egg S1 = 75
  c.run.coins = 1000;
  const egg = c.buyEgg();
  assert.equal(egg.ok, true); assert.equal(egg.species, 'sendok');
  assert.equal(c.buyKeyPiece().piece, 'kepala');
  assert.equal(c.buyUpgrade('pellet').level, 1);
  assert.equal(c.run.coins, 1000 - 75 - 100 - 100);
});

test('tank capacity enforced', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  c.run.coins = 99999;
  assert.equal(c.buyFish('sendok').ok, true);
  assert.equal(c.buyFish('sendok').ok, true);
  assert.equal(c.buyFish('sendok').ok, true); // 4 total = capacity
  assert.equal(c.buyFish('sendok').reason, 'tank-full');
  assert.equal(c.buyEgg().reason, 'tank-full');
});

test('hunger: full -> death ~65s; hatchling 40 dies ~26s unfed; failure state', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  tickFor(c, 25);
  assert.equal(c.run.status, 'playing');
  tickFor(c, 2); // 40 fullness / (100/65) = 26s
  assert.equal(c.run.status, 'failed');
  assert.equal(c.aliveFish().length, 0);
  // retry has no penalty
  assert.equal(c.retryStage().ok, true);
  assert.equal(c.run.coins, 100);
});

test('feeding: free pellet, cooldown, growth 6 -> dewasa, 18 -> raja, drop multiplier', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  const fish = c.run.fish[0];
  assert.equal(c.dropPellet({ x: 10, y: 10 }).ok, true);
  assert.equal(c.run.coins, 100); // free
  const p = c.run.pellets[0];
  assert.equal(c.eatPellet(fish.id, p.id).ok, true);
  assert.equal(fish.fullness, 70); // 40 + 30 (Lv0)
  assert.equal(fish.growthPoints, 1);
  const p2 = c.dropPellet().pellet;
  assert.equal(c.eatPellet(fish.id, p2.id).reason, 'eat-cooldown');
  // force growth thresholds
  fish.growthPoints = 5; fish.eatCooldown = 0;
  c.eatPellet(fish.id, p2.id);
  assert.equal(fish.growthStage, 'dewasa');
  fish.growthPoints = 17; fish.eatCooldown = 0;
  c.eatPellet(fish.id, c.dropPellet().pellet.id);
  assert.equal(fish.growthStage, 'raja');
  // raja drop = 10 * 2.5 = 25
  fish.fullness = 100; fish.dropTimer = 0.1;
  const events = c.tick(0.5);
  const drop = events.find((e) => e.type === 'drop-spawned');
  assert.equal(drop.value, 25);
  assert.equal(drop.kind, 'bronze');
});

test('wantsFood: kenyang/cooldown wander, lapar chase', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  const fish = c.run.fish[0]; // anak, fullness 40
  assert.equal(c.wantsFood(fish), true); // lapar (<65)
  fish.fullness = 70;
  assert.equal(c.wantsFood(fish), false); // kenyang -> wander, tidak target pelet
  fish.fullness = 100;
  assert.equal(c.wantsFood(fish), false);
  fish.fullness = 64;
  assert.equal(c.wantsFood(fish), true); // mulai lapar -> chase lagi
  fish.eatCooldown = 5;
  assert.equal(c.wantsFood(fish), false); // cooldown -> wander
  fish.eatCooldown = 0; fish.growthStage = 'raja'; fish.fullness = 70;
  assert.equal(c.wantsFood(fish), false); // raja kenyang sama
});

test('pellet capacity + golden pellet', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  for (let i = 0; i < 5; i += 1) assert.equal(c.dropPellet().ok, true);
  assert.equal(c.dropPellet().reason, 'pellet-capacity');
  assert.equal(c.dropPellet({}, { golden: true }).reason, 'no-golden-pellet');
  c.run.goldenPellets = 1; c.run.pellets = [];
  const g = c.dropPellet({}, { golden: true }).pellet;
  const fish = c.run.fish[0];
  c.eatPellet(fish.id, g.id);
  assert.equal(fish.fullness, 100);
  assert.equal(fish.growthPoints, 10);
  assert.equal(fish.growthStage, 'dewasa');
});

test('filter slows hunger only, not growth', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  const base = c.hungerDrain();
  c.run.upgrades.filter = 3;
  assert.ok(Math.abs(c.hungerDrain() - base / 2) < 1e-9); // +100% interval
  const fish = c.run.fish[0];
  c.eatPellet(fish.id, c.dropPellet().pellet.id);
  assert.equal(fish.growthPoints, 1); // unchanged by filter
});

test('drops: spawn on interval, collect adds coins, expire after lifetime', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  c.run.fish[0].fullness = 100;
  tickFor(c, 6.5); // sendok drop every 6s
  assert.equal(c.run.drops.length, 1);
  assert.equal(c.run.drops[0].value, 10);
  const res = c.collectDrop(c.run.drops[0].id);
  assert.equal(res.gained, 10);
  assert.equal(c.run.coins, 110);
  tickFor(c, 6.5);
  assert.equal(c.run.drops.length, 1);
  c.run.fish[0].fullness = 100; c.run.fish[0].dropTimer = 999;
  tickFor(c, 12.5);
  assert.equal(c.run.drops.length, 0); // expired uncollected
});

test('key completion -> calm tank, coins uncounted, finish awards shells once + unlocks', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  c.run.coins = 10000;
  c.buyKeyPiece(); c.buyKeyPiece();
  assert.equal(c.run.status, 'playing');
  const third = c.buyKeyPiece();
  assert.equal(third.complete, true);
  assert.equal(c.run.status, 'complete');
  // calm tank: tick does nothing (no hunger death, no drops)
  const fullness = c.run.fish[0].fullness;
  tickFor(c, 30);
  assert.equal(c.run.fish[0].fullness, fullness);
  c.run.drops.push({ id: 'dx', kind: 'gold', value: 35, species: 'lampu', x: 0, y: 0, age: 0 });
  assert.equal(c.collectDrop('dx').gained, 0); // anti-farming: not counted
  const fin = c.finishStage();
  assert.equal(fin.ok, true);
  assert.equal(fin.firstClear, true);
  assert.equal(fin.shellsAwarded, 15); // 10 + 5 fast (elapsed < par)
  assert.equal(c.profile.shells, 15);
  assert.equal(c.profile.unlockedStage, 2);
  assert.equal(c.finishStage().ok, false); // idempotent
  // replay clear pays reduced shells
  c.startStage(1, { seed: 2 });
  c.run.coins = 10000;
  c.buyKeyPiece(); c.buyKeyPiece(); c.buyKeyPiece();
  assert.equal(c.finishStage().shellsAwarded, 2);
});

test('stage 3 extra goal: key alone not enough, need 2 sedot kills', () => {
  const c = newCore();
  c.profile.unlockedStage = 3;
  c.startStage(3, { seed: 7 });
  assert.ok(c.profile.helpersUnlocked.includes('kipas'));
  c.run.coins = 99999;
  c.buyKeyPiece(); c.buyKeyPiece(); c.buyKeyPiece();
  assert.equal(c.run.status, 'playing'); // extra goal unmet
  for (let kill = 0; kill < 2; kill += 1) {
    c.run.enemy = { kind: 'sedot', hp: 1, maxHp: 12, x: 0, y: 0, warned: false };
    assert.equal(c.tapEnemy().defeated, true);
  }
  assert.equal(c.run.sedotKills, 2);
  assert.equal(c.run.status, 'complete');
});

test('stage 6 mochi: driven off 3x completes; caught fish does not count', () => {
  const c = newCore();
  c.profile.unlockedStage = 6;
  c.startStage(6, { seed: 7 });
  assert.ok(c.profile.helpersUnlocked.includes('bel'));
  c.run.coins = 999999;
  c.buyKeyPiece(); c.buyKeyPiece(); c.buyKeyPiece();
  assert.equal(c.run.status, 'playing');
  c.run.enemy = { kind: 'mochi', hp: 6, maxHp: 6, x: 0, y: 0, warned: false };
  const fishId = c.run.fish[0].id;
  c.buyFish('sendok'); // spare fish so tank not empty
  c.enemyEatsFish(fishId);
  assert.equal(c.run.mochiSurvived, 0);
  assert.equal(c.run.enemy, null);
  for (let i = 0; i < 3; i += 1) {
    c.run.enemy = { kind: 'mochi', hp: 1, maxHp: 6, x: 0, y: 0, warned: false };
    c.tapEnemy();
  }
  assert.equal(c.run.mochiSurvived, 3);
  assert.equal(c.run.status, 'complete');
});

test('enemy spawn + escalation anti-farming', () => {
  const c = newCore();
  c.profile.unlockedStage = 3;
  c.startStage(3, { seed: 3 });
  c.run.fish[0].fullness = 100;
  c.run.enemyTimer = 0.1;
  const events = c.tick(0.5);
  assert.ok(events.some((e) => e.type === 'enemy-spawned' && e.kind === 'sedot'));
  assert.equal(c.run.enemy.hp, 20);
  c.run.enemy = null;
  c.run.elapsed = 180; // escalation level 3
  c.run.enemyTimer = 0.1;
  c.tick(0.5);
  assert.equal(c.run.enemy.hp, 20 + 3 * 2); // stronger over time
  assert.equal(c.escalationLevel(), 3);
});

test('chest: S2+, 5 taps, loot applied, never during enemy', () => {
  const c = newCore({ rand: () => 0 }); // first loot entry = coins
  c.profile.unlockedStage = 2;
  c.startStage(2, { seed: 5 });
  c.run.fish[0].fullness = 100;
  c.run.chestTimer = 0.1;
  c.tick(0.5);
  assert.ok(c.run.chest);
  for (let i = 0; i < 4; i += 1) assert.equal(c.tapChest().opened, false);
  const opened = c.tapChest();
  assert.equal(opened.opened, true);
  assert.equal(opened.loot.kind, 'coins');
  assert.equal(c.run.coins, 100 + 75);
  // blocked while enemy active (simulate S3)
  c.profile.unlockedStage = 3;
  c.startStage(3, { seed: 5 });
  c.run.enemy = { kind: 'sedot', hp: 12, maxHp: 12, x: 0, y: 0, warned: false };
  c.run.chestTimer = 0.1;
  c.tick(0.5);
  assert.equal(c.run.chest, null);
});

test('exact save/resume: offline = pause, state identical, rng continues', () => {
  const storage = createMemoryStorage();
  const c = new OddquariumCore({ storage });
  c.profile.unlockedStage = 3;
  c.startStage(3, { seed: 1234 });
  c.run.coins = 777;
  c.buyFish('jam', { x: 111, y: 222 });
  c.buyKeyPiece();
  c.run.fish[0].fullness = 55.5;
  c.run.elapsed = 95.25;
  c.run.enemy = { kind: 'sedot', hp: 7, maxHp: 12, x: 9, y: 9, warned: true };
  c.pause(); // saves
  const snapshot = JSON.stringify(c.run);
  const nextRoll = c.rand(); // what the sequence would produce next

  const c2 = new OddquariumCore({ storage });
  assert.equal(c2.load().ok, true);
  assert.equal(c2.run.status, 'paused'); // never resumes running on its own
  const restored = { ...c2.run };
  const original = JSON.parse(snapshot);
  original.status = 'paused';
  assert.deepEqual(restored, original); // exact: fish, coins, key, enemy, timers
  assert.equal(c2.rand(), nextRoll);    // roll sequence resumes exactly
  assert.equal(c2.profile.unlockedStage, 3);
  // Adventure resumes this run instead of starting over
  assert.equal(c2.resumeAdventure().resumed, true);
  assert.equal(c2.run.coins, c.run.coins);
});

test('corrupt / tampered save is sanitized, never crashes', () => {
  const storage = createMemoryStorage();
  storage.setItem('oddquarium.profile.v1', JSON.stringify({ profile: { shells: -50, unlockedStage: 99 } }));
  storage.setItem('oddquarium.run.v1', JSON.stringify({ run: { stage: 2, coins: -5, keyPieces: 9, fish: [{ species: 'nope' }, { species: 'jam', fullness: 500 }] } }));
  const c = new OddquariumCore({ storage });
  assert.equal(c.load().ok, true);
  assert.equal(c.profile.shells, 0);
  assert.equal(c.profile.unlockedStage, 6);
  assert.equal(c.run.coins, 0);
  assert.equal(c.run.keyPieces, 3);
  assert.equal(c.run.fish.length, 1);
  assert.equal(c.run.fish[0].fullness, 100);
  storage.setItem('oddquarium.profile.v1', '{broken');
  assert.equal(c.load().ok, false);
  assert.equal(c.profile.shells, 0); // fresh profile, no crash
});

test('paused tick is a no-op (auto-pause / tab switch safety)', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  c.pause();
  const before = JSON.stringify(c.run);
  tickFor(c, 60);
  assert.equal(JSON.stringify(c.run), before);
  c.unpause();
  c.tick(10); // dt clamped to 1s: no mass starvation on hitch
  assert.ok(c.run.elapsed <= 1);
  assert.equal(c.run.status, 'playing');
});

test('helper strengths per design arc', () => {
  assert.equal(helperStrength('kipas', 3).pelletFallSlow, 0.30);
  assert.equal(helperStrength('kipas', 5).pelletFallSlow, 0.50);
  assert.ok(helperStrength('kipas', 6).pelletFallSlow > 0.5);
  assert.equal(helperStrength('bel', 5).warningSeconds, 3);
  assert.equal(helperStrength('bel', 6).warningSeconds, 5);
  assert.equal(helperStrength('bel', 6).showsDirection, true);
  assert.ok(helperStrength('sapu', 6).speed > helperStrength('sapu', 1).speed);
});

test('celengan burst + koper pearl via injected rand', () => {
  const c = newCore({ rand: () => 0.05 }); // < 0.10 -> pearl
  c.profile.unlockedStage = 5;
  c.startStage(5, { seed: 1 });
  c.run.coins = 99999;
  const cel = c.buyFish('celengan').fish;
  cel.fullness = 100; cel.dropTimer = 0.1;
  let events = c.tick(0.5);
  const medals = events.filter((e) => e.type === 'drop-spawned');
  assert.equal(medals.length, 4);
  assert.ok(medals.every((e) => e.kind === 'medal' && e.value === 30));
  const kop = c.buyFish('koper').fish;
  kop.fullness = 100; kop.dropTimer = 0.1;
  cel.dropTimer = 999;
  events = c.tick(0.5);
  const pearl = events.find((e) => e.type === 'drop-spawned');
  assert.equal(pearl.kind, 'pearl');
  assert.equal(pearl.value, 150);
});

test('hud + stage select snapshots', () => {
  const c = newCore();
  c.startStage(1, { seed: 1 });
  const hud = c.hudState();
  assert.equal(hud.coins, 100);
  assert.equal(hud.nextKeyPrice, 100);
  assert.equal(hud.capacity, 4);
  const sel = c.stageSelectState();
  assert.equal(sel.length, 6);
  assert.equal(sel[0].unlocked, true);
  assert.equal(sel[1].unlocked, false);
  assert.equal(sel[0].isResumePoint, true);
  assert.ok(Math.abs(HUNGER.drainPerSecond - 100 / 65) < 1e-9);
});

test('fishdex helper: Sapu awal tampil, Kipas/Bel unlock ikut terbuka, save lama termigrasi', () => {
  const c = newCore();
  assert.equal(c.profile.fishdexSeen.sapu, true); // sebelum tutorial pun sudah tampil
  assert.equal(c.profile.fishdexSeen.kipas, undefined);
  c.profile.unlockedStage = 3;
  c.startStage(3, { seed: 3 });
  assert.equal(c.profile.fishdexSeen.kipas, true);
  assert.equal(c.profile.fishdexSeen.bel, undefined);
  c.profile.unlockedStage = 5;
  c.startStage(5, { seed: 5 });
  assert.equal(c.profile.fishdexSeen.bel, true);
  // save lama (Sapu/Kipas unlock tapi fishdexSeen kosong) -> migrasi saat load
  const storage = createMemoryStorage();
  const old = new OddquariumCore({ storage });
  old.profile.helpersUnlocked = ['sapu', 'kipas'];
  old.profile.fishdexSeen = { sendok: true };
  old.save();
  const loaded = new OddquariumCore({ storage }); loaded.load();
  assert.equal(loaded.profile.fishdexSeen.sapu, true);
  assert.equal(loaded.profile.fishdexSeen.kipas, true);
  assert.equal(loaded.profile.fishdexSeen.bel, undefined);
});

test('sedot kabur bawa ikan: enemy selesai, sedotKills tidak naik', () => {
  const c = newCore();
  c.profile.unlockedStage = 3;
  c.startStage(3, { seed: 5 });
  c.buyFish('sendok'); // spare fish
  c.run.enemy = { kind: 'sedot', hp: 20, maxHp: 20, x: 0, y: 0, warned: false };
  const fishId = c.run.fish[0].id;
  const r = c.enemyEatsFish(fishId);
  assert.equal(r.ok, true);
  assert.equal(c.run.enemy, null);
  assert.equal(c.run.sedotKills, 0);
});

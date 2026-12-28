// Oddquarium Adventure 1.0.0 — integrasi (src/main.js).
// Wiring: core (ekonomi/save) + cast (ikan/pelet) + helper + monster +
// ui (menu/HUD/panel/Fishdex/tutorial) + audio (menu/calm/alarm-gap-tense).
// Satu Scene Phaser 1280x720. Tanpa tombol demo.
// QA: ?stage=N langsung masuk stage N (save QA terpisah di memori),
// window.__oddquariumQA.gotoStage(n) / .state() / .core.
import { OddquariumCore, createMemoryStorage, FISH, helpersForStage, helperStrength } from './core.js';
import { preloadCast, createCast } from './cast.js';
import { preloadHelpers, createHelpers } from './helper.js';
import { preloadMonsters, createMonsters } from './monster.js';
import { preloadUI, createUI, uiStateFromCore, STAGE_NAMES } from './ui.js';
import { audio } from './audio.js';

const W = 1280, H = 720;
const FLOOR_Y = 630;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const DROP_TEX = {
  bronze: ['drop-bronze', 'assets/item/currency-food/koin-kecil-bronze.webp', 34],
  silver: ['drop-silver', 'assets/item/currency-food/koin-sedang-perak.webp', 40],
  gold: ['drop-gold', 'assets/item/currency-food/koin-besar-emas-berkilau.webp', 46],
  medal: ['drop-medal', 'assets/item/currency-food/koin-epic-celengan.webp', 44],
  sticker: ['drop-sticker', 'assets/item/currency-food/stiker-legendary-bali.webp', 52],
  pearl: ['drop-pearl', 'assets/item/currency-food/mutiara.webp', 42],
};
const EGG_TIER = { sendok: 'common', jam: 'uncommon', lampu: 'rare', celengan: 'epic', koper: 'legendary' };
const REASON_ID = {
  'not-enough-coins': 'Koin belum cukup 🪙', 'tank-full': 'Tank penuh! Naik stage untuk tank lebih besar',
  'tier-locked': 'Ikan ini terbuka di stage berikutnya', 'key-complete': 'Anak Kunci Emas sudah lengkap!',
  'upgrade-maxed': 'Upgrade sudah MAX', 'pellet-capacity': 'Pelet melayang sudah penuh!',
  'stage-locked': 'Stage masih terkunci 🔒', 'no-golden-pellet': 'Tidak ada pelet emas',
};
const TUTORIALS = {
  1: [
    { id: 's1_makan', text: 'Ketuk air untuk menabur pelet. Peletnya gratis — ikan tumbuh Anak → Remaja → Dewasa!', target: { x: 640, y: 430 }, on: 'pellet' },
    { id: 's1_koin', text: 'Ikan kenyang menjatuhkan koin. Ketuk koinnya — Ikan Sapu juga membantu mengumpulkan.', target: { x: 640, y: 590 }, on: 'collect' },
    { id: 's1_shop', text: 'Belanja di bar atas: beli ikan, lalu 3 potongan Anak Kunci Emas untuk menyelesaikan stage!', target: { x: 640, y: 56 }, on: 'buy' },
  ],
  2: [{ id: 's2_telur', text: 'Stage 2: Telur Acak terbuka! Peti harta juga muncul — ketuk 5× untuk membukanya.', target: { x: 376, y: 56 }, on: 'buy' }],
  3: [
    { id: 's3_kipas', text: 'Ikan Kipas Angin bergabung gratis! Anginnya menahan pelet supaya melayang lebih lama.', target: { x: 1005, y: 315 }, on: 'pellet' },
    { id: 's3_sedot', text: 'Hati-hati Ikan Sedot! Pelet ditahan selama monster ada — ketuk monsternya berkali-kali untuk mengusir.', target: { x: 640, y: 360 }, on: 'enemyHit' },
  ],
  4: [{ id: 's4_celengan', text: 'Ikan Celengan menabung lewat slot di kepalanya. Penuh? Burst medali ungu!', target: { x: 640, y: 360 }, on: 'pellet' }],
  5: [
    { id: 's5_bel', text: 'Ikan Bel bergabung! Dia berbunyi sebelum monster datang — siap-siap senter ya.', target: { x: 185, y: 315 }, on: 'pellet' },
    { id: 's5_gunting', text: 'Ikan Gunting memotong pelet dan menggigit ikan. Ketuk cepat untuk mengusirnya!', target: { x: 640, y: 360 }, on: 'enemyHit' },
  ],
  6: [{ id: 's6_mochi', text: 'Cakar Mochi bisa masuk tank! HUD naik memberi ruang — ketuk badan/cakarnya sampai dia pergi. Bertahan 3×!', target: { x: 640, y: 300 }, on: 'enemyHit' }],
};

class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    const loadingEl = document.getElementById('loading');
    this.load.on('progress', (v) => {
      if (loadingEl) loadingEl.innerHTML = `<div class="ikan">🐠</div><div>Oddquarium lagi disiapin… ${Math.round(v * 100)}%</div>`;
    });
    preloadUI(this);
    preloadCast(this);
    preloadHelpers(this);
    preloadMonsters(this);
    for (const [key, path] of Object.values(DROP_TEX)) this.load.image(key, path);
    for (let i = 1; i <= 5; i++) this.load.image(`chest-${i}`, `assets/item/chest/chest-${i}-${['tertutup', 'celah-cahaya', 'setengah-terbuka', 'terbuka-berkilau', 'terbuka-kosong'][i - 1]}.webp`);
    for (const tier of Object.values(EGG_TIER)) {
      this.load.image(`egg-${tier}`, `assets/item/egg/egg-${tier}-whole.webp`);
      this.load.image(`egg-${tier}-crack`, `assets/item/egg/egg-${tier}-crack2.webp`);
    }
    this.load.image('pellet-golden', 'assets/item/currency-food/pelet-emas.webp');
    this.load.image('icon-kerang', 'assets/item/currency-food/kerang.webp');
    this.load.on('loaderror', (f) => console.warn('[main] aset gagal muat:', f.key, f.src));
  }

  create() {
    document.getElementById('loading')?.remove();
    const params = new URLSearchParams(location.search);
    const qaStage = clamp(parseInt(params.get('stage') || '0', 10) || 0, 0, 6);
    this.qa = qaStage > 0 || params.has('qa');
    this.core = new OddquariumCore(this.qa ? { storage: createMemoryStorage() } : {});
    this.core.load();
    if (this.qa) this.core.profile.unlockedStage = 6;

    audio.init({ preload: false }); // preload audio di latar sesudah scene siap, jangan rebut bandwidth gambar
    audio.setMusicEnabled(this.core.profile.settings.music !== false);
    audio.setSfxEnabled(this.core.profile.settings.sfx !== false);

    this.mode = 'menu'; // menu | stage
    this.currentStage = this.core.run?.stage || this.core.profile.lastStage || 1;
    this.cast = null; this.helpers = null; this.monster = null;
    this.drops = new Map(); this.chestObj = null; this.pendingHatch = new Set();
    this.enemyVisual = false; this.enemyWarning = null; this.visualDefeated = false;
    this.ended = false; this.pausedByPanel = false; this.hudSig = '';
    this.tutorialQueue = []; this.tutorialStage = 0; this.tutorialTotal = 0;
    this.goldenArmed = false; this.saveTimer = 0; this.syncTimer = 0;
    this.hungryWarnedAt = 0; this.snipTimer = 0; this.resultSummary = null;

    this.bg = this.add.image(W / 2, H / 2, 'ui-bg-menu').setDisplaySize(W, H).setDepth(0);
    this.makeBubbles();
    this.makeChips();

    this.ui = createUI(this, {
      onAdventure: () => { const r = this.core.resumeAdventure(); this.enterStage(r.stage); },
      onStageSelect: (n) => this.selectStage(n),
      onBuyFish: (id) => this.buyFish(id),
      onBuyEgg: () => this.buyEgg(),
      onBuyKeyPiece: () => this.buyKey(),
      onBuyUpgrade: (id) => this.buyUpgrade(id),
      onOpenUpgrade: () => {},
      onPause: () => {},
      onResume: () => {},
      onRestartStage: () => { this.core.startStage(this.currentStage, { force: this.qa }); this.enterStage(this.currentStage); },
      onQuitToMenu: () => this.quitToMenu(),
      onNextStage: () => {
        if (this.currentStage >= 6) { this.quitToMenu(); return; }
        const n = this.currentStage + 1;
        if (!(this.core.run && this.core.run.stage === n)) this.core.startStage(n, { force: this.qa });
        this.enterStage(n);
      },
      onToggleMusic: (on) => { this.core.profile.settings.music = on; this.core.save(); audio.setMusicEnabled(on); },
      onToggleSfx: (on) => { this.core.profile.settings.sfx = on; this.core.save(); audio.setSfxEnabled(on); if (on) audio.sfx('click'); },
      onTutorialSkip: () => this.skipTutorial(),
      onTutorialNext: () => this.tutorialNext(),
      onFullscreen: () => window.OddquariumShell?.enterFullscreen(),
      onMochiTap: () => audio.sfx('mochiMeow'),
      onUiSound: (name) => audio.sfx({ click: 'click', buy: 'buy', error: 'error', panel_open: 'panelOpen', panel_close: 'panelClose', select: 'select' }[name] || 'click'),
    }, uiStateFromCore(this.core));

    this.input.on('pointerdown', (pointer, currentlyOver) => this.onTap(pointer, currentlyOver));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.persist(); });
    window.addEventListener('beforeunload', () => this.persist());

    window.__oddquariumQA = {
      gotoStage: (n) => { this.core.profile.unlockedStage = 6; this.core.startStage(clamp(n, 1, 6), { force: true }); this.enterStage(clamp(n, 1, 6), { qa: true }); },
      startTutorial: (n) => { const st = clamp(n || this.currentStage, 1, 6); this.core.profile.tutorialSeenStages = this.core.profile.tutorialSeenStages.filter((x) => x !== st); this.maybeTutorial(st, false); },
      state: () => ({ mode: this.mode, stage: this.currentStage, run: this.core.run && { status: this.core.run.status, coins: this.core.run.coins, fish: this.core.aliveFish().length, keyPieces: this.core.run.keyPieces, enemy: this.core.run.enemy }, cast: this.cast?.getState(), monster: this.monster?.getState(), helpers: this.helpers?.getState(), tutorial: this.tutorialQueue.map((t) => t.id), panel: this.ui?.panelName ?? null }),
      core: this.core,
    };
    window.__oddquariumUI = this.ui;

    setTimeout(() => audio.preload().catch(() => {}), 1500);
    if (qaStage > 0) window.__oddquariumQA.gotoStage(qaStage);
    else { this.showMenu(); }
  }

  // ------------------------------------------------------------------ menu
  showMenu() {
    this.mode = 'menu';
    this.teardownStage();
    this.bg.setTexture('ui-bg-menu').setDisplaySize(W, H);
    this.chipLayer.setVisible(false);
    this.ui.setHudRaised(false);
    this.ui.showMenu(uiStateFromCore(this.core));
    audio.stopAllLoops();
    audio.playMenu();
  }

  quitToMenu() {
    this.persist();
    this.core.abandonRun();
    this.showMenu();
  }

  selectStage(n) {
    const run = this.core.run;
    if (run && run.stage === n && run.status !== 'complete' && run.status !== 'failed') {
      this.enterStage(n); // resume persis
      return;
    }
    const r = this.core.startStage(n, { force: this.qa });
    if (!r.ok) { this.ui.toast(REASON_ID[r.reason] || 'Tidak bisa masuk stage itu'); return; }
    this.enterStage(n);
  }

  // ------------------------------------------------------------------ stage
  enterStage(n, opts = {}) {
    this.teardownStage();
    this.mode = 'stage';
    this.currentStage = n;
    this.ended = false; this.enemyVisual = false; this.enemyWarning = null;
    this.resultSummary = null; this.goldenArmed = false;
    const run = this.core.run;
    if (!run) { this.showMenu(); return; }
    this.bg.setTexture(`ui-bg-stage${n}`).setDisplaySize(W, H);
    this.chipLayer.setVisible(true);

    this.cast = createCast(this, {
      fish: this.core.aliveFish().map((f) => ({
        id: f.id, type: f.species, stage: f.growthStage,
        x: f.x > 0 ? f.x : rand(300, 980), y: f.y > 0 ? f.y : rand(280, 480),
        hunger: 1 - f.fullness / 100, growthPoints: f.growthPoints,
      })),
      capacity: this.core.pelletCapacity(), maxFish: 14, depth: 20, waterY: 88,
      bounds: { left: 95, right: 1185, top: 150, bottom: 620 },
      canFeed: () => !this.monster?.isActive() && !this.enemyVisual,
      onFeedBlocked: () => { audio.sfx('error'); this.ui.toast('Monster datang! Pelet ditahan — usir dulu! 🔦'); },
      onEat: (fish, pellet) => this.onFishEat(fish, pellet),
      onPelletSink: (pellet) => { /* core pellet tetap hidup sampai lifetime; kapasitas sinkron via event expired */ },
      onCelenganBurst: () => { audio.sfx('celenganBurst'); },
      onPelletChange: () => this.updateChips(),
    });
    // Pulihkan pelet tersimpan (posisi persis).
    for (const p of run.pellets) {
      const cp = this.cast.dropPellet(p.x || 640, p.y || 200);
      if (cp) { cp.coreId = p.id; if (p.golden) this.tintGolden(cp); }
    }

    const enabled = helpersForStage(n);
    this.helpers = createHelpers(this, {
      enabled,
      strength: { sapu: helperStrength('sapu', n), kipas: helperStrength('kipas', n), bel: helperStrength('bel', n) },
      depth: 34, floorY: 606,
      getCoins: () => [...this.drops.values()],
      getPellets: () => this.cast?.pellets || [],
      getFish: () => this.cast?.fishes || [],
      onCoinCollected: (coin) => this.collectDrop(coin.id, 'sapu'),
      onWarn: () => audio.sfx('belDing'),
    });

    this.monster = createMonsters(this, {
      width: W, height: H, waterY: 88, depth: 40, manualHit: true, digestMs: 8000,
      showFilter: true, filterLevel: run.upgrades.filter,
      getDamage: () => this.core.senterDamage(),
      hpSedot: 20, hpGunting: 16, hpMochi: 18,
      getFishes: () => this.cast?.fishes || [],
      onSpawn: (type) => this.onMonsterSpawnVisual(type),
      onHit: (type) => audio.sfx(type === 'sedot' ? 'vacuumHit' : type === 'gunting' ? 'guntingHit' : 'mochiPawSplash'),
      onMonsterDefeated: () => { this.visualDefeated = true; },
      onFishCaught: () => { audio.sfx('vacuumGulp'); this.ui.toast('Sedot kabur ke seberang bawa ikan! Bunuh sebelum keluar aquarium! 😱'); },
      onFishRescued: () => { audio.sfx('eggHatch'); this.ui.toast('Ikan selamat! 🎉'); },
      onFishEaten: (fish) => this.onFishEatenByMonster(fish, 'sedot'),
      onFishBitten: () => { audio.sfx('guntingSnip'); this.ui.toast('Ikan digigit Gunting! 😖'); },
      onFishGrabbed: (fish) => this.onMochiGrab(fish),
      onBossHud: (up) => this.ui.setHudRaised(up),
      onEvent: (name) => {
        if (name === 'mochi-warning') audio.sfx('mochiMeow');
        if (name === 'mochi-descend') audio.sfx('mochiPawSplash');
        if (name === 'mochi-gone') this.ui.setHudRaised(false);
      },
    });

    // Pulihkan drop + chest + enemy tersimpan.
    for (const d of run.drops) this.spawnDropSprite(d, d.x || rand(300, 980), d.y || 400);
    if (run.chest) this.spawnChest(run.chest.x || rand(300, 980), run.chest.taps || 0);
    if (run.enemy) this.scheduleEnemyVisual(run.enemy.kind, run.enemy.hp, 0);

    this.ui.showHud(uiStateFromCore(this.core));
    this.hudSig = '';
    this.updateChips();
    this.core.unpause();
    this.handleEvents(this.core.drainEvents());
    audio.stopAllLoops();
    if (!this.enemyVisual) audio.playCalm();
    if (enabled.includes('kipas')) audio.startLoop('kipasWind', { volume: 0.25 });
    this.maybeTutorial(n, opts.qa || this.qa);
    this.persist();
  }

  teardownStage() {
    if (this.cast) { this.cast.destroy(); this.cast = null; }
    if (this.helpers) { this.helpers.destroy(); this.helpers = null; }
    if (this.monster) { this.monster.destroy(); this.monster = null; }
    for (const d of this.drops.values()) d.obj?.destroy();
    this.drops.clear();
    if (this.chestObj) { this.chestObj.destroy(); this.chestObj = null; }
    this.pendingHatch.clear();
    this.enemyVisual = false; this.enemyWarning = null;
    this.ui?.hideTutorial();
    this.tutorialQueue = []; this.tutorialStage = 0; this.tutorialTotal = 0;
  }

  // ------------------------------------------------------------------ input
  onTap(pointer, currentlyOver) {
    if (this.mode !== 'stage' || this.ended) return;
    if (currentlyOver && currentlyOver.length) return; // tombol/slot/drop/chest/chip
    if (this.ui.isPanelOpen()) return;
    const x = pointer.worldX, y = pointer.worldY;
    // Prioritas koin: tap dekat koin (radius 100px) = collect, bukan pelet.
    // Koin cuma 34-52px, susah dipencet di HP (bug Kenichi 1.0.1).
    let near = null, nearD = 100;
    for (const e of this.drops.values()) {
      if (e.collecting || !e.obj?.active) continue;
      const d = Math.hypot(e.obj.x - x, e.obj.y - y);
      if (d < nearD) { nearD = d; near = e; }
    }
    if (near) { this.collectDrop(near.id, 'player'); return; }
    // Monster aktif: tap = senter (hitbox besar), bukan pelet.
    if (this.monster?.isActive()) {
      if (this.monster.hitAt(x, y)) {
        const r = this.core.tapEnemy();
        this.handleEvents(this.core.drainEvents());
        if (r.ok && r.defeated) this.onEnemyDefeatedCore(r.kind);
        this.tutorialAdvance('enemyHit');
        return;
      }
      this.ui.toast('Ketuk monsternya untuk mengusir! 🔦');
      return;
    }
    if (y < 118) return; // zona HUD
    this.dropPelletAt(x, y);
  }

  dropPelletAt(x, y) {
    if (!this.core.run || this.core.run.status !== 'playing') return;
    const golden = this.goldenArmed && this.core.run.goldenPellets > 0;
    const r = this.core.dropPellet({ x, y: Math.max(y, 130) }, { golden });
    if (!r.ok) {
      audio.sfx('error');
      this.ui.toast(REASON_ID[r.reason] || 'Pelet tidak bisa ditabur');
      return;
    }
    const cp = this.cast.dropPellet(x, Math.max(y, 130));
    if (!cp) { // cast penuh/ditahan: batalkan pelet core agar sinkron
      this.core.run.pellets = this.core.run.pellets.filter((p) => p.id !== r.pellet.id);
      return;
    }
    cp.coreId = r.pellet.id;
    if (golden) { this.tintGolden(cp); this.goldenArmed = false; }
    audio.sfx('pelletDrop');
    this.ripple(x, Math.max(y, 130));
    this.handleEvents(this.core.drainEvents());
    this.updateChips();
    this.tutorialAdvance('pellet');
  }

  tintGolden(cp) {
    if (this.textures.exists('pellet-golden')) cp.img.setTexture('pellet-golden').setDisplaySize(30, 30);
    else cp.img.setTint(0xffd23f).setScale(1.6);
  }

  onFishEat(fish, pellet) {
    if (!pellet?.coreId) return;
    const r = this.core.eatPellet(fish.id, pellet.coreId);
    if (r.ok) {
      audio.eatFish(fish.type); // karakter suara beda per ikan (audit SFX 1.0.1)
    }
    this.handleEvents(this.core.drainEvents());
    this.updateChips();
  }

  // ------------------------------------------------------------------ shop
  buyFish(id) {
    const r = this.core.buyFish(id, { x: rand(350, 930), y: rand(280, 460) });
    if (!r.ok) { audio.sfx('error'); this.ui.toast(REASON_ID[r.reason] || 'Tidak bisa beli ikan'); return; }
    audio.sfx('buy');
    this.handleEvents(this.core.drainEvents());
    this.reconcileFish();
    this.refreshHud(true);
    this.tutorialAdvance('buy');
    this.persist();
  }

  buyEgg() {
    const pos = { x: rand(350, 930), y: rand(300, 440) };
    const r = this.core.buyEgg(pos);
    if (!r.ok) { audio.sfx('error'); this.ui.toast(REASON_ID[r.reason] || 'Tidak bisa beli telur'); return; }
    this.handleEvents(this.core.drainEvents());
    this.hatchEgg(r.fish, pos);
    this.refreshHud(true);
    this.tutorialAdvance('buy');
    this.persist();
  }

  hatchEgg(coreFish, pos) {
    this.pendingHatch.add(coreFish.id);
    const tier = EGG_TIER[coreFish.species] || 'common';
    const egg = this.add.image(pos.x, pos.y, `egg-${tier}`).setDisplaySize(74, 92).setDepth(45);
    audio.sfx('eggWobble');
    this.tweens.add({ targets: egg, angle: 14, duration: 130, yoyo: true, repeat: 5, ease: 'Sine.easeInOut' });
    this.time.delayedCall(720, () => {
      if (!egg.active) return;
      egg.setTexture(`egg-${tier}-crack`);
      audio.sfx('eggCrack');
    });
    this.time.delayedCall(1080, () => {
      egg.destroy();
      this.pendingHatch.delete(coreFish.id);
      if (this.mode !== 'stage') return;
      this.reconcileFish();
      audio.sfx('eggHatch');
      if (coreFish.species === 'lampu' || coreFish.species === 'celengan') audio.sfx('hatchRare');
      if (coreFish.species === 'koper') audio.sfx('hatchLegendary');
      this.ui.toast(`Menetas: ${FISH[coreFish.species].name}! 🎉`);
      this.burst(pos.x, pos.y, 0xfff3a6);
    });
  }

  buyKey() {
    const r = this.core.buyKeyPiece();
    if (!r.ok) { audio.sfx('error'); this.ui.toast(REASON_ID[r.reason] || 'Tidak bisa beli kunci'); return; }
    audio.sfx('buy');
    this.ui.toast(`Potongan kunci ${r.owned}/3 didapat! 🗝️`);
    this.handleEvents(this.core.drainEvents());
    this.refreshHud(true);
    this.tutorialAdvance('buy');
    this.persist();
  }

  buyUpgrade(id) {
    const r = this.core.buyUpgrade(id);
    if (!r.ok) { audio.sfx('error'); this.ui.toast(REASON_ID[r.reason] || 'Tidak bisa upgrade'); return; }
    audio.sfx('upgrade');
    if (id === 'capacity') this.cast?.setCapacity(this.core.pelletCapacity());
    if (id === 'filter') this.monster?.setFilterLevel(r.level);
    if (id === 'senter') this.monster?.setFlashlightLevel(r.level);
    this.handleEvents(this.core.drainEvents());
    this.refreshHud(true); // updateHud juga me-rebuild panel upgrade
    this.tutorialAdvance('buy'); // panel masih buka: langkah berikut tampil sesudah panel tutup
    this.updateChips();
    this.persist();
  }

  // ------------------------------------------------------------------ drops
  spawnDropSprite(drop, x, y) {
    if (this.drops.has(drop.id)) return;
    const [key, , size] = DROP_TEX[drop.kind] || DROP_TEX.bronze;
    const img = this.add.image(x, y, key).setDisplaySize(size, size).setDepth(30);
    img.setInteractive({ useHandCursor: true });
    const entry = { id: drop.id, kind: drop.kind, value: drop.value, obj: img, x, y, landed: y >= FLOOR_Y - 4, collecting: false };
    img.on('pointerdown', () => this.collectDrop(drop.id, 'player'));
    this.drops.set(drop.id, entry);
    this.tweens.add({ targets: img, scaleX: img.scaleX * 1.25, scaleY: img.scaleY * 1.25, duration: 160, yoyo: true });
  }

  collectDrop(id, by) {
    const entry = this.drops.get(id);
    if (!entry || entry.credited) return;
    // Sapu menandai entry.collecting=true saat mulai menyedot, lalu
    // memanggil collectDrop ini untuk kredit — jangan ditolak guard itu
    // (bug: koin Sapu hilang tanpa masuk dompet). Guard dobel-kredit
    // memakai entry.credited.
    if (entry.collecting && by !== 'sapu') return;
    entry.collecting = true;
    entry.credited = true;
    const fromX = entry.obj?.active ? entry.obj.x : (entry.x ?? 640);
    const fromY = entry.obj?.active ? entry.obj.y : (entry.y ?? 400);
    const r = this.core.collectDrop(id, { by });
    this.drops.delete(id);
    if (entry.obj?.active) {
      // Koin terbang ke HUD koin (player maupun Sapu dari mulutnya).
      const [, , size] = DROP_TEX[entry.kind] || DROP_TEX.bronze;
      entry.obj.disableInteractive?.();
      entry.obj.setDepth(60).setAlpha(1).setAngle(0).setDisplaySize(size, size);
      this.tweens.add({
        targets: entry.obj, x: 1128, y: 34,
        scaleX: entry.obj.scaleX * 0.35, scaleY: entry.obj.scaleY * 0.35,
        alpha: 0.4, duration: 460, ease: 'Quad.easeIn',
        onComplete: () => entry.obj.destroy(),
      });
    }
    if (r.ok && r.gained > 0) {
      audio.sfx(entry.kind === 'pearl' ? 'pearlCollect' : 'coinCollect');
      if (by === 'sapu') audio.sfx('sapuCollect', { volume: 0.35 }); // di bawah coinCollect agar beda
      this.floatText(fromX, fromY - 24, `+${r.gained}`, '#ffe45c');
    }
    this.handleEvents(this.core.drainEvents());
    this.refreshHud();
    this.persist();
    this.tutorialAdvance('collect');
  }

  // ------------------------------------------------------------------ chest
  spawnChest(x, taps = 0) {
    if (this.chestObj) return;
    const img = this.add.image(x, FLOOR_Y - 26, `chest-${clamp(taps + 1, 1, 4)}`)
      .setDisplaySize(104, 88).setDepth(32).setInteractive({ useHandCursor: true });
    img.setData('taps', taps);
    img.on('pointerdown', () => this.tapChest());
    this.chestObj = img;
    this.tweens.add({ targets: img, y: FLOOR_Y - 34, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  tapChest() {
    if (!this.chestObj || this.ended) return;
    const r = this.core.tapChest();
    if (!r.ok) return;
    audio.sfx('chestTap');
    const img = this.chestObj;
    this.tweens.add({ targets: img, angle: 6, duration: 60, yoyo: true, repeat: 3, onComplete: () => img.setAngle(0) });
    if (!r.opened) {
      img.setTexture(`chest-${clamp(r.taps + 1, 1, 4)}`);
      this.floatText(img.x, img.y - 60, `${r.taps}/5`, '#ffffff');
    } else {
      img.setTexture('chest-4');
      audio.sfx('chestOpen');
      this.burst(img.x, img.y - 20, 0xffd23f);
      const loot = r.loot;
      const msg = loot.kind === 'coins' ? `Peti: +${loot.value} koin! 🪙`
        : loot.kind === 'shells' ? `Peti: +${loot.value} Kerang! 🐚`
        : loot.kind === 'goldenPellet' ? 'Peti: Pelet Emas! Ketuk chip emas lalu tabur ✨'
        : `Peti: Telur gratis menetas jadi ${FISH[loot.species].name}! 🥚`;
      this.ui.toast(msg);
      if (loot.kind === 'shells') audio.sfx('shellCollect');
      if (loot.kind === 'freeEgg') {
        const f = this.core.run.fish.find((x) => x.id === loot.fishId);
        if (f) this.hatchEgg(f, { x: img.x, y: img.y - 90 });
      }
      const gone = img; this.chestObj = null;
      this.time.delayedCall(900, () => gone.destroy());
      this.updateChips();
    }
    this.handleEvents(this.core.drainEvents());
    this.refreshHud(true);
    this.tutorialAdvance('buy'); // langkah peti/telur Stage 2
    this.persist();
  }

  // ------------------------------------------------------------------ monster
  scheduleEnemyVisual(kind, hp, warningSeconds) {
    if (warningSeconds > 0 && this.helpers?.isEnabled('bel')) {
      this.enemyWarning = { kind, hp, at: this.time.now + warningSeconds * 1000 };
      this.helpers.warnMonster(warningSeconds * 1000);
      this.ui.toast('Bel berbunyi… monster mendekat! 🔔');
    } else {
      this.spawnEnemyVisual(kind, hp);
    }
  }

  spawnEnemyVisual(kind, hp) {
    this.enemyWarning = null;
    this.visualDefeated = false;
    const ok = this.monster?.spawnMonster(kind, hp);
    this.enemyVisual = !!ok;
    if (!ok) { // tidak ada ikan target dsb: core enemy tetap, coba lagi sebentar
      this.enemyWarning = { kind, hp, at: this.time.now + 1500 };
      return;
    }
    audio.monsterArrives({ gapMs: 2500 }); // alarm -> gap hening 2,5 dtk -> tense
    if (kind === 'sedot') { audio.startLoop('vacuumSuction', { volume: 0.5 }); this.ui.toast('Ikan Sedot datang! Ketuk untuk mengusir! 🔦'); }
    if (kind === 'gunting') this.ui.toast('Ikan Gunting datang! Ketuk untuk mengusir! ✂️');
    if (kind === 'mochi') this.ui.toast('Mochi menyerang! Ketuk badan/cakarnya! 🐾');
  }

  onMonsterSpawnVisual() { this.enemyVisual = true; }

  onEnemyDefeatedCore(kind) {
    this.enemyVisual = false;
    audio.stopLoop('vacuumSuction');
    audio.sfx(kind === 'sedot' ? 'vacuumDefeat' : kind === 'gunting' ? 'guntingDefeat' : 'mochiDrivenOff');
    if (!this.ended) audio.monsterDefeated(); // tense decay -> hening -> calm
    const goal = this.core.hudState()?.extraGoal;
    this.ui.toast(goal && !goal.met ? `Monster diusir! Target: ${goal.progress}/${goal.target} 🎉` : 'Monster diusir! 🎉');
    this.refreshHud(true);
    this.persist();
  }

  onFishEatenByMonster(fishEntry) {
    if (!fishEntry?.id) return;
    audio.sfx('vacuumGulp');
    const r = this.core.enemyEatsFish(fishEntry.id);
    this.cast?.removeFish(fishEntry.id);
    this.ui.toast('Ikan dimakan Sedot… 😢');
    this.handleEvents(this.core.drainEvents());
    if (r.failed) this.onStageFailed();
    this.persist();
  }

  onMochiGrab(fishEntry) {
    if (!fishEntry?.id) return false;
    audio.sfx('mochiPawSwipe');
    const r = this.core.enemyEatsFish(fishEntry.id); // core: enemy null, bukan "survived"
    this.cast?.removeFish(fishEntry.id);
    this.ui.toast('Mochi menangkap ikan! 😱');
    this.monster?.dismissMonster(); // cakar pergi membawa tangkapan
    this.enemyVisual = false;
    audio.monsterDefeated();
    this.handleEvents(this.core.drainEvents());
    if (r.failed) this.onStageFailed();
    this.persist();
    return true;
  }

  // ------------------------------------------------------------------ events core
  handleEvents(events) {
    for (const e of events || []) {
      switch (e.type) {
        case 'drop-spawned': {
          const f = this.cast?.getFishById(e.fishId);
          const drop = this.core.run?.drops.find((d) => d.id === e.dropId);
          if (drop) this.spawnDropSprite(drop, f ? f.root.x + rand(-14, 14) : rand(300, 980), f ? f.root.y + 26 : 400);
          audio.sfx('coinSpawn'); // vol default pelan di audio.js
          break;
        }
        case 'drop-expired': {
          const entry = this.drops.get(e.dropId);
          if (entry) { this.drops.delete(e.dropId); entry.obj?.destroy(); }
          break;
        }
        case 'pellet-expired': {
          const cp = this.cast?.pellets.find((p) => p.coreId === e.pelletId);
          if (cp) this.cast.removePellet(cp);
          this.updateChips();
          break;
        }
        case 'pellet-cut': this.updateChips(); break;
        case 'fish-grew': {
          this.cast?.setStage(e.fishId, e.to);
          audio.sfx(e.to === 'raja' ? 'growthRaja' : 'growthDewasa');
          const f = this.cast?.getFishById(e.fishId);
          if (f) { this.burst(f.root.x, f.root.y - 30, 0x9be7ff); this.floatText(f.root.x, f.root.y - 56, e.to === 'raja' ? 'Dewasa!' : 'Remaja!', '#9be7ff'); }
          break;
        }
        case 'fish-died': {
          if (e.cause === 'starved') {
            audio.sfx('fishDeath');
            const f = this.cast?.getFishById(e.fishId);
            if (f) this.burst(f.root.x, f.root.y, 0xcfdde6);
            this.cast?.removeFish(e.fishId);
            this.ui.toast('Ikan mati kelaparan… tabur pelet lebih rajin ya 😢');
          }
          break;
        }
        case 'enemy-spawned':
          this.scheduleEnemyVisual(e.kind, e.hp, e.warningSeconds || 0);
          break;
        case 'chest-appeared':
          this.spawnChest(rand(280, 1000), 0);
          audio.sfx('chestAppear');
          this.ui.toast('Peti harta muncul! Ketuk 5×! 🎁');
          break;
        case 'helper-unlocked':
          audio.sfx('helperUnlock');
          this.ui.toast(`Helper baru bergabung: ${{ sapu: 'Ikan Sapu', kipas: 'Ikan Kipas Angin', bel: 'Ikan Bel' }[e.helper] || e.helper}! 🎉`);
          break;
        case 'key-piece-bought': this.refreshHud(true); break;
        case 'stage-complete': this.onStageComplete(); break;
        case 'stage-failed': this.onStageFailed(); break;
        default: break;
      }
    }
  }

  onStageComplete() {
    if (this.ended) return;
    this.ended = true;
    this.enemyVisual = false; this.enemyWarning = null;
    this.monster?.dismissMonster();
    this.ui.setHudRaised(false);
    audio.stopAllLoops();
    audio.sfx('stageComplete');
    audio.playCalm();
    const run = this.core.run;
    const summary = this.core.finishStage(); // Kerang + unlock sekali, idempotent
    this.resultSummary = summary;
    const result = {
      time: fmtTime(run?.elapsed || 0),
      koin: run?.stats?.coinsEarned || 0,
      fish: this.core.aliveFish().length || this.cast?.fishes.length || 0,
      raja: this.cast?.fishes.filter((f) => f.stage === 'raja').length || 0,
      monster: (run?.sedotKills || 0) + (run?.guntingKills || 0) + (run?.mochiSurvived || 0),
      kerang: summary.ok ? summary.shellsAwarded - (summary.fast && summary.firstClear ? 5 : 0) : 0,
      bonusKerang: summary.ok && summary.fast && summary.firstClear ? 5 : 0,
    };
    this.burst(640, 320, 0xffd23f); this.burst(420, 260, 0x9be7ff); this.burst(860, 260, 0xffb3d9);
    this.time.delayedCall(1300, () => {
      if (this.mode === 'stage') this.ui.showStageComplete({ ...uiStateFromCore(this.core), stage: this.currentStage, result });
    });
    this.refreshHud(true);
  }

  onStageFailed() {
    if (this.ended) return;
    this.ended = true;
    this.enemyVisual = false; this.enemyWarning = null;
    this.monster?.dismissMonster();
    this.ui.setHudRaised(false);
    audio.stopAllLoops();
    audio.sfx('stageFail');
    audio.stopMusic();
    this.time.delayedCall(1100, () => {
      if (this.mode === 'stage') this.ui.showStageFailed({ ...uiStateFromCore(this.core), stage: this.currentStage });
    });
  }

  // ------------------------------------------------------------------ tutorial
  // Auto-advance: aksi yang disuruh (pellet/collect/buy/enemyHit) langsung
  // lanjut ke langkah berikutnya. Tombol Lanjut = jalan keluar manual bila
  // aksi belum bisa dilakukan (koin kurang/monster belum datang), Lewati =
  // lewati semua. Panel buka -> UI mem-pause bubble, tutup -> tampil lagi.
  maybeTutorial(stage, skip) {
    if (skip || this.core.profile.tutorialSeenStages.includes(stage) || !TUTORIALS[stage]) return;
    this.tutorialQueue = [...TUTORIALS[stage]];
    this.tutorialStage = stage;
    this.tutorialTotal = this.tutorialQueue.length;
    this.showTutorialStep();
  }

  showTutorialStep() {
    const step = this.tutorialQueue[0];
    if (!step) { this.ui.hideTutorial(); this.finishTutorial(); return; }
    this.ui.showTutorial({
      id: step.id, text: step.text, target: step.target,
      ringSize: step.target.y < 118 ? 96 : 130,
      step: this.tutorialTotal - this.tutorialQueue.length + 1, total: this.tutorialTotal,
    });
  }

  tutorialAdvance(action) {
    const step = this.tutorialQueue[0];
    if (!step || step.on !== action) return;
    this._nextTutorialStep();
  }

  tutorialNext() { // tombol Lanjut
    if (this.tutorialQueue.length) this._nextTutorialStep();
  }

  _nextTutorialStep() {
    this.tutorialQueue.shift();
    if (this.tutorialQueue.length) this.showTutorialStep();
    else { this.ui.hideTutorial(); this.finishTutorial(); }
  }

  skipTutorial() { // Lewati = lewati semua tutorial stage ini
    this.tutorialQueue = [];
    this.ui.hideTutorial();
    this.finishTutorial();
  }

  finishTutorial() {
    if (this.tutorialStage && !this.core.profile.tutorialSeenStages.includes(this.tutorialStage)) {
      this.core.profile.tutorialSeenStages.push(this.tutorialStage);
      this.core.save();
    }
    this.tutorialStage = 0;
    this.tutorialTotal = 0;
  }

  // ------------------------------------------------------------------ HUD/chips/fx
  makeChips() {
    this.chipLayer = this.add.container(0, 0).setDepth(920).setVisible(false);
    const pill = (x, y, w) => {
      const g = this.add.graphics();
      g.fillStyle(0x04202e, 0.78); g.fillRoundedRect(-w / 2, -19, w, 38, 19);
      const c = this.add.container(x, y, [g]);
      this.chipLayer.add(c);
      return c;
    };
    // chip 'Pelet x/y gratis' dihapus (Kenichi)
    this.goldenChip = pill(1046, 642, 190);
    this.goldenChipText = this.add.text(0, 0, '', { fontFamily: 'Fredoka, sans-serif', fontSize: '18px', fontStyle: '700', color: '#ffe45c' }).setOrigin(0.5);
    this.goldenChip.add(this.goldenChipText);
    this.goldenChip.setSize(190, 38).setInteractive({ useHandCursor: true });
    this.goldenChip.on('pointerdown', () => {
      this.goldenArmed = !this.goldenArmed;
      audio.sfx('select');
      this.ui.toast(this.goldenArmed ? 'Pelet Emas siap — ketuk air untuk menabur ✨' : 'Pelet Emas disimpan lagi');
      this.updateChips();
    });
    this.goalChip = pill(640, 692, 430);
    this.goalChipText = this.add.text(0, 0, '', { fontFamily: 'Fredoka, sans-serif', fontSize: '18px', fontStyle: '700', color: '#fff6e0' }).setOrigin(0.5);
    this.goalChip.add(this.goalChipText);
  }

  updateChips() {
    if (!this.core?.run) return;
    const cap = this.core.pelletCapacity();
    const active = this.cast?.pellets.length ?? this.core.run.pellets.length;
    const gold = this.core.run.goldenPellets;
    this.goldenChip?.setVisible(gold > 0);
    this.goldenChipText?.setText(`✨ Pelet Emas ×${gold}${this.goldenArmed ? ' (siap!)' : ''}`);
    const hud = this.core.hudState();
    const goal = hud?.extraGoal;
    this.goalChip?.setVisible(!!goal && !this.ended);
    if (goal) {
      const label = goal.type === 'sedotKills' ? 'Usir Ikan Sedot' : 'Bertahan dari Mochi';
      this.goalChipText.setText(`🎯 ${label}: ${goal.progress}/${goal.target}${goal.met ? ' ✓' : ''}`);
    }
  }

  refreshHud(force = false) {
    if (this.mode !== 'stage' || this.ended || !this.core.run) return; // HUD beku di panel selesai/gagal
    const s = uiStateFromCore(this.core);
    const sig = JSON.stringify([s.koin, s.kerang, s.keyPieces, s.keyPrice, s.egg, s.upgrades, s.fish]);
    if (!force && sig === this.hudSig) return;
    this.hudSig = sig;
    this.ui.updateHud(s);
    this.updateChips();
  }

  makeBubbles() {
    if (!this.textures.exists('main-bubble')) {
      const g = this.add.graphics();
      g.lineStyle(2, 0xdff4ff, 0.8); g.strokeCircle(10, 10, 8);
      g.fillStyle(0xffffff, 0.5); g.fillCircle(7, 7, 2.5);
      g.generateTexture('main-bubble', 20, 20); g.destroy();
    }
    this.add.particles(0, 0, 'main-bubble', {
      x: { min: 90, max: 1190 }, y: 650, lifespan: 5200,
      speedY: { min: -46, max: -24 }, speedX: { min: -8, max: 8 },
      scale: { min: 0.35, max: 1.1 }, alpha: { start: 0.55, end: 0 },
      frequency: 420, quantity: 1,
    }).setDepth(12);
  }

  ripple(x, y) {
    const r = this.add.ellipse(x, y, 30, 12, 0xffffff, 0).setStrokeStyle(3, 0xeaf7ff, 0.9).setDepth(28);
    this.tweens.add({ targets: r, scaleX: 2.6, scaleY: 2.2, alpha: 0, duration: 520, ease: 'Sine.easeOut', onComplete: () => r.destroy() });
  }

  burst(x, y, color) {
    for (let i = 0; i < 16; i++) {
      const s = this.add.circle(x, y, rand(2.5, 5), color, 0.95).setDepth(80);
      this.tweens.add({
        targets: s, x: x + rand(-90, 90), y: y + rand(-80, 30), alpha: 0,
        duration: rand(480, 900), ease: 'Quad.easeOut', onComplete: () => s.destroy(),
      });
    }
  }

  floatText(x, y, text, color) {
    const t = this.add.text(x, y, text, {
      fontFamily: 'Fredoka, sans-serif', fontSize: '24px', fontStyle: '700', color,
      stroke: '#5b3a1e', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(85);
    this.tweens.add({ targets: t, y: y - 52, alpha: 0, duration: 950, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
  }

  // ------------------------------------------------------------------ sinkron & save
  reconcileFish() {
    if (!this.cast || !this.core.run) return;
    const alive = new Map(this.core.aliveFish().map((f) => [f.id, f]));
    for (const cf of [...this.cast.fishes]) {
      if (!alive.has(cf.id)) this.cast.removeFish(cf.id);
    }
    for (const f of alive.values()) {
      if (this.pendingHatch.has(f.id)) continue;
      const cf = this.cast.getFishById(f.id);
      if (!cf) {
        this.cast.addFish({ id: f.id, type: f.species, stage: f.growthStage, x: f.x > 0 ? f.x : rand(350, 930), y: f.y > 0 ? f.y : rand(280, 460), hunger: 1 - f.fullness / 100, growthPoints: f.growthPoints });
      } else if (cf.stage !== f.growthStage) this.cast.setStage(f.id, f.growthStage);
    }
  }

  syncPositions() {
    const run = this.core?.run;
    if (!run) return;
    if (this.cast) {
      for (const f of run.fish) {
        const cf = this.cast.getFishById(f.id);
        if (cf) { f.x = Math.round(cf.root.x); f.y = Math.round(cf.root.y); f.facing = cf.facing; }
      }
      for (const p of run.pellets) {
        const cp = this.cast.pellets.find((x) => x.coreId === p.id);
        if (cp) { p.x = Math.round(cp.x); p.y = Math.round(cp.y); }
      }
    }
    for (const d of run.drops) {
      const entry = this.drops.get(d.id);
      if (entry?.obj) { d.x = Math.round(entry.obj.x); d.y = Math.round(entry.obj.y); }
    }
    if (run.chest && this.chestObj) { run.chest.x = Math.round(this.chestObj.x); run.chest.y = Math.round(this.chestObj.y); }
    if (run.enemy && this.monster) {
      const o = this.monster.objects[run.enemy.kind];
      if (o) { run.enemy.x = Math.round(o.x); run.enemy.y = Math.round(o.y); }
    }
  }

  persist() {
    if (this.mode === 'stage') this.syncPositions();
    this.core?.save();
  }

  setPausedAll(paused) {
    if (paused === this.pausedByPanel) return;
    this.pausedByPanel = paused;
    if (paused) { this.persist(); this.core.pause(); }
    else if (!this.ended) this.core.unpause();
    this.cast?.setPaused(paused);
    this.helpers?.setPaused(paused);
    this.monster?.setPaused(paused);
  }

  // ------------------------------------------------------------------ loop
  update(time, deltaMs) {
    if (this.mode !== 'stage' || !this.core.run) return;
    const dt = Math.min(deltaMs || 16.7, 50) / 1000; // selaras clamp cast/helper/monster: lag = slow-motion seragam, lapar tetap adil
    const panelPause = ['upgrade', 'pause', 'settings', 'confirm-quit'].includes(this.ui.panelName);
    this.setPausedAll(panelPause || document.hidden);
    if (this.pausedByPanel) return;

    if (!this.ended && this.core.run.status === 'playing') {
      this.handleEvents(this.core.tick(dt));
    }

    // Bel warning -> monster visual muncul.
    if (this.enemyWarning && time >= this.enemyWarning.at && !this.ended) {
      const { kind, hp } = this.enemyWarning;
      this.spawnEnemyVisual(kind, hp);
    }
    // Gunting memotong pelet yang dekat.
    if (this.monster?.getState().gunting === 'chasing' && this.cast) {
      this.snipTimer -= dt;
      const g = this.monster.objects.gunting;
      const near = this.cast.pellets.find((p) => !p.gulpFish && Math.hypot(p.x - g.x, p.y - g.y) < 78);
      if (near && this.snipTimer <= 0) {
        this.snipTimer = 1.4;
        if (near.coreId) this.core.enemyCutsPellet(near.coreId);
        this.cast.removePellet(near);
        audio.sfx('guntingCut');
        this.floatText(near.x, near.y - 20, '✂️', '#ffffff');
        this.handleEvents(this.core.drainEvents());
        this.updateChips();
      }
      if (Math.random() < dt * 0.7) audio.sfx('guntingSnip', { volume: 0.5 });
    }

    // Drop jatuh ke dasar.
    for (const entry of this.drops.values()) {
      if (!entry.obj?.active || entry.collecting) continue;
      if (entry.obj.y < FLOOR_Y) {
        entry.obj.y = Math.min(FLOOR_Y, entry.obj.y + 92 * dt);
        entry.obj.x += Math.sin(time / 320 + entry.obj.y / 40) * 14 * dt;
        entry.landed = entry.obj.y >= FLOOR_Y - 2;
      }
      entry.x = entry.obj.x; entry.y = entry.obj.y;
    }

    // Sinkron hunger/noEat/pucat ikan.
    this.syncTimer -= dt;
    if (this.syncTimer <= 0) {
      this.syncTimer = 0.4;
      this.reconcileFish();
      let anyHungry = false;
      for (const f of this.core.aliveFish()) {
        const cf = this.cast?.getFishById(f.id);
        if (!cf) continue;
        cf.hunger = clamp(1 - f.fullness / 100, 0, 1);
        cf.noEat = !this.core.wantsFood(f);
        // Kenyang/cooldown: langsung lepas target pelet, wander saja.
        if (cf.noEat && cf.pellet && !cf.gulping) cf.pellet = null;
        const tint = f.fullness <= 15 ? 0xa9c2d2 : f.fullness <= 30 ? 0xd3e2ea : 0xffffff;
        for (const part of Object.values(cf.parts)) part.setTint?.(tint);
        if (f.fullness <= 15) anyHungry = true;
      }
      if (anyHungry && time - this.hungryWarnedAt > 9000 && !this.ended) {
        this.hungryWarnedAt = time;
        audio.sfx('hungry');
        this.ui.toast('Ada ikan kelaparan (pucat)! Tabur pelet! 🍽️');
      }
      this.refreshHud();
    }

    this.saveTimer -= dt;
    if (this.saveTimer <= 0) { this.saveTimer = 2.5; this.persist(); }
  }
}

export function boot(config = {}) {
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', width: W, height: H,
    backgroundColor: '#86c6e8',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: W, height: H },
    render: { antialias: true, roundPixels: false },
    fps: { target: 60, smoothStep: false }, // delta asli: clock/tween real-time walau fps rendah
    ...config,
    scene: [GameScene],
  });
  window.__oddquariumGame = game;
  return game;
}
export default boot;

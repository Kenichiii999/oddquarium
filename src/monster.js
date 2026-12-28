// Oddquarium Adventure 1.0.0 — monster.js (Tim Cast/Monster).
// Ikan Sedot (stage 3+), Ikan Gunting (stage 5+), Mochi boss (stage 6),
// senter tap. Tanpa HP bar/retakan: kondisi dibaca dari flash/squash/
// shake/pucat progresif. Perut kaca Sedot KOSONG sampai ikan benar-
// benar tersedot. Hitbox tembak BESAR (ellipse jauh melebihi sprite).
// Selama monster aktif pelet ditahan: core memasang cast canFeed =
// () => monster.canFeed(). Mochi v20: badan v18/v20 di belakang kaca +
// cakar v1 raksasa terpisah foreground, warna cakar oranye sama badan;
// fase boss memanggil onBossHud(true) agar HUD naik keluar, selesai
// onBossHud(false). Filter gantung/toples tersedia tapi default MATI
// (opts.showFilter/showJar) agar tidak dobel dengan HUD core.
// API game (bukan demo, tanpa tombol demo):
//
//   preloadMonsters(scene, 'assets/monster', 'assets/mochi')
//   const monster = createMonsters(scene, {
//     width:1280,height:720,waterY:88,hudHeight:58,depth:20,
//     flashlightLevel:0,        // 0..3 -> damage senter 1/1.5/2/3 per tap
//     getDamage: () => core.senterDamage(),   // alternatif damage dinamis
//     hpSedot:20, hpGunting:16, hpMochi:18,  // HP core ENEMIES (override ok)
//     digestMs:0,               // >0: ikan di perut Sedot dimakan setelah ms ini
//     getFishes: () => cast.fishes,       // target terdekat (Mochi/Gunting/Sedot)
//     getFishTarget: () => cast.nearestFish(640,400), // alternatif satu target
//     onSpawn(type), onMonsterDefeated(type), onLoot(key,x,y,count),
//     onFishCaught(fish), onFishRescued(fish), onFishEaten(fish),
//     onFishBitten(fish), onFishGrabbed(fish)->bool (Mochi; true=core tangani),
//     onBossHud(up), onEvent(name), autoUpdate:true,
//   });
//   monster.spawnSedot() / spawnGunting() / spawnMochi() / spawnMonster(type)
//   monster.hitAt(x,y) -> bool   // tap senter, hitbox besar; true = kena
//   monster.isActive() / monster.canFeed()   // canFeed=false saat monster aktif
//   monster.setFlashlightLevel(0..3)
//   monster.setFilterLevel(0..3) / setJar(active,max,level) // bila show*
//   monster.getState() / monster.destroy()
// Target ikan diterima sebagai entri cast {root,setFrozen} atau
// GameObject langsung; entri cast otomatis di-freeze saat ditangkap/
// digigit dan dilepas saat selamat.

const Phaser = () => window.Phaser;

// ---------------------------------------------------------------- aset
// [key, path relatif terhadap basePath]
export const MONSTER_ASSETS = [
  ['sedot-badan', 'vacuum/badan-mata-terbuka.png'],
  ['sedot-badan-merem', 'vacuum/badan-mata-tertutup.png'],
  ['sedot-badan-strain', 'vacuum/badan-strain.png'], // v2 perut kosong, mata strain menyedot
  ['sedot-selang', 'vacuum/selang.png'], // v6: lengkung besar, depan nyambung nozzle, belakang masuk badan
  ['sedot-nozzle', 'vacuum/nozzle.png'],
  ['sedot-perut-kaca', 'vacuum/perut-kaca.png'],
  ['sedot-ikan-tertelan', 'vacuum/ikan-tertelan.png'],
  ['sedot-ekor', 'vacuum/ekor.png'],
  ['sedot-sirip', 'vacuum/sirip-renang.png'],
  ['gunting-bilah-atas', 'gunting/potongan-a-bilah-atas.png'],
  ['gunting-bilah-bawah', 'gunting/potongan-b-bilah-bawah.png'],
  ['gunting-mata', 'gunting/mata-pivot-terbuka.png'],
  ['gunting-mata-merem', 'gunting/mata-pivot-tertutup.png'],
  ['filter-lv0', 'filter/filter-gantung-lv0.webp'],
  ['filter-lv1', 'filter/filter-gantung-lv1.webp'],
  ['filter-lv2', 'filter/filter-gantung-lv2.webp'],
  ['filter-lv3', 'filter/filter-gantung-lv3.webp'],
  ['toples-lv0', 'toples/toples-pelet-lv0.webp'],
  ['toples-lv1', 'toples/toples-pelet-lv1.webp'],
  ['toples-lv2', 'toples/toples-pelet-lv2.webp'],
  ['toples-lv3', 'toples/toples-pelet-lv3.webp'],
  ['toples-terbuka', 'toples/toples-pelet-terbuka.webp'],
  ['koin-perak', 'item/koin-sedang-perak.webp'],
  ['koin-emas', 'item/koin-besar-emas-berkilau.webp'],
  ['pelet', 'item/pelet-lv0.webp'],
  ['ikan-dummy', 'item/ikan-dummy-sendok.png'],
];

// Mochi v20 yang good: badan v18 (duduk/berdiri/loncat) + v20
// (ngegantung/serang, tanpa plank) + cakar v1 warna badan oranye.
export const MOCHI_ASSETS = [
  ['mochi-sit', 'sprite-v18/1-duduk.webp'],
  ['mochi-reach', 'sprite-v18/2-berdiri-tangan-atas.webp'],
  ['mochi-jump', 'sprite-v18/3-loncat.webp'],
  ['mochi-hang', 'sprite-v20/4-ngegantung-rim.webp'],
  ['mochi-attack', 'sprite-v20/5-serang.webp'],
  ['mochi-arm', 'sprite-v20/lengan-serang-v1-warna-badan.webp'],
];

export function preloadMonsters(scene, basePath = 'assets/monster', mochiBasePath = 'assets/mochi') {
  const base = basePath.replace(/\/$/, '');
  for (const [key, rel] of MONSTER_ASSETS) {
    if (!scene.textures.exists(key)) scene.load.image(key, `${base}/${rel}`);
  }
  const mbase = mochiBasePath.replace(/\/$/, '');
  for (const [key, rel] of MOCHI_ASSETS) {
    if (!scene.textures.exists(key)) scene.load.image(key, `${mbase}/${rel}`);
  }
}
export const preloadMonster = preloadMonsters;

// ------------------------------------------------- data pivot (parts-final)
// Disalin dari parts-final/{vacuum,gunting}/pivots.json + aturan qa_assemble.py:
// posisi anchor = center_frac*canvas + (anchor_frac-0.5)*ukuran_tampil,
// rotasi PIL (CCW+) => sudut Phaser = -rotation_deg.
// Gunting: anchor kedua bilah dipaksa ke pivot_frac_canvas, rotasi di pivot itu.
const VACUUM = {
  canvas: [1024, 663],
  order: ['ekor', 'sirip', 'badan', 'selang', 'ikanTertelan', 'perutKaca', 'nozzle'],
  parts: {
    badan:        { key: 'sedot-badan',        anchor: [0.5, 0.5],   center: [0.451, 0.545], w: 0.66,  rot: 0,   size: [837, 546] },
    selang:       { key: 'sedot-selang',       anchor: [0.5, 0.5],   center: [0.505, 0.345], w: 0.635, rot: -5,  size: [1691, 1127] },
    nozzle:       { key: 'sedot-nozzle',       anchor: [0.06, 0.52], center: [0.831, 0.61],  w: 0.34,  rot: 0,   size: [544, 510] },
    perutKaca:    { key: 'sedot-perut-kaca',   anchor: [0.5, 0.5],   center: [0.486, 0.745], w: 0.26,  rot: -6,  size: [470, 341] },
    ikanTertelan: { key: 'sedot-ikan-tertelan',anchor: [0.5, 0.5],   center: [0.486, 0.775], w: 0.185, rot: 0,   size: [383, 243] },
    ekor:         { key: 'sedot-ekor',         anchor: [0.93, 0.5],  center: [0.105, 0.63],  w: 0.21,  rot: 0,   size: [428, 509] },
    sirip:        { key: 'sedot-sirip',        anchor: [0.78, 0.12], center: [0.265, 0.885], w: 0.165, rot: -18, size: [306, 262] },
  },
};
const GUNTING = {
  canvas: [1024, 534],
  pivot: [0.51, 0.5],
  order: ['bilahBawah', 'bilahAtas', 'mata'],
  parts: {
    bilahAtas:  { key: 'gunting-bilah-atas',  anchor: [0.55387, 0.4006],  center: [0.49, 0.47], w: 0.7,    rot: 0, size: [1977, 1001], atPivot: true },
    bilahBawah: { key: 'gunting-bilah-bawah', anchor: [0.54173, 0.5984],  center: [0.49, 0.47], w: 0.7,    rot: 0, size: [1977, 1001], atPivot: true },
    mata:       { key: 'gunting-mata',        anchor: [0.5, 0.53],        center: [0.51, 0.5],  w: 0.1125, rot: 0, size: [282, 299] },
  },
};

// Filter gantung v6 (kanvas acuan 1280x720): bar HUD y0..108, kotak
// Koin y6..62 + Kerang y62..106 di x1002..1254 (ui.js). Filter hang-on
// di pojok kanan atas aquarium DI BAWAH HUD: tepi atas sprite dipin di
// y114 (origin 1,0) menempel rim bawah HUD/permukaan air, jadi badan
// filter tidak pernah menembus kotak Koin/Kerang di level berapa pun
// (lv0 y114..218, lv3 y114..242). Lip tray outlet ada di ~0,65 tinggi
// sprite; waterfall/ripple mengikuti tray, intake tube di bawahnya.
// Depth 81: di depan ikan/kaca, di bawah HUD (900)/panel/tutorial.
const FILTER_HEIGHTS = [104, 112, 120, 128]; // ukuran awal prototipe, hang-on pojok kanan atas
const FILTER_RIGHT_X = 1256; // tepi kanan sprite, di dalam bingkai tank
const FILTER_TOP_Y = 114; // 6px di bawah bar HUD (108) & Kerang (106)
const FILTER_TRAY_FRAC = 0.65; // posisi lip tray outlet di sprite v6
const JAR_MAX_BY_LEVEL = [4, 8, 12, 16];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// warna pucat progresif: putih -> abu-biru (maks ~24% sesuai manifest senter)
function paleTint(frac) {
  const c = Phaser().Display.Color.Interpolate.ColorWithColor(
    Phaser().Display.Color.ValueToColor(0xffffff),
    Phaser().Display.Color.ValueToColor(0x8fa8bc),
    100, clamp(frac, 0, 1) * 100);
  return Phaser().Display.Color.GetColor(c.r, c.g, c.b);
}

function makeParticleTextures(scene) {
  if (scene.textures.exists('monster-dot')) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xffffff, 1); g.fillCircle(8, 8, 8);
  g.generateTexture('monster-dot', 16, 16); g.clear();
  g.lineStyle(2, 0xdff4ff, 0.9); g.strokeCircle(10, 10, 8);
  g.fillStyle(0xffffff, 0.55); g.fillCircle(7, 7, 2.5);
  g.generateTexture('monster-bubble', 20, 20); g.clear();
  // bintang 4 titik untuk flash senter / bintang pusing
  g.fillStyle(0xfff3b0, 1);
  g.beginPath();
  const cx = 16, cy = 16, R = 15, r = 5;
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? R : r, a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath(); g.fillPath();
  g.generateTexture('monster-star', 32, 32);
  g.destroy();
}

// UKURAN (Kenichi, canvas acuan 1280x720): ikan Anak 64 / Remaja 96 / Dewasa 128 px;
// proporsi alien Insaniquarium: Sedot bulky display width 180px (~14% lebar tank),
// Gunting panjang 190px (~15%) — lebih besar dari Dewasa tapi tank tetap lega.
// Aspek sprite Sedot lebar (nozzle+selang, kanvas 1024x663) sehingga tinggi di
// 180px ≈117px; JANGAN distorsi sprite demi tinggi 150-165px. Tinggi Gunting
// di 190px ≈99px (kanvas 1024x534). Semua dikali s = width/1280; lebar bisa
// dioverride lewat opts.sedotWidth / opts.guntingWidth (satuan px kanvas 1280,
// dikirim main.js dari SIZES.sedot=180 / SIZES.gunting=190).
// Rakit satu monster dari part; container luar = posisi+facing, dalam = squash/bob.
function buildMonster(scene, spec, displayWidth) {
  const [cw, ch] = spec.canvas;
  const H = displayWidth * ch / cw;
  const inner = scene.add.container(0, 0);
  const parts = {};
  for (const name of spec.order) {
    const p = spec.parts[name];
    const dispW = p.w * displayWidth;
    const dispH = dispW * p.size[1] / p.size[0];
    let ax, ay;
    if (p.atPivot) { ax = spec.pivot[0] * displayWidth; ay = spec.pivot[1] * H; }
    else {
      ax = p.center[0] * displayWidth + (p.anchor[0] - 0.5) * dispW;
      ay = p.center[1] * H + (p.anchor[1] - 0.5) * dispH;
    }
    const img = scene.add.image(ax - displayWidth / 2, ay - H / 2, p.key);
    img.setOrigin(p.anchor[0], p.anchor[1]);
    img.setDisplaySize(dispW, dispH);
    img.angle = -p.rot; // PIL CCW -> Phaser CW
    img.setData('baseAngle', img.angle);
    img.setData('baseScaleX', img.scaleX); img.setData('baseScaleY', img.scaleY);
    inner.add(img);
    parts[name] = img;
  }
  const outer = scene.add.container(-9999, -9999, [inner]);
  outer.setSize(displayWidth, H);
  outer.setVisible(false);
  return { outer, inner, parts, w: displayWidth, h: H };
}

// local (relatif pusat container, sebelum facing) -> world
function localToWorld(mon, lx, ly) {
  return { x: mon.outer.x + mon.facing * lx, y: mon.outer.y + ly };
}

export function createMonsters(scene, opts = {}) {
  const P = Phaser();
  const W = opts.width || 1280, H = opts.height || 720;
  const s = W / 1280; // skala dari kanvas acuan 1280x720
  const hudH = (opts.hudHeight ?? 64) * s;
  const waterY = (opts.waterY ?? 88) * s; // permukaan air pra-Mochi y=88 di bawah HUD
  const depth = opts.depth ?? 20;
  // HP selaras core ENEMIES (Sedot 20, Gunting 16, Mochi 18); damage
  // senter per level 1/1.5/2/3 atau dinamis via opts.getDamage.
  // opts.manualHit: handler tap internal mati, integrator memanggil
  // hitAt() sendiri (satu jalur damage, sinkron core). opts.onHit(type,hp).
  // opts.tapsSedot/tapsGunting/tapsMochi diterima sebagai alias HP.
  let flashlightLevel = clamp(opts.flashlightLevel ?? 0, 0, 3);
  const hpFor = (type) => type === 'sedot' ? (opts.hpSedot ?? opts.tapsSedot ?? 20)
    : type === 'gunting' ? (opts.hpGunting ?? opts.tapsGunting ?? 16)
    : (opts.hpMochi ?? opts.tapsMochi ?? 18);
  const damagePerTap = () => Math.max(1, opts.getDamage?.() ?? opts.damagePerTap
    ?? [1, 1.5, 2, 3][flashlightLevel]);
  makeParticleTextures(scene);

  const tweens = [], timers = [], emitters = [], roots = [];
  const tw = (cfg) => { const t = scene.tweens.add(cfg); tweens.push(t); return t; };
  const every = (delay, fn) => { const t = scene.time.addEvent({ delay, loop: true, callback: fn }); timers.push(t); return t; };
  const after = (delay, fn) => { const t = scene.time.delayedCall(delay, fn); timers.push(t); return t; };
  let destroyed = false;
  let paused = false;
  let lastTapAt = -9999;

  // ---------------------------------------------------------- target ikan
  // Game: target dari cast (getFishes/getFishTarget). Ikan dummy hanya
  // bila opts.allowDummyFish (QA visual), default mati.
  const dummy = opts.allowDummyFish ? scene.add.image(W * 0.55, H * 0.58, 'ikan-dummy') : null;
  if (dummy) {
    dummy.setDisplaySize(96 * s, 96 * s * 455 / 1188).setDepth(depth - 5);
    roots.push(dummy);
  }
  const fish = {
    obj: dummy, entry: null, isDummy: !!dummy, state: 'free', // free|spiral|caught|bitten|eaten
    vx: 55 * s, baseY: H * 0.58, t: Math.random() * 10,
    origScaleX: dummy?.scaleX ?? 1, origScaleY: dummy?.scaleY ?? 1,
  };
  function normalizeTarget(t) {
    if (!t) return null;
    const obj = t.root || t.gameObject || t.sprite || (t.setPosition ? t : null);
    return obj ? { entry: t.root ? t : null, obj } : null;
  }
  function acquireFish(nearX = W / 2, nearY = H / 2) {
    let t = null;
    const list = opts.getFishes?.();
    if (Array.isArray(list) && list.length) {
      let bd = Infinity;
      for (const f of list) {
        const n = normalizeTarget(f);
        if (!n || f.frozen || !n.obj.visible) continue;
        const d = Math.hypot(n.obj.x - nearX, n.obj.y - nearY);
        if (d < bd) { bd = d; t = f; }
      }
    }
    if (!t && opts.getFishTarget) t = opts.getFishTarget();
    const n = normalizeTarget(t);
    if (n) {
      fish.obj = n.obj; fish.entry = n.entry; fish.isDummy = false;
      fish.origScaleX = n.obj.scaleX; fish.origScaleY = n.obj.scaleY;
      dummy?.setVisible(false);
    } else if (dummy) {
      fish.obj = dummy; fish.entry = null; fish.isDummy = true;
      if (t && typeof t.x === 'number') dummy.setPosition(t.x, t.y);
      dummy.setVisible(true);
      fish.origScaleX = dummy.scaleX; fish.origScaleY = dummy.scaleY;
    } else {
      fish.obj = null; fish.entry = null;
      return null;
    }
    fish.state = 'free';
    return fish.obj;
  }
  const fishRef = () => fish.entry || fish.obj;
  function restoreFishVisual() {
    const o = fish.obj;
    if (!o) return;
    o.setScale(fish.origScaleX, fish.origScaleY);
    o.setAngle(0); o.clearTint?.(); o.setAlpha(1); o.setVisible(true);
  }

  // ---------------------------------------------------------- senter (beam+ring+flash)
  const beamG = scene.add.graphics().setDepth(depth + 40); roots.push(beamG);
  function senterFx(x, y) {
    const topX = x + (x < W / 2 ? 90 : -90) * s, topY = hudH * 0.4;
    const beam = { a: 0.55 };
    const draw = () => {
      beamG.clear();
      beamG.fillStyle(0xfff6c8, beam.a * 0.5);
      beamG.beginPath();
      beamG.moveTo(topX - 14 * s, topY); beamG.lineTo(topX + 14 * s, topY);
      beamG.lineTo(x + 46 * s, y); beamG.lineTo(x - 46 * s, y);
      beamG.closePath(); beamG.fillPath();
      beamG.fillStyle(0xffffff, beam.a * 0.35);
      beamG.beginPath();
      beamG.moveTo(topX - 6 * s, topY); beamG.lineTo(topX + 6 * s, topY);
      beamG.lineTo(x + 20 * s, y); beamG.lineTo(x - 20 * s, y);
      beamG.closePath(); beamG.fillPath();
    };
    draw();
    tw({ targets: beam, a: 0, duration: 260, ease: 'Quad.easeOut', onUpdate: draw, onComplete: () => beamG.clear() });
    const ring = scene.add.ellipse(x, y, 54 * s, 54 * s, 0xffffff, 0)
      .setStrokeStyle(5, 0xffe27a, 1).setDepth(depth + 41);
    tw({ targets: ring, scaleX: 3.2, scaleY: 3.2, alpha: 0, duration: 380, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
    const core = scene.add.circle(x, y, 26 * s, 0xfff6b0, 0.9).setDepth(depth + 41.5);
    tw({ targets: core, scale: 2.4, alpha: 0, duration: 320, ease: 'Quad.easeOut', onComplete: () => core.destroy() });
    const flash = scene.add.image(x, y, 'monster-star').setDepth(depth + 42).setScale(0.7);
    tw({ targets: flash, scale: 3.4 * s, angle: 70, alpha: 0, duration: 340, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
  }

  function bubblePop(x, y, n = 26, big = false) {
    const e = scene.add.particles(x, y, 'monster-bubble', {
      speed: { min: 40, max: big ? 260 : 170 }, lifespan: { min: 350, max: 800 },
      scale: { start: big ? 1.6 : 1, end: 0.2 }, alpha: { start: 0.95, end: 0 },
      gravityY: -160, emitting: false,
    }).setDepth(depth + 35);
    emitters.push(e);
    e.explode(n, x, y);
    after(1000, () => e.destroy());
  }

  function dropLoot(key, x, y, count) {
    for (let i = 0; i < count; i++) {
      const coin = scene.add.image(x + (i - (count - 1) / 2) * 44 * s, y, key)
        .setDisplaySize(46 * s, 46 * s).setDepth(depth + 30);
      tw({ targets: coin, y: y - 46 * s, duration: 240, ease: 'Quad.easeOut', yoyo: false,
        onComplete: () => tw({ targets: coin, y: H - 60 * s, angle: 160, duration: 950, ease: 'Quad.easeIn',
          onComplete: () => tw({ targets: coin, alpha: 0, duration: 250, onComplete: () => coin.destroy() }) }) });
    }
    opts.onLoot?.(key, x, y, count);
  }

  // ---------------------------------------------------------- monster generik
  function setupMonster(spec, displayWidth, tapsNeeded, type) {
    const mon = buildMonster(scene, spec, displayWidth);
    mon.type = type; mon.facing = 1; mon.state = 'idle'; mon.hp = tapsNeeded; mon.tapsNeeded = tapsNeeded;
    mon.outer.setDepth(depth);
    roots.push(mon.outer);
    if (!opts.manualHit) mon.outer.setInteractive({
      hitArea: new P.Geom.Rectangle(-mon.w / 2 - 115 * s, -mon.h / 2 - 95 * s, mon.w + 230 * s, mon.h + 190 * s), // hitbox tap jauh lebih besar dari sprite
      hitAreaCallback: P.Geom.Rectangle.Contains, useHandCursor: true,
    });
    if (!opts.manualHit) mon.outer.on('pointerdown', (pointer) => hitMonster(type, pointer.worldX, pointer.worldY));
    // idle: bob + ekor/sirip/selang gerak halus
    mon.bobTween = tw({ targets: mon.inner, y: 7 * s, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return mon;
  }
  function applyPale(mon) {
    const tint = paleTint(1 - mon.hp / mon.tapsNeeded);
    for (const p of Object.values(mon.parts)) p.setTint(tint);
  }
  function hitReaction(mon, x, y) {
    for (const p of Object.values(mon.parts)) p.setTintFill(0xffffff);
    after(95, () => { if (!destroyed && mon.state !== 'dead') applyPale(mon); });
    const sx = mon.inner.scaleX, sy = mon.inner.scaleY;
    tw({ targets: mon.inner, scaleX: sx * 1.08, scaleY: sy * 0.9, duration: 80, yoyo: true, ease: 'Quad.easeOut' });
    const ox = mon.outer.x;
    tw({ targets: mon.outer, x: ox + (mon.outer.x < x ? -1 : 1) * 7 * s, duration: 55, yoyo: true, repeat: 3, ease: 'Sine.easeInOut',
      onComplete: () => { mon.outer.x = ox; } });
  }
  function blinkLoop(mon, partName, openKey, closedKey, canBlink) {
    const schedule = () => after(2200 + Math.random() * 1800, () => {
      if (destroyed) return;
      if (mon.outer.visible && canBlink()) {
        mon.parts[partName].setTexture(closedKey);
        after(140, () => { if (!destroyed && canBlink()) mon.parts[partName].setTexture(openKey); });
      }
      schedule();
    });
    schedule();
  }

  const sedot = setupMonster(VACUUM, (opts.sedotWidth ?? 180) * s, hpFor('sedot'), 'sedot');
  const gunting = setupMonster(GUNTING, (opts.guntingWidth ?? 190) * s, hpFor('gunting'), 'gunting');
  sedot.parts.ikanTertelan.setVisible(false); // perut kaca KOSONG sampai ikan tersedot
  // gerak idle part Sedot: ekor wag kiri-kanan + foreshorten scaleX
  // (memendek 26% di ujung sapuan, part sama tanpa sprite baru), sirip
  // flap, selang sway maks ±1.2°
  sedot.parts.ekor.angle -= 10;
  tw({ targets: sedot.parts.ekor, angle: '+=20', duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  const ekorSX = sedot.parts.ekor.scaleX;
  sedot.parts.ekor.scaleX = ekorSX * 0.74;
  tw({ targets: sedot.parts.ekor, scaleX: ekorSX, duration: 310, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  tw({ targets: sedot.parts.sirip, angle: '-=13', duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  tw({ targets: sedot.parts.selang, angle: '+=1.2', duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  blinkLoop(sedot, 'badan', 'sedot-badan', 'sedot-badan-merem', () => !['sucking', 'holding'].includes(sedot.state));
  blinkLoop(gunting, 'mata', 'gunting-mata', 'gunting-mata-merem', () => true);

  // snip Gunting: sudut PIL +6 buka .. -20 tutup => Phaser A=-a, B=+a
  const snip = { a: 6 };
  const applySnip = () => {
    gunting.parts.bilahAtas.angle = -snip.a;
    gunting.parts.bilahBawah.angle = snip.a;
  };
  applySnip();
  let snipTween = null;
  function snipCycle() {
    if (snipTween) snipTween.stop();
    snip.a = 6; applySnip();
    snipTween = tw({ targets: snip, a: -20, duration: 130, delay: 420, ease: 'Quad.easeIn', yoyo: true,
      hold: 90, repeat: -1, repeatDelay: 160, onUpdate: applySnip });
  }
  function snipBiteSnap() {
    if (snipTween) snipTween.stop();
    snip.a = 6; applySnip();
    snipTween = tw({ targets: snip, a: -20, duration: 90, ease: 'Quad.easeIn', yoyo: true, hold: 160,
      onUpdate: applySnip, onComplete: () => { if (gunting.state === 'chasing') snipCycle(); } });
  }

  // ---------------------------------------------------------- Sedot: hisap + rescue
  const coneG = scene.add.graphics().setDepth(depth - 2); roots.push(coneG);
  const suckDots = [];
  let suck = null; // {t, dur, fromX, fromY, phase}
  let digest = null; // {t, spawnAcc, fishX, fishY} fase cerna holding
  const digestDots = []; // gelembung cerna dari perut kaca
  const nozzleMouthLocal = () => {
    const p = VACUUM.parts.nozzle, dispW = p.w * sedot.w, dispH = dispW * p.size[1] / p.size[0];
    return { x: sedot.parts.nozzle.x + (0.86 - p.anchor[0]) * dispW,
             y: sedot.parts.nozzle.y + (0.5 - p.anchor[1]) * dispH };
  };
  const bellyLocal = () => ({
    x: (VACUUM.parts.perutKaca.center[0] - 0.5) * sedot.w,
    y: (VACUUM.parts.perutKaca.center[1] - 0.5) * sedot.h,
  });

  function playSedot(hpOverride) {
    if (sedot.state !== 'idle' && sedot.state !== 'dead') return false;
    if (!acquireFish()) return false;
    sedot.tapsNeeded = hpOverride ?? hpFor('sedot');
    sedot.hp = sedot.tapsNeeded; applyPale(sedot);
    sedot.parts.ikanTertelan.setVisible(false);
    sedot.parts.badan.setTexture('sedot-badan');
    // Masuk acak kiri/kanan; arah masuk disimpan: kabur nanti LANJUT
    // ke seberang (masuk kiri -> kabur kanan, masuk kanan -> kabur
    // kiri), tidak langsung balik arah biar tidak terlalu susah.
    sedot.entryDir = Math.random() < 0.5 ? 1 : -1; // +1 masuk dari kiri
    sedot.facing = sedot.entryDir;
    sedot.outer.setScale(sedot.entryDir, 1).setAlpha(1).setVisible(true);
    sedot.outer.setPosition(sedot.entryDir > 0 ? -sedot.w * 0.7 : W + sedot.w * 0.7, H * 0.55);
    sedot.state = 'entering'; // fase KEJAR: step() mengejar ikan terus
    opts.onSpawn?.('sedot');
    return true;
  }
  function startSuck() {
    if (destroyed || sedot.state !== 'entering') return;
    sedot.state = 'sucking';
    sedot.parts.badan.setTexture('sedot-badan-strain'); // v2: mata strain, perut kaca kosong
    // badan squash berdenyut + nozzle pulse mengikuti denyut hisap
    sedot.squashTween = tw({ targets: sedot.inner, scaleX: 1.045, scaleY: 0.94, duration: 300,
      yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const nz = sedot.parts.nozzle;
    sedot.nozzleTween = tw({ targets: nz, scaleX: nz.getData('baseScaleX') * 1.16,
      scaleY: nz.getData('baseScaleY') * 1.16, duration: 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    fish.state = 'spiral';
    fish.entry?.setFrozen?.(true);
    suck = { t: 0, dur: 2600, fromX: fish.obj.x, fromY: fish.obj.y, spawnAcc: 0 };
  }
  // Fase cerna (holding): Sedot TIDAK diam — badan ngunyah squash,
  // perut kaca getar berdenyut, ikan di perut meronta, mata strain,
  // gelembung cerna naik. Digerakkan prosedural di step() dari digest.t.
  function stopDigest() {
    if (digest) { const bf0 = sedot.parts.ikanTertelan; bf0.x = digest.fishX; bf0.y = digest.fishY; }
    digest = null;
    for (const d of digestDots) d.destroy(); digestDots.length = 0;
    sedot.inner.setScale(1, 1).setAngle(0);
    const perut = sedot.parts.perutKaca, bf = sedot.parts.ikanTertelan, nz = sedot.parts.nozzle;
    perut.setScale(perut.getData('baseScaleX'), perut.getData('baseScaleY'));
    bf.setAngle(0).setScale(bf.getData('baseScaleX'), bf.getData('baseScaleY'));
    nz.setScale(nz.getData('baseScaleX'), nz.getData('baseScaleY'));
    if (sedot.state !== 'dead') sedot.parts.badan.setTexture('sedot-badan');
  }
  function finishSuck() {
    suck = null; coneG.clear();
    for (const d of suckDots) d.destroy(); suckDots.length = 0;
    sedot.squashTween?.stop(); sedot.nozzleTween?.stop();
    sedot.inner.setScale(1, 1);
    const nz = sedot.parts.nozzle;
    nz.setScale(nz.getData('baseScaleX'), nz.getData('baseScaleY'));
    sedot.parts.badan.setTexture('sedot-badan-strain'); // mata strain selama cerna
    fish.obj.setVisible(false); fish.state = 'caught';
    // ikan BARU muncul di perut kaca sekarang (sebelumnya kosong)
    const bellyFish = sedot.parts.ikanTertelan;
    bellyFish.setVisible(true);
    const bsx = bellyFish.getData('baseScaleX'), bsy = bellyFish.getData('baseScaleY');
    bellyFish.setScale(bsx * 0.4, bsy * 0.4);
    tw({ targets: bellyFish, scaleX: bsx, scaleY: bsy, duration: 380, ease: 'Back.easeOut' });
    const perut = sedot.parts.perutKaca;
    tw({ targets: perut, scaleX: perut.getData('baseScaleX') * 1.12, scaleY: perut.getData('baseScaleY') * 1.12,
      duration: 220, yoyo: true, ease: 'Sine.easeOut' });
    sedot.state = 'holding';
    // Cerna sambil KABUR bawa ikan LANJUT ke seberang arah masuk:
    // masuk dari kiri -> kabur keluar kanan, masuk dari kanan ->
    // kabur keluar kiri. TIDAK langsung balik ke pinggir terdekat
    // (Kenichi: balik langsung terlalu susah). Durasi kabur =
    // digestMs (8 dtk game): sampai keluar = ikan dimakan.
    // Bunuh Sedot sebelum keluar -> ikan pop selamat (defeatSedot).
    const dir = sedot.entryDir ?? (sedot.outer.x < W / 2 ? 1 : -1);
    sedot.facing = dir;
    sedot.outer.setScale(dir, 1);
    digest = { t: 0, spawnAcc: 0, fishX: bellyFish.x, fishY: bellyFish.y,
      startX: sedot.outer.x, startY: sedot.outer.y, dir,
      exitX: dir < 0 ? -sedot.w * 0.78 : W + sedot.w * 0.78,
      dur: opts.digestMs > 0 ? opts.digestMs : 8000 };
    opts.onFishCaught?.(fishRef());
  }
  function sedotEscaped() { // keluar aquarium bawa ikan: ikan dimakan, Sedot pergi
    stopDigest();
    sedot.parts.ikanTertelan.setVisible(false);
    sedot.state = 'idle';
    sedot.outer.setVisible(false);
    fish.state = 'eaten';
    opts.onFishEaten?.(fishRef());
  }
  function defeatSedot() {
    stopDigest();
    sedot.state = 'dead';
    const c = { x: sedot.outer.x, y: sedot.outer.y };
    const belly = localToWorld(sedot, bellyLocal().x, bellyLocal().y);
    bubblePop(c.x, c.y, 34, true);
    tw({ targets: sedot.inner, scaleX: 1.25, scaleY: 1.25, duration: 450, ease: 'Quad.easeOut' });
    tw({ targets: sedot.outer, alpha: 0, duration: 450, ease: 'Quad.easeOut',
      onComplete: () => { sedot.outer.setVisible(false); sedot.inner.setScale(1, 1); sedot.state = 'idle'; } });
    dropLoot('koin-emas', c.x, c.y - 30 * s, 2);
    if (fish.state === 'spiral') { // kalah di tengah hisap: ikan lepas, visual dipulihkan
      suck = null; coneG.clear();
      for (const d of suckDots) d.destroy(); suckDots.length = 0;
      sedot.squashTween?.stop(); sedot.nozzleTween?.stop(); sedot.inner.setScale(1, 1);
      fish.state = 'free'; restoreFishVisual(); fish.baseY = fish.obj.y; fish.entry?.setFrozen?.(false);
    }
    // rescue: ikan pop keluar hidup dari perut kaca
    if (fish.state === 'caught') {
      fish.state = 'free';
      restoreFishVisual();
      fish.obj.setPosition(belly.x, belly.y);
      fish.obj.setScale(fish.origScaleX * 0.4, fish.origScaleY * 0.4);
      const outX = clamp(belly.x + Math.sign(W / 2 - belly.x || 1) * 190 * s, 90 * s, W - 90 * s);
      tw({ targets: fish.obj, scaleX: fish.origScaleX, scaleY: fish.origScaleY, duration: 420, ease: 'Back.easeOut' });
      tw({ targets: fish.obj, x: outX, y: clamp(belly.y - 70 * s, waterY + 60 * s, H - 90 * s),
        duration: 650, ease: 'Sine.easeOut',
        onComplete: () => { fish.baseY = fish.obj.y; fish.entry?.setFrozen?.(false); } });
      if (fish.isDummy) fish.vx = Math.abs(fish.vx) || 55 * s;
      opts.onFishRescued?.(fishRef());
    }
    opts.onMonsterDefeated?.('sedot');
  }

  // ---------------------------------------------------------- Gunting: zigzag + bite
  let chase = null; // {t, biteCooldown}
  const dizzyStars = [];
  function playGunting(hpOverride) {
    if (gunting.state !== 'idle' && gunting.state !== 'dead') return false;
    if (!acquireFish()) return false;
    gunting.tapsNeeded = hpOverride ?? hpFor('gunting');
    gunting.hp = gunting.tapsNeeded; applyPale(gunting);
    gunting.facing = -1;
    gunting.outer.setScale(-1, 1).setAlpha(1).setVisible(true);
    gunting.outer.setPosition(W + gunting.w * 0.7, H * 0.42);
    gunting.state = 'chasing';
    chase = { t: 0, biteCooldown: 900 };
    opts.onSpawn?.('gunting');
    snipCycle();
    return true;
  }
  function biteFish() {
    snipBiteSnap();
    fish.state = 'bitten';
    fish.entry?.setFrozen?.(true);
    fish.obj.setTint?.(0xb9c8cf); // pucat terluka
    const ox = fish.obj.x;
    tw({ targets: fish.obj, x: ox + 6 * s, duration: 45, yoyo: true, repeat: 5, ease: 'Sine.easeInOut',
      onComplete: () => { fish.obj.x = ox; } });
    for (let i = 0; i < 3; i++) {
      const st = scene.add.image(fish.obj.x, fish.obj.y - 34 * s, 'monster-star')
        .setScale(0.55 * s).setDepth(depth + 33);
      dizzyStars.push({ img: st, phase: i / 3 * Math.PI * 2, t: 0 });
    }
    after(1100, () => {
      for (const d of dizzyStars) d.img.destroy(); dizzyStars.length = 0;
      if (fish.state === 'bitten') { fish.state = 'free'; fish.entry?.setFrozen?.(false); fish.obj.clearTint?.(); }
    });
    opts.onFishBitten?.(fishRef());
  }
  function defeatGunting() {
    gunting.state = 'dead'; chase = null;
    if (snipTween) snipTween.stop();
    const c = { x: gunting.outer.x, y: gunting.outer.y };
    bubblePop(c.x, c.y, 26, false);
    tw({ targets: gunting.inner, scaleX: 1.2, scaleY: 1.2, angle: 24, duration: 450, ease: 'Quad.easeOut' });
    tw({ targets: gunting.outer, alpha: 0, duration: 450, ease: 'Quad.easeOut',
      onComplete: () => { gunting.outer.setVisible(false); gunting.inner.setScale(1, 1).setAngle(0); gunting.state = 'idle'; } });
    dropLoot('koin-perak', c.x, c.y - 24 * s, 1);
    restoreFishVisual();
    if (fish.state === 'bitten') { fish.state = 'free'; fish.entry?.setFrozen?.(false); }
    opts.onMonsterDefeated?.('gunting');
  }

  // tap monster = senter; cooldown spam 0.18 dtk (manifest)
  function hitMonster(type, x, y) {
    const mon = type === 'sedot' ? sedot : gunting;
    if (!mon.outer.visible || mon.state === 'dead' || mon.state === 'idle') return false;
    const now = scene.time.now;
    if (now - (mon.lastTapAt ?? -9999) < 120) return false; // cooldown responsif per monster
    mon.lastTapAt = now; lastTapAt = now;
    const hx = x ?? mon.outer.x, hy = y ?? mon.outer.y;
    senterFx(hx, hy);
    mon.hp -= damagePerTap();
    opts.onHit?.(type, Math.max(0, mon.hp));
    if (mon.hp <= 0) { type === 'sedot' ? defeatSedot() : defeatGunting(); }
    else hitReaction(mon, hx, hy);
    return true;
  }

  // ---------------------------------------------------------- filter gantung (v6)
  // Hang-on pojok kanan atas aquarium, DI BAWAH HUD: origin (1,0) memin
  // tepi atas sprite di FILTER_TOP_Y menempel rim bawah HUD, sehingga
  // animasi pop (Back.easeOut overshoot) hanya mengembang ke kiri/bawah
  // dan tidak pernah naik menembus kotak Koin/Kerang. Depth 81 di bawah
  // HUD (900) sebagai pengaman kedua bila posisi berubah.
  const filterState = { level: clamp(opts.filterLevel ?? 0, 0, 3) };
  const showFilter = !!opts.showFilter; // default mati: HUD core yang menggambar
  const filterImg = showFilter ? scene.add.image(FILTER_RIGHT_X * s, FILTER_TOP_Y * s, `filter-lv${filterState.level}`)
    .setOrigin(1, 0).setDepth(81) : null; // di depan kaca/ikan, di bawah HUD (900)
  if (filterImg) roots.push(filterImg);
  const ripples = [];
  for (let i = 0; showFilter && i < 3; i++) {
    const r = scene.add.ellipse(0, FILTER_TOP_Y * s, 26 * s, 7 * s, 0xffffff, 0)
      .setStrokeStyle(2, 0xeaf7ff, 0.8).setDepth(81.6);
    ripples.push(r); roots.push(r);
    tw({ targets: r, scaleX: 2.4, scaleY: 2.0, alpha: 0, duration: 1150, delay: i * 380,
      repeat: -1, ease: 'Sine.easeOut' });
  }
  let waterfall = null, filterBubbles = null;
  function layoutFilter(pop = false) {
    if (!filterImg) return;
    const lv = filterState.level, hgt = FILTER_HEIGHTS[lv] * s;
    filterImg.setTexture(`filter-lv${lv}`);
    filterImg.setScale(hgt / filterImg.height);
    filterImg.setPosition(FILTER_RIGHT_X * s, FILTER_TOP_Y * s); // pin ulang tepi atas di bawah HUD
    const wdt = filterImg.displayWidth, left = FILTER_RIGHT_X * s - wdt;
    const fx0 = left + wdt * 0.30, fx1 = left + wdt * 0.95; // lip tray 0.30..0.95 lebar sprite (v6)
    const trayY = FILTER_TOP_Y * s + hgt * FILTER_TRAY_FRAC; // outlet tray, ikut level
    for (const r of ripples) { r.x = (fx0 + fx1) / 2; r.y = trayY + 3 * s; }
    if (waterfall) { waterfall.destroy(); emitters.splice(emitters.indexOf(waterfall), 1); }
    if (filterBubbles) { filterBubbles.destroy(); emitters.splice(emitters.indexOf(filterBubbles), 1); }
    waterfall = scene.add.particles(0, trayY + 2 * s, 'monster-dot', { // jatuh dari tray outlet
      x: { min: fx0, max: fx1 }, speedY: { min: 55, max: 115 }, speedX: { min: -6, max: 6 },
      lifespan: { min: 120, max: 220 }, quantity: 1 + lv, frequency: 46 - lv * 9,
      scale: { start: 0.32, end: 0.12 }, alpha: { start: 0.85, end: 0.15 },
      tint: 0xbfe6ff, gravityY: 420,
    }).setDepth(81.5);
    filterBubbles = scene.add.particles(0, FILTER_TOP_Y * s + hgt - 8 * s, 'monster-bubble', { // dari ujung intake, naik ke tray
      x: { min: fx0, max: fx1 }, speedY: { min: -42, max: -18 }, speedX: { min: -8, max: 8 },
      lifespan: { min: 500, max: 1100 }, quantity: 1, frequency: 300 - lv * 55,
      scale: { start: 0.35, end: 0.6 }, alpha: { start: 0.8, end: 0 },
    }).setDepth(81.5);
    emitters.push(waterfall, filterBubbles);
    if (pop) {
      const bs = filterImg.scaleX;
      filterImg.setScale(bs * 0.86);
      tw({ targets: filterImg, scaleX: bs, scaleY: bs, duration: 320, ease: 'Back.easeOut' });
    }
  }
  layoutFilter(false);
  function setFilterLevel(n) {
    filterState.level = clamp(Math.round(n), 0, 3);
    layoutFilter(true);
    return filterState.level;
  }

  // ---------------------------------------------------------- toples pelet (HUD kecil)
  const jarState = { active: 0, max: JAR_MAX_BY_LEVEL[clamp(opts.jarLevel ?? 0, 0, 3)],
                     level: clamp(opts.jarLevel ?? 0, 0, 3) };
  // Toples pojok kiri atas menunggangi permukaan y=88: tutup di atas
  // air, badan menyentuh air, tidak lagi tenggelam di bawah permukaan.
  // Depth 81 di atas bar HUD agar tutup tidak kepotong; hitungan + pip
  // di kanan toples sejajar zona HUD/permukaan, judul HUD digeser.
  const JAR_H = 72;
  const showJar = !!opts.showJar; // default mati: HUD core yang menggambar
  const jar = showJar ? scene.add.container((opts.jarX ?? 62) * s, (opts.jarY ?? 90) * s).setDepth(81) : null;
  if (jar) roots.push(jar);
  const jarImg = jar ? scene.add.image(0, 0, `toples-lv${jarState.level}`) : null;
  jarImg?.setScale(JAR_H * s / jarImg.height);
  const jarText = jar ? scene.add.text(46 * s, -22 * s, '', {
    fontFamily: 'Arial, sans-serif', fontSize: `${Math.round(20 * s)}px`, fontStyle: 'bold',
    color: '#ffffff', stroke: '#1c4a63', strokeThickness: 4,
  }).setOrigin(0, 0.5) : null;
  const jarPips = jar ? scene.add.graphics() : null;
  const jarMsg = jar ? scene.add.text(46 * s, -44 * s, 'Pelet penuh!', {
    fontFamily: 'Arial, sans-serif', fontSize: `${Math.round(20 * s)}px`, fontStyle: 'bold',
    color: '#ffe27a', stroke: '#7a4a00', strokeThickness: 4,
  }).setOrigin(0.5).setAlpha(0) : null;
  jar?.add([jarImg, jarPips, jarText, jarMsg]);
  jar?.setSize(150 * s, 84 * s);
  function drawJar() {
    if (!jar) return;
    jarText.setText(`${jarState.active}/${jarState.max}`);
    jarPips.clear();
    const n = jarState.max, r = 4.2 * s, gap = r * 2 + 3 * s;
    for (let i = 0; i < n; i++) { // pip grid 8 kolom di kanan toples, tidak menyeberang permukaan
      const filled = i < jarState.max - jarState.active; // pip = pelet tersisa di toples
      const px = (50 + (i % 8) * (gap / s)) * s, py = (-2 + Math.floor(i / 8) * 11) * s; // grid di kanan toples
      jarPips.fillStyle(filled ? 0xffc94d : 0x33566b, filled ? 1 : 0.75);
      jarPips.fillCircle(px, py, r);
      jarPips.lineStyle(1, 0xffffff, 0.55); jarPips.strokeCircle(px, py, r);
    }
  }
  drawJar();
  function setJar(active, max, level) {
    if (level !== undefined) {
      jarState.level = clamp(Math.round(level), 0, 3);
      jarImg?.setTexture(`toples-lv${jarState.level}`);
      if (jarImg) jarImg.setScale(JAR_H * s / jarImg.height);
    }
    if (max !== undefined) jarState.max = Math.max(1, Math.round(max));
    jarState.active = clamp(Math.round(active), 0, jarState.max);
    drawJar();
    return { ...jarState };
  }
  let jarBusy = false;
  function jarDropPellet(x, y) {
    if (!jar) { opts.onPelletDropped?.(x, y); return true; }
    if (jarBusy) return false;
    if (jarState.active >= jarState.max) {
      // penuh: goyang + teks, pelet tidak keluar
      tw({ targets: jar, angle: 5, duration: 55, yoyo: true, repeat: 5, ease: 'Sine.easeInOut',
        onComplete: () => jar.setAngle(0) });
      jarMsg.setAlpha(1).setY(0);
      tw({ targets: jarMsg, y: -16 * s, alpha: 0, duration: 900, ease: 'Quad.easeOut' });
      opts.onJarFull?.();
      return false;
    }
    jarBusy = true;
    jarImg.setTexture('toples-terbuka'); // tutup membuka saat pelet keluar
    jarImg.setScale(JAR_H * s / jarImg.height);
    const pellet = scene.add.image(jar.x, jar.y - 34 * s, 'pelet') // keluar dari tutup toples
      .setDisplaySize(30 * s, 30 * s).setDepth(depth + 28);
    const tx = x ?? W * (0.35 + Math.random() * 0.3), ty = y ?? waterY + 40 * s;
    tw({ targets: pellet, x: tx, duration: 480, ease: 'Sine.easeOut' });
    tw({ targets: pellet, y: ty, duration: 480, ease: 'Quad.easeIn', onComplete: () => {
      tw({ targets: pellet, y: ty + 120 * s, alpha: 0.25, angle: 120, duration: 1600, ease: 'Sine.easeIn',
        onComplete: () => pellet.destroy() });
    } });
    after(380, () => {
      jarImg.setTexture(`toples-lv${jarState.level}`);
      jarImg.setScale(JAR_H * s / jarImg.height);
      jarBusy = false;
    });
    setJar(jarState.active + 1, jarState.max);
    opts.onPelletDropped?.(tx, ty);
    return true;
  }
  if (jar && opts.jarInteractive !== false) {
    jar.setInteractive({
      hitArea: new P.Geom.Rectangle(-42 * s, -42 * s, 150 * s, 84 * s),
      hitAreaCallback: P.Geom.Rectangle.Contains, useHandCursor: true,
    });
    jar.on('pointerdown', () => jarDropPellet());
  }

  // ---------------------------------------------------------- Mochi boss (stage 6, v20)
  // Badan v18/v20 di belakang kaca (depth 6-7), cakar v1 raksasa
  // terpisah foreground (depth 60), warna cakar oranye sama badan.
  // Urutan: duduk di meja belakang -> berdiri tangan ke atas -> loncat
  // -> ngegantung di rim -> lengan masuk air -> hunt menyusuri rim
  // (grab squeeze berkala) -> recoil kena senter -> retreat loncat
  // turun -> duduk -> mundur. Satu sprite badan tampil pada satu
  // waktu (swap pose di puncak lompatan, bukan crossfade/stretch).
  // Fase boss: onBossHud(true) di awal (HUD naik), false di akhir.
  let mochi = null, mochiBodies = null, mochiArm = null;
  let mochiContact = null, mochiGlass = null, mochiShadow = null, mochiRing = null;
  let mochiFlashUntil = 0;
  const MOCHI_ACTIVE = ['warning', 'descend', 'hunt', 'recoil'];

  function mochiTargetPoint() {
    const list = opts.getFishes?.();
    if (Array.isArray(list) && list.length) {
      let best = null, bd = Infinity;
      for (const f of list) {
        const n = normalizeTarget(f);
        if (!n || f.frozen || !n.obj.visible) continue;
        const d = Math.hypot(n.obj.x - (mochi?.bodyX ?? W / 2), n.obj.y - 400 * s);
        if (d < bd) { bd = d; best = n.obj; }
      }
      if (best) return { x: best.x, y: best.y };
    }
    const n = normalizeTarget(opts.getFishTarget?.());
    if (n) return { x: n.obj.x, y: n.obj.y };
    if (dummy?.visible) return { x: dummy.x, y: dummy.y };
    return { x: W / 2, y: 420 * s };
  }

  function placeMochiBody(x, alpha, time, flinch = 0, pose = 'sit', y = 650 * s, angleExtra = 0, scaleMul = 1) {
    if (!mochiBodies) return;
    const dirC = mochi?.dirCurrent ?? 1;
    const sgn = Math.sign(dirC || 1);
    const blink = (time % 3400) < 150;
    const heights = { sit: 500, reach: 560, jump: 420, hang: 620, attack: 620 };
    const depths = { sit: 6, reach: 6.1, jump: 6.2, hang: 7, attack: 7 };
    for (const [name, obj] of Object.entries(mochiBodies)) {
      if (name !== pose) { obj.setAlpha(0).setVisible(false); continue; }
      const h = heights[name] * s * scaleMul;
      const sc = h / obj.height;
      const breathe = Math.sin(time / 620) * 0.008;
      const sway = (name === 'hang' || name === 'attack') ? 0 : Math.sin(time / 850) * 0.45;
      const rimAngle = (name === 'hang' || name === 'attack') ? angleExtra * 0.5 : sway + angleExtra;
      obj.setPosition(x - flinch * 14 * s * sgn, y - flinch * 16 * s)
        .setDepth(depths[name])
        .setAngle((rimAngle - flinch * 2.2) * sgn)
        .setScale(sc * sgn * (1 + flinch * 0.03), sc * (1 + breathe - flinch * 0.05))
        .setAlpha(alpha).setVisible(alpha > 0.01);
      if (!mochiFlashUntil || time > mochiFlashUntil) obj.clearTint();
    }
    if (mochiArm) {
      const showArm = pose === 'attack'; // cakar v1 terpisah, hanya saat serang
      const squeeze = mochi?.squeeze || 0;
      const armBob = Math.sin(time / 300) * 4 * s + squeeze * 10 * s + (y - 425 * s);
      mochiArm.setPosition(x + 72 * s * sgn - flinch * 20 * s * sgn, 16 * s + armBob - flinch * 26 * s)
        .setDepth(60).setAngle((Math.sin(time / 460) * 2.2 + squeeze * 3 - flinch * 4) * sgn)
        .setScale(0.5 * s * sgn * (1 + squeeze * 0.04), 0.5 * s * (1 + squeeze * 0.03))
        .setAlpha(showArm ? alpha : 0).setVisible(showArm);
    }
    const grounded = pose === 'sit' || pose === 'reach';
    mochiContact?.setPosition(x, 646 * s).setAlpha(alpha * (grounded ? 0.35 : 0.12))
      .setVisible(alpha > 0.01);
    mochiGlass?.setAlpha(alpha).setVisible(alpha > 0.01);
    if (mochi) { mochi.bodyAlpha = alpha; mochi.pose = pose; }
  }

  function mochiSplash(x, n = 16, power = 1) {
    for (let i = 0; i < n; i++) {
      const d = scene.add.circle(x + (Math.random() * 92 - 46) * s, waterY,
        (3 + Math.random() * 6) * s, 0xeaf7ff, 0.95).setDepth(63);
      tw({ targets: d, y: waterY - (30 + Math.random() * 65) * power * s,
        x: d.x + (Math.random() * 120 - 60) * s, alpha: 0,
        duration: 420 + Math.random() * 300, ease: 'Quad.easeOut',
        onComplete: () => d.destroy() });
    }
    for (const [w, h, lw, a, dur] of [[190, 36, 5, 0.95, 850], [120, 24, 4, 0.8, 620]]) {
      const ring = scene.add.ellipse(x, waterY, w * s, h * s, 0xffffff, 0)
        .setStrokeStyle(lw, 0xeaf7ff, a).setDepth(62.7);
      tw({ targets: ring, scaleX: 2.3, scaleY: 2.0, alpha: 0,
        duration: dur, ease: 'Sine.easeOut', onComplete: () => ring.destroy() });
    }
    const foam = scene.add.ellipse(x, waterY + 2 * s, 110 * s, 20 * s, 0xffffff, 0.55).setDepth(62.6);
    tw({ targets: foam, scaleX: 1.8, alpha: 0, duration: 700,
      ease: 'Sine.easeOut', onComplete: () => foam.destroy() });
  }

  function ensureMochiObjects() {
    if (mochiBodies) return true;
    if (!scene.textures.exists('mochi-sit') || !scene.textures.exists('mochi-arm')) return false;
    mochiContact = scene.add.ellipse(500 * s, 646 * s, 360 * s, 26 * s, 0x2a1608, 0.45)
      .setDepth(10).setAlpha(0).setVisible(false);
    mochiBodies = {
      sit: scene.add.image(500 * s, 650 * s, 'mochi-sit').setOrigin(0.5, 1).setDepth(6).setAlpha(0),
      reach: scene.add.image(500 * s, 650 * s, 'mochi-reach').setOrigin(0.5, 1).setDepth(6.1).setAlpha(0),
      jump: scene.add.image(500 * s, 650 * s, 'mochi-jump').setOrigin(0.5, 1).setDepth(6.2).setAlpha(0),
      hang: scene.add.image(500 * s, 648 * s, 'mochi-hang').setOrigin(0.5, 1).setDepth(7).setAlpha(0),
      attack: scene.add.image(500 * s, 648 * s, 'mochi-attack').setOrigin(0.5, 1).setDepth(7).setAlpha(0),
    };
    if (!opts.manualHit) mochiBodies.attack.setInteractive({ useHandCursor: true });
    if (!opts.manualHit) mochiBodies.attack.on('pointerdown', (p) => hitMochi(p.worldX, p.worldY));
    if (!opts.manualHit) mochiBodies.hang.setInteractive({ useHandCursor: true });
    if (!opts.manualHit) mochiBodies.hang.on('pointerdown', (p) => hitMochi(p.worldX, p.worldY));
    mochiArm = scene.add.image(500 * s, 118 * s, 'mochi-arm').setOrigin(0.28, 0)
      .setDepth(60).setAlpha(0).setVisible(false);
    if (!opts.manualHit) mochiArm.setInteractive({ useHandCursor: true });
    if (!opts.manualHit) mochiArm.on('pointerdown', (p) => hitMochi(p.worldX, p.worldY));
    const glass = scene.add.graphics().setDepth(7).setAlpha(0);
    glass.fillStyle(0x8fd8f2, 0.10); glass.fillRect(18 * s, waterY, W - 36 * s, H - 20 * s - waterY);
    glass.fillStyle(0xffffff, 0.055);
    glass.fillTriangle(250 * s, 58 * s, 470 * s, 58 * s, 210 * s, H - 18 * s);
    glass.fillTriangle(520 * s, 58 * s, 610 * s, 58 * s, 350 * s, H - 18 * s);
    mochiGlass = glass;
    mochiShadow = scene.add.ellipse(W / 2, waterY, 190 * s, 34 * s, 0x06384d, 0.35).setDepth(55);
    mochiRing = scene.add.ellipse(W / 2, waterY, 190 * s, 34 * s, 0xffffff, 0)
      .setStrokeStyle(4, 0xffd23f, 0.95).setDepth(56);
    roots.push(mochiContact, ...Object.values(mochiBodies), mochiArm, mochiGlass, mochiShadow, mochiRing);
    return true;
  }

  function spawnMochi(hpOverride) {
    if (mochi && MOCHI_ACTIVE.includes(mochi.phase)) return false;
    if (!ensureMochiObjects()) return false;
    const target = mochiTargetPoint();
    const x = clamp(target.x, 300 * s, 980 * s);
    const dir = target.x < W / 2 ? -1 : 1;
    mochi = {
      phase: 'warning', t: 0, hp: hpOverride ?? hpFor('mochi'), maxHp: hpOverride ?? hpFor('mochi'), lastTap: -9999,
      dir, dirCurrent: dir, x, y: 120 * s, squeeze: 0,
      grabAt: 1500, grabT: -1, grabChecked: false, splashed: false,
      bodyAlpha: 0, pose: 'sit', pawX: x,
      bodyX: clamp(x - dir * 92 * s, 300 * s, 980 * s) - dir * 260 * s,
    };
    placeMochiBody(mochi.bodyX, 0, 0, 0, 'sit', 650 * s);
    mochiShadow.setPosition(x, waterY).setVisible(true).setAlpha(0.18).setScale(0.7);
    mochiRing.setPosition(x, waterY).setVisible(true).setAlpha(1).setScale(0.6);
    Object.values(mochiBodies).forEach((o) => o.clearTint());
    mochiArm.clearTint(); // cakar v1 oranye normal
    mochiArm.setVisible(false); // duduk: tidak ada tangan lepas
    opts.onBossHud?.(true); // HUD naik keluar memberi ruang kepala Mochi
    opts.onSpawn?.('mochi');
    opts.onEvent?.('mochi-warning');
    return true;
  }

  function updateMochi(time, deltaMs) {
    const m = mochi;
    if (!m) return;
    const dt = Math.min(deltaMs || 16.7, 50) / 1000;
    m.t += deltaMs;
    if (m.phase === 'warning') {
      const tx = mochiTargetPoint().x;
      if (m.dir > 0 && tx < 500 * s) m.dir = -1;
      else if (m.dir < 0 && tx > 780 * s) m.dir = 1;
    }
    m.dirCurrent += clamp(m.dir - m.dirCurrent, -dt * 5.0, dt * 5.0);
    const clampBx = (v) => clamp(v, 395 * s, 855 * s);
    const easeOut = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
    const easeInOut = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

    if (m.phase === 'warning') {
      const goalBx = clampBx(mochiTargetPoint().x);
      const enter = easeOut(m.t / 620);
      if (!m.startBx) m.startBx = goalBx - 260 * s * m.dir;
      m.x = goalBx + 95 * s * m.dir; m.y = 430 * s;
      mochiShadow.setPosition(m.x, waterY).setAlpha(0.16 + Math.min(1, m.t / 2600) * 0.3)
        .setScale(0.7 + Math.min(1, m.t / 2600) * 0.4);
      mochiRing.setPosition(m.x, waterY)
        .setScale(0.65 + Math.min(1, m.t / 2600) * 0.5 + Math.sin(time / 110) * 0.07).setAlpha(0.85);
      if (m.t < 650) {
        m.bodyX = m.startBx + (goalBx - m.startBx) * enter;
        const squash = m.t > 520 ? Math.sin((m.t - 520) / 130 * Math.PI) * 0.05 : 0;
        placeMochiBody(m.bodyX, enter, time, 0, 'sit', 650 * s, 0, 1 + squash);
      } else if (m.t < 1400) {
        const k = (m.t - 650) / 750;
        m.bodyX = goalBx;
        placeMochiBody(m.bodyX, 1, time, 0, 'reach', 650 * s, -2 + k * 2,
          1 + Math.sin(Math.min(1, k) * Math.PI) * 0.035);
      } else if (m.t < 2100) {
        const k = (m.t - 1400) / 700;
        m.bodyX = goalBx;
        placeMochiBody(m.bodyX, 1, time, 0, 'jump',
          (650 - Math.sin(k * Math.PI) * 95) * s, -7 + k * 7, 1);
      } else {
        if (!m.hung) { m.hung = true; mochiSplash(m.bodyX + 69 * s * m.dir, 14, 0.8); opts.onEvent?.('mochi-hang'); }
        const k = Math.min(1, (m.t - 2100) / 500);
        m.bodyX = goalBx;
        placeMochiBody(m.bodyX, 1, time, 0, 'hang',
          (422 + Math.sin(k * Math.PI) * 6) * s, Math.sin(time / 500) * 1.2, 1);
      }
      if (m.t >= 2600) { m.phase = 'descend'; m.t = 0; m.splashed = false; opts.onEvent?.('mochi-descend'); }
    } else if (m.phase === 'descend') {
      const k = Math.min(1, m.t / 480), e = easeOut(k);
      const goalBx = clampBx(mochiTargetPoint().x);
      m.bodyX += clamp(goalBx - m.bodyX, -300 * s * dt, 300 * s * dt);
      placeMochiBody(m.bodyX, 1, time, 0, 'attack', (470 - 45 * e) * s, -2 * e, 1);
      m.pawX = m.bodyX + 150 * s * m.dir; m.x = m.bodyX + 118 * s * m.dir; m.y = 320 * s;
      if (!m.splashed && k > 0.3) { m.splashed = true; mochiSplash(m.x, 40, 1.7); scene.cameras.main.shake(100, 0.002); }
      mochiShadow.setPosition(m.x, waterY).setAlpha(0.46).setScale(1.05);
      mochiRing.setPosition(m.x, waterY).setScale(1 + Math.sin(time / 100) * 0.07).setAlpha(0.5);
      if (k >= 1) { m.phase = 'hunt'; m.t = 0; m.grabAt = 1300; m.grabT = -1; opts.onEvent?.('mochi-hunt'); }
    } else if (m.phase === 'hunt' || m.phase === 'recoil') {
      const target = mochiTargetPoint();
      const goalBx = clampBx(target.x);
      if (target.x < m.bodyX - 60 * s) m.dir = -1;
      else if (target.x > m.bodyX + 60 * s) m.dir = 1;
      m.bodyX += clamp(goalBx - m.bodyX, -330 * s * dt, 330 * s * dt);
      m.grabAt -= deltaMs;
      if (m.grabAt <= 0 && m.grabT < 0 && m.phase === 'hunt') {
        m.grabT = 0; m.grabChecked = false;
        m.grabAt = 1500 + Math.random() * 800;
        mochiSplash(m.bodyX + 118 * s * m.dir, 26, 1.35);
      }
      let squeeze = 0;
      if (m.grabT >= 0) {
        m.grabT += deltaMs;
        squeeze = Math.sin(Math.min(1, m.grabT / 460) * Math.PI);
        if (!m.grabChecked && m.grabT >= 230) {
          m.grabChecked = true;
          // Cakar menyambar: ikan terdekat ujung cakar diserahkan ke
          // core (onFishGrabbed -> true bila core menangani kematian/
          // kehilangan ikan; tanpa callback tidak ada ikan hilang).
          const list = opts.getFishes?.() || [];
          let best = null, bd = 110 * s;
          for (const f of list) {
            const n = normalizeTarget(f);
            if (!n || f.frozen || !n.obj.visible) continue;
            const d = Math.hypot(n.obj.x - m.pawX, n.obj.y - 430 * s);
            if (d < bd) { bd = d; best = f; }
          }
          if (best && opts.onFishGrabbed?.(best)) mochiSplash(m.pawX, 22, 1.2);
        }
        if (m.grabT >= 460) m.grabT = -1;
      }
      m.squeeze = squeeze;
      const flinch = m.phase === 'recoil' ? Math.max(0, 1 - m.t / 480) : 0;
      if (m.phase === 'recoil' && m.t > 480) { m.phase = 'hunt'; m.t = 0; }
      const bob = Math.sin(time / 260) * 3 * s + squeeze * 6 * s;
      placeMochiBody(m.bodyX, 1, time, flinch, 'attack', 425 * s + bob,
        Math.sin(time / 420) * 1.6 + squeeze * 2, 1 + squeeze * 0.015);
      const goalPawX = m.bodyX + 150 * s * m.dir;
      m.pawX += clamp(goalPawX - m.pawX, -560 * s * dt, 560 * s * dt);
      m.x = m.bodyX + 118 * s * m.dir; m.y = 430 * s + bob;
      if (Math.random() < dt * 7) mochiSplash(m.x, 7, 0.9);
      if (Math.random() < dt * 30) {
        const k = Math.random();
        const bx = m.x + (m.pawX - m.x) * k + (Math.random() * 40 - 20) * s;
        const by = waterY + 10 * s + k * 260 * s;
        const b = scene.add.circle(bx, by, (2 + Math.random() * 5) * s, 0xeaf7ff, 0.85)
          .setDepth(19).setStrokeStyle(1.5, 0xffffff, 0.9);
        tw({ targets: b, y: waterY + 4 * s, x: bx + (Math.random() * 24 - 12) * s, alpha: 0,
          duration: 500 + Math.random() * 600, ease: 'Sine.easeOut', onComplete: () => b.destroy() });
      }
      mochiShadow.setPosition(m.x, waterY).setAlpha(0.42).setScale(1.08 + Math.sin(time / 300) * 0.05);
      mochiRing.setPosition(m.x, waterY).setScale(1.03 + Math.sin(time / 150) * 0.09).setAlpha(0.4);
    } else if (m.phase === 'retreat') {
      const k = Math.min(1, m.t / 1750);
      mochiShadow.setAlpha(Math.max(0, 0.42 * (1 - k)));
      mochiRing.setAlpha(Math.max(0, 0.45 * (1 - k)));
      if (m.t < 420) {
        placeMochiBody(m.bodyX, 1, time, 0, 'hang', (422 - 38 * easeOut(m.t / 420)) * s, 0, 1);
      } else if (m.t < 1050) {
        const kk = (m.t - 420) / 630, e = easeInOut(kk);
        placeMochiBody(m.bodyX, 1, time, 0, 'jump',
          (384 + (650 - 384) * e - Math.sin(kk * Math.PI) * 80) * s, 6 - kk * 6, 1);
      } else if (m.t < 1450) {
        const kk = (m.t - 1050) / 400;
        placeMochiBody(m.bodyX, 1, time, 0, 'sit', 650 * s, 0,
          1 + Math.sin(Math.min(1, kk) * Math.PI) * 0.05);
      } else {
        const kk = Math.min(1, (m.t - 1450) / 300);
        placeMochiBody(m.bodyX - kk * kk * 200 * s * m.dir, 1 - kk, time, 0, 'sit', 650 * s);
      }
      if (k >= 1) {
        Object.values(mochiBodies || {}).forEach((o) => o.setVisible(false));
        mochiArm?.setVisible(false);
        mochiGlass?.setVisible(false); mochiContact?.setVisible(false);
        mochiShadow.setVisible(false); mochiRing.setVisible(false);
        mochi = null;
        opts.onBossHud?.(false); // boss selesai: HUD turun kembali
        opts.onEvent?.('mochi-gone');
      }
    }
  }

  function hitMochi(x, y) {
    const m = mochi;
    if (!m || !['hunt', 'recoil', 'descend'].includes(m.phase)) return false;
    const now = scene.time.now;
    if (now - m.lastTap < 120) return false;
    m.lastTap = now;
    m.hp -= damagePerTap();
    opts.onHit?.('mochi', Math.max(0, m.hp));
    senterFx(x ?? m.x, y ?? m.y);
    mochiFlashUntil = now + 110;
    // Flash/pucat hanya badan; lengan cakar v1 tetap oranye normal.
    mochiBodies?.attack?.setTintFill(0xffffff);
    mochiArm?.clearTint();
    after(95, () => {
      if (mochi !== m || m.hp <= 0) { mochiBodies?.attack?.clearTint(); return; }
      const frac = clamp(m.hp / (m.maxHp || 18), 0, 1);
      mochiBodies?.attack?.setTint(paleTint(1 - frac));
      mochiArm?.clearTint();
    });
    mochiSplash(m.x, 9, 0.65);
    if (m.hp <= 0) {
      m.phase = 'retreat'; m.t = 0; m.squeeze = 0;
      dropLoot('koin-emas', m.bodyX, 300 * s, 3);
      opts.onMonsterDefeated?.('mochi');
    } else {
      m.phase = 'recoil'; m.t = 0; m.squeeze = 0.7;
    }
    return true;
  }

  // ---------------------------------------------------------- update
  function step(time, deltaMs) {
    if (destroyed || paused) return;
    const dt = Math.min(deltaMs || 16.7, 50) / 1000;
    // ikan dummy berenang santai
    if (dummy && fish.isDummy && fish.state === 'free' && dummy.visible) {
      fish.t += dt;
      dummy.x += fish.vx * dt;
      dummy.y = fish.baseY + Math.sin(fish.t * 2.1) * 14 * s;
      dummy.angle = Math.sin(fish.t * 2.1 + 0.6) * 5;
      if (dummy.x > W - 110 * s) fish.vx = -Math.abs(fish.vx);
      if (dummy.x < 150 * s) fish.vx = Math.abs(fish.vx);
      dummy.setFlipX(fish.vx < 0);
    }
    // KEJAR ikan terus: Sedot bergerak mengejar target, hadap mengikuti,
    // mulai nyedot begitu cukup dekat di depan nozzle.
    if (sedot.state === 'entering' && fish.obj) {
      const o = sedot.outer, f = fish.obj;
      sedot.facing = f.x >= o.x ? 1 : -1;
      o.setScale(sedot.facing, 1);
      const wantX = clamp(f.x - sedot.facing * 225 * s, 130 * s, W - 130 * s);
      const wantY = clamp(f.y - 18 * s, waterY + 90 * s, H - 130 * s);
      const dx = wantX - o.x, dy = wantY - o.y, dist = Math.hypot(dx, dy) || 1;
      const stepPx = Math.min(dist, 305 * s * dt);
      o.x += dx / dist * stepPx; o.y += dy / dist * stepPx;
      if (Math.abs(f.x - o.x) < 300 * s && Math.abs(f.y - o.y) < 130 * s
          && Math.sign(f.x - o.x || 1) === sedot.facing) startSuck();
    }
    // spiral hisap Sedot (sambil JALAN maju pelan mengejar)
    if (suck && sedot.state === 'sucking') {
      sedot.outer.x = clamp(sedot.outer.x + sedot.facing * 52 * s * dt, 120 * s, W - 120 * s);
      sedot.outer.y += clamp(suck.fromY - 18 * s - sedot.outer.y, -40 * s * dt, 40 * s * dt);
      suck.t += deltaMs;
      const k = clamp(suck.t / suck.dur, 0, 1);
      const ease = k * k * (3 - 2 * k);
      const mouth = localToWorld(sedot, nozzleMouthLocal().x, nozzleMouthLocal().y);
      const cx = lerp(suck.fromX, mouth.x, ease), cy = lerp(suck.fromY, mouth.y, ease);
      const ang = k * Math.PI * 5, rad = (1 - k) * 78 * s;
      fish.obj.setPosition(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad * 0.72);
      fish.obj.setAngle(k * 540);
      const sc = lerp(1, 0.32, ease);
      fish.obj.setScale(fish.origScaleX * sc, fish.origScaleY * sc);
      // cone hisap transparan nozzle -> ikan
      coneG.clear();
      const dx = fish.obj.x - mouth.x, dy = fish.obj.y - mouth.y;
      const len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len;
      const spread = 54 * s * (0.75 + 0.25 * Math.sin(suck.t / 90));
      coneG.fillStyle(0xcfeeff, 0.16 + 0.07 * Math.sin(suck.t / 110));
      coneG.beginPath();
      coneG.moveTo(mouth.x, mouth.y);
      coneG.lineTo(fish.obj.x + px * spread, fish.obj.y + py * spread);
      coneG.lineTo(fish.obj.x - px * spread, fish.obj.y - py * spread);
      coneG.closePath(); coneG.fillPath();
      // partikel mengalir masuk ke nozzle
      suck.spawnAcc += deltaMs;
      while (suck.spawnAcc > 26) {
        suck.spawnAcc -= 26;
        const a = Math.random() * Math.PI * 2, rr = Math.random() * spread;
        const d = scene.add.image(fish.obj.x + Math.cos(a) * rr, fish.obj.y + Math.sin(a) * rr * 0.7,
          'monster-dot').setScale(0.3 + Math.random() * 0.35).setAlpha(0.85).setTint(0xd8f2ff)
          .setDepth(depth - 1);
        suckDots.push(d);
      }
      for (let i = suckDots.length - 1; i >= 0; i--) {
        const d = suckDots[i];
        const vx = mouth.x - d.x, vy = mouth.y - d.y, dist = Math.hypot(vx, vy) || 1;
        const sp = (340 + 500 * (1 - clamp(dist / (320 * s), 0, 1))) * s * dt;
        d.x += vx / dist * sp; d.y += vy / dist * sp;
        d.setAlpha(clamp(dist / (90 * s), 0, 0.85));
        if (dist < 16 * s) { d.destroy(); suckDots.splice(i, 1); }
      }
      if (k >= 1) finishSuck();
    }
    // cerna Sedot: ngunyah + perut getar + ikan meronta + gelembung
    if (digest && sedot.state === 'holding') {
      digest.t += deltaMs;
      const t = digest.t / 1000;
      // kabur bawa ikan ke pinggir: makin lama makin cepat, keluar di dur
      const k = clamp(digest.t / digest.dur, 0, 1);
      const flee = k * (0.55 + 0.45 * k);
      const shake = time - (sedot.lastTapAt ?? -9999) < 170
        ? Math.sin(time / 28) * 5 * s : 0; // getar kena senter tetap kebaca
      sedot.outer.x = lerp(digest.startX, digest.exitX, flee) + shake;
      sedot.outer.y = lerp(digest.startY, H * 0.5, flee);
      if (k >= 1) { sedotEscaped(); } else {
      const chew = Math.sin(t * Math.PI * 2 / 0.52);        // kunyah ~1,9 Hz
      const chew2 = Math.sin(t * Math.PI * 2 / 0.52 + 1.1);  // fase geser perut
      // squash ngunyah badan (jeda sesaat setelah kena senter biar hit kebaca)
      if (time - (sedot.lastTapAt ?? -9999) > 170) {
        sedot.inner.setScale(1 + 0.04 * chew, 1 - 0.055 * chew);
      }
      sedot.inner.angle = 2.4 * Math.sin(t * Math.PI * 2 / 1.04);
      // perut kaca getar berdenyut mengikuti kunyahan
      const perut = sedot.parts.perutKaca;
      const pk = 1.09 + 0.045 * chew2 + 0.012 * Math.sin(t * 47); // + getar halus
      perut.setScale(perut.getData('baseScaleX') * pk, perut.getData('baseScaleY') * pk);
      // nozzle ikut denyut kunyah kecil
      const nz = sedot.parts.nozzle, nk = 1 + 0.05 * Math.max(0, chew);
      nz.setScale(nz.getData('baseScaleX') * nk, nz.getData('baseScaleY') * nk);
      // ikan di perut meronta (setelah pop-in 420ms selesai)
      if (digest.t > 420) {
        const bf = sedot.parts.ikanTertelan;
        const struggle = Math.sin(t * Math.PI * 2 / 0.38);
        bf.x = digest.fishX + 3.2 * s * Math.sin(t * Math.PI * 2 / 0.61);
        bf.y = digest.fishY + 2.4 * s * Math.sin(t * Math.PI * 2 / 0.47 + 0.8);
        bf.angle = 13 * struggle;
        const fk = 1 + 0.05 * Math.abs(struggle);
        bf.setScale(bf.getData('baseScaleX') * fk, bf.getData('baseScaleY') / fk);
      }
      // gelembung cerna naik dari perut kaca
      digest.spawnAcc += deltaMs;
      while (digest.spawnAcc > 240) {
        digest.spawnAcc -= 240;
        const belly = localToWorld(sedot, bellyLocal().x, bellyLocal().y);
        const d = scene.add.image(belly.x + (Math.random() - 0.5) * 34 * s, belly.y - 8 * s,
          'monster-dot').setScale(0.22 + Math.random() * 0.3).setAlpha(0.75)
          .setTint(0xd6ffc9).setDepth(depth + 2);
        d.setData('phase', Math.random() * Math.PI * 2);
        digestDots.push(d);
      }
      }
    }
    for (let i = digestDots.length - 1; i >= 0; i--) {
      const d = digestDots[i];
      d.y -= 46 * s * dt;
      d.x += Math.sin(time / 180 + d.getData('phase')) * 14 * s * dt;
      d.setAlpha(Math.max(0, d.alpha - dt * 0.55));
      if (d.alpha <= 0.02) { d.destroy(); digestDots.splice(i, 1); }
    }
    // kejar zigzag Gunting
    if (chase && gunting.state === 'chasing') {
      chase.t += dt; chase.biteCooldown -= deltaMs;
      const o = gunting.outer, f = fish.obj;
      const dx = f.x - o.x, dy = f.y - o.y, dist = Math.hypot(dx, dy) || 1;
      const speed = 235 * s;
      const zig = Math.sin(chase.t * 7.5) * 150 * s;
      const vx = dx / dist * speed + (-dy / dist) * zig;
      const vy = dy / dist * speed + (dx / dist) * zig;
      o.x += vx * dt; o.y += vy * dt;
      o.y = clamp(o.y, waterY + 70 * s, H - 90 * s);
      gunting.facing = vx >= 0 ? 1 : -1;
      o.setScale(gunting.facing, 1);
      gunting.inner.angle = clamp(vy / (speed * 1.6), -0.5, 0.5) * 26 * gunting.facing;
      if (dist < 96 * s && chase.biteCooldown <= 0 && fish.state === 'free') {
        biteFish();
        chase.biteCooldown = 3200;
        // mundur sebentar setelah bite biar tidak nempel terus
        tw({ targets: o, x: o.x - Math.sign(dx || 1) * 90 * s, duration: 420, ease: 'Sine.easeOut' });
      }
    }
    updateMochi(time, deltaMs);
    // bintang pusing mengorbit kepala ikan
    for (const d of dizzyStars) {
      d.t += dt;
      const a = d.phase + d.t * 6;
      d.img.setPosition(fish.obj.x + Math.cos(a) * 30 * s,
        fish.obj.y - 36 * s + Math.sin(a) * 9 * s);
      d.img.angle += 240 * dt;
    }
  }

  const autoUpdate = opts.autoUpdate !== false;
  const onSceneUpdate = (time, delta) => step(time, delta);
  if (autoUpdate && scene.events) scene.events.on('update', onSceneUpdate);

  function destroy() {
    destroyed = true;
    if (autoUpdate && scene.events) scene.events.off('update', onSceneUpdate);
    if (mochi && MOCHI_ACTIVE.includes(mochi.phase)) opts.onBossHud?.(false);
    mochi = null;
    for (const t of tweens) t.stop();
    for (const t of timers) t.remove(false);
    for (const e of emitters) e.destroy();
    for (const d of suckDots) d.destroy();
    for (const d of digestDots) d.destroy();
    for (const d of dizzyStars) d.img.destroy();
    for (const r of roots) r.destroy();
    if (!fish.isDummy && fish.state !== 'free') { restoreFishVisual(); fish.entry?.setFrozen?.(false); }
  }

  const isActive = () =>
    [sedot, gunting].some((m) => m.outer.visible && !['idle', 'dead'].includes(m.state))
    || !!(mochi && MOCHI_ACTIVE.includes(mochi.phase));
  // Pelet ditahan selama monster aktif (pasang ke cast canFeed).
  const canFeed = () => !isActive();
  // Tap di mana pun dekat monster (ellipse BESAR) = senter; handler
  // utama core agar tap tidak bocor jadi pelet.
  function hitAt(x, y) {
    for (const [type, mon, rx, ry] of [['sedot', sedot, 185, 145], ['gunting', gunting, 195, 135]]) {
      if (!mon.outer.visible || ['idle', 'dead'].includes(mon.state)) continue;
      const dx = (x - mon.outer.x) / (rx * s), dy = (y - mon.outer.y) / (ry * s);
      if (dx * dx + dy * dy <= 1) return hitMonster(type, x, y);
    }
    if (mochi && ['descend', 'hunt', 'recoil'].includes(mochi.phase)) {
      const nearBody = Math.abs(x - mochi.bodyX) < 280 * s && y < 600 * s;
      const nearPaw = Math.hypot(x - (mochi.pawX ?? mochi.x), y - 430 * s) < 240 * s;
      if (nearBody || nearPaw) return hitMochi(x, y);
    }
    return false;
  }
  // Integrator: monster pergi tanpa kalah (Mochi dapat ikan / stage
  // selesai / keluar stage). Tanpa onMonsterDefeated.
  function dismissMonster() {
    if (mochi && MOCHI_ACTIVE.includes(mochi.phase)) {
      mochi.phase = 'retreat'; mochi.t = 0; mochi.squeeze = 0;
      return true;
    }
    for (const mon of [sedot, gunting]) {
      if (mon.outer.visible && !['idle', 'dead'].includes(mon.state)) {
        mon.state = 'idle'; mon.outer.setVisible(false); mon.inner.setScale(1, 1).setAngle(0);
        if (mon === sedot) { suck = null; coneG.clear(); sedot.squashTween?.stop(); sedot.nozzleTween?.stop(); stopDigest(); }
        if (mon === gunting) { chase = null; snipTween?.stop(); }
        if (fish.state !== 'free' && fish.obj) { fish.state = 'free'; restoreFishVisual(); fish.entry?.setFrozen?.(false); }
        return true;
      }
    }
    return false;
  }
  function spawnMonster(type, hpOverride) { // hpOverride: eskalasi core
    if (type === 'sedot') return playSedot(hpOverride);
    if (type === 'gunting') return playGunting(hpOverride);
    if (type === 'mochi') return spawnMochi(hpOverride);
    return false;
  }
  return {
    update(time, delta) { if (!autoUpdate) step(time, delta); },
    spawnSedot: playSedot, spawnGunting: playGunting, spawnMochi, spawnMonster, dismissMonster,
    playSedot, playGunting, playMochi: spawnMochi, // alias nama lama
    hitMonster, hitMochi, hitAt, isActive, canFeed,
    setPaused(v) { // panel/pause: bekukan tween+timer+step monster saja
      paused = !!v;
      for (const t of tweens) { if (paused) t.pause?.(); else t.resume?.(); }
      for (const t of timers) t.paused = paused;
      return paused;
    },
    get paused() { return paused; },
    setFlashlightLevel(n) { // damage senter 1/1.5/2/3
      flashlightLevel = clamp(Math.round(n), 0, 3);
      return flashlightLevel;
    },
    setFilterLevel, setJar, jarDropPellet, dropPellet: jarDropPellet, destroy,
    getState: () => ({
      sedot: sedot.state, sedotEntryDir: sedot.entryDir ?? null,
      sedotX: Math.round(sedot.outer.x), sedotFacing: sedot.facing,
      gunting: gunting.state, fish: fish.state,
      mochi: mochi ? { phase: mochi.phase, hp: mochi.hp, pose: mochi.pose } : null,
      active: isActive(), canFeed: canFeed(), flashlightLevel,
      filterLevel: filterState.level, jar: { ...jarState },
    }),
    objects: { sedot: sedot.outer, gunting: gunting.outer, filter: filterImg, jar, dummyFish: dummy },
  };
}

export const createMonster = createMonsters;
export const createMonsterDemo = createMonsters; // alias nama lama, perilaku game
export default { preloadMonsters, preloadMonster, createMonsters, createMonster, createMonsterDemo, MONSTER_ASSETS, MOCHI_ASSETS };

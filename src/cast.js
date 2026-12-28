// Oddquarium Adventure 1.0.0 — cast.js (Tim Cast/Monster).
// 5 ikan Level 1 (Sendok/Jam/Lampu/Celengan/Koper), layered parts ASLI
// per tahap Anak/Remaja/Dewasa (label tampil; id internal anak/dewasa/raja,
// sprite tahap akhir tetap sprite Raja).
// Proporsi terkunci: lebar total termasuk ekor Anak 64 / Remaja 96 /
// Dewasa 128 px (canvas 1280), variasi spesies ±10%.
// Perilaku: idle swim + wander + steering ke pelet TERDEKAT (soft
// preference, maks 3 pengejar/pelet, anti flip-flop hysteresis).
// Makan berurutan: dekati pelet -> mulut objek membuka (senyum/idle
// hilang SEBELUM pelet menyentuh mulut; Sendok varian eat v2 tanpa
// senyum, ekor bercabang + sirip layered TETAP tampil & wag) -> pelet
// tersedot masuk (gulp) -> kunyah 0,7 dtk -> mulut menutup -> idle.
// Celengan: isi +25% per pelet, 100% burst koin lalu kosong lagi.
// Jam mirror penuh saat hadap kiri (angka ikut), stiker Koper terbaca.
// API game (bukan demo, tanpa tombol demo) — lihat ringkasan di bawah
// dan laporan tim. Phaser 3 ES module, hanya memakai API scene.
//
//   preloadCast(scene, basePath='assets/fish/')
//   const cast = createCast(scene, {
//     fish: [{id,type,stage,x,y,hunger,growthPoints}], // default 1 Sendok Anak; [] = kosong
//     capacity: 5,  // core PELLET.baseCapacity; upgrade 8/12/16 bounds:{left,right,top,bottom}, depth:20, waterY:88,
//     canFeed: () => !monster.isActive(),  // pelet DITAHAN saat monster aktif
//     onFeedBlocked(), onPelletChange(active,max), onEat(fish),
//     onCoin(value,fish), onCelenganBurst(fish), celenganBurstValue:120,
//     autoUpdate:true, // false -> panggil cast.update(time,delta) manual
//   });
//   cast.addFish({type,stage,x,y}) / cast.removeFish(fishOrId)
//   cast.dropPellet(x,y) -> pellet|null (null bila penuh/ditahan monster)
//   cast.setCapacity(n); cast.clearPellets();
//   cast.setStage(fishOrId,'anak'|'dewasa'|'raja')  // growth, rebuild parts
//   cast.setFrozen(fishOrId,bool)  // ikan ditangkap monster: AI berhenti
//   cast.setPaused(bool); cast.nearestFish(x,y); cast.getFishById(id)
//   cast.fishes / cast.pellets / cast.getState() / cast.destroy()
// Entri ikan: {id,type,stage,root,x/y via root,hunger 0..1 (1=lapar),
//   growthPoints,fillLevel(Celengan),frozen,setFrozen(bool)}.

export const STAGE_WIDTH = { anak: 64, dewasa: 96, raja: 128 };
export const FISH_TYPES = ['sendok', 'jam', 'lampu', 'celengan', 'koper'];
const DEFAULT_BOUNDS = { left: 95, right: 1185, top: 104, bottom: 620 }; // permukaan air y=88, di dalam kaca
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// key texture -> file di assets/fish/
const STAGES = ['anak', 'dewasa', 'raja'];
const PART_SUFFIX = {
  sendok: ['body', 'blink', 'eat', 'tail', 'fin'],
  jam: ['body', 'blink', 'tail', 'fin', 'hand-long', 'hand-short',
        'left-body', 'left-blink', 'left-tail', 'left-fin', 'left-hand-long', 'left-hand-short'],
  lampu: ['body', 'blink', 'glow', 'off', 'tail', 'fin'], // nyala/mati + ekor/sirip renang (preview renang pertama)
  celengan: ['body', 'blink', 'tail', 'fin', 'fill0', 'fill25', 'fill50', 'fill75', 'fill100'],
  koper: ['body', 'blink', 'eat', 'interior', 'puller', 'tail', 'fin',
          'left-body', 'left-blink', 'left-eat', 'left-interior', 'left-puller', 'left-tail', 'left-fin'],
};
export const FISH_ASSETS = {};
for (const [type, suffixes] of Object.entries(PART_SUFFIX)) {
  for (const stage of STAGES) {
    for (const suf of suffixes) {
      FISH_ASSETS[`fish-${type}-${stage}-${suf}`] = `${type}-${stage}-${suf}.webp`;
    }
  }
}
// Tinggi canvas badan asli per tahap (px master) untuk koreksi proporsi.
const BODY_H = {
  sendok: { anak: 424, dewasa: 403, raja: 464 },
  jam: { anak: 1001, dewasa: 1069, raja: 1021 },
  lampu: { anak: 464, dewasa: 480, raja: 476 }, // tinggi sprite utuh original
  celengan: { anak: 385, dewasa: 376, raja: 370 },
  koper: { anak: 542, dewasa: 552, raja: 534 },
};

// Lampu = sprite UTUH pasangan NYALA/MATI yang disetujui Kenichi
// 2026-12-29 ("Oke" preview tanpa sinar): MATI = sprite baru generate
// transparan (qa/lampu-mati-baru), NYALA = generate dari sprite mati
// itu lalu sinar/halo luar dihapus (qa/lampu-nyala-tanpa-sinar).
// Idle = MATI, mulut membuka/makan = NYALA. TIDAK ada orb buatan/
// part bohlam pisah/glow sinar. Per tahap hanya posisi mulut (pusat
// bulb di kap), master px canvas sprite utuh 1024 lebar.
const LAMPU_STAGE = {
  // tail/fin pivot master (preview renang pertama qa/lampu-animasi-renang,
  // pivot sprite 768 diskala ke canvas 1024 x BODY_H tahap)
  anak: { glow: [880, 300], mouth: [880, 300], tail: [229, 273], fin: [287, 340] },
  dewasa: { glow: [880, 305], mouth: [880, 305], tail: [261, 277], fin: [253, 353] },
  raja: { glow: [925, 360], mouth: [925, 360], tail: [267, 287], fin: [363, 367] },
};

// Sirip atas Sendok/Jam/Lampu menyatu di sprite badan utuh dan DIAM
// (Kenichi 2026-12-29: versi part dorsal gerak malah rusak, di-revert
// ke sebelum diganti-ganti; scripts/build_revert_dorsal.py).

// Part: [role, key, w, h, pivotX, pivotY, originX, originY, extra?]
// w/h + pivot dalam px master; urutan array = layer belakang -> depan.
const P = (r, k, w, h, px, py, ox, oy, extra) => ({ r, k, w, h, px, py, ox, oy, ...(extra || {}) });

const DEFS = {
  sendok: {
    factor: 0.92, canvasW: 1188, center: [430, 210], mouth: [988, 242],
    parts: [
      P('tail', 'tail', 491, 299, 131, 252, 0.60, 0.52),
      P('fin', 'fin', 371, 232, 717, 351, 0.62, 0.55),
      P('body', null, 1024, 403, 512, 202, 0.5, 0.5),
    ],
  },
  jam: {
    factor: 0.95, canvasW: 1312, center: [333, 535], mouth: [811, 629], mouthLeft: [-145, 629],
    parts: [
      P('tail', 'tail', 623, 790, 289, 642, 0.983, 0.504),
      P('body', null, 989, 1069, 495, 535, 0.5, 0.5),
      P('fin', 'fin', 287, 246, 485, 941, 0.938, 0.027),
      P('handShort', 'hand-short', 228, 73, 550, 629, 0.140, 0.536),
      P('handLong', 'hand-long', 307, 84, 550, 629, 0.122, 0.537),
    ],
    partsLeft: [
      P('tail', 'left-tail', 623, 790, 377, 642, 0.015, 0.504),
      P('body', null, 989, 1069, 171, 535, 0.5, 0.5),
      P('fin', 'left-fin', 287, 246, 181, 941, 0.060, 0.027),
      P('handShort', 'left-hand-short', 228, 73, 116, 629, 0.857, 0.536),
      P('handLong', 'left-hand-long', 307, 84, 116, 629, 0.875, 0.537),
    ],
  },
  lampu: {
    // sprite utuh original 1024x464/480/476 per tahap (hCorr BODY_H)
    factor: 1.0, canvasW: 1024, center: [512, 240], mouth: [880, 305],
    parts: [
      P('glow', 'glow', 300, 300, 880, 305, 0.5, 0.5, { alpha: 0 }), // tanpa sinar luar
      // ekor + sirip renang di BELAKANG badan (preview renang pertama);
      // geometri per tahap di buildParts (LAMPU_STAGE)
      P('tail', 'tail', 1024, 480, 261, 277, 261 / 1024, 277 / 480),
      P('fin', 'fin', 1024, 480, 253, 353, 253 / 1024, 353 / 480),
      P('body', null, 1024, 480, 512, 240, 0.5, 0.5),
    ],
  },
  celengan: {
    // mulut Celengan = slot koin di atas badan (slot_center_frac pivots:
    // x 0,449 x lebar badan 681 = 306, y 0,141 x tinggi 376 = 53),
    // BUKAN muka depan — pelet harus masuk lewat slot.
    factor: 1.0, canvasW: 951, center: [206, 188], mouth: [306, 53],
    parts: [
      P('tail', 'tail', 285, 320, 14, 177, 0.997, 0.522),
      P('fill', 'fill', 681, 376, 341, 188, 0.5, 0.5),
      P('body', null, 681, 376, 341, 188, 0.5, 0.5),
      P('fin', 'fin', 143, 122, 381, 338, 0.769, 0.0),
    ],
  },
  koper: {
    factor: 1.08, canvasW: 1024, center: [512, 350], mouth: [1000, 346], mouthLeft: [24, 346],
    parts: [
      P('tail', 'tail', 330, 345, 344, 347, 0.92, 0.5),
      P('interior', 'interior', 230, 40, 881, 346, 0.5, 0.5),
      P('body', null, 690, 552, 655, 296, 0.5, 0.5),
      P('puller', 'puller', 56, 92, 976, 345, 0.5, 0.22, { openX: 788 }),
      P('fin', 'fin', 208, 192, 631, 448, 0.82, 0.18),
    ],
    partsLeft: [
      P('tail', 'left-tail', 330, 345, 680, 347, 0.08, 0.5),
      P('interior', 'left-interior', 230, 40, 114, 346, 0.5, 0.5),
      P('body', null, 690, 552, 369, 296, 0.5, 0.5),
      P('puller', 'left-puller', 56, 92, 48, 345, 0.5, 0.22, { openX: 236 }),
      P('fin', 'left-fin', 208, 192, 393, 448, 0.18, 0.18),
    ],
  },
};

// Campuran tahap default: beda ukuran terbaca, tank lega.
// Awal Adventure: 1 Sendok Anak. Integrator mengoper daftar ikan
// tersimpan lewat opts.fish (array kosong = tank kosong, sah).
const DEFAULT_FISH = [{ type: 'sendok', stage: 'anak', x: 420, y: 360 }];

export function preloadCast(scene, basePath = 'assets/fish/') {
  const base = basePath.endsWith('/') ? basePath : basePath + '/';
  for (const [key, file] of Object.entries(FISH_ASSETS)) {
    if (!scene.textures.exists(key)) scene.load.image(key, base + file);
  }
}

function ensurePelletTexture(scene) {
  if (scene.textures.exists('fish-pellet')) return;
  const g = scene.add.graphics();
  g.fillStyle(0x8a5a2b, 1); g.fillCircle(9, 9, 8);
  g.fillStyle(0xb07a3f, 1); g.fillCircle(8, 8, 6);
  g.fillStyle(0xe8c48a, 1); g.fillCircle(6, 6, 2.4);
  g.generateTexture('fish-pellet', 18, 18);
  g.destroy();
}

export function createCast(scene, opts = {}) {
  const bounds = { ...DEFAULT_BOUNDS, ...(opts.bounds || {}) };
  const depth = opts.depth ?? 20;
  let capacity = Math.max(1, opts.capacity ?? 5);
  const onPelletChange = opts.onPelletChange || null;
  const onEat = opts.onEat || null;
  let destroyed = false;
  let paused = false;
  let nextId = 1;
  let elapsed = 0;
  let sortTimer = 0;
  let spawnCycle = 0;

  ensurePelletTexture(scene);
  const container = scene.add.container(0, 0).setDepth(depth);
  const fishes = [];
  const pellets = [];
  const fx = [];

  const notifyPellets = () => { if (onPelletChange) onPelletChange(pellets.length, capacity); };

  // ---------- satu ikan ----------
  function makeFish(spec) {
    const def = DEFS[spec.type];
    if (!def) return null;
    const stage = STAGE_WIDTH[spec.stage] ? spec.stage : 'dewasa';
    const displayW = Math.round(STAGE_WIDTH[stage] * def.factor * (opts.scale ?? 1));
    let s = displayW / def.canvasW;
    const root = scene.add.container(
      clamp(spec.x ?? rand(bounds.left + 80, bounds.right - 80), bounds.left, bounds.right),
      clamp(spec.y ?? rand(bounds.top + 40, bounds.bottom - 40), bounds.top, bounds.bottom));
    const bob = scene.add.container(0, 0);
    const flip = scene.add.container(0, 0);
    root.add(bob); bob.add(flip); container.add(root);

    const fish = {
      id: spec.id ?? `fish-${nextId++}`,
      type: spec.type, stage, displayW, def, s, root, bob, flip,
      frozen: false, growthPoints: spec.growthPoints ?? 0,
      parts: {}, facing: Math.random() < 0.5 ? 1 : -1, turning: false,
      vx: 0, vy: 0, tx: root.x, ty: root.y, wait: rand(0, 2),
      phase: rand(0, TAU), phaseSpeed: TAU * 1.2, bobPhase: rand(0, TAU),
      blinkAt: rand(1.5, 5), blinkUntil: 0, eatingUntil: 0, pellet: null,
      // state mulut makan: mouthOpen 0 (idle/senyum) .. 1 (terbuka penuh),
      // dibuka saat mendekati pelet, berosilasi saat kunyah, lalu menutup.
      mouthOpen: 0, mouthVariantOn: false, chewPhase: 0, gulping: null, wholeSprite: false,
      speedMul: rand(0.85, 1.15),
      // anti flip kiri-kanan: cooldown turn + arah berlawanan harus bertahan
      turnCooldown: 0, oppositeFor: 0, flipCount: 0, chaseTime: 0,
      hunger: clamp(spec.hunger ?? rand(0.35, 1), 0, 1), // 1=lapar; soft preference pelet
      fillLevel: 0, coinsEaten: 0, // Celengan: isi 0/25/50/75/100
    };
    // Batas air tetap: permukaan y=88 (opts.waterY dari integrasi);
    // badan ikan tidak boleh nembus ke atas permukaan.
    // minY = permukaan + setengah tinggi tampil + margin gelombang.
    const heightFrac = { sendok: 0.42, jam: 0.85, lampu: 0.47, celengan: 0.45, koper: 0.58 }[spec.type] ?? 0.5;
    fish.minY = Math.max(bounds.top, (opts.waterY ?? 88) + displayW * heightFrac / 2 + 6);
    fish.maxY = Math.min(bounds.bottom, 638 - displayW * heightFrac / 2 - 4);
    root.y = clamp(root.y, fish.minY, fish.maxY);
    if (fish.facing < 0 && !def.partsLeft) flip.scaleX = -1;

    const buildParts = (facing) => {
      const list = facing < 0 && def.partsLeft ? def.partsLeft : def.parts;
      const left = facing < 0 && def.partsLeft;
      for (const p of list) {
        let img = fish.parts[p.r];
        // texture ASLI tahap ikan ini; body/fill dinamis
        let suf = p.r === 'body' ? (left ? 'left-body' : 'body')
          : p.r === 'fill' ? `fill${fish.fillLevel}` : p.k;
        const key = `fish-${fish.type}-${fish.stage}-${suf}`;
        if (!img) {
          img = scene.add.image(0, 0, key);
          fish.parts[p.r] = img;
          flip.add(img);
        } else if (img.texture.key !== key) img.setTexture(key);
        const hCorr = (p.r === 'body' || p.r === 'fill')
          ? BODY_H[fish.type][fish.stage] / BODY_H[fish.type].dewasa : 1;
        // Ekor Sendok Anak geometri aslinya sendiri (pivots.json
        // parts-final: 605x315, offset -191,54 dari origin badan,
        // pivot 0,46/0,50), BUKAN geometri dewasa di DEFS — pakai
        // geometri dewasa buntut Anak keluar-keluar dari belakang
        // gagang (Kenichi 2026-12-29).
        let pw = p.w, ph = p.h, ox = p.ox, oy = p.oy, px = p.px, py = p.py;
        if (fish.type === 'sendok' && fish.stage === 'anak' && p.r === 'tail') {
          pw = 605; ph = 315; ox = 0.46; oy = 0.5; px = 87; py = 202;
        }
        // Lampu sprite utuh: glow cahaya original di pusat bulb kap
        // tahap itu (badan utuh tidak diubah sama sekali).
        if (fish.type === 'lampu' && p.r === 'glow') {
          const ls = LAMPU_STAGE[fish.stage];
          px = ls.glow[0]; py = ls.glow[1];
        }
        // Lampu ekor/sirip canvas-utuh: pivot per tahap, tinggi ikut
        // BODY_H tahap (sama koreksi badan) biar nempel persis preview.
        if (fish.type === 'lampu' && (p.r === 'tail' || p.r === 'fin')) {
          const ls = LAMPU_STAGE[fish.stage];
          pw = 1024; ph = BODY_H.lampu[fish.stage];
          px = ls[p.r][0]; py = ls[p.r][1];
          ox = px / 1024; oy = py / ph;
        }
        img.setOrigin(ox, oy)
          .setPosition((px - def.center[0]) * s, (py - def.center[1]) * s)
          .setDisplaySize(pw * s, ph * hCorr * s)
          .setAlpha(p.alpha ?? 1);
        img.rotation = ((p.angle ?? 0) * Math.PI) / 180;
        img.baseSX = img.scaleX; img.baseSY = img.scaleY; img.baseAngle = img.rotation;
        img.baseX = img.x; img.baseY = img.y;
        img.def = p;
      }
      if (fish.parts.puller) fish.parts.puller.closedX = fish.parts.puller.x;
      // urutan layer mengikuti urutan definisi; overlay mulut (tanpa role)
      // selalu paling depan agar bukaan mulut terbaca di atas badan.
      const layerIdx = (img) => {
        const i = list.findIndex((p) => p.r === roleOf(fish, img));
        return i < 0 ? 999 : i;
      };
      flip.list.sort((a, b) => layerIdx(a) - layerIdx(b));
      applyBodyVariant(fish);
    };
    fish.buildParts = buildParts;
    fish.setFrozen = (v) => { fish.frozen = !!v; if (v && fish.pellet) { fish.pellet = null; } };
    // Growth: ganti tahap = skala 64/96/128 + parts asli tahap baru.
    fish._setStage = (next) => {
      if (!STAGE_WIDTH[next] || next === fish.stage) return false;
      fish.stage = next;
      fish.displayW = Math.round(STAGE_WIDTH[next] * def.factor * (opts.scale ?? 1));
      s = fish.displayW / def.canvasW; fish.s = s;
      fish.minY = Math.max(bounds.top, (opts.waterY ?? 88) + fish.displayW * heightFrac / 2 + 6);
      fish.maxY = Math.min(bounds.bottom, 638 - fish.displayW * heightFrac / 2 - 4);
      root.y = clamp(root.y, fish.minY, fish.maxY);
      buildParts(fish.facing);
      scene.tweens.add({ targets: fish.bob, scaleX: 1.18, scaleY: 1.18, duration: 180,
        yoyo: true, ease: 'Sine.easeOut', onComplete: () => fish.bob.setScale(1, 1) });
      eatFx(root.x, root.y - 12);
      return true;
    };
    buildParts(fish.facing);
    // Tanpa overlay buletan/lubang mulut prosedural (arahan Kenichi):
    // mulut makan hanya varian sprite objek asli (eat Sendok/Koper,
    // jarum Jam, bohlam Lampu, slot Celengan).
    fishes.push(fish);
    return fish;
  }
  function roleOf(fish, img) {
    for (const [r, im] of Object.entries(fish.parts)) if (im === img) return r;
    return '';
  }

  function applyBodyVariant(fish) {
    const left = fish.facing < 0 && fish.def.partsLeft;
    // Mulut dianggap membuka sejak mouthOpen melewati ambang saat
    // mendekati pelet — varian eat (tanpa senyum) menggantikan badan
    // idle SEBELUM pelet masuk, dan baru kembali setelah mulut menutup.
    const mouthOn = fish.mouthOpen > 0.22 || elapsed < fish.eatingUntil || !!fish.gulping;
    fish.mouthVariantOn = mouthOn;
    const blinking = elapsed < fish.blinkUntil && !mouthOn;
    const hasEat = fish.type === 'sendok' || fish.type === 'koper';
    // Lampu: idle MATI, mulut membuka/makan NYALA (tanpa sinar luar).
    // Blink tidak dipakai gameplay Lampu (sprite utuh nyala/mati saja).
    const suf = fish.type === 'lampu' ? (mouthOn ? 'body' : 'off')
      : mouthOn && hasEat ? 'eat' : blinking ? 'blink' : 'body';
    const key = `fish-${fish.type}-${fish.stage}-${left ? 'left-' : ''}${suf}`;
    const body = fish.parts.body;
    if (body && body.texture.key !== key) body.setTexture(key);
    // Sendok varian eat = badan sprite baru (senyum hilang, mulut
    // terbuka; sirip atas menyatu di badan utuh, diam), TAPI ekor bercabang + sirip
    // renang layered TIDAK ada di sprite eat — keduanya harus tetap
    // tampil dan wag/paddle saat makan (arahan Kenichi: buntut hilang).
    // Sirip layered posisinya di bawah badan, jadi tidak dobel dengan
    // sirip punggung sprite eat.
    fish.wholeSprite = false;
    if (fish.type === 'sendok') {
      for (const part of [fish.parts.tail, fish.parts.fin]) {
        if (part) part.setAlpha(1).setVisible(true);
      }
    }
    if (fish.type === 'celengan' && fish.parts.fill) {
      const fk = `fish-celengan-${fish.stage}-fill${fish.fillLevel}`;
      if (fish.parts.fill.texture.key !== fk) fish.parts.fill.setTexture(fk);
    }
  }

  function mouthWorld(fish) {
    const m = fish.type === 'lampu' ? LAMPU_STAGE[fish.stage].mouth
      : fish.facing < 0 && fish.def.mouthLeft ? fish.def.mouthLeft : fish.def.mouth;
    const mirror = fish.def.partsLeft ? 1 : fish.facing;
    return {
      x: fish.root.x + (m[0] - fish.def.center[0]) * fish.s * mirror,
      y: fish.root.y + (m[1] - fish.def.center[1]) * fish.s,
    };
  }

  function turnTo(fish, dir) {
    if (fish.turning || dir === fish.facing || fish.turnCooldown > 0) return;
    fish.turning = true;
    fish.flipCount += 1;
    fish.turnCooldown = 0.85;
    fish.oppositeFor = 0;
    const targetX = fish.def.partsLeft ? 1 : dir;
    scene.tweens.add({
      targets: fish.flip, scaleX: 0.08, duration: 130, ease: 'Sine.easeIn',
      onComplete: () => {
        if (destroyed) return;
        fish.facing = dir;
        if (fish.def.partsLeft) fish.buildParts(dir);
        scene.tweens.add({
          targets: fish.flip, scaleX: targetX, duration: 170, ease: 'Sine.easeOut',
          onComplete: () => { fish.turning = false; },
        });
      },
    });
  }

  function eatFx(x, y) {
    for (let i = 0; i < 6; i++) {
      const b = scene.add.circle(x + rand(-8, 8), y + rand(-6, 6), rand(2, 4.5), 0xdff6ff, 0.75)
        .setDepth(depth + 40);
      fx.push(b);
      scene.tweens.add({
        targets: b, y: b.y - rand(24, 46), x: b.x + rand(-12, 12), alpha: 0,
        duration: rand(450, 800), ease: 'Sine.easeOut',
        onComplete: () => { b.destroy(); const j = fx.indexOf(b); if (j >= 0) fx.splice(j, 1); },
      });
    }
  }

  function startEating(fish) {
    // Dipanggil saat pelet selesai masuk mulut (gulp tuntas): fase kunyah/
    // telan 0,7 dtk, mulut berosilasi membuka-menutup, lalu menutup dan
    // kembali idle (senyum muncul lagi hanya setelah mulut tertutup).
    fish.eatingUntil = elapsed + 0.7;
    fish.chewPhase = 0;
    fish.mouthOpen = Math.max(fish.mouthOpen, 0.85);
    if (fish.type === 'celengan') {
      // Isi naik per pelet/koin dimakan: 0 -> 25 -> 50 -> 75 -> 100,
      // penuh = burst 4 koin lalu kosong lagi.
      fish.coinsEaten += 1;
      fish.fillLevel = Math.min(100, fish.fillLevel + 25);
      if (fish.fillLevel >= 100) {
        scene.time.delayedCall(650, () => {
          if (destroyed) return;
          fish.fillLevel = 0;
          applyBodyVariant(fish);
          for (let i = 0; i < 4; i++) {
            const c = scene.add.circle(fish.root.x, fish.root.y - 10, 11, 0xffd23f)
              .setDepth(depth + 45).setStrokeStyle(2, 0xb8860b);
            fx.push(c);
            scene.tweens.add({ targets: c, x: fish.root.x + (i - 1.5) * 46,
              y: fish.root.y - 74 - (i % 2) * 22, alpha: 0, duration: 780,
              ease: 'Quad.easeOut',
              onComplete: () => { c.destroy(); const j = fx.indexOf(c); if (j >= 0) fx.splice(j, 1); } });
          }
          if (opts.onCoin) opts.onCoin(opts.celenganBurstValue ?? 120, fish);
          if (opts.onCelenganBurst) opts.onCelenganBurst(fish);
        });
      }
    }
    applyBodyVariant(fish);
    // squash kunyah: 3 denyut kecil selama fase kunyah
    scene.tweens.add({
      targets: fish.bob, scaleY: 0.88, scaleX: 1.06, duration: 105, yoyo: true,
      repeat: 2, ease: 'Sine.easeInOut', onComplete: () => fish.bob.setScale(1, 1),
    });
    // Jarum Jam & puller Koper tidak lagi di-tween terpisah: keduanya
    // digerakkan mouthOpen di update, jadi membuka saat mendekat,
    // berosilasi saat kunyah, dan menutup saat kembali idle.
  }

  // ---------- pelet ----------
  function dropPellet(x, y) {
    if (destroyed) return null;
    // Monster aktif (Sedot/Gunting/Mochi): pelet DITAHAN, tidak keluar.
    if ((opts.canFeed && !opts.canFeed()) || opts.isMonsterActive?.()) {
      opts.onFeedBlocked?.();
      return null;
    }
    if (pellets.length >= capacity) { notifyPellets(); return null; }
    const px = clamp(x ?? rand(bounds.left + 60, bounds.right - 60), bounds.left, bounds.right);
    const py = clamp(y ?? bounds.top, (opts.waterY ?? 88) + 6, bounds.bottom - 20);
    const img = scene.add.image(px, py, 'fish-pellet').setDepth(depth + 30);
    // pelet tenggelam pelan (32 px/dtk, sebelumnya 46) agar ikan santai
    // tetap sempat menjangkau tanpa harus ngebut ala Insaniquarium
    const pellet = { img, x: px, y: py, baseX: px, vy: 32, swayPhase: rand(0, TAU), fish: null, dead: false, gulpFish: null, gulpT: 0 };
    pellets.push(pellet);
    assignPellet(pellet);
    notifyPellets();
    return pellet;
  }

  // Titik temu prediksi: pelet jatuh vy tetap + sway; ikan mengincar posisi
  // pelet sesaat lagi (baseX stabil, bukan sway sesaat) agar tidak zigzag.
  function pelletIntercept(pellet, lead = 0.45) {
    return {
      x: pellet.baseX,
      y: clamp(pellet.y + pellet.vy * lead, bounds.top, bounds.bottom),
    };
  }

  function pelletScore(f, pellet) {
    const aim = pelletIntercept(pellet, 0.6);
    const m = mouthWorld(f);
    const d = Math.hypot(m.x - aim.x, m.y - aim.y);
    const behind = (aim.x - f.root.x) * f.facing < -30 ? 90 : 0;
    // ETA ke titik temu, dibagi nafsu: ikan lapar menang prioritas
    // (penyebut mengikuti kecepatan kejar santai baru ~75-130 px/dtk)
    return (d + behind) / (105 * f.speedMul * (0.65 + f.hunger * 0.7));
  }

  function assignPellet(pellet) {
    if (pellet.gulpFish) return; // sudah masuk mulut ikan lain
    // Soft preference (keputusan Kenichi): pelet BOLEH direbutkan, natural.
    // Ikan terdekat/lapar jadi pengejar utama; ikan lain yang dekat boleh
    // ikut mengejar pelet yang sama (maks 3 pengejar) — tidak ada hard lock
    // satu ikan satu pelet. Ikan yang sedang mengejar pelet lain hanya
    // pindah bila pelet baru jauh lebih dekat/lapar (anti gonta-ganti target).
    const scored = fishes.filter((f) => !f.frozen && !f.noEat) // noEat: core wantsFood=false (cooldown/Dewasa kenyang)
      .map((f) => ({ f, score: pelletScore(f, pellet) }))
      .sort((a, b) => a.score - b.score);
    if (!scored.length) return;
    const bestScore = scored[0].score;
    let chasers = 0;
    for (const { f, score } of scored) {
      if (chasers >= 3) break;
      if (f.pellet === pellet) { chasers += 1; continue; }
      const nearEnough = score <= bestScore * 1.9 + 0.35;
      if (!nearEnough && chasers > 0) continue;
      if (f.pellet && f.pellet !== pellet) {
        const current = pelletScore(f, f.pellet);
        if (score > current * 0.55) continue; // tetap setia target lama
      }
      f.pellet = pellet;
      f.chaseTime = 0;
      applyBodyVariant(f);
      chasers += 1;
      if (!pellet.fish) pellet.fish = f;
    }
    if (scored[0].f.pellet === pellet) pellet.fish = scored[0].f;
  }

  function clearPelletTargets(pellet) {
    for (const f of fishes) {
      if (f.pellet === pellet) { f.pellet = null; applyBodyVariant(f); }
    }
    pellet.fish = null;
  }

  function removePellet(pellet, eatenBy) {
    const i = pellets.indexOf(pellet);
    if (i >= 0) pellets.splice(i, 1);
    clearPelletTargets(pellet);
    if (eatenBy) eatenBy.hunger = 0.15;
    pellet.img.destroy();
    if (eatenBy && onEat) onEat(eatenBy, pellet); // integrator: core.eatPellet(fish.id, pellet.coreId)
    notifyPellets();
  }

  // ---------- update ----------
  function step(time, deltaMs) {
    if (destroyed || paused) return;
    const dt = clamp((deltaMs ?? 16.7) / 1000, 0, 0.05);
    elapsed += dt;

    for (const pellet of [...pellets]) {
      if (pellet.gulpFish) {
        // Pelet tersedot masuk mulut: meluncur ke titik mulut sambil
        // mengecil, lalu fase kunyah dimulai (pelet tidak hilang mendadak
        // di depan senyum idle).
        const gf = pellet.gulpFish;
        pellet.gulpT += dt / 0.22;
        const m = mouthWorld(gf);
        const t = clamp(pellet.gulpT, 0, 1);
        const ease = t * t * (3 - 2 * t);
        pellet.x = lerp(pellet.gulpFromX, m.x, ease);
        pellet.y = lerp(pellet.gulpFromY, m.y, ease);
        pellet.img.setPosition(pellet.x, pellet.y)
          .setScale(1 - ease * 0.78).setAlpha(1 - ease * 0.35);
        if (pellet.gulpT >= 1) {
          gf.gulping = null;
          eatFx(m.x, m.y);
          startEating(gf);
          removePellet(pellet, gf);
        }
        continue;
      }
      pellet.y += pellet.vy * dt;
      pellet.swayPhase += dt * 2.4;
      pellet.x = pellet.baseX + Math.sin(pellet.swayPhase) * 9;
      pellet.img.setPosition(pellet.x, pellet.y);
      pellet.img.rotation = Math.sin(pellet.swayPhase) * 0.35;
      // ikan dekat yang baru bebas boleh ikut rebutan (soft preference)
      if (fishes.filter((f) => f.pellet === pellet).length < 3) assignPellet(pellet);
      if (pellet.y >= bounds.bottom + 14) {
        scene.tweens.add({ targets: pellet.img, alpha: 0, duration: 300, onComplete: () => pellet.img.destroy() });
        const i = pellets.indexOf(pellet); if (i >= 0) pellets.splice(i, 1);
        clearPelletTargets(pellet);
        opts.onPelletSink?.(pellet);
        notifyPellets();
      }
    }

    for (const fish of fishes) {
      if (fish.frozen) continue; // ditangkap monster: visual digerakkan monster
      fish.turnCooldown = Math.max(0, fish.turnCooldown - dt);
      fish.hunger = clamp(fish.hunger + dt * 0.02, 0, 1);
      // Ikan kenyang/cooldown (noEat): lepas target pelet lama dan wander
      // saja — jangan nyamperin pelet yang tidak akan dimakan.
      if (fish.noEat && fish.pellet && !fish.gulping) {
        if (fish.pellet.fish === fish) fish.pellet.fish = null;
        fish.pellet = null;
        fish.tx = rand(bounds.left + 50, bounds.right - 50);
        fish.ty = rand(fish.minY + 10, fish.maxY - 10);
        fish.wait = rand(1.5, 5);
        applyBodyVariant(fish);
      }
      const chasing = !!fish.pellet;
      let tx, ty, speed;
      if (chasing) {
        fish.chaseTime += dt;
        // Incar titik temu prediksi dengan offset mulut arah hadap SEKARANG.
        // Offset tidak dihitung ulang dari sisi berlawanan, jadi target tidak
        // melompat kiri-kanan memicu flip berulang (penyebab kewalahan lama).
        const dist0 = Math.hypot(fish.pellet.baseX - fish.root.x, fish.pellet.y - fish.root.y);
        const aim = pelletIntercept(fish.pellet, clamp(dist0 / 200, 0.2, 1.1));
        const m = mouthWorld(fish);
        tx = fish.root.x + (aim.x - m.x);
        ty = fish.root.y + (aim.y - m.y);
        // Kecepatan kejar natural ala Insaniquarium (tuning Kenichi:
        // sebelumnya 205 px/dtk terasa ngebut). Ikan kenyang santai
        // ~86 px/dtk, makin lapar makin sigap sampai ~130 px/dtk,
        // tidak pernah ngebut. hunger 0,15 habis makan -> ~86,
        // hunger 1 (lapar) -> 130, dikali speedMul individu 0,85-1,15.
        speed = (78 + fish.hunger * 52) * fish.speedMul;
      } else {
        fish.wait -= dt;
        const dHome = Math.hypot(fish.tx - fish.root.x, fish.ty - fish.root.y);
        if (dHome < 24 && fish.wait <= 0) {
          fish.tx = rand(bounds.left + 50, bounds.right - 50);
          fish.ty = rand(fish.minY + 10, fish.maxY - 10);
          fish.wait = rand(1.5, 5);
        }
        tx = fish.tx; ty = fish.ty;
        speed = 26 * fish.speedMul; // wander tenang (sebelumnya 38)
      }
      // steering halus: akselerasi lembut (sebelumnya k=4,6 terasa
      // menyentak/ngebut), deselerasi arrive bertahap dekat target agar
      // ikan meluncur masuk mulut pelet, bukan berhenti mendadak.
      const dx = tx - fish.root.x, dy = ty - fish.root.y;
      const dist = Math.hypot(dx, dy) || 1;
      const arrive = chasing ? clamp(dist / 70, 0.35, 1) : clamp(dist / 90, 0.25, 1);
      const dvx = (dx / dist) * speed * arrive, dvy = (dy / dist) * speed * arrive;
      const k = 1 - Math.exp(-dt * (chasing ? 2.2 : 1.0));
      fish.vx = lerp(fish.vx, dvx, k);
      fish.vy = lerp(fish.vy, dvy, k);
      fish.root.x = clamp(fish.root.x + fish.vx * dt, bounds.left, bounds.right);
      fish.root.y = clamp(fish.root.y + fish.vy * dt, fish.minY, fish.maxY);

      // Hysteresis arah: berbalik hanya bila target jelas di sisi berlawanan
      // (deadzone 42px mengejar / 30px wander) DAN bertahan 0,22 dtk, plus
      // cooldown turn 0,85 dtk di turnTo. Sway pelet/overshoot kecil tidak
      // lagi membuat ikan flip kiri-kanan terus.
      const deadzone = chasing ? 42 : 30;
      if (Math.abs(dx) > deadzone && Math.sign(dx) !== fish.facing) {
        fish.oppositeFor += dt;
        if (fish.oppositeFor >= 0.22) turnTo(fish, Math.sign(dx));
      } else {
        fish.oppositeFor = 0;
      }
      fish.root.rotation = lerp(fish.root.rotation,
        clamp(fish.vy * 0.0016, -0.14, 0.14) * fish.facing, 1 - Math.exp(-dt * 3));

      // animasi part: tail wag tenang ~1,0 Hz, naik lembut saat mengejar
      // (sebelumnya 1,2/1,9 Hz ikut terasa ngebut), fin paddle, bob
      const targetHz = chasing ? 1.45 : 1.0;
      fish.phaseSpeed = lerp(fish.phaseSpeed, TAU * targetHz, 1 - Math.exp(-dt * 2.5));
      fish.phase += fish.phaseSpeed * dt;
      fish.bobPhase += dt * TAU * 0.45;
      const wag = Math.sin(fish.phase);
      const tail = fish.parts.tail, fin = fish.parts.fin;
      if (tail) {
        // Ekor wag kiri-kanan + foreshorten (part sama, tanpa sprite baru;
        // Kenichi 2026-12-28): rotasi pangkal + ekor memendek scaleX saat
        // menyapu ke samping + geser pangkal kecil, seperti helper.
        const wagLag = Math.sin(fish.phase - 0.7);
        tail.rotation = tail.baseAngle + wag * (fish.type === 'lampu' ? 0.175 : 0.20);
        tail.scaleX = tail.baseSX * (1 - (fish.type === 'lampu' ? 0.18 : 0.26) * Math.abs(wagLag));
        tail.scaleY = tail.baseSY * (1 + 0.06 * Math.abs(wag));
        tail.x = tail.baseX + (fish.type === 'lampu' ? 0 : wagLag * 7 * fish.s);
        tail.y = tail.baseY + (fish.type === 'lampu' ? 0 : wag * 5 * fish.s);
      }
      // Fin atas tidak digerakkan: menyatu di sprite badan utuh
      // (revert Kenichi 2026-12-29).
      if (fin) {
        fin.rotation = fin.baseAngle + Math.sin(fish.phase + 1.3) * (fish.type === 'lampu' ? 0.244 : 0.32);
        fin.scaleY = fin.baseSY * (1 - 0.12 * Math.abs(Math.sin(fish.phase + 1.3)));
      }
      fish.bob.y = Math.sin(fish.bobPhase) * 3.2;
      // ---- state mulut makan (semua ikan) ----
      // Urutan: mendekati pelet mulut membuka bertahap (senyum/idle
      // hilang sebelum pelet menyentuh mulut) -> gulp mulut terbuka
      // penuh -> kunyah mulut berosilasi -> menutup -> idle lagi.
      const chewing = elapsed < fish.eatingUntil;
      let desiredOpen = 0;
      if (fish.gulping) {
        desiredOpen = 1;
      } else if (chewing) {
        fish.chewPhase += dt * TAU * 2.6;
        desiredOpen = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(fish.chewPhase));
      } else if (chasing && fish.pellet) {
        const m = mouthWorld(fish);
        const dMouth = Math.hypot(m.x - fish.pellet.x, m.y - fish.pellet.y);
        // mulut hanya membuka bila pelet di depan arah hadap (bukan saat
        // masih berbalik menghadap sisi berlawanan)
        const inFront = (fish.pellet.x - fish.root.x) * fish.facing > -20;
        desiredOpen = inFront ? clamp((155 - dMouth) / 105, 0, 1) : 0;
        desiredOpen = desiredOpen * desiredOpen * (3 - 2 * desiredOpen);
      }
      if (chewing) {
        fish.mouthOpen = lerp(fish.mouthOpen, desiredOpen, 1 - Math.exp(-dt * 18));
      } else {
        const rate = desiredOpen > fish.mouthOpen ? 7 : 4.5;
        fish.mouthOpen += clamp(desiredOpen - fish.mouthOpen, -dt * rate, dt * rate);
      }
      fish.mouthOpen = clamp(fish.mouthOpen, 0, 1);
      const mouthShouldOn = fish.mouthOpen > 0.22 || chewing || !!fish.gulping;
      if (mouthShouldOn !== fish.mouthVariantOn) applyBodyVariant(fish);

      // gerakkan mulut objek sesuai mouthOpen
      if (fish.type === 'jam') {
        // jarum panjang ke atas, jarum pendek ke bawah: mulut jam membuka
        const sway = Math.sin(elapsed * 1.6 + fish.bobPhase) * 0.045 * (1 - fish.mouthOpen);
        const openAngle = 0.52 * fish.mouthOpen;
        if (fish.parts.handLong) fish.parts.handLong.rotation = sway - openAngle * fish.facing;
        if (fish.parts.handShort) fish.parts.handShort.rotation = sway * 0.7 + openAngle * fish.facing;
      }
      if (fish.type === 'koper' && fish.parts.puller) {
        const puller = fish.parts.puller;
        const openX = (puller.def.openX - fish.def.center[0]) * fish.s;
        puller.x = lerp(puller.closedX ?? puller.x, openX, fish.mouthOpen);
      }
      if (fish.type === 'lampu' && fish.parts.glow) {
        // Tanpa sinar/halo luar (Kenichi 2026-12-29): glow selalu mati,
        // yang menyala hanya bohlam di sprite NYALA saat mulut membuka.
        fish.parts.glow.alpha = 0;
      }
      // Sendok saat eat: ekor/sirip layered tetap tampil penuh dan
      // terus wag/paddle (di animasi part di atas), tidak di-fade.
      if (fish.type === 'sendok') {
        for (const part of [fish.parts.tail, fish.parts.fin]) {
          if (part && (part.alpha !== 1 || !part.visible)) part.setAlpha(1).setVisible(true);
        }
      }
      // Celengan: animasi slot sederhana — badan miring halus ke arah
      // slot di atas saat mulut membuka + isi berdenyut saat kunyah.
      // Tanpa overlay buletan; slot asli sprite yang terbaca.
      if (fish.type === 'celengan') {
        const chewPulse = chewing ? Math.sin(fish.chewPhase) * 0.5 + 0.5 : 0;
        fish.bob.rotation = fish.mouthOpen * 0.07 * fish.facing
          + chewPulse * 0.03 * fish.facing;
        if (fish.parts.fill) {
          const fs = 1 + fish.mouthOpen * 0.02 + chewPulse * 0.035;
          fish.parts.fill.setScale(fish.parts.fill.baseSX * fs,
            fish.parts.fill.baseSY * (1 + chewPulse * 0.05));
        }
      } else if (fish.bob.rotation) fish.bob.rotation = 0;
      // blink (tidak menimpa mulut makan)
      if (elapsed >= fish.blinkAt && !chewing && fish.mouthOpen < 0.22) {
        fish.blinkUntil = elapsed + 0.13;
        fish.blinkAt = elapsed + rand(2.4, 5.5);
        applyBodyVariant(fish);
      } else if (fish.blinkUntil && elapsed >= fish.blinkUntil) {
        fish.blinkUntil = 0;
        applyBodyVariant(fish);
      }
      if (fish.eatingUntil && elapsed >= fish.eatingUntil) {
        fish.eatingUntil = 0;
        // varian eat lepas saat mouthOpen turun melewati ambang di atas
      }

      // makan? Mulut sudah membuka sejak mendekat (lihat mouthOpen di
      // bawah); saat pelet cukup dekat ia tersedot masuk (gulp), bukan
      // langsung hilang.
      if (chasing && !fish.noEat && !fish.pellet.gulpFish) {
        const m = mouthWorld(fish);
        if (Math.hypot(m.x - fish.pellet.x, m.y - fish.pellet.y) < 32) {
          const pellet = fish.pellet;
          pellet.gulpFish = fish;
          pellet.gulpT = 0;
          pellet.gulpFromX = pellet.x;
          pellet.gulpFromY = pellet.y;
          fish.gulping = pellet;
          fish.mouthOpen = Math.max(fish.mouthOpen, 0.9);
          // pengejar lain melepas pelet ini
          for (const f of fishes) {
            if (f !== fish && f.pellet === pellet) { f.pellet = null; applyBodyVariant(f); }
          }
          applyBodyVariant(fish);
        }
      }
    }

    sortTimer -= dt;
    if (sortTimer <= 0) { sortTimer = 0.5; container.sort('y'); }
  }

  // ---------- bangun sekolah (tunda bila texture belum dimuat) ----------
  const specs = (opts.fish ?? opts.types ?? DEFAULT_FISH).map((f) =>
    typeof f === 'string' ? { type: f } : f);
  const build = () => { if (!destroyed) specs.forEach(makeFish); };
  const missing = Object.keys(FISH_ASSETS).some((k) => !scene.textures.exists(k));
  if (missing && scene.load) {
    preloadCast(scene, opts.basePath);
    scene.load.once('complete', build);
    scene.load.start();
  } else build();

  const autoUpdate = opts.autoUpdate !== false;
  const onSceneUpdate = (time, delta) => step(time, delta);
  if (autoUpdate && scene.events) scene.events.on('update', onSceneUpdate);

  const api = {
    container,
    group: container,
    fishes,
    pellets,
    get capacity() { return capacity; },
    update(time, delta) { if (!autoUpdate) step(time, delta); },
    dropPellet,
    addFish(spec = {}, x, y) {
      // addFish({type,stage,x,y,id,hunger,growthPoints}) | addFish(type,x,y)
      const sp = typeof spec === 'string' ? { type: spec, x, y } : { ...spec };
      if (fishes.length >= (opts.maxFish ?? 12)) return null;
      if (!DEFS[sp.type]) sp.type = FISH_TYPES[spawnCycle % FISH_TYPES.length];
      if (!STAGE_WIDTH[sp.stage]) sp.stage = 'anak';
      sp.x = sp.x ?? rand(bounds.left + 100, bounds.right - 100);
      sp.y = sp.y ?? rand(bounds.top + 60, bounds.bottom - 60);
      spawnCycle++;
      const fish = makeFish(sp);
      if (fish) { // muncul dengan pop kecil (telur menetas / beli ikan)
        fish.root.setScale(0.2);
        scene.tweens.add({ targets: fish.root, scaleX: 1, scaleY: 1, duration: 380, ease: 'Back.easeOut' });
      }
      return fish;
    },
    spawnFish(a, b, c) { // alias kompatibilitas tanda tangan lama
      if (typeof a === 'string') return this.addFish(a, b, c);
      if (a && typeof a === 'object' && !a.type) return this.addFish({}, b, c);
      if (a && typeof a === 'object') return this.addFish(a);
      return this.addFish({}, a, b);
    },
    removeFish(fishOrId) {
      const i = fishes.findIndex((f) => f === fishOrId || f.id === fishOrId);
      if (i < 0) return false;
      const [fish] = fishes.splice(i, 1);
      if (fish.pellet) fish.pellet = null;
      for (const p of pellets) if (p.gulpFish === fish) { p.gulpFish = null; }
      eatFx(fish.root.x, fish.root.y);
      fish.root.destroy();
      return true;
    },
    getFishById(id) { return fishes.find((f) => f.id === id) ?? null; },
    nearestFish(x, y) {
      let best = null, bd = Infinity;
      for (const f of fishes) {
        if (f.frozen || !f.root.visible) continue;
        const d = Math.hypot(f.root.x - x, f.root.y - y);
        if (d < bd) { bd = d; best = f; }
      }
      return best;
    },
    setStage(fishOrId, stage) {
      const f = fishes.find((x) => x === fishOrId || x.id === fishOrId);
      return f ? f._setStage(stage) : false;
    },
    setFrozen(fishOrId, v) {
      const f = fishes.find((x) => x === fishOrId || x.id === fishOrId);
      if (!f) return false;
      f.setFrozen(v);
      return true;
    },
    setPaused(v) { paused = !!v; },
    removePellet(pellet) { // integrator: pelet core expired/dipotong Gunting
      if (!pellets.includes(pellet)) return false;
      removePellet(pellet, null);
      return true;
    },
    get paused() { return paused; },
    setCapacity(n) { capacity = Math.max(1, n | 0); notifyPellets(); },
    clearPellets() {
      for (const p of [...pellets]) { clearPelletTargets(p); p.img.destroy(); }
      pellets.length = 0;
      notifyPellets();
    },
    mouthOf(type) {
      const f = fishes.find((x) => x.type === type);
      return f ? mouthWorld(f) : null;
    },
    celenganState() { const c = fishes.find((f) => f.type === 'celengan'); return c ? { fillLevel: c.fillLevel, coinsEaten: c.coinsEaten, stage: c.stage } : null; },
    resetFlipStats() { for (const f of fishes) f.flipCount = 0; },
    getState() {
      return {
        capacity, pellets: pellets.length, paused,
        pelletTargets: pellets.map((p) => p.fish?.type ?? null),
        pelletChasers: pellets.map((p) => fishes.filter((f) => f.pellet === p).map((f) => f.type)),
        fish: fishes.map((f) => ({
          id: f.id, type: f.type, stage: f.stage, frozen: f.frozen,
          hunger: Number(f.hunger.toFixed(2)), growthPoints: f.growthPoints,
          fillLevel: f.fillLevel, coinsEaten: f.coinsEaten,
          x: Math.round(f.root.x), y: Math.round(f.root.y),
          facing: f.facing, flips: f.flipCount,
          target: f.pellet ? { x: Math.round(f.pellet.x), y: Math.round(f.pellet.y) } : null,
          chaseTime: Number(f.chaseTime.toFixed(2)),
          mouthOpen: Number(f.mouthOpen.toFixed(2)),
          eating: elapsed < f.eatingUntil, gulping: !!f.gulping,
          bodyTexture: f.parts.body?.texture?.key ?? null,
          wholeSprite: !!f.wholeSprite,
          tailAlpha: f.parts.tail ? Number(f.parts.tail.alpha.toFixed(2)) : null,
          finAlpha: f.parts.fin ? Number(f.parts.fin.alpha.toFixed(2)) : null,
          minY: Math.round(f.minY),
        })),
        totalFlips: fishes.reduce((a, f) => a + f.flipCount, 0),
      };
    },
    destroy() {
      destroyed = true;
      if (autoUpdate && scene.events) scene.events.off('update', onSceneUpdate);
      for (const p of pellets) p.img.destroy();
      pellets.length = 0;
      for (const b of fx) b.destroy();
      fx.length = 0;
      container.destroy();
      fishes.length = 0;
    },
  };
  notifyPellets();
  return api;
}

// Alias kompatibilitas nama lama prototipe.
export const preloadFish = preloadCast;
export const createFishSchool = createCast;
export const createFish = createCast;
export const CAST_ASSETS = FISH_ASSETS;
export default { preloadCast, createCast, preloadFish, createFishSchool, createFish, STAGE_WIDTH, FISH_TYPES, FISH_ASSETS, CAST_ASSETS };

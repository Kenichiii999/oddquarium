// Oddquarium Adventure 1.0.0 — helper.js (Tim Cast/Monster).
// Sapu mengumpulkan koin di dasar, Kipas mendorong pelet ke ikan,
// Bel memperingatkan monster. Ukuran: Sapu 116 / Kipas 108 / Bel 100px
// (canvas 1280). Helper diberikan gratis di stage-nya (Sapu awal,
// Kipas stage 3, Bel stage 5) dan kekuatannya naik per stage —
// gating + angka kekuatan milik core, modul ini hanya menjalankannya.
// API game (bukan demo: tidak spawn koin/pelet/warning sendiri):
//
//   preloadHelpers(scene, basePath='assets/helper/')
//   const helpers = createHelpers(scene, {
//     enabled: ['sapu'],            // atau {sapu:true,kipas:false,bel:false}
//     strength: {sapu:1,kipas:1,bel:1}, // pengali kecepatan/dorong per stage
//     depth:34, bounds:{left:120,right:1160}, floorY:606,
//     positions:{sapu:{x,y},kipas:{x,y},bel:{x,y}},
//     getCoins: () => economy.coins,   // [{obj|img,x,y,value,landed}]
//     getPellets: () => cast.pellets, getFish: () => cast.fishes,
//     onCoinCollected(coin),  // Sapu selesai menyedot; kredit nilai di sini
//     onWarn(),               // Bel mulai bergetar
//     autoUpdate:true,        // false -> helpers.update(time,delta) manual
//   });
//   helpers.setHelperEnabled('kipas', true)  // unlock stage 3 / 'bel' stage 5
//   helpers.setStrength({sapu:1.2,kipas:1.2,bel:1.2})
//   helpers.warnMonster(2800) -> bool (false bila Bel belum unlock)
//   helpers.getState() / helpers.destroy()

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const HELPER_SIZES = { sapu: 116, kipas: 108, bel: 100 };

export const HELPER_ASSETS = {
  'helper-sapu-body': 'sapu/badan.webp',
  'helper-sapu-blink': 'sapu/badan-mata-tertutup.webp',
  'helper-sapu-tail': 'sapu/ekor.webp',
  'helper-sapu-dorsal': 'sapu/sirip-punggung.webp',
  'helper-sapu-fin': 'sapu/sirip-renang.webp',
  'helper-sapu-mouth': 'sapu/mulut-penyedot.webp',
  'helper-kipas-body': 'kipas/badan.webp',
  'helper-kipas-blink': 'kipas/badan-mata-tertutup.webp',
  'helper-kipas-tail': 'kipas/ekor.webp',
  'helper-kipas-fin': 'kipas/sirip-renang.webp',
  'helper-kipas-blade': 'kipas/bilah.webp',
  'helper-kipas-wind': 'kipas/garis-angin.webp',
  'helper-bel-body': 'bel/badan.webp',
  'helper-bel-blink': 'bel/badan-mata-tertutup.webp',
  'helper-bel-tail': 'bel/ekor.webp',
  'helper-bel-dorsal': 'bel/sirip-punggung.webp',
  'helper-bel-fin': 'bel/sirip-renang.webp',
  'helper-bel-button': 'bel/tombol.webp',
  'helper-bel-arrow': 'bel/panah-peringatan.webp',
  'helper-coin': '../monster/item/koin-besar-emas-berkilau.webp',
};

const P = (role, key, x, y, w, h, ox = 0.5, oy = 0.5, angle = 0) =>
  ({ role, key, x, y, w, h, ox, oy, angle });

// Geometri assembly_placement dari pivots.json parts-final.
const DEFS = {
  sapu: {
    canvas: [1250, 640], width: HELPER_SIZES.sapu,
    body: 'helper-sapu-body', blink: 'helper-sapu-blink',
    parts: [
      P('dorsal', 'helper-sapu-dorsal', 465, 18, 345, 356, 0.5, 0.97),
      P('tail', 'helper-sapu-tail', 70, 198, 345, 334, 0.97, 0.52),
      P('body', null, 330, 215, 790, 297),
      P('fin', 'helper-sapu-fin', 685, 372, 238, 253, 0.88, 0.08),
      P('mouth', 'helper-sapu-mouth', 960, 348, 228, 187),
    ],
  },
  kipas: {
    canvas: [1150, 940], width: HELPER_SIZES.kipas,
    body: 'helper-kipas-body', blink: 'helper-kipas-blink',
    parts: [
      P('tail', 'helper-kipas-tail', 55, 365, 435, 488, 0.97, 0.45),
      P('fin', 'helper-kipas-fin', 565, 632, 150, 225, 0.55, 0.03, 68),
      // bilah dibuat khusus sebagai container berputar di hub (725,396)
      P('body', null, 360, 120, 690, 674, 0.5, 0.5, -14),
      P('wind', 'helper-kipas-wind', 830, 5, 280, 332),
    ],
  },
  bel: {
    canvas: [1180, 720], width: HELPER_SIZES.bel,
    body: 'helper-bel-body', blink: 'helper-bel-blink',
    parts: [
      P('dorsal', 'helper-bel-dorsal', 425, 28, 335, 327, 0.5, 0.97),
      P('tail', 'helper-bel-tail', 12, 100, 505, 566, 0.97, 0.5),
      P('body', null, 370, 150, 740, 542),
      P('fin', 'helper-bel-fin', 555, 442, 255, 210, 0.92, 0.12, 8),
      P('button', 'helper-bel-button', 680, 4, 165, 187, 0.5, 0.97),
    ],
  },
};

export function preloadHelpers(scene, basePath = 'assets/helper/') {
  const base = basePath.endsWith('/') ? basePath : basePath + '/';
  for (const [key, file] of Object.entries(HELPER_ASSETS)) {
    if (!scene.textures.exists(key)) scene.load.image(key, base + file);
  }
}

function ensureSparkle(scene) {
  if (scene.textures.exists('helper-sparkle')) return;
  const g = scene.add.graphics();
  g.fillStyle(0xfff3a6, 1);
  g.fillTriangle(10, 0, 13, 7, 20, 10);
  g.fillTriangle(20, 10, 13, 13, 10, 20);
  g.fillTriangle(10, 20, 7, 13, 0, 10);
  g.fillTriangle(0, 10, 7, 7, 10, 0);
  g.fillCircle(10, 10, 3);
  g.generateTexture('helper-sparkle', 20, 20);
  g.destroy();
}

export function createHelpers(scene, opts = {}) {
  const depth = opts.depth ?? 34;
  const bounds = { left: 120, right: 1160, ...(opts.bounds || {}) };
  const floorY = opts.floorY ?? 606;
  // Strength: pengali angka, atau objek core helperStrength(id,stage)
  // {sapu:{speed,range}, kipas:{pelletFallSlow}, bel:{warningSeconds}}.
  const strength = { sapu: 1, kipas: 1, bel: 1 };
  let belWarnMs = 2800, kipasFallSlow = 0;
  function applyStrength(next = {}) {
    for (const [k, v] of Object.entries(next)) {
      if (typeof v === 'number') strength[k] = v;
      else if (k === 'sapu' && v) strength.sapu = (v.speed ?? 60) / 60;
      else if (k === 'kipas' && v) { kipasFallSlow = v.pelletFallSlow ?? 0; strength.kipas = 1 + kipasFallSlow; }
      else if (k === 'bel' && v) { belWarnMs = (v.warningSeconds ?? 2.8) * 1000; strength.bel = belWarnMs / 2800; }
    }
    return { ...strength };
  }
  applyStrength(opts.strength || {});
  const enabled = { sapu: true, kipas: false, bel: false };
  if (Array.isArray(opts.enabled)) {
    for (const k of Object.keys(enabled)) enabled[k] = opts.enabled.includes(k);
  } else if (opts.enabled) Object.assign(enabled, opts.enabled);
  ensureSparkle(scene);

  const root = scene.add.container(0, 0).setDepth(depth);
  const helpers = {};
  let elapsed = 0;
  let windTimer = 0;
  let ringTimer = 0;
  let warningUntil = -1;
  let collected = 0;
  let pushed = 0;
  let destroyed = false;
  let paused = false;

  function makeHelper(type, x, y, facing = 1) {
    const def = DEFS[type];
    const s = def.width / def.canvas[0];
    const outer = scene.add.container(x, y);
    const bob = scene.add.container(0, 0);
    const flip = scene.add.container(0, 0);
    outer.add(bob); bob.add(flip); root.add(outer);
    const h = {
      type, def, s, outer, bob, flip, parts: {}, facing,
      vx: 0, vy: 0, tx: x, ty: y, wait: rand(0.2, 1.4),
      phase: rand(0, TAU), blinkAt: rand(1.5, 4.5), blinkUntil: 0,
      baseX: x, baseY: y,
    };
    flip.scaleX = facing;

    for (const p of def.parts) {
      const key = p.role === 'body' ? def.body : p.key;
      const img = scene.add.image(
        (p.x + p.ox * p.w - def.canvas[0] / 2) * s,
        (p.y + p.oy * p.h - def.canvas[1] / 2) * s,
        key,
      ).setOrigin(p.ox, p.oy).setDisplaySize(p.w * s, p.h * s).setAngle(p.angle);
      img.baseAngle = p.angle;
      img.baseSX = img.scaleX; img.baseSY = img.scaleY;
      img.baseX = img.x; img.baseY = img.y;
      h.parts[p.role] = img;
      flip.add(img);
      if (type === 'kipas' && p.role === 'fin') {
        // sirip berada di belakang bilah/badan
        flip.moveTo(img, 1);
      }
    }

    if (type === 'kipas') {
      const hubX = (725 - def.canvas[0] / 2) * s;
      const hubY = (396 - def.canvas[1] / 2) * s;
      // Bilah maksimal di dalam cage: container luar miring+squeeze
      // mengikuti elips cage (540x406), bilah persegi berputar di dalam —
      // sapuan putarannya tetap elips cage, tidak pernah keluar rim.
      const bladeSqueeze = scene.add.container(hubX, hubY).setAngle(27.5).setScale(1, 406 / 540);
      const bladeWrap = scene.add.container(0, 0);
      const blade = scene.add.image(0, 0, 'helper-kipas-blade')
        .setOrigin(0.5, 0.5).setDisplaySize(540 * s, 540 * s).setAlpha(0.92);
      bladeWrap.add(blade);
      bladeSqueeze.add(bladeWrap);
      flip.addAt(bladeSqueeze, 2); // di belakang badan, di depan ekor/sirip
      h.parts.bladeWrap = bladeWrap;
      h.parts.blade = blade;
    }
    helpers[type] = h;
    return h;
  }

  const pos = opts.positions || {};
  const sapu = makeHelper('sapu', pos.sapu?.x ?? 285, pos.sapu?.y ?? floorY, 1);
  const kipas = makeHelper('kipas', pos.kipas?.x ?? 1005, pos.kipas?.y ?? 315, -1);
  const bel = makeHelper('bel', pos.bel?.x ?? 185, pos.bel?.y ?? 315, 1);
  const applyEnabled = () => {
    for (const [type, h] of Object.entries(helpers)) h.outer.setVisible(!!enabled[type]);
    if (!enabled.bel) { exclamation.setVisible(false); warningArrow.setVisible(false); }
  };

  const exclamation = scene.add.text(185, 235, '!', {
    fontFamily: 'system-ui, sans-serif', fontSize: '54px', fontStyle: 'bold',
    color: '#ffe45c', stroke: '#8a3b00', strokeThickness: 7,
  }).setOrigin(0.5).setDepth(depth + 30).setVisible(false);
  const warningArrow = scene.add.image(245, 255, 'helper-bel-arrow')
    .setDisplaySize(58, 58).setDepth(depth + 29).setVisible(false);
  applyEnabled();

  function sparkle(x, y, n = 9) {
    for (let i = 0; i < n; i++) {
      const img = scene.add.image(x + rand(-18, 18), y + rand(-14, 14), 'helper-sparkle')
        .setDepth(depth + 35).setScale(rand(0.55, 1.25)).setAngle(rand(0, 180));
      scene.tweens.add({
        targets: img, x: img.x + rand(-34, 34), y: img.y - rand(22, 58),
        angle: img.angle + rand(-100, 100), alpha: 0, scale: 0.15,
        duration: rand(420, 760), ease: 'Sine.easeOut', onComplete: () => img.destroy(),
      });
    }
  }

  // Koin asli milik sistem ekonomi: {obj|img, x, y, value, landed}.
  // Sapu menandai coin.collecting, menyedot visualnya, lalu core
  // mengkredit nilai lewat onCoinCollected (modul tidak mencetak koin).
  function coinPos(coin) {
    const o = coin.obj || coin.img;
    return { x: o?.x ?? coin.x, y: o?.y ?? coin.y };
  }
  function collectCoin(coin) {
    if (coin.collecting) return;
    coin.collecting = true;
    const obj = coin.obj || coin.img;
    const mouthX = sapu.outer.x + sapu.facing * 50;
    const mouthY = sapu.outer.y + 17;
    const done = () => {
      collected += 1;
      const mouthX = sapu.outer.x + sapu.facing * 50;
      const mouthY = sapu.outer.y + 17;
      sparkle(mouthX, mouthY, 11);
      // Jangan destroy obj di sini: main menganimasikan koin terbang ke
      // HUD lalu mengkredit nilainya. Posisi mulut dicatat di coin.x/y.
      coin.x = mouthX; coin.y = mouthY;
      if (opts.onCoinCollected) opts.onCoinCollected(coin);
      else obj?.destroy();
      opts.onCoin?.(coin.value ?? 10, coin);
    };
    if (!obj) { done(); return; }
    // Keisep bertahap, BUKAN magnet (Kenichi 2026-12-29): koin meluncur
    // pelan ke mulut sambil bergoyang + terangkat sedikit, baru menyusut
    // di ujung saat benar-benar masuk mulut. Mulut mengikuti Sapu.
    const startX = obj.x, startY = obj.y;
    const baseSX = obj.scaleX, baseSY = obj.scaleY, baseAngle = obj.angle;
    const prog = { t: 0 };
    scene.tweens.add({
      targets: prog, t: 1, duration: 700, ease: 'Quad.easeIn',
      onUpdate: () => {
        const t = prog.t;
        const mx = sapu.outer.x + sapu.facing * 50;
        const my = sapu.outer.y + 17;
        const wob = Math.sin(t * Math.PI * 3) * (1 - t) * 6;
        obj.x = startX + (mx - startX) * t;
        obj.y = startY + (my - startY) * t - Math.sin(t * Math.PI) * 10 + wob;
        const shrink = t < 0.55 ? 1 : 1 - ((t - 0.55) / 0.45) * 0.9;
        obj.scaleX = baseSX * shrink;
        obj.scaleY = baseSY * shrink;
        obj.angle = baseAngle + Math.sin(t * Math.PI * 2) * 14 * (1 - t);
        coin.x = obj.x; coin.y = obj.y;
      },
      onComplete: done,
    });
  }

  function nearestFish(x, y) {
    const fishes = opts.getFish?.() || [];
    let best = null, bd = Infinity;
    for (const f of fishes) {
      if (!f?.root?.visible) continue;
      const d = Math.hypot(f.root.x - x, f.root.y - y);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }

  function windParticle(fromX, fromY, toX, toY) {
    const p = scene.add.ellipse(fromX, fromY, rand(18, 34), 4, 0xd9f7ff, 0.78)
      .setDepth(depth + 18).setAngle(Math.atan2(toY - fromY, toX - fromX) * 180 / Math.PI);
    scene.tweens.add({
      targets: p, x: toX + rand(-16, 16), y: toY + rand(-18, 18),
      alpha: 0, scaleX: 1.7, duration: rand(360, 560), ease: 'Sine.easeOut',
      onComplete: () => p.destroy(),
    });
  }

  function warnMonster(durationMs = belWarnMs) {
    if (!enabled.bel || destroyed) return false; // Bel belum unlock stage 5
    warningUntil = elapsed + durationMs / 1000;
    ringTimer = 0;
    exclamation.setVisible(true);
    warningArrow.setVisible(true);
    opts.onWarn?.();
    return true;
  }

  function turn(h, dir) {
    if (!dir || dir === h.facing) return;
    h.facing = dir;
  }

  function animateParts(h, dt, speed) {
    const t = elapsed;
    // Ekor helper harus terbaca mengibas kiri-kanan dari samping: pivot di
    // pangkal ekor (origin x ~0,97) + rotasi besar + foreshortening scaleX
    // (ekor memendek saat menyapu ke arah kamera) + geser pangkal kecil.
    // Rotasi kecil saja terlihat seperti ekor diam/mengangguk.
    const wagHz = 1.25 + clamp(speed, 0, 190) * 0.0045;
    h.wagPhase = (h.wagPhase ?? h.phase) + dt * TAU * wagHz;
    const wag = Math.sin(h.wagPhase);
    const wagLag = Math.sin(h.wagPhase - 0.85);
    const paddle = Math.sin(h.wagPhase * 0.72 + 0.7);
    if (h.parts.tail) {
      const tail = h.parts.tail;
      tail.angle = tail.baseAngle + wag * 21;
      tail.scaleX = tail.baseSX * (1 - 0.30 * Math.abs(wagLag));
      tail.scaleY = tail.baseSY * (1 + 0.07 * Math.abs(wag));
      tail.x = tail.baseX + wagLag * 2.4;
      tail.y = tail.baseY + wag * 1.6;
      h.tailWag = wag;
    }
    if (h.parts.fin) {
      const fin = h.parts.fin;
      fin.angle = fin.baseAngle + paddle * 19;
      fin.scaleY = fin.baseSY * (1 - 0.20 * Math.abs(paddle));
      fin.scaleX = fin.baseSX * (1 + 0.08 * Math.abs(paddle));
    }
    if (h.parts.dorsal) h.parts.dorsal.angle = h.parts.dorsal.baseAngle + Math.sin(h.wagPhase - 0.5) * 6;
    // badan ikut counter-sway berlawanan fase ekor agar renang terasa hidup
    h.bob.x = wagLag * -2.6;
    h.bob.y = Math.sin(t * TAU * 0.38 + h.phase) * (h.type === 'sapu' ? 2.2 : 5);
    h.bob.rotation = wagLag * 0.045 + clamp(h.vy * 0.00035, -0.08, 0.08);
    h.flip.scaleX = lerp(h.flip.scaleX, h.facing, Math.min(1, dt * 7));

    if (elapsed >= h.blinkAt) {
      h.blinkUntil = elapsed + 0.14;
      h.blinkAt = elapsed + rand(2.2, 5.2);
    }
    const bodyKey = elapsed < h.blinkUntil ? h.def.blink : h.def.body;
    if (h.parts.body.texture.key !== bodyKey) h.parts.body.setTexture(bodyKey);
  }

  function updateSapu(dt) {
    // Sapu HANYA koin yang sudah mendarat di dasar. Pelet diabaikan
    // total: tidak ditarget, tidak disedot, tidak didekati.
    const coins = (opts.getCoins?.() || []).filter((c) => {
      if (!c || c.collecting) return false;
      const cp = coinPos(c);
      return c.landed || cp.y > floorY - 70;
    });
    let target = null, bd = Infinity;
    for (const c of coins) {
      const cp = coinPos(c);
      const d = Math.abs(cp.x - sapu.outer.x);
      if (d < bd) { bd = d; target = c; }
    }
    const tp = target ? coinPos(target) : null;
    // Pelet tenggelam dekat mulut: menjauh, biar tidak terlihat menyedot.
    const nearPellet = (opts.getPellets?.() || []).find((p) => p && !p.dead
      && Math.abs(p.x - sapu.outer.x) < 120 && p.y > floorY - 190);
    if (target) {
      // Berhenti sebelum koin (mulut 28px dari koin), lalu koin keisep
      // masuk — bukan Sapu menabrak / koin ketarik magnet dari jauh.
      const dirToCoin = tp.x >= sapu.outer.x ? 1 : -1;
      sapu.tx = clamp(tp.x - dirToCoin * 78, bounds.left, bounds.right);
      sapu.ty = floorY;
      if (Math.abs(tp.x - sapu.outer.x) > 28) turn(sapu, tp.x >= sapu.outer.x ? 1 : -1);
    } else if (nearPellet) {
      const away = sapu.outer.x <= nearPellet.x ? -1 : 1;
      sapu.tx = clamp(sapu.outer.x + away * 220, bounds.left + 40, bounds.right - 40);
      sapu.ty = floorY;
      turn(sapu, away);
      sapu.wait = Math.max(sapu.wait, 0.8);
    } else {
      sapu.wait -= dt;
      if (sapu.wait <= 0) {
        sapu.tx = rand(bounds.left + 50, bounds.right - 50);
        sapu.ty = rand(floorY - 8, floorY + 10); sapu.wait = rand(1.2, 2.6);
      }
      if (Math.abs(sapu.tx - sapu.outer.x) > 28) turn(sapu, sapu.tx >= sapu.outer.x ? 1 : -1);
    }
    const dx = sapu.tx - sapu.outer.x;
    const cap = 190 * strength.sapu;
    sapu.vx = lerp(sapu.vx, clamp(dx * 2.1, -cap, cap), Math.min(1, dt * 3.2));
    sapu.vy = lerp(sapu.vy, clamp((sapu.ty - sapu.outer.y) * 3, -45, 45), Math.min(1, dt * 4));
    sapu.outer.x = clamp(sapu.outer.x + sapu.vx * dt, bounds.left - 30, bounds.right + 30);
    sapu.outer.y += sapu.vy * dt;

    const mouth = sapu.parts.mouth;
    const sucking = !!target && Math.abs(tp.x - sapu.outer.x) < 190;
    // Tanpa koin dasar mulut diam (tidak berdenyut menyedot pelet).
    const pulse = sucking ? 1 + Math.sin(elapsed * TAU * 5) * 0.16 : 1;
    mouth.setScale(mouth.baseSX * pulse, mouth.baseSY * (2 - pulse) * 0.96 + mouth.baseSY * 0.04);
    if (sucking && Math.random() < dt * 18) {
      const mx = sapu.outer.x + sapu.facing * 50;
      const my = sapu.outer.y + 17;
      const p = scene.add.circle(mx + sapu.facing * rand(42, 95), my + rand(-24, 24), rand(2, 4), 0xdff6ff, 0.8)
        .setDepth(depth + 16);
      scene.tweens.add({ targets: p, x: mx, y: my, alpha: 0, duration: 300, onComplete: () => p.destroy() });
    }
    // Sedot hanya koin di DEPAN mulut yang sudah dekat (bukan magnet
    // segala arah): koin di belakang badan tidak ketarik menembus Sapu.
    if (target && tp.y > floorY - 70) {
      const mouthX = sapu.outer.x + sapu.facing * 50;
      const inFront = (tp.x - sapu.outer.x) * sapu.facing > 10;
      if (inFront && Math.hypot(tp.x - mouthX, tp.y - (sapu.outer.y + 17)) < 58) {
        collectCoin(target);
      }
    }
  }

  function updateKipas(dt) {
    const pellets = opts.getPellets?.() || [];
    if (kipasFallSlow > 0) { // angin Kipas menahan pelet: jatuh melambat
      for (const p of pellets) if (p && !p.gulpFish) p.vy = 32 * (1 - kipasFallSlow);
    }
    const pellet = pellets.find((p) => p?.img?.visible);
    let pushing = false;
    if (pellet) {
      const fish = nearestFish(pellet.x, pellet.y);
      const goalX = fish ? fish.root.x : pellet.x + 180;
      const side = pellet.x <= goalX ? -1 : 1; // Kipas di belakang pelet
      kipas.tx = clamp(pellet.x + side * 92, bounds.left + 10, bounds.right - 10);
      kipas.ty = clamp(pellet.y + 8, 215, 600);
      if (Math.abs(goalX - kipas.outer.x) > 28) turn(kipas, goalX >= kipas.outer.x ? 1 : -1);
      const dist = Math.hypot(pellet.x - kipas.outer.x, pellet.y - kipas.outer.y);
      const goalY = fish?.root.y ?? pellet.y;
      if (dist < 190 && (Math.abs(goalX - pellet.x) > 85 || pellet.y > goalY + 30)) {
        pushing = true;
        const dir = Math.sign(goalX - pellet.x) || 1;
        pellet.baseX = clamp(pellet.baseX + dir * 88 * strength.kipas * dt, Math.min(pellet.baseX, goalX - dir * 70), Math.max(pellet.baseX, goalX - dir * 70));
        // Tiupan angkat: pelet dekat dasar diangkat ke atas menuju ikan,
        // jauh lebih kuat dari tenggelamnya (vy 32) supaya benar-benar naik.
        pellet.y += clamp((goalY - pellet.y) * 1.1, -115 * strength.kipas, 40) * dt;
        pellet.vy = pellet.y > goalY + 30 ? -45 * strength.kipas : 32 * (1 - kipasFallSlow);
        pushed += dt;
        windTimer -= dt;
        if (windTimer <= 0) {
          windTimer = 0.09;
          windParticle(kipas.outer.x + kipas.facing * 48, kipas.outer.y - 18, pellet.x, pellet.y);
        }
      }
    } else {
      kipas.wait -= dt;
      if (kipas.wait <= 0) {
        kipas.tx = rand(760, 1080); kipas.ty = rand(250, 430); kipas.wait = rand(1.6, 3);
      }
      if (Math.abs(kipas.tx - kipas.outer.x) > 28) turn(kipas, kipas.tx >= kipas.outer.x ? 1 : -1);
    }
    const kCap = 150 * strength.kipas;
    kipas.vx = lerp(kipas.vx, clamp((kipas.tx - kipas.outer.x) * 1.7, -kCap, kCap), Math.min(1, dt * 2.8));
    kipas.vy = lerp(kipas.vy, clamp((kipas.ty - kipas.outer.y) * 1.7, -105, 105), Math.min(1, dt * 2.8));
    kipas.outer.x += kipas.vx * dt;
    kipas.outer.y += kipas.vy * dt;
    kipas.bob.rotation += (pushing ? -0.10 : -0.035) * kipas.facing;

    if (kipas.parts.bladeWrap) kipas.parts.bladeWrap.rotation += dt * (pushing ? 15 : 8.5);
    if (kipas.parts.wind) {
      const wind = kipas.parts.wind;
      wind.setAlpha(pushing ? 0.95 : 0.48 + Math.sin(elapsed * 5) * 0.14);
      wind.x = wind.baseX + Math.sin(elapsed * TAU * 2.2) * 10;
      wind.y = wind.baseY + Math.cos(elapsed * TAU * 1.7) * 7;
    }
  }

  function updateBel(dt) {
    const warning = elapsed < warningUntil;
    bel.wait -= dt;
    if (!warning && bel.wait <= 0) {
      bel.tx = rand(150, 330); bel.ty = rand(270, 430); bel.wait = rand(1.8, 3.2);
    }
    if (warning) { bel.tx = 185; bel.ty = 315; }
    if (Math.abs(bel.tx - bel.outer.x) > 28) turn(bel, bel.tx >= bel.outer.x ? 1 : -1);
    bel.vx = lerp(bel.vx, clamp((bel.tx - bel.outer.x) * 1.5, -90, 90), Math.min(1, dt * 3));
    bel.vy = lerp(bel.vy, clamp((bel.ty - bel.outer.y) * 1.5, -75, 75), Math.min(1, dt * 3));
    bel.outer.x += bel.vx * dt + (warning ? Math.sin(elapsed * TAU * 13) * 1.7 : 0);
    bel.outer.y += bel.vy * dt + (warning ? Math.cos(elapsed * TAU * 17) * 1.1 : 0);
    bel.bob.rotation += warning ? Math.sin(elapsed * TAU * 9) * 0.10 : 0;

    const button = bel.parts.button;
    if (button) {
      const press = warning ? 0.72 + Math.abs(Math.sin(elapsed * TAU * 4.5)) * 0.28 : 1;
      button.setScale(button.baseSX, button.baseSY * press);
    }
    exclamation.setVisible(warning);
    warningArrow.setVisible(warning);
    if (warning) {
      exclamation.setPosition(bel.outer.x + 8, bel.outer.y - 82 + Math.sin(elapsed * TAU * 3) * 7)
        .setScale(1 + Math.sin(elapsed * TAU * 4) * 0.13);
      warningArrow.setPosition(bel.outer.x + 72, bel.outer.y - 58)
        .setAngle(18 + Math.sin(elapsed * TAU * 3) * 10)
        .setAlpha(0.72 + Math.sin(elapsed * TAU * 4) * 0.28);
      ringTimer -= dt;
      if (ringTimer <= 0) {
        ringTimer = 0.42;
        const ring = scene.add.ellipse(bel.outer.x, bel.outer.y - 8, 92, 92, 0xffffff, 0)
          .setStrokeStyle(4, 0xffe45c, 0.9).setDepth(depth + 24);
        scene.tweens.add({
          targets: ring, scaleX: 2.15, scaleY: 2.15, alpha: 0,
          duration: 760, ease: 'Sine.easeOut', onComplete: () => ring.destroy(),
        });
      }
    }
  }

  function step(time, delta) {
    if (destroyed || paused) return;
    const dt = Math.min(delta || 16.7, 50) / 1000;
    elapsed += dt;
    if (enabled.sapu) updateSapu(dt);
    if (enabled.kipas) updateKipas(dt);
    if (enabled.bel) updateBel(dt);
    for (const [type, h] of Object.entries(helpers)) {
      if (enabled[type]) animateParts(h, dt, Math.hypot(h.vx, h.vy));
    }
  }
  const autoUpdate = opts.autoUpdate !== false;
  const onSceneUpdate = (time, delta) => step(time, delta);
  if (autoUpdate && scene.events) scene.events.on('update', onSceneUpdate);

  function destroy() {
    destroyed = true;
    if (autoUpdate && scene.events) scene.events.off('update', onSceneUpdate);
    root.destroy();
    exclamation.destroy();
    warningArrow.destroy();
  }

  return {
    update(time, delta) { if (!autoUpdate) step(time, delta); },
    setPaused(v) { paused = !!v; return paused; },
    warnMonster, destroy,
    setHelperEnabled(type, v) {
      if (!(type in enabled)) return false;
      enabled[type] = !!v;
      applyEnabled();
      return true;
    },
    isEnabled: (type) => !!enabled[type],
    setStrength: applyStrength,
    objects: { sapu: sapu.outer, kipas: kipas.outer, bel: bel.outer },
    helpers,
    getState: () => ({
      enabled: { ...enabled }, strength: { ...strength },
      collected, pushedSeconds: Number(pushed.toFixed(2)),
      warning: elapsed < warningUntil,
      sizes: { ...HELPER_SIZES },
      positions: Object.fromEntries(Object.entries(helpers).map(([k, h]) =>
        [k, { x: Math.round(h.outer.x), y: Math.round(h.outer.y), facing: h.facing }])),
      tailWag: Object.fromEntries(Object.entries(helpers).map(([k, h]) =>
        [k, { wag: Number((h.tailWag ?? 0).toFixed(3)),
              angle: Number((h.parts.tail?.angle ?? 0).toFixed(1)),
              scaleXRatio: h.parts.tail ? Number((h.parts.tail.scaleX / h.parts.tail.baseSX).toFixed(3)) : null }])),
    }),
  };
}

export const preloadHelper = preloadHelpers;
export const createHelper = createHelpers;
export const createHelperDemo = createHelpers; // alias nama lama, perilaku game
export default { preloadHelpers, preloadHelper, createHelpers, createHelper, createHelperDemo, HELPER_ASSETS, HELPER_SIZES };

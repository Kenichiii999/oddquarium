// Oddquarium Adventure 1.0.1 — Tim HUD/UI
// ============================================================================
// Satu-satunya file UI: menu, HUD B (shop bar atas), panel upgrade / pause /
// pengaturan / stage select / selesai / gagal, Fishdex idle, tutorial Lewati,
// toast. TANPA tombol demo prototipe. UI tidak menyentuh gameplay/save/audio:
// semua aksi keluar lewat callback, semua angka masuk lewat state dari core.
//
// CARA PAKAI (core):
//   import { preloadUI, createUI } from './ui.js';
//   // di Scene.preload():  preloadUI(this);            // base default 'assets/'
//   // di Scene.create():   this.ui = createUI(this, callbacks, initialState);
//   this.ui.showMenu(state);            // atau showHud(state) saat masuk stage
//   this.ui.updateHud({ koin: 240 });   // partial update, aman dipanggil sering
//   this.ui.showTutorial({ id:'s1_makan', text:'Ketuk air…', target:{x:640,y:420} });
//
// CALLBACKS (semua opsional; yang tidak diisi = no-op):
//   onAdventure()                 tombol Adventure (resume progres terakhir)
//   onStageSelect(stage:number)   kartu stage dipilih di panel Pilih Stage
//   onFishdex() / onSettings()    tombol menu (UI tetap membuka panelnya sendiri;
//                                 core boleh pakai untuk musik/SFX/lazy-load)
//   onPeliharaanLocked()          tombol Peliharaan terkunci ditekan
//   onMochiTap(pose)              Mochi menu di-tap, pose 'kaget'|'senang'
//   onBuyFish(fishId)             slot ikan shop: 'sendok'|'jam'|'lampu'|'celengan'|'koper'
//   onBuyEgg()                    slot Telur Acak
//   onBuyKeyPiece(index)          slot Anak Kunci Emas, index potongan berikutnya 0..2
//   onOpenUpgrade()               tombol Upgrade di HUD (panel dibuka UI)
//   onBuyUpgrade(upgradeId)       'pellet'|'senter'|'capacity'|'filter' (id sama persis core.js)
//   onPause()                     tombol Menu di HUD (panel pause dibuka UI)
//   onResume()                    Lanjut Main dari pause
//   onRestartStage()              Ulang Stage (pause / gagal / selesai)
//   onQuitToMenu()                Keluar ke Menu (sudah lewat konfirmasi di UI)
//   onNextStage()                 Lanjut dari panel Stage Selesai
//   onToggleMusic(on:boolean) / onToggleSfx(on:boolean)
//   onTutorialSkip(id)            tombol Lewati ditekan
//   onTutorialNext(id)            tombol Lanjut ditekan (paksa langkah berikutnya)
//   onFishdexCard(id)             kartu Fishdex dibuka (untuk tandai red-dot dibaca)
//   onUiSound(name)               'click'|'buy'|'error'|'panel_open'|'panel_close'|'select'
//
// STATE (semua field opsional, ada default baseline playtest 26 Des 2026):
//   { koin, kerang, stage, stageName, resumeStage, unlockedStage,
//     fish: [{id, price, unlocked}], egg: {price, unlocked},
//     keyPieces: [bool,bool,bool], keyPrice,           // harga potongan berikutnya
//     upgrades: [{id, level, price|null}],             // price null = MAX
//     stages: [{n, name, status:'locked'|'open'|'done'|'current', stars}],
//     settings: {music, sfx},
//     fishdex: [{id, unlocked, isNew}],                // gabung dengan katalog bawaan
//     result: {time, koin, fish, raja, monster, kerang, bonusKerang},
//     failTip: {title, text} }
//
// ASET: path default meniru struktur assets-game-ready di bawah 'assets/'
// (ui/…, panel/…, fishdex/…, tutorial/…, mochi-menu/…, item/…, cast/…,
// background/…). Bila tim aset memakai nama lain, remap tanpa ubah file ini:
//   preloadUI(scene, { base:'assets/', map:{ 'ui-btn-adventure':'ui/menu/…' } })
// Tekstur yang hilang tidak bikin crash: UI menggambar fallback rounded-rect.
// ============================================================================

export const UI_W = 1280;
export const UI_H = 720;
export const UI_VERSION = '1.0.1';
const FONT = 'Fredoka, "Trebuchet MS", system-ui, sans-serif';
const DEPTH = { hud: 900, menu: 950, tutorial: 980, panel: 1000, toast: 1200 };

// key tekstur -> path relatif terhadap base aset
export const UI_ASSETS = {
  'ui-bg-menu': 'background/menu-utama.webp',
  'ui-title': 'ui/menu/judul-oddquarium.webp',
  'ui-btn-adventure': 'ui/menu/tombol-adventure.webp',
  'ui-btn-adventure-press': 'ui/menu/tombol-adventure-tekan.webp',
  'ui-btn-fishdex': 'ui/menu/tombol-fishdex.webp',
  'ui-btn-fishdex-press': 'ui/menu/tombol-fishdex-tekan.webp',
  'ui-btn-peliharaan': 'ui/menu/tombol-peliharaan.webp',
  'ui-btn-pengaturan': 'ui/menu/tombol-pengaturan.webp',
  'ui-btn-pengaturan-press': 'ui/menu/tombol-pengaturan-tekan.webp',
  'ui-mochi-tidur': 'mochi-menu/mochi-tidur.webp',
  'ui-mochi-cushion': 'mochi-menu/cushion-tidur.webp',
  'ui-mochi-kaget': 'mochi-menu/mochi-kaget.webp',
  'ui-mochi-senang': 'mochi-menu/mochi-senang.webp',
  'ui-mochi-tip': 'mochi-menu/mochi-tip.webp',
  'ui-hud-bar': 'ui/hud/hud-bar-atas.webp',
  'ui-slot': 'ui/hud/slot-bulat-kosong.webp',
  'ui-slot-locked': 'ui/hud/slot-bulat-terkunci.webp',
  'ui-slot-max': 'ui/hud/slot-bulat-max.webp',
  'ui-box-koin': 'ui/hud/kotak-uang-koin-hud.webp', // 9-slice: ikon bulat, tengah memanjang
  'ui-box-kerang-hud': 'ui/hud/kotak-kerang-hud.webp',
  'ui-box-kerang': 'ui/hud/kotak-kerang-menu.webp', // 9-slice menu 232x72
  'ui-btn-menu': 'ui/hud/tombol-menu.webp',
  'ui-btn-menu-press': 'ui/hud/tombol-menu-tekan.webp',
  'ui-icon-kerang': 'ui/ikon/kerang.webp',
  'ui-icon-koin': 'ui/ikon/koin-besar.webp',
  'ui-icon-upgrade': 'ui/ikon/upgrade.webp',
  'ui-icon-pelet': 'item/currency-food/pelet-lv1.webp',
  'ui-icon-senter': 'ui/ikon/senter.webp',
  'ui-icon-kapasitas': 'item/currency-food/ikon-kapasitas-pelet.webp',
  'ui-icon-filter': 'ui/ikon/filter-air.webp',
  'ui-egg-mystery': 'item/egg/egg-mystery-shop-icon.webp',
  'ui-key-kepala': 'item/key/kunci-kepala.webp',
  'ui-key-batang': 'item/key/kunci-batang.webp',
  'ui-key-gigi': 'item/key/kunci-gigi.webp',
  'ui-key-kepala-siluet': 'item/key/kunci-kepala-siluet.webp',
  'ui-key-batang-siluet': 'item/key/kunci-batang-siluet.webp',
  'ui-key-gigi-siluet': 'item/key/kunci-gigi-siluet.webp',
  'ui-key-utuh': 'item/key/kunci-utuh.webp',
  'ui-panel-upgrade': 'panel/panel-upgrade-frame.webp',
  'ui-panel-pause': 'panel/panel-pause-frame.webp',
  'ui-panel-stage': 'panel/panel-stage-select-frame.webp',
  'ui-panel-selesai': 'panel/panel-stage-selesai-frame.webp',
  'ui-panel-gagal': 'panel/panel-stage-gagal-frame.webp',
  'ui-panel-umum': 'ui/panel/panel-umum-kosong.webp',
  'ui-panel-pengaturan': 'ui/panel/panel-pengaturan.webp',
  'ui-toggle-on': 'panel/toggle-on.webp',
  'ui-toggle-off': 'panel/toggle-off.webp',
  'ui-btn-close': 'panel/tombol-close.webp',
  'ui-btn-back': 'panel/tombol-back.webp',
  'ui-gembok': 'panel/gembok.webp',
  'ui-bintang': 'panel/bintang-penuh.webp',
  'ui-bintang-kosong': 'panel/bintang-kosong.webp',
  'ui-fishdex-back': 'fishdex/tombol-back.webp',
  'ui-red-dot': 'fishdex/red-dot-baru.webp',
  'ui-tut-lewati': 'tutorial/tombol-lewati.webp',
  'ui-tut-lewati-press': 'tutorial/tombol-lewati-tekan.webp',
  'ui-tut-balon-bawah': 'tutorial/balon-petunjuk-bawah.webp',
  'ui-tut-balon-atas': 'tutorial/balon-petunjuk-atas.webp',
  'ui-tut-ring': 'tutorial/ring-highlight.webp',
  'ui-tut-jari': 'tutorial/jari-tap.webp',
  'ui-tut-panah': 'tutorial/panah-petunjuk.webp',
};
for (let i = 1; i <= 6; i++) UI_ASSETS[`ui-bg-stage${i}`] = `background/stage-${i}.webp`;

// Katalog ikan shop + Fishdex. parts = part animasi untuk aktor idle
// Fishdex & ikon shop; blink = varian mata tertutup. layout (bila ada) =
// proporsi part terkunci dari cast.js DEFS (px master): tiap part dipasang
// pada pivot/origin aslinya, BUKAN di-fit sendiri-sendiri ke kotak aktor
// (itu yang membuat sirip Sendok jadi raksasa di Fishdex).
export const FISH_CATALOG = [
  { id: 'sendok', name: 'Ikan Sendok', rarity: 'Common', price: 50, unlockStage: 1, frame: 'common',
    cerita: 'Selalu siap makan, bahkan sebelum peletnya jatuh. Badannya yang mengilap membuatnya merasa bintang dapur.',
    hint: 'Selesaikan Stage 1 untuk membuka kartu Ikan Sendok.', stat: 'Koin kecil bronze · rajin makan',
    parts: ['cast/sendok/dewasa/sendok-dewasa-ekor.webp', 'cast/sendok/dewasa/sendok-dewasa-sirip-renang.webp', 'cast/sendok/dewasa/sendok-dewasa-badan-mata-terbuka.webp'],
    blink: 'cast/sendok/dewasa/sendok-dewasa-badan-mata-tertutup.webp',
    // Sama persis DEFS.sendok di cast.js (dewasa; fin atas menyatu di
    // badan utuh, diam — revert Kenichi 2026-12-29): canvas 1188x455,
    // pusat bbox (430,228); per part [w,h,pivotX,pivotY,originX,originY].
    layout: { canvas: [1188, 455], center: [430, 228], parts: [
      [491, 299, 131, 252, 0.60, 0.52],   // ekor
      [371, 232, 717, 351, 0.62, 0.55],   // sirip renang
      [1024, 403, 512, 202, 0.5, 0.5],    // badan sendok
    ] } },
  { id: 'jam', name: 'Ikan Jam Dinding', rarity: 'Uncommon', price: 150, unlockStage: 2, frame: 'uncommon',
    cerita: 'Tidak pernah telat makan — jarum di wajahnya selalu menunjuk jam makan. Kenyang sedikit, langsung “ding!”.',
    hint: 'Capai Stage 2 dan temukan ikan yang selalu tepat waktu.', stat: 'Koin perak teratur · tenang',
    parts: ['cast/jam/dewasa-ekor.webp', 'cast/jam/dewasa-badan.webp', 'cast/jam/dewasa-sirip-renang.webp', 'cast/jam/dewasa-jarum-pendek.webp', 'cast/jam/dewasa-jarum-panjang.webp'],
    blink: 'cast/jam/dewasa-badan-mata-tertutup.webp', bodyIndex: 1,
    layout: { canvas: [1313, 1180], center: [333, 590], parts: [
      [623, 790, 289, 642, 0.983, 0.504], [989, 1069, 495, 535, 0.5, 0.5],
      [287, 246, 485, 941, 0.938, 0.027], [228, 73, 550, 629, 0.140, 0.536],
      [307, 84, 550, 629, 0.122, 0.537],
    ] } },
  { id: 'lampu', name: 'Ikan Lampu Meja', rarity: 'Rare', price: 400, unlockStage: 3, frame: 'rare',
    cerita: 'Menyala paling terang saat perutnya kenyang. Kap lampunya dibuka lebar-lebar, bangga sekali.',
    hint: 'Capai Stage 3 untuk menyalakan kartu ikan bercahaya ini.', stat: 'Koin gold bercahaya · nafsu besar',
    // Sprite UTUH NYALA tanpa sinar luar (disetujui Kenichi 2026-12-29);
    // Fishdex/shop selalu NYALA, gameplay idle MATI. Glow alpha 0.
    parts: ['cast/lampu/dewasa-cahaya.webp', 'cast/lampu/dewasa-ekor.webp',
      'cast/lampu/dewasa-sirip-renang.webp', 'cast/lampu/dewasa-badan.webp'],
    blink: 'cast/lampu/dewasa-badan-mata-tertutup.webp', bodyIndex: 3,
    layout: { canvas: [1024, 480], center: [512, 240], parts: [
      [300, 300, 880, 305, 0.5, 0.5, 0, 0],
      [1024, 480, 261, 277, 261 / 1024, 277 / 480],
      [1024, 480, 253, 353, 253 / 1024, 353 / 480],
      [1024, 480, 512, 240, 0.5, 0.5],
    ] } },
  { id: 'celengan', name: 'Ikan Celengan', rarity: 'Epic', price: 800, unlockStage: 4, frame: 'epic',
    cerita: 'Makan lewat slot di kepalanya dan menabung koin di dalam badan. Penuh? Burst seperti pesta tabungan!',
    hint: 'Capai Stage 4 dan bantu ikan penabung ini mengisi badannya.', stat: 'Burst medali ungu · lambat tapi sabar',
    parts: ['cast/celengan/celengan-dewasa-ekor.webp', 'cast/celengan/celengan-dewasa-isi-50.webp', 'cast/celengan/celengan-dewasa-badan-kosong-mata-terbuka.webp', 'cast/celengan/celengan-dewasa-sirip-renang.webp'],
    blink: 'cast/celengan/celengan-dewasa-badan-kosong-mata-tertutup.webp', bodyIndex: 2,
    layout: { canvas: [952, 460], center: [206, 230], parts: [
      [285, 320, 14, 177, 0.997, 0.522], [681, 376, 341, 188, 0.5, 0.5],
      [681, 376, 341, 188, 0.5, 0.5], [143, 122, 381, 338, 0.769, 0],
    ] } },
  { id: 'koper', name: 'Ikan Koper', rarity: 'Legendary', price: 1800, unlockStage: 5, frame: 'legendary',
    cerita: 'Membawa stiker dari semua tempat yang pernah ia impikan, padahal belum pernah keluar akuarium.',
    hint: 'Capai Stage 5 untuk bertemu pengelana paling langka ini.', stat: 'Stiker perjalanan + mutiara · megah',
    parts: ['cast/koper/dewasa-ekor.webp', 'cast/koper/dewasa-interior-celah.webp', 'cast/koper/dewasa-badan.webp', 'cast/koper/dewasa-puller.webp', 'cast/koper/dewasa-sirip-renang.webp'],
    blink: 'cast/koper/dewasa-badan-mata-tertutup.webp', bodyIndex: 2,
    layout: { canvas: [964, 585], center: [522, 313], parts: [
      [330, 345, 344, 347, 0.92, 0.5], [230, 40, 881, 346, 0.5, 0.5],
      [690, 552, 655, 296, 0.5, 0.5], [56, 92, 976, 345, 0.5, 0.22],
      [208, 192, 631, 448, 0.82, 0.18],
    ] } },
];
export const FISHDEX_CATALOG = [
  ...FISH_CATALOG,
  { id: 'sapu', name: 'Ikan Sapu', rarity: 'Helper', frame: 'helper', stat: 'Pengumpul koin lantai · gratis',
    cerita: 'Tidak tahan melihat koin berserakan. Berenang ke sana kemari sampai rumahnya terasa jauh lebih rapi.',
    hint: 'Mulai petualanganmu di Stage 1 untuk bertemu helper pertama ini.',
    parts: ['cast/helper-sapu/sirip-punggung.webp', 'cast/helper-sapu/ekor.webp', 'cast/helper-sapu/badan.webp', 'cast/helper-sapu/sirip-renang.webp', 'cast/helper-sapu/mulut-penyedot.webp'],
    blink: 'cast/helper-sapu/badan-mata-tertutup.webp', bodyIndex: 2,
    layout: { canvas: [1118, 607], center: [629, 321], parts: [
      [345, 356, 638, 363, 0.5, 0.97], [345, 334, 405, 372, 0.97, 0.52],
      [790, 297, 725, 364, 0.5, 0.5], [238, 253, 894, 392, 0.88, 0.08],
      [228, 187, 1074, 442, 0.5, 0.5],
    ] } },
  { id: 'kipas', name: 'Ikan Kipas Angin', rarity: 'Helper', frame: 'helper', stat: 'Meniup pelet jatuh perlahan · gratis',
    cerita: 'Meniup pelet supaya melayang dan menyebar. Bangga sekali, seperti membuat hujan makanan yang sopan.',
    hint: 'Capai Stage 3 untuk membuka helper peniup pelet ini.',
    parts: ['cast/helper-kipas/ekor.webp', 'cast/helper-kipas/sirip-renang.webp', 'cast/helper-kipas/bilah.webp', 'cast/helper-kipas/badan.webp', 'cast/helper-kipas/garis-angin.webp'],
    blink: 'cast/helper-kipas/badan-mata-tertutup.webp', bodyIndex: 3,
    layout: { canvas: [1055, 852], center: [583, 431], parts: [
      [435, 488, 477, 585, 0.97, 0.45], [150, 225, 648, 639, 0.55, 0.03, 68],
      [540, 540, 725, 396, 0.5, 0.5, 0, 0.92], [690, 674, 705, 457, 0.5, 0.5, -14],
      [280, 332, 970, 171, 0.5, 0.5],
    ] } },
  { id: 'bel', name: 'Ikan Bel', rarity: 'Helper', frame: 'helper', stat: 'Peringatan dini monster · gratis',
    cerita: 'Selalu waspada dan berbunyi “ting!” sebelum bahaya datang. Seluruh akuarium langsung siap-siap.',
    hint: 'Capai Stage 5 untuk membuka helper penjaga ini.',
    parts: ['cast/helper-bel/sirip-punggung.webp', 'cast/helper-bel/ekor.webp', 'cast/helper-bel/badan.webp', 'cast/helper-bel/sirip-renang.webp', 'cast/helper-bel/tombol.webp'],
    blink: 'cast/helper-bel/badan-mata-tertutup.webp', bodyIndex: 2,
    layout: { canvas: [1098, 688], center: [561, 348], parts: [
      [335, 327, 592, 345, 0.5, 0.97], [505, 566, 502, 383, 0.97, 0.5],
      [740, 542, 740, 421, 0.5, 0.5], [255, 210, 790, 467, 0.92, 0.12, 8],
      [165, 187, 762, 185, 0.5, 0.97],
    ] } },
  { id: 'sedot', name: 'Ikan Sedot', rarity: 'Musuh', frame: 'enemy', stat: 'Menyedot ikan · ketuk untuk usir',
    cerita: 'Penyedot debu yang nyasar jadi ikan. Kalau temanmu tersedot, cepat usir dia sebelum perutnya penuh!',
    hint: 'Bertemu Ikan Sedot di Stage 3 untuk membuka kartunya. Hati-hati!',
    parts: ['cast/vacuum/ekor.webp', 'cast/vacuum/sirip-renang.webp', 'cast/vacuum/badan-mata-terbuka.webp', 'cast/vacuum/selang.webp', 'cast/vacuum/perut-kaca.webp', 'cast/vacuum/nozzle.webp'],
    blink: 'cast/vacuum/badan-mata-tertutup.webp', bodyIndex: 2,
    layout: { canvas: [1025, 647], center: [513, 336], parts: [
      [215, 256, 200, 418, 0.93, 0.5], [169, 145, 319, 532, 0.78, 0.12, 18],
      [676, 441, 462, 361, 0.5, 0.5], [650, 433, 517, 229, 0.5, 0.5, 5],
      [266, 193, 498, 494, 0.5, 0.5, 6], [348, 326, 698, 411, 0.06, 0.52],
    ] } },
  { id: 'gunting', name: 'Ikan Gunting', rarity: 'Musuh', frame: 'enemy', stat: 'Memotong ikan & pelet · cepat',
    cerita: 'Berenang sambil berbunyi “cekrek, cekrek!” dan memotong apa saja yang menghalanginya.',
    hint: 'Bertemu Ikan Gunting di Stage 5 untuk membuka kartunya.',
    parts: ['cast/gunting/potongan-b-bilah-bawah.webp', 'cast/gunting/potongan-a-bilah-atas.webp', 'cast/gunting/mata-pivot-terbuka.webp'],
    blink: 'cast/gunting/mata-pivot-tertutup.webp', bodyIndex: 2,
    layout: { canvas: [726, 435], center: [488, 267], parts: [
      [717, 363, 522, 267, 0.54173, 0.5984], [717, 363, 522, 267, 0.55387, 0.4006],
      [115, 122, 522, 271, 0.5, 0.53],
    ] } },
  { id: 'mochi', name: 'Mochi', rarity: 'Spesial', frame: 'special', stat: 'Kucing penjaga ruangan · pemberi tips',
    cerita: 'Kucing oranye gemuk yang menganggap akuarium sebagai televisi pribadinya. Di Stage 6 cakarnya bisa masuk!',
    hint: 'Selesaikan Stage 6 untuk membuka kartu spesial Mochi.',
    parts: [], blink: null, single: 'ui-mochi-senang' },
];
for (const e of FISHDEX_CATALOG) {
  UI_ASSETS[`ui-fishdex-frame-${e.frame}`] = `fishdex/bingkai-kartu-${e.frame}.webp`;
  UI_ASSETS[`ui-siluet-${e.id}`] = `fishdex/siluet-${e.id}.webp`;
  e.parts.forEach((p, i) => { UI_ASSETS[`ui-part-${e.id}-${i}`] = p; });
  if (e.blink) UI_ASSETS[`ui-part-${e.id}-blink`] = e.blink;
}
UI_ASSETS['ui-fishdex-frame-locked'] = 'fishdex/bingkai-kartu-locked.webp';

// Tahap tumbuh Fishdex: label tampil Anak/Remaja/Dewasa; id internal
// anak/dewasa/raja (sprite Dewasa = sprite Raja lama, tetap). Part memakai
// tekstur cast yang sudah di-preload main (fish-<ikan>-<tahap>-<part>),
// layout pivot sama dengan katalog, tinggi badan dikoreksi per tahap.
export const FISH_GROWTH_STAGES = [
  { id: 'anak', label: 'Anak', w: 150, maxH: 118 },
  { id: 'dewasa', label: 'Remaja', w: 190, maxH: 150 },
  { id: 'raja', label: 'Dewasa', w: 238, maxH: 188 },
];
const FISH_STAGE_PARTS = {
  sendok: ['tail', 'fin', 'body'],
  jam: ['tail', 'body', 'fin', 'hand-short', 'hand-long'],
  lampu: ['glow', 'tail', 'fin', 'body'],
  celengan: ['tail', 'fill50', 'body', 'fin'],
  koper: ['tail', 'interior', 'body', 'puller', 'fin'],
};
const FISH_STAGE_ROLE = {
  sendok: ['ekor', 'sirip-renang', 'badan'],
  jam: ['ekor', 'badan', 'sirip-renang', 'jarum', 'jarum'],
  lampu: ['cahaya', 'ekor', 'sirip-renang', 'badan'],
  celengan: ['ekor', 'isi', 'badan', 'sirip-renang'],
  koper: ['ekor', 'interior', 'badan', 'puller', 'sirip-renang'],
};
// Rasio tinggi canvas badan tahap / tahap tengah (BODY_H cast.js).
const FISH_BODY_H_RATIO = {
  sendok: { anak: 424 / 403, dewasa: 1, raja: 464 / 403 },
  jam: { anak: 1001 / 1069, dewasa: 1, raja: 1021 / 1069 },
  lampu: { anak: 464 / 480, dewasa: 1, raja: 476 / 480 },
  celengan: { anak: 385 / 376, dewasa: 1, raja: 370 / 376 },
  koper: { anak: 542 / 552, dewasa: 1, raja: 534 / 552 },
};
export function fishStageEntry(entry, stageId) {
  const suffixes = FISH_STAGE_PARTS[entry.id];
  if (!suffixes || !entry.layout) return entry;
  const ratio = FISH_BODY_H_RATIO[entry.id]?.[stageId] ?? 1;
  const bodyIdx = entry.bodyIndex ?? entry.parts.length - 1;
  const layout = { canvas: entry.layout.canvas, center: entry.layout.center,
    parts: entry.layout.parts.map((lp, i) => {
      const copy = [...lp];
      // badan dikoreksi tinggi tahapnya (fin atas menyatu di badan)
      if (i === bodyIdx || (entry.id === 'celengan' && i === 1)) copy[1] = lp[1] * ratio;
      return copy;
    }) };
  // Ekor Sendok Anak geometri aslinya (605x315 pivot 0,46/0,50, sama
  // dengan cast.js) — geometri dewasa bikin buntut keluar-keluar.
  if (entry.id === 'sendok' && stageId === 'anak') {
    layout.parts[0] = [605, 315, 87, 202, 0.46, 0.5];
  }
  // Lampu sprite utuh original: glow di pusat bulb kap per tahap
  // (sama LAMPU_STAGE cast.js); badan utuh tidak diubah.
  if (entry.id === 'lampu') {
    const ls = { anak: [880, 300], dewasa: [880, 305], raja: [925, 360] }[stageId];
    if (ls) { layout.parts[0][2] = ls[0]; layout.parts[0][3] = ls[1]; }
    // ekor/sirip renang canvas-utuh: pivot per tahap + tinggi tahap
    // (sama LAMPU_STAGE cast.js, preview renang pertama)
    const piv = { anak: [[229, 273], [287, 340]], dewasa: [[261, 277], [253, 353]],
      raja: [[267, 287], [363, 367]] }[stageId];
    if (piv) [1, 2].forEach((i, j) => {
      const h = 480 * ratio;
      layout.parts[i] = [1024, h, piv[j][0], piv[j][1], piv[j][0] / 1024, piv[j][1] / h];
    });
  }
  return { ...entry, layout, stageId,
    parts: FISH_STAGE_ROLE[entry.id].map(r => `fishdex-stage/${r}.webp`),
    textureKeys: suffixes.map(suf => `fish-${entry.id}-${stageId}-${suf}`),
    blinkKey: `fish-${entry.id}-${stageId}-blink` };
}

export const UPGRADE_CATALOG = [
  { id: 'pellet', name: 'Pelet', icon: 'ui-icon-pelet', desc: ['Kenyang +30 · tumbuh +1', 'Kenyang +40 · tumbuh +2', 'Kenyang +50 · tumbuh +3', 'Kenyang +65 · tumbuh +5'] },
  { id: 'senter', name: 'Senter', icon: 'ui-icon-senter', desc: ['1 kerusakan / ketukan', '1,5 kerusakan / ketukan', '2 kerusakan / ketukan', '3 kerusakan / ketukan'] },
  { id: 'capacity', name: 'Kapasitas Pelet', icon: 'ui-icon-kapasitas', desc: ['Maks 5 pelet melayang', 'Maks 8 pelet melayang', 'Maks 12 pelet melayang', 'Maks 16 pelet melayang'] },
  { id: 'filter', name: 'Filter Air', icon: 'ui-icon-filter', desc: ['Jeda lapar normal', 'Jeda lapar +30%', 'Jeda lapar +60%', 'Jeda lapar +100%'] },
];
export const STAGE_NAMES = ['Sendok Pertama', 'Jam Berdentang', 'Angin dan Sedotan', 'Celengan Penuh', 'Koper Berangkat', 'Cakar Mochi'];
const EGG_PRICE = [75, 100, 125, 150, 150, 150];
const KEY_PRICE = [[100, 200, 300], [200, 400, 600], [400, 800, 1200], [800, 1500, 2500], [1500, 3000, 5000], [2500, 5000, 8000]];
const UPGRADE_BASE = { pellet: [100, 250, 500], senter: [150, 350, 700], capacity: [80, 200, 400], filter: [200, 500, 1000] };
const STAGE_FACTOR = [1, 1.5, 2, 3, 4, 5];

export function defaultState() {
  return {
    koin: 100, kerang: 0, stage: 1, resumeStage: 1, unlockedStage: 1,
    fish: FISH_CATALOG.map(f => ({ id: f.id, price: f.price, unlocked: f.unlockStage <= 1 })),
    egg: { price: EGG_PRICE[0], unlocked: false },
    keyPieces: [false, false, false], keyPrice: KEY_PRICE[0][0],
    upgrades: UPGRADE_CATALOG.map(u => ({ id: u.id, level: 0, price: UPGRADE_BASE[u.id][0] })),
    stages: STAGE_NAMES.map((name, i) => ({ n: i + 1, name, status: i === 0 ? 'current' : 'locked', stars: 0 })),
    settings: { music: true, sfx: true },
    fishdex: FISHDEX_CATALOG.map(e => ({ id: e.id, unlocked: e.id === 'sendok' || e.id === 'sapu', isNew: false })),
    result: null, failTip: null,
  };
}

// Harga baseline bila core hanya mengirim level/stage (core tetap sumber kebenaran).
export function baselinePrices(stage = 1) {
  const s = Math.min(6, Math.max(1, stage)) - 1;
  return { egg: EGG_PRICE[s], key: KEY_PRICE[s].slice(),
    upgrades: Object.fromEntries(Object.entries(UPGRADE_BASE).map(([k, v]) => [k, v.map(p => Math.round(p * STAGE_FACTOR[s]))])) };
}

export function preloadUI(scene, opts = {}) {
  const base = opts.base ?? 'assets/';
  const map = opts.map || {};
  for (const [key, path] of Object.entries(UI_ASSETS)) {
    if (!scene.textures.exists(key)) scene.load.image(key, base + (map[key] || path));
  }
  scene.load.on('loaderror', f => { if (String(f.key).startsWith('ui-')) console.warn('[ui] aset gagal muat, pakai fallback:', f.key, f.src); });
}

const fmt = n => Math.round(Number(n) || 0).toLocaleString('id-ID');
const clampStage = s => Math.min(6, Math.max(1, Math.round(s) || 1));

export class OddquariumUI {
  constructor(scene, callbacks = {}, state = {}) {
    this.scene = scene;
    this.cb = callbacks || {};
    this.state = { ...defaultState(), ...state };
    this.layers = {};       // menu | hud | panel | tutorial | toast
    this.panelName = null;
    this.settingsOrigin = 'menu';
    this._tutorialSpec = null;      // langkah tutorial aktif (untuk pause/resume panel)
    this._tutorialSuspended = false;
    this._timers = [];
  }

  // ---------- primitif ----------
  _sound(name) { try { this.cb.onUiSound?.(name); } catch (e) { console.warn('[ui]', e); } }
  _call(name, ...args) { this._sound('click'); try { this.cb[name]?.(...args); } catch (e) { console.warn('[ui]', name, e); } }
  _has(key) { return key && this.scene.textures.exists(key); }
  _txt(x, y, str, size = 24, color = '#ffffff', opts = {}) {
    const t = this.scene.add.text(x, y, str, {
      fontFamily: FONT, fontSize: `${size}px`, fontStyle: opts.weight || '700',
      color, align: opts.align || 'center',
      stroke: opts.stroke ?? '#5b3a1e', strokeThickness: opts.strokeThickness ?? (size >= 20 ? 4 : 0),
      wordWrap: opts.wrap ? { width: opts.wrap } : undefined,
      lineSpacing: opts.lineSpacing ?? 4,
    }).setOrigin(opts.ox ?? 0.5, opts.oy ?? 0.5);
    // Auto-fit: teks (harga dll) tidak boleh keluar batas slot/kotaknya.
    if (opts.maxW && t.width > opts.maxW) t.setScale(opts.maxW / t.width);
    return t;
  }
  // Gambar aset; bila tekstur hilang gambar rounded-rect seukuran (UI tak pernah blank).
  _img(x, y, key, w, h, opts = {}) {
    if (this._has(key)) {
      const im = this.scene.add.image(x, y, key);
      if (w) im.setDisplaySize(w, h ?? w * im.height / im.width);
      if (opts.tint) im.setTint(opts.tint);
      if (opts.alpha != null) im.setAlpha(opts.alpha);
      if (opts.flipX) im.setFlipX(true);
      return im;
    }
    const g = this.scene.add.graphics();
    g.fillStyle(opts.fallback ?? 0x2e7ea6, opts.alpha ?? 1);
    g.fillRoundedRect(x - w / 2, y - (h ?? w) / 2, w, h ?? w, Math.min(18, w / 4));
    g.lineStyle(3, 0xffffff, 0.55); g.strokeRoundedRect(x - w / 2, y - (h ?? w) / 2, w, h ?? w, Math.min(18, w / 4));
    return g;
  }
  _pill(x, y, w, h, fill = 0x0b4a63, alpha = 0.92) {
    const g = this.scene.add.graphics();
    g.fillStyle(fill, alpha); g.fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    g.lineStyle(2, 0x7fd4e8, 0.7); g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    return g;
  }
  // Tombol gambar (label sudah baked di aset) atau pill+teks. Area tap >= 48px.
  _button(parent, x, y, w, h, { key, pressKey, label, labelSize = 26, labelColor = '#ffffff',
      fill = 0x12809f, tint, alpha = 1, disabled = false, labelX = 0, onTap } = {}) {
    const c = this.scene.add.container(x, y);
    const bg = key ? this._img(0, 0, key, w, h, { tint, alpha }) : this._pill(0, 0, w, h, fill, alpha);
    c.add(bg);
    if (label) c.add(this._txt(labelX, 0, label, labelSize, labelColor, { strokeThickness: 4, maxW: w - 18 }));
    c.setSize(Math.max(w, 52), Math.max(h, 52));
    c.setInteractive({ useHandCursor: !disabled });
    if (!disabled) {
      c.on('pointerdown', () => {
        if (pressKey && this._has(pressKey) && bg.setTexture) bg.setTexture(pressKey).setDisplaySize(w, h);
        else this.scene.tweens.add({ targets: c, scale: 0.95, duration: 60, yoyo: true });
      });
      c.on('pointerup', () => {
        if (pressKey && this._has(key) && bg.setTexture) bg.setTexture(key).setDisplaySize(w, h);
        onTap?.();
      });
      c.on('pointerout', () => { if (pressKey && this._has(key) && bg.setTexture) bg.setTexture(key).setDisplaySize(w, h); });
    }
    parent.add(c);
    return c;
  }
  _layer(name, depth) {
    this._killLayer(name);
    const c = this.scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
    this.layers[name] = c;
    return c;
  }
  _killLayer(name) {
    const c = this.layers[name];
    if (c) { this.scene.tweens.killTweensOf(c.list); c.destroy(); delete this.layers[name]; }
    if (name === 'panel') this.panelName = null;
  }
  _dim(parent, alpha = 0.55) {
    const r = this.scene.add.rectangle(UI_W / 2, UI_H / 2, UI_W, UI_H, 0x04202e, alpha)
      .setInteractive(); // telan tap: air di belakang panel tidak ikut kena
    parent.add(r);
    return r;
  }
  _popIn(c) {
    const y0 = c.y; c.y = y0 + 14;
    this.scene.tweens.add({ targets: c, y: y0, duration: 180, ease: 'Quad.easeOut' });
  }
  // Aktor idle dari part canvas-utuh. Fishdex: renang terlihat di tempat,
  // arah hadap tetap, wag ekor besar/sirip + blink. Badan ANTI GOYANG
  // (Kenichi: animasi ikan good tapi badan begoyang): tanpa sway/tilt/
  // drift/squash badan, bob badan nyaris nol — yang bergerak ekor/sirip.
  _actor(entry, x, y, w, { locked = false, phase = 0, maxH = 999, swim = 0, still = false } = {}) {
    const c = this.scene.add.container(x, y);
    const rig = this.scene.add.container(0, 0); c.add(rig);
    const fit = (key) => { // muat dalam kotak w x maxH, proporsi utuh
      const t = this.scene.textures.get(key)?.getSourceImage();
      if (!t) return [w, w];
      const sc = Math.min(w / t.width, maxH / t.height);
      return [t.width * sc, t.height * sc];
    };
    if (locked || !entry) {
      const [fw, fh] = this._has(`ui-siluet-${entry?.id}`) ? fit(`ui-siluet-${entry.id}`) : [w, w];
      rig.add(this._img(0, 0, `ui-siluet-${entry?.id}`, fw, fh, { alpha: 0.9 }));
    } else if (entry.single) {
      const [fw, fh] = this._has(entry.single) ? fit(entry.single) : [w, w];
      rig.add(this._img(0, 0, entry.single, fw, fh));
    } else {
      let body = null;
      const lay = entry.layout;
      const layScale = lay ? Math.min(w / lay.canvas[0], maxH / lay.canvas[1]) : 0;
      entry.parts.forEach((_, i) => {
        const key = entry.textureKeys?.[i] || `ui-part-${entry.id}-${i}`;
        if (!this._has(key)) return;
        const im = this.scene.add.image(0, 0, key);
        const lp = lay?.parts[i];
        if (lp) { // proporsi terkunci: posisi+ukuran relatif canvas master
          im.setOrigin(lp[4], lp[5])
            .setPosition((lp[2] - lay.center[0]) * layScale, (lp[3] - lay.center[1]) * layScale)
            .setDisplaySize(lp[0] * layScale, lp[1] * layScale)
            .setAngle(lp[6] || 0).setAlpha(lp[7] ?? 1);
        } else {
          const [fw, fh] = fit(key); im.setDisplaySize(fw, fh);
        }
        rig.add(im);
        const partPath = entry.parts[i] || '';
        if (swim && /ekor/.test(partPath)) {
          // Wag dua arah penuh (bukan goyang searah): -16°..+16° cepat +
          // foreshorten scaleX (ekor memendek 26% di ujung sapuan kiri/
          // kanan, memanjang lagi saat lewat tengah) — part sama tanpa
          // sprite baru, semua ikan/helper/monster (Kenichi 2026-12-28).
          const a0 = im.angle; im.setAngle(a0 - 16);
          this.scene.tweens.add({ targets: im, angle: a0 + 16, duration: 360, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: phase * 90 });
          const sx0 = im.scaleX; im.setScale(sx0 * 0.74, im.scaleY);
          this.scene.tweens.add({ targets: im, scaleX: sx0, duration: 180, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: phase * 90 });
        } else if (swim && /sirip-renang/.test(partPath)) {
          const a0 = im.angle; im.setAngle(a0 + 14);
          this.scene.tweens.add({ targets: im, angle: a0 - 22, duration: 320, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: phase * 70 });
        } else if (swim && /helper-.*sirip-punggung/.test(partPath)) {
          // Sirip punggung helper Sapu/Bel part asli terpisah, tetap
          // goyang +-8. Fin atas ikan menyatu di badan utuh, diam
          // (revert Kenichi 2026-12-29).
          const amp = 8;
          const a0 = im.angle; im.setAngle(a0 - amp);
          this.scene.tweens.add({ targets: im, angle: a0 + amp, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: phase * 80 });
        } else if (swim && /bilah-(atas|bawah)/.test(partPath)) {
          // Gunting: dua bilah cekrek berlawanan arah.
          const a0 = im.angle, dir = /atas/.test(partPath) ? 1 : -1;
          im.setAngle(a0 - 7 * dir);
          this.scene.tweens.add({ targets: im, angle: a0 + 7 * dir, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: phase * 60 });
        } else if (/helper-kipas\/bilah/.test(partPath)) {
          // Bilah maksimal di dalam cage: bungkus container miring+squeeze
          // elips cage (540x406), bilah persegi berputar di dalamnya.
          const wrap = this.scene.add.container(im.x, im.y).setAngle(27.5).setScale(1, 406 / 540);
          rig.addAt(wrap, rig.getIndex(im)); rig.remove(im);
          im.setPosition(0, 0); wrap.add(im);
          if (swim) this.scene.tweens.add({ targets: im, angle: im.angle + 360, duration: 900, repeat: -1, ease: 'Linear' });
        } else if (swim && /cahaya/.test(partPath)) {
          const sx = im.scaleX, sy = im.scaleY, al = im.alpha;
          this.scene.tweens.add({ targets: im, scaleX: sx * 1.22, scaleY: sy * 1.22, alpha: Math.min(1, al + 0.35), duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        } else if (swim && /jarum/.test(partPath)) {
          const a0 = im.angle; im.setAngle(a0 - 9);
          this.scene.tweens.add({ targets: im, angle: a0 + 9, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: phase * 50 });
        }
        if (i === (entry.bodyIndex ?? entry.parts.length - 1)) body = im;
      });
      if (!rig.list.length) { const [fw, fh] = fit(`ui-siluet-${entry.id}`); rig.add(this._img(0, 0, `ui-siluet-${entry.id}`, fw, fh)); }
      const blinkKey = entry.blinkKey || `ui-part-${entry.id}-blink`;
      if (body && this._has(blinkKey)) {
        const openKey = body.texture.key, bw = body.displayWidth, bh = body.displayHeight;
        const bAngle = body.angle, bAlpha = body.alpha;
        const blink = () => {
          if (!body.active) return;
          body.setTexture(blinkKey).setDisplaySize(bw, bh).setAngle(bAngle).setAlpha(bAlpha);
          this.scene.time.delayedCall(140, () => { if (body.active) body.setTexture(openKey).setDisplaySize(bw, bh).setAngle(bAngle).setAlpha(bAlpha); });
          this._timers.push(this.scene.time.delayedCall(2200 + Math.random() * 2600, blink));
        };
        this._timers.push(this.scene.time.delayedCall(1200 + phase * 700 + Math.random() * 1800, blink));
      }
    }
    // Fishdex (swim): bob badan nyaris nol (±1,5px napas pelan saja).
    // still (slot shop HUD): DIAM total — HUD di-rebuild tiap koin
    // berubah, tween drift/bob yang restart bikin slot goyang tiap
    // koin diambil (Kenichi 2026-12-29).
    const bob = swim ? 1.5 : 5 + (phase % 3);
    if (swim) c.setY(y + bob);
    if (!still) this.scene.tweens.add({ targets: c, y: y - bob, duration: swim ? 1600 : 1500 + phase * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: phase * 150 });
    if (still) {
      // diam: tanpa bob, tanpa drift, tanpa tilt
    } else if (swim) {
      // Renang TERLIHAT di tempat, badan ANTI GOYANG (Kenichi): arah hadap
      // tetap, TANPA balik arah, TANPA drift x, TANPA tilt rig, TANPA
      // squash badan. Gerak renang murni dari wag ekor ±16°, paddle sirip
      // renang + karakter (bilah/cahaya/jarum) di atas.
    } else {
      this.scene.tweens.add({ targets: c, x: x + 7, angle: 2, duration: 1900 + phase * 210, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: phase * 130 });
    }
    return c;
  }
  setState(partial = {}) { this.state = { ...this.state, ...partial }; return this.state; }
  isPanelOpen() { return !!this.layers.panel; }
  destroy() {
    this._timers.forEach(t => t?.remove?.(false)); this._timers = [];
    Object.keys(this.layers).forEach(n => this._killLayer(n));
  }

  // ---------- MENU UTAMA ----------
  showMenu(state = {}) {
    this.setState(state);
    this._killLayer('hud'); this._killLayer('panel'); this._killLayer('tutorial');
    const s = this.state, L = this._layer('menu', DEPTH.menu);
    L.add(this._img(UI_W / 2, UI_H / 2, 'ui-bg-menu', UI_W, UI_H, { fallback: 0x2a7ea6 }));
    // Mochi tidur di tengah-kiri menu, di atas sofa, di alas cushion donut
    // teal sewarna sofa background. Tanpa overlay kaca persegi (kotak
    // transparan lama dihapus; alpha sprite Mochi & cushion bersih).
    const mochiX = 335, cushionFloorY = 545; // pusat area hijau; lantai cushion
    const shadow = this.scene.add.graphics(); // bayangan kontak lembut di karpet
    shadow.fillStyle(0x14425e, 0.22); shadow.fillEllipse(mochiX, 646, 440, 52);
    L.add(shadow);
    L.add(this._img(mochiX, 528, 'ui-mochi-cushion', 472, undefined));
    const mochi = this._img(mochiX, 406, 'ui-mochi-tidur', 420, undefined);
    L.add(mochi);
    const breathe = this.scene.tweens.add({ targets: mochi, scaleY: mochi.scaleY * 1.025, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const bubble = this.scene.add.container(mochiX, 205).setAlpha(0);
    bubble.add(this._img(0, 0, 'ui-tut-balon-bawah', 330, 128, { fallback: 0xfff6e0 }));
    const bubbleTxt = this._txt(0, -12, '', 21, '#5b3a1e', { strokeThickness: 0, wrap: 290 });
    bubble.add(bubbleTxt); L.add(bubble);
    let mochiAwake = false;
    // pixelPerfect: area tap mengikuti badan Mochi, bukan kotak sprite.
    mochi.setInteractive({ useHandCursor: true, pixelPerfect: true, alphaTolerance: 30 });
    mochi.on('pointerup', () => {
      const pose = mochiAwake ? 'senang' : 'kaget';
      mochiAwake = true;
      if (this._has(`ui-mochi-${pose}`)) {
        breathe.stop();
        mochi.setTexture(`ui-mochi-${pose}`);
        const poseH = 330 * mochi.height / mochi.width;
        // Pose bangun duduk di cushion yang sama: alas pose = lantai cushion.
        mochi.setDisplaySize(330, poseH).setPosition(mochiX, cushionFloorY - poseH / 2);
        bubble.setPosition(548, 302); // ruang kosong tengah: tak nabrak judul/tombol
        L.bringToTop(bubble);
      }
      bubbleTxt.setText(pose === 'kaget' ? 'Miaw?! Eh… kamu lagi. Ketuk Adventure yuk!' : 'Purr… tank-nya aman sama aku. 🐾');
      this.scene.tweens.killTweensOf(bubble);
      this.scene.tweens.add({ targets: bubble, alpha: 1, duration: 160 });
      this.scene.tweens.add({ targets: bubble, alpha: 0, delay: 2600, duration: 400 });
      this._call('onMochiTap', pose);
    });
    L.add(this._img(430, 104, 'ui-title', 640, undefined));
    // Saldo Kerang permanen
    const kerang = this.scene.add.container(1132, 52);
    kerang.add(this._img(0, 0, 'ui-box-kerang', 232, 72));
    const kPatchM = this.scene.add.graphics();
    kPatchM.fillStyle(0xf9eed6, 1); kPatchM.fillRoundedRect(-112, -28, 84, 56, 10);
    kerang.add(kPatchM);
    kerang.add(this._img(-70, 6, 'ui-icon-kerang', 104, 104));
    kerang.add(this._txt(28, 0, fmt(s.kerang), 30, '#5b3a1e', { stroke: '#fff6e0', strokeThickness: 3, maxW: 130 }));
    L.add(kerang);
    // Kolom tombol kanan
    const bx = 938, bw = 392, bh = 84;
    this._button(L, bx, 238, bw, bh, { key: 'ui-btn-adventure', pressKey: 'ui-btn-adventure-press',
      onTap: () => this._call('onAdventure') });
    L.add(this._txt(bx, 292, `Lanjut Stage ${clampStage(s.resumeStage)} · ${STAGE_NAMES[clampStage(s.resumeStage) - 1]}`, 19, '#eaf9ff', { stroke: '#0b4a63', strokeThickness: 4 }));
    this._button(L, bx, 344, 300, 56, { label: '🗺  Pilih Stage', labelSize: 24, fill: 0x0b6e8c,
      onTap: () => { this._sound('panel_open'); this.showStageSelect(); } });
    // Peliharaan terkunci / segera (Adventure dulu)
    const pel = this._button(L, bx, 446, bw, bh, { key: 'ui-btn-peliharaan', tint: 0x9aa7ad, alpha: 0.92,
      onTap: () => { this._sound('error'); this.toast('Mode Peliharaan segera hadir! Selesaikan Adventure dulu ya 🐠'); this.cb.onPeliharaanLocked?.(); } });
    pel.add(this._img(-bw / 2 + 44, 0, 'ui-gembok', 52, 52));
    const badge = this.scene.add.container(bw / 2 - 62, -bh / 2 + 6);
    badge.add(this._pill(0, 0, 118, 36, 0xb3541e, 1));
    badge.add(this._txt(0, 0, 'SEGERA', 19, '#fff6e0', { strokeThickness: 3 }));
    pel.add(badge);
    this._button(L, bx - 102, 552, 188, 76, { key: 'ui-btn-fishdex', pressKey: 'ui-btn-fishdex-press',
      onTap: () => { this.cb.onFishdex?.(); this.showFishdex(); } });
    this._button(L, bx + 102, 552, 188, 76, { key: 'ui-btn-pengaturan', pressKey: 'ui-btn-pengaturan-press',
      onTap: () => { this.cb.onSettings?.(); this.showSettings('menu'); } });
    L.add(this._txt(1252, 696, `v${UI_VERSION}`, 17, '#eaf9ff', { ox: 1, stroke: '#0b4a63', strokeThickness: 3 }));
    this._popIn(L);
    return this;
  }
  hideMenu() { this._killLayer('menu'); }

  // ---------- HUD B: shop bar atas ----------
  showHud(state = {}) { this.setState(state); this._killLayer('menu'); this._buildHud(); return this; }
  updateHud(partial = {}) {
    this.setState(partial);
    if (this.layers.hud) this._buildHud();
    if (this.panelName === 'upgrade') this.showUpgrade();
    return this;
  }
  hideHud() { this._killLayer('hud'); }
  // Boss Mochi: HUD naik keluar layar, turun lagi sesudahnya.
  setHudRaised(up) {
    this.hudRaised = !!up;
    const L = this.layers.hud;
    if (L) this.scene.tweens.add({ targets: L, y: up ? -150 : 0, duration: 420, ease: 'Sine.easeInOut' });
    return this;
  }
  _shopSlot(L, x, y, { icon, entry, label, price, locked, lockLabel, affordable, onTap, keyPieces }) {
    const c = this.scene.add.container(x, y);
    // Semua slot HUD: latar slot KOSONG saja. ui-slot-locked sudah ada
    // gambar ikan "?" baked di dalamnya, jadi siluet ikan belum kebuka
    // / kunci / telur terkunci menimpa gambar "?" itu (Kenichi
    // 2026-12-29, semua stage). Terkunci cukup gembok di pojok.
    c.add(this._img(0, 0, 'ui-slot', 78, 102));
    if (entry) c.add(this._actor(entry, 0, -16, locked ? 56 : 62,
      { locked, maxH: locked ? 46 : 54, still: true }));
    else if (keyPieces) {
      // Kunci hanya muncul bagian yang SUDAH dibeli (Kenichi 2026-12-29):
      // beli 1 -> kepala saja, beli 2 -> kepala+batang, beli 3 -> utuh.
      // Potongan berikutnya TIDAK ditampilkan. Tiap potongan satu canvas
      // 512x256 yang sama, jadi cukup ditumpuk pada posisi/ukuran sama.
      ['kepala', 'batang', 'gigi'].forEach((part, i) => {
        if (keyPieces[i]) c.add(this._img(0, -16, `ui-key-${part}`, 68, 34));
      });
    }
    else if (icon) c.add(this._img(0, -16, icon, 52, 52, locked ? { tint: 0x8a9aa2 } : {}));
    if (locked) {
      c.add(this._img(24, -40, 'ui-gembok', 30, 30)); // tanpa tulisan Stage (Kenichi)
    } else {
      // Teks harga dinaikkan sampai batas atas pill slot (Kenichi): pill baked
      // di aset slot ada di y relatif ~19..43 (pusat ~31), teks y=29.
      c.add(this._txt(0, 29, `🪙${fmt(price)}`, 18, affordable ? '#ffffff' : '#ffb3a0', { strokeThickness: 4, maxW: 62 }));
      if (!affordable) c.setAlpha(0.72);
    }
    // label bawah slot dihapus (Kenichi: elemen hijau bawah HUD)
    if (keyPieces) { // progres 3 potongan: pip emas = sudah dibeli
      c.add(this._pill(0, 64, 78, 30, 0xfff3da, 0.95));
      keyPieces.forEach((owned, i) => {
        const dot = this.scene.add.graphics();
        dot.fillStyle(owned ? 0xe8a812 : 0xd8c9ae, 1);
        dot.fillCircle(-24 + i * 24, 64, 10);
        dot.lineStyle(2, 0x8a5a33, 1); dot.strokeCircle(-24 + i * 24, 64, 10);
        c.add(dot);
        if (owned) c.add(this._txt(-24 + i * 24, 64, '✓', 15, '#ffffff', { strokeThickness: 2 }));
      });
    }
    c.setSize(82, 108).setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => this.scene.tweens.add({ targets: c, scale: 0.93, duration: 60, yoyo: true }));
    c.on('pointerup', () => {
      if (locked) { this._sound('error'); this.toast(lockLabel ? `Terbuka di ${lockLabel} ya!` : 'Masih terkunci 🔒'); return; }
      if (!affordable) { this._sound('error'); this.toast('Koin belum cukup 🪙'); return; }
      this._sound('buy'); onTap?.();
    });
    L.add(c);
    return c;
  }
  _buildHud() {
    const s = this.state, L = this._layer('hud', DEPTH.hud);
    if (this.hudRaised) L.y = -150; // tetap naik selama boss (rebuild HUD)
    L.add(this._img(UI_W / 2, 54, 'ui-hud-bar', UI_W, 108, { fallback: 0x8a5a33 }));
    // Kiri: Menu (pause) + Upgrade
    this._button(L, 66, 38, 116, 52, { key: 'ui-btn-menu', pressKey: 'ui-btn-menu-press',
      onTap: () => { this.cb.onPause?.(); this.showPause(); } });
    const up = this._button(L, 66, 86, 116, 40, { label: 'Upgrade', labelSize: 19, labelX: 13, fill: 0x12809f,
      onTap: () => { this.cb.onOpenUpgrade?.(); this.showUpgrade(); } });
    up.add(this._img(-45, 0, 'ui-icon-upgrade', 24, 24)); // panah di depan tulisan
    // Tengah: shop = Telur Acak + 5 ikan + potongan kunci berikutnya
    const fishState = Object.fromEntries((s.fish || []).map(f => [f.id, f]));
    const slots = [];
    slots.push({ icon: 'ui-egg-mystery', label: 'Telur Acak', price: s.egg?.price ?? EGG_PRICE[clampStage(s.stage) - 1],
      locked: !(s.egg?.unlocked ?? clampStage(s.stage) >= 2), lockLabel: 'Stage 2',
      onTap: () => this._call('onBuyEgg') });
    for (const f of FISH_CATALOG) {
      const fs = fishState[f.id] || {};
      slots.push({ entry: f, label: f.name.replace('Ikan ', ''), price: fs.price ?? f.price,
        locked: !(fs.unlocked ?? f.unlockStage <= clampStage(s.unlockedStage ?? s.stage)),
        lockLabel: `Stage ${f.unlockStage}`, onTap: () => this._call('onBuyFish', f.id) });
    }
    const pieces = s.keyPieces || [false, false, false];
    const nextPiece = pieces.findIndex(p => !p);
    slots.push({ label: 'Kunci Emas', keyPieces: pieces, price: s.keyPrice ?? KEY_PRICE[clampStage(s.stage) - 1][Math.max(0, nextPiece)],
      locked: nextPiece < 0, lockLabel: 'Lengkap!',
      onTap: () => this._call('onBuyKeyPiece', nextPiece) });
    const slotW = 88, x0 = 640 - (slots.length * slotW) / 2 + slotW / 2;
    slots.forEach((sl, i) => this._shopSlot(L, x0 + i * slotW, 56, { ...sl, affordable: (s.koin ?? 0) >= (sl.price ?? 0) }));
    // Kanan: Koin + Kerang
    const koin = this.scene.add.container(1128, 34);
    koin.add(this._img(0, 0, 'ui-box-koin', 252, 56));
    koin.add(this._txt(34, 0, fmt(s.koin), 28, '#ffffff', { stroke: '#3d6b1e', strokeThickness: 4, maxW: 150 }));
    L.add(koin);
    const kerang = this.scene.add.container(1128, 84);
    kerang.add(this._img(0, 0, 'ui-box-kerang-hud', 252, 44));
    // Logo Kerang diperbesar jelas (ikon baked di aset kekecilan): tutup + overlay besar.
    const kPatch = this.scene.add.graphics();
    kPatch.fillStyle(0xf9eed6, 1); kPatch.fillRoundedRect(-122, -17, 62, 34, 8);
    kerang.add(kPatch);
    kerang.add(this._img(-91, 3, 'ui-icon-kerang', 74, 74));
    kerang.add(this._txt(34, 0, fmt(s.kerang), 23, '#5b3a1e', { stroke: '#fff6e0', strokeThickness: 3, maxW: 150 }));
    L.add(kerang);
    // Chip stage + target (selalu terlihat, tidak menutup tank)
    const chip = this.scene.add.container(118, 692);
    chip.add(this._pill(0, 0, 220, 38, 0x04202e, 0.78));
    chip.add(this._txt(0, 0, `Stage ${clampStage(s.stage)} · ${s.stageName || STAGE_NAMES[clampStage(s.stage) - 1]}`, 17, '#eaf9ff', { strokeThickness: 0 }));
    L.add(chip);
  }

  // ---------- PANEL umum ----------
  _panel(name, { frame, w, h, title, titleColor = '#ffffff', closable = true, onClose } = {}) {
    this._suspendTutorial(); // bubble tidak boleh menutupi panel (mis. Keluar ke Menu)
    const L = this._layer('panel', DEPTH.panel);
    this.panelName = name;
    this._dim(L);
    const box = this.scene.add.container(UI_W / 2, UI_H / 2);
    box.add(this._img(0, 0, frame, w, h, { fallback: 0xfff3da }));
    if (title) {
      const t = this.scene.add.container(0, -h / 2 + 6);
      t.add(this._pill(0, 0, Math.max(220, title.length * 19), 52, 0x12809f, 1));
      t.add(this._txt(0, 0, title, 30, titleColor, { strokeThickness: 4 }));
      box.add(t);
    }
    if (closable) {
      this._button(box, w / 2 - 30, -h / 2 + 30, 54, 54, { key: 'ui-btn-close', label: this._has('ui-btn-close') ? null : '✕',
        onTap: () => { this._sound('panel_close'); if (onClose) onClose(); else this.closePanel(); } });
    }
    L.add(box);
    this._popIn(box);
    this._sound('panel_open');
    return box;
  }
  closePanel() { this._killLayer('panel'); this._resumeTutorial(); return this; }

  showUpgrade(state = {}) {
    this.setState(state);
    const s = this.state;
    const box = this._panel('upgrade', { frame: 'ui-panel-upgrade', w: 860, h: 600, title: 'Upgrade' });
    box.add(this._txt(-392, -238, 'Upgrade hanya berlaku di stage ini · pelet tetap gratis', 19, '#7a5a38', { ox: 0, strokeThickness: 0 }));
    const koinPill = this.scene.add.container(330, -238);
    koinPill.add(this._pill(0, 0, 150, 40, 0x3d6b1e, 1));
    koinPill.add(this._txt(0, 0, `🪙 ${fmt(s.koin)}`, 21, '#ffffff', { strokeThickness: 3 }));
    box.add(koinPill);
    const upState = Object.fromEntries((s.upgrades || []).map(u => [u.id, u]));
    UPGRADE_CATALOG.forEach((u, i) => {
      const us = upState[u.id] || { level: 0 };
      const level = Math.min(3, us.level || 0);
      const price = level >= 3 ? null : (us.price ?? baselinePrices(s.stage).upgrades[u.id][level]);
      const y = -158 + i * 108;
      const row = this.scene.add.container(0, y);
      const bg = this.scene.add.graphics();
      bg.fillStyle(0xffffff, 0.55); bg.fillRoundedRect(-392, -48, 784, 96, 18);
      bg.lineStyle(2, 0xd8b98a, 0.9); bg.strokeRoundedRect(-392, -48, 784, 96, 18);
      row.add(bg);
      row.add(this._img(-332, 0, u.icon, 72, 72));
      row.add(this._txt(-282, -20, `${u.name}  ·  Lv ${level}`, 25, '#4a2f18', { ox: 0, strokeThickness: 0 }));
      row.add(this._txt(-282, 16, level >= 3 ? u.desc[3] : `${u.desc[level]}  →  ${u.desc[level + 1]}`, 19, '#7a5a38', { ox: 0, strokeThickness: 0 }));
      for (let p = 0; p < 3; p++) {
        const dot = this.scene.add.graphics();
        dot.fillStyle(p < level ? 0x12809f : 0xbfae8e, 1); dot.fillCircle(118 + p * 30, 0, 10);
        row.add(dot);
      }
      if (price == null) {
        const max = this.scene.add.container(300, 0);
        max.add(this._pill(0, 0, 138, 52, 0xb8860b, 1));
        max.add(this._txt(0, 0, 'MAX', 24, '#fff6e0', { strokeThickness: 3 }));
        row.add(max);
      } else {
        const afford = (s.koin ?? 0) >= price;
        this._button(row, 300, 0, 138, 52, { label: `🪙 ${fmt(price)}`, labelSize: 22,
          fill: afford ? 0x3d8b2e : 0x9aa7ad, alpha: afford ? 1 : 0.8,
          onTap: () => {
            if (!afford) { this._sound('error'); this.toast('Koin belum cukup untuk upgrade ini 🪙'); return; }
            this._sound('buy'); this.cb.onBuyUpgrade?.(u.id);
          } });
      }
      box.add(row);
    });
    return this;
  }

  showPause(state = {}) {
    this.setState(state);
    const box = this._panel('pause', { frame: 'ui-panel-pause', w: 470, h: 590, title: 'Istirahat Dulu',
      onClose: () => { this.closePanel(); this.cb.onResume?.(); } });
    box.add(this._txt(0, -228, 'Permainan dijeda. Ikan-ikanmu\nmenunggu dengan sabar.', 20, '#7a5a38', { strokeThickness: 0 }));
    const bw = 330, bh = 62;
    this._button(box, 0, -140, bw, bh, { label: '▶  Lanjut Main', fill: 0x12809f,
      onTap: () => { this.closePanel(); this.cb.onResume?.(); } });
    this._button(box, 0, -62, bw, bh, { label: '⬆  Upgrade', fill: 0x2e9e6b,
      onTap: () => { this.cb.onOpenUpgrade?.(); this.showUpgrade(); } });
    this._button(box, 0, 16, bw, bh, { label: '↻  Ulang Stage', fill: 0x5b8fb9,
      onTap: () => { this.closePanel(); this.cb.onRestartStage?.(); } });
    this._button(box, 0, 94, bw, bh, { label: '⚙  Pengaturan', fill: 0x8a6bb9,
      onTap: () => this.showSettings('pause') });
    this._button(box, 0, 172, bw, bh, { label: '🏠  Keluar ke Menu', fill: 0xb3541e,
      onTap: () => this._confirmQuit() });
    box.add(this._txt(0, 238, 'Progres tersimpan — lanjut persis dari sini.', 17, '#9a7a52', { strokeThickness: 0 }));
    return this;
  }
  _confirmQuit() {
    const box = this._panel('confirm-quit', { frame: 'ui-panel-umum', w: 620, h: 380, title: 'Keluar ke Menu?' });
    box.add(this._txt(0, -60, 'Progres stage tersimpan persis —\nlanjut kapan saja lewat Adventure.', 22, '#5b3a1e', { strokeThickness: 0 }));
    this._button(box, -140, 70, 240, 64, { label: 'Ya, Keluar', fill: 0xb3541e,
      onTap: () => { this.closePanel(); this.cb.onQuitToMenu?.(); } });
    this._button(box, 140, 70, 240, 64, { label: 'Batal', fill: 0x12809f, onTap: () => this.showPause() });
  }

  showSettings(origin = 'menu', state = {}) {
    this.setState(state);
    this.settingsOrigin = origin;
    const back = () => origin === 'pause' ? this.showPause() : this.closePanel();
    const box = this._panel('settings', { frame: 'ui-panel-pengaturan', w: 640, h: 540, title: null, onClose: back });
    const s = this.state.settings || { music: true, sfx: true };
    const row = (y, label, icon, on, toggle) => {
      box.add(this._txt(-190, y, `${icon}  ${label}`, 27, '#4a2f18', { ox: 0, strokeThickness: 0 }));
      const btn = this._button(box, 170, y, 132, 60, { key: on ? 'ui-toggle-on' : 'ui-toggle-off',
        label: this._has('ui-toggle-on') ? null : (on ? 'ON' : 'OFF'), onTap: toggle });
      return btn;
    };
    row(-110, 'Musik', '🎵', !!s.music, () => {
      this.state.settings.music = !this.state.settings.music;
      this.cb.onToggleMusic?.(this.state.settings.music); this.showSettings(origin);
    });
    row(-10, 'Efek Suara (SFX)', '🔊', !!s.sfx, () => {
      this.state.settings.sfx = !this.state.settings.sfx;
      this.cb.onToggleSfx?.(this.state.settings.sfx); this.showSettings(origin);
    });
    this._button(box, 0, 110, 340, 62, { label: '⛶  Fullscreen', fill: 0x12809f,
      onTap: () => {
        if (this.cb.onFullscreen) this.cb.onFullscreen();
        else if (this.scene.scale.isFullscreen) this.scene.scale.stopFullscreen();
        else this.scene.scale.startFullscreen();
      } });
    this._button(box, 0, 196, 240, 58, { label: 'Kembali', fill: 0x5b8fb9, onTap: back });
    return this;
  }

  showStageSelect(state = {}) {
    this.setState(state);
    const s = this.state;
    const stages = s.stages?.length ? s.stages : defaultState().stages;
    const box = this._panel('stage-select', { frame: 'ui-panel-stage', w: 1020, h: 640, title: 'Pilih Stage' });
    box.add(this._txt(0, -262, 'Level 1 — Akuarium Rumah · kumpulkan 3 potongan Anak Kunci Emas tiap stage', 19, '#7a5a38', { strokeThickness: 0 }));
    stages.slice(0, 6).forEach((st, i) => {
      const n = st.n ?? i + 1;
      const locked = st.status === 'locked' || n > (s.unlockedStage ?? 1);
      const x = -330 + (i % 3) * 330, y = -128 + Math.floor(i / 3) * 252;
      const card = this.scene.add.container(x, y);
      const bg = this.scene.add.graphics();
      bg.fillStyle(locked ? 0xcfd8dc : 0xffffff, 0.75); bg.fillRoundedRect(-150, -112, 300, 224, 18);
      bg.lineStyle(st.status === 'current' ? 5 : 2, st.status === 'current' ? 0x2e9e6b : 0xd8b98a, 1);
      bg.strokeRoundedRect(-150, -112, 300, 224, 18);
      card.add(bg);
      card.add(this._img(0, -48, `ui-bg-stage${n}`, 272, 112, locked ? { tint: 0x5a6b73 } : {}));
      if (locked) card.add(this._img(0, -48, 'ui-gembok', 56, 56));
      card.add(this._txt(0, 28, `Stage ${n} · ${st.name || STAGE_NAMES[n - 1]}`, 20, '#4a2f18', { strokeThickness: 0 }));
      const statusTxt = locked ? 'Terkunci' : st.status === 'current' ? '▶ Lanjutkan' : st.status === 'done' ? 'Main Lagi' : 'Terbuka';
      card.add(this._txt(0, 58, statusTxt, 18, locked ? '#8a9aa2' : '#12809f', { strokeThickness: 0 }));
      for (let b = 0; b < 3; b++) card.add(this._img(-34 + b * 34, 88, b < (st.stars || 0) ? 'ui-bintang' : 'ui-bintang-kosong', 28, 28));
      card.setSize(300, 224).setInteractive({ useHandCursor: true });
      card.on('pointerup', () => {
        if (locked) { this._sound('error'); this.toast('Selesaikan stage sebelumnya untuk membuka stage ini 🔒'); return; }
        this._sound('select'); this.closePanel(); this.cb.onStageSelect?.(n);
      });
      box.add(card);
    });
    return this;
  }

  showStageComplete(state = {}) {
    this.setState(state);
    const r = this.state.result || {};
    const box = this._panel('stage-complete', { frame: 'ui-panel-selesai', w: 820, h: 620,
      title: `Stage ${clampStage(this.state.stage)} Selesai!`, closable: false });
    box.add(this._img(-240, -140, 'ui-mochi-senang', 250, undefined));
    box.add(this._img(-240, 60, 'ui-key-utuh', 250, undefined));
    box.add(this._txt(-240, 150, 'Anak Kunci Emas lengkap!', 20, '#7a5a38', { strokeThickness: 0 }));
    const rows = [
      ['Waktu Bermain', r.time ?? '—'], ['Koin Terkumpul', `🪙 ${fmt(r.koin)}`],
      ['Ikan Dimiliki', r.fish ?? '—'], ['Ikan Jadi Dewasa', r.raja ?? '—'],
      ['Musuh Diusir', r.monster ?? '—'],
      ['Kerang Didapat', `🐚 +${fmt(r.kerang)}${r.bonusKerang ? ` (+${fmt(r.bonusKerang)} cepat)` : ''}`],
    ];
    rows.forEach(([k, v], i) => {
      const y = -190 + i * 52;
      box.add(this._txt(30, y, k, 21, '#7a5a38', { ox: 0, strokeThickness: 0 }));
      box.add(this._txt(360, y, String(v), 23, '#4a2f18', { ox: 1, strokeThickness: 0 }));
    });
    this._button(box, -250, 238, 220, 64, { label: '↻  Ulang', fill: 0x5b8fb9,
      onTap: () => { this.closePanel(); this.cb.onRestartStage?.(); } });
    this._button(box, 0, 238, 220, 64, { label: '🏠  Menu', fill: 0xb98a4e,
      onTap: () => { this.closePanel(); this.cb.onQuitToMenu?.(); } });
    this._button(box, 250, 238, 220, 64, { label: 'Lanjut  ▶', fill: 0x12809f,
      onTap: () => { this.closePanel(); this.cb.onNextStage?.(); } });
    return this;
  }

  showStageFailed(state = {}) {
    this.setState(state);
    const tip = this.state.failTip || { title: 'Tip dari Mochi', text: 'Beri pelet sebelum ikan kelaparan — peletnya gratis, kok!' };
    const box = this._panel('stage-failed', { frame: 'ui-panel-gagal', w: 820, h: 580, title: 'Tank Kosong…', closable: false });
    box.add(this._img(-240, -40, 'ui-mochi-tip', 300, undefined));
    box.add(this._txt(40, -170, tip.title || 'Tip dari Mochi', 27, '#b3541e', { ox: 0, align: 'left', strokeThickness: 0 }));
    box.add(this._txt(40, -60, tip.text || '', 22, '#5b3a1e', { ox: 0, oy: 0, align: 'left', strokeThickness: 0, wrap: 340 }));
    box.add(this._txt(40, 110, 'Tidak ada hukuman — Fishdex, helper,\ndan Kerangmu tetap aman.', 19, '#12809f', { ox: 0, oy: 0, align: 'left', strokeThickness: 0 }));
    this._button(box, -160, 228, 280, 66, { label: '↻  Ulang Stage', fill: 0x12809f,
      onTap: () => { this.closePanel(); this.cb.onRestartStage?.(); } });
    this._button(box, 160, 228, 280, 66, { label: '🏠  Menu Utama', fill: 0xb98a4e,
      onTap: () => { this.closePanel(); this.cb.onQuitToMenu?.(); } });
    return this;
  }

  // ---------- FISHDEX idle ----------
  showFishdex(state = {}) {
    this.setState(state);
    const dexState = Object.fromEntries((this.state.fishdex || []).map(d => [d.id, d]));
    const L = this._layer('panel', DEPTH.panel);
    this.panelName = 'fishdex';
    this._dim(L, 0.86);
    L.add(this._txt(UI_W / 2, 48, 'Fishdex', 44, '#ffffff', { stroke: '#0b4a63', strokeThickness: 6 }));
    L.add(this._txt(UI_W / 2, 88, 'Kenalan dengan semua penghuni Akuarium Rumah!', 20, '#d8f4ff', { stroke: '#0b4a63', strokeThickness: 4 }));
    this._button(L, 64, 64, 64, 64, { key: 'ui-fishdex-back', label: this._has('ui-fishdex-back') ? null : '←',
      onTap: () => { this._sound('panel_close'); this.closePanel(); } });
    // Grid 11 kartu: 6 + 5, ikan di kartu beranimasi idle (bob/sway/blink).
    FISHDEX_CATALOG.forEach((e, i) => {
      const ds = dexState[e.id] || {};
      const unlocked = !!ds.unlocked;
      const row = i < 6 ? 0 : 1, col = i < 6 ? i : i - 6;
      const cols = row === 0 ? 6 : 5;
      const x = UI_W / 2 + (col - (cols - 1) / 2) * 202;
      const y = 262 + row * 292;
      const card = this.scene.add.container(x, y);
      card.add(this._img(0, 0, unlocked ? `ui-fishdex-frame-${e.frame}` : 'ui-fishdex-frame-locked', 186, 250,
        { fallback: unlocked ? 0xfff3da : 0xcfd8dc }));
      card.add(this._actor(e, 0, -42, e.id === 'mochi' ? 118 : 148, { locked: !unlocked, phase: i, maxH: 118, swim: 1 }));
      card.add(this._txt(0, 62, unlocked ? e.name : 'Belum Ditemukan', 19, '#4a2f18', { strokeThickness: 0, wrap: 170 }));
      card.add(this._txt(0, 96, unlocked ? e.rarity : '???', 16, '#12809f', { strokeThickness: 0 }));
      if (ds.isNew && unlocked) card.add(this._img(76, -108, 'ui-red-dot', 34, 34));
      card.setSize(186, 250).setInteractive({ useHandCursor: true });
      card.on('pointerup', () => { this._sound('select'); this.cb.onFishdexCard?.(e.id); this._fishdexDetail(e, unlocked); });
      L.add(card);
    });
    this._popIn(L);
    return this;
  }
  _fishdexDetail(entry, unlocked) {
    const box = this._panel('fishdex-detail', { frame: 'ui-panel-umum', w: 780, h: 520,
      title: unlocked ? entry.name : 'Belum Ditemukan', onClose: () => this.showFishdex() });
    box.add(this._img(-220, 0, unlocked ? `ui-fishdex-frame-${entry.frame}` : 'ui-fishdex-frame-locked', 240, 323));
    let actor = this._actor(entry, -220, -52, entry.id === 'mochi' ? 150 : 190, { locked: !unlocked, phase: 2, maxH: 150, swim: 1 });
    box.add(actor);
    if (unlocked && entry.price) {
      // Tap Anak/Remaja/Dewasa: animasi ikan besar ganti sprite tahap +
      // ukuran (Anak kecil, Remaja sedang, Dewasa paling besar).
      let stageRow = null;
      const killActor = (a) => {
        const walk = (o) => { this.scene.tweens.killTweensOf(o); (o.list || []).forEach(walk); };
        walk(a); a.destroy();
      };
      const showStage = (stage) => {
        killActor(actor);
        actor = this._actor(fishStageEntry(entry, stage.id), -220, -52, stage.w,
          { phase: 2, maxH: stage.maxH, swim: 1 });
        box.add(actor); box.bringToTop(stageRow);
        stageRow?.destroy();
        stageRow = this.scene.add.container(0, 0); box.add(stageRow);
        FISH_GROWTH_STAGES.forEach((st, i) => {
          this._button(stageRow, -300 + i * 80, 208, 76, 44,
            { label: st.label, labelSize: 17, fill: st.id === stage.id ? 0xe08a2e : 0x12809f,
              onTap: () => { this._sound('select'); showStage(st); } });
        });
      };
      stageRow = this.scene.add.container(0, 0); box.add(stageRow);
      FISH_GROWTH_STAGES.forEach((st, i) => {
        this._button(stageRow, -300 + i * 80, 208, 76, 44,
          { label: st.label, labelSize: 17, fill: st.id === 'dewasa' ? 0xe08a2e : 0x12809f,
            onTap: () => { this._sound('select'); showStage(st); } });
      });
    }
    box.add(this._txt(-220, 118, unlocked ? entry.rarity : '???', 20, '#12809f', { strokeThickness: 0 }));
    box.add(this._txt(-60, -150, unlocked ? entry.cerita : entry.hint, 23, '#5b3a1e',
      { ox: 0, oy: 0, align: 'left', strokeThickness: 0, wrap: 400 }));
    if (unlocked) box.add(this._txt(-60, 60, `✦ ${entry.stat}`, 21, '#12809f', { ox: 0, oy: 0, strokeThickness: 0, wrap: 400 }));
    this._button(box, 140, 196, 240, 60, { label: '←  Kembali', fill: 0x12809f, onTap: () => this.showFishdex() });
  }

  // ---------- TUTORIAL (Lanjut + Lewati) ----------
  // showTutorial({id, text, target:{x,y}|null, ringSize, step, total}) — tidak
  // memblokir permainan; hanya tombol Lanjut/Lewati yang interaktif, bubble/
  // ring/jari tembus tap. Core memanggil showTutorial langkah berikut saat
  // aksi pemain menyelesaikan prompt (auto-advance), atau hideTutorial()
  // saat selesai/Lewati. Panel apa pun membuka -> tutorial pause (sembunyi,
  // depth-nya pun di bawah panel); panel tutup -> langkah yang sama tampil lagi.
  showTutorial(spec = {}) {
    const { id = 'tutorial', text = '', target = null, ringSize = 120, step = 0, total = 0 } = spec;
    this._tutorialSpec = { id, text, target, ringSize, step, total };
    this.tutorialId = id;
    if (this.isPanelOpen()) { // aksi selesai saat panel buka (mis. beli upgrade):
      this._tutorialSuspended = true; // simpan langkah baru, tampil sesudah panel tutup
      this._killLayer('tutorial');
      return this;
    }
    this._tutorialSuspended = false;
    const L = this._layer('tutorial', DEPTH.tutorial);
    if (target) {
      const ring = this._img(target.x, target.y, 'ui-tut-ring', ringSize, ringSize);
      L.add(ring);
      this.scene.tweens.add({ targets: ring, scale: ring.scale * 1.12, alpha: 0.75, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      const jari = this._img(target.x + ringSize * 0.32, target.y + ringSize * 0.42, 'ui-tut-jari', 64, undefined);
      L.add(jari);
      this.scene.tweens.add({ targets: jari, y: jari.y - 14, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const above = target && target.y > 430; // balon di sisi berlawanan target
    const bx = target ? Phaser.Math.Clamp(target.x, 330, 950) : 640;
    const by = target ? (above ? target.y - 190 : target.y + 190) : 560;
    const bubble = this.scene.add.container(bx, Phaser.Math.Clamp(by, 150, 610));
    bubble.add(this._img(0, 0, above ? 'ui-tut-balon-bawah' : 'ui-tut-balon-atas', 560, 216, { fallback: 0xfff6e0 }));
    bubble.add(this._txt(0, above ? -18 : 22, text, 26, '#5b3a1e', { strokeThickness: 0, wrap: 480 }));
    if (total > 1) { // progres langkah, mis. 1/3
      const badge = this.scene.add.container(-238, -84);
      badge.add(this._pill(0, 0, 64, 34, 0x12809f, 1));
      badge.add(this._txt(0, 0, `${step}/${total}`, 19, '#ffffff', { strokeThickness: 3 }));
      bubble.add(badge);
    }
    L.add(bubble);
    this.scene.tweens.add({ targets: bubble, y: bubble.y - 6, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // Lanjut: jalan keluar manual bila aksi yang disuruh belum bisa dilakukan
    // (koin belum cukup / monster belum datang) — tutorial tidak pernah stuck.
    this._button(L, 1180, 588, 168, 64, { label: 'Lanjut \u25b6', labelSize: 26, fill: 0x2e9e6b,
      onTap: () => { if (this.cb.onTutorialNext) this.cb.onTutorialNext(id); else this.hideTutorial(); } });
    this._button(L, 1180, 664, 168, 64, { key: 'ui-tut-lewati', pressKey: 'ui-tut-lewati-press',
      label: this._has('ui-tut-lewati') ? null : 'Lewati »',
      onTap: () => { this.hideTutorial(); this.cb.onTutorialSkip?.(id); } });
    return this;
  }
  hideTutorial() {
    this._tutorialSpec = null; this._tutorialSuspended = false;
    this._killLayer('tutorial'); this.tutorialId = null; return this;
  }
  _suspendTutorial() {
    if (!this._tutorialSpec) return;
    this._tutorialSuspended = true;
    this._killLayer('tutorial');
  }
  _resumeTutorial() {
    if (!this._tutorialSuspended || !this._tutorialSpec || this.isPanelOpen()) return;
    if (!this.layers.hud) return; // sudah di menu: jangan hidupkan lagi
    this._tutorialSuspended = false;
    this.showTutorial(this._tutorialSpec);
  }

  // ---------- TOAST ----------
  toast(msg, ms = 2400) {
    const L = this._layer('toast', DEPTH.toast);
    const t = this._txt(0, 0, msg, 23, '#ffffff', { strokeThickness: 0, wrap: 900 });
    const w = Math.min(980, t.width + 56);
    const c = this.scene.add.container(UI_W / 2, 656);
    c.add(this._pill(0, 0, w, 52, 0x04202e, 0.9));
    c.add(t);
    L.add(c);
    this.scene.tweens.add({ targets: c, alpha: 0, delay: ms, duration: 450,
      onComplete: () => { if (this.layers.toast === L) this._killLayer('toast'); } });
    return this;
  }
}

export function createUI(scene, callbacks = {}, state = {}) {
  return new OddquariumUI(scene, callbacks, state);
}
export default OddquariumUI;

// Adapter core -> state UI. Scene cukup: ui.updateHud(uiStateFromCore(core))
// setelah tiap aksi/tick yang mengubah koin/shop, dan ui.showMenu(...) di menu.
// Aman dipanggil saat core.run null (menu sebelum stage dimulai).
export function uiStateFromCore(core) {
  const profile = core?.profile || {};
  const run = core?.run || null;
  const shop = run && typeof core.shopState === 'function' ? core.shopState() : null;
  const stage = run?.stage ?? profile.unlockedStage ?? 1;
  const shopFish = Object.fromEntries((shop?.fish || []).map(f => [f.id, f]));
  return {
    koin: run?.coins ?? 100,
    kerang: profile.shells ?? 0,
    stage,
    resumeStage: run?.stage ?? profile.unlockedStage ?? 1,
    unlockedStage: profile.unlockedStage ?? 1,
    fish: FISH_CATALOG.map(f => ({
      id: f.id, price: shopFish[f.id]?.price ?? f.price,
      unlocked: f.unlockStage <= stage,
    })),
    egg: { price: shop?.egg?.price ?? EGG_PRICE[clampStage(stage) - 1], unlocked: stage >= 2 },
    keyPieces: [0, 1, 2].map(i => (run?.keyPieces ?? 0) > i),
    keyPrice: shop?.nextKeyPiece?.price ?? null,
    upgrades: UPGRADE_CATALOG.map(u => {
      const su = (shop?.upgrades || []).find(x => x.id === u.id);
      return { id: u.id, level: su?.level ?? run?.upgrades?.[u.id] ?? 0, price: su?.nextPrice ?? null };
    }),
    stages: (typeof core?.stageSelectState === 'function' ? core.stageSelectState() : [])
      .map(st => ({
        n: st.stage, name: STAGE_NAMES[st.stage - 1],
        status: !st.unlocked ? 'locked' : st.isResumePoint ? 'current' : st.completed ? 'done' : 'open',
        stars: st.completed ? 3 : 0,
      })),
    settings: { music: profile.settings?.music !== false, sfx: profile.settings?.sfx !== false },
    fishdex: FISHDEX_CATALOG.map(e => ({ id: e.id, unlocked: !!profile.fishdexSeen?.[e.id], isNew: false })),
  };
}

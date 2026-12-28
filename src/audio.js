// Oddquarium Adventure 1.0.0 — Audio (Level 1 Akuarium Rumah)
// Musik final Kenichi 2026-12-26 (menu/calm signature, tense) + 60 SFX.
// Plain WebAudio, tanpa dependensi Phaser — tim lain cukup import singleton ini.
//
// iOS FALLBACK NOTE:
//   Safari/iOS TIDAK bisa decode OGG Vorbis. Karena itu tiap aset punya pasangan
//   .m4a (AAC, dari WAV master). Modul memilih ekstensi via canPlayType():
//   ogg bila didukung (Chrome/Android/desktop), selain itu m4a (iOS Safari).
//   Catatan loop: AAC punya encoder priming/padding (~20-50ms) sehingga loop
//   m4a di iOS bisa ada celah mikro di sambungan; OGG loop-nya presisi sample.
//   Itu trade-off yang diterima untuk 1.0.0 — jangan hapus file .m4a.
//   iOS juga mewajibkan resume() AudioContext di dalam gesture user:
//   unlock() dipasang otomatis di pointerdown/touchend/keydown pertama.
//
// Transisi (AUDIO-FINAL.md):
//   menu -> stage : stop menu, calm dari intro (0.0s, groove penuh 4.8s)
//   monster datang: alarm SFX -> calm BERHENTI TOTAL -> gap hening
//                   (default 2.5s; referensi Insaniquarium ~6s, boleh diubah
//                   via monsterArrives({gapMs})) -> tense HARD-IN bar 1, loop,
//                   tanpa crossfade (tense memang ±4dB lebih keras di file)
//   monster kalah : tense decay -> hening 0.5-1.5s (default 1s)
//                   -> calm restart dari intro

const MUSIC = {
  menu: 'music/music-menu-loop',       // 40.851s, 94 BPM, 16 bar
  calm: 'music/music-stage-calm-loop', // 38.4s, 100 BPM, 16 bar
  tense: 'music/music-stage-tense-loop', // 19.2s, 100 BPM, 8 bar
};

// 60 SFX (nama = nama file tanpa ekstensi). loop:true = SFX loop berkelanjutan.
export const SFX = {
  ui_click: {}, ui_select: {}, ui_buy: {}, ui_error: {}, ui_upgrade: {},
  ui_panel_open: {}, ui_panel_close: {},
  pellet_drop_plup: { vol: 0.35 }, pellet_splash_ripple: { vol: 0.35 }, // plip satu gestur lembut ala feel DROPFOOD Insaniquarium (1.0.1)
  fish_eat_hap_1: { vol: 0.8 }, fish_eat_hap_2: { vol: 0.8 }, fish_eat_hap_3: { vol: 0.8 },
  hungry_warning: { jitter: 0 }, fish_death_poof: { jitter: 0 },
  coin_spawn_cling: { vol: 0.20 }, coin_collect_1: { jitter: 0 }, // spawn pelan; collect jelas beda dari makan
  coin_collect_2: { jitter: 0 }, coin_collect_3: { jitter: 0 },
  pearl_collect: {}, shell_collect: {},
  chest_appear: {}, chest_tap: {}, chest_open_burst: {},
  egg_wobble: {}, egg_crack: {}, egg_hatch_pop: {},
  hatch_rare_fanfare: {}, hatch_legendary_fanfare: {},
  growth_dewasa: {}, growth_raja: {},
  sendok_ting: {}, jam_tick: {}, jam_hand_snap: {}, jam_ding: {},
  lampu_bulb_on: {}, lampu_eat_glow: {}, lampu_glow_hum: { loop: true },
  celengan_slot_clink: {}, celengan_full_burst: {},
  koper_zipper_open: {}, koper_zipper_close: {},
  sapu_sweep: {}, sapu_collect: {}, kipas_wind_loop: { loop: true },
  bel_ding: {}, enemy_warning_sting: { jitter: 0 },
  vacuum_suction_loop: { loop: true }, vacuum_gulp: {},
  vacuum_hit: {}, vacuum_defeat: {},
  gunting_snip: {}, gunting_cut_pellet: {}, gunting_hit: {}, gunting_defeat: {},
  mochi_meow: {}, mochi_paw_splash: {}, mochi_paw_swipe: {}, mochi_paw_driven_off: {},
  stage_complete_fanfare: {}, stage_fail_sting: {}, helper_unlock_celebration: {},
};

// Peta event game -> SFX. Nilai array = variasi acak; 'coinCollect' khusus combo.
export const SFX_EVENTS = {
  click: 'ui_click', select: 'ui_select', buy: 'ui_buy', error: 'ui_error',
  upgrade: 'ui_upgrade', panelOpen: 'ui_panel_open', panelClose: 'ui_panel_close',
  pelletDrop: 'pellet_drop_plup', pelletSplash: 'pellet_splash_ripple',
  hungry: 'hungry_warning', fishDeath: 'fish_death_poof',
  coinSpawn: 'coin_spawn_cling', coinCollect: 'coin_collect_1', // combo 1->2->3 otomatis
  pearlCollect: 'pearl_collect', shellCollect: 'shell_collect',
  chestAppear: 'chest_appear', chestTap: 'chest_tap', chestOpen: 'chest_open_burst',
  eggWobble: 'egg_wobble', eggCrack: 'egg_crack', eggHatch: 'egg_hatch_pop',
  hatchRare: 'hatch_rare_fanfare', hatchLegendary: 'hatch_legendary_fanfare',
  growthDewasa: 'growth_dewasa', growthRaja: 'growth_raja',
  sendokTing: 'sendok_ting', jamTick: 'jam_tick', jamSnap: 'jam_hand_snap',
  jamDing: 'jam_ding', lampuOn: 'lampu_bulb_on', lampuEat: 'lampu_eat_glow',
  celenganClink: 'celengan_slot_clink', celenganBurst: 'celengan_full_burst',
  koperOpen: 'koper_zipper_open', koperClose: 'koper_zipper_close',
  sapuSweep: 'sapu_sweep', sapuCollect: 'sapu_collect', belDing: 'bel_ding',
  alarm: 'enemy_warning_sting',
  vacuumGulp: 'vacuum_gulp', vacuumHit: 'vacuum_hit', vacuumDefeat: 'vacuum_defeat',
  guntingSnip: 'gunting_snip', guntingCut: 'gunting_cut_pellet',
  guntingHit: 'gunting_hit', guntingDefeat: 'gunting_defeat',
  mochiMeow: 'mochi_meow', mochiPawSplash: 'mochi_paw_splash',
  mochiPawSwipe: 'mochi_paw_swipe', mochiDrivenOff: 'mochi_paw_driven_off',
  stageComplete: 'stage_complete_fanfare', stageFail: 'stage_fail_sting',
  helperUnlock: 'helper_unlock_celebration',
  // SFX loop (pakai startLoop/stopLoop, bukan sfx()):
  lampuHum: 'lampu_glow_hum', kipasWind: 'kipas_wind_loop',
  vacuumSuction: 'vacuum_suction_loop',
};

const LS_KEY = 'oddquarium.audio.v1';

function pickExt() {
  try {
    const a = document.createElement('audio');
    if (a.canPlayType('audio/ogg; codecs="vorbis"')) return 'ogg';
  } catch { /* abaikan */ }
  return 'm4a'; // iOS Safari
}

class OddAudio {
  constructor() {
    this.base = 'assets/audio/'; // relatif ke index.html; ubah via init({base})
    this.ext = typeof document !== 'undefined' ? pickExt() : 'ogg';
    this.ctx = null;
    this.buffers = new Map();
    this.loading = new Map();
    this.musicGain = null; this.sfxGain = null;
    this.musicNode = null; this.musicName = null; // 'menu'|'calm'|'tense'|null
    this.state = 'idle'; // idle|menu|calm|alarm-gap|tense|defeat-decay
    this.pendingMusic = null; // musik yang diminta sebelum unlock/load selesai
    this.timers = [];
    this.loops = new Map(); // nama SFX -> {src, gain}
    this.lastPlay = new Map();
    this.coinCombo = 0; this.coinComboAt = 0;
    this.unlocked = false;
    this.musicEnabled = true; this.sfxEnabled = true;
    this.musicVolume = 0.9; this.sfxVolume = 1.0;
    try {
      const s = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
      if (typeof s.music === 'boolean') this.musicEnabled = s.music;
      if (typeof s.sfx === 'boolean') this.sfxEnabled = s.sfx;
    } catch { /* localStorage bisa diblokir */ }
  }

  /** Panggil sekali di boot. Pasang unlock tap-pertama + preload (non-blocking). */
  init({ base, preload = true } = {}) {
    if (base) this.base = base.endsWith('/') ? base : base + '/';
    if (typeof window !== 'undefined' && !this._unlockBound) {
      this._unlockBound = true;
      const unlock = () => this.unlock();
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('touchend', unlock, { passive: true });
      window.addEventListener('keydown', unlock);
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) this.ctx.suspend().catch(() => {});
        else if (this.unlocked) this.ctx.resume().catch(() => {});
      });
    }
    if (preload) this.preload().catch(() => {});
    return this;
  }

  _ensureCtx() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicEnabled ? this.musicVolume : 0;
    this.musicGain.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0;
    this.sfxGain.connect(this.ctx.destination);
    return this.ctx;
  }

  /** Unlock dari gesture user (otomatis di tap pertama; boleh dipanggil manual). */
  async unlock() {
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* retry tap berikut */ } }
    if (ctx.state === 'running' && !this.unlocked) {
      this.unlocked = true;
      // Buffer kosong 1 sample: jaga iOS tetap "terbuka" untuk playback berikutnya.
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, 22050);
      src.connect(ctx.destination); src.start(0);
      if (this.pendingMusic) { const p = this.pendingMusic; this.pendingMusic = null; p(); }
    }
    return this.unlocked;
  }

  async _load(path) {
    if (this.buffers.has(path)) return this.buffers.get(path);
    if (this.loading.has(path)) return this.loading.get(path);
    const ctx = this._ensureCtx();
    if (!ctx) return null;
    const url = `${this.base}${path}.${this.ext}`;
    const job = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${res.status} ${url}`);
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        this.buffers.set(path, buf);
        return buf;
      } catch (e) {
        // Gagal decode (mis. ekstensi tak didukung): coba ekstensi satunya sekali.
        const alt = this.ext === 'ogg' ? 'm4a' : 'ogg';
        try {
          const res = await fetch(`${this.base}${path}.${alt}`);
          if (!res.ok) throw e;
          const buf = await ctx.decodeAudioData(await res.arrayBuffer());
          this.buffers.set(path, buf);
          return buf;
        } catch { console.warn('[audio] gagal load', url, e); return null; }
      } finally { this.loading.delete(path); }
    })();
    this.loading.set(path, job);
    return job;
  }

  /** Preload semua musik + SFX. Aman dipanggil berkali-kali. */
  async preload() {
    this._ensureCtx();
    const paths = [...Object.values(MUSIC),
      ...Object.keys(SFX).map((n) => `sfx/${n}`)];
    const results = await Promise.all(paths.map((p) => this._load(p)));
    return { loaded: results.filter(Boolean).length, total: paths.length };
  }

  _clearTimers() { this.timers.forEach(clearTimeout); this.timers = []; }
  _after(ms, fn) { this.timers.push(setTimeout(fn, ms)); }

  _stopMusicNode(fadeMs = 0) {
    const node = this.musicNode; this.musicNode = null; this.musicName = null;
    if (!node) return;
    try {
      if (fadeMs > 0 && this.ctx) {
        const g = node._gain, t = this.ctx.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + fadeMs / 1000);
        node.stop(t + fadeMs / 1000 + 0.05);
      } else node.stop();
    } catch { /* sudah berhenti */ }
  }

  async _startMusic(name) {
    if (!this.unlocked || !this.ctx || this.ctx.state !== 'running') {
      this.pendingMusic = () => this._startMusic(name);
      return;
    }
    const buf = await this._load(MUSIC[name]);
    if (!buf) return;
    // State bisa berubah selama load (mis. monster datang): hormati state terbaru.
    if (this.state !== name) return;
    this._stopMusicNode();
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true; // loop presisi dari awal file (intro ikut)
    const g = this.ctx.createGain(); g.gain.value = 1;
    src.connect(g); g.connect(this.musicGain);
    src._gain = g;
    src.start();
    this.musicNode = src; this.musicName = name;
  }

  /** Musik menu (loop). */
  playMenu() { this._clearTimers(); this.state = 'menu'; this._startMusic('menu'); }

  /** Musik stage calm dari intro (loop). Dipakai juga menu->stage & sesudah defeat. */
  playCalm() { this._clearTimers(); this.state = 'calm'; this._startMusic('calm'); }

  /** Monster datang: alarm -> calm stop total -> gap hening -> tense hard-in. */
  monsterArrives({ gapMs = 2500, alarm = true } = {}) {
    if (this.state === 'tense' || this.state === 'alarm-gap') return;
    this._clearTimers();
    this.state = 'alarm-gap';
    this._stopMusicNode(); // calm berhenti TOTAL, tanpa fade
    if (alarm) this.sfx('alarm');
    this._after(gapMs, () => {
      if (this.state !== 'alarm-gap') return;
      this.state = 'tense';
      this._startMusic('tense'); // hard-in dari bar 1
    });
  }

  /** Monster kalah: tense decay -> hening singkat -> calm dari intro. */
  monsterDefeated({ decayMs = 900, silenceMs = 1000 } = {}) {
    if (this.state !== 'tense' && this.state !== 'alarm-gap') { this.playCalm(); return; }
    this._clearTimers();
    this.state = 'defeat-decay';
    this._stopMusicNode(decayMs);
    this._after(decayMs + silenceMs, () => {
      if (this.state !== 'defeat-decay') return;
      this.playCalm();
    });
  }

  stopMusic() {
    this._clearTimers(); this.state = 'idle';
    this.pendingMusic = null; this._stopMusicNode();
  }

  /**
   * Mainkan SFX by event ('eat', 'coinCollect', ...) atau nama file ('ui_click').
   * opts: {volume=1, rate, jitter} — jitter default ±3% sesuai manifest.
   */
  sfx(event, { volume = 1, rate, jitter, delay = 0 } = {}) {
    if (!this.sfxEnabled || !this.unlocked || !this.ctx) return;
    let name = SFX_EVENTS[event] ?? event;
    if (Array.isArray(name)) name = name[Math.floor(Math.random() * name.length)];
    if (event === 'coinCollect') { // combo pitch naik 1->2->3, reset setelah jeda 1.2s
      const now = performance.now();
      this.coinCombo = (now - this.coinComboAt < 1200) ? Math.min(3, this.coinCombo + 1) : 1;
      this.coinComboAt = now;
      name = `coin_collect_${this.coinCombo}`;
    }
    if (!SFX[name] || SFX[name].loop) return; // loop pakai startLoop()
    const now = performance.now();
    if (now - (this.lastPlay.get(name) || 0) < 40) return; // anti-spam tap
    this.lastPlay.set(name, now);
    this._load(`sfx/${name}`).then((buf) => {
      if (!buf || !this.ctx) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const j = jitter ?? SFX[name].jitter ?? 0.03;
      src.playbackRate.value = rate ?? (1 + (Math.random() * 2 - 1) * j);
      const g = this.ctx.createGain(); g.gain.value = volume * (SFX[name].vol ?? 1);
      src.connect(g); g.connect(this.sfxGain);
      src.start(this.ctx.currentTime + delay);
    });
  }

  /**
   * Suara makan per ikan — SATU suara karakter saja (1.0.1, Kenichi dengar
   * dua suara): tanpa lapisan hap generik, tanpa suara masuk tambahan.
   * Celengan/Koper karakter good dipertahankan, kini tanpa dobel.
   */
  eatFish(type) {
    const T = {
      sendok:   ['sendokTing', 0.9],
      jam:      ['jamSnap', 0.95],
      lampu:    ['lampuEat', 1.0], // klik saklar+glow naik+ting kaca
      celengan: ['celenganClink', 1.0], // GOOD kata Kenichi
      koper:    ['koperClose', 0.5], // GOOD kata Kenichi
    }[type];
    if (T) this.sfx(T[0], { volume: T[1], jitter: 0.01 });
  }

  /** SFX loop berkelanjutan: 'lampuHum' | 'kipasWind' | 'vacuumSuction' (atau nama file). */
  startLoop(event, { volume = 1 } = {}) {
    const name = SFX_EVENTS[event] ?? event;
    if (!SFX[name]?.loop || this.loops.has(name) || !this.ctx) return;
    this.loops.set(name, null); // tandai dulu agar tidak dobel selama load
    this._load(`sfx/${name}`).then((buf) => {
      if (!buf || !this.ctx || !this.loops.has(name)) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = this.sfxEnabled ? volume : 0;
      src.connect(g); g.connect(this.sfxGain);
      src.start();
      this.loops.set(name, { src, gain: g, volume });
    });
  }

  stopLoop(event, { fadeMs = 150 } = {}) {
    const name = SFX_EVENTS[event] ?? event;
    const entry = this.loops.get(name);
    this.loops.delete(name);
    if (!entry) return;
    try {
      const t = this.ctx.currentTime;
      entry.gain.gain.cancelScheduledValues(t);
      entry.gain.gain.setValueAtTime(entry.gain.gain.value, t);
      entry.gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1000);
      entry.src.stop(t + fadeMs / 1000 + 0.05);
    } catch { /* sudah berhenti */ }
  }

  stopAllLoops() { [...this.loops.keys()].forEach((n) => this.stopLoop(n)); }

  _save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(
        { music: this.musicEnabled, sfx: this.sfxEnabled }));
    } catch { /* abaikan */ }
  }

  /** Toggle musik (persist). Musik tetap jalan di belakang, gain 0 — transisi tetap sinkron. */
  setMusicEnabled(on) {
    this.musicEnabled = !!on; this._save();
    if (this.musicGain) this.musicGain.gain.value = on ? this.musicVolume : 0;
    return this.musicEnabled;
  }

  /** Toggle SFX (persist), termasuk SFX loop yang sedang jalan. */
  setSfxEnabled(on) {
    this.sfxEnabled = !!on; this._save();
    if (this.sfxGain) this.sfxGain.gain.value = on ? this.sfxVolume : 0;
    return this.sfxEnabled;
  }

  toggleMusic() { return this.setMusicEnabled(!this.musicEnabled); }
  toggleSfx() { return this.setSfxEnabled(!this.sfxEnabled); }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicGain && this.musicEnabled) this.musicGain.gain.value = this.musicVolume;
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxGain && this.sfxEnabled) this.sfxGain.gain.value = this.sfxVolume;
  }
}

export const audio = new OddAudio();
export default audio;

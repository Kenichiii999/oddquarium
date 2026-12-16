// Oddquarium prototype — Phaser 3, single file build (phaser inlined at build time)
const W = 960, H = 540;
const SURFACE_Y = 86;          // water surface
const SAND_Y = 492;            // top of sand
const EGG_COST = 50;
const PELLET_COST = 2;
const STARVE_DEATH = 25;       // seconds in pale phase before fainting
const SAVE_KEY = 'oddquarium-save-v1';
const UPGRADES = {
  pellet:   { label:'🍖 Pelet',    prices:[100,250,500], satiety:[42,58,76,96], growth:[0.035,0.05,0.07,0.095], tex:['pellet','pellet','pellet2','pellet3'] },
  laser:    { label:'⚡ Laser',    prices:[150,350,700], dmg:[1,2,3,4] },
  capacity: { label:'🧺 Kapasitas', prices:[80,200,400],  cap:[5,8,12,16] },
};


// ---------- sprite maps (facing right) ----------










// ---------- sound (synthesized, no files) ----------
const Sfx = {
  ctx: null, muted: false,
  init() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){} }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  blip(freq, dur = 0.12, type = 'sine', vol = 0.15, slide = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + dur);
  },
  eat()   { this.blip(500, 0.09, 'sine', 0.12, 350); },
  coin()  { this.blip(1320, 0.08, 'square', 0.06); setTimeout(()=>this.blip(1760,0.14,'square',0.06), 55); },
  drop()  { this.blip(700, 0.08, 'sine', 0.07, -300); },
  hit()   { this.blip(180, 0.1, 'sawtooth', 0.14, -80); },
  chomp() { this.blip(120, 0.22, 'sawtooth', 0.2, -60); },
  warn()  { this.blip(220, 0.18, 'triangle', 0.16); setTimeout(()=>this.blip(220,0.18,'triangle',0.16), 220); },
  hatch() { [660,880,1100].forEach((f,i)=>setTimeout(()=>this.blip(f,0.12,'sine',0.12), i*90)); },
  die()   { this.blip(600, 0.5, 'sawtooth', 0.14, -450); },
  knock() { this.blip(140, 0.09, 'square', 0.12, -40); },
  chestReady() { [880,1174].forEach((f,i)=>setTimeout(()=>this.blip(f,0.14,'triangle',0.13), i*110)); },
  chestOpen()  { [659,880,1108,1318].forEach((f,i)=>setTimeout(()=>this.blip(f,0.16,'triangle',0.13), i*95)); },
  pearl() { [1568,2093].forEach((f,i)=>setTimeout(()=>this.blip(f,0.16,'sine',0.12), i*80)); },
};

// ---------- sprite art (detailed pixel art, embedded at build time) ----------
const SPRITES = /*__SPRITES__*/{};

// ---------- game ----------
const SPECIES = {
  mata:    { name:'Mata Tiga', speed:150, coinValue:10, coinEvery:[9,14],  scale:0.95, tex:'mata', eatTex:'mata-eat', swimRate:0.17 },
  es:      { name:'Es Batu',   speed:62,  coinValue:30, coinEvery:[13,19], scale:0.95, tex:'es', eatTex:'es-eat', swimRate:0.42 },
  pelangi: { name:'Pelangi',   speed:105, coinValue:20, coinEvery:[11,16], scale:0.95, tex:'pelangi0', eatTex:'pelangi-eat0', swimRate:0.30 },
};

// Fishdex entries (Paket 2): fish + enemy card
const FISHDEX = [
  { key:'mata', tex:'mata', name:'Mata Tiga', coin:'🪙 Koin: 10',
    desc:'Matanya tiga, jadi dia selalu lihat pelet duluan. Mata yang satu khusus buat ngawasin kamu.' },
  { key:'es', tex:'es', name:'Es Batu', coin:'🪙 Koin: 30',
    desc:'Ikan dari kulkas yang kabur. Lambat karena badannya es batu beneran, tapi koinnya paling gede.' },
  { key:'pelangi', tex:'pelangi0', name:'Pelangi', coin:'🪙 Koin: 20',
    desc:'Badannya ganti warna terus kayak lampu disko. Kadang nge-glitch — tenang, itu fitur.' },
  { key:'mouth', tex:'mouth', name:'Mulut Melayang', coin:'🪙 Bonus: 8 × 15 koin', enemy:true,
    desc:'Mulut raksasa bersirip yang hobi makan ikan orang. Tap dia sampai kabur, bonus koinnya lumayan.' },
];
const CHEST_CYCLE = 90;   // seconds between chest ready states
const CHEST_WINDOW = 5;   // seconds to land 5 taps
const CHEST_TAPS = 5;

class Tank extends Phaser.Scene {
  constructor() { super('tank'); }

  preload() {
    for (const [key, uri] of Object.entries(SPRITES)) this.load.image(key, uri);
  }

  create() {
    const save = this.loadSave();
    this.coins = save ? save.coins : 100;
    this.upgrades = save ? save.upgrades : { pellet:0, laser:0, capacity:0 };
    this.hatched = save ? save.hatched : {};
    this.dex = save && save.dex ? save.dex : { mouthSeen:0, mouthKills:0 };
    this.dexOpen = false;
    this.saveT = 0;
    this.fishes = []; this.pellets = []; this.coinDrops = [];
    this.enemy = null;
    this.enemyTimer = 40;           // first enemy ~40s in
    this.pelletCooldown = 0;
    this.time_ = 0;

    this.makeTextures();
    this.buildTank();
    this.buildUI();

    if (save && save.fish.length) {
      save.fish.forEach((fd, i) => {
        const f = this.spawnFish(fd.species, 180 + (i * 137) % 620, 210 + (i * 83) % 220);
        f.growth = fd.growth; f.hunger = fd.hunger;
      });
    } else {
      // starting stock: 2 Mata Tiga, 1 Es Batu, 1 Pelangi
      this.spawnFish('mata', 260, 240);
      this.spawnFish('mata', 420, 320);
      this.spawnFish('es', 640, 220);
      this.spawnFish('pelangi', 520, 380);
      if (!save) for (const f of this.fishes) this.hatched[f.species] = (this.hatched[f.species] || 0) + 1;
    }
    this.spawnSnail();
    this.refreshUpgradeUI();

    this.input.on('pointerdown', (p) => this.onTap(p));

    // hint
    this.hint = this.add.text(W/2, 118, 'Tap air buat kasih makan • Tap koin buat ambil', {
      fontFamily:'Verdana, sans-serif', fontSize:'19px', color:'#ffffff',
      stroke:'#0b3d5c', strokeThickness:4
    }).setOrigin(0.5).setDepth(50);
    this.tweens.add({ targets:this.hint, alpha:0, delay:6000, duration:1500 });

    // test hooks for QA
    window.__odd = this;
  }

  makeTextures() {
    // pellet
    let g = this.make.graphics({ add:false });
    g.fillStyle(0x6b4423); g.fillCircle(8,8,7);
    g.fillStyle(0x8a5a2b); g.fillCircle(6,6,4);
    g.generateTexture('pellet', 16, 16); g.destroy();

    // pellet Lv2: moss green
    g = this.make.graphics({ add:false });
    g.fillStyle(0x3d6b1f); g.fillCircle(8,8,7);
    g.fillStyle(0x6fae3f); g.fillCircle(6,6,4);
    g.fillStyle(0xa8d97a); g.fillCircle(5,5,2);
    g.generateTexture('pellet2', 16, 16); g.destroy();

    // pellet Lv3: gold crystal
    g = this.make.graphics({ add:false });
    g.fillStyle(0xd9940d); g.fillTriangle(8,0, 15,8, 8,16); g.fillTriangle(8,0, 1,8, 8,16);
    g.fillStyle(0xffd94d); g.fillTriangle(8,2, 12,8, 8,14); g.fillTriangle(8,2, 4,8, 8,14);
    g.fillStyle(0xfff3b0); g.fillCircle(8,7,2);
    g.generateTexture('pellet3', 18, 18); g.destroy();

    // bubble
    g = this.make.graphics({ add:false });
    g.lineStyle(2, 0xcfefff, 0.9); g.strokeCircle(8,8,6);
    g.fillStyle(0xffffff, 0.8); g.fillCircle(6,6,2);
    g.generateTexture('bubble', 16, 16); g.destroy();

    // pearl (chest reward, worth 50)
    g = this.make.graphics({ add:false });
    g.fillStyle(0xf3d9e8); g.fillCircle(17,17,15);
    g.fillStyle(0xfff6fb); g.fillCircle(14,14,11);
    g.fillStyle(0xffc7dd); g.fillCircle(21,22,7);
    g.fillStyle(0xffffff); g.fillCircle(11,10,4);
    g.lineStyle(2, 0xd9a8c4, 0.9); g.strokeCircle(17,17,15);
    g.generateTexture('pearl', 34, 34); g.destroy();

    // sparkle
    g = this.make.graphics({ add:false });
    g.fillStyle(0xfff6b0);
    g.fillTriangle(10,0, 13,10, 7,10); g.fillTriangle(10,20, 13,10, 7,10);
    g.fillTriangle(0,10, 10,7, 10,13); g.fillTriangle(20,10, 10,7, 10,13);
    g.generateTexture('spark', 20, 20); g.destroy();

    // water gradient background
    const bg = this.textures.createCanvas('bg', W, H);
    const ctx = bg.getContext();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#3fa7d6'); grad.addColorStop(0.35, '#1d7fb8');
    grad.addColorStop(0.75, '#0f5d8f'); grad.addColorStop(1, '#0a4a73');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    bg.refresh();
  }

  buildTank() {
    this.add.image(W/2, H/2, 'bg').setDepth(0);

    // light rays
    this.rays = [];
    for (let i = 0; i < 5; i++) {
      const ray = this.add.triangle(120 + i*190, SURFACE_Y, 0, 0, 70, 0, 150, 420, 0xffffff, 0.045)
        .setOrigin(0, 0).setDepth(1);
      this.rays.push(ray);
    }

    // distant silhouettes
    const sil = this.add.graphics().setDepth(1);
    sil.fillStyle(0x0a4a73, 0.55);
    sil.fillEllipse(150, 470, 340, 130); sil.fillEllipse(820, 480, 380, 120);
    sil.fillTriangle(60, 500, 130, 330, 200, 500);
    sil.fillTriangle(760, 500, 850, 320, 940, 500);

    // sand
    const sand = this.add.graphics().setDepth(2);
    sand.fillStyle(0xe6c887); sand.fillRect(0, SAND_Y, W, H - SAND_Y);
    sand.fillStyle(0xd9b26a); sand.fillEllipse(W/2, SAND_Y + 4, W + 80, 26);
    sand.fillStyle(0xc9a24f);
    for (let i = 0; i < 90; i++) sand.fillRect(Phaser.Math.Between(4, W-6), Phaser.Math.Between(SAND_Y+8, H-6), 4, 3);
    sand.fillStyle(0x9a9a9a);
    for (let i = 0; i < 14; i++) sand.fillEllipse(Phaser.Math.Between(10, W-10), Phaser.Math.Between(SAND_Y+14, H-8), Phaser.Math.Between(10,26), 8);

    // decorations
    this.weeds = [];
    [70, 130, 830, 895, 300, 680].forEach((x, i) => {
      const weed = this.add.image(x, SAND_Y + 6, 'weed').setOrigin(0.5, 1).setDepth(3)
        .setScale(i % 2 ? 1.0 : 0.78);
      weed.baseRot = 0; weed.phase = i * 1.3;
      this.weeds.push(weed);
    });
    this.add.image(205, SAND_Y + 8, 'coral').setOrigin(0.5, 1).setDepth(3).setScale(0.95);
    this.add.image(745, SAND_Y + 8, 'coral').setOrigin(0.5, 1).setDepth(3).setFlipX(true).setTint(0xffb3c8).setScale(0.95);
    // interactive treasure chest (Paket 2)
    const chestSpr = this.add.image(855, SAND_Y + 10, 'chest').setOrigin(0.5, 1).setDepth(3).setScale(1.0);
    this.chest = { spr: chestSpr, baseX: 855, timer: CHEST_CYCLE, ready: false,
                   windowT: 0, taps: 0, bubbleT: 0, hintCd: 0 };
    this.chestBarBg = this.add.rectangle(855, 402, 104, 12, 0x0b2e4a, 0.85)
      .setDepth(13).setStrokeStyle(2, 0xffd94d).setVisible(false);
    this.chestBar = this.add.rectangle(855 - 50, 402, 100, 8, 0xffd94d)
      .setDepth(14).setOrigin(0, 0.5).setVisible(false);
    this.chestPips = this.add.text(855, 382, '', {
      fontFamily:'Verdana, sans-serif', fontSize:'19px', fontStyle:'bold', color:'#ffd94d',
      stroke:'#0b3d5c', strokeThickness:4
    }).setOrigin(0.5).setDepth(14).setVisible(false);

    // surface line + glass frame
    const frame = this.add.graphics().setDepth(40);
    frame.fillStyle(0xbfeaff, 0.5); frame.fillRect(0, SURFACE_Y - 3, W, 5);
    frame.lineStyle(6, 0x9fd8f2, 0.85); frame.strokeRect(3, 3, W - 6, H - 6);
    frame.fillStyle(0xffffff, 0.10);
    frame.fillTriangle(40, 0, 190, 0, 60, H); // glass shine

    // bubbles
    this.bubbles = [];
    for (let i = 0; i < 26; i++) {
      const b = this.add.image(Phaser.Math.Between(20, W-20), Phaser.Math.Between(SURFACE_Y+20, H-40), 'bubble')
        .setDepth(4).setAlpha(0.55).setScale(Phaser.Math.FloatBetween(0.5, 1.2));
      b.speed = Phaser.Math.FloatBetween(18, 42); b.wob = Phaser.Math.FloatBetween(0, 6.28);
      this.bubbles.push(b);
    }
  }

  buildUI() {
    const bar = this.add.graphics().setDepth(60);
    bar.fillStyle(0x0b2e4a, 0.82); bar.fillRoundedRect(10, 10, 215, 52, 12);
    bar.lineStyle(3, 0xffd94d, 0.9); bar.strokeRoundedRect(10, 10, 215, 52, 12);
    this.add.image(42, 36, 'coin').setDepth(61).setScale(0.72);
    this.coinText = this.add.text(70, 36, String(this.coins), {
      fontFamily:'Verdana, sans-serif', fontSize:'30px', fontStyle:'bold', color:'#ffd94d'
    }).setOrigin(0, 0.5).setDepth(61);

    // egg button
    this.eggBtn = this.add.container(W - 118, 38).setDepth(60);
    const bg = this.add.graphics();
    bg.fillStyle(0x1e7a3c, 0.95); bg.fillRoundedRect(-102, -27, 204, 54, 14);
    bg.lineStyle(3, 0x7be495, 1); bg.strokeRoundedRect(-102, -27, 204, 54, 14);
    const eggImg = this.add.image(-72, 0, 'egg').setScale(0.7);
    const label = this.add.text(-46, 0, `Beli Telur\n${EGG_COST} koin`, {
      fontFamily:'Verdana, sans-serif', fontSize:'18px', fontStyle:'bold', color:'#ffffff', align:'left'
    }).setOrigin(0, 0.5);
    this.eggBtn.add([bg, eggImg, label]);
    this.eggBtn.setSize(204, 54).setInteractive({ useHandCursor:true });
    this.eggBtn.on('pointerdown', (p, x, y, ev) => { ev.stopPropagation(); Sfx.init(); this.buyEgg(); });

    // Fishdex button (top bar, Paket 2)
    this.dexBtn = this.add.container(W - 248, 38).setDepth(60);
    const dbg = this.add.graphics();
    dbg.fillStyle(0x4a2a7a, 0.95); dbg.fillRoundedRect(-27, -27, 54, 54, 12);
    dbg.lineStyle(3, 0xc4a8ff, 1); dbg.strokeRoundedRect(-27, -27, 54, 54, 12);
    const dicon = this.add.text(0, 1, '📖', { fontSize:'30px' }).setOrigin(0.5);
    this.dexBtn.add([dbg, dicon]);
    this.dexBtn.setSize(54, 54).setInteractive({ useHandCursor:true });
    this.dexBtn.on('pointerdown', (p, x, y, ev) => { ev.stopPropagation(); Sfx.init(); this.openFishdex(); });

    // mute button (bottom-right corner)
    this.muteBtn = this.add.text(W - 14, H - 12, '🔊', { fontSize:'26px' })
      .setOrigin(1, 1).setDepth(60).setInteractive({ useHandCursor:true });
    this.muteBtn.on('pointerdown', (p, x, y, ev) => {
      ev.stopPropagation(); Sfx.init();
      Sfx.muted = !Sfx.muted;
      this.muteBtn.setText(Sfx.muted ? '🔇' : '🔊');
    });

    // upgrade buttons (top bar, between coin counter and mute)
    this.upBtns = {};
    Object.keys(UPGRADES).forEach((key, i) => {
      const cx = 304 + i * 152;
      const c = this.add.container(cx, 38).setDepth(60);
      const g = this.add.graphics();
      const label = this.add.text(0, 0, '', {
        fontFamily:'Verdana, sans-serif', fontSize:'16px', fontStyle:'bold',
        color:'#ffffff', align:'center'
      }).setOrigin(0.5);
      c.add([g, label]);
      c.setSize(148, 54).setInteractive({ useHandCursor:true });
      c.on('pointerdown', (p, x, y, ev) => { ev.stopPropagation(); Sfx.init(); this.buyUpgrade(key); });
      this.upBtns[key] = { c, g, label };
    });

    // reset data (bottom-left, two-tap confirm)
    this.resetArm = 0;
    this.resetBtn = this.add.text(14, H - 12, 'Reset Data', {
      fontFamily:'Verdana, sans-serif', fontSize:'14px', color:'#cfefff',
      backgroundColor:'rgba(11,46,74,0.75)', padding:{ x:8, y:5 }
    }).setOrigin(0, 1).setDepth(60).setInteractive({ useHandCursor:true });
    this.resetBtn.on('pointerdown', (p, x, y, ev) => {
      ev.stopPropagation();
      if (this.resetArm > 0) {
        try { localStorage.removeItem(SAVE_KEY); } catch(e) {}
        location.reload();
      } else {
        this.resetArm = 3;
        this.resetBtn.setText('Yakin reset? Tap lagi').setColor('#ff8fab');
      }
    });
  }

  refreshUpgradeUI() {
    if (!this.upBtns) return;
    for (const [key, def] of Object.entries(UPGRADES)) {
      const lv = this.upgrades[key];
      const maxed = lv >= 3;
      const price = maxed ? null : def.prices[lv];
      const afford = !maxed && this.coins >= price;
      const { g, label, c } = this.upBtns[key];
      g.clear();
      g.fillStyle(maxed ? 0x555f6b : afford ? 0x7a4a12 : 0x3a3f47, 0.95);
      g.fillRoundedRect(-74, -27, 148, 54, 12);
      g.lineStyle(3, maxed ? 0x9aa5b1 : afford ? 0xffc24d : 0x6b7684, 1);
      g.strokeRoundedRect(-74, -27, 148, 54, 12);
      label.setText(maxed ? `${def.label} Lv${lv}\nMAX` : `${def.label} Lv${lv}→${lv+1}\n${price} koin`);
      c.setAlpha(maxed || afford ? 1 : 0.72);
    }
  }

  buyUpgrade(key) {
    const def = UPGRADES[key], lv = this.upgrades[key];
    if (lv >= 3) return;
    const price = def.prices[lv];
    if (this.coins < price) {
      this.popup(this.upBtns[key].c.x, 84, 'Koin kurang!', '#ff8fab');
      Sfx.blip(200, 0.15, 'square', 0.08);
      return;
    }
    this.upgrades[key]++;
    this.updateCoins(-price);
    this.popup(this.upBtns[key].c.x, 84, def.label + ' Lv' + this.upgrades[key] + '!', '#aef2b0');
    this.sparkle(this.upBtns[key].c.x, 38, 8);
    Sfx.hatch();
    this.refreshUpgradeUI();
    this.saveGame();
  }

  // ---------- Fishdex (Paket 2) ----------
  openFishdex() {
    if (this.dexOpen) return;
    this.dexOpen = true;
    const c = this.add.container(0, 0).setDepth(80);
    this.dexModal = c;
    const dim = this.add.rectangle(W/2, H/2, W, H, 0x04182b, 0.72).setInteractive();
    dim.on('pointerdown', (p, x, y, ev) => ev.stopPropagation());
    const panel = this.add.graphics();
    panel.fillStyle(0x0e3a5c, 0.98); panel.fillRoundedRect(30, 44, 900, 452, 18);
    panel.lineStyle(4, 0xc4a8ff, 1); panel.strokeRoundedRect(30, 44, 900, 452, 18);
    const title = this.add.text(W/2, 80, '📖 Fishdex — Ensiklopedia Ikan Aneh', {
      fontFamily:'Verdana, sans-serif', fontSize:'27px', fontStyle:'bold', color:'#ffffff'
    }).setOrigin(0.5);
    c.add([dim, panel, title]);

    this.dexState = FISHDEX.map((e) => e.enemy
      ? { key:e.key, owned:this.dex.mouthSeen > 0, count:this.dex.mouthSeen, kills:this.dex.mouthKills }
      : { key:e.key, owned:(this.hatched[e.key] || 0) > 0, count:this.hatched[e.key] || 0 });

    FISHDEX.forEach((e, i) => {
      const st = this.dexState[i];
      const cx = 156 + i * 216, cy = 300;
      const card = this.add.graphics();
      card.fillStyle(st.owned ? 0x14507e : 0x0a2c47, 1);
      card.fillRoundedRect(cx - 102, cy - 178, 204, 356, 14);
      card.lineStyle(3, st.owned ? 0x7be4ff : 0x3a5a75, 1);
      card.strokeRoundedRect(cx - 102, cy - 178, 204, 356, 14);
      const spr = this.add.image(cx, cy - 104, e.tex);
      spr.setScale(Math.min(164 / spr.width, 118 / spr.height));
      if (!st.owned) spr.setTintFill(0x0d2233);
      const name = this.add.text(cx, cy - 30, st.owned ? e.name : '???', {
        fontFamily:'Verdana, sans-serif', fontSize:'21px', fontStyle:'bold',
        color: st.owned ? '#ffffff' : '#7d99b3'
      }).setOrigin(0.5);
      const desc = this.add.text(cx, cy - 8,
        st.owned ? e.desc : 'Belum ditemukan.\nTerus main, siapa tahu\nmuncul sendiri!', {
        fontFamily:'Verdana, sans-serif', fontSize:'15px', color:'#d7ecfa',
        align:'center', wordWrap:{ width:182 }, lineSpacing:4
      }).setOrigin(0.5, 0);
      const coin = this.add.text(cx, cy + 112, st.owned ? e.coin : '🪙 Koin: ?', {
        fontFamily:'Verdana, sans-serif', fontSize:'16px', fontStyle:'bold', color:'#ffd94d'
      }).setOrigin(0.5);
      const count = this.add.text(cx, cy + 142, !st.owned ? ''
        : e.enemy ? `Muncul: ${st.count}× • Kalah: ${st.kills}×`
        : `Ditetaskan: ${st.count}×`, {
        fontFamily:'Verdana, sans-serif', fontSize:'15px', color:'#aef2b0'
      }).setOrigin(0.5);
      c.add([card, spr, name, desc, coin, count]);
      if (!st.owned) {
        c.add(this.add.text(cx, cy - 104, '?', {
          fontFamily:'Verdana, sans-serif', fontSize:'64px', fontStyle:'bold', color:'#cfefff'
        }).setOrigin(0.5));
      }
    });

    // close button (big, finger-friendly)
    const close = this.add.container(896, 80);
    const cg = this.add.graphics();
    cg.fillStyle(0xb03050, 1); cg.fillCircle(0, 0, 26);
    cg.lineStyle(3, 0xffb3c8, 1); cg.strokeCircle(0, 0, 26);
    const cx2 = this.add.text(0, 0, '✖', { fontSize:'24px', fontStyle:'bold', color:'#ffffff' }).setOrigin(0.5);
    close.add([cg, cx2]);
    close.setSize(56, 56).setInteractive({ useHandCursor:true });
    close.on('pointerdown', (p, x, y, ev) => { ev.stopPropagation(); this.closeFishdex(); });
    c.add(close);
    Sfx.blip(880, 0.1, 'triangle', 0.1);
  }

  closeFishdex() {
    this.dexOpen = false;
    if (this.dexModal) { this.dexModal.destroy(); this.dexModal = null; }
    Sfx.blip(660, 0.09, 'triangle', 0.09);
  }

  // ---------- treasure chest (Paket 2) ----------
  updateChest(dt) {
    const ch = this.chest;
    if (ch.hintCd > 0) ch.hintCd -= dt;
    if (!ch.ready) {
      ch.timer -= dt;
      if (ch.timer <= 0) {
        ch.ready = true; ch.windowT = CHEST_WINDOW; ch.taps = 0; ch.bubbleT = 0;
        this.chestBarBg.setVisible(true); this.chestBar.setVisible(true); this.chestPips.setVisible(true);
        this.popup(ch.baseX, 352, 'Peti bergetar! Tap 5× cepat!', '#ffd94d');
        Sfx.chestReady();
      }
      return;
    }
    ch.windowT -= dt;
    ch.spr.x = ch.baseX + Math.sin(this.time_ * 45) * 3;
    ch.spr.rotation = Math.sin(this.time_ * 38) * 0.04;
    this.chestBar.width = 100 * Math.max(0, ch.windowT / CHEST_WINDOW);
    this.chestPips.setText('👆 ' + ch.taps + '/' + CHEST_TAPS);
    ch.bubbleT -= dt;
    if (ch.bubbleT <= 0) {
      ch.bubbleT = 0.14;
      const b = this.add.image(ch.baseX + Phaser.Math.Between(-34, 34), SAND_Y - 78, 'bubble')
        .setDepth(12).setTint(0xffd94d).setScale(Phaser.Math.FloatBetween(0.5, 0.95)).setAlpha(0.95);
      this.tweens.add({ targets:b, y:SAND_Y - 150, alpha:0, duration:750, onComplete:() => b.destroy() });
    }
    if (ch.windowT <= 0) {
      this.popup(ch.baseX, 352, 'Peti terkunci lagi…', '#cfefff');
      this.resetChest();
    }
  }

  resetChest() {
    const ch = this.chest;
    ch.ready = false; ch.taps = 0; ch.timer = CHEST_CYCLE;
    ch.spr.x = ch.baseX; ch.spr.rotation = 0;
    this.chestBarBg.setVisible(false); this.chestBar.setVisible(false); this.chestPips.setVisible(false);
  }

  tapChest() {
    const ch = this.chest;
    Sfx.knock();
    this.tweens.add({ targets:ch.spr, scaleX:1.12, scaleY:0.9, duration:70, yoyo:true });
    if (!ch.ready) {
      if (ch.hintCd <= 0) {
        ch.hintCd = 2.5;
        this.popup(ch.baseX, 396, 'Peti terkunci. Tunggu gelembung emas!', '#cfefff');
      }
      return;
    }
    ch.taps++;
    this.sparkle(ch.baseX, SAND_Y - 52, 5, [0xffd94d, 0xfff6b0]);
    this.chestPips.setText('👆 ' + ch.taps + '/' + CHEST_TAPS);
    if (ch.taps >= CHEST_TAPS) this.openChest();
  }

  openChest() {
    const ch = this.chest;
    this.resetChest();
    this.popup(ch.baseX, 340, 'Peti terbuka! 🎉', '#ffd94d');
    this.sparkle(ch.baseX, SAND_Y - 60, 18, [0xffd94d, 0xfff6b0, 0xffffff]);
    this.tweens.add({ targets:ch.spr, scaleX:1.25, scaleY:1.18, duration:160, yoyo:true, ease:'Back.easeOut' });
    for (let i = 0; i < 3; i++)
      this.dropCoin(ch.baseX + (i - 1) * 26, SAND_Y - 84, 20, true,
        { vy:-190 - i * 25, vx:(i - 1) * 85, thrown:true });
    this.dropCoin(ch.baseX, SAND_Y - 92, 50, true,
      { tex:'pearl', pearl:true, vy:-275, vx:0, thrown:true });
    Sfx.chestOpen();
  }

  // ---------- save ----------
  loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || typeof d.coins !== 'number' || !d.upgrades || !Array.isArray(d.fish)) return null;
      d.fish = d.fish.filter(f => SPECIES[f.species]);
      d.hatched = d.hatched || {};
      d.dex = d.dex && typeof d.dex.mouthSeen === 'number'
        ? { mouthSeen: d.dex.mouthSeen | 0, mouthKills: d.dex.mouthKills | 0 }
        : { mouthSeen: 0, mouthKills: 0 };   // migrate Paket 1 saves
      for (const k of Object.keys(UPGRADES)) d.upgrades[k] = Phaser.Math.Clamp(d.upgrades[k] | 0, 0, 3);
      return d;
    } catch(e) { return null; }
  }

  saveGame() {
    if (!this.fishes) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        coins: this.coins,
        upgrades: this.upgrades,
        hatched: this.hatched,
        dex: this.dex,
        fish: this.fishes.map(f => ({ species:f.species, growth:+f.growth.toFixed(3), hunger:Math.round(f.hunger) })),
      }));
    } catch(e) {}
  }

  updateCoins(n) {
    this.coins += n;
    this.coinText.setText(String(this.coins));
    this.refreshUpgradeUI();
    this.tweens.add({ targets:this.coinText, scale:1.25, duration:90, yoyo:true });
  }

  spawnFish(species, x, y) {
    const sp = SPECIES[species];
    const spr = this.add.image(x, y, sp.tex).setDepth(10).setScale(sp.scale * 0.85);
    const fish = {
      species, spr, vx:0, vy:0, hunger: Phaser.Math.Between(55, 85),
      growth: 0.85, coinTimer: Phaser.Math.FloatBetween(sp.coinEvery[0], sp.coinEvery[1]),
      wanderX: x, wanderY: y, wanderT: 0, phase: Phaser.Math.FloatBetween(0, 6.28),
      frameT: 0, frame: 0, baseScale: sp.scale, eatT: 0, nearPellet: false, mouthOpen: false,
      swimT: Phaser.Math.FloatBetween(0, 0.3), swimFrame: 0, hungry: false,
      fullT: 0, pendingCoin: null, starveT: 0,
      glitchT: Phaser.Math.FloatBetween(2.5, 5), glitch: 0,
      sparkleT: Phaser.Math.FloatBetween(1.5, 3),
    };
    this.fishes.push(fish);
    return fish;
  }

  spawnSnail() {
    const spr = this.add.image(300, SAND_Y + 2, 'snail').setDepth(12).setScale(0.85);
    this.snail = { spr, dir: 1, targetX: 300, speed: 34, crawlT: 0, crawlFrame: 0, hiding: false };
  }

  buyEgg() {
    if (this.coins < EGG_COST) {
      this.popup(this.eggBtn.x, 84, 'Koin kurang!', '#ff8fab');
      Sfx.blip(200, 0.15, 'square', 0.08);
      return;
    }
    this.updateCoins(-EGG_COST);
    const x = Phaser.Math.Between(160, W - 160);
    const egg = this.add.image(x, SURFACE_Y + 16, 'egg').setDepth(15).setScale(0.95);
    this.tweens.add({
      targets: egg, y: 300, duration: 1400, ease: 'Sine.easeIn',
      onUpdate: () => { egg.rotation = Math.sin(this.time.now / 90) * 0.25; },
      onComplete: () => {
        egg.destroy();
        const keys = Object.keys(SPECIES);
        const species = keys[Phaser.Math.Between(0, keys.length - 1)];
        const fish = this.spawnFish(species, x, 300);
        fish.spr.setScale(0.1);
        this.tweens.add({ targets: fish.spr, scale: fish.baseScale * fish.growth, duration: 450, ease: 'Back.easeOut' });
        this.sparkle(x, 300, 10);
        this.popup(x, 250, SPECIES[species].name + '!', '#aef2b0');
        this.hatched[species] = (this.hatched[species] || 0) + 1;
        Sfx.hatch();
        this.saveGame();
      }
    });
  }

  onTap(p) {
    Sfx.init();
    if (this.dexOpen) return;   // modal open: gameplay paused, taps blocked
    const x = p.worldX, y = p.worldY;

    // treasure chest? (never drops a pellet)
    if (x > 792 && x < 918 && y > 408 && y < 512) { this.tapChest(); return; }

    // enemy hit?
    if (this.enemy && Phaser.Math.Distance.Between(x, y, this.enemy.spr.x, this.enemy.spr.y) < 125) {
      this.hitEnemy(x, y);
      return;
    }
    // coin collect?
    let best = null, bestD = 52;
    for (const c of this.coinDrops) {
      const d = Phaser.Math.Distance.Between(x, y, c.spr.x, c.spr.y);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (best) { this.collectCoin(best, true); return; }

    // drop pellet (only in water area, below UI)
    if (y > 70 && this.pelletCooldown <= 0 && this.pellets.length < UPGRADES.capacity.cap[this.upgrades.capacity]) {
      const cost = Math.min(PELLET_COST, this.coins); // free at 0 coins: no soft-lock
      if (cost > 0) this.updateCoins(-cost);
      this.dropPellet(Phaser.Math.Clamp(x, 40, W - 40));
      this.pelletCooldown = 0.22;
    }
  }

  dropPellet(x) {
    const spr = this.add.image(x, SURFACE_Y + 6, UPGRADES.pellet.tex[this.upgrades.pellet]).setDepth(9);
    this.pellets.push({ spr, vy: 46 });
    // ripple
    const rip = this.add.ellipse(x, SURFACE_Y + 2, 12, 4).setStrokeStyle(2, 0xbfeaff, 0.9).setDepth(8);
    this.tweens.add({ targets: rip, scaleX: 4.5, scaleY: 2.2, alpha: 0, duration: 550, onComplete: () => rip.destroy() });
    Sfx.drop();
  }

  dropCoin(x, y, value, big, opts = {}) {
    const spr = this.add.image(x, y, opts.tex || 'coin').setDepth(11)
      .setScale(opts.pearl ? 1.15 : big ? 0.95 : 0.68);
    this.coinDrops.push({ spr, value, vy: opts.vy ?? 58, vx: opts.vx || 0,
      thrown: !!opts.thrown, pearl: !!opts.pearl,
      restT: 0, phase: Phaser.Math.FloatBetween(0, 6.28), dead:false });
    this.sparkle(x, y, 4, opts.pearl ? [0xffc7dd, 0xffffff] : undefined);
  }

  collectCoin(coin, byPlayer) {
    if (coin.dead) return;
    coin.dead = true;
    this.updateCoins(coin.value);
    this.popup(coin.spr.x, coin.spr.y - 18,
      coin.pearl ? 'Mutiara +' + coin.value : '+' + coin.value,
      coin.pearl ? '#ffc7dd' : '#ffd94d');
    this.sparkle(coin.spr.x, coin.spr.y, 6, coin.pearl ? [0xffc7dd, 0xffffff] : undefined);
    if (!byPlayer) this.sparkle(this.snail.spr.x, this.snail.spr.y - 30, 5, [0xfff6b0, 0xffd94d]); // snail pickup sparkle
    const target = byPlayer ? { x: 42, y: 36 } : { x: this.snail.spr.x, y: this.snail.spr.y - 24 };
    this.tweens.add({
      targets: coin.spr, x: target.x, y: target.y, scale: 0.35, alpha: 0.65,
      duration: 380, ease: 'Quad.easeIn',
      onComplete: () => coin.spr.destroy()
    });
    if (coin.pearl) Sfx.pearl(); else Sfx.coin();
  }

  sparkle(x, y, n, tints) {
    for (let i = 0; i < n; i++) {
      const s = this.add.image(x, y, 'spark').setDepth(30)
        .setScale(Phaser.Math.FloatBetween(0.5, 1.1)).setAlpha(0.95);
      if (tints) s.setTint(tints[i % tints.length]);
      this.tweens.add({
        targets: s,
        x: x + Phaser.Math.Between(-42, 42), y: y + Phaser.Math.Between(-42, 42),
        alpha: 0, rotation: Phaser.Math.FloatBetween(-2, 2),
        duration: Phaser.Math.Between(320, 560),
        onComplete: () => s.destroy()
      });
    }
  }

  // frost/snow puff (Es Batu eating)
  frost(x, y) {
    for (let i = 0; i < 7; i++) {
      const c = this.add.image(x, y, 'bubble').setDepth(14)
        .setScale(Phaser.Math.FloatBetween(0.3, 0.65)).setAlpha(0.95)
        .setTint(i % 2 ? 0xffffff : 0xbfeaff);
      this.tweens.add({
        targets: c,
        x: x + Phaser.Math.Between(-34, 34), y: y + Phaser.Math.Between(-16, 26),
        alpha: 0, duration: Phaser.Math.Between(340, 560),
        onComplete: () => c.destroy()
      });
    }
  }

  // RGB glitch ghosts (Pelangi, every few seconds)
  glitchGhost(f) {
    for (const [dx, tint] of [[-3, 0xff2244], [3, 0x2244ff]]) {
      const g = this.add.image(f.spr.x + dx, f.spr.y, f.spr.texture.key).setDepth(9)
        .setScale(f.spr.scaleX, f.spr.scaleY).setFlipX(f.spr.flipX)
        .setRotation(f.spr.rotation).setTint(tint).setAlpha(0.45);
      this.tweens.add({ targets: g, alpha: 0, duration: 130, onComplete: () => g.destroy() });
    }
  }

  popup(x, y, msg, color) {
    const t = this.add.text(x, y, msg, {
      fontFamily:'Verdana, sans-serif', fontSize:'21px', fontStyle:'bold', color,
      stroke:'#0b3d5c', strokeThickness:4
    }).setOrigin(0.5).setDepth(55);
    this.tweens.add({ targets: t, y: y - 46, alpha: 0, duration: 950, onComplete: () => t.destroy() });
  }

  // ---------- enemy ----------
  spawnEnemy() {
    const fromLeft = Math.random() < 0.5;
    const spr = this.add.image(fromLeft ? -170 : W + 170, 280, 'mouth').setDepth(20).setScale(0.95);
    spr.setFlipX(!fromLeft);
    this.enemy = { spr, hp: 12, maxHp: 12, speed: 88, biteCd: 0 };
    // hp bar
    this.enemyBarBg = this.add.rectangle(0, 0, 120, 12, 0x33000d).setDepth(21).setStrokeStyle(2, 0xffffff);
    this.enemyBar = this.add.rectangle(0, 0, 116, 8, 0xff3355).setDepth(22).setOrigin(0, 0.5);
    this.popup(W/2, 150, '⚠ MULUT MELAYANG DATANG! Tap dia!', '#ff8fab');
    Sfx.warn();
    this.dex.mouthSeen++;
    this.saveGame();
  }

  hitEnemy(x, y) {
    const e = this.enemy;
    if (!e) return;
    const dmg = UPGRADES.laser.dmg[this.upgrades.laser];
    e.hp -= dmg;
    Sfx.hit();
    // laser flash from tap point, bigger with level
    const fx = this.add.graphics().setDepth(35);
    fx.lineStyle(2 + dmg * 2, 0x7be4ff, 0.9);
    fx.lineBetween(x ?? e.spr.x, (y ?? e.spr.y) - 130, e.spr.x, e.spr.y);
    fx.fillStyle(0xffffff, 0.85); fx.fillCircle(e.spr.x, e.spr.y, 14 + dmg * 9);
    this.tweens.add({ targets: fx, alpha: 0, duration: 160, onComplete: () => fx.destroy() });
    this.sparkle(e.spr.x, e.spr.y, 3 + dmg * 3, [0x7be4ff, 0xffffff, 0xffd94d]);
    if (dmg > 1) this.popup(e.spr.x, e.spr.y - 70, '-' + dmg, '#7be4ff');
    e.spr.setTintFill(0xffffff);
    this.time.delayedCall(70, () => { if (this.enemy) e.spr.clearTint(); });
    this.tweens.add({ targets: e.spr, scale: 0.85, duration: 60, yoyo: true });
    // knockback away from tank center
    e.spr.x += (e.spr.x < W/2 ? -16 : 16);
    if (e.hp <= 0) {
      const { x, y } = e.spr;
      this.sparkle(x, y, 18);
      for (let i = 0; i < 8; i++)
        this.dropCoin(x + Phaser.Math.Between(-70, 70), y + Phaser.Math.Between(-40, 40), 15, false);
      this.popup(x, y - 80, 'Kabur! Bonus koin!', '#aef2b0');
      Sfx.die();
      this.dex.mouthKills++;
      e.spr.destroy(); this.enemyBarBg.destroy(); this.enemyBar.destroy();
      this.enemy = null;
      this.enemyTimer = Phaser.Math.Between(45, 60);
      this.saveGame();
    }
  }

  // ---------- main loop ----------
  update(time, deltaMs) {
    if (this.dexOpen) return;   // Fishdex modal pauses gameplay
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.time_ += dt;
    if (this.pelletCooldown > 0) this.pelletCooldown -= dt;
    this.saveT += dt;
    if (this.saveT >= 2) { this.saveT = 0; this.saveGame(); }
    if (this.resetArm > 0) {
      this.resetArm -= dt;
      if (this.resetArm <= 0) this.resetBtn.setText('Reset Data').setColor('#cfefff');
    }

    // ambience
    for (const b of this.bubbles) {
      b.y -= b.speed * dt;
      b.x += Math.sin(this.time_ * 2 + b.wob) * 12 * dt;
      if (b.y < SURFACE_Y + 8) { b.y = H - 30; b.x = Phaser.Math.Between(20, W - 20); }
    }
    for (const weed of this.weeds) weed.rotation = Math.sin(this.time_ * 1.1 + weed.phase) * 0.07;
    this.rays.forEach((r, i) => { r.alpha = 0.05 + 0.03 * Math.sin(this.time_ * 0.7 + i * 1.4); });

    // pellets sink
    for (const p of this.pellets) {
      p.spr.y += p.vy * dt;
      p.spr.x += Math.sin(this.time_ * 3 + p.spr.y * 0.05) * 8 * dt;
    }
    this.pellets = this.pellets.filter(p => {
      if (p.spr.y > SAND_Y + 16) { p.spr.destroy(); return false; }
      return true;
    });

    // fish
    for (const f of this.fishes) this.updateFish(f, dt);

    // coins sink / rest / fade (chest coins+pearl are thrown up first)
    for (const c of this.coinDrops) {
      if (c.dead) continue;
      c.spr.scaleX = c.pearl
        ? c.spr.scaleY * (0.88 + 0.12 * Math.cos(this.time_ * 4 + c.phase))
        : (c.spr.scaleY) * Math.abs(Math.cos(this.time_ * 4 + c.phase)) * 0.9 + 0.1;
      if (c.thrown) {
        c.vy = Math.min(58, c.vy + 320 * dt);
        c.spr.x += c.vx * dt;
        c.vx *= Math.max(0, 1 - 1.8 * dt);
      }
      if (c.spr.y < SAND_Y + 22 || c.vy < 0) {
        c.spr.y += c.vy * dt;
      } else {
        c.restT += dt;
        if (c.restT > 5) c.spr.alpha -= dt * 0.5;
        if (c.spr.alpha <= 0) { c.dead = true; c.spr.destroy(); }
      }
    }
    this.coinDrops = this.coinDrops.filter(c => !c.dead || c.spr.active);

    // snail + treasure chest
    this.updateSnail(dt);
    this.updateChest(dt);

    // enemy
    if (!this.enemy) {
      this.enemyTimer -= dt;
      if (this.enemyTimer <= 0 && this.fishes.length > 0) this.spawnEnemy();
    } else {
      this.updateEnemy(dt);
    }
  }

  updateFish(f, dt) {
    const sp = SPECIES[f.species];
    f.hunger = Math.max(0, f.hunger - dt * 1.15);
    const hungry = f.hunger < 30;
    if (hungry) {
      f.starveT += dt;
      if (f.starveT >= STARVE_DEATH) { this.faintFish(f); return; }
    } else f.starveT = 0;

    // choose target: flee enemy > nearest pellet (if hungry-ish) > wander
    let tx = null, ty = null, speedMul = 1;
    f.nearPellet = false;
    if (this.enemy) {
      const d = Phaser.Math.Distance.Between(f.spr.x, f.spr.y, this.enemy.spr.x, this.enemy.spr.y);
      if (d < 300) {
        tx = f.spr.x + (f.spr.x - this.enemy.spr.x) * 2;
        ty = f.spr.y + (f.spr.y - this.enemy.spr.y) * 1.2;
        speedMul = 1.7;
      }
    }
    if (tx === null && f.hunger < 88 && this.pellets.length) {
      let best = null, bd = 1e9;
      for (const p of this.pellets) {
        const d = Phaser.Math.Distance.Between(f.spr.x, f.spr.y, p.spr.x, p.spr.y);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) {
        tx = best.spr.x; ty = best.spr.y;
        speedMul = f.species === 'mata' ? 1.55 : 1.25;
        if (bd < 82) f.nearPellet = true;   // open mouth while closing in
        if (bd < 34) this.eatPellet(f, best);
      }
    }
    if (tx === null) {
      f.wanderT -= dt;
      if (f.wanderT <= 0) {
        f.wanderT = Phaser.Math.FloatBetween(2.5, 5);
        f.wanderX = Phaser.Math.Between(90, W - 90);
        f.wanderY = Phaser.Math.Between(SURFACE_Y + 70, SAND_Y - 70);
      }
      tx = f.wanderX; ty = f.wanderY; speedMul = 0.55;
    }

    const dx = tx - f.spr.x, dy = ty - f.spr.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = sp.speed * speedMul * (hungry ? 0.55 : 1);
    const k = Math.min(1, dt * 2.2);
    f.vx += ((dx / dist) * speed - f.vx) * k;
    f.vy += ((dy / dist) * speed - f.vy) * k;
    f.spr.x = Phaser.Math.Clamp(f.spr.x + f.vx * dt, 46, W - 46);
    f.spr.y = Phaser.Math.Clamp(f.spr.y + f.vy * dt, SURFACE_Y + 34, SAND_Y - 26);

    f.hungry = hungry;

    // swim frame swap (2-frame tail animation; faster when chasing/fleeing)
    f.swimT += dt * (0.65 + speedMul * 0.55) * (hungry ? 0.7 : 1);
    if (f.swimT >= sp.swimRate) { f.swimT = 0; f.swimFrame = 1 - f.swimFrame; }

    // facing + swim bob + subtle squash (+ chomp pulse, cheek puff before coin)
    if (Math.abs(f.vx) > 8) f.spr.setFlipX(f.vx < 0);
    const wiggle = Math.sin(this.time_ * 9 + f.phase) * 0.025;
    const targetScale = f.baseScale * f.growth;
    let chompPulse = 0;
    if (f.eatT > 0) chompPulse = Math.abs(Math.sin((0.36 - f.eatT) / 0.36 * Math.PI * 2)) * 0.10;
    if (f.fullT > 0) f.fullT -= dt;
    const puff = f.fullT > 0 ? Math.sin((0.45 - f.fullT) / 0.45 * Math.PI) * 0.09 : 0;
    f.spr.scaleX = targetScale * (1 + wiggle + puff);
    f.spr.scaleY = targetScale * (1 - wiggle * 0.7 + chompPulse + puff * 0.8);
    // Es Batu swims stiff: small rotation snap synced to swim frame
    const stiff = f.species === 'es' ? (f.swimFrame ? 0.045 : -0.045) : 0;
    f.spr.rotation = Phaser.Math.Clamp(f.vy * 0.0016, -0.28, 0.28) * (f.spr.flipX ? -1 : 1)
      + stiff * (f.spr.flipX ? -1 : 1);

    // mouth: open while closing in on a pellet, then 2 chomps after eating
    if (f.eatT > 0) f.eatT -= dt;
    const chomping = f.eatT > 0 && (f.eatT > 0.24 || (f.eatT < 0.17 && f.eatT > 0.05));
    f.mouthOpen = chomping || (f.nearPellet && f.eatT <= 0);

    // texture priority: eat > cheek-puff(full) > hungry > swim A/B
    if (f.species === 'pelangi') {
      f.frameT += dt;
      if (f.frameT > 0.16) { f.frameT = 0; f.frame = (f.frame + 1) % 8; }
      f.spr.setTexture(f.mouthOpen ? 'pelangi-eat' + f.frame
        : (f.swimFrame ? 'pelangiB' : 'pelangi') + f.frame);
    } else if (f.mouthOpen) {
      f.spr.setTexture(sp.eatTex);
    } else if (f.species === 'mata' && f.fullT > 0) {
      f.spr.setTexture('mata-full');
    } else if (f.species === 'mata' && hungry) {
      f.spr.setTexture('mata-hungry');
    } else {
      f.spr.setTexture(f.swimFrame ? sp.tex + '-swim2' : sp.tex);
    }

    // hungry look (mata-hungry frame is already pale; others tint)
    if (hungry && f.species !== 'mata') f.spr.setTint(0xbfc8cc);
    else if (f.glitch <= 0) f.spr.clearTint();

    // Es Batu: light sparkle sweep across crystal scales every few seconds
    if (f.species === 'es') {
      f.sparkleT -= dt;
      if (f.sparkleT <= 0) {
        f.sparkleT = Phaser.Math.FloatBetween(2.2, 3.8);
        const dir = f.spr.flipX ? -1 : 1;
        for (let i = 0; i < 3; i++)
          this.time.delayedCall(i * 90, () => {
            if (f.spr.active) this.sparkle(f.spr.x + dir * (34 - i * 30) * f.growth, f.spr.y - 22 * f.growth, 1, [0xffffff]);
          });
      }
    }

    // Pelangi: occasional RGB glitch blink
    if (f.species === 'pelangi') {
      if (f.glitch > 0) {
        f.glitch -= dt;
        f.spr.x += (Math.random() < 0.5 ? -2 : 2);
        f.spr.setTint(Math.random() < 0.5 ? 0xff8899 : 0x88aaff);
        if (f.glitch <= 0) f.spr.clearTint();
      } else {
        f.glitchT -= dt;
        if (f.glitchT <= 0) {
          f.glitchT = Phaser.Math.FloatBetween(3, 6);
          f.glitch = 0.14;
          this.glitchGhost(f);
        }
      }
    }

    // coin drops when fed: cheeks puff briefly first, then coin falls
    if (f.pendingCoin) {
      f.pendingCoin.t -= dt;
      if (f.pendingCoin.t <= 0) {
        this.dropCoin(f.spr.x, f.spr.y + 26, f.pendingCoin.value, f.species === 'es');
        f.pendingCoin = null;
      }
    } else if (!hungry) {
      f.coinTimer -= dt;
      if (f.coinTimer <= 0) {
        f.coinTimer = Phaser.Math.FloatBetween(sp.coinEvery[0], sp.coinEvery[1]);
        f.fullT = 0.45;
        f.pendingCoin = { t: 0.38, value: Math.round(sp.coinValue * f.growth) };
      }
    }
  }

  faintFish(f) {
    this.fishes = this.fishes.filter(x => x !== f);
    this.popup(f.spr.x, f.spr.y - 44, SPECIES[f.species].name + ' pingsan kelaparan!', '#ff8fab');
    Sfx.die();
    f.spr.clearTint();
    this.tweens.add({
      targets: f.spr, y: SURFACE_Y + 26, rotation: Math.PI, alpha: 0.55,
      duration: 2200, ease: 'Sine.easeOut',
      onComplete: () => {
        for (let i = 0; i < 6; i++) {
          const b = this.add.image(f.spr.x + Phaser.Math.Between(-30, 30), SURFACE_Y + 18, 'bubble')
            .setDepth(14).setScale(Phaser.Math.FloatBetween(0.6, 1.1));
          this.tweens.add({ targets: b, y: SURFACE_Y - 6, alpha: 0, duration: 500, onComplete: () => b.destroy() });
        }
        this.sparkle(f.spr.x, SURFACE_Y + 20, 6, [0xffffff, 0xbfeaff]);
        f.spr.destroy();
      }
    });
    this.saveGame();
  }

  mouthPoint(f) {
    const dir = f.spr.flipX ? -1 : 1;
    return { x: f.spr.x + dir * 58 * f.growth, y: f.spr.y + 6 * f.growth };
  }

  crumbs(x, y) {
    for (let i = 0; i < 6; i++) {
      const c = this.add.image(x, y, 'pellet').setDepth(14)
        .setScale(Phaser.Math.FloatBetween(0.25, 0.45)).setAlpha(0.95);
      this.tweens.add({
        targets: c,
        x: x + Phaser.Math.Between(-30, 30), y: y + Phaser.Math.Between(6, 34),
        alpha: 0, duration: Phaser.Math.Between(280, 460),
        onComplete: () => c.destroy()
      });
    }
  }

  eatPellet(f, pellet) {
    const idx = this.pellets.indexOf(pellet);
    if (idx < 0) return;
    this.pellets.splice(idx, 1);
    f.hunger = Math.min(100, f.hunger + UPGRADES.pellet.satiety[this.upgrades.pellet]);
    f.growth = Math.min(1.3, f.growth + UPGRADES.pellet.growth[this.upgrades.pellet]);
    f.starveT = 0;
    f.eatT = 0.36;                       // chomp sequence (2 chomps)
    // lunge toward the pellet
    const dx = pellet.spr.x - f.spr.x, dy = pellet.spr.y - f.spr.y;
    const d = Math.hypot(dx, dy) || 1;
    f.vx += (dx / d) * 95; f.vy += (dy / d) * 55;
    // pellet sucks into the mouth and shrinks
    const m = this.mouthPoint(f);
    this.tweens.add({
      targets: pellet.spr, x: m.x, y: m.y, scale: 0.15, duration: 95, ease: 'Quad.easeIn',
      onComplete: () => pellet.spr.destroy()
    });
    // crumbs + blip on each chomp close (+ species particles)
    const chompFx = () => {
      const mm = this.mouthPoint(f);
      this.crumbs(mm.x, mm.y);
      if (f.species === 'es') this.frost(mm.x, mm.y);                       // snow/frost at mouth
      if (f.species === 'pelangi') this.sparkle(mm.x, mm.y, 5, [0xff5da2, 0x4dd8ff, 0xffe14d, 0x8dff57, 0xc44dff]);
    };
    this.time.delayedCall(115, () => { chompFx(); Sfx.eat(); });
    this.time.delayedCall(255, () => { chompFx(); Sfx.blip(420, 0.08, 'sine', 0.09, 260); });
    this.sparkle(m.x, m.y, 3);
  }

  updateSnail(dt) {
    const s = this.snail;
    // hide inside shell while enemy is present
    s.hiding = !!this.enemy;
    if (s.hiding) {
      s.spr.setTexture('snail-hide');
      s.spr.y = SAND_Y + 2;
      return;
    }
    // nearest coin near bottom
    let target = null, bd = 1e9;
    for (const c of this.coinDrops) {
      if (c.dead || c.spr.y < SAND_Y - 30) continue;
      const d = Math.abs(c.spr.x - s.spr.x);
      if (d < bd) { bd = d; target = c; }
    }
    if (target) s.targetX = target.spr.x;
    else if (Math.abs(s.spr.x - s.targetX) < 8) s.targetX = Phaser.Math.Between(80, W - 80);

    const dx = s.targetX - s.spr.x;
    if (Math.abs(dx) > 4) {
      s.dir = dx > 0 ? 1 : -1;
      s.spr.x += s.dir * s.speed * dt;
      s.spr.setFlipX(s.dir < 0);
      s.spr.y = SAND_Y + 2 + Math.sin(this.time_ * 6) * 1.5;
      // crawl frame swap while moving
      s.crawlT += dt;
      if (s.crawlT >= 0.38) { s.crawlT = 0; s.crawlFrame = 1 - s.crawlFrame; }
    }
    s.spr.setTexture(s.crawlFrame ? 'snail-crawl2' : 'snail');
    if (target && bd < 42) this.collectCoin(target, false);
  }

  updateEnemy(dt) {
    const e = this.enemy;
    if (this.fishes.length === 0) { // nothing to eat: leave
      e.spr.x += (e.spr.x < W/2 ? -1 : 1) * 160 * dt;
      if (e.spr.x < -160 || e.spr.x > W + 160) {
        e.spr.destroy(); this.enemyBarBg.destroy(); this.enemyBar.destroy();
        this.enemy = null; this.enemyTimer = Phaser.Math.Between(45, 60);
      }
      return;
    }
    // chase nearest fish
    let prey = null, bd = 1e9;
    for (const f of this.fishes) {
      const d = Phaser.Math.Distance.Between(e.spr.x, e.spr.y, f.spr.x, f.spr.y);
      if (d < bd) { bd = d; prey = f; }
    }
    const dx = prey.spr.x - e.spr.x, dy = prey.spr.y - e.spr.y;
    const dist = Math.hypot(dx, dy) || 1;
    e.spr.x += (dx / dist) * e.speed * dt;
    e.spr.y += (dy / dist) * e.speed * dt + Math.sin(this.time_ * 5) * 14 * dt;
    e.spr.setFlipX(dx < 0);
    e.spr.rotation = Phaser.Math.Clamp(dy * 0.0012, -0.3, 0.3) * (dx < 0 ? -1 : 1);

    // hp bar follow
    this.enemyBarBg.setPosition(e.spr.x, e.spr.y - 108);
    this.enemyBar.setPosition(e.spr.x - 58, e.spr.y - 108);
    this.enemyBar.width = 116 * Math.max(0, e.hp / e.maxHp);

    // bite
    e.biteCd -= dt;
    if (bd < 78 && e.biteCd <= 0) {
      e.biteCd = 0.9;
      this.cameras.main.shake(140, 0.006);
      Sfx.chomp();
      this.sparkle(prey.spr.x, prey.spr.y, 10);
      this.popup(prey.spr.x, prey.spr.y - 44, SPECIES[prey.species].name + ' dimakan!', '#ff8fab');
      prey.spr.destroy();
      this.fishes = this.fishes.filter(f => f !== prey);
      this.saveGame();
      e.hp = Math.min(e.maxHp, e.hp + 2); // eating heals it a bit
    }
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W, height: H,
  backgroundColor: '#0a4a73',
  pixelArt: false,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Tank],
});

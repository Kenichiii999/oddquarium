import { chromium } from '/home/hatch/workspace/makefun/pinball-01/qa/node_modules/playwright-core/index.mjs';
const url = 'file:///home/hatch/workspace/oddquarium/index.html';
const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
const ev = (fn) => page.evaluate(fn);
const R = {};
await page.goto(url); await page.waitForTimeout(2200);
const box = await ev(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; });
const tap = async (gx,gy) => page.mouse.click(box.x+(gx/960)*box.w, box.y+(gy/540)*box.h);

// fresh state
R.fresh = await ev(() => { const s=window.__odd; return {coins:s.coins, fish:s.fishes.length, up:{...s.upgrades}}; });
// pellet cost 2
await tap(300,250); await page.waitForTimeout(500);
R.afterPellet = await ev(() => ({coins:window.__odd.coins, pellets:window.__odd.pellets.length}));
// free at 0 coins
await ev(() => { const s=window.__odd; s.updateCoins(-s.coins); s.pellets.forEach(p=>p.spr.destroy()); s.pellets=[]; s.pelletCooldown=0; });
await tap(500,250); await page.waitForTimeout(500);
R.freePellet = await ev(() => ({coins:window.__odd.coins, pellets:window.__odd.pellets.length}));
// pellet cap base 5
R.cap = await ev(() => { const s=window.__odd; s.updateCoins(5000);
  for(let i=0;i<9;i++) s.dropPellet(100+i*80); return s.pellets.length; });
R.capViaTap = await ev(() => { const s=window.__odd; s.pellets.forEach(p=>p.spr.destroy()); s.pellets=[];
  for(let i=0;i<5;i++) s.dropPellet(100+i*80); s.pelletCooldown=0; return s.pellets.length; });
await tap(700,250); await page.waitForTimeout(400);
R.capBlocked = await ev(() => window.__odd.pellets.length); // still 5 (tap blocked by cap)
// upgrades: buy all via buttons (312,468,624 x 38)
await ev(() => { const s=window.__odd; s.pellets.forEach(p=>p.spr.destroy()); s.pellets=[]; });
await page.screenshot({ path:'screenshots/10-upgrades.png' });
await tap(312,38); await page.waitForTimeout(300);   // pellet Lv1 (100)
await tap(468,38); await page.waitForTimeout(300);   // laser Lv1 (150)
await tap(624,38); await page.waitForTimeout(300);   // capacity Lv1 (80)
R.up1 = await ev(() => ({...window.__odd.upgrades, coins:window.__odd.coins}));
await tap(312,38); await page.waitForTimeout(300);   // pellet Lv2 (250)
await tap(468,38); await page.waitForTimeout(300);   // laser Lv2 (350)
R.up2 = await ev(() => ({...window.__odd.upgrades, coins:window.__odd.coins}));
// pellet look Lv2 = pellet2, satiety 76
R.pelletTex = await ev(() => { const s=window.__odd; s.dropPellet(480);
  const p=s.pellets[s.pellets.length-1]; const f=s.fishes[0]; f.hunger=0; f.starveT=20;
  const before=f.hunger; s.eatPellet(f,p);
  return {tex:'(dropped)', hungerGain:Math.round(f.hunger-before), starveT:f.starveT}; });
R.pelletTex2 = await ev(() => { const s=window.__odd; s.dropPellet(480);
  return s.pellets[s.pellets.length-1].spr.texture.key; });
// laser dmg Lv2 = 3
R.laser = await ev(() => { const s=window.__odd; s.spawnEnemy(); s.enemy.spr.x=480; s.enemy.spr.y=300;
  const hp0=s.enemy.hp; s.hitEnemy(480,300); return {hp0, hp1:s.enemy? s.enemy.hp : 0}; });
await ev(() => { const s=window.__odd; if(s.enemy){s.enemy.hp=3; s.hitEnemy(480,300);} });
await page.waitForTimeout(400);
R.enemyDead = await ev(() => !window.__odd.enemy);
// starvation death: accelerate
await ev(() => { const s=window.__odd; const f=s.fishes[0]; f.hunger=10; f.starveT=24.9;
  s.fishes.slice(1).forEach(x=>x.hunger=100); });
await page.waitForTimeout(900);
R.starve = await ev(() => ({fish:window.__odd.fishes.length}));
await page.screenshot({ path:'screenshots/11-faint.png' });
await page.waitForTimeout(2600);
// save persists across reload
const preSave = await ev(() => { const s=window.__odd; s.saveGame();
  return {coins:s.coins, fish:s.fishes.length, up:{...s.upgrades}, hatched:s.hatched}; });
await page.reload(); await page.waitForTimeout(2200);
R.save = { pre: preSave, post: await ev(() => { const s=window.__odd;
  return {coins:s.coins, fish:s.fishes.length, up:{...s.upgrades}, hatched:s.hatched}; }) };
// reset two-tap
const box2 = await ev(() => { const r=document.querySelector('canvas').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; });
const tap2 = async (gx,gy) => page.mouse.click(box2.x+(gx/960)*box2.w, box2.y+(gy/540)*box2.h);
await tap2(60,522); await page.waitForTimeout(400);
await tap2(60,522); await page.waitForTimeout(2500);
R.afterReset = await ev(() => { const s=window.__odd; return s?{coins:s.coins,fish:s.fishes.length,up:{...s.upgrades}}:null; });
R.errors = errors;
console.log(JSON.stringify(R,null,1));
await browser.close();

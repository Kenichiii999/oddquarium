import { chromium } from '/home/hatch/workspace/makefun/pinball-01/qa/node_modules/playwright-core/index.mjs';
const url = 'file:///home/hatch/workspace/oddquarium/index.html';
const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
const ev = (fn, arg) => page.evaluate(fn, arg);
const R = {};
await page.goto(url); await page.waitForTimeout(1800);
// fresh save
await ev(() => localStorage.removeItem('oddquarium-save-v1'));
await page.reload(); await page.waitForTimeout(2200);
const box = await ev(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; });
const tap = async (gx,gy) => page.mouse.click(box.x+(gx/960)*box.w, box.y+(gy/540)*box.h);

// --- Fishdex fresh: 3 fish owned (starting stock), mouth silhouette
await tap(712,38); await page.waitForTimeout(600);
R.dexFresh = await ev(() => ({ open: window.__odd.dexOpen, cards: window.__odd.dexState }));
// taps blocked while open: tap water center, no pellet
const pelletsBefore = await ev(() => window.__odd.pellets.length);
await tap(480,300); await page.waitForTimeout(400);
R.dexBlocksTap = await ev((pb) => window.__odd.pellets.length === pb, pelletsBefore);
// gameplay paused: time_ frozen
const t1 = await ev(() => window.__odd.time_);
await page.waitForTimeout(700);
R.dexPauses = await ev((t) => window.__odd.time_ === t, t1);
// close resumes
await tap(896,80); await page.waitForTimeout(300);
R.dexClosed = await ev(() => !window.__odd.dexOpen);
const t2 = await ev(() => window.__odd.time_);
await page.waitForTimeout(700);
R.dexResumes = await ev((t) => window.__odd.time_ > t, t2);

// --- silhouette logic: only mata hatched, mouth never seen
await ev(() => { const s=window.__odd; s.hatched={mata:2}; s.dex={mouthSeen:0,mouthKills:0}; });
await tap(712,38); await page.waitForTimeout(500);
R.dexSilhouette = await ev(() => window.__odd.dexState);
await tap(896,80); await page.waitForTimeout(300);

// --- all owned + counts, screenshot
await ev(() => { const s=window.__odd; s.hatched={mata:5,es:2,pelangi:3}; s.dex={mouthSeen:4,mouthKills:3}; s.saveGame(); });
await tap(712,38); await page.waitForTimeout(600);
R.dexAll = await ev(() => window.__odd.dexState);
await page.screenshot({ path:'screenshots/12-fishdex.png' });
await tap(896,80); await page.waitForTimeout(300);

// --- dex persists across reload (migration + save)
await page.reload(); await page.waitForTimeout(2200);
const box2 = await ev(() => { const r=document.querySelector('canvas').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; });
const tap2 = async (gx,gy) => page.mouse.click(box2.x+(gx/960)*box2.w, box2.y+(gy/540)*box2.h);
R.dexSaved = await ev(() => ({ dex: window.__odd.dex, hatched: window.__odd.hatched }));

// --- chest: tap while locked = no pellet
await ev(() => { const s=window.__odd; s.pellets.forEach(p=>p.spr.destroy()); s.pellets=[]; s.pelletCooldown=0; });
await tap2(855,459); await page.waitForTimeout(400);
R.chestLocked = await ev(() => ({ pellets: window.__odd.pellets.length, ready: window.__odd.chest.ready }));
// accelerate to ready
await ev(() => { window.__odd.chest.timer = 0.01; });
await page.waitForTimeout(900);
R.chestReady = await ev(() => ({ ready: window.__odd.chest.ready, windowT: +window.__odd.chest.windowT.toFixed(2) }));
await page.screenshot({ path:'screenshots/13-chest.png' });
// 5 taps within window -> burst 3x20 + pearl 50, no pellets
for (let i=0;i<5;i++) { await tap2(855,459); await page.waitForTimeout(130); }
await page.waitForTimeout(350);
R.chestBurst = await ev(() => ({ ready: window.__odd.chest.ready, pellets: window.__odd.pellets.length,
  drops: window.__odd.coinDrops.filter(c=>!c.dead).map(c=>({v:c.value, pearl:!!c.pearl})) }));
// collect pearl by tapping it
const pearlPos = await ev(() => { const c=window.__odd.coinDrops.find(c=>c.pearl && !c.dead);
  return c ? {x:c.spr.x, y:c.spr.y, coins:window.__odd.coins} : null; });
if (pearlPos) { await tap2(pearlPos.x, pearlPos.y); await page.waitForTimeout(400); }
R.pearlCollect = await ev((pp) => ({ before: pp && pp.coins, after: window.__odd.coins }), pearlPos);
// expiry: ready again, 1 tap, let window expire
await ev(() => { const s=window.__odd; s.coinDrops.forEach(c=>{c.dead=true;c.spr.destroy();}); s.coinDrops=[];
  s.chest.timer = 0.01; });
await page.waitForTimeout(700);
await tap2(855,459); await page.waitForTimeout(250);
R.chestTaps1 = await ev(() => window.__odd.chest.taps);
await ev(() => { window.__odd.chest.windowT = 0.01; });
await page.waitForTimeout(700);
R.chestExpired = await ev(() => ({ ready: window.__odd.chest.ready, taps: window.__odd.chest.taps,
  timer: Math.round(window.__odd.chest.timer) }));
R.errors = errors;
console.log(JSON.stringify(R,null,1));
await browser.close();

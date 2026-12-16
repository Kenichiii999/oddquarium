import { chromium } from '/home/hatch/workspace/makefun/pinball-01/qa/node_modules/playwright-core/index.mjs';
const url = 'file:///home/hatch/workspace/oddquarium/index.html';
const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
await page.goto(url);
await page.waitForTimeout(2500);
const R = {};

// 1. swim frames alternate for all species (sample textures 3s)
R.swim = await page.evaluate(async () => {
  const s = window.__odd, seen = {};
  const t0 = performance.now();
  while (performance.now() - t0 < 3000) {
    for (const f of s.fishes) (seen[f.species] ??= new Set()).add(f.spr.texture.key);
    await new Promise(r => setTimeout(r, 40));
  }
  return Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v]]));
});
await page.screenshot({ path: '/home/hatch/workspace/oddquarium/screenshots/8-anim-tank.png' });

// 2. hungry look (mata-hungry texture)
R.hungry = await page.evaluate(async () => {
  const s = window.__odd;
  const mata = s.fishes.find(f => f.species === 'mata');
  mata.hunger = 5; s.pellets.forEach(p => p.spr.destroy()); s.pellets = [];
  await new Promise(r => setTimeout(r, 400));
  return { tex: mata.spr.texture.key, hungry: mata.hungry };
});

// 3. cheek puff (mata-full) before coin drop
R.full = await page.evaluate(async () => {
  const s = window.__odd;
  const mata = s.fishes.find(f => f.species === 'mata');
  mata.hunger = 90; mata.coinTimer = 0.01;
  const coinsBefore = s.coinDrops.length;
  let sawFull = false, sawPending = false;
  const t0 = performance.now();
  while (performance.now() - t0 < 1500) {
    if (mata.spr.texture.key === 'mata-full') sawFull = true;
    if (mata.pendingCoin) sawPending = true;
    await new Promise(r => setTimeout(r, 30));
  }
  return { sawFull, sawPending, coinsBefore, coinsAfter: s.coinDrops.length };
});

// 4. pelangi glitch occurs (force timer)
R.glitch = await page.evaluate(async () => {
  const s = window.__odd;
  const p = s.fishes.find(f => f.species === 'pelangi');
  p.glitchT = 0.01;
  let saw = false;
  const t0 = performance.now();
  while (performance.now() - t0 < 1200) {
    if (p.glitch > 0) saw = true;
    await new Promise(r => setTimeout(r, 20));
  }
  return { sawGlitch: saw };
});

// 5. snail crawl frames + hide during enemy
R.snail = await page.evaluate(async () => {
  const s = window.__odd;
  const seen = new Set();
  const t0 = performance.now();
  while (performance.now() - t0 < 1600) { seen.add(s.snail.spr.texture.key); await new Promise(r => setTimeout(r, 40)); }
  return { crawlTex: [...seen] };
});
await page.evaluate(() => { window.__odd.enemyTimer = 0; });
await page.waitForTimeout(1800);
R.hide = await page.evaluate(() => {
  const s = window.__odd;
  return { enemy: !!s.enemy, hiding: s.snail.hiding, tex: s.snail.spr.texture.key };
});
await page.screenshot({ path: '/home/hatch/workspace/oddquarium/screenshots/9-snail-hide.png' });

// kill enemy by taps via API (hp loop), snail should unhide
await page.evaluate(() => { const s = window.__odd; while (s.enemy) s.hitEnemy(); });
await page.waitForTimeout(600);
R.unhide = await page.evaluate(() => {
  const s = window.__odd;
  return { enemy: !!s.enemy, hiding: s.snail.hiding, tex: s.snail.spr.texture.key, coins: s.coins, fishes: s.fishes.length };
});

console.log(JSON.stringify(R, null, 1));
console.log('ERRORS', JSON.stringify(errors));
await browser.close();

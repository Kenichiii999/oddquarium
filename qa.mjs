import { chromium } from '/home/hatch/workspace/makefun/pinball-01/qa/node_modules/playwright-core/index.mjs';

const url = 'file:///home/hatch/workspace/oddquarium/index.html';
const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

await page.goto(url);
await page.waitForTimeout(2500);

const state1 = await page.evaluate(() => {
  const s = window.__odd;
  return s ? { fishes: s.fishes.map(f => f.species), coins: s.coins, snail: !!s.snail } : null;
});
console.log('STATE1', JSON.stringify(state1));
await page.screenshot({ path: '/home/hatch/workspace/oddquarium/screenshots/1-tank-start.png' });

// tap in tank several times to drop pellets (canvas is centered, FIT scale)
const box = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  const r = c.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
console.log('CANVAS', JSON.stringify(box));
const tapGame = async (gx, gy) => {
  await page.mouse.click(box.x + (gx / 960) * box.w, box.y + (gy / 540) * box.h);
};
await tapGame(300, 250); await page.waitForTimeout(400);
await tapGame(520, 250); await page.waitForTimeout(400);
await tapGame(680, 250); await page.waitForTimeout(2500);
const pellets = await page.evaluate(() => window.__odd.pellets.length);
console.log('PELLETS after taps (some may be eaten):', pellets);
await page.screenshot({ path: '/home/hatch/workspace/oddquarium/screenshots/2-feeding.png' });

// force coin drops + collect one by tapping it
await page.evaluate(() => {
  const s = window.__odd;
  s.dropCoin(400, 300, 10, false);
  s.dropCoin(600, 280, 30, true);
});
await page.waitForTimeout(600);
const coinsBefore = await page.evaluate(() => window.__odd.coins);
await tapGame(400, 335); // coin sank a bit
await page.waitForTimeout(600);
const coinsAfter = await page.evaluate(() => window.__odd.coins);
console.log('COINS before/after tap-collect:', coinsBefore, coinsAfter);

// buy egg (button at game coords ~842,38)
const fishBefore = await page.evaluate(() => window.__odd.fishes.length);
await tapGame(842, 38);
await page.waitForTimeout(2600);
const fishAfter = await page.evaluate(() => window.__odd.fishes.length);
console.log('FISH before/after egg:', fishBefore, fishAfter);
await page.screenshot({ path: '/home/hatch/workspace/oddquarium/screenshots/3-after-egg.png' });

// spawn enemy now, screenshot, tap it to death
await page.evaluate(() => { window.__odd.enemyTimer = 0; });
// headless runs slow: wait until enemy is actually on-screen before tapping
for (let i = 0; i < 40; i++) {
  const x = await page.evaluate(() => window.__odd.enemy ? window.__odd.enemy.spr.x : null);
  if (x !== null && x > 160 && x < 800) break;
  await page.waitForTimeout(500);
}
const enemyState = await page.evaluate(() => {
  const s = window.__odd;
  return s.enemy ? { hp: s.enemy.hp, x: Math.round(s.enemy.spr.x), y: Math.round(s.enemy.spr.y) } : null;
});
console.log('ENEMY', JSON.stringify(enemyState));
await page.screenshot({ path: '/home/hatch/workspace/oddquarium/screenshots/4-enemy.png' });

for (let i = 0; i < 16; i++) {
  const pos = await page.evaluate(() => {
    const s = window.__odd;
    return s.enemy ? { x: s.enemy.spr.x, y: s.enemy.spr.y } : null;
  });
  if (!pos) break;
  await tapGame(pos.x, pos.y);
  await page.waitForTimeout(160);
}
await page.waitForTimeout(800);
const afterFight = await page.evaluate(() => {
  const s = window.__odd;
  return { enemy: !!s.enemy, fishes: s.fishes.length, coins: s.coins, coinDrops: s.coinDrops.length };
});
console.log('AFTER FIGHT', JSON.stringify(afterFight));
await page.screenshot({ path: '/home/hatch/workspace/oddquarium/screenshots/5-after-fight.png' });

console.log('CONSOLE ERRORS:', errors.length ? errors : 'none');
await browser.close();

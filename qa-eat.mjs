import { chromium } from '/home/hatch/workspace/makefun/pinball-01/qa/node_modules/playwright-core/index.mjs';

const url = 'file:///home/hatch/workspace/oddquarium/index.html';
const browser = await chromium.launch({ executablePath: '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

await page.goto(url);
await page.waitForTimeout(2500);

// Seed a feeding moment: put a pellet right in front of the first Mata Tiga,
// make it hungry, freeze enemy timer far away.
const setup = await page.evaluate(() => {
  const s = window.__odd;
  s.enemyTimer = 9999;
  const f = s.fishes.find(x => x.species === 'mata');
  for (const o of s.fishes) if (o !== f) { o.hunger = 100; o.spr.x = 120; o.spr.y = 430; }
  f.hunger = 40; f.spr.x = 380; f.spr.y = 280; f.vx = 0; f.vy = 0;
  s.dropPellet(470);
  const p = s.pellets[s.pellets.length - 1];
  p.spr.y = 280; p.vy = 6; // slow sink so the chomp is capturable
  return { fish: { x: f.spr.x, y: f.spr.y }, pellets: s.pellets.length };
});
console.log('SETUP', JSON.stringify(setup));

// Poll fast for the chomp (mouth open / eat texture), screenshot mid-chomp
let shot = null;
for (let i = 0; i < 60; i++) {
  const st = await page.evaluate(() => {
    const s = window.__odd;
    const f = s.fishes.find(x => x.species === 'mata');
    return { tex: f.spr.texture.key, mouthOpen: f.mouthOpen, eatT: +f.eatT.toFixed(3),
             hunger: Math.round(f.hunger), pellets: s.pellets.length,
             x: Math.round(f.spr.x), y: Math.round(f.spr.y) };
  });
  if (st.eatT > 0.05 && st.mouthOpen) {
    await page.screenshot({ path: '/home/hatch/workspace/oddquarium/screenshots/6-eating.png' });
    shot = st; break;
  }
  if (st.mouthOpen && !shot) shot = { ...st, note: 'approach-open only' };
  await page.waitForTimeout(50);
}
console.log('CHOMP', JSON.stringify(shot));

await page.waitForTimeout(900);
const after = await page.evaluate(() => {
  const s = window.__odd;
  const f = s.fishes.find(x => x.species === 'mata');
  return { tex: f.spr.texture.key, mouthOpen: f.mouthOpen, eatT: +f.eatT.toFixed(3),
           hunger: Math.round(f.hunger), pellets: s.pellets.length, growth: +f.growth.toFixed(3) };
});
console.log('AFTER EAT', JSON.stringify(after));

// Pelangi eating texture check: force eatT and read texture over a hue cycle
const pel = await page.evaluate(async () => {
  const s = window.__odd;
  const f = s.fishes.find(x => x.species === 'pelangi');
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    f.eatT = 0.3; // keep mouth open
    await new Promise(r => setTimeout(r, 180));
    seen.add(f.spr.texture.key);
  }
  f.eatT = 0;
  return [...seen];
});
console.log('PELANGI EAT TEXTURES', JSON.stringify(pel));

console.log('CONSOLE ERRORS:', errors.length ? errors : 'none');
await browser.close();

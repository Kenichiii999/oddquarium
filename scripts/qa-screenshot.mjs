#!/usr/bin/env node
/**
 * QA headless screenshot Oddquarium Adventure 1.0.0.
 *
 * Serve folder build lokal (atau pakai --url preview), buka tiap scene
 * di Chromium headless, screenshot, dan kumpulkan console error /
 * pageerror / request gagal (aset 404). Exit 1 bila ada error.
 *
 * Scene default: menu + stage 1-6 lewat query `?stage=N`.
 * INTEGRASI KOORDINATOR: game harus menghormati `?stage=N` (langsung
 * masuk stage N, save QA terpisah) ATAU menyediakan hook
 * `window.__oddquariumQA.gotoStage(n)` — script mencoba hook dulu,
 * fallback ke query. Tanpa keduanya, screenshot stage = menu semua
 * (ketahuan dari report: judul/URL sama, cek manual).
 *
 * Contoh:
 *   node scripts/qa-screenshot.mjs                     # lokal, 1280x720
 *   node scripts/qa-screenshot.mjs --phone             # + viewport HP landscape 844x390
 *   node scripts/qa-screenshot.mjs --url https://oddquarium-adventure.vercel.app
 *   node scripts/qa-screenshot.mjs --root DIR --out DIR --wait 4000
 *   node scripts/qa-screenshot.mjs --shots "menu:/,fishdex:/?scene=fishdex"
 */
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const flag = (name) => args.includes(name);

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(opt('--root', join(scriptDir, '..')));
const waitMs = Number(opt('--wait', '3500'));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = resolve(opt('--out', join(root, 'qa', 'screenshots', stamp)));

// --- playwright-core: pakai yang sudah ada di workspace, jangan install baru
function loadPlaywrightCore() {
  const candidates = [
    process.env.PLAYWRIGHT_CORE,
    join(homedir(), 'workspace/custom-skills/teardown/node_modules/playwright-core'),
    join(homedir(), 'workspace/lemo-opuscar/node_modules/playwright-core'),
    'playwright-core',
    'playwright',
  ].filter(Boolean);
  const require = createRequire(import.meta.url);
  for (const c of candidates) {
    try { return require(c); } catch { /* coba berikutnya */ }
  }
  throw new Error('playwright-core tidak ditemukan; set env PLAYWRIGHT_CORE ke path modulnya');
}

// --- Chromium: binary cache Playwright yang sudah terunduh
function findChromium() {
  if (process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH)) return process.env.CHROMIUM_PATH;
  const cache = join(homedir(), '.cache/ms-playwright');
  if (existsSync(cache)) {
    const dirs = readdirSync(cache).filter((d) => d.startsWith('chromium')).sort().reverse();
    for (const d of dirs) {
      for (const rel of ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-linux/headless_shell']) {
        const p = join(cache, d, rel);
        if (existsSync(p)) return p;
      }
    }
  }
  return undefined; // biarkan playwright-core mencari sendiri
}

// --- static server mini untuk root build lokal
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon',
};
function serve(dir) {
  return new Promise((res) => {
    const server = createServer((req, resp) => {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path === '/') path = '/index.html';
      const file = join(dir, path);
      if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) {
        resp.writeHead(404); resp.end('not found'); return;
      }
      resp.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
      resp.end(readFileSync(file));
    });
    server.listen(0, '127.0.0.1', () => res({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

const DEFAULT_SHOTS = [
  ['menu', '/'],
  ...[1, 2, 3, 4, 5, 6].map((n) => [`stage${n}`, `/?stage=${n}`]),
];
const shots = opt('--shots', null)
  ? opt('--shots').split(',').map((s) => { const i = s.indexOf(':'); return [s.slice(0, i), s.slice(i + 1)]; })
  : DEFAULT_SHOTS;
const viewports = [{ name: '1280x720', width: 1280, height: 720 }];
if (flag('--phone')) viewports.push({ name: 'phone-844x390', width: 844, height: 390 });

async function main() {
  if (!opt('--url', null) && !existsSync(join(root, 'index.html'))) {
    console.error(`index.html tidak ada di ${root} — build belum terintegrasi?`);
    process.exit(2);
  }
  mkdirSync(outDir, { recursive: true });
  const { chromium } = loadPlaywrightCore();
  const executablePath = findChromium();
  console.log('chromium:', executablePath || '(default playwright-core)');
  const browser = await chromium.launch({
    executablePath,
    args: ['--no-sandbox', '--use-gl=swiftshader', '--autoplay-policy=no-user-gesture-required'],
  });

  let server = null;
  let base = opt('--url', null);
  if (!base) ({ server, base } = await serve(root));
  console.log('base:', base, '| output:', outDir);

  const report = { base, root, startedAt: new Date().toISOString(), shots: [], errors: [] };
  for (const vp of viewports) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    let current = '(boot)';
    page.on('console', (m) => {
      if (m.type() === 'error') report.errors.push({ shot: current, viewport: vp.name, kind: 'console', text: m.text() });
    });
    page.on('pageerror', (e) => report.errors.push({ shot: current, viewport: vp.name, kind: 'pageerror', text: String(e) }));
    page.on('requestfailed', (r) => report.errors.push({ shot: current, viewport: vp.name, kind: 'requestfailed', text: `${r.url()} ${r.failure()?.errorText}` }));
    page.on('response', (r) => {
      if (r.status() >= 400) report.errors.push({ shot: current, viewport: vp.name, kind: `http-${r.status()}`, text: r.url() });
    });

    for (const [name, path] of shots) {
      current = name;
      const url = base.replace(/\/$/, '') + path;
      const t0 = Date.now();
      try {
        await page.goto(url, { waitUntil: 'load', timeout: 30000 });
        // Hook integrasi (opsional): lompat stage tanpa reload bila tersedia.
        const stageMatch = path.match(/[?&]stage=(\d)/);
        if (stageMatch) {
          await page.evaluate((n) => window.__oddquariumQA?.gotoStage?.(n), Number(stageMatch[1]))
            .catch(() => {});
        }
        await page.waitForSelector('canvas', { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(waitMs);
        const file = join(outDir, `${name}-${vp.name}.png`);
        await page.screenshot({ path: file });
        const hasCanvas = await page.evaluate(() => !!document.querySelector('canvas'));
        report.shots.push({ name, viewport: vp.name, url, file, ms: Date.now() - t0, hasCanvas });
        console.log(`  ${name} [${vp.name}] -> ${file} (${Date.now() - t0}ms, canvas=${hasCanvas})`);
      } catch (e) {
        report.errors.push({ shot: name, viewport: vp.name, kind: 'shot-failed', text: String(e) });
        console.error(`  ${name} [${vp.name}] GAGAL: ${e.message}`);
      }
    }
    await page.close();
  }

  await browser.close();
  server?.close();
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`\nselesai: ${report.shots.length} screenshot, ${report.errors.length} error`);
  for (const e of report.errors.slice(0, 30)) console.log(`  [${e.kind}] ${e.shot}/${e.viewport}: ${e.text}`);
  console.log('report:', join(outDir, 'report.json'));
  process.exit(report.errors.length && !flag('--allow-errors') ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });

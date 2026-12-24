// Screenshot staged scenes (?shot=cover|warden|map|finale&seed=7) at
// 1280x720 JPEG <=256KiB via headless Chromium (playwright if resolvable,
// else the npx cache copy). Fails on any console error. Run: node tools/shots.mjs
import { createServer } from 'node:http';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { homedir } from 'node:os';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = join(here, '..');
const shots = JSON.parse(readFileSync(join(repo, 'shots.json'), 'utf8'));

async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* fall through */ }
  const cache = join(homedir(), '.npm', '_npx');
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache)) {
      const entry = join(cache, dir, 'node_modules', 'playwright', 'index.mjs');
      if (existsSync(entry)) return import(pathToFileURL(entry).href);
    }
  }
  throw new Error('playwright not found (npm i -D playwright, or npx playwright)');
}
function chromiumPath() {
  const base = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(base)) {
    for (const dir of readdirSync(base).sort().reverse()) {
      const exe = join(base, dir, 'chrome-linux64', 'chrome');
      if (dir.startsWith('chromium-') && existsSync(exe)) return exe;
    }
  }
  return undefined;
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const file = join(repo, 'game', rel);
  try {
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
let errors = 0;
page.on('console', msg => { if (msg.type() === 'error') { errors++; console.error('console error:', msg.text()); } });
page.on('pageerror', err => { errors++; console.error('page error:', err.message); });
for (const shot of shots) {
  await page.goto(`http://127.0.0.1:${port}/${shot.query}`, { waitUntil: 'load' });
  await page.waitForTimeout(350);
  const out = join(repo, 'screenshots', shot.name);
  await page.screenshot({ path: out, type: 'jpeg', quality: 86 });
  const bytes = statSync(out).size;
  console.log(`${shot.name}: ${bytes} bytes${bytes > 262144 ? '  OVER 262144!' : ''}`);
  if (bytes > 262144) errors++;
}
await browser.close();
server.close();
if (errors) { console.error(`shots: ${errors} error(s)`); process.exit(1); }
console.log('shots: all 4 captured, no console errors');

// Render frame deterministik dari scene HTML/Three.js.
// Scene wajib mengekspos window.setTime(t) dan window.__ready === true.
//
// Env:
//   SCENE     folder scene di scenes/ (default: ucok-prototype-v3)
//   DURATION  durasi detik (default: 12)
//   FPS       frame per detik (default: 24)
//   WIDTH/HEIGHT  ukuran frame (default: 720x1280)
//   WORKERS   jumlah page paralel (default: 4)
//   OUT_DIR   folder frame (default: frames)
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const root = process.cwd();
const scene = process.env.SCENE || 'ucok-prototype-v3';
const duration = parseFloat(process.env.DURATION || '12');
const fps = parseInt(process.env.FPS || '24', 10);
const width = parseInt(process.env.WIDTH || '720', 10);
const height = parseInt(process.env.HEIGHT || '1280', 10);
const workers = Math.max(1, parseInt(process.env.WORKERS || '4', 10));
const outDir = process.env.OUT_DIR || 'frames';
const total = Math.round(duration * fps);
const sleep = ms => new Promise(r => setTimeout(r, ms));

console.log(`render: scene=${scene} ${width}x${height} ${fps}fps ${duration}s = ${total} frame, ${workers} worker`);

const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root)) { res.writeHead(403); res.end(); return; }
  fs.readFile(p, (e, d) => {
    if (e) { res.writeHead(404); console.log('404', req.url); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    res.end(d);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/scenes/${scene}/index.html?w=${width}&h=${height}`;
console.log('url:', url);

fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({
  headless: true,
  protocolTimeout: 0,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu-sandbox',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    `--window-size=${width + 40},${height + 80}`,
  ],
});
console.log('browser:', await browser.version());
browser.on('disconnected', () => console.log('browser disconnected'));

const t0 = Date.now();
let done = 0;

async function openPage(id) {
  const page = await browser.newPage();
  page.setDefaultTimeout(0);
  page.setDefaultNavigationTimeout(0);
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log(`[worker ${id} pageerror]`, e.message));
  page.on('console', m => { if (m.type() === 'error') console.log(`[worker ${id} console]`, m.text()); });
  page.on('requestfailed', r => console.log(`[worker ${id} reqfail]`, r.url(), r.failure()?.errorText));
  page.on('error', e => console.log(`[worker ${id} crash]`, e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 0 });
  await page.waitForFunction('window.__ready === true && typeof window.setTime === "function"', { timeout: 0, polling: 500 });
  console.log(`[worker ${id}] scene ready (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  return page;
}

async function worker(id) {
  // Stagger start supaya compile shader SwiftShader tidak menumpuk bersamaan.
  await sleep(id * 3000);
  let page = await openPage(id);
  for (let i = id; i < total; i += workers) {
    const file = path.join(outDir, `f${String(i).padStart(4, '0')}.jpg`);
    if (!fs.existsSync(file)) {
      let ok = false;
      for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
        try {
          await page.evaluate(t => window.setTime(t), i / fps);
          await page.screenshot({ path: file, type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width, height }, timeout: 0 });
          ok = true;
        } catch (e) {
          console.log(`[worker ${id}] frame ${i} attempt ${attempt} gagal: ${e.message}`);
          try { await page.close(); } catch {}
          if (attempt < 3) page = await openPage(id);
        }
      }
      if (!ok) throw new Error(`frame ${i} gagal setelah 3 attempt`);
    }
    done++;
    if (done % 12 === 0 || done === total) {
      const el = (Date.now() - t0) / 1000;
      console.log(`frame ${done}/${total} (${el.toFixed(1)}s, ${(done / el * 60).toFixed(1)} frame/menit)`);
    }
  }
  await page.close();
}

try {
  await Promise.all(Array.from({ length: workers }, (_, i) => worker(i)));
} finally {
  await browser.close().catch(() => {});
  server.close();
}
console.log(`SELESAI ${total} frame dalam ${((Date.now() - t0) / 1000).toFixed(1)} detik (${workers} worker)`);

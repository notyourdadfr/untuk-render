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

const MIME = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root)) { res.writeHead(403); res.end(); return; }
  fs.readFile(p, (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    res.end(d);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/scenes/${scene}/index.html?w=${width}&h=${height}`;

fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    `--window-size=${width + 40},${height + 80}`,
  ],
});

const t0 = Date.now();
let done = 0;
async function worker(id) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.log(`[worker ${id} pageerror]`, e.message));
  await page.goto(url, { waitUntil: 'load', timeout: 240000 });
  await page.waitForFunction('window.__ready === true && typeof window.setTime === "function"', { timeout: 240000 });
  for (let i = id; i < total; i += workers) {
    const file = path.join(outDir, `f${String(i).padStart(4, '0')}.jpg`);
    if (!fs.existsSync(file)) {
      await page.evaluate(t => window.setTime(t), i / fps);
      await page.screenshot({ path: file, type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width, height } });
    }
    done++;
    if (done % 48 === 0 || done === total) {
      const el = (Date.now() - t0) / 1000;
      console.log(`frame ${done}/${total} (${el.toFixed(1)}s, ${(done / el * 60).toFixed(1)} frame/menit)`);
    }
  }
  await page.close();
}

await Promise.all(Array.from({ length: workers }, (_, i) => worker(i)));
await browser.close();
server.close();
console.log(`SELESAI ${total} frame dalam ${((Date.now() - t0) / 1000).toFixed(1)} detik (${workers} worker)`);

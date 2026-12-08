import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = resolve(__dirname, '../dist');
const outDir = resolve(__dirname, '../../../docs/qa/ui');
mkdirSync(outDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json'
};

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error('Chrome atau Edge tidak ditemukan.');
}

function startStaticServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = join(distDir, rel);
      const target = existsSync(full) && statSync(full).isFile() ? full : join(distDir, 'index.html');
      const body = readFileSync(target);
      res.writeHead(200, { 'Content-Type': MIME[extname(target)] || 'application/octet-stream' });
      res.end(body);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, port: addr.port });
    });
  });
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    this.ws.close();
  }
}

async function waitForWsUrl(port) {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* tunggu browser siap */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('CDP endpoint tidak merespons.');
}

const CAPTURES = [
  { file: 'mobile-320-light-focus.png', width: 320, height: 680, query: '?theme=light&tab=focus' },
  { file: 'mobile-375-light-timeline.png', width: 375, height: 812, query: '?theme=light&tab=timeline' },
  { file: 'mobile-390-dark-inbox.png', width: 390, height: 844, query: '?theme=dark&tab=inbox' },
  { file: 'mobile-390-dark-focus.png', width: 390, height: 844, query: '?theme=dark&tab=focus' },
  { file: 'web-dashboard-780-light.png', width: 780, height: 900, query: '?theme=light&tab=focus' },
  { file: 'web-dashboard-1280-light-focus.png', width: 1280, height: 840, query: '?theme=light&tab=focus' },
  { file: 'web-dashboard-1280-dark-timeline.png', width: 1280, height: 840, query: '?theme=dark&tab=timeline' },
  { file: 'web-dashboard-1440-dark-settings.png', width: 1440, height: 900, query: '?theme=dark&tab=settings' }
];

const { server, port } = await startStaticServer();
const browserPath = findBrowser();
const debugPort = 9229;
const proc = spawn(
  browserPath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${debugPort}`,
    `http://127.0.0.1:${port}/`
  ],
  { stdio: 'ignore' }
);

const report = [];
try {
  const wsUrl = await waitForWsUrl(debugPort);
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  const cdp = new CdpClient(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  for (const cap of CAPTURES) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: cap.width,
      height: cap.height,
      deviceScaleFactor: 2,
      mobile: cap.width < 768
    });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${cap.query}` });
    await new Promise((r) => setTimeout(r, 650));

    const evalRes = await cdp.send('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        const buttons = Array.from(document.querySelectorAll('button, a, input[type="checkbox"]'))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
          });
        const small = buttons
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const isSmallControl = el.matches('input[type="checkbox"], .radar-day, .link-btn--title');
            return !isSmallControl && (r.width < 43.5 || r.height < 43.5);
          })
          .map((el) => ({ text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30), w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) }));
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          overflow,
          theme: document.documentElement.dataset.theme,
          smallControls: small
        };
      })()`
    });

    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(resolve(outDir, cap.file), Buffer.from(shot.data, 'base64'));

    const metrics = evalRes.result.value;
    report.push({ ...cap, ...metrics });
    console.log(
      `${cap.file} (${cap.width}x${cap.height}, ${metrics.theme}): overflow=${metrics.overflow}px, smallControls=${metrics.smallControls.length}`
    );
  }
  cdp.close();
} finally {
  proc.kill();
  server.close();
}

const bad = report.filter((r) => r.overflow > 0);
if (bad.length > 0) {
  console.error('Horizontal overflow detected:', bad);
  process.exit(1);
}

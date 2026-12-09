import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '../public/icons');
mkdirSync(outDir, { recursive: true });

/** Encoder PNG minimal tanpa dependensi eksternal (RGBA 8-bit). */
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, 'ascii');
  const body = Buffer.concat([tag, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function renderIcon(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.78 : 1;
  const ringR = size * 0.27 * scale;
  const stroke = size * 0.052 * scale;
  const cornerR = maskable ? 0 : size * 0.22;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      let alpha = 255;

      if (!maskable && cornerR > 0) {
        const rx = Math.max(0, Math.abs(x + 0.5 - cx) - (cx - cornerR));
        const ry = Math.max(0, Math.abs(y + 0.5 - cy) - (cy - cornerR));
        const d = Math.hypot(rx, ry) - cornerR;
        if (d > 0.75) alpha = 0;
        else if (d > -0.75) alpha = Math.round(((0.75 - d) / 1.5) * 255);
      }

      if (alpha === 0) continue;

      // Base teal #0f766e with subtle top-left glass sheen
      const t = (x + y) / (size * 2);
      let r = Math.round(15 + (1 - t) * 14);
      let g = Math.round(118 + (1 - t) * 34);
      let b = Math.round(110 + (1 - t) * 28);

      const dCenter = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const dRing = Math.abs(dCenter - ringR) - stroke / 2;
      const dHour = distToSegment(x + 0.5, y + 0.5, cx, cy, cx, cy - ringR * 0.62) - stroke / 2;
      const dMin = distToSegment(x + 0.5, y + 0.5, cx, cy, cx + ringR * 0.48, cy + ringR * 0.28) - stroke / 2;
      const dDot = dCenter - stroke * 0.68;
      const dGlyph = Math.min(dRing, dHour, dMin, dDot);

      if (dGlyph < 0.75) {
        const cov = dGlyph <= -0.75 ? 1 : (0.75 - dGlyph) / 1.5;
        r = Math.round(r * (1 - cov) + 247 * cov);
        g = Math.round(g * (1 - cov) + 251 * cov);
        b = Math.round(b * (1 - cov) + 252 * cov);
      }

      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = alpha;
    }
  }
  return encodePng(size, size, rgba);
}

const specs = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true]
];

for (const [name, size, maskable] of specs) {
  const png = renderIcon(size, maskable);
  writeFileSync(resolve(outDir, name), png);
  console.log(`Generated ${name} (${size}x${size}, ${png.length} bytes)`);
}

// Kadro Takip — PNG ikon üretici (bağımlılıksız). Çalıştırma: node tools/make-icons.mjs
// icons/icon.svg ile aynı çizimi işaretli mesafe fonksiyonlarıyla rasterleştirir.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'icons');
const BRAND = [12, 87, 81], WHITE = [255, 255, 255], SUN = [242, 107, 43], TOP = [22, 112, 106], END = [8, 50, 48];

const sdRoundRect = (px, py, cx, cy, hw, hh, r) => {
  const qx = Math.abs(px - cx) - (hw - r), qy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const sdSeg = (px, py, ax, ay, bx, by) => {
  const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
  return Math.hypot(wx - t * vx, wy - t * vy);
};
// 512 birimlik tuvalde bir noktanın rengi
function colorAt(x, y) {
  const t = Math.max(0, Math.min(1, (x * 0.55 + y) / (512 * (0.55 * 0.55 + 1))));
  const base = TOP.map((v, i) => v + (END[i] - v) * t);
  let c = base;
  const notch = Math.min(Math.hypot(x - 144, y - 325), Math.hypot(x - 368, y - 325)) <= 27;
  if (!notch && sdRoundRect(x, y, 256, 256, 112, 140, 34) <= 0) c = WHITE;
  for (let k = 0; k < 6; k++) if (Math.hypot(x - (194.5 + k * 24.6), y - 325) <= 5) c = [172, 199, 197]; // koparma çizgisi
  if (Math.min(sdSeg(x, y, 204, 218, 242, 256), sdSeg(x, y, 242, 256, 310, 180)) <= 15) c = BRAND;
  const d = Math.hypot(x - 366, y - 128);
  if (d <= 50) c = base;
  if (d <= 35) c = SUN;
  return c;
}
function render(size) {
  const S = 4, k = 512 / size, raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const c = colorAt((x + (sx + 0.5) / S) * k, (y + (sy + 0.5) / S) * k);
        r += c[0]; g += c[1]; b += c[2];
      }
      const o = row + 1 + x * 3, n = S * S;
      raw[o] = Math.round(r / n); raw[o + 1] = Math.round(g / n); raw[o + 2] = Math.round(b / n);
    }
  }
  return raw;
}
function chunk(type, data) {
  const head = Buffer.alloc(4); head.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([head, body, crc]);
}
function png(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(render(size), { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}
mkdirSync(OUT, { recursive: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(join(OUT, name), png(size));
  console.log('yazıldı:', name);
}

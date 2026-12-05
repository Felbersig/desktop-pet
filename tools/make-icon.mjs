// Builds assets/clawd.ico (+ clawd.png) from the same pixel sprite the app draws.
// Usage: node tools/make-icon.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctxVm = vm.createContext({ Math });
vm.runInContext(
  fs.readFileSync(path.join(root, 'src/renderer/sprites.js'), 'utf8') + '\nthis.lib = { PixelBuffer, drawClawd, GW, GH };',
  ctxVm,
);
const { PixelBuffer, drawClawd, GW, GH } = ctxVm.lib;

// Fake 2D context that rasterizes the 1:1 grid into RGBA
const grid = new Uint8Array(GW * GH * 4);
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const fake = {
  fillStyle: '#000000',
  clearRect() {},
  fillRect(x, y) {
    if (!this.fillStyle.startsWith('#')) return;
    grid.set([...hex(this.fillStyle), 255], (y * GW + x) * 4);
  },
};
const buf = new PixelBuffer(GW, GH);
buf.clear();
drawClawd(buf, { eyes: 'open', look: [0, 0] });
buf.under.fill(null); // no ground shadow on the icon
buf.render(fake, 1);

// crop to the sprite, pad to a square
let x0 = GW, y0 = GH, x1 = 0, y1 = 0;
for (let y = 0; y < GH; y++)
  for (let x = 0; x < GW; x++)
    if (grid[(y * GW + x) * 4 + 3]) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
const side = Math.max(x1 - x0 + 1, y1 - y0 + 1);
const ox = Math.floor((side - (x1 - x0 + 1)) / 2);
const oy = Math.floor((side - (y1 - y0 + 1)) / 2);
const pixel = (sx, sy) => {
  const gx = sx - ox + x0, gy = sy - oy + y0;
  if (gx < x0 || gx > x1 || gy < y0 || gy > y1) return [0, 0, 0, 0];
  return [...grid.subarray((gy * GW + gx) * 4, (gy * GW + gx) * 4 + 4)];
};

// integer upscale (crisp pixels) when it fills the icon, otherwise nearest-neighbour to full size
function image(size) {
  const out = Buffer.alloc(size * size * 4);
  let k = Math.floor(size / side);
  if (k * side < size * 0.85) k = size / side;
  const off = Math.floor((size - side * k) / 2);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sx = Math.floor((x - off) / k);
      const sy = Math.floor((y - off) / k);
      if (sx < 0 || sy < 0 || sx >= side || sy >= side) continue;
      out.set(pixel(sx, sy), (y * size + x) * 4);
    }
  return out;
}

function png(size, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = sizes.map((s) => png(s, image(s)));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + i * 16;
  header[e] = s % 256;
  header[e + 1] = s % 256;
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(pngs[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += pngs[i].length;
});

const dir = path.join(root, 'assets');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'clawd.ico'), Buffer.concat([header, ...pngs]));
fs.writeFileSync(path.join(dir, 'clawd.png'), pngs.at(-1));
console.log(`assets/clawd.ico (${sizes.join(', ')}) — sprite ${x1 - x0 + 1}x${y1 - y0 + 1} in ${side}x${side}`);

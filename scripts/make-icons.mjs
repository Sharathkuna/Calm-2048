// Generates the app icon and splash PNGs into ./assets using only Node built-ins.
// Design: a 2x2 grid of soft rounded tiles in the game's calm sage → slate ramp.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BG_LIGHT = hex("#F4F1EC");
const BG_DARK = hex("#1B1C1E");
const TILES = ["#C4D8C1", "#92B9AC", "#679693", "#476373"].map(hex);

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  let o = 0;
  for (let y = 0; y < size; y++) {
    raw[o++] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5);
      raw[o++] = r; raw[o++] = g; raw[o++] = b; raw[o++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Coverage (0..1) of a rounded rect at point, with 1px anti-aliasing.
function roundRect(x, y, rx, ry, w, h, rad) {
  const cx = Math.min(Math.max(x, rx + rad), rx + w - rad);
  const cy = Math.min(Math.max(y, ry + rad), ry + h - rad);
  const d = Math.hypot(x - cx, y - cy) - rad;
  return Math.min(1, Math.max(0, 0.5 - d));
}

// Draws the 2x2 tile mark centred, occupying `frac` of the canvas.
function mark(size, frac, bg) {
  const total = size * frac;
  const gap = total * 0.08;
  const tile = (total - gap) / 2;
  const x0 = (size - total) / 2;
  const rad = tile * 0.22;
  return (x, y) => {
    let col = bg ? [...bg, 255] : [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const tx = x0 + (i % 2) * (tile + gap);
      const ty = x0 + Math.floor(i / 2) * (tile + gap);
      const a = roundRect(x, y, tx, ty, tile, tile, rad);
      if (a > 0) {
        const t = TILES[i];
        const ba = col[3] / 255;
        const outA = a + ba * (1 - a);
        col = [
          Math.round((t[0] * a + col[0] * ba * (1 - a)) / outA),
          Math.round((t[1] * a + col[1] * ba * (1 - a)) / outA),
          Math.round((t[2] * a + col[2] * ba * (1 - a)) / outA),
          Math.round(outA * 255),
        ];
      }
    }
    return col;
  };
}

mkdirSync("assets", { recursive: true });
writeFileSync("assets/icon-only.png", png(1024, mark(1024, 0.6, BG_LIGHT)));
writeFileSync("assets/icon-foreground.png", png(1024, mark(1024, 0.42, null)));
writeFileSync("assets/icon-background.png", png(1024, () => [...BG_LIGHT, 255]));
writeFileSync("assets/splash.png", png(2732, mark(2732, 0.16, BG_LIGHT)));
writeFileSync("assets/splash-dark.png", png(2732, mark(2732, 0.16, BG_DARK)));
console.log("icons written to ./assets");

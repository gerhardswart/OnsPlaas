// Draws the Ons Plaas app icons (a red barn on a green hill under a blue sky)
// and writes them as PNG files, with no dependencies. Run: npm run icons
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      // 4x supersampling for smooth edges
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < 2; sy++)
        for (let sx = 0; sx < 2; sx++) {
          const [pr, pg, pb, pa] = pixel((x + (sx + 0.5) / 2) / size, (y + (sy + 0.5) / 2) / size);
          r += pr * pa; g += pg * pa; b += pb * pa; a += pa;
        }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = a ? r / a : 0; raw[o + 1] = a ? g / a : 0; raw[o + 2] = a ? b / a : 0; raw[o + 3] = (a / 4) * 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
// scene in 0..1 coordinates; `pad` shrinks the art for maskable icons
function scene(pad, round) {
  return (u, v) => {
    if (round) {
      const dx = u - 0.5, dy = v - 0.5;
      const r = 0.5, k = 0.22; // rounded square
      const ax = Math.max(Math.abs(dx) - (r - k), 0), ay = Math.max(Math.abs(dy) - (r - k), 0);
      if (ax * ax + ay * ay > k * k) return [0, 0, 0, 0];
    }
    const x = (u - pad) / (1 - 2 * pad), y = (v - pad) / (1 - 2 * pad);
    let c = rgb(0x9fd3e8);
    if (Math.hypot(x - 0.78, y - 0.2) < 0.1) c = rgb(0xf0c23b);
    const hill = 0.68 - 0.08 * Math.cos((x - 0.5) * 3);
    if (y > hill) c = rgb(0x8cc66b);
    if (y > 0.86) c = rgb(0x6fae52);
    // barn
    const bx0 = 0.3, bx1 = 0.7, wall = 0.5, base = 0.8;
    if (x > bx0 && x < bx1 && y > wall && y < base) c = rgb(0xc4473a);
    const roofTop = 0.3;
    if (y >= roofTop && y <= wall + 0.02) {
      const t = (y - roofTop) / (wall + 0.02 - roofTop);
      const half = 0.06 + t * 0.18;
      if (Math.abs(x - 0.5) < half) c = rgb(0xa8432f);
    }
    // door with cross
    if (x > 0.42 && x < 0.58 && y > 0.62 && y < base) {
      c = rgb(0x9e3a2f);
      const lx = (x - 0.42) / 0.16, ly = (y - 0.62) / 0.18;
      if (Math.abs(lx - ly) < 0.12 || Math.abs(lx - (1 - ly)) < 0.12) c = rgb(0xfff3e0);
    }
    if (((x > 0.405 && x < 0.42) || (x > 0.58 && x < 0.595)) && y > 0.6 && y < base) c = rgb(0xfff3e0);
    if (Math.abs(y - 0.61) < 0.012 && x > 0.405 && x < 0.595) c = rgb(0xfff3e0);
    // loft window
    if (Math.hypot(x - 0.5, y - 0.43) < 0.045) c = rgb(0xfff3e0);
    if (Math.hypot(x - 0.5, y - 0.43) < 0.03) c = rgb(0xead484);
    return [...c, 1];
  };
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', png(192, scene(0, true)));
writeFileSync('public/icons/icon-512.png', png(512, scene(0, true)));
writeFileSync('public/icons/maskable-512.png', png(512, scene(0.12, false)));
console.log('Icons written to public/icons');

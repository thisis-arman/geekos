/**
 * Draws the app icons (PLUS-02) without extra tools: a blue rounded square with a white "G"
 * ring. Run with `node client/scripts/makeIcons.mjs`; the PNGs are committed.
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BLUE = [26, 71, 214];
const WHITE = [255, 255, 255];

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** maskable: fill the whole square (the OS rounds it); otherwise round the corners ourselves. */
function icon(size, maskable) {
  const rows = [];
  const centre = size / 2;
  const radius = size * (maskable ? 0.24 : 0.3);
  const thickness = size * 0.075;
  const corner = maskable ? 0 : size * 0.22;
  for (let y = 0; y < size; y += 1) {
    const row = [0];
    for (let x = 0; x < size; x += 1) {
      const dx = Math.max(corner - x, x - (size - 1 - corner), 0);
      const dy = Math.max(corner - y, y - (size - 1 - corner), 0);
      const outside = corner > 0 && Math.hypot(dx, dy) > corner;
      const distance = Math.hypot(x - centre, y - centre);
      const angle = Math.atan2(y - centre, x - centre);
      // A "G": a ring open on the upper right, plus a short bar into the middle.
      const onRing =
        Math.abs(distance - radius) < thickness / 2 && !(angle < -0.05 && angle > -Math.PI / 3.2);
      const onBar =
        y > centre - thickness / 2 &&
        y < centre + thickness / 2 &&
        x > centre &&
        x < centre + radius + thickness / 2;
      const [r, g, b] = onRing || onBar ? WHITE : BLUE;
      row.push(r, g, b, outside ? 0 : 255);
    }
    rows.push(Buffer.from(row));
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../public/', import.meta.url);
writeFileSync(new URL('icon-192.png', out), icon(192, false));
writeFileSync(new URL('icon-512.png', out), icon(512, false));
writeFileSync(new URL('icon-maskable-512.png', out), icon(512, true));
writeFileSync(new URL('apple-touch-icon.png', out), icon(180, true));
console.log('icons written');

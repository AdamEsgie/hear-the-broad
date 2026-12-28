// A small PNG: up to 256 colours, one byte a pixel, squeezed. png(width, height, pixels: Uint32Array of 0xAABBGGRR) -> Buffer
import zlib from 'node:zlib';
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 };
const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type, 'latin1'), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc(b)); return Buffer.concat([n, b, c]) };
export function png(w, h, px) {
  const slot = new Map(); for (const c of px) if (!slot.has(c)) slot.set(c, slot.size);
  if (slot.size > 256) throw new Error(slot.size + ' colours: too many for a palette');
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 3, 0, 0, 0], 8);
  const pal = Buffer.from([...slot.keys()].flatMap((c) => [c & 255, (c >> 8) & 255, (c >> 16) & 255])), rows = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rows[y * (w + 1) + 1 + x] = slot.get(px[y * w + x]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', pal), chunk('IDAT', zlib.deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

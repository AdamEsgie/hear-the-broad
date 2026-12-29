// The site's icon: the paddler, straw hat and all, seen from the front. Hand-drawn, 16 by 16; the build makes the picture files from it.
import zlib from 'node:zlib';
const ROWS = [
  'bbbbbbbbbbbbbbbb',
  'bbbbbhhhhhhbbbbb',
  'bbbbhhhhhhhhbbbb',
  'bbbbhhhhhhhybbbb',
  'bbbbrrrrrrrrbbbb',
  'bhhhhhhhhhhhhhhb',
  'hyyyyyyyyyyyyyyh',
  'bbquSSSSSSSSuqbb',
  'bbuqssssssssqubb',
  'bbuqskssssksqubb',
  'bbuqskssssksqubb',
  'bbuqcssssssCqubb',
  'bbuqsssmmsssqubb',
  'bbuuqssssssquubb',
  'bbQuuqSSSSquuQbb',
  'bbQujjjssjjjuQbb',
];
const PAL = { b: '#1f5fae', h: '#f3d58b', y: '#cfa55c', r: '#c4513c', q: '#9a4c22', u: '#c26f35', Q: '#6d3318', s: '#eeb792', S: '#cf8f69', k: '#2a1c2e', c: '#e79a7c', C: '#e79a7c', m: '#b4493f', j: '#5bb0e6' };
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 };
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out };
// size: the picture's side in pixels. round: with the corners cut away, for a tab; a phone rounds its own
export function icon(size, round) {
  const n = ROWS.length, k = Math.floor(size / n), pad = (size - n * k) >> 1, keys = Object.keys(PAL), clear = keys.length, raw = Buffer.alloc((size + 1) * size);
  const cut = (x, y) => { const a = Math.min(x, n - 1 - x), b = Math.min(y, n - 1 - y); return a + b < 2 }; // three pixels at each corner
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = Math.min(n - 1, Math.max(0, Math.floor((x - pad) / k))), j = Math.min(n - 1, Math.max(0, Math.floor((y - pad) / k)));
    raw[y * (size + 1) + 1 + x] = round && cut(i, j) ? clear : keys.indexOf(ROWS[j][i]);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 3, 0, 0, 0], 8);
  const rgb = Buffer.from([...keys.flatMap((q) => [1, 3, 5].map((i) => parseInt(PAL[q].slice(i, i + 2), 16))), 0, 0, 0]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', rgb), chunk('tRNS', Buffer.from([...keys.map(() => 255), 0])), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
export const LINKS = '<link rel="icon" type="image/png" sizes="96x96" href="icon.png">\n<link rel="apple-touch-icon" href="icon-180.png">\n';

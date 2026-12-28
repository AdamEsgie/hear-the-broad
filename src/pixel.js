// ===================================================================================================================
// PIXEL: the one framebuffer everything is drawn into, scene and HUD alike, so there is a single pixel grid.
//   PX.size(cssW, cssH)  picks a whole number of DEVICE pixels per art pixel (crisp at any dpr)
//   PX.color(L, C, h)    OKLCH -> a stepped console colour (6 bits a channel), packed for the buffer
//   PX.text / PX.small   two hand-drawn faces: 7-pixel capitals, and 5-pixel capitals for labels
//   PX.panel, PX.sprite, PX.line, PX.blend
// ===================================================================================================================
const PX = (() => {
  'use strict';
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
  const P = { W: 0, H: 0, buf: null, unit: 2, clamp, lerp, sstep: (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) } };
  let cv, cx, img;
  P.attach = (canvas) => { cv = canvas; cx = cv.getContext('2d', { alpha: false }) };
  // how big an art pixel is, in CSS px: about 190-215 of them across a phone, 240-300 up a desktop window
  P.size = (w, h) => {
    const dpr = window.devicePixelRatio || 1, s = Math.min(w, h), want = s < 560 ? 2 : s < 1000 ? 3 : s < 1300 ? 4 : 5;
    const dev = Math.max(1, Math.round(want * dpr)), unit = dev / dpr, W = Math.ceil(w / unit), H = Math.ceil(h / unit);
    P.unit = unit; P.VW = Math.floor(w / unit); P.VH = Math.floor(h / unit); // VW, VH: whole pixels that are fully on screen
    if (W === P.W && H === P.H) return false;
    P.W = W; P.H = H; cv.width = W; cv.height = H; cv.style.width = W * unit + 'px'; cv.style.height = H * unit + 'px';
    img = cx.createImageData(W, H); P.buf = new Uint32Array(img.data.buffer); P.buf.fill(0xff000000);
    return true;
  };
  P.flush = () => cx.putImageData(img, 0, 0);

  // ---- colour
  const enc = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  P.rgb = (L, C, h) => { // OKLCH -> [r,g,b] 0..1, gamut-mapped by chroma
    const H = (h * Math.PI) / 180; let c = C;
    for (let i = 0; i < 12; i++) {
      const a = c * Math.cos(H), b = c * Math.sin(H);
      const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
      const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, u = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
      if ((r >= -0.001 && g >= -0.001 && u >= -0.001 && r <= 1.001 && g <= 1.001 && u <= 1.001) || i === 11) return [enc(clamp(r, 0, 1)), enc(clamp(g, 0, 1)), enc(clamp(u, 0, 1))];
      c *= 0.85;
    }
  };
  const q5 = (v) => { const x = Math.round(v * 63); return (x << 2) | (x >> 4) }; // 6 bits a channel: 5 turned dark skies purple in steps
  P.pack = (r, g, b) => (0xff000000 | (q5(b) << 16) | (q5(g) << 8) | q5(r)) >>> 0;
  P.color = (L, C, h) => { const c = P.rgb(clamp(L, 0, 1), C, h); return P.pack(c[0], c[1], c[2]) };
  P.lab = ([L, C, h]) => [L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)];
  P.mixLab = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  P.fromLab = (x) => P.color(x[0], Math.hypot(x[1], x[2]), (Math.atan2(x[2], x[1]) * 180) / Math.PI);
  P.mix = (a, b, t) => { // two packed colours
    const u = Math.round(t * 256), v = 256 - u;
    return (0xff000000 | ((((a & 0xff00ff) * v + (b & 0xff00ff) * u) >>> 8) & 0xff00ff) | ((((a & 0xff00) * v + (b & 0xff00) * u) >>> 8) & 0xff00)) >>> 0;
  };
  P.BAYER = Float32Array.from([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], (v) => (v + 0.5) / 16);
  P.hash = (a, b = 0) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 };

  // ---- drawing
  P.set = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < P.W && y < P.H) P.buf[y * P.W + x] = c };
  P.rect = (x, y, w, h, c) => {
    const x0 = Math.max(0, x | 0), x1 = Math.min(P.W, (x + w) | 0), y1 = Math.min(P.H, (y + h) | 0);
    if (x1 > x0) for (let j = Math.max(0, y | 0); j < y1; j++) P.buf.fill(c, j * P.W + x0, j * P.W + x1);
  };
  P.veil = (x, y, w, h, c, a) => { // translucent fill, the way a console's colour math does a window
    const u = Math.round(a * 256), v = 256 - u, rb = (c & 0xff00ff) * u, g = (c & 0xff00) * u, B = P.buf;
    const x0 = Math.max(0, x | 0), x1 = Math.min(P.W, (x + w) | 0), y1 = Math.min(P.H, (y + h) | 0);
    for (let j = Math.max(0, y | 0); j < y1; j++) for (let i = j * P.W + x0, e = j * P.W + x1; i < e; i++) {
      const d = B[i]; B[i] = (0xff000000 | ((((d & 0xff00ff) * v + rb) >>> 8) & 0xff00ff) | ((((d & 0xff00) * v + g) >>> 8) & 0xff00)) >>> 0;
    }
  };
  P.line = (x0, y0, x1, y1, c) => {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let n = 0; n < 2000; n++) { P.set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx } if (e2 <= dx) { e += dx; y0 += sy } }
  };
  // a window: cut corners, a thin lit edge, a dark outline, the picture showing through
  P.panel = (x, y, w, h, s, lit) => {
    x |= 0; y |= 0; w |= 0; h |= 0;
    P.veil(x + 1, y + 1, w - 2, h - 2, s.bg, lit ? 0.92 : s.a);
    P.rect(x + 2, y - 1, w - 4, 1, s.out); P.rect(x + 2, y + h, w - 4, 1, s.out); P.rect(x - 1, y + 2, 1, h - 4, s.out); P.rect(x + w, y + 2, 1, h - 4, s.out);
    for (const [a, b] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]]) P.set(a, b, s.out);
    const hi = lit ? s.lit : s.edge, lo = lit ? s.lit : s.edge2;
    P.rect(x + 2, y, w - 4, 1, hi); P.rect(x + 2, y + h - 1, w - 4, 1, lo); P.rect(x, y + 2, 1, h - 4, hi); P.rect(x + w - 1, y + 2, 1, h - 4, lo);
    P.set(x + 1, y + 1, hi); P.set(x + w - 2, y + 1, hi); P.set(x + 1, y + h - 2, lo); P.set(x + w - 2, y + h - 2, lo);
  };
  // sprites are rows of letters; pal maps a letter to a colour, anything else is clear
  P.sprite = (rows, x, y, pal, flip) => {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < rows.length; j++) { const r = rows[j], n = r.length; for (let i = 0; i < n; i++) { const c = pal[r[flip ? n - 1 - i : i]]; if (c !== undefined) P.set(x + i, y + j, c) } }
  };

  // ---- type. Rows sit on the baseline; what follows | hangs below it.
  const BIG = {
    a: '.oo./...o/.ooo/o..o/.ooo', b: 'o.../o.../ooo./o..o/o..o/o..o/ooo.', c: '.oo/o../o../o../.oo', d: '...o/...o/.ooo/o..o/o..o/o..o/.ooo', e: '.oo./o..o/oooo/o.../.oo.',
    f: '.oo/o../ooo/o../o../o../o..', g: '.ooo/o..o/o..o/o..o/.ooo|...o/.oo.', h: 'o.../o.../ooo./o..o/o..o/o..o/o..o', i: 'o/./o/o/o/o/o', j: '.o/../.o/.o/.o/.o/.o|.o/o.',
    k: 'o.../o.../o..o/o.o./oo../o.o./o..o', l: 'o./o./o./o./o./o./.o', m: 'oo.o./o.o.o/o.o.o/o.o.o/o.o.o', n: 'ooo./o..o/o..o/o..o/o..o', o: '.oo./o..o/o..o/o..o/.oo.',
    p: 'ooo./o..o/o..o/o..o/ooo.|o.../o...', q: '.ooo/o..o/o..o/o..o/.ooo|...o/...o', r: 'o.o/oo./o../o../o..', s: '.ooo/o.../.oo./...o/ooo.', t: '.o./.o./ooo/.o./.o./.o./..o',
    u: 'o..o/o..o/o..o/o..o/.ooo', v: 'o.o/o.o/o.o/o.o/.o.', w: 'o...o/o.o.o/o.o.o/o.o.o/.o.o.', x: 'o.o/o.o/.o./o.o/o.o', y: 'o..o/o..o/o..o/o..o/.ooo|...o/.oo.', z: 'oooo/...o/.oo./o.../oooo',
    A: '.oo./o..o/o..o/oooo/o..o/o..o/o..o', B: 'ooo./o..o/o..o/ooo./o..o/o..o/ooo.', C: '.oo./o..o/o.../o.../o.../o..o/.oo.', D: 'ooo./o..o/o..o/o..o/o..o/o..o/ooo.', E: 'ooo/o../o../oo./o../o../ooo',
    F: 'ooo/o../o../oo./o../o../o..', G: '.oo./o..o/o.../o.oo/o..o/o..o/.ooo', H: 'o..o/o..o/o..o/oooo/o..o/o..o/o..o', I: 'ooo/.o./.o./.o./.o./.o./ooo', J: '...o/...o/...o/...o/...o/o..o/.oo.',
    K: 'o..o/o..o/o.o./oo../o.o./o..o/o..o', L: 'o../o../o../o../o../o../ooo', M: 'o...o/oo.oo/o.o.o/o.o.o/o...o/o...o/o...o', N: 'o..o/oo.o/oo.o/o.oo/o.oo/o..o/o..o', O: '.oo./o..o/o..o/o..o/o..o/o..o/.oo.',
    P: 'ooo./o..o/o..o/ooo./o.../o.../o...', Q: '.oo./o..o/o..o/o..o/o..o/o.o./.o.o', R: 'ooo./o..o/o..o/ooo./o.o./o..o/o..o', S: '.ooo/o.../o.../.oo./...o/...o/ooo.', T: 'ooooo/..o../..o../..o../..o../..o../..o..',
    U: 'o..o/o..o/o..o/o..o/o..o/o..o/.oo.', V: 'o...o/o...o/o...o/o...o/.o.o./.o.o./..o..', W: 'o...o/o...o/o...o/o.o.o/o.o.o/oo.oo/o...o', X: 'o..o/o..o/.oo./.oo./.oo./o..o/o..o', Y: 'o...o/o...o/.o.o./..o../..o../..o../..o..', Z: 'oooo/...o/..o./..o./.o../o.../oooo',
    0: '.oo./o..o/o..o/o..o/o..o/o..o/.oo.', 1: '.o./oo./.o./.o./.o./.o./ooo', 2: '.oo./o..o/...o/..o./.o../o.../oooo', 3: 'ooo./...o/...o/.oo./...o/...o/ooo.', 4: '..o./.oo./o.o./o.o./oooo/..o./..o.',
    5: 'oooo/o.../ooo./...o/...o/o..o/.oo.', 6: '.oo./o.../o.../ooo./o..o/o..o/.oo.', 7: 'oooo/...o/...o/..o./..o./.o../.o..', 8: '.oo./o..o/o..o/.oo./o..o/o..o/.oo.', 9: '.oo./o..o/o..o/.ooo/...o/...o/.oo.',
    ' ': '..', '.': 'o', ',': '.o|o.', ':': 'o/././o', "'": 'o/o/./././.', '"': 'o.o/o.o/.../.../.../...', '-': 'ooo/.../.../...', '·': 'o/././.', '!': 'o/o/o/o/o/./o', '?': '.oo./o..o/...o/..o./.o../..../.o..', '+': '.o./ooo/.o./...', '=': 'ooo/.../ooo/.',
    '/': '..o/..o/..o/.o./.o./o../o..', '%': 'oo..o/oo.o./...o./..o../.o.../.o.oo/o..oo', '(': '.o/o./o./o./o./o./.o', ')': 'o./.o/.o/.o/.o/.o/o.', '°': 'ooo/o.o/ooo/.../.../...', '×': 'o.o/.o./o.o/...',
  };
  const SML = {
    A: '.o./o.o/ooo/o.o/o.o', B: 'oo./o.o/oo./o.o/oo.', C: '.oo/o../o../o../.oo', D: 'oo./o.o/o.o/o.o/oo.', E: 'ooo/o../oo./o../ooo', F: 'ooo/o../oo./o../o..', G: '.oo/o../o.o/o.o/.oo', H: 'o.o/o.o/ooo/o.o/o.o', I: 'o/o/o/o/o', J: '..o/..o/..o/o.o/.o.',
    K: 'o.o/o.o/oo./o.o/o.o', L: 'o../o../o../o../ooo', M: 'o...o/oo.oo/o.o.o/o...o/o...o', N: 'o..o/oo.o/o.oo/o..o/o..o', O: '.oo./o..o/o..o/o..o/.oo.', P: 'oo./o.o/oo./o../o..', Q: '.oo./o..o/o..o/o.o./.o.o', R: 'oo./o.o/oo./o.o/o.o', S: '.oo/o../.o./..o/oo.', T: 'ooo/.o./.o./.o./.o.',
    U: 'o.o/o.o/o.o/o.o/ooo', V: 'o.o/o.o/o.o/o.o/.o.', W: 'o...o/o...o/o.o.o/oo.oo/o...o', X: 'o.o/o.o/.o./o.o/o.o', Y: 'o.o/o.o/.o./.o./.o.', Z: 'ooo/..o/.o./o../ooo',
    0: 'ooo/o.o/o.o/o.o/ooo', 1: 'oo/.o/.o/.o/.o', 2: 'oo./..o/.o./o../ooo', 3: 'oo./..o/.o./..o/oo.', 4: 'o.o/o.o/ooo/..o/..o', 5: 'ooo/o../oo./..o/oo.', 6: '.oo/o../ooo/o.o/ooo', 7: 'ooo/..o/.o./.o./.o.', 8: 'ooo/o.o/ooo/o.o/ooo', 9: 'ooo/o.o/ooo/..o/oo.',
    ' ': '..', '.': 'o', ',': '.o|o.', ':': 'o/./o/.', "'": 'o/o/././.', '-': 'oo/../..', '·': 'o/./.', '/': '..o/..o/.o./o../o..', '%': 'o.o/..o/.o./o../o.o', '+': '.o./ooo/.o./...', '"': 'o.o/o.o/.../.../...', '°': 'oo/oo/../../..', '×': 'o.o/.o./o.o/...', '(': '.o/o./o./o./.o', ')': 'o./.o/.o/.o/o.', '?': 'oo./..o/.o./.../.o.', '!': 'o/o/o/./o',
  };
  const compile = (T) => { const out = {}; for (const k in T) { const [up, dn] = T[k].split('|'), u = up.split('/'), d = dn ? dn.split('/') : [], pts = []; const w = Math.max(...u.concat(d).map((r) => r.length));
    u.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === 'o') pts.push(i, j - u.length) }); d.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === 'o') pts.push(i, j) }); out[k] = { w, pts } } return out };
  const FB = compile(BIG), FS = compile(SML);
  const draw = (F, s, x, y, c, sh, k) => { // y: the baseline (first row under the letters). k: a whole-number enlargement
    x = Math.round(x); y = Math.round(y); k = k || 1;
    for (const ch of s) { const g = F[ch] || F['?']; for (let i = 0; i < g.pts.length; i += 2) { const px = x + g.pts[i] * k, py = y + g.pts[i + 1] * k; if (sh !== undefined && sh !== null) P.rect(px, py + k, k, k, sh); }
      for (let i = 0; i < g.pts.length; i += 2) { const px = x + g.pts[i] * k, py = y + g.pts[i + 1] * k; if (k === 1) P.set(px, py, c); else P.rect(px, py, k, k, c) } x += (g.w + 1) * k }
    return x - k;
  };
  const width = (F, s, k) => { let w = 0; for (const ch of s) w += (F[ch] || F['?']).w + 1; return Math.max(0, w - 1) * (k || 1) };
  P.text = (s, x, y, c, sh, k) => draw(FB, s, x, y, c, sh, k); P.textW = (s, k) => width(FB, s, k);
  P.small = (s, x, y, c, sh) => draw(FS, s.toUpperCase(), x, y, c, sh); P.smallW = (s) => width(FS, s.toUpperCase());
  P.wrap = (s, w) => { const out = []; let l = ''; for (const word of s.split(' ')) { const t = l ? l + ' ' + word : word; if (l && P.textW(t) > w) { out.push(l); l = word } else l = t } if (l) out.push(l); return out };
  return P;
})();

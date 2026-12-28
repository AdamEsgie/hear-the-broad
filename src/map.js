// ===================================================================================================================
// MAP: the river of years, seen from above. It flows left to right, 1988 to now, two days to a pixel; its width is the
// day's flow at Asheville, the land wears the season, and the big rises and dry spells are landmarks along the bank.
//   MP.draw(s)  s: { ms, cx, t, wake, dir, sign: the rectangle of the date }     MP.moments -> [{ ms (the crest), from (where to play from), wet, cfs, label }]
//   MP.flagAt(x, y, near)  the landmark whose flag stands there, within `near` pixels
//   MP.tapped(x, y, near)  -> { flag } or { clue } or neither: what a finger means there. What it is on, else the nearer one
//   MP.mini(x, y, w, h, ms, style)  the whole record in one strip (also the little time line in play)
//   MP.dates  the days of data/eggs.json: on each a clue is drawn into the land, and no word says so. MP.found = (clue) => true once it has
//   been seen: then the creature itself is there. clue: { kind, ms, hours, by }     MP.clueAt(x, y, near)  the clue drawn there, if any
// Columns are painted once and kept, in chunks, so a fling costs a copy. What a clue stands in (a pool, snow, a dark ridge) is painted with
// them; only what moves, and the creatures, are drawn each time.
// ===================================================================================================================
const MP = (() => {
  'use strict';
  const { clamp, lerp, sstep, hash, lab, mixLab, fromLab, BAYER } = PX, D = 864e5, DPP = 2, CW = 48;
  const E0 = Date.UTC(1980, 0, 1, 5), M = { DPP, moments: [] };
  M.xOf = (ms) => (ms - E0) / D / DPP; M.msOf = (x) => E0 + x * DPP * D;
  let chunks = new Map(), key = '', cy = 0, amp = 0, H = 0, y0 = 0, y1 = 0;
  const yc = (X) => cy + amp * (0.62 * Math.sin(X / 41) + 0.42 * Math.sin(X / 97 + 1.3) + 0.2 * Math.sin(X / 17.3 + 0.6));
  const flowAt = (X) => { const a = RV.daily(M.msOf(X)), b = RV.daily(M.msOf(X + 0.5)); const q = a > 0 ? (b > 0 ? Math.max(a, b) : a) : b; return q > 0 ? q : NaN };
  const half = (q) => (q > 0 ? 1 + 13 * clamp(Math.log(q / 260) / Math.log(40000 / 260), 0, 1.1) ** 1.35 : 0.6);
  // a rise is a swelling of the river, not a stripe across it: each day spreads a little up and down stream
  const wideC = new Map(); const wide = (X) => { let v = wideC.get(X); if (v) return v; let h = 0, m = 0, g = 0, n = 0; for (let j = -9; j <= 9; j++) { const q = flowAt(X + j); if (!(q > 0)) continue; const w = Math.exp(-(j * j) / 26), a = half(q); h = Math.max(h, a * Math.exp(-(j * j) / 60)); g += w * a; m += w * Math.log2(q / RV.normals(M.msOf(X + j)).A.p50); n += w } h = n ? 0.55 * h + 0.45 * (g / n) : 0; m = n ? m / n : 0; v = { h, m, q: flowAt(X) }; if (wideC.size > 9000) wideC.clear(); wideC.set(X, v); return v };
  M.yAt = yc;

  const L = (a, b, c) => lab([a, b, c]);
  // the land by day of the year: [grass, grass 2, tree, tree 2, hill lit, hill, hill shade]
  const YEAR = [[0, L(0.55, 0.045, 80), L(0.5, 0.045, 65), L(0.4, 0.035, 45), L(0.4, 0.06, 160), L(0.6, 0.035, 65), L(0.47, 0.035, 50), L(0.35, 0.04, 300)],
    [78, L(0.6, 0.07, 110), L(0.55, 0.06, 95), L(0.5, 0.06, 80), L(0.45, 0.07, 150), L(0.62, 0.05, 85), L(0.49, 0.045, 70), L(0.36, 0.04, 290)],
    [112, L(0.7, 0.12, 125), L(0.65, 0.12, 130), L(0.6, 0.12, 130), L(0.72, 0.09, 350), L(0.68, 0.11, 130), L(0.54, 0.09, 140), L(0.38, 0.06, 200)],
    [165, L(0.63, 0.12, 135), L(0.58, 0.115, 140), L(0.46, 0.095, 148), L(0.5, 0.1, 140), L(0.6, 0.1, 145), L(0.47, 0.085, 155), L(0.34, 0.06, 215)],
    [245, L(0.64, 0.105, 120), L(0.59, 0.1, 128), L(0.45, 0.085, 145), L(0.5, 0.09, 130), L(0.59, 0.09, 138), L(0.46, 0.075, 150), L(0.34, 0.055, 220)],
    [292, L(0.66, 0.1, 92), L(0.61, 0.095, 85), L(0.6, 0.16, 48), L(0.72, 0.14, 82), L(0.66, 0.14, 60), L(0.52, 0.13, 42), L(0.36, 0.08, 10)],
    [325, L(0.57, 0.055, 82), L(0.52, 0.05, 70), L(0.42, 0.045, 50), L(0.41, 0.06, 155), L(0.6, 0.05, 62), L(0.47, 0.045, 48), L(0.35, 0.045, 320)], [366]];
  YEAR[7] = [366, ...YEAR[0].slice(1)];
  const rampC = [];
  const ramp = (doy) => { const k = Math.floor(clamp(doy, 0, 365) / 4); if (rampC[k]) return rampC[k]; const d = k * 4; let i = 0; while (i < YEAR.length - 2 && YEAR[i + 1][0] <= d) i++; const A = YEAR[i], B = YEAR[i + 1], t = (d - A[0]) / (B[0] - A[0]); return (rampC[k] = [1, 2, 3, 4, 5, 6, 7].map((j) => fromLab(mixLab(A[j], B[j], t)))) };
  const WTR = [fromLab(L(0.62, 0.1, 238)), fromLab(L(0.52, 0.12, 248)), fromLab(L(0.78, 0.07, 220))], MUD = [fromLab(L(0.58, 0.085, 65)), fromLab(L(0.49, 0.08, 58)), fromLab(L(0.72, 0.07, 75))], SAND = fromLab(L(0.76, 0.06, 88)), WET = fromLab(L(0.5, 0.06, 75));
  const INK = PX.color(0.96, 0.02, 90), DARK = PX.color(0.17, 0.04, 275), BLUE = PX.color(0.62, 0.15, 250), HOT = PX.color(0.72, 0.15, 45);
  const doyOf = (X) => { const d = new Date(M.msOf(X) - 5 * 36e5), a = Date.UTC(d.getUTCFullYear(), 0, 1); return (d - a) / D };

  // ---- clues ---------------------------------------------------------------------------------------------------------------------------
  // On a few nights something was about. The map says so only in its scenery, as the monsters do on an old sea chart.
  M.dates = (window.HTB_DATA || {}).eggs || null; M.found = () => false;
  const f = (l, c, h) => fromLab(L(l, c, h)), MOON = f(0.97, 0.06, 100), DEEP = f(0.4, 0.1, 258), MURK = f(0.27, 0.06, 262), ROCK = [f(0.7, 0.02, 250), f(0.54, 0.025, 265), f(0.36, 0.04, 280), f(0.24, 0.05, 275)];
  const SNOW = [f(0.7, 0.016, 240), f(0.61, 0.025, 250), f(0.48, 0.045, 265)], PRINT = f(0.34, 0.07, 275), // (old snow: the lit side of a hill, its front, its shade)
    FIR = [f(0.42, 0.06, 165), f(0.31, 0.05, 185), f(0.2, 0.04, 260)], NIGHT = f(0.2, 0.06, 275), GLOW = f(0.9, 0.13, 88), FOG = f(0.86, 0.02, 240);
  const POOLS = [[13, 6], [11, 6.6], [14, 5.2]];
  let clues = [], settled = ''; Object.defineProperty(M, 'clues', { get: () => clues });
  const over = (a, b, m) => a[0] < b[0] + b[2] + m && b[0] < a[0] + a[2] + m && a[1] < b[1] + b[3] + m && b[1] < a[1] + a[3] + m;
  // where each stands: on its day, clear of the flags, the years, the river, the date over the canoe, and each other. By the river if it belongs to the water, else up in the hills
  function settle() {
    const k = `${key}|${M.moments.length}|${M.dates ? M.dates.siren.length : 0}`; if (k === settled) return; settled = k; clues = []; chunks.clear(); if (!M.dates || !RV.ov) return;
    const put = [], bank = (X, s) => yc(X) + s * wide(X).h, all = [];
    for (const m of M.moments) { const X = M.xOf(m.ms), x = Math.round(X); put.push([x - 1, Math.round(yc(X) + wide(x).h + 15) - 18, 13, 18]) }
    for (let Y = 1985; Y < 2040; Y++) { const x = Math.round(M.xOf(Date.UTC(Y, 0, 1, 5))), m = Math.round(yc(x)); put.push([x - 16, m - 27, 33, 11], [x - 2, m - 15, 5, 31, 45]) }
    for (const kind of ['hellbender', 'siren', 'boojum', 'lights']) for (const [ms, hours, by] of M.dates[kind]) all.push({ kind, ms, hours, by });
    for (const c of all) {
      const X = Math.round(M.xOf(c.ms)); c.shape = (hash(X, 21) * 3) | 0; const h1 = hash(X, 5), h2 = hash(X, 6), by = put.filter((b) => Math.abs(b[0] - X) < 90), sign = [X - 48, Math.round(yc(X)) - 46, 96, 37]; let best = null, least = Infinity; const mirror = hash(X, 8) < 0.5, bridge = Math.round(M.xOf(Date.UTC(new Date(c.ms + 183 * D).getUTCFullYear(), 0, 1, 5))); // (the nearest one)
      const tryAt = (x, box, cost, more) => { for (const b of by) if (over(box, b, 0)) cost += b[4] || 1000; else if (over(box, b, 5)) cost += 12; if (over(box, sign, 0)) cost += 60; cost += 4 * Math.abs(x - X); if (cost < least) { least = cost; best = { x, box, ...more } } };
      for (const dx of [0, -3, 3, -6, 6, -9, 9, -12, 12, -16, 16, -20, 20]) { const x = X + dx;
        if (c.kind === 'hellbender') { const y = Math.round(yc(x)); tryAt(x, [x - 14, y - 7, 29, 14], 0, { y, pool: [x, y, 15, 6.5] }) }
        else if (c.kind === 'siren') for (const s of [1, -1]) { const e = Math.round(bank(x, s)); // in the elbow of a bend if she can choose
          const out = yc(X - 14) + yc(X + 14) - 2 * yc(X) < 0 ? 1 : -1; for (const flip of [mirror, !mirror]) { const at = (bridge - x) * (flip ? -1 : 1), behind = at > -13 && at < -2 ? 90 : at > -2 && at < 18 ? 150 : 0; // no planks across the moonlight, nor across her
            tryAt(x, s > 0 ? [x - 14, e, 29, 21] : [x - 14, e - 21, 29, 21], (s === out ? 0 : 9) + behind + (flip === mirror ? 0 : 1), { y: e + s * 4, side: s, flip, pool: [x, e + s * 4, ...POOLS[c.shape]] }) } }
        else { const [w, h] = c.kind === 'lights' ? [40, 24] : [36, 22]; let lo = Infinity, hi = 0; for (let i = -w / 2; i <= w / 2; i += 4) { lo = Math.min(lo, bank(x + i, -1)); hi = Math.max(hi, bank(x + i, 1)) }
          const top = y0 + h + 4, a = lo - 8, b0 = hi + 8 + h, want = c.kind === 'lights' ? lerp(top, a - 30, 0.15 + 0.6 * h2) : h1 < 0.4 ? lerp(b0, y1 - 8, 0.2 + 0.5 * h2) : lerp(top, a - 30, 0.4 + 0.55 * h2);
          for (let y = Math.round(top); y < y1 - 4; y += 5) if (y < a || y > b0) tryAt(x, [x - w / 2, y - h, w, h], Math.abs(y - want) * 0.5, { y }) }
      }
      if (!best) continue; Object.assign(c, best); c.y = Math.round(c.y); if (!c.pool) c.clear = c.kind === 'lights' ? [c.x - 17, c.y - 6, 34, 4] : c.by === 'snow' ? [c.x - 14, c.y - 9, 32, 8] : [c.x - 15, c.y - 15, 30, 16]; else c.clear = c.box; if (c.flip === undefined) c.flip = mirror; c.plank = bridge - c.x; put.push(c.box); clues.push(c);
    }
    clues.sort((a, b) => a.ms - b.ms);
  }
  // a pool beside the river, or a shallow place in it: low water has left it, with its own rim of sand
  function pool(c, put, riv, X0) { // (X0: the chunk's first column)
    const [px, py, rx, ry] = c.pool, deep = c.kind === 'siren';
    for (let x = Math.max(X0, px - rx - 3); x <= Math.min(X0 + CW - 1, px + rx + 3); x++) { const r = riv[x - X0 + 28]; for (let y = Math.floor(py - ry - 3); y <= py + ry + 3; y++) {
      const e = Math.hypot((x - px) / rx, (y - py) / ry) + 0.05 * Math.sin(x * 0.9 + y), wet = Math.abs(y - r.y) < r.h; if (e > 1.16) continue;
      if (e > 1) { if (!wet) put(x, y, SAND) } else if (!deep) put(x, y, WTR[0]); else if (e < 0.76) put(x, y, DEEP); else if (!wet) put(x, y, WTR[1]) } }
  }
  // how near a hill is to where he walked: 0 away from it .. 1 there. Only their tops are white, and they fade out
  const snowed = (c, x, y) => clamp(1.55 - Math.hypot((x - c.x) / 23, (y - c.y + 7) / 13) + 0.12 * Math.sin(x / 4.1 + y / 2.7 + c.x), 0, 1);
  const FEET = [['.x.x.', 'x...o', '.ooo.', '.oooo', '..oo.', '..oo.', '..oo.'], ['x.x..', 'o...x', '.ooo.', 'oooo.', '.oo..', '.oo..', '.oo..']];
  // a hill of the land: its foot at x, y. t: [lit, front, shade], sh: how far round the light comes
  function hill(put, x, y, w, h, sh, t, X0) {
    for (let i = Math.max(-w, X0 - x); i <= Math.min(w, X0 + CW - 1 - x); i++) { const u = i / w, n = Math.round(h * Math.cos((u * Math.PI) / 2) ** 0.8); for (let j = 0; j < n; j++) { const q = u + (j / n - 0.5) * 0.7 + (BAYER[((j & 3) << 2) | ((x + i) & 3)] - 0.5) * 0.5; put(x + i, y - n + j, t[j === 0 || q < -sh ? 0 : q < 0.42 ? 1 : 2]) } }
  }
  function fir(put, x, y, h) { for (let j = 0; j < h; j++) { const w = j < h - 1 ? Math.min(3, (j % 3) + (j / 3 | 0)) : 0; for (let i = -w; i <= w; i++) put(x + i, y - h + j, i < 0 && j % 3 !== 2 ? FIR[0] : i > 0 && j % 3 === 2 ? FIR[2] : FIR[1]) } }
  const ROCKS = [['.....kkk...', '....kaabk..', '.kkkkabbck.', 'kaabkbbcckk', 'kabbckbckak', '.kkkkkkkkk.'], ['....kkkk...', '...kaaabk..', '..kaabbbck.', '..kabbbbck.', 'kkkbbbcckkk', '.kkkkkkkkk.'], ['...........', '..kkk......', '.kaabk.kkk.', 'kaabbckaabk', 'kabbcckabck', '.kkkkkkkkk.']];
  function stand(c, put, mixAt, land, X0) { // what is there in either state
    const { x, y } = c, m = c.flip ? -1 : 1, from = X0 - x, to = from + CW - 1;
    if (c.kind === 'siren') ROCKS[c.shape].forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') { const k = 'abc'.indexOf(r[i]); put(x + m * (3 + i), (c.side > 0 ? y + 10 : y - 1) - 6 + j, k < 0 ? ROCK[3] : ROCK[k]) } });
    if (c.by === 'snow') { // one white hill, and four big prints that go up over it
      const own = land.slice(4), some = (X, Y, v) => { if (BAYER[((Y & 3) << 2) | (X & 3)] < (y - Y + 1) / 9) put(X, Y, v) }; // it lies high up, and thins out towards the foot
      hill(put, x + m * 2, y, 20, 16, 0.6, own, X0); hill(some, x + m * 2, y, 20, 16, 0.6, SNOW.map((v, i) => PX.mix(own[i], v, 0.74)), X0); hill(put, x - m * 9, y + 3, 8, 5, 0.3, own, X0); hill(put, x + m * 16, y + 2, 9, 6, 0.3, own, X0);
      for (let n = 0; n < 4; n++) { const g = FEET[c.flip ? 1 - (n & 1) : n & 1], X = x + m * (n * 8 - 11) - 2, Y = y - [3, 5, 7, 5][n] - 7; g.forEach((r, j) => { for (let a = 0; a < r.length; a++) if (r[a] === 'o') put(X + a, Y + j, PRINT); else if (r[a] === 'x') mixAt(X + a, Y + j, PRINT, 0.55) }) }
    }
    if (c.by === 'fog') {
      for (const [i, j, h] of [[-11, -7, 10], [-6, -9, 12], [6, -9, 12], [11, -7, 10], [0, -10, 13], [-3, -7, 9], [3, -7, 9]]) fir(put, x + i, y + j, h - (hash(x, i) * 3 | 0));
      for (let j = -9; j <= 0; j++) for (let i = -8; i <= 8; i++) if (Math.hypot(i / 8, (j + 5) / 5) < 1) put(x + i, y + j - 1, FIR[2]);
      for (const [i, j, h] of [[-13, 0, 11], [-8, 1, 12], [9, 1, 12], [13, 0, 10], [-4, 1, 6], [4, 1, 6], [0, 2, 5]]) fir(put, x + i, y + j, h > 8 ? h - (hash(x, i + 9) * 3 | 0) : h);
      for (const [i, j, w, h] of [[-9, -3, 13, 2.6], [8, 0, 15, 2.8], [-7, 3, 14, 2.4]]) for (let b = -3; b <= 3; b++) for (let a = Math.max(-w, from - i); a <= Math.min(w, to - i); a++) { const e = Math.hypot(a / w, b / h) + 0.1 * Math.sin(a * 0.9 + b) + (BAYER[(((y + j + b) & 3) << 2) | ((x + i + a) & 3)] - 0.5) * 0.35; if (e < 1) mixAt(x + i + a, y + j + b, FOG, 0.42 * Math.min(1, 1.5 * (1 - e))) }
    }
    if (c.kind === 'lights') {
      const crest = land[4], side = PX.mix(land[5], NIGHT, 0.22), back = PX.mix(land[6], NIGHT, 0.28);
      for (let j = -27; j <= 1; j++) for (let i = Math.max(-27, from); i <= Math.min(27, to); i++) { const e = Math.hypot(i / 27, (j + 13) / 14); if (e < 1) mixAt(x + i, y + j, NIGHT, 0.3 * sstep(1, 0.4, e + (BAYER[(((y + j) & 3) << 2) | ((x + i) & 3)] - 0.5) * 0.35)) }
      for (let i = Math.max(-21, from); i <= Math.min(21, to); i++) { const u = Math.abs(i) / 21, t = Math.round(10 * (1 - u ** 3.2) + 0.8 * Math.sin((x + i) / 3.1)); for (let j = 0; j < t; j++) { const by = BAYER[((j & 3) << 2) | ((x + i) & 3)]; put(x + i, y - t + j, j === 0 && i < 12 ? crest : i / 21 + j / 9 + (by - 0.5) < 0.55 ? side : back) } } // long and level, as Brown Mountain is
      for (const [i, j, w, h] of [[-20, 0, 8, 7], [17, -1, 9, 7], [-8, 1, 9, 6], [5, 2, 10, 6]]) hill(put, x + m * i, y + j, w, h - (hash(x, i) * 2 | 0), 0.3, land.slice(4), X0); // and other hills stand at its foot
    }
  }
  const tint = (x, y, c, a) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= y0 && x < PX.W && y < H) { const i = y * PX.W + x; PX.buf[i] = PX.mix(PX.buf[i], c, a) } };
  const RING = [['.ooo.', 'o...o', '.ooo.'], ['..ooooo..', '.o.....o.', 'o.......o', '.o.....o.', '..ooooo..'], ['...ooo.oooo..', '.oo........o.', 'o............', '............o', 'o...........o', '.o........oo.', '..oooo.ooo...']];
  // moonlight on her pool, by day. (Neither it nor a ring lies on the planks of a bridge that crosses there: c.plank, how far off the nearest one is)
  const onPool = (c, x, i, j, col, a) => { if (Math.abs(i - c.plank) > 2) tint(x + i, c.y + j, col, a) };
  const moonlight = (c, x, w, a) => { for (const [j, i, l] of [[-3, 0, 5], [-2, 3, 3], [-1, -1, 3], [0, 2, 3], [1, 1, 2], [2, 3, 1], [3, 1, 1]]) for (let k = 0; k < l; k++) if (l < 5 || k !== 2 + w) onPool(c, x, (c.flip ? 5 : -9) + i + (j & 1 ? w : -w) + k, j, MOON, a * (1 - 0.09 * (j + 3))) };
  const halo = (x, y, r, a) => { for (let v = Math.floor(y - r); v <= y + r; v++) for (let h = Math.floor(x - r); h <= x + r; h++) { const e = Math.hypot(h - x, v - y) / r; if (e < 1) tint(h, v, GLOW, a * (1 - e)) } };
  const CLUE = { // at their own slow step, and still when t stands still
    siren(c, x, t) { // rings spread from the rocks
      const n = Math.floor(t * 1.4), k = (n + 2) % 3, m = c.flip ? -1 : 1, r = RING[k], w = r[0].length; r.forEach((q, j) => { for (let i = 0; i < w; i++) if (q[i] === 'o') onPool(c, x, m * 3 - (w >> 1) + i, j - (r.length >> 1), WTR[2], 0.55 - 0.15 * k) });
      moonlight(c, x, (n >> 1) & 1, 0.62);
    },
    lights(c, x, t) {
      const two = hash(c.x, 12) < 0.35; for (const [i, j, k, z] of [[-9, -14, 0, 1], [1, -18, 1, 1.35], [10, -13, 2, 0.8]]) { if (two && k === 2) continue; const u = t / 5 + k * 2.1 + c.x, X = Math.round(x + (c.flip ? -i : i) + 2 * Math.sin(u)), Y = Math.round(c.y + j + 1.2 * Math.sin(u * 1.7 + k)), a = (0.8 + 0.2 * Math.sin(Math.floor(t * 3) * 0.7 + k * 2)) * 0.66;
        halo(X + 0.5, Y + 0.5, 3.6 * z, a * 0.75); for (let v = 0; v < 2; v++) for (let h = 0; h < 2; h++) tint(X + h, Y + v, MOON, a) }
    },
    boojum(c, x, t) { if (c.by !== 'fog' || (t && (t + (c.x % 5)) % 5.2 > 4.9)) return; const y = c.y - 6; for (const i of [-3, 2]) PX.set(x + i, y, GLOW) },
  };
  const SHADE = [['.....oo.....oo........', '.oooo.oo...oo.........', 'ooooooooooooooo.......', 'oooooooooooooooooo....', 'ooooooooooooooooooooo.', 'oooooooooooooooo.ooooo', '.oooo.oo...oo.....oooo', '.....oo.....oo........']];
  SHADE.push([...SHADE[0]].reverse());
  const shadow = (c, L0, t) => SHADE[Math.floor(t * 0.9) & 1].forEach((r, j) => { for (let i = 0; i < 22; i++) if (r[i] === 'o') tint(c.x - L0 - 11 + i, c.y - 4 + j, MURK, 0.42) }); // head upstream, as they lie; the tail sways
  const SPR = {
    siren: ['....oooo........', '...ohHHHo.......', '..kffhhHHo......', '.kffffhhhHo.....', '.kmfffhhohHo....', '..kfffohhohHo...', '...kffkohhohHo..', '...kddDko.hhohHo', '..kdddDDk.ohh.ho', '.kddDddDk..oho.h', '.kddDdddDk..oh.o', 'kddDddddDDk.rhr.', 'kddDdddDdDDkRrhr', 'kdDdddDddDDkrrrr', 'kdDddDdddDDDkrrk', '.kDddDddDDDkrrk.', '..kkkkkkkkkkkk..'],
    boojum: ['.....g.gg.g.....', '....gGgGGgGg....', '...gGGGGGGGGg...', '...gGfffffGGg...', '..gGGfefefGgh...', '..gGGfffffGgh...', '..ggGGfmfGGgh...', '.gGgGgGGGgGggh..', 'gGGgGgGGGgGggGh.', 'gGGhgGGgGGghgGgh', 'gGghGGgGGgGhgGgh', 'gGghgGgGgGGhgggh', '.ffhGgGGGgGhffh.', 'krrhGGgGGGghaahk', '.kkkgGghGGgkkk..', '..gGGgk.kGGgk...', '.kfffk..kfffk...', '.kkkk...kkkk....'],
    hellbender: ['.......bb.....bb.......', '........b.....b........', '.bbbb..bbbbbbbbb.......', 'bebbbbbblllbdlbbbbb....', 'bbbblllldlllllllbbbbbb.', 'bebbbbbbldblllbbbbbdbbb', '.bbbb..bbbbbdbbb.......', '........b.....b........', '.......bb.....bb.......'],
  };
  const PAL = { siren: { k: DARK, o: f(0.29, 0.045, 115), h: f(0.42, 0.06, 105), H: f(0.57, 0.06, 120), m: f(0.42, 0.09, 25), f: f(0.87, 0.045, 62), d: f(0.9, 0.02, 215), D: f(0.7, 0.035, 235), r: ROCK[1], R: ROCK[2] }, boojum: { k: DARK, h: f(0.3, 0.035, 280), g: f(0.46, 0.022, 275), G: f(0.7, 0.015, 260), f: f(0.78, 0.07, 60), e: DARK, m: f(0.45, 0.08, 30), r: f(0.6, 0.23, 22), a: f(0.68, 0.17, 155) },
    hellbender: { b: f(0.5, 0.085, 58), l: f(0.61, 0.085, 70), d: f(0.36, 0.06, 50), e: DARK } };
  const ORB = ['.oo.', 'oWWo', 'oWWo', '.oo.'], ORB2 = ['.ooo.', 'oWWWo', 'oWWWo', 'oWWWo', '.ooo.'];
  const BEND = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 2, 1, 0];
  function creature(c, x) { // found: there it is, small and plain, and it keeps still
    if (c.kind === 'lights') { for (const [i, j, o] of [[-9, -15, ORB], [0, -19, ORB2], [10, -14, ORB]]) { halo(x + i, c.y + j, o === ORB ? 6.5 : 8.5, 0.6); PX.sprite(o, x + i - (o.length >> 1), c.y + j - (o.length >> 1), { o: GLOW, W: MOON }) } return }
    const s = SPR[c.kind], w = s[0].length, h = s.length, at = c.kind === 'siren' ? [c.flip ? x - w : x + 1, c.side > 0 ? c.y + 15 : c.y + 2] : [x - (w >> 1), c.y + (c.by === 'fog' ? 3 : -1)];
    if (c.kind === 'siren') moonlight(c, x, 0, 0.8);
    if (c.kind === 'hellbender') { // seen from above, in a slow bend
      const on = (i, j) => i >= 0 && i < w && s[j - BEND[i]] !== undefined && s[j - BEND[i]][i] !== '.'; for (let j = -2; j <= h + 2; j++) for (let i = -1; i <= w; i++) { const X = x - 11 + i, Y = c.y - 5 + j; if (on(i, j)) PX.set(X, Y, PAL.hellbender[s[j - BEND[i]][i]]); else if (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) tint(X, Y, MURK, 0.8) } return }
    PX.sprite(s, at[0], at[1] - h, PAL[c.kind], c.kind === 'siren' && c.flip);
  }

  function paint(ci) { // one chunk: ground, water, then what stands on it, back to front
    const b = new Uint32Array(CW * H).fill(0), X0 = ci * CW, put = (x, y, c) => { x -= X0; if (x >= 0 && x < CW && y >= y0 && y < H) b[y * CW + x] = c };
    const riv = []; for (let i = -28; i < CW + 28; i++) { const X = X0 + i, v = wide(X); riv[i + 28] = { y: yc(X), h: v.h, r: v.m, q: v.q } }
    for (let i = 0; i < CW; i++) {
      const X = X0 + i, c = ramp(doyOf(X)), r = riv[i + 28], mk = clamp((r.r - 0.75) * 1.5, 0, 1);
      for (let y = y0; y < H; y++) {
        const by = BAYER[((y & 3) << 2) | (X & 3)], d = Math.abs(y - r.y), patch = Math.sin(X / 13 + y / 7) + Math.sin(X / 29 - y / 11 + 2);
        let v = patch + (by - 0.5) * 1.4 > 0.25 ? c[0] : c[1];
        if (hash(X, y) < 0.018) v = c[3]; else if (hash(X >> 1, y >> 1) < 0.05) v = c[1];
        if (r.q > 0) { const mud = by < mk; if (d < r.h) v = (mud ? MUD : WTR)[d < r.h * 0.5 ? 1 : 0]; else if (d < r.h + 1.1) v = mk > 0.4 ? WET : SAND; else if (r.r < -0.9 && d < r.h + 3.4) v = by < 0.75 ? SAND : v; } else if (d < 1 && (X & 3) < 2) v = SAND;
        b[y * CW + i] = v;
      }
    }
    const near = clues.filter((c) => c.x > X0 - 36 && c.x < X0 + CW + 36), things = near.map((c) => [c.y, c.x, 2, c]), snows = near.filter((c) => c.by === 'snow');
    for (const c of near) if (c.pool) pool(c, put, riv, X0);
    for (let gy = Math.floor(y0 / 7); gy <= H / 7 + 1; gy++) for (let gx = Math.floor((X0 - 24) / 11); gx <= (X0 + CW + 24) / 11; gx++) {
      const x = gx * 11 + ((hash(gx, gy) * 10) | 0), y = gy * 7 + ((hash(gx, gy + 99) * 6) | 0), d = Math.abs(y - yc(x)) - 13, k = hash(gx, gy + 7), wild = clamp(d / (amp + 26), 0, 1);
      if (d < 0 || near.some((c) => c.clear && x > c.clear[0] - 6 && x < c.clear[0] + c.clear[2] + 6 && y > c.clear[1] && y < c.clear[1] + c.clear[3] + 9)) continue; if (k < wild * 1.05) things.push([y, x, 0, k, gx * 7 + gy]); else if (k < 0.42 + wild * 0.5) things.push([y, x, 1, k, gx * 3 + gy]);
    }
    things.sort((a, c) => a[0] - c[0]);
    const mixAt = (x, y, c, a) => { x -= X0; if (x >= 0 && x < CW && y >= y0 && y < H) b[y * CW + x] = PX.mix(b[y * CW + x], c, a) };
    for (const [y, x, kind, it, s] of things) { const c = ramp(doyOf(x)); if (kind === 2) { stand(it, put, mixAt, c, X0); continue }
      if (!kind) { const w = 7 + ((hash(s, 3) * 7) | 0), h = 6 + ((hash(s, 4) * 6) | 0); let t = c.slice(4); for (const q of snows) { const d = snowed(q, x, y); if (d > 0) t = [PX.mix(t[0], SNOW[0], 0.42 * d), PX.mix(t[1], SNOW[1], 0.12 * d), t[2]] } hill(put, x, y, w, h, 0.15 + 0.35 * hash(s, 5), t, X0) }
      else { const t2 = hash(s, 6) < 0.3 ? c[3] : c[2], r = 2 + (hash(s, 7) < 0.4 ? 1 : 0); for (let j = -r * 2; j <= 0; j++) { const w = j < -r ? r + j + r : j > -1 ? 0 : r; for (let i = -w; i <= w; i++) put(x + i, y + j, i + j < -r - 1 ? c[4] : i > 0 && j > -r ? c[6] : t2) } } }
    // a plank bridge and a year at every new year
    for (let Y = 1981; Y < 2040; Y++) { const x = Math.round(M.xOf(Date.UTC(Y, 0, 1, 5))); if (x < X0 - 30 || x > X0 + CW + 4) continue; const m = Math.round(yc(x)), wd = fromLab(L(0.62, 0.075, 65)), wk = fromLab(L(0.42, 0.06, 50)); for (let y = m - 15; y <= m + 15; y++) for (let i = -2; i <= 2; i++) put(x + i, y, Math.abs(i) === 2 ? wk : (y & 1) ? wd : wk) }
    return b;
  }
  M.reset = () => { chunks.clear(); settled = '' };
  M.layout = (h, top, bottom) => { const k = `${h}|${top}|${bottom}|${RV.ov ? RV.ov.days : 0}`; if (k === key) return; key = k; H = h; y0 = top; y1 = bottom; cy = Math.round(top + (bottom - top) * 0.6); amp = Math.min(34, (bottom - top) * 0.13); chunks.clear(); wideC.clear() };
  const NW = 64, NH = 32, NS = new Float32Array(NW * NH); for (let i = 0; i < NS.length; i++) NS[i] = hash(i, 91); // long, low banks of mist
  const n2 = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), r = v * v * (3 - 2 * v), g = (i, j) => NS[(j & 31) * NW + (i & 63)]; return lerp(lerp(g(a, b), g(a + 1, b), s), lerp(g(a, b + 1), g(a + 1, b + 1), s), r) };
  const mistAt = (x, y) => 0.6 * n2(x / 46, y / 13) + 0.28 * n2(x / 19 + 9, y / 6 + 5) + 0.12 * n2(x / 8, y / 3);
  const TOPCANOE = ['..kkkkkkkk..', '.kBBBBBBBBk.', 'kCBdJJhdBBCk', 'kCBdJJhdBBCk', '.kBBBBBBBBk.', '..kkkkkkkk..'];
  let flags = [];
  M.flagAt = (x, y, near) => { let best = null, d = near; for (const f of flags) { const e = Math.hypot(Math.max(f.x - x, 0, x - f.x - 11), Math.max(f.y - 18 - y, 0, y - f.y)); if (e <= d) { d = e; best = f.m } } return best };
  // clues are met as flags are: on the drawing, or within near of it (22 real pixels, a fingertip)
  let seenAt = [];
  const off = (x, y, a, b, w, h) => Math.hypot(Math.max(a - x, 0, x - a - w), Math.max(b - y, 0, y - b - h)); // how far from a box
  M.clueAt = (x, y, near) => { let best = null, d = near; for (const [c, ...box] of seenAt) { const e = off(x, y, ...box); if (e <= d) { d = e; best = c } } return best };
  M.tapped = (x, y, near) => {
    const flag = M.flagAt(x, y, near), clue = M.clueAt(x, y, near); if (!flag || !clue) return { flag, clue };
    const f = flags.find((f) => f.m === flag), [, ...box] = seenAt.find((s) => s[0] === clue); return off(x, y, ...box) <= off(x, y, f.x, f.y - 18, 11, 18) ? { clue } : { flag };
  };
  M.draw = (s) => { // without the archive there is nothing to draw but mist
    const B = PX.buf, W = PX.W, blank = !RV.ov, X = M.xOf(s.ms), cx = Math.round(s.cx), L0 = Math.floor(X) - cx, t = s.t;
    // sky and the far hills over the edge of the map
    const P = VS.skyAtHour(13); for (let y = 0; y < y0 + 1; y++) { const u = clamp(y / y0, 0, 1) * 4, i = Math.min(3, u | 0), a = P[i], b = P[i + 1], f = sstep(0.25, 0.75, u - i); for (let x = 0; x < W; x++) B[y * W + x] = BAYER[((y & 3) << 2) | (x & 3)] < f ? b : a }
    for (let x = 0; x < W; x++) { const a = X * 0.25 + x, b = X * 0.5 + x, h1 = y0 - 9 - 5 * Math.sin(a / 31) - 3 * Math.sin(a / 13 + 1), h2 = Math.min(y0 - 1, y0 - 4 - 4 * Math.sin(b / 23 + 2) - 2 * Math.sin(b / 9)); for (let y = Math.max(0, h1 | 0); y <= y0; y++) B[y * W + x] = y < h2 ? P[5] : P[6] }
    settle(); const seen = new Set(); for (let ci = Math.floor(L0 / CW); ci <= Math.floor((L0 + W) / CW); ci++) { let c = chunks.get(ci); if (!c) chunks.set(ci, (c = paint(ci))); seen.add(ci); const ox = ci * CW - L0, a = Math.max(0, -ox), b = Math.min(CW, W - ox); if (b <= a) continue; for (let y = y0; y < H; y++) B.set(c.subarray(y * CW + a, y * CW + b), y * W + ox + a) }
    if (chunks.size > 40) for (const k of chunks.keys()) if (!seen.has(k)) { chunks.delete(k); if (chunks.size < 24) break }
    const shown = clues.filter((c) => c.x > L0 - 40 && c.x < L0 + W + 40); for (const c of shown) if (c.kind === 'hellbender' && !M.found(c)) shadow(c, L0, t);
    // light on the water, running downstream
    for (let x = 0; x < W; x++) { const xx = L0 + x, v = wide(xx); if (!(v.q > 0)) continue; const h = v.h, y = yc(xx), mud = v.m > 1.1; for (let r = -2; r <= 2; r++) { const oy = Math.round((r / 2.6) * h), n = Math.floor((xx - t * 9 + r * 31) / 5); if (Math.abs(oy) < h - 0.6 && hash(n, r + 70) > 0.8) PX.set(x, y + oy, (mud ? MUD : WTR)[2]) } }
    for (const c of shown) if (M.found(c)) creature(c, c.x - L0); else if (CLUE[c.kind]) CLUE[c.kind](c, c.x - L0, t);
    seenAt = shown.map((c) => [c, c.box[0] - L0, c.box[1], c.box[2], c.box[3]]);
    // not yet: past the last reading the map is mist
    const xn = blank ? -99 : M.xOf(RV.now) - L0 + 2; if (xn < W) { const f = [PX.mix(P[3], P[2], 0.3), P[3], PX.mix(P[3], P[4], 0.55), P[4]]; for (let y = y0; y < H; y++) for (let x = Math.max(0, xn | 0); x < W; x++) { const v = mistAt(x + t * 1.6 + X, y), e = (x - xn) / 34 + (v - 0.5) * 0.5 + (BAYER[((y & 3) << 2) | (x & 3)] - 0.5) * 0.1; if (e < 0.12) continue; const i = y * W + x, c = f[v > 0.66 ? 3 : v > 0.5 ? 2 : v > 0.36 ? 1 : 0]; B[i] = e > 0.62 ? c : PX.mix(B[i], c, e > 0.36 ? 0.7 : 0.38) } }
    const xf = M.xOf(RV.first) - L0; if (xf > 0) for (let y = y0; y < H; y++) for (let x = 0; x < Math.min(W, xf); x++) if (BAYER[((y & 3) << 2) | (x & 3)] < (xf - x) / 26) B[y * W + x] = P[4];
    flags = []; if (blank) seenAt = []; M.at = [cx, Math.round(yc(X))]; if (blank) return;
    // years, then landmarks
    for (let Y = 1985; Y < 2040; Y++) { const ms = Date.UTC(Y, 0, 1, 5), x = Math.round(M.xOf(ms)) - L0; if (x < -30 || x > W + 4 || ms > RV.now) continue; const m = Math.round(yc(M.xOf(ms))) - 18, tw = PX.textW(String(Y)), a = s.sign;
      if (a && Math.abs(2 * x - 2 * a[0] - a[2]) < tw + 9 + a[2] && m + 3 > a[1] && m - 10 < a[1] + a[3]) continue; // a year half under the date reads as a mistake
      PX.rect(x - (tw >> 1) - 3, m - 9, tw + 7, 11, DARK); PX.rect(x - (tw >> 1) - 2, m - 8, tw + 5, 9, PX.color(0.72, 0.075, 72)); PX.text(String(Y), x - (tw >> 1), m, DARK) }
    for (const m of M.moments) { const x = Math.round(M.xOf(m.ms)) - L0; if (x < -40 || x > W + 40) continue; const y = Math.round(yc(M.xOf(m.ms)) + wide(Math.round(M.xOf(m.ms))).h + 15); M.flag(x, y, m, Math.abs(x - cx) < 5, t); flags.push({ x, y, m }) }
    // the canoe
    const y = Math.round(yc(X)); if (s.wake > 0.05) for (let i = 0; i < 9; i++) { const k = i * 2.2 * s.wake * s.dir; PX.set(cx - 7 * s.dir - k, y - 2 - i * 0.5, INK); PX.set(cx - 7 * s.dir - k, y + 1 + i * 0.5, INK) }
    PX.sprite(TOPCANOE, cx - 6, y - 3, { k: DARK, B: BLUE, C: PX.color(0.82, 0.09, 235), d: PX.color(0.42, 0.12, 258), J: PX.color(0.62, 0.15, 32), h: PX.color(0.86, 0.09, 85) });
  };
  const HI = ['..b....', '.bbb..b', 'bb.bbbb', 'b...bb.'], LO = ['.a.a.a.', '..aaa..', 'aaaaaaa', '..aaa..', '.a.a.a.'];
  M.flag = (x, y, m, on) => { const wet = m.wet, c = wet ? BLUE : HOT; PX.rect(x - 1, y - 14, 1, 14, DARK); PX.rect(x, y - 14, 1, 14, INK); PX.rect(x - 1, y - 18, 13, 9, DARK); PX.rect(x, y - 17, 11, 7, on ? INK : PX.color(0.9, 0.03, 90)); PX.sprite(wet ? HI : LO, x + 2, y - (wet ? 15 : 16), { b: c, a: c }) };

  M.icon = (x, y) => { PX.rect(x, y, 1, 15, INK); PX.rect(x + 1, y, 9, 6, INK); PX.sprite(['..b....', '.bbb..b', 'bb.bbbb'], x + 2, y + 1, { b: BLUE }) };

  // ---- the whole record in one strip
  let mk = '', mb = null;
  M.mini = (x, y, w, h, ms, st) => {
    const o = RV.ov, a = RV.first, b = RV.now, X = (t) => Math.round(((t - a) / (b - a)) * (w - 1)), k = `${w}|${h}|${o ? o.days : 0}|${st.key || 0}`;
    if (k !== mk) { mk = k; mb = new Float32Array(w).fill(0.1); if (o) for (let i = 0; i < w; i++) { let mx = 0; const i0 = Math.floor((a + ((b - a) * i) / w - o.dayMs) / D), i1 = Math.max(i0 + 1, Math.floor((a + ((b - a) * (i + 1)) / w - o.dayMs) / D)); for (let j = Math.max(0, i0); j < i1 && j < o.days; j++) if (o.flow[j] > mx) mx = o.flow[j]; mb[i] = clamp(Math.log(mx / 1500) / Math.log(45000 / 1500), 0.02, 1) ** 1.3 } }
    const cur = clamp(X(ms), 0, w - 1);
    for (let i = 0; i < w; i++) { const v = 1 + 2 * Math.round((mb[i] * (h - 1)) / 2); PX.rect(x + i, y + ((h - v) >> 1), 1, v, i <= cur ? st.on : st.off) }
    return x + cur;
  };
  M.miniX = (ms, w) => ((ms - RV.first) / (RV.now - RV.first)) * (w - 1);

  // ---- landmarks, from the archive: the highest water of every year, the great rises and the dry spells
  const BUILD = 20 * 36e5; // the longest build to a crest that the music makes: start there and the crest is 50 seconds away
  M.find = async () => {
    const [big, yearly] = await Promise.all([HTB_ARCHIVE.findMoments({}), HTB_ARCHIVE.findMoments({ yearly: true })]), out = [];
    // 'highest of 1998' is said only where the record can say it: the year has all but a few weeks, and no other day in it ran higher
    const truly = (m) => {
      const y = RV.cal(m.ms).y, a = Date.UTC(y, 0, 1, 5), b = Math.min(Date.UTC(y + 1, 0, 1, 5), RV.now); let had = 0, top = 0, at = 0;
      for (const s of RV.ov.spans.A) had += Math.max(0, Math.min(b, s[1]) - Math.max(a, s[0]));
      for (let t = a; t < b; t += D) { const q = RV.daily(t); if (q > top) { top = q; at = t } }
      return had > (b - a) * 0.92 && Math.abs(at + D / 2 - m.ms) < 2 * D;
    };
    // each says its own day and flow, since the canoe waits upstream of it
    const day = (m) => { const c = RV.cal(m.ms); return `${c.mon} ${c.d}` }, cfs = (m) => `${Math.round(m.cfs).toLocaleString('en-US')} cfs`;
    const label = (m) => m.kind === 'dry' ? `${m.days} days of low water, to ${day(m)}`
      : `${m.kind === 'low' ? 'Lowest since 1985' : m.kind === 'rise' ? 'Fastest rise' : m.kind === 'spring' ? 'Spring rise' : truly(m) ? `Highest of ${RV.cal(m.ms).y}` : 'High water'}: ${day(m)}, ${cfs(m)}`;
    for (const m of [...big, ...yearly]) {
      const wet = m.kind !== 'dry' && m.kind !== 'low', k = out.findIndex((o) => Math.abs(o.ms - m.ms) < 20 * D), o = out[k]; // two flags would stand on each other: the higher water keeps its own
      if (o && (Math.abs(o.ms - m.ms) < 3 * D || !o.wet || !wet || o.cfs >= m.cfs)) continue; if (o) out.splice(k, 1);
      out.push({ ms: m.ms, from: wet ? Math.max(m.fromMs, m.ms - BUILD) : m.fromMs, wet, cfs: m.cfs, label: label(m) });
    }
    M.moments = out.sort((a, b) => a.ms - b.ms);
  };
  return M;
})();

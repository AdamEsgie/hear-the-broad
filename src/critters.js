// ===================================================================================================================
// CRITTERS: four rare visitors in the scene, from local folklore and from the river itself. Load it after vista.js.
//
//   CRITTERS.draw(s)    use it in place of VS.draw(s): it paints the scene, and into it the visitor, if there is one.
//                       s as for VS.draw, and: mode 'now' | 'past'; beat, the bar being played and how far into it (12.5:
//                       half way through bar 12); busy, true while time is moved by hand or still loading
//   CRITTERS.who        a function the page gives: (ms) -> { kind, from, to, by } or null, the visit that hour belongs to
//                       (state.js: RV.who); by is 'snow' or 'fog' for the Boojum: his coat and the mist go by it. Without who() nobody comes
//   CRITTERS.onSeen     optional: called once with the visit when its creature has stood in full view
//   CRITTERS.visit      { kind, from, to, a, len, x, y } while one is here: a is its own time in seconds (see TIMES), x and y the pixel it is at (the lights
//                       have none), step (the Boojum's: how many beats one lasts as he comes), for the sound; else null. It stands still while the page is paused or the map is open
//
//   'siren'       on rocks at the river's edge. A ring leaves her rocks on every bar line, in time with her song
//   'lights'      warm lights over the farthest ridge. On every bar line one of them flares: that is where a bell belongs
//   'boojum'      walks along the crest of the nearest ridge, stops, looks at us, and goes over the top
//   'hellbender'  slides beneath the canoe from the near side to the far one
//
// The dog knows first: its ears go up and it looks the right way LEAD seconds before there is anything to see. It is the only hint.
// In the past a visit lasts as long as TIMES says, however few its hours. When it is now, the Siren and the lights stay for as long
// as the hour holds them, and the other two come by again after a while.
// It needs from vista.js: s.heed (which way the dog looks), s.under(y) (called before the canoe is painted), VS.pal, VS.day,
// VS.water, VS.crest and VS.yR; and s.clear, a gap in the mist that hides the hours to come. From boat.js: BOAT.DOG and BOAT.CAT (with the cat in the canoe, it is the cat that knows). From calls.js: CALLS.sings, whether a note of the Siren's sounds.
// ===================================================================================================================
const CRITTERS = (() => {
  'use strict';
  const { clamp, lerp, sstep, hash, lab, mixLab, fromLab, mix, BAYER } = PX, HOUR = 36e5, LEAD = 1.6;
  // seconds from the moment the dog looks up: when it begins to show, when it is all there, when it begins to go, when it is gone. gap: now, until the next time
  const TIMES = { siren: [LEAD, 3.4, 11, 13.2, 0], lights: [LEAD, 4, 11.5, 14.5, 0], boojum: [LEAD, 2.6, 10.4, 13, 75], hellbender: [LEAD, 3, 12.6, 14, 75] };
  const BEAT = 0.625, COME = LEAD + 6 * BEAT, GO = LEAD + 12 * BEAT; // when the Boojum stops, and when he walks on. In the past both are beats of the music, for an hour begins on a bar line
  const C = { who: null, onSeen: null, visit: null, TIMES, WALK: [COME, GO, BEAT] };

  // ---- the dog, listening: it gets up, puts its front paws on the edge of the canoe and holds quite still. (Rows from the top of its ears; the hull hides its hind legs)
  const UP = ['.......aawwwww.....', '......aaawwwww.....', '.....aaawwwwww.....', '.w..aaaawwwwwww....', '.ww.aaawwwwwwwww...', '..waaawwwwww.www...', '..waawwwwww...ww...', '...wwwwwwww...www..', '...wwwwwww.....ww..', '...wwwwww......www.'],
    AHEAD = ['..........e.e......', '.........eeewww....', '.........eewkwwww..', '..........wwwwwwn..', '.........wrrrww....', '........wwwwrr.....', ...UP];
  const mirror = (rows) => rows.map((r) => [...r].reverse().join(''));
  Object.assign(BOAT.DOG, {
    heed: { x: 27, y: -14, rows: AHEAD },
    heedUp: { x: 27, y: -14, rows: ['...............wn..', '..........e.ewkww..', '..........eewwww...', '..........wwwww....', '.........wrrrr.....', '........wwwrr......', ...UP] },
    heedBack: { x: 25, y: -14, rows: mirror(AHEAD) },
    // over the side, nose to the water
    heedDown: { x: 26, y: -9, rows: ['..w................', '..w....aaa.........', '..ww.aaaawwww......', '...aaaaawwwwwww....', '...aaawwwwwwwwww...', '...aawwwwwwwwwww...', '...awwwwwwwwwwww...', '...wwwww.wwwwwww...', '...wwww...wwwww....', '...www....wwww.....', '...www....www......'],
      over: ['', '', '', '', '', '', '............e.e....', '...........eewwe...', '..........rewwwww..', '..........rrwwwkw..', '...........wwwwwww.', '..........ww.wwwwn.', '..........ww..ww...', '..........ww.......'] },
  });
  // the cat does it its own way: it sits up, all eyes, with its tail in the air, and at the water puts a paw over the side
  const CATUP = ['Tt....tttjjjj.', '.tt..tTttwwwt.', '.ttttTtttwwwt.', '..tttTttwwwt..', '..ttttttwwwt..', '..ttwwttwwwww.'], EARS = ['.......t.....t', '.......tyt.tyt'],
    CATAHEAD = [...EARS, '.......tttTttt', '.T.....tGktkGt', 'tt.....tkktkkt', 'tt.....twwywwt', ...CATUP];
  Object.assign(BOAT.CAT, {
    heed: { x: 28, y: -10, rows: CATAHEAD },
    heedUp: { x: 28, y: -10, rows: [...EARS, '.......tGktkGt', '.T.....tkktkkt', 'tt.....twwywwt', 'tt.....twwwwwt', ...CATUP] },
    heedBack: { x: 28, y: -10, rows: mirror(CATAHEAD) },
    heedDown: { x: 27, y: -6, rows: ['.T............', '.tt...........', '..t..tttt.....', '..tttTtTtt....', '..ttTtTtttt...', '..tttttttttt..', '..ttt..ttttt..', '..tww..ttttt..'],
      over: ['', '', '', '', '......t.....t.', '......tyt.tyt.', '......tttTttt.', '......tGktkGt.', '......tkktkkt.', '......twwywwt.', '.......wwwtt..', '..........tT..', '..........ww..'] },
  });

  // ---- colour: each letter by the light of the hour, as in boat.js. glow: how much of its own light it has
  const INK = {
    // the Siren
    w: [0.9, 0.022, 215], d: [0.76, 0.035, 225], D: [0.58, 0.045, 235], E: [0.44, 0.05, 245], s: [0.88, 0.05, 62], S: [0.73, 0.065, 45], m: [0.42, 0.09, 25],
    q: [0.37, 0.05, 125], u: [0.64, 0.05, 170], t: [0.6, 0.025, 210], r: [0.44, 0.022, 225], R: [0.3, 0.025, 245],
    // the Boojum
    g: [0.72, 0.018, 265], l: [0.9, 0.02, 245], G: [0.6, 0.022, 275], H: [0.42, 0.03, 285], f: [0.76, 0.06, 55], F: [0.58, 0.055, 45], k: [0.16, 0.02, 280], y: [0.95, 0.06, 95],
    a: [0.56, 0.02, 265], A: [0.4, 0.025, 275], e: [0.86, 0.08, 90],
    i: [0.5, 0.024, 48], I: [0.39, 0.022, 45], j: [0.2, 0.02, 45], L: [0.78, 0.016, 80], // (and his coat in snow)
    // the hellbender
    b: [0.5, 0.055, 70], B: [0.4, 0.05, 62], x: [0.28, 0.04, 55], o: [0.62, 0.07, 75],
  };
  let pal = {}, palOf = null;
  function ink() {
    const P = VS.pal; if (P === palOf) return; palOf = P; pal = {}; const day = VS.day;
    for (const k in INK) {
      const c = lab(INK[k]), own = 'wdDEsSm'.includes(k) ? 0.75 : 'tu'.includes(k) ? 0.6 : 'rqQ'.includes(k) ? 0.4 : 'glfFiIL'.includes(k) ? 0.42 : 'yk'.includes(k) ? 1 : 0, l = lerp(lerp(0.6, 1, day), 1, own), q = lerp(lerp(0.68, 1, day), 1, own); let v = [c[0] * l, c[1] * q, c[2] * q];
      v = mixLab(v, P.lit, own === 1 ? 0 : 0.08 + 0.05 * day); if ('glGHfF'.includes(k)) v = mixLab(v, P.haze, 0.1); // the ridge is a way off, and the next one farther
      if ('aAe'.includes(k)) v = mixLab(v, P.haze, 0.35);
      pal[k] = fromLab(v);
    }
    pal.back = fromLab(mixLab(lab([0.55, 0.05, 90]), P.lit, 0.15)); pal.fog = fromLab(mixLab(P.haze, lab([lerp(0.62, 0.9, day), 0.02, 255]), 0.55)); pal.glow = fromLab(lab([0.86, 0.06, 215])); pal.ring = VS.water.gl; pal.ring2 = VS.water.g2;
    pal.gem = [[[0.66, 0.24, 20], [0.9, 0.1, 15]], [[0.76, 0.2, 152], [0.94, 0.1, 155]]].map((a) => a.map((c) => fromLab(lab(c))));
  }
  // rows of letters, let in and out by a dither (a: 0 nothing .. 1 all of it). keep(X, Y) false: that pixel is behind something
  function stamp(rows, x, y, a = 1, flip = false, keep) {
    const B = PX.buf, W = PX.W, H = PX.H;
    for (let j = 0; j < rows.length; j++) { const row = rows[j], n = row.length, Y = y + j; if (Y < 0 || Y >= H) continue;
      for (let i = 0; i < n; i++) { const c = pal[row[flip ? n - 1 - i : i]], X = x + i; if (c === undefined || X < 0 || X >= W || (a < 1 && BAYER[((Y & 3) << 2) | (X & 3)] > a) || (keep && !keep(X, Y))) continue; B[Y * W + X] = c }
    }
  }
  // light in the air: the picture itself, a little nearer to colour c, in a dithered round patch
  function halo(x, y, rx, ry, c, a, foot = PX.H, left = 0) { // it ends above row foot, and fades out towards column left
    const B = PX.buf, W = PX.W;
    for (let j = Math.max(0, Math.ceil(y - ry)), e = Math.min(foot, y + ry); j < e; j++) for (let i = Math.max(left, Math.ceil(x - rx)), f = Math.min(W, x + rx); i < f; i++) {
      const d = 1 - Math.hypot((i - x) / rx, (j - y) / ry); if (d <= 0) continue;
      const v = d * a * 4 * (left ? Math.min(1, (i - left) / 12) : 1) + BAYER[((j & 3) << 2) | (i & 3)] - 0.5, n = v < 0.5 ? 0 : v < 1.5 ? 1 : v < 2.5 ? 2 : 3; if (n) B[j * W + i] = mix(B[j * W + i], c, n * 0.13);
    }
  }

  // =============================================================================================================== THE SIREN
  const ROCKS = [
    '..............ttt..............',
    '.........ttttrrrrtt............',
    '........trrrrrrrrrRt...........',
    '....tt..rrrrrrrrRrrrR..ttt.....',
    '..ttrrt.rrrrrrrRRtrrrRtrrrt....',
    '.trrrrRtrrrrrrRRtrrrrRRrrrrR...',
    '.rrrrRRrrrrrrRRRrrrrRRRrrrRRt..',
    'rrrRRRRrrrrRRRRrrrrRRRRrrRRRrR.',
    'RRRRRRRRRRRRRRRRRRRRRRRRRRRRRRR',
    '.RR.RRRRRRRRRRRRRRRRRRRRR..RRR.',
  ];
  // she sits looking up the river, to the left: the neck and the sleeves of her dress closed, one hand at her wet hair, the hem in the water
  const SIREN = [
    '.......wd.......',
    '......wwwd......',
    '.....wwwwdd.....',
    '.....wwdwdd.....',
    '.....wwdwdd.....',
    '.....wwwdddD....',
    '....sswwdddD....',
    '..wwwSwwwddD....',
    '.wwwwwwwwwddDE..',
    'wwwwwwwwwddDDE..',
    'wwwdwwdwddDDE...',
    '.wwdwwdwdDE.....',
    '.wwdwdwwdD......',
    '.dddwddwDE......',
  ];
  const HEAD = [ // listening; and singing, chin up and eyes closed
    ['..uuqq...', '.sqqqqq..', '.ssqqqqq.', '.kssqqqqq', 'ssssSqqqq', '.sssSqqq.', '..sSSqq..'],
    ['...uuqq..', '..ssqqqq.', 'ssSssqqqq', '.sssssqqq', 'mmsssSqqq', '.ssssSqq.', '...SSqq..'],
  ];
  // her hair is wet and has come apart into locks. Each is a line from the head down, [column, how many pixels wide] a row; where it is wide it lies on the rock.
  // lit: the rows the moon catches
  const LOCKS = [
    { y: 6, x: [[7, 2], [6, 2], [5, 2], [5, 2], [5, 2], [5, 2], [4, 2], [4, 1], [4, 1], [3, 1]], sway: 0.3, lit: [2, 5], front: true }, // over the near shoulder
    { y: 5, x: [[9, 3], [9, 3], [10, 2], [10, 2], [11, 2], [11, 2], [11, 2], [12, 2], [12, 2], [13, 2], [13, 2], [14, 1], [14, 1]], sway: 0.5, lit: [9, 9] },
    { y: 4, x: [[10, 3], [11, 3], [12, 2], [13, 2], [13, 2], [14, 2], [14, 2], [14, 2], [15, 2], [15, 3], [16, 4], [18, 3], [20, 2], [21, 2]], sway: 0.8, lit: [2, 6] },
    { y: 4, x: [[11, 2], [13, 1], [14, 1], [15, 1], [16, 1], [16, 1], [17, 1], [17, 1], [17, 2], [18, 3], [20, 4], [23, 3], [25, 3], [27, 3], [29, 3]], sway: 1.3, lit: [8, 11] },
  ];

  // the bank slides by at 11 pixels an hour (vista.js, off[4]), in steps of its own: what stands on it must take the same steps
  const slid = (v, s, px) => { const h = (ms) => (Math.round((ms / HOUR) * 12.5) / 12.5) * px; return s.mode === 'past' ? Math.floor(h(s.ms)) - Math.floor(h(v.ms0)) : 0 };
  // she comes in with the bank, from the right, and stops short of the lit part of the ridge behind her
  const spot = (v, s) => { const X = s.canoeX, W = PX.W, x = s.mode === 'past' ? Math.min(X + 145, W + 6) - slid(v, s, 11) : Math.min(X + 104, W - 20); return { x: Math.max(x, X + (s.wide ? 70 : 47)), y: VS.yR + 9 } };
  function siren(v, s, k) {
    const { x, y } = spot(v, s);
    v.x = x; v.y = y - 10; const t = v.t, sings = !s.motion || CALLS.sings, X = x - 9, Y = y - 18; // her mouth is open and her head back for as long as a note lasts (calls.js)
    stamp(ROCKS, x - 15, y - 9, Math.min(1, k * 1.5));
    const lock = (l) => l.x.forEach(([a, n], j) => {
      const free = clamp((j - 2) / 9, 0, 1) ** 1.3, q = X + a + Math.round(free * l.sway * (0.7 + 1.5 * Math.sin(t * 1.2 - j * 0.3 + l.y))); if (q + n < 0) return;
      stamp([(j >= l.lit[0] && j <= l.lit[1] ? 'u' : 'q') + 'qqqq'.slice(0, n - 1)], q, Y + l.y + j, k);
    });
    LOCKS.forEach((l) => { if (!l.front) lock(l) });
    stamp(SIREN, X, Y + 6, k); stamp(HEAD[sings ? 1 : 0], X + 3, Y, k);
    LOCKS.forEach((l) => { if (l.front) lock(l) });
  }
  // what the water has of her: the pale dress, broken up, and the rings. Painted before the canoe, which hides them
  function sirenWater(v, s, k) {
    const { x, y } = spot(v, s), t = v.t, B = PX.buf, W = PX.W;
    for (let r = 0; r < 17; r++) {
      const n = Math.sin(t * 1.7 + r * 1.3), l = Math.round((10 - r * 0.42) * (0.75 + 0.25 * n)), X = Math.round(x - 4 - l / 2 + n * (0.5 + r * 0.12)), Y = y + r; if (r > 3 && hash(r, Math.floor(t * 1.5 + r * 0.37)) < 0.22 + r * 0.02) continue;
      if (Y < PX.H) for (let i = Math.max(0, X); i < Math.min(W, X + l); i++) if (k > BAYER[((r & 3) << 2) | (i & 3)]) B[Y * W + i] = mix(B[Y * W + i], pal.glow, 0.6 - r * 0.027);
    }
    const far = s.wide ? 46 : 32;
    for (let n = 0; n < 2; n++) { // a ring from every bar line, each two bars old when it is gone
      const age = ((s.beat % 1) + 1) % 1 + n; if (v.a - age * 2.5 < LEAD) continue; // (none set out before she came)
      const g = 1 - (1 - age / 2) ** 1.6, rx = 15 + far * g, ry = rx * 0.2; ring(x - 4, y - 1, rx, ry, age < 0.55 ? pal.ring : pal.ring2, age / 2, Math.floor(s.beat) - n);
    }
  }
  function ring(cx, cy, rx, ry, c, old, seed) { // half an ellipse and more, in level runs, with gaps that widen as it ages
    const R = Math.round(ry);
    for (let j = -R; j <= R; j++) {
      const at = (q) => rx * Math.sqrt(Math.max(0, 1 - (q / (ry + 0.5)) ** 2)), a = at(j), b = at(Math.abs(j) + 1), Y = Math.round(cy + j); if (Y <= VS.yR + 1) continue;
      for (const d of [-1, 1]) for (let q = Math.floor(b); q <= a; q++) if (hash((q >> 2) + j * 31, seed * 7 + d) > old * 0.85) PX.set(Math.round(cx) + d * q, Y, c);
    }
  }
  // ======================================================================================================= THE BROWN MOUNTAIN LIGHTS
  // where each one hangs, in pixels from the canoe's column and above the ridge, and its colour. Low, as they are always told: 4 to 16 above it
  const LIGHTS = [[84, 12, [0.86, 0.14, 66]], [118, 8, [0.93, 0.1, 88]], [147, 14, [0.77, 0.17, 42]], [63, 13, [0.9, 0.12, 80]]], // four, and five while one is parted
    LIGHTS_TALL = [[48, 8, [0.86, 0.14, 66]], [16, 14, [0.93, 0.1, 88]], [66, 14, [0.77, 0.17, 42]], [-22, 11, [0.9, 0.12, 80]]];
  C.bell = (beat, n) => Math.floor(hash(Math.floor(beat), 77) * n); // which of n lights flares in this bar
  function lights(v, s, k) {
    const list = s.wide ? LIGHTS : LIGHTS_TALL, crest = VS.crest[0], t = v.t, W = PX.W, bar = ((s.beat % 1) + 1) % 1, rings = C.bell(s.beat, list.length), near = Math.min(1, (W - s.canoeX - 12) / (s.wide ? 170 : 70)), put = (x, y, c) => { if (x >= 0 && x < W && y < crest[x]) PX.set(x, y, c) };
    list.forEach(([dx, up, col], i) => {
      const kk = clamp(k * 1.7 - i * 0.16, 0, 1); if (kk <= 0) return;
      const flare = i === rings && kk > 0.9 ? Math.exp(-bar * 3.4) : 0, slow = 0.72 + 0.28 * Math.sin(t * (0.55 + i * 0.07) + i * 2.3), b = Math.min(1, kk * slow + flare);
      const x0 = s.canoeX + dx * near + 8 * Math.sin(t * 0.23 + i * 1.9) + 2.5 * Math.sin(t * 0.61 + i), c0 = crest[clamp(Math.round(x0), 0, W - 1)], y0 = c0 - up * (0.15 + 0.85 * sstep(0, 1, kk)) - 2 * Math.sin(t * 0.31 + i * 2.7);
      const apart = i === 0 ? 5 * sstep(5.5, 8.5, v.a) * (1 - sstep(10.5, 12.5, v.a)) : 0; // one of them parts in two for a while
      for (const d of apart > 0.6 ? [-1, 1] : [0]) {
        const x = Math.round(x0 + d * apart), y = Math.round(y0 + d * apart * 0.35), c = fromLab(lab(col)), hot = fromLab(mixLab(lab(col), lab([0.99, 0.03, 95]), 0.6 + 0.4 * flare)), r = 5 + 1.5 * b + 2.5 * flare;
        halo(x + 0.5, y + 0.5, r, r, c, (0.7 + 0.3 * flare) * b);
        if (b < 0.3) { put(x, y, c); continue }
        for (const [i2, j2] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(x + i2, y + j2, b > 0.5 ? hot : c);
        if (b > 0.62) for (const [i2, j2] of [[-1, 0], [-1, 1], [2, 0], [2, 1], [0, -1], [1, -1], [0, 2], [1, 2]]) put(x + i2, y + j2, c);
        if (flare > 0.3) for (let q = 0; q < 2; q++) for (const [i2, j2] of [[-1, -1], [-1, 2], [2, -1], [2, 2], [-2, q], [3, q], [q, -2], [q, 3]]) put(x + i2, y + j2, c);
      }
    });
  }

  // =============================================================================================================== THE BOOJUM
  // twenty pixels tall. l is the edge the light catches, g the coat, G and H its shade, f the face and hands. Walking to the left: a man in his own hair
  const TRUNK = [
    '....lggg......',
    '...lgggGG.....',
    '...fffggGG....',
    '..fkffgggG....',
    '...fFfglgGG...',
    '..llfgglgGG...',
    '..lllgGggG....',
    '..llggglgGG...',
    '...lgglggGGG..',
    '...lgGgggGG...',
    '...lgggGggGG..',
    '...lgglggGGG..',
  ];
  const LEGS = [
    ['...lgGggGGG...', '...lggGgGGG...', '..lggg.GGGG...', '..lgg...GGG...', '..lgg...GGGG..', '.lgg.....GGG..', '.ggg.....GGH..', 'ffg.....FGG...'],
    ['...lgGgGGG....', '...lggGGGG....', '...lgggGGG....', '....lgg.GGG...', '....lgg.GGH...', '....lgg.GG....', '....ggg.FG....', '...ffg........'],
    ['...lgGgggGG...', '...GGGggggG...', '..GGGG.gggg...', '..GGG...lgg...', '..GGG...lggg..', '.GGG.....lgg..', '.GGH.....ggg..', 'FFG.....ffg...'],
    ['...lgGgggG....', '...GGGgggG....', '...GGGGggg....', '....GGG.ggg...', '....GGG.ggg...', '....GGH.gg....', '....GGH.fg....', '...FFG........'],
  ];
  const ARM = [ // the near one: swung forward, hanging, swung back; and where the hand is. It ends half way down the thigh
    { x: 1, r: ['....ggH', '...lgGH', '...lgH.', '..lgGH.', '..lgH..', '.lgH...', '.gg....', 'ff.....'], hand: [0, 14] },
    { x: 4, r: ['.ggH', '.lgH', '.lgH', 'lgGH', 'lgH.', 'lgH.', 'ggH.', 'ff..', 'ff..'], hand: [3, 15] },
    { x: 5, r: ['ggH....', 'lgGH...', '.lgH...', '.lgGH..', '..lgH..', '..lgGH.', '...ggH.', '....ff.'], hand: [9, 14] },
  ];
  // standing, turned to us: the body, the arm on our right, and the one on our left, hanging or with the stone held up
  const FACING = [
    '....lggg....',
    '...lggggG...',
    '..lgffffGg..',
    '..gfffffFG..',
    '..g3ff3fFG..',
    '..gffFffgG..',
    '..lllllggG..',
    '.gllglllgGG.',
    'lgglllggGGGG',
    'lgggllgggGGG',
    'lggggggGgGgG',
    'gglggglggGGG',
    '.gggGgggGgG.',
    '.lggglggGGG.',
    '.lggGgGgGGG.',
    '.lggg.gGGGG.',
    '.lggg..GGGG.',
    '.lgg...GGGH.',
    '.ggg....GGG.',
    'ffg....FFGG.',
  ];
  const ARM_R = ['GG...', 'gGG..', '.GgG.', '.GgGH', '..gGH', '..GG.', '..GG.', '..fF.', '..fF.'],
    ARM_L = ['..lgg', '.lggG', '.lgG.', 'lggG.', 'lgg..', '.gg..', '.gG..', '.ff..', '.ff..'],
    SHOWS = ['..lgg....', '.lggG....', '.lgG.ff..', 'lggGHgf..', '.lgggGH..', '..GGGH...'];
  // the mist he comes with when it is mist and not snow. low: only what drifts before his shins, painted after him
  const NS = Float32Array.from({ length: 1024 }, (_, i) => hash(i, 57)), N = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, w = y - b, g = (i, j) => NS[((j & 15) << 6) | (i & 63)]; return lerp(lerp(g(a, b), g(a + 1, b), u * u * (3 - 2 * u)), lerp(g(a, b + 1), g(a + 1, b + 1), u * u * (3 - 2 * u)), w * w * (3 - 2 * w)) };
  function mist(v, s, k, low) { // it keeps clear of the lit part of the ridge
    const crest = VS.crest[3], B = PX.buf, W = PX.W, c = pal.fog, X0 = s.canoeX + (s.wide ? 53 : 37), from = slid(v, s, 6.4) + v.t * 2.2;
    for (let x = X0; x < W; x += 2) { const foot = Math.round(crest[x]), side = Math.min(1, (x - X0 + 2) / 18) * k * 3; if (foot > VS.yR) continue;
      for (let y = Math.max(0, foot - (low ? 5 : 30)), e = Math.min(VS.yR - 1, foot + (low ? 3 : 0)); y <= e; y++) {
        const j = y - foot, h = low ? 1 - Math.abs(j + 1) / 5 : 1 - Math.abs(j + 9) / (j < -9 ? 21 : 14), n = 0.62 * N((x + from) / 17, y / 5 + 3) + 0.38 * N((x + from * 1.6) / 7, y / 2.6), d = h * side * (n * 1.7 - (low ? 0.35 : 0.2)) - 0.5;
        for (let i = x; i < Math.min(W, x + 2); i++) { const q = Math.min(3, Math.ceil(d + BAYER[((y & 3) << 2) | (i & 3)] - 0.5)); if (q > 0) B[y * W + i] = mix(B[y * W + i], c, q * 0.17) }
      }
    }
  }
  // Hootin' Annie answers him from the next ridge: heard, hardly seen. A head comes up behind the trees and is gone again
  const ANNIE = ['..aaA..', '.aAAAA.', '.eAeAA.', '.aAAAA.', 'aAAAAAA', 'aAAAAAA', 'aAAAAAA'];
  function annie(v, s) { // (when it is now her ridge lies in the mist of the hours to come: then she is only heard)
    if (s.mode === 'now') return; const up = Math.min(sstep(9.4, 9.8, v.a), 1 - sstep(11.2, 11.6, v.a)); if (up <= 0) return;
    const c = VS.crest[2], x = Math.round(s.canoeX + Math.min(s.wide ? 142 : 62, PX.W - s.canoeX - 16) - slid(v, s, 4.9) + 20), y = c[clamp(x + 3, 0, PX.W - 1)] + 1 - Math.round(up * 7); stamp(ANNIE, x, y, 1, false, (X, Y) => Y < c[X]);
  }
  // where he stops, in pixels from the canoe, and how fast he walks: 8 pixels are a step, and it takes a beat, or two or three on a narrow screen, where he has less far to come
  function way(s) { const PACE = 8 / BEAT, far = PX.W - s.canoeX, stop = Math.min(s.wide ? 92 : 53, far - 14), step = clamp(Math.round(PACE / clamp((far + 8 - stop) / 3.4 - 2.56, 4, 12)), 1, 3); return { stop, step } }
  // when it is now the hill he walks on would lie in the mist of the hours to come. It clears round his way before he is there, and closes behind him
  function clearing(v, s) { const x = s.canoeX + way(s).stop, a = Math.round(8 * Math.min(sstep(0.6, 2, v.a), 1 - sstep(11.4, 13, v.a)) * (1 - (v.cut || 0) / 0.5)) / 8; return a > 0 ? [x - 34, x + 72, a] : undefined }
  function boojum(v, s, k) {
    annie(v, s); const foggy = v.by === 'fog'; if (foggy) mist(v, s, k);
    const crest = VS.crest[3], past = s.mode === 'past', a = v.a, come = COME, go = GO, R = clamp, W = PX.W, { stop, step } = way(s), u = 8 / BEAT / (a < go ? step : 1); v.step = step;
    const at = a < come ? u * (come - a) : a < go ? 0 : u * (a - go), scroll = past ? slid(v, s, 6.4) - Math.round((come / 2.5) * 6.4) : 0, x = Math.round(s.canoeX + stop + at - scroll);
    const over = 1 - Math.min(sstep(LEAD, 3.4, a), 1 - sstep(10.7, 12.8, a)); // how far he is behind the top
    const under = (d) => { let y = 0; for (let i = d; i < d + 4; i++) y += crest[R(x + i, 0, W - 1)] / 4; return y }, y = Math.round(Math.max(under(-6), under(1)) - 1); // he stands on his lower foot, or on a slope the other would hang in the air: over snow one sees that
    const down = Math.round(over * 22);
    const keep = (X, Y) => (over > 0 ? Y < crest[X] + 1 - (hash(X + slid(v, s, 6.4), 4) * 2.2 | 0) : Y < crest[X] - 2 || (Y < crest[X] + 2 && hash(X + slid(v, s, 6.4), Y) > 0.5)); // his feet are in the brush, or in the snow
    // where snow lies his coat is wet: darker and browner than the hill, dark along its shaded edge, and the light stays on his head and shoulders
    const snow = v.by === 'snow' || s.ground >= 1, coat = snow ? { g: pal.i, G: pal.I, H: pal.j, l: pal.L, o: pal.j } : { g: pal.g, G: pal.G, H: pal.H, l: pal.l, o: pal.H }, was = { g: pal.g, G: pal.G, H: pal.H, l: pal.l };
    const body = Array.from({ length: 21 }, () => new Array(24).fill('.')), lay = (rows, x, y) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.' && body[y + j]) body[y + j][x + i] = r[i] });
    const stands = a > come + 0.25 && a < go - 0.15, back = a >= go; let hand;
    if (stands) {
      pal[3] = (v.t % 3.1) < 0.14 ? pal.F : pal.k; const sway = Math.round(0.6 * Math.sin(v.t * 1.6)), up = a > 6.4 && a < 8.8;
      lay(FACING.slice(14), 6, 14); lay(FACING.slice(0, 14), 6 + sway, 0); lay(ARM_R, sway + 17, 7); lay(up ? SHOWS : ARM_L, sway + 2, 7); hand = up ? [sway + 7, 8] : [sway + 3, 16];
    } else {
      const f = a < come ? (Math.floor(at / 4) + 1) & 3 : a >= go ? Math.floor(at / 4) & 3 : 1, bob = f & 1, arm = ARM[[2, 1, 0, 1][f]]; // (a foot comes down at every eighth pixel)
      lay(LEGS[f], 5, 12); lay(TRUNK, 5, bob ? 0 : 1); lay(arm.r, 5 + arm.x, 8 - bob); hand = [5 + arm.hand[0], arm.hand[1] + 1 - bob];
      if (back) { body.forEach((r) => r.reverse()); hand[0] = 23 - hand[0] }
    }
    const X = x - 12, Y = y - 19 + down, hx = X + hand[0], hy = Y + hand[1]; v.x = x; v.y = y - 10;
    for (let j = 0; j < 21; j++) for (let i = 23; i >= 0; i--) if (body[j][i] === '.') { const n = (body[j][i + (back ? 1 : -1)] || '.'), up = j && body[j - 1][i]; if (/[gGHlf]/i.test(n) || (up && /[GH]/.test(up))) body[j][i] = 'o' }
      else if (snow && j > 9 && body[j][i] === 'l') body[j][i] = 'g';
    Object.assign(pal, coat); stamp(body.map((r) => r.join('')), X, Y, 1, false, keep); Object.assign(pal, was);
    const gem = pal.gem[hash(v.from / HOUR, 5) < 0.5 ? 0 : 1], q = (v.t % 1.7) / 1.7, dot = (X, Y, c) => { if (X >= 0 && X < W && (keep(X, Y) || over === 0)) PX.set(X, Y, c) };
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) dot(hx + i, hy + j, gem[0]); if (q < 0.4) { dot(hx, hy, gem[1]); if (q > 0.1 && q < 0.26) for (const [i, j] of [[-1, 0], [2, 0], [0, -1], [0, 2]]) dot(hx + i, hy + j, gem[1]) }
    if (foggy) mist(v, s, k, true);
  }
  // ============================================================================================================ THE HELLBENDER
  // half its width at every pixel of its length: a broad flat head, a neck, the long body, and a tail like a paddle
  const GIRTH = [1.7, 2.9, 3.7, 4.2, 4.5, 4.6, 4.5, 4.1, 3.5, 3.1, 3.2, 3.6, 3.9, 4.1, 4.2, 4.3, 4.3, 4.3, 4.2, 4.2, 4.1, 4, 3.8, 3.6, 3.4, 3.2, 2.9, 2.5, 2.1, 1.9, 1.9, 2.1, 2.4, 2.7, 2.9, 3, 3, 2.9, 2.7, 2.4, 2, 1.6, 1.1, 0.6];
  function hellbender(v, s, y0) { // y0: the waterline of the canoe. Painted before the canoe, so that the hull hides it as it goes under
    const B = PX.buf, W = PX.W, H = PX.H, a = v.a, t = v.t, cx = s.canoeX, from = s.wide ? Math.min(cx + 128, W + 4) : W + 4, near = y0 + (s.wide ? Math.min(15, H - 40 - y0) : 19), away = y0 - (s.wide ? 14 : 15), speed = (from - cx + (s.wide ? 118 : 104)) / (TIMES.hellbender[3] - LEAD);
    const path = (d) => { const x = from - d; return [x, lerp(near, away, sstep(cx + 9, cx - 35, x)) + 2 * Math.sin(x / 19)] }, head = speed * (a - LEAD), n = GIRTH.length, body = new Map(), night = 1 - VS.day; [v.x, v.y] = path(head - 14); v.head = from - head;
    const show = Math.min(sstep(LEAD, LEAD + 1.6, a), 1 - sstep(12.4, 14, a)) * (v.cut == null ? 1 : 1 - v.cut / 0.5);
    const at = (i) => { // the middle of its back, i pixels behind the snout, and the way it points there
      const [x, y] = path(head - i), [x2, y2] = path(head - i - 1), l = Math.hypot(x2 - x, y2 - y), nx = (y2 - y) / l, ny = -(x2 - x) / l, w = (0.3 + 3.4 * (i / n) ** 1.4) * Math.sin(i * 0.25 - t * 4.4);
      return [x + nx * w, y + ny * w * 0.8, nx, ny];
    };
    const mark = (X, Y, i, e) => { X = Math.round(X); Y = Math.round(Y); if (X < 0 || X >= W || Y < VS.yR + 3 || Y >= H) return; const key = Y * W + X, o = body.get(key); if (!o || e < o[1]) body.set(key, [i, e]) };
    for (const [i, side, ph] of [[13, 1, 0], [13, -1, 2.4], [27, 1, 2.8], [27, -1, 0.3]]) { // four short legs, walking, each with its toes spread
      const [x, y, nx, ny] = at(i), sw = 1.4 * Math.sin(t * 4.4 + ph) + (i > 20 ? 1 : -1), P = (out, on, e) => mark(x + side * nx * out - ny * -on, y + side * ny * out * 0.85 + nx * -on * -1, i, e); // out from the body, on: towards the tail
      for (let q = 3; q <= 6; q += 0.5) for (const w of [0, 1]) P(q, w + sw * (q - 3) / 4, 2);
      for (const w of [-1.2, 0.5, 2.2]) for (const q of [7, 8]) P(q, w * (q - 6) * 0.75 + 0.3 + sw, 2);
    }
    for (let i = n - 1; i >= 0; i -= 0.5) {
      const [x, y, nx, ny] = at(i), j = Math.floor(i), fold = i > 8.5 && i < 28 ? (j % 3 === 0 ? 0.9 : j % 3 === 1 ? 0.2 : -0.3) : 0, g = GIRTH[j] + fold; // the loose skin along its sides
      for (let q = -g; q <= g; q += 0.5) mark(x + nx * q, y + ny * q * 0.85, i, Math.abs(q) / g * (q < 0 ? 1 : 1.001));
    }
    const lx = cx + 23, ly = y0 + 2, gl = VS.water.gl, deep = fromLab(mixLab(VS.pal.near, lab([0.1, 0.03, 200]), 0.5));
    for (const [key, [i, e]] of body) {
      const X = key % W, Y = (key / W) | 0, by = BAYER[((Y & 3) << 2) | (X & 3)]; if (by > show || (B[key] === gl && hash(X >> 1, Y) < 0.7)) continue; // a glint on the surface lies over it
      const top = !body.has(key - W), dark = night > 0.4, lamp = dark ? clamp(1.5 - Math.hypot((X - lx) / 46, (Y - ly) / 32), 0, 1) : 0, seen = Math.max(1 - night, 0.42, (Math.floor(lamp * 3 + by) / 3) * 1.15);
      let c = e > 1 ? pal.B : i < 9 && e < 0.45 ? pal.b : e > 0.8 ? pal.x : (i > 9 && i < 30 && e > 0.5 && e < 0.68) || hash(Math.floor(i / 2), Math.round(e * 5)) < 0.16 ? pal.x : e < 0.25 ? pal.o : e < 0.55 ? pal.b : pal.B;
      if (lamp > 0) c = mix(c, VS.water.lamp2, 0.3 * lamp); // the lantern shines down on it
      let p = mix(mix(B[key], deep, 0.74), c, 0.56 * seen);
      if (dark) { const pale = i < 9.5 ? e < 0.72 : e < 0.4; if (pale || e > 1) p = mix(p, pal.back, (e > 1 ? 0.3 : i < 9.5 ? 0.42 : 0.34) * (1 - 0.6 * lamp)); if (top && e < 1.1 && hash(Math.floor(i / 2.5), 9) < 0.6) p = mix(B[key], gl, 0.5) } // by night its wet back is paler than the water
      B[key] = p;
    }
    for (const side of [-1, 1]) { const [x, y, nx, ny] = at(3); const X = Math.round(x + side * nx * 3), Y = Math.round(y + side * ny * 2.4); if (body.has(Y * W + X) && show > 0.7) B[Y * W + X] = pal.k }
    for (let q = Math.floor(a / 0.8), m = q; m > q - 2 && m * 0.8 > LEAD + 0.6; m--) { // what it breathes out comes up behind it
      const age = a - m * 0.8, [x, y] = path(speed * (m * 0.8 - LEAD) - 2), X = Math.round(x + 4 * (hash(m, 3) - 0.5)), Y = Math.round(y - 3 - 3 * hash(m, 4)); if (Y <= VS.yR + 2 || show < 0.6) continue;
      if (age < 0.5) { PX.set(X, Y, gl); PX.set(X + 2, Y + 1, VS.water.g2); if (age > 0.25) PX.set(X + 1, Y - 1, gl) } else if (age < 1.1) for (const [i, j] of [[-2, 0], [2, 0], [-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]]) if (hash(i + m, j) < 1.5 - age) PX.set(X + i, Y + j, VS.water.g2);
    }
  }

  // =============================================================================================================== WHO IS HERE
  let on = null, done = null, last = 0;
  const same = (a, b) => a && b && a.kind === b.kind && a.from === b.from;
  function follow(s) {
    const ask = (ms) => (C.who && ms != null ? C.who(ms) : null), by = s.ms - last, jump = by > 3 * HOUR || by < -HOUR / 2; last = s.ms; // (time goes back only by a jump)
    // In the past a visit goes by the river's own time, as its sound does, so it is no longer on a phone that draws too few pictures. After a
    // long gap it goes on where it was. (Reduced motion is always still, but its time goes on)
    const dt = s.mode === 'past' && !s.busy ? clamp((by / HOUR) * 2.5, 0, 0.5) : s.still && s.motion ? 0 : s.dt;
    if (jump) on = done = null; // another day, or the same one from its beginning
    if (s.titled > 0.4 || s.busy) { if (on) on.cut = on.cut ?? 0; if (s.busy) done = null; return tick(s, dt) }
    // (the same one does not come twice in a row, not even where a cloud has cut its night in two: hours that began while it was here are used up)
    const here = ask(s.ms) || (s.mode === 'past' ? ask(s.ms + (LEAD / 2.5) * HOUR) : null); // in the past an hour lasts 2.5 s: the dog hears it come
    if (!on && here && !(done && here.kind === done.kind && here.from < done.gone)) on = { kind: here.kind, from: here.from, to: here.to, by: here.by, a: 0, t: 0, ms0: s.ms, n: 0, len: TIMES[here.kind][3], seen: false };
    if (on) on.stay = s.mode === 'now' && same(ask(s.ms), on);
    tick(s, dt);
  }
  function tick(s, dt) {
    if (!on) return; const T = TIMES[on.kind]; on.t += dt; on.a += dt;
    if (on.cut != null) { on.cut += s.dt; if (on.cut > 0.5) on = null; return }
    if (on.stay && !T[4] && on.a > T[2]) on.a = T[2]; // it stays for as long as the hour does
    if (!on.seen && on.a > T[1] + 1) { on.seen = true; if (C.onSeen) C.onSeen({ kind: on.kind, from: on.from, to: on.to }) }
    if (on.a > T[3]) { if (on.stay && T[4]) { if (on.a > T[3] + T[4]) { on.a = 0; on.n++ } } else { done = on; done.gone = s.ms; on = null } }
  }

  const POSE = { siren: 8, lights: 7, boojum: 7.2, hellbender: 6.4 }; // reduced motion: one still picture each, there and then gone
  C.draw = (s) => {
    follow(s); let v = on && on.a <= on.len ? on : null, k = 0; C.visit = v;
    if (v) {
      const T = TIMES[v.kind]; k = Math.min(sstep(T[0], T[1], v.a), 1 - sstep(T[2], T[3], v.a)) * (v.cut == null ? 1 : 1 - v.cut / 0.5);
      if (!s.motion) { k = v.a > T[0] && v.a < T[2] && v.cut == null ? 1 : 0; v = Object.assign({}, v, { t: 0, a: k ? POSE[v.kind] : 0 }); s = Object.assign({}, s, { beat: 0.3 }) }
      const w = v, z = s; s = Object.assign({}, s, { clear: v.kind === 'boojum' && s.mode === 'now' ? clearing(v, s) : undefined, heed: v.a < T[3] - 0.7 && v.cut == null ? heed(v, s) : undefined,
        under: (y) => { if (k <= 0) return; ink(); if (w.kind === 'hellbender') hellbender(w, z, y); else if (w.kind === 'siren') sirenWater(w, z, k) } });
    }
    VS.draw(s); if (!v || k <= 0) return; ink();
    if (v.kind === 'siren') siren(v, s, k); else if (v.kind === 'lights') lights(v, s, k); else if (v.kind === 'boojum') boojum(v, s, k);
  };
  function heed(v, s) {
    const T = TIMES[v.kind]; if (s.motion && (v.a < 0.4 || v.a > T[3] - 1.2)) return 'ears'; // its ears go up, then it gets up; and it sits down again the same way
    if (v.kind === 'siren') return 'heed';
    if (v.kind !== 'hellbender') return 'heedUp';
    return (v.head ?? 1e9) > s.canoeX - 34 ? 'heedDown' : 'heedBack';
  }
  return C;
})();

// ===================================================================================================================
// VISTA: the view from the river. Four Blue Ridge ridgelines, each as high as its gauge's flow against normal, the city
// of Asheville standing still among them, the French Broad in front, and a canoe with a paddler and a dog, or a cat (s.pet).
//
//   Load it after pixel.js, trees.js, city.js and boat.js, in that order. PX.attach and PX.size must have run before the first
//   draw; after that a new size is noticed by itself.
//
//   VS.draw(s)     paints one frame into PX.buf. The caller then draws its own things on top and flushes.
//   VS.FPS         15: how often to call draw while the music plays. While time is moved by hand, call it on every frame.
//                  When nothing plays, stop calling: the last picture stands.
//   VS.note(k, m)  a note was struck on gauge k (0 R .. 3 M): a spark leaves that ridge
//   VS.refresh()   forget what is on the canvas and paint all of it at the next draw
//
// WHAT IT NEEDS EACH FRAME (s). It asks nobody else for anything: no player, no river, no HUD. Always give it top, floor,
// canoeX, canoeY, wide, ms, nowMs, hour, doy, year, utc, rel, ver, t, dt and motion. The rest can be left out.
//   place    top, floor        rows: the top of the sky's open part, and the bank at normal water
//            canoeX, canoeY    where the canoe floats. The hour under canoeX is the hour you hear
//            wide              landscape (true) or phone portrait (false): each has its own town and sizes, and a landscape
//                              window under SHORT rows high (a phone on its side) or a portrait one under SMALL has a lower town
//            left              columns at the left edge that a notch covers: the town and Mount Pisgah stand clear of them
//            keep              [x, y, w, h] lettering that no cloud may touch, or null
//            quiet             [x, y, w, h] water that must stay calm under text, or null
//            titled 0..1, lampX, lampY    on the title screen the sun or moon stands at lampX (0..1 of the width), lampY
//   time     ms, nowMs         the river time under the canoe, and the latest reading (beyond it there is mist)
//            hour, doy, year, utc        Asheville's clock: 0..24, day of the year, year, hours from UTC (-5 or -4)
//   river    rel(k, h)         log2(flow / normal) of gauge 'R' 'F' 'A' 'M' at absolute whole hour h (ms / 36e5): 0 is normal,
//                              1 twice that, -1 half. A ridge is shaped from its surroundings, so rel is asked for hours
//                              well outside the picture: about 7 days either side of ms, which includes hours that have not
//                              happened yet, hours before the archive begins, and gaps. Answer with a number whenever you can.
//                              Where there is none, say null, undefined or NaN (never 0, which means normal flow): the ridge
//                              then keeps the height of the last hour that had one, up to two months back, else stands at normal
//            ver               changes when rel() would answer differently (new readings arrived). Shapes are kept until then
//            lift [4]          log2 added to a ridge for a demonstration, 0 otherwise
//            level             flow / normal at Asheville now, for the water line, current and bobbing
//            tu, do, rain, cloud         mud (FNU) or null, oxygen or null, inches this hour, 0..1 how grey the light is
//   weather  sky               0 clear, 1 few clouds, 2 scattered, 3 broken, 4 overcast; the scene glides from one to the next.
//                              null: nobody knows, and the clouds go by `cloud` alone (the sun begins to dissolve at 0.22 and is
//                              gone at 0.5). After hours that were known, an unknown one keeps their kind of sky
//            snow              falling: 0 none, 1 light, 2 moderate, 3 heavy. rain is 0 meanwhile
//            ground            inches of snow lying: 0.1 is a dusting along the ridge tops, 6 and more covers everything
//   sound    env [4], drum     how loud each gauge's voice is now, 0..1, and the drums
//            wave(k, u)        optional: that voice's waveform, u in cycles, -1..1. Without it a sine stands in
//            midi [4]          optional: the note each voice holds, for the length of its wave
//            loud              0..1, the whole mix: it lifts the light on the horizon a little
//            stroke            paddle strokes so far (2 to a bar keeps it on the beat), or null to rest
//   motion   t, dt             seconds; dt since the last draw
//            motion            false for reduced motion: no swell, no flash, no leaping fish
//            still             nothing moves by itself (paused)
//   show     tags              true lights every ridge a little, for naming them
//
// WHAT IT GIVES BACK, once draw has run
//   VS.pal { top, mid, hor, haze, near, lit }   the light of the hour in oklab, for the HUD to match
//   VS.crest[k][x]       the row of ridge k in column x, swelling voice included. The trees of the two near ridges stand up to
//                        seven rows above it, and it is larger than VS.yR where the ridge is under water. Read it afresh each
//                        frame: the arrays are the scene's own, and new ones take their place after a resize
//   VS.yR                the water line. VS.townSign [x, y]   a clear spot under the city for its name
//   VS.townTop(x0, x1)   the row of the highest roof between two columns (all of them if left out), or of the street where there
//                        is no building. Keep lettering above it. With titled at 1 it depends only on floor, so a title can
//                        place its words by it and then hand their foot back as top
//   VS.sunTimes(doy, utc), VS.skyAtHour(h)   for the map. VS.layers, VS.acc   the ridges and the four voices' colours
//
// HOW IT STAYS CHEAP   The land and sky are palette numbers (ix), painted only where something moved: all of it when time
//   scrolls a whole pixel, just the columns round the canoe when a voice swells. Light is a new palette, not a new
//   painting. The water, 15 times a second, is drawn in runs. Everything alive goes straight on the finished picture.
//   Lying snow is other palette numbers in the same painting, not a second layer, and the town with snow is one more town.
// ===================================================================================================================
const VS = (() => {
  'use strict';
  const { clamp, lerp, sstep, hash, lab, mixLab, fromLab, BAYER } = PX, HOUR = 36e5, TICK = 15;
  const ACC = { R: [0.91, 0.075, 236], F: [0.86, 0.12, 182], A: [0.86, 0.14, 84], M: [0.76, 0.16, 28] }; // the four voices
  // base: where normal flow sits between top (0) and floor (1). amp: how far a flood lifts it. px: art pixels to an hour.
  // depth: how much air is in front. land: the height of its own knobs. slope: the steepest side it may have
  const LAYERS = [
    { k: 'R', base: 0.4, amp: 0.22, px: 3, depth: 1, land: 0.15, knobs: 6, slope: 0.6, round: 8, seed: 3 },
    { k: 'F', base: 0.56, amp: 0.19, px: 3.8, depth: 0.74, land: 0.13, knobs: 7, slope: 0.6, round: 7, seed: 17 },
    { k: 'A', base: 0.72, amp: 0.16, px: 4.9, depth: 0.46, land: 0.11, knobs: 8, slope: 0.62, round: 6, seed: 29 },
    { k: 'M', base: 0.95, amp: 0.12, px: 6.4, depth: 0.12, land: 0.07, knobs: 7, slope: 0.62, round: 6, seed: 41 },
  ];
  const TOWN = { tall: 0.805, small: 0.82, short: 0.86, wide: 0.84 }, SHORT = 225, SMALL = 300, NARROW = 420; // the foot of the town, between top and floor. Narrower than this its north end would stand before Asheville's line
  // the voices' colours by day on snow, where the pale ones would be lost
  const ONSNOW = { R: [0.68, 0.145, 246], F: [0.7, 0.125, 188], A: [0.78, 0.17, 68], M: [0.66, 0.2, 27] };
  const VEIL = 0.22, SUNLESS = 0.5; // cloud: from the first the sun begins to dissolve, at the second it is gone

  // ---- palette slots. Ridges: 6 tones in 4 steps of air, then pure air, then the colour of the voice in two strengths. The
  // nearest ridge has a wood in place of the 6 tones (14 of them), which is why its slots start 32 earlier than they seem to
  const S_ = { star: 9, star2: 10, sun: 11, glow: 12, moon: 13, moonS: 14, cloud: 15, far: 18, wood: 104, shade: 228, deep: 232, bank: 240 };
  const SLOT = [20, 48, 76, 136], AIR = 24, VOICE = 25, VOICE2 = 26, VTREE = 27;
  const T_RIGHT = 0, T_BASE = 1, T_LEFT = 2, T_DARK = 3, T_LIT = 4, T_RIM = 5;
  // past 255: the lid of an overcast sky (10 tones, zenith to horizon), the heaps of a broken one (5, belly to top), and snow: on
  // the far range, on the four ridges (on slopes that look right, at us and left as T_RIGHT .. T_LEFT, then the very top of a far ridge, or
  // the shade under a near one's trees; each in 4 steps of air) and on the bank. CITY.SNOW comes after them
  const LID = 256, HEAP = 266, SNOWFAR = 271, SNOW = [272, 288, 304, 320], SNOWBANK = 336;
  const PAL = new Uint32Array(512).fill(0xff000000), put = (slot, c) => { PAL[slot] = fromLab(c) };

  const V = { layers: LAYERS, acc: ACC, pal: null, crest: [], yR: 0, yB: 0, sunX: -1, day: 1 };

  // =============================================================================================================== LIGHT
  // the sky by the clock of an October day (sunrise 7.5, noon 13.3, sunset 19.1); real hours are stretched to fit
  const NIGHT = { top: [0.2, 0.065, 274], mid: [0.29, 0.078, 262], hor: [0.46, 0.08, 236], haze: [0.41, 0.07, 250], near: [0.19, 0.05, 268],
    lit: [0.68, 0.06, 228] };
  const SKY = [
    [0, NIGHT],
    [5.4, { top: [0.2, 0.065, 284], mid: [0.31, 0.08, 300], hor: [0.48, 0.095, 340], haze: [0.4, 0.07, 305], near: [0.18, 0.045, 285], lit: [0.58, 0.08, 335] }],
    [6.9, { top: [0.36, 0.1, 278], mid: [0.57, 0.11, 335], hor: [0.84, 0.11, 58], haze: [0.62, 0.095, 340], near: [0.24, 0.07, 295], lit: [0.88, 0.11, 55] }],
    [8.6, { top: [0.46, 0.11, 255], mid: [0.67, 0.09, 245], hor: [0.9, 0.05, 55], haze: [0.7, 0.07, 258], near: [0.3, 0.075, 268], lit: [0.94, 0.08, 78] }],
    [13.3, { top: [0.44, 0.12, 253], mid: [0.63, 0.11, 242], hor: [0.86, 0.055, 228], haze: [0.69, 0.08, 247], near: [0.3, 0.075, 258], lit: [0.95, 0.065, 90] }],
    [16.6, { top: [0.43, 0.11, 262], mid: [0.64, 0.09, 262], hor: [0.89, 0.085, 65], haze: [0.68, 0.08, 285], near: [0.29, 0.075, 275], lit: [0.94, 0.11, 72] }],
    [18.5, { top: [0.3, 0.105, 290], mid: [0.53, 0.14, 350], hor: [0.81, 0.145, 52], haze: [0.53, 0.12, 350], near: [0.21, 0.07, 305], lit: [0.87, 0.15, 48] }],
    [19.6, { top: [0.22, 0.08, 284], mid: [0.35, 0.105, 315], hor: [0.6, 0.135, 20], haze: [0.41, 0.095, 328], near: [0.18, 0.05, 292], lit: [0.66, 0.12, 22] }],
    [21, NIGHT], [24, NIGHT],
  ].map(([h, p]) => { const o = {}; for (const k in p) o[k] = lab(p[k]); return [h, o] });
  function skyAt(h) {
    let i = 0; while (i < SKY.length - 2 && SKY[i + 1][0] <= h) i++;
    const [a, A] = SKY[i], [b, B] = SKY[i + 1], t = sstep(0, 1, (h - a) / (b - a)), o = {};
    for (const k in A) o[k] = mixLab(A[k], B[k], t);
    return o;
  }
  // the woods by day of the year: [in the sun, in shade, evergreen, the odd tree of another colour], and how bare they are
  const BARE = [[0.57, 0.046, 48], [0.42, 0.042, 22], [0.42, 0.065, 160], [0.62, 0.04, 60], 1];
  const LEAF = [
    [0, ...BARE], [84, [0.58, 0.05, 62], [0.43, 0.045, 45], [0.46, 0.075, 155], [0.66, 0.09, 120], 0.85],
    [112, [0.7, 0.12, 124], [0.53, 0.095, 136], [0.47, 0.085, 152], [0.78, 0.09, 108], 0.15],
    [150, [0.62, 0.115, 138], [0.45, 0.09, 150], [0.4, 0.075, 160], [0.67, 0.12, 128], 0],
    [240, [0.59, 0.1, 132], [0.43, 0.08, 148], [0.39, 0.07, 160], [0.63, 0.105, 120], 0],
    [276, [0.65, 0.12, 105], [0.47, 0.085, 122], [0.4, 0.07, 158], [0.66, 0.15, 62], 0],
    [292, [0.71, 0.155, 72], [0.53, 0.135, 45], [0.41, 0.07, 158], [0.62, 0.175, 38], 0.02],
    [306, [0.65, 0.14, 55], [0.48, 0.11, 34], [0.41, 0.07, 158], [0.72, 0.14, 80], 0.3],
    [322, [0.58, 0.08, 48], [0.43, 0.06, 28], [0.42, 0.065, 158], [0.6, 0.1, 50], 0.75], [340, ...BARE], [366, ...BARE],
  ];
  function leafAt(d) {
    let i = 0; while (i < LEAF.length - 2 && LEAF[i + 1][0] <= d) i++;
    const A = LEAF[i], B = LEAF[i + 1], t = clamp((d - A[0]) / (B[0] - A[0]), 0, 1);
    return { c: [1, 2, 3, 4].map((j) => mixLab(lab(A[j]), lab(B[j]), t)), bare: lerp(A[5], B[5], t) };
  }
  V.sunTimes = (doy, utc) => { // sunrise, solar noon and sunset at Asheville, by its own clock
    const g = ((2 * Math.PI) / 365) * doy,
      dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)),
      la = 0.6213;
    const ha = Math.acos(clamp(Math.cos(1.5853) / (Math.cos(la) * Math.cos(dec)) - Math.tan(la) * Math.tan(dec), -1, 1)),
      noon = (720 + 330.2 - eq) / 60 + utc, half = (ha * 720) / Math.PI / 60;
    return { rise: noon - half, noon, set: noon + half };
  };
  const clockOf = (h, s) => {
    const A = [0, s.rise, s.noon, s.set, 24], B = [0, 7.5, 13.3, 19.1, 24];
    let i = 0;
    while (i < 3 && h > A[i + 1]) i++;
    return lerp(B[i], B[i + 1], clamp((h - A[i]) / (A[i + 1] - A[i]), 0, 1))
  };
  const moonPhase = (ms) => ((((ms - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588853) % 1) + 1) % 1;
  let mapSky = null; // the map's sky: five bands and two far ranges
  V.skyAtHour = (h) => {
    if (mapSky) return mapSky;
    const P = skyAt(h), a = [];
    for (let i = 0; i < 5; i++) {
      const u = i / 4;
      a.push(fromLab(u < 0.5 ? mixLab(P.top, P.mid, u / 0.5) : mixLab(P.mid, P.hor, (u - 0.5) / 0.5)))
    }
    a.push(fromLab(mixLab(P.mid, P.haze, 0.6)), fromLab(mixLab(P.haze, P.near, 0.35)));
    return (mapSky = a)
  };

  // how muddy the water looks. Under 10 FNU it is clear; past about 100 it is clay. Not measured: a flood carries some
  const mudOf = (tu, x) => (Number.isFinite(tu) ? clamp(Math.log(Math.max(tu, 1) / 8) / Math.log(300 / 8), 0, 1)
    : clamp((Math.log2(Math.max(0.1, x || 1)) - 1.4) / 3, 0, 0.95));

  // The lid and the heaps, in the light of the hour. Seen from below, a lid is a grey sky of its own: brighter overhead than the
  // blue it hides, pale and a little warm where it ends, and at dusk it is lit from under that edge
  function skyLight(L, P, day, night) {
    const S = skyAt(L.kh), wet = Math.max(L.wet, 0.7 * L.fall), // (flakes need something darker behind them)
       dusk = day * L.low, ch = lerp(0.62, 0.24, day) + 0.42 * dusk;
    const grey = (c, l, k) => [c[0] * (1 - 0.2 * wet) + l, c[1] * k, c[2] * k], top = grey(mixLab(S.top, S.mid, 0.12 + 0.4 * night), 0.09 * day * (1 - 0.5 * dusk) + 0.03 * night, ch),
      mid = grey(S.mid, 0.02 * day + 0.02 * night, ch), low = mixLab(grey(mixLab(S.hor, S.mid, 0.1), -0.06 * night, ch), lab(day > 0.5 ? [0.9, 0.04, 82] : [0.36, 0.05, 262]), day > 0.5 ? 0.35 * day * (1 - 0.6 * wet) : 0.5 * night);
    for (let i = 0; i < 10; i++) {
      const u = i / 9, c = u < 0.55 ? mixLab(top, mid, u / 0.55) : mixLab(mid, low, (u - 0.55) / 0.45);
      if (L.flash) c[0] = Math.min(0.93, c[0] + 0.1 * L.flash);
      put(LID + i, c);
    }
    const soft = (c, k) => [c[0], c[1] * k, c[2] * k], full = sstep(1.2, 3, L.cover), shut = sstep(3, 4, L.cover), // small clouds are airy, banks have grey bellies
      belly = mixLab(mixLab(P.mid, P.hor, 0.35), soft(mixLab(mixLab(S.mid, S.top, 0.2 * (1 - dusk)), P.mid, 0.3), 0.55), full),
      crown = mixLab(P.lit, lab([0.98, 0.02, 90]), 0.55 * day * (1 - dusk)); // tops keep the light until the lid shuts
    crown[0] *= lerp(0.72, 1, day);
    [0, 0.26, 0.52, 0.8, 1].forEach((u, i) => put(HEAP + i, mixLab(belly, crown, u * (1 - 0.4 * shut))));
  }

  const wat = {}; // water colours, straight as pixels
  function relight(L) { // every colour in the picture, for this light
    const { kh, cloud, mud, doy, az, low, flash, veiled, sky, snow, fall } = L, day = sstep(5.6, 8, kh) * (1 - sstep(18.6, 20.2, kh)), P = skyAt(kh),
      grey = lab([lerp(0.32, 0.54, day), lerp(0.045, 0.025, day), 255]);
    for (const k in P) {
      P[k] = mixLab(P[k], [Math.min(P[k][0], grey[0] + (k === 'hor' ? 0.12 : k === 'near' ? -0.28 : 0)), grey[1], grey[2]], cloud * 0.62);
      P[k][0] = Math.max(0.08, P[k][0] - 0.05 * cloud * day)
    }
    if (sky) for (const k in P) { const q = 1 - (0.1 + 0.2 * day) * sstep(2.6, 4, L.cover); P[k][1] *= q; P[k][2] *= q } // no blue comes through a lid
    // the mix lifts the horizon a little
    P.hor[0] = Math.min(0.95, P.hor[0] + 0.045 * L.level);
    P.mid = mixLab(P.mid, P.hor, 0.1 * L.level);
    if (flash) for (const k of ['top', 'mid', 'hor', 'haze']) P[k][0] = Math.min(0.93, P[k][0] + 0.1 * flash);
    V.pal = P; V.day = day;
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      put(i, u < 0.55 ? mixLab(P.top, P.mid, u / 0.55) : mixLab(P.mid, P.hor, (u - 0.55) / 0.45))
    }
    const night = 1 - sstep(5, 6.6, kh) * (1 - sstep(19.4, 21, kh)), clear = 1 - 0.8 * veiled; V.night = night;
    put(S_.star, mixLab(P.top, lab([0.92, 0.02, 90]), 0.85 * night * clear));
    put(S_.star2, mixLab(P.top, lab([0.85, 0.03, 250]), 0.4 * night * clear));
    const g = mixLab(P.mid, P.lit, 0.45);
    const veil = sstep(VEIL, SUNLESS, veiled); // through thin cloud the sun is paler, but always the brightest thing in the sky
    put(S_.sun, mixLab(mixLab(P.lit, lab([0.98, 0.05, 90]), 0.55), P.hor, 0.5 * veil));
    put(S_.glow, mixLab(g, mixLab(P.mid, P.hor, 0.4), veil));
    put(S_.moon, mixLab(P.top, lab([0.93, 0.03, 95]), 1 - 0.6 * veiled));
    put(S_.moonS, mixLab(P.mid, lab([0.8, 0.03, 95]), 0.8));
    put(S_.cloud, mixLab(P.mid, P.top, 0.25 + 0.3 * cloud));
    put(S_.cloud + 1, mixLab(P.mid, P.hor, 0.4 - 0.25 * cloud + 0.3 * flash));
    put(S_.cloud + 2, mixLab(P.hor, P.lit, 0.5 - 0.4 * cloud + 0.4 * flash));
    put(S_.far, mixLab(P.hor, P.haze, 0.62));
    if (sky) skyLight(L, P, day, night);
    // ---- the ridges. Slopes that look at the sun are lit, the others are not; at noon the difference is small
    // under cloud there is no sunny side
    const lf = L.leaf.c, dl = lerp(0.64, 1, day), dc = lerp(0.5, 1, day), side = (Math.abs(az) < 0.3 ? -0.3 : az) * (1 - 0.6 * cloud);
    LAYERS.forEach((R, k) => {
      const D = R.depth, b = SLOT[k], acc = lab(ACC[R.k]);
      const tone = (l, lum, shade, sun) => {
        let c = mixLab(l, P.near, 0.36 - 0.16 * day);
        c = [c[0] * dl * lum + 0.02, c[1] * dc, c[2] * dc];
        c = mixLab(c, P.near, shade);
        c = mixLab(c, P.lit, (0.08 + sun) * day * (1 - 0.6 * cloud));
        return mixLab(c, P.haze, Math.min(0.92, D * 0.8 + 0.07 + 0.12 * cloud * D + 0.16 * (1 - day) * (1 - D) + 0.26 * fall * D))
      };
      const face = (f) => {
        const on = f * side;
        return on > 0 ? tone(lf[0], 1 + 0.12 * on, 0, (0.05 + 0.12 * low) * on)
          : tone(mixLab(lf[0], lf[1], -on * 0.75), 1 + 0.08 * on, -on * 0.2, 0)
      };
      const T = [];
      if (k < 3) {
        T[T_RIGHT] = face(1);
        T[T_BASE] = tone(mixLab(lf[0], lf[1], 0.38), 0.95, 0.05, 0);
        T[T_LEFT] = face(-1);
        T[T_DARK] = tone(L.leaf.bare > 0.5 ? lf[2] : lf[1], 0.8, 0.12, 0);
        T[T_LIT] = tone(mixLab(lf[0], lf[3], 0.25), 1.12, 0, 0.07);
        T[T_RIM] = mixLab(tone(lf[0], 1.24, 0, 0.1), P.lit, 0.42);
      } else {
        for (const f of [-1, 0, 1]) { // the wood: lit, middle and shade of a crown, on slopes that look left, at us and right
          const on = f * side, up = Math.max(0, on), dn = Math.max(0, -on), sun = (0.05 + 0.12 * low) * up;
          T.push(tone(lf[0], 1.1 + 0.08 * on, dn * 0.2, 0.05 + sun),
            tone(mixLab(lf[0], lf[1], 0.2 + 0.4 * dn), 0.88 + 0.08 * on, dn * 0.2, sun * 0.6),
            tone(lf[1], 0.8 + 0.06 * on, 0.06 + dn * 0.16, 0));
        }
        T.push(tone(lf[2], 0.98, 0, 0.03), tone(lf[2], 0.72, 0.1, 0), tone(lf[3], 1.04, 0, 0.05), tone(lf[3], 0.84, 0.05, 0),
          tone(lf[0], 1.3, 0, 0.05));
      }
      const air = mixLab(P.haze, P.hor, 0.12 + 0.2 * D);
      [0, 0.3, 0.58, 0.82].forEach((h, j) => T.forEach((c, i) => put((k < 3 ? b : S_.wood) + i * 4 + j, mixLab(c, air, h))));
      // the shade under a lit head on the Asheville ridge, and the darkest wood, low on the nearest one
      if (k > 1) [0, 0.3, 0.58, 0.82].forEach((h, j) => put((k === 2 ? S_.shade : S_.deep) + j,
        mixLab(k === 2 ? tone(lf[1], 0.86, 0.07, 0) : tone(lf[1], 0.66, 0.2, 0), air, h)));
      put(b + AIR, air);
      const loud = snow ? mixLab(acc, lab(ONSNOW[R.k]), day * sstep(0.17, 0.26, snow)) : acc; let under = T[T_BASE];
      if (snow) { // white in the sun, blue away from it, and all blue at night
        const lit = mixLab(lab([lerp(0.6, 0.985, day) * (1 - 0.07 * cloud), lerp(0.055, 0.012, day), lerp(252, 90, day)]), P.lit, (0.08 + 0.5 * low) * day * (1 - 0.6 * cloud)),
          dim = mixLab(lab([lerp(0.4, 0.76, day), lerp(0.075, 0.055, day), 258]), P.mid, 0.25), q = Math.min(0.9, D * 0.36 + 0.03 + 0.12 * cloud * D + 0.38 * fall * D);
        [1, 0, -1, null].forEach((f, i) => {
          const c = f === null && k < 2 ? mixLab(lit, P.haze, 0.35 * q) : mixLab(mixLab(dim, lit, f === null ? 0.12 : clamp(0.68 + 0.85 * f * side, 0, 1)), P.haze, q); if (i === 1) under = c;
          [0, 0.3, 0.58, 0.82].forEach((h, j) => put(SNOW[k] + i * 4 + j, mixLab(c, air, h)));
        });
      }
      put(b + VOICE, mixLab([loud[0] * lerp(0.93, 1, day), loud[1], loud[2]], P.lit, 0.06));
      put(b + VOICE2, mixLab(under, loud, 0.62));
      put(b + VTREE, mixLab(T[T_DARK], acc, 0.22));
    });
    CITY.colours(put, { P, day, az, low, cloud, snow, leaf: lf, year: L.year, hour: kh, flick: L.flick });
    // ---- the near bank
    {
      const bt = (l, m, n) => {
        const c = mixLab(l, P.near, n);
        return mixLab([c[0] * dl * m + 0.015, c[1] * dc, c[2] * dc], P.haze, 0.05)
      },
        c = [bt(lf[0], 0.94, 0.34), bt(lf[1], 0.86, 0.42), bt(lf[1], 0.74, 0.48), bt(lf[2], 0.95, 0.3), bt(lf[2], 0.76, 0.42),
          bt([0.74, 0.0, 0.02], 0.95, 0.16), bt(lf[1], 0.92, 0.34), lab([0.66 * dl, 0.05, 78]), lab([0.55 * dl, 0.045, 65]),
          mixLab(P.haze, P.hor, 0.15)];
      if (snow) {
        const w = mixLab(lab([lerp(0.52, 0.96, day) * (1 - 0.07 * cloud), lerp(0.06, 0.012, day), lerp(252, 90, day)]), P.lit, (0.08 + 0.4 * low) * day * (1 - 0.6 * cloud));
        put(SNOWBANK, w); put(SNOWBANK + 1, mixLab(w, lab([lerp(0.3, 0.62, day), 0.06, 258]), 0.55));
        put(SNOWFAR, mixLab(mixLab(P.hor, P.haze, 0.62), lab([lerp(0.6, 0.97, day), lerp(0.06, 0.015, day), 252]), 0.55 * (1 - 0.6 * fall)));
      }
      c.forEach((x, i) => put(S_.bank + i, i > 6 && i < 9 ? mixLab(x, P.near, 0.2) : x))
    }
    // ---- the water: the sky seen in it, from jade when it is clear, through olive, to clay when it is truly muddy
    {
      const lum = lerp(0.66, 1, day), jade = lab([0.5 * lum, 0.062 * lum, 172]), silt = sstep(0.55, 1, mud),
        clay = lab([lerp(0.5, 0.55, silt) * lum, lerp(0.05, 0.08, silt) * lerp(0.6, 1, day), lerp(112, lerp(68, 60, day), silt ** 0.6)]),
        m1 = (0.3 + 0.38 * sstep(0.1, 0.5, mud)) * lerp(0.55, 1, day) * (1 - 0.4 * low), m2 = sstep(0.4, 0.8, mud) * lerp(0.74, 0.9, day);
      const wm = (c, l) => {
        let v = [c[0] * l, c[1], c[2]];
        v = mixLab(v, [Math.max(0.12, jade[0] * (0.35 + 0.75 * l * (c[0] / 0.7))), jade[1], jade[2]], m1);
        const body = 0.45 + 0.75 * l * Math.min(1.1, c[0] / lerp(0.36, 0.7, day)), tint = 0.55 + 0.45 * l;
        return fromLab(mixLab(v, [Math.max(0.18, clay[0] * body), clay[1] * tint, clay[2] * tint], m2))
      };
      const n = 1 - day;
      wat.c = [wm(mixLab(P.hor, P.mid, 0.4), 0.88), wm(P.mid, 0.84 + 0.16 * n), wm(mixLab(P.mid, P.top, 0.55), 0.8 + 0.18 * n),
        wm(mixLab(P.top, P.mid, 0.3 * n), 0.84 + 0.06 * n), wm(mixLab(P.top, P.mid, 0.2 * n), 0.66 + 0.16 * n)];
      wat.gl = wm(mixLab(P.hor, P.lit, 0.5), 1);
      wat.g2 = wm(mixLab(P.mid, P.hor, 0.2), 0.98);
      wat.dark = wm(mixLab(P.near, P.mid, 0.12), 0.95);
      wat.dk2 = wm(mixLab(P.near, P.mid, 0.34 + 0.4 * snow), 0.95);
      wat.lamp = fromLab(lab([0.74, 0.12, 74]));
      wat.lamp2 = fromLab(mixLab(lab([0.6, 0.11, 66]), P.near, 0.15));
      wat.stone = fromLab(mixLab(lab([0.42 * lum, 0.02, 65]), P.near, 0.2));
      wat.stone2 = fromLab(mixLab(lab([0.62 * lum, 0.025, 75]), P.lit, 0.12));
      V.water = wat
    }
    boatPal = BOAT.palette({ P, day, cloud, lamp: day < 0.4 });
  }
  let boatPal = null;

  // ============================================================================================================== SHAPES
  // flow against normal, as height: 1 is as high as a ridge goes. Doubling lifts it by half, eight times normal by 0.86
  const rise = (x) => (x > 0 ? 1 - Math.exp(-x / 1.5) : -0.5 * (1 - Math.exp(x / 1.1)));
  // the land itself, whatever the water does: broad round knobs that meet in shallow gaps, each with one long shoulder.
  // It repeats every 512 columns. LAND[k][x] is 0..1; TOPS[k] lists the knobs, for the folds that run down from them
  const TW = 512, TH = 128, LAND = [], TOPS = [];
  LAYERS.forEach((L, k) => {
    const n = L.knobs, w = TW / n, sd = L.seed, tops = (TOPS[k] = []), a = (LAND[k] = new Float32Array(TW));
    // some are broad, some are small
    const wide = Array.from({ length: n }, (_, i) => 0.45 + 1.1 * hash(i, sd + 4)), sum = wide.reduce((p, q) => p + q, 0);
    let at = 0;
    const lump = (x, m, h, r, lean) => {
      let d = x - m;
      d -= TW * Math.round(d / TW);
      d /= r * (d * lean > 0 ? 1.45 : 0.85);
      return h * Math.exp(-1.6 * d * d)
    };
    for (let i = 0; i < n; i++) {
      const q = (wide[i] / sum) * TW;
      tops.push({ x: at + q / 2, h: clamp(0.25 + 0.4 * hash(i, sd + 1) + 0.35 * (q / w - 0.4), 0.2, 1),
        r: q * (0.46 + 0.16 * hash(i, sd + 2)), lean: hash(i, sd + 3) < 0.5 ? 1 : -1 });
      at += q
    }
    for (let x = 0; x < TW; x++) {
      // the higher of two, with the join filled in
      let v = 0;
      for (const t of tops) v = (v ** 3 + lump(x, t.x, t.h, t.r, t.lean) ** 3) ** (1 / 3);
      // small tops on the shoulders
      for (let i = 0; i < n * 3; i++) v += 0.09 * hash(i, sd + 5) * lump(x, ((i + hash(i, sd + 6)) * w) / 3, 1, w * 0.13, 1);
      a[x] = v;
    }
  });
  // Old mountains. The flow's own curve can be a cliff: here a rise is widened until no side is steeper than `slope`, and
  // then rounded. Its height is kept, so the ridge over the canoe still says how high the river is.
  const CH = 64, PAD = 144, N = CH + 2 * PAD, chunks = [new Map(), new Map(), new Map(), new Map()], raw = new Float32Array(N),
    tmp = new Float32Array(N);
  let shapeKey = '';
  function chunk(k, c, s, amp, land) {
    const L = LAYERS[k], x0 = c * CH - PAD, st = L.slope / amp, st2 = st * 0.7; let i0 = -1e15, a = 0, b = 0, known = null;
    const high = (h) => { // an hour without a reading stands as high as the last one that had one, up to two months back
      let v = s.rel(L.k, h);
      if (!Number.isFinite(v) && known === null) for (let q = 1; q < 1500 && !Number.isFinite(v); q++) v = s.rel(L.k, h - q);
      if (Number.isFinite(v)) known = rise(v);
      return known === null ? (known = 0) : known;
    };
    for (let i = 0; i < N; i++) {
      const h = (x0 + i) / L.px, j = Math.floor(h);
      if (j !== i0) { a = j === i0 + 1 ? b : high(j); b = high(j + 1); i0 = j }
      raw[i] = a + (b - a) * (h - j)
    }
    for (let i = 1; i < N; i++) if (raw[i] < raw[i - 1] - st2) raw[i] = raw[i - 1] - st2; // the far shoulder is the longer
    for (let i = N - 2; i >= 0; i--) if (raw[i] < raw[i + 1] - st) raw[i] = raw[i + 1] - st;
    for (let n = 0; n < 3; n++) {
      const r = L.round;
      let q = 0;
      for (let i = -r; i <= r; i++) q += raw[clamp(i, 0, N - 1)];
      for (let i = 0; i < N; i++) { tmp[i] = q / (2 * r + 1); q += raw[Math.min(N - 1, i + r + 1)] - raw[Math.max(0, i - r)] }
      raw.set(tmp)
    }
    const o = new Float32Array(CH);
    for (let i = 0; i < CH; i++) o[i] = raw[PAD + i] * amp + land * (LAND[k][(c * CH + i) & (TW - 1)] - 0.5);
    return o;
  }
  function heights(k, X0, x0, x1, s, out, dx = 0) { // pixels above the ridge's own line, for screen columns x0..x1
    const L = LAYERS[k], span = s.floor - s.top, amp = Math.max(6, Math.round(span * L.amp)), land = Math.max(3, Math.round(span * L.land)),
      M = chunks[k];
    let c = NaN, a = null;
    for (let x = x0; x < x1; x++) {
      const wx = X0 + x, q = Math.floor(wx / CH);
      if (q !== c) {
        c = q;
        a = M.get(q);
        if (!a) { if (M.size > 90) M.clear(); a = chunk(k, q, s, amp, land); M.set(q, a) }
      }
      out[x] = a[wx - q * CH]
    }
    if (dx) {
      const v = s.rel(L.k, Math.round(s.ms / HOUR)), r = Number.isFinite(v) ? v : 0, d = amp * (rise(r + dx) - rise(r));
      for (let x = x0; x < x1; x++) out[x] += d
    }
  }
  V.townTop = (x0 = 0, x1 = W) => { // the row of the highest roof between two columns, or of the street where nobody has built
    let r = town ? town.foot : 0;
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) r = Math.min(r, town.roof[x]);
    return townRow + r;
  };
  V.heightAt = (k, h, s) => { // for tests: how far the ridge stands above its own line at hour h
    for (const m of chunks) m.clear();
    const o = [0];
    heights(k, Math.round(h * LAYERS[k].px), 0, 1, s, o);
    return o[0];
  };

  // ============================================================================================================ TEXTURES
  // Folds: spurs that run down from the crest, one side to the sun and one in shade. 512 columns by 128 rows for each ridge,
  // then it repeats: 0 faces hard right .. 63 hard left. Every tree takes the tone of the fold it stands on
  const TEX = [];
  const vn = (x, y, per, seed) => { // smooth noise that wraps every `per` cells across (0: never)
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v),
      h = (p, q) => hash((per ? ((p % per) + per) % per : p) + q * 577, seed);
    return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b);
  };
  function folds(k) { // the spurs, the same all year: worked out once
    const t = new Uint8Array(TW * TH), near = k > 1, sd = 300 + k * 10, tops = TOPS[k];
    // spines: one from every top, straight down the middle, and lesser ones that leave the shoulders and splay outwards
    const spines = [];
    tops.forEach((p, i) => {
      const n = tops[(i + 1) % tops.length], gap = (n.x - p.x + TW) % TW;
      spines.push([p.x, 0, p.lean * 0.3, 1]);
      const m = gap > (k < 2 ? 80 : 56) ? 2 : 1;
      for (let j = 1; j <= m; j++) spines.push([p.x + gap * (j / (m + 1) + 0.12 * (hash(i * 3 + j, sd) - 0.5)), 0,
        (m === 2 ? j === 1 : p.lean < 0) ? 0.85 : -0.85, 0.5 + 0.3 * hash(i * 3 + j, sd + 1)])
    });
    const at = (s, d) => s[0] + s[2] * d + 5 * (vn(d / 17, s[0], 64, sd + 2) - 0.5) * Math.min(1, d / 12);
    for (let d = 0; d < TH; d++) {
      // where two spurs meet, one ends
      for (let i = spines.length - 1; i >= 0; i--) for (const o of spines) {
        const g = at(o, d) - at(spines[i], d);
        if (o !== spines[i] && o[3] >= spines[i][3] && Math.abs(g - TW * Math.round(g / TW)) < 13) { spines.splice(i, 1); break }
      }
      const xs = spines.map((s) => [((at(s, d) % TW) + TW) % TW, s[3]]).sort((a, b) => a[0] - b[0]), m = xs.length; let j = 0;
      for (let x = 0; x < TW; x++) {
        // 0 on the spine to the left, 1 on the next
        while (j < m && xs[j][0] <= x) j++;
        const a = xs[(j + m - 1) % m], b = xs[j % m], gap = ((b[0] - a[0] + TW) % TW) || TW, u = ((x - a[0] + TW) % TW) / gap;
        const v = (u < 0.5 ? -a[1] : b[1]) * Math.sin(2 * Math.PI * Math.min(u, 1 - u)) ** 0.7 * clamp(gap / 26, 0,
          1) + (near ? 0.7 : 0.5) * (vn(x / 16, d / 9, 32, sd + 3) - 0.5) + (near ? 0.35 : 0.2) * (vn(x / 4, d / 3, 128, sd + 9) - 0.5);
        t[d * TW + x] = clamp(Math.round(32 + v * 24), 0, 63);
      }
    }
    return t;
  }
  LAYERS.forEach((_, k) => { TEX[k] = folds(k) });
  // Where snow comes last on the two far ridges, 0..255: the woods in the folds stay dark, in upright flecks, the spurs go white first
  const FLECK = [];
  const flecks = (k) => Uint8Array.from({ length: TW * TH }, (_, i) => {
    const x = i % TW, y = i >> 9, f = Math.abs(TEX[k][i] - 32) / 32;
    return clamp(255 * (0.42 * vn(x / 11, y / 7, 0, 500 + k) + 0.34 * hash(x, (y + (hash(x, 510 + k) * 3 | 0)) >> 1) + 0.42 * (1 - f) * vn(x / 23, y / 13, 0, 520 + k)), 0, 255);
  });

  const { PINE, HEAD, SNAG } = TREES;
  // The two near ridges are close enough to see their trees: rows of crowns from the crest down, nearer ones in front. across,
  // down: the room each one has. On the Asheville ridge neighbours of one tone melt into a mass and only its edges show round
  // heads, but for a drift here and there where every head catches the light, and stands of evergreen
  const crowns = (n, r, step, snow) => ['leaf', 'bare', 'green'].map((kind) =>
    Array.from({ length: n * 2 }, (_, i) => TREES.crown(r + (i >> 1) * step, kind, i & 1, i * 7 + 3, snow)));
  const WOOD = { 2: { across: 6, down: 4, sizes: 3, crown: crowns(3, 3, 0.4) }, 3: { across: 6, down: 5, sizes: 7, crown: crowns(7, 3.1, 0.4) } };
  // What the six tones of a crown are on each ridge, as palette slots, by the way its slope looks: left, at us, right
  const FACE = [T_LEFT, T_BASE, T_RIGHT], far2 = (t) => SLOT[2] + t * 4, wood = (t) => S_.wood + t * 4, DARK = far2(T_DARK),
    MASS = FACE.map((f) => [far2(f), far2(f), far2(f), DARK, DARK, far2(f)]),
    DRIFT = FACE.map((f) => [far2(T_LIT), far2(f), S_.shade, DARK, DARK, far2(f)]),
    TWIGS = FACE.map((f) => [far2(T_LIT), far2(f), far2(f), DARK, DARK, far2(f)]), // bare heads throw no shade
    NEAR = [0, 3, 6].map((f) => [f, f + 1, f + 2, 9, 10, 13].map(wood)), ODD = [0, 3, 6].map((f) => [11, 12, f + 2, 9, 10, 13].map(wood)),
    WHITE = (k, i) => SNOW[k] + i * 4, // a crown that carries snow has two tones more: its white and the blue of it
    LOW = [0, 3, 6].map((f) => [wood(f + 1), wood(f + 2), S_.deep, wood(10), S_.deep, wood(f + 2)]); // low on the slope, all a tone darker
  for (const [k, T] of [[2, MASS], [2, DRIFT], [2, TWIGS], [3, NEAR], [3, ODD], [3, LOW]]) T.forEach((t, i) => t.push(WHITE(k, FACE[i]), WHITE(k, 3)));
  const laden = { 2: [], 3: [] }; // the same crowns with a little, more and much snow on them
  const ladenCrown = (k, n) => laden[k][n] || (laden[k][n] = crowns(WOOD[k].sizes, k === 3 ? 3.1 : 3, 0.4, n));
  // clouds: heaps of discs on a flat floor
  const CLOUDS = [];
  for (let n = 0; n < 7; n++) {
    const w = 26 + n * 9, h = 9 + (n % 3) * 3, a = new Uint8Array(w * h);
    for (let b = 0; b < 6 + n; b++) {
      const u = (b + 0.5) / (6 + n), r = Math.min(h / 1.6, (3 + hash(n, b) * (h - 4)) * (0.55 + 0.45 * Math.sin(Math.PI * u))),
        cx = clamp(u * w, r * 1.12, w - r * 1.12), cy = h - r * 0.55;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = y - cy, d = dx * dx * 0.8 + dy * dy;
      if (d < r * r) { const v = dy < -r * 0.45 ? 3 : dy > r * 0.15 || y > h - 4 ? 1 : 2; a[y * w + x] = Math.max(a[y * w + x], v) }
    }
    }
    CLOUDS.push({ w, h, a });
  }
  // What closes or opens bit by bit does it evenly, every step as much as the last: a moment for each pixel, 0..255, is made its place
  // among all of them, from lo to hi. of: count only the pixels that are not 0 here
  function evenly(thr, lo, hi, of) {
    const count = new Uint32Array(256); let sum = 0, all = 0; for (let i = 0; i < thr.length; i++) if (!of || of[i]) { count[thr[i]]++; all++ }
    const place = Array.from(count, (n) => lo + Math.round(((hi - lo) * ((sum += n) - n / 2)) / all));
    for (let i = 0; i < thr.length; i++) thr[i] = place[thr[i]];
    return thr;
  }
  // A cloud comes and goes from its middle outwards: pixel i is there once the cloud is grow[i] / 64 of itself
  function growth(w, h, n, a) {
    return evenly(Uint8Array.from({ length: w * h }, (_, i) => {
      const x = i % w, y = (i / w) | 0, u = Math.abs((2 * x + 1) / w - 1), v = 1 - (y + 1) / h;
      return clamp(200 * (0.62 * u ** 1.4 + 0.26 * v + 0.2 * (vn(x / 6, y / 3, 0, 900 + n) - 0.25)), 0, 255);
    }), 1, 63, a);
  }
  // The bigger ones, for scattered and broken skies: rounded towers on a floor that thins out at both ends. Tones 1 (the
  // dark belly) to 5 (a top in the sun). They are made when the first cloudy hour comes
  let HEAPS = null;
  function heap(w, h, n) {
    const a = new Uint8Array(w * h), m = 2 + Math.round(w / 34), discs = [], ends = (u) => Math.min(1, Math.sin(Math.PI * clamp(u, 0, 1)) * 1.6) ** 0.7;
    const hill = (u) => {
      let v = 0.3;
      for (let i = 0; i < m; i++) {
        const d = (u - (i + 0.5 + 0.5 * (hash(n, i) - 0.5)) / m) / ((0.62 + 0.3 * hash(n, i + 20)) / m);
        v = Math.max(v, (0.5 + 0.5 * hash(n, i + 40)) * Math.sqrt(Math.max(0, 1 - d * d)));
      }
      return v * ends(u);
    };
    const foot = Array.from({ length: w }, (_, x) => h - 1 - Math.round((1 - ends((x + 0.5) / w)) * h * 0.26 + 1.1 * hash((x + 3 * hash(x >> 3, n)) >> 3, n + 200)));
    for (let j = 0; j < 4; j++) for (let i = 0, k = Math.round(w / (h * 0.42)) + j; i < k; i++) {
      const q = n + j * 31, u = (i + 0.5 + 0.5 * (hash(q, i + 60) - 0.5)) / k, tall = hill(u) * h * 0.95;
      if (tall < 3) continue;
      const r = Math.min(h * (0.17 + 0.13 * hash(q, i + 90)), tall * 0.6 + 1);
      discs.push([clamp(u * w, r * 1.25, w - r * 1.25), h - Math.max(r * 0.4, tall * (1 - j / 3.6) - r), r]);
    }
    discs.sort((p, q) => p[1] - q[1]); // the lower ones stand in front
    for (const [cx, cy, r] of discs) for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, cy + r + 1); y++) {
      for (let x = Math.max(0, Math.floor(cx - r * 1.25)); x < Math.min(w, cx + r * 1.25 + 1); x++) {
        const dx = (x - cx) / (r * 1.25), dy = (y - cy) / r, up = -dy - 0.35 * dx, q = (foot[x] - y) / h;
        if (dx * dx + dy * dy > 1 || q < 0) continue;
        a[y * w + x] = Math.min(up > 0.55 ? 5 : up > 0.1 ? 4 : up > -0.45 ? 3 : 2, q < 0.07 ? 1 : q < 0.17 ? 2 : q < 0.3 ? 3 : 5);
      }
    }
    const from = [], to = []; // where each row begins and ends
    for (let y = 0; y < h; y++) { let i = 0, j = w; while (i < w && !a[y * w + i]) i++; while (j > i && !a[y * w + j - 1]) j--; from.push(i); to.push(j) }
    return { w, h, a, from, to, grow: growth(w, h, n, a) };
  }
  // The lid: rolls of cloud seen from below, big overhead and thin along the horizon, the nearer ones in front of the farther.
  // 512 columns, then it repeats. tone: 0 zenith .. 9 horizon. thr: how closed the lid is (0..250) when this pixel shuts
  let lid = null; const lids = new Map(); // one for each height of the horizon
  function makeLid(h, big) {
    const tone = new Uint8Array(TW * h), thr = new Uint8Array(TW * h).fill(250), lanes = [], band = (y) => 8.2 * clamp(y / h, 0, 1) ** 1.15;
    for (let y = 0; y < h; y++) for (let x = 0; x < TW; x++) {
      const b = band(y), i = b | 0;
      tone[y * TW + x] = i + (BAYER[((y & 3) << 2) | (x & 3)] < sstep(0.25, 0.75, b - i) ? 1 : 0);
    }
    const flat = tone.slice(); // the same without rolls, for behind the lettering
    for (let y = h + 2, r = 5; y > -20; y -= r * 0.85, r = Math.min(big, r * 1.3)) lanes.push([y, r]);
    lanes.forEach(([foot, r], j) => {
      const n = Math.max(4, Math.round(TW / (r * 1.9))), low = j < 4; // along the horizon they reach over one another, without gaps
      for (let y = Math.max(0, Math.round(foot - r * 1.9)), e = Math.min(h, Math.round(foot - r * 0.95)) * TW; y * TW < e; y++) tone.set(flat.subarray(y * TW, y * TW + TW), y * TW); // of the rolls behind only the undersides show
      for (let i = 0; i < n; i++) {
        const q = j * 97 + i, cx = Math.round(((i + (low ? 0.4 : 0.7) * hash(q, 1)) * TW) / n), rx = r * (low ? 2.6 + hash(q, 2) : 1.5 + 1.3 * hash(q, 2)),
          ry = r * (0.55 + 0.35 * hash(q, 3)),
          cy = foot - ry - r * 0.3 * hash(q, 4), at = 4 + 140 * hash(q, 5), b = band(cy + ry * 0.4) + 0.5 * (hash(q, 6) - 0.5);
        for (let y = Math.max(0, Math.ceil(cy - ry)); y < Math.min(h, cy + ry); y++) for (let dx = -Math.floor(rx); dx <= rx; dx++) {
          const v = (y - cy) / ry, u = dx / rx, d = u * u + v * v, p = y * TW + ((cx + dx + TW) & (TW - 1));
          if (d > 1) continue; // the last strip of light is all one tone
          tone[p] = !j ? 8 : clamp(Math.round(b + (v + 0.25 * u > 0.5 ? -1 : v + 0.25 * u < -0.45 ? 1 : 0)), 0, 9);
          thr[p] = Math.min(thr[p], at + 40 * d + 60 * vn(p / 7, y / 2.5, 0, 77));
        }
      }
    });
    return { h, tone, flat, thr: evenly(thr, 4, 244) };
  }

  // ============================================================================================================ PAINTING
  let W = 0, H = 0, ix = null, sky = null, pic = null, town = null, townRow = 0, townKey = ''; const towns = new Map();
  const crest = [], base = [], line = [], slope = [], limit = [], hazeT = [], hazeD = []; let far = null, crownTop = null, shore = null; V.crest = crest;
  function alloc(w, h) {
    W = w;
    H = h;
    ix = new Uint16Array(w * h);
    sky = new Uint16Array(w * h);
    lid = null; lids.clear();
    pic = new Uint32Array(w * h);
    town = null;
    townKey = '';
    crownTop = new Int16Array(w);
    shore = Int8Array.from({ length: w }, (_, x) => 2.4 * Math.sin(x / 7) + 1.6 * Math.sin(x / 3.1) + 3 * hash(x >> 2, 40)); // a ragged edge
    for (let k = 0; k < 4; k++) {
      crest[k] = new Int16Array(w).fill(h);
      base[k] = new Float32Array(w);
      slope[k] = new Float32Array(w);
      line[k] = new Float32Array(w);
      limit[k] = new Int16Array(w)
    }
  }
  // the horizon beyond the four gauges never moves. at: the column of Mount Pisgah's summit, with its mast. From the mountain
  // this skyline is seen from, Pisgah stands well to the left of City Hall, so it goes as far left as the screen has room for.
  // mid: where the low range behind the town is centred. Heights are parts of the span, above the line it stands on
  function horizon(at, mid) {
    far = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      const hump = (m, r, h) => h * Math.exp(-(((x - m) / r) ** 2)), d = x - at, peak = 0.125 * Math.exp(-Math.sqrt(d * d + 16) / 27 + 0.15);
      far[x] = Math.max(peak, hump(at - 44, 20, 0.066), hump(at - 24, 9, 0.066)) + hump(mid - 6, 40, 0.05) + hump(mid + 62, 34, 0.05)
        + hump(mid + 142, 44, 0.062) + hump(mid + 236, 50, 0.045) + 0.006 * Math.sin(x / 9) + (d === 0 ? 0.022 : 0);
    }
  }
  const stars = [];
  function paintSky(G) { // bands, stars, sun or moon, clouds
    const { horY, sx, sy, sr, gr, moon, s } = G; stars.length = 0;
    for (let y = 0; y < Math.min(H, horY + 1); y++) {
      const u = clamp((y / horY) ** 0.9, 0, 1) * 8, i = Math.min(7, u | 0), f = sstep(0.25, 0.75, u - i), r = y * W, m = (y & 3) << 2;
      if (f <= 0.03) sky.fill(i, r, r + W);
      else for (let x = 0; x < W; x++) sky[r + x] = BAYER[m | (x & 3)] < f ? i + 1 : i
    }
    sky.fill(8, Math.min(H, horY + 1) * W, H * W);
    const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) sky[y * W + x] = c };
    if (V.night > 0.05) for (let i = 0, n = Math.round((W * horY) / 520); i < n; i++) {
      const x = (hash(i, 5) * W) | 0, y = (hash(i, 6) ** 1.3 * horY * 0.86) | 0, big = hash(i, 9) < 0.28, K = s.keep;
      if (hash(i, 12) < G.thin) continue;
      if (K && x > K[0] - 2 && x < K[0] + K[2] + 2 && y > K[1] - 2 && y < K[1] + K[3] + 2) continue;
      if (sr && Math.hypot(x - sx, y - sy) < sr + 2) continue; // no star shines through the moon
      if (hash(i, 7) < 0.25) stars.push(y * W + x, i);
      set(x, y, big ? S_.star : S_.star2);
      if (i % 41 === 0) { set(x - 1, y, S_.star2); set(x + 1, y, S_.star2); set(x, y - 1, S_.star2); set(x, y + 1, S_.star2) }
    }
    if (sr) {
      const k = Math.min(0.6, Math.cos(2 * Math.PI * moon)), cx = Math.round(sx), cy = Math.round(sy); // the thinnest moon is two pixels wide
      for (let y = -gr; y <= gr; y++) for (let x = -gr; x <= gr; x++) {
        const d = Math.hypot(x, y), X = cx + x, Y = cy + y, by = BAYER[((Y & 3) << 2) | (X & 3)];
        if (X < 0 || X >= W || Y < 0 || Y >= H) continue;
        if (d < sr && !(G.veil > 0 && by < G.veil * (0.35 + (0.85 * d) / sr))) { // cloud eats the sun from its edge inwards
          if (moon < 0) sky[Y * W + X] = S_.sun;
          else { // only the lit part is drawn: the rest of the moon is the sky
            const lim = k * Math.sqrt(Math.max(0, sr * sr - y * y));
            if (moon < 0.5 ? x > lim : x < -lim) sky[Y * W + X] = hash(x + 40, y) < 0.12 ? S_.moonS : S_.moon;
          }
        } else if (d < gr && by < 0.75 * (1 - Math.max(0, d - sr) / (gr - sr)) ** 2) {
          const v = sky[Y * W + X]; // round the moon the sky is one step lighter, whatever it is there
          sky[Y * W + X] = moon < 0 ? S_.glow : v < 8 ? v + 1 : v;
        }
      }
    }
    for (const [cl, x0, y0] of G.clouds) for (let y = 0; y < cl.h; y++) for (let x = 0; x < cl.w; x++) {
      const v = cl.a[y * cl.w + x];
      if (v && (v > 1 || y < cl.h - 2 || ((x + y) & 1))) set(x0 + x, y0 + y, S_.cloud + v - 1)
    }
    for (const [cl, x0, y0, there] of G.heaps) {
      const { a, w, grow, from, to } = cl, whole = there >= 64;
      for (let y = Math.max(0, -y0), e = Math.min(cl.h, H - y0); y < e; y++) {
        const l = Math.max(from[y], -x0), n = Math.min(to[y], W - x0) - l;
        for (let i = y * w + l, o = (y0 + y) * W + x0 + l, z = i + n; i < z; i++, o++) { const v = a[i]; if (v && (whole || grow[i] <= there)) sky[o] = HEAP - 1 + v }
      }
    }
    if (G.shut > 0) paintLid(G);
  }
  function paintLid(G) { // behind the lettering it has no rolls
    const { shut, lidX, s } = G, K = s.keep, { tone, flat, thr, h } = lid;
    for (let y = 0, n = Math.min(H, G.horY + 1); y < n; y++) {
      const at = h > G.lidY ? y : ((y * h) / G.lidY) | 0, r = Math.min(h - 1, at) * TW, o = y * W, m = (y & 3) << 2, e = Math.min(0, h - 1 - at) * TW; // e: below its last row the lid parts as it does above it, mirrored
      if (!K || y < K[1] - 5 || y > K[1] + K[3] + 5) {
        for (let x = 0; x < W; x++) { const p = r + ((x + lidX) & (TW - 1)); if (thr[p + e] <= shut) sky[o + x] = LID + tone[p] }
      } else for (let x = 0; x < W; x++) {
        const p = r + ((x + lidX) & (TW - 1)), calm = Math.max(K[0] - x, x - K[0] - K[2], 0) / 30 <= BAYER[m | (x & 3)]; // the rolls come back over thirty columns
        if (thr[p + e] <= shut) sky[o + x] = LID + (calm ? flat : tone)[p];
      }
    }
  }
  // clouds keep to lanes of sky that no lettering crosses
  function cloudList(s, horY, cloud) {
    const n = Math.round(s.wide ? lerp(5, 13, cloud) : lerp(3, 8, cloud)), span = W + 120, out = [], t = Math.floor(s.t * 2) / 2,
      keep = s.keep, lo = keep ? keep[1] + keep[3] + 3 : 4;
    for (let i = 0; i < n; i++) {
      const cl = CLOUDS[(i * 3 + (cloud > 0.4 ? 4 : 0)) % 7],
        x = Math.round((((hash(i, 21) * span + t * (0.8 + (i % 3) * 0.5) - ((Math.floor(s.ms / HOUR) * 0.5) % span)) % span) + span) % span) - 90;
      let y = Math.round(lerp(s.top * 0.5, horY * 0.6, hash(i, 22)));
      if (keep && y < lo && y + cl.h > keep[1] - 3) y = keep[1] > 40 && hash(i, 23) < 0.4 ? Math.round(hash(i, 24) * (keep[1] - 6 - cl.h))
        : Math.round(lo + hash(i, 24) * Math.max(6, horY * 0.62 - lo));
      out.push([cl, x, Math.max(1, y)]);
    }
    return out;
  }

  // The sky by its real state: a few small clouds, then more and bigger ones, then banks of them, then the lid. Far clouds are
  // low and small, near ones high and big. Each has its own moment to come and to go, so a sky fills and empties cloud by cloud
  function skyList(s, c, G) {
    const t = Math.floor(s.t * 2) / 2, hours = Math.floor(s.ms / HOUR), K = s.keep, hor = G.lidY, n = s.wide ? [4, 7, 27] : [3, 4, 16], at = [0.1, 1, 1.7];
    G.heaps = []; G.shut = Math.round(clamp((c - 3) / 0.85, 0, 1) * 50) * 5; G.lidX = Math.floor(hours * 0.5 - t) & (TW - 1);
    if (!HEAPS) HEAPS = Array.from({ length: 12 }, (_, i) => heap(Math.round(lerp(30, 150, (i / 11) ** 1.2)), Math.round(lerp(8, 33, i / 11)), i + 1));
    for (let g = 2; g >= 0; g--) for (let i = 0; i < n[g]; i++) { // the banks behind, the small ones before them
      const q = g * 40 + i, u = g === 2 ? i / (n[2] - 1) : 0.12 + 0.5 * (((i * 0.618 + 0.3 * g) % 1)), // 0 the horizon .. 1 overhead
        size = g === 2 ? 2 + 9 * u + hash(q, 25) * 2 : 1 + g * 1.5 + 3 * u + hash(q, 25) * 2, cl = HEAPS[Math.min(s.wide ? 11 : 8, Math.round(size))],
        span = W + cl.w + 20, by = t * (0.5 + 0.12 * size) - hours * (0.3 + 0.05 * size),
        x = Math.round(((((((g === 2 ? i * 0.618 : (i + 0.4 * hash(q, 26)) / n[g] + 0.13 * g) % 1) * span + by) % span) + span) % span) - cl.w - 10),
        high = Math.round(lerp(hor + 2, hor * 0.24, u)) - cl.h, crosses = K && high < K[1] + K[3] + 2 && high + cl.h > K[1] - 2,
        y = crosses && K[2] > W * 0.6 && cl.h < 20 ? Math.round(lerp(K[1] + K[3] + 3, hor - cl.h * 0.6, hash(q, 28))) : high; let p = (c - at[g] - (g < 2 ? 0.6 : 0.95) * hash(q, 27)) / 0.4;
      if (crosses && y === high) p = Math.min(p, Math.max(K[0] - x - cl.w, x - K[0] - K[2]) / 24); // it melts before the lettering
      if (far && far.length === W) p = Math.min(p, ((s.top + (s.floor - s.top) * (0.355 - far[clamp(x + (cl.w >> 1), 0, W - 1)]) - y) / cl.h - 0.4) * 4); // and behind the far range, before only specks show
      p = Math.round(clamp(p, 0, 1) * 16) * 4;
      if (p && x < W && x + cl.w > 0) G.heaps.push([cl, x, y, p]);
    }
    if (G.shut > 0 && !lids.has(hor) && (!lid || !(s.titled > 0 && s.titled < 1))) { if (lids.size > 5) lids.clear(); lids.set(hor, makeLid(hor + 1, s.wide ? 20 : 24)) }
    if (G.shut > 0) lid = lids.get(hor) || lid;
  }

  // the mist that hides hours that have not come yet: 0 none .. 4 nothing but air. fx: how far into it, 0..1
  const mist = (fx, wx, y, k) => {
    const f = (fx + 0.13 * Math.sin(y / 5.5 + wx / 31 + k) + 0.07 * Math.sin(y / 2.3 + wx / 17)) * 4.6 + (BAYER[((y & 3) << 2) | (wx & 3)] - 0.5) * 0.9;
    return f >= 4 ? 4 : f > 0 ? f | 0 : 0;
  };
  // The town never stands on a cliff. Where the nearest ridge would climb to the streets in high water it is held, softly, ten
  // rows below them, so a wooded slope is always there; before the canoe's column it is back at its true height
  function holdWood(A, y0, G) {
    const lim = G.townY + 14, soft = 6, cx = clamp(G.s.canoeX, 0, W - 1), free = cx - 4 - Math.max(0, lim + soft + 1 - (y0 - A[cx])) / 0.6;
    for (let x = 0; x < cx; x++) {
      const m = y0 - A[x] - (lim - Math.max(0, x - free) * 0.6);
      if (m < soft) A[x] -= soft * Math.exp(m / soft - 1) - m;
    }
  }
  // the land from column x0 to x1, back to front, every pixel written once where it can be
  function paint(x0, x1, G) {
    const { s, yR, off } = G, span = s.floor - s.top;
    for (let y = 0, e = Math.min(H, yR + 1); y < e; y++) ix.set(sky.subarray(y * W + x0, y * W + x1), y * W + x0);
    const snow = G.snow;
    for (let x = x0; x < x1; x++) {
      const j0 = Math.max(0, Math.round(s.top + span * (0.355 - far[x])));
      for (let j = j0, e = Math.min(crest[0][x] + 1, yR); j < e; j++) ix[j * W + x] = S_.far;
      if (snow) for (let j = j0, n = 1 + snow * 16, e = Math.min(crest[0][x] + 1, yR, j0 + n | 0); j < e; j++) if ((j - j0) / n < BAYER[((j & 3) << 2) | (x & 3)]) ix[j * W + x] = SNOWFAR;
    }
    for (let k = 0; k < 2; k++) {
      const C = crest[k], SL = slope[k], E = limit[k], tex = TEX[k], b = SLOT[k], X = off[k],
        HT = hazeT[k], half = G.half, glow = G.glow[k], xn = G.mist[k], fl = G.mistLen,
        W0 = SNOW[k], fleck = snow ? FLECK[k] || (FLECK[k] = flecks(k)) : null, lies = G.lies;
      for (let x = x0; x < x1; x++) {
        const c = C[x], end = Math.min(E[x], H); if (end <= c) continue;
        const wx = X + x, tx = ((wx % TW) + TW) % TW, sl = SL[x] * 26,
          wob = Math.round(2.2 * Math.sin(wx / 9 + k) + 3 * Math.sin(wx / 23 + k * 2)),
          fall = Math.max(C[x ? x - 1 : 0], C[x < W - 1 ? x + 1 : x]) - c, rim = clamp(fall, 1, 3), fx = x > xn ? (x - xn) / fl : 0;
        // the voice: a thick band along its crest
        const u = 1 - Math.abs(x - s.canoeX) / half, on = u > 0 ? glow * Math.min(1, u * 2.4) : 0, solid = Math.round(on * 5),
          soft = Math.round(on * 11);
        for (let y = Math.max(0, c), i = y * W + x, d = y - c; y < end; y++, i += W, d++) {
          const by = BAYER[((y & 3) << 2) | (wx & 3)];
          if (d < soft && !(fx > 0.5)) {
            if (d < solid) { ix[i] = b + VOICE; continue }
            if ((d - solid) / (soft - solid) < by * 0.9) { ix[i] = b + VOICE2; continue }
          }
          let h = d + wob < 0 ? 0 : HT[(Math.min(255, d + wob) << 4) | ((y & 3) << 2) | (wx & 3)];
          if (fx > 0) h = Math.max(h, mist(fx, wx, y, k));
          if (h > 3) { ix[i] = b + AIR; continue }
          if (d < rim) { ix[i] = (snow ? W0 + 12 : b + T_RIM * 4) + h; continue }
          const o = ((d & 127) << 9) | tx, v = tex[o] - sl;
          ix[i] = (snow && fleck[o] < lies[d > 255 ? 255 : d] ? W0 : b) + (v > 41 ? T_LEFT : v < 23 ? T_RIGHT : T_BASE) * 4 + h;
        }
      }
    }
    paintWood(2, x0, x1, G);
    crestTrees(2, x0, x1, G);
    paintTown(x0, x1, G);
    paintWood(3, x0, x1, G);
    paintBank(x0, x1, G);
  }
  function crestTrees(k, x0, x1, G) { // now and then an evergreen stands clear of the others
    const b = SLOT[k], sp = 10, X = G.off[k], C = crest[k], xn = G.mist[k] + 6, glow = G.glow[k];
    for (let j = Math.floor((X + x0 - 8) / sp); j <= (X + x1 + 8) / sp; j++) {
      if (hash(j, 31 + k) > 0.2) continue;
      const x = j * sp + ((hash(j, 32 + k) * sp) | 0) - X;
      if (x < 0 || x >= W || x > xn) continue;
      const y = C[x] + 2, lit = glow > 0.12 && Math.abs(x - G.s.canoeX) < G.half * 0.8;
      for (const [dx, dy, c] of PINE[(hash(j, 33 + k) * 3) | 0]) {
        const px = x + dx, py = y + dy;
        if (px >= x0 && px < x1 && py >= 0 && py < G.yR) ix[py * W + px] = lit ? b + VTREE : G.snow > 0.3 && !c && (dy & 1) ? SNOW[k] + 4 : b + T_DARK * 4;
      }
    }
  }
  // a ridge with its trees. They ride on it, so they rise and fall with it
  function paintWood(k, x0, x1, G) {
    const { s } = G, near = k === 3, { across, down, sizes, crown } = WOOD[k], C = crest[k], SL = slope[k], E = limit[k], X = G.off[k], tex = TEX[k],
      v = SLOT[k], b = near ? S_.wood : v, T = crownTop, xn = G.mist[k], dull = G.sunny > 0 ? 0 : 2, snow = G.snow, ground = snow > 0.38 ? SNOW[k] + T_BASE * 4 : b + (near ? 5 : T_BASE) * 4;
    let deep = 0;
    for (let x = x0; x < x1; x++) { // the ground under them
      T[x] = clamp(C[x] + 1, 0, E[x]);
      for (let i = T[x] * W + x, n = E[x] * W; i < n; i += W) ix[i] = ground;
    }
    for (let x = Math.max(0, x0 - 9); x < Math.min(W, x1 + 9); x++) deep = Math.max(deep, E[x] - C[x]);
    for (let j = 0; j * down < deep + 8; j++) for (let i = Math.floor((X + x0 - 9) / across); i * across <= X + x1 + 6; i++) {
      const n = j * 613 + ((i % 6007) + 6007) % 6007, wx = i * across + (j & 1) * (across >> 1) + ((hash(n, 81) * 3) | 0), x = wx - X,
        c = clamp(x, 0, W - 1),
        d = 1 + j * down + ((hash(n, 82) * 2.5) | 0), y = C[c] + d;
      if (y - 7 >= E[c] || (j === 0 && hash(n, 83) < 0.15) || (snow && hash(n, 94) < 0.36 * snow * snow)) continue; // in deep snow the ground shows between them
      const q = tex[((d & 127) << 9) | (((wx % TW) + TW) % TW)] - SL[c] * 26, face = q > 41 ? 0 : q < 23 ? 2 : 1; // left, at us, right
      const load = snow ? clamp(Math.floor(snow * 3 + hash(n, 93) - 0.4), 0, 3) : 0, shapes = load ? ladenCrown(k, load) : crown; // snow on this one: none .. much
      let green, sh, tones;
      if (near) {
        green = hash(n, 84) < (hash(Math.floor((i + j) / 5), 85) < 0.3 ? 0.5 : 0.12);
        const kind = green ? 2 : hash(n, 86) < G.bare ? 1 : 0, foot = d / Math.max(12, G.yR - G.rest + base[3][c]); // 0 the crest .. 1 the water
        sh = shapes[kind][Math.min(sizes - 1, ((hash(n, 87) * 4.4) | 0) + (j >> 1)) * 2 + (hash(n, 89) < 0.35 ? 1 : 0)];
        tones = (foot > 0.55 + 0.25 * hash(n, 90) ? LOW : !green && hash(n, 88) < 0.22 ? ODD : NEAR)[face];
      } else {
        green = vn(wx / 26, j / 4, 0, 327) + (j < 2 ? 0.06 : 0) > 0.7 && hash(n, 84) < 0.85;
        const drift = !green && face !== dull && vn(wx / 20, j / 3, 0, 326) > 0.6;
        if (drift && (j & 1)) continue; // room to see each head whole
        sh = shapes[green ? 2 : G.bare > 0.5 ? 1 : 0][((hash(n, 87) * sizes) | 0) * 2];
        tones = (!drift ? MASS : G.bare > 0.5 ? TWIGS : DRIFT)[face];
      }
      for (let m = 0; m < sh.length; m += 3) {
        const px = x + sh[m], py = y + sh[m + 1];
        if (px < x0 || px >= x1 || py < 0 || py >= E[px]) continue;
        if (py < T[px]) T[px] = py;
        ix[py * W + px] = tones[sh[m + 2]];
      }
    }
    const glow = G.glow[k], half = G.half, HT = hazeT[k];
    for (let x = x0; x < x1; x++) {
      const wx = X + x, e = E[x], fx = x > xn ? (x - xn) / G.mistLen : 0;
      if (!near && SL[x] * G.sunny > 0.08 && T[x] < e) ix[T[x] * W + x] = snow > 0.2 ? SNOW[2] + (2 - dull) * 4 : far2(G.bare > 0.5 ? T_LIT : T_RIM); // the crest where it looks at the sun
      // the air that lies in the valley, and the mist over hours that have not come yet
      const wob = near ? 0 : Math.round(2.2 * Math.sin(wx / 9 + k) + 3 * Math.sin(wx / 23 + k * 2));
      const gap = near && fx && s.clear ? s.clear[2] * Math.min(sstep(s.clear[0], s.clear[0] + 24, x), 1 - sstep(s.clear[1] - 24, s.clear[1], x)) : 0; // (critters.js: the mist opens for somebody)
      if (fx || !near) for (let y = fx ? T[x] : Math.max(T[x], C[x] + hazeD[k] - wob); y < e; y++) {
        let h = near ? 0 : HT[(clamp(y - C[x] + wob, 0, 255) << 4) | ((y & 3) << 2) | (wx & 3)];
        if (fx) h = Math.max(h, mist(gap ? fx * (1 - gap * (1 - sstep(6, 24, y - C[x]))) : fx, wx, y, k));
        if (h) ix[y * W + x] = h > 3 ? v + AIR : ix[y * W + x] + h;
      }
      const u = 1 - Math.abs(x - s.canoeX) / half, on = u > 0 && glow ? glow * Math.min(1, u * 2.4) : 0, solid = Math.round(on * 5),
        soft = Math.round(on * 11);
      if (!on || fx > 0.5) continue; // its voice, along the tops of the trees
      for (let y = T[x], d = 0; d < soft && y < e; d++, y++) {
        if (d < solid) ix[y * W + x] = v + VOICE;
        else if ((d - solid) / (soft - solid) < BAYER[((y & 3) << 2) | (wx & 3)] * 0.9) ix[y * W + x] = v + VOICE2;
      }
    }
  }
  function paintTown(x0, x1, G) { // the same picture every time: it does not move. Its trees are darker near the water
    const y0 = townRow, b = town.buf, low = G.s.floor - (G.s.wide ? 12 : 15);
    for (let r = Math.max(0, -y0), e = Math.min(town.h, G.yR + 1 - y0); r < e; r++) {
      const o = r * W, y = y0 + r, p = y * W;
      for (let x = x0; x < x1; x++) { const v = b[o + x]; if (v !== CITY.NONE) ix[p + x] = y > low + shore[x] ? CITY.deeper[v] : v }
    }
  }
  // the near bank: brush, sand when the water is low, a few trees. In high water brush and trees keep to
  // its edge, so that no bush floats and no treetop sticks up on its own
  function paintBank(x0, x1, G) {
    const { s, yR } = G, B = S_.bank, X = G.off[4], fl = s.floor, xn = G.mist[4], air = B + 9,
      clear = town.right * clamp((30 - (fl - G.townY)) / 10, 0, 1); // a town this close to the water has nothing standing before it
    for (let x = x0; x < x1; x++) {
      const wx = X + x, f = x > xn ? clamp((x - xn) / (s.wide ? G.mistLen * 1.5 : 60), 0, 1) : 0, wave = ((Math.sin(wx / 23) + Math.sin(wx / 9.1)) * 1.2) | 0,
        y = Math.min(fl - 2 - wave, yR - 1 + Math.round(f * 9)), tuft = f > 0.1 && !s.wide ? 0 : (hash(wx, 41) * hash(wx >> 3, 48) * 4) | 0;
      const deep = G.snow && (f < 0.1 || s.wide) ? Math.round(G.snow * 2.6 + 1.4 * hash(wx >> 2, 49) - 0.5) : 0; // the last row stays dark: there the water begins
      for (let j = Math.max(0, y - tuft); j <= yR && j < H; j++) {
        const q = j - fl;
        if (deep && j >= y && j < Math.min(y + deep, yR)) { ix[j * W + x] = SNOWBANK + (j > y && (j === y + deep - 1 || hash(wx >> 1, j) < 0.25) ? 1 : 0); continue }
        ix[j * W + x] = f > 0 && BAYER[((j & 3) << 2) | (x & 3)] < f ? air : j < y ? B + 1 : q < 0 || (q === 0 && hash(wx >> 2, 47) < 0.5) ? B + 2
          : B + (hash((wx + j * 5) >> 3, j) < 0.3 + 0.1 * q ? 8 : 7);
      }
    }
    for (let j = Math.floor((X + x0 - 14) / 17); j <= (X + x1 + 14) / 17; j++) {
      if (hash(j, 42) > 0.5) continue;
      const x = j * 17 + ((hash(j, 43) * 14) | 0) - X;
      if ((x > xn + 10 && !s.wide) || x < clear) continue;
      const green = hash(j, 45) < 0.22, thin = !green && hash(j, 46) < G.bare, y = Math.min(fl - 1, yR),
        sh = (green ? PINE : thin ? SNAG : HEAD)[(hash(j, 44) * (green || thin ? 6 : 8)) | 0];
      for (const [dx, dy, c] of sh) {
        const px = x + dx, py = y + dy;
        if (px >= x0 && px < x1 && py >= 0 && py <= yR && py < H) ix[py * W + px] = B + (green ? 3 + c : c);
      }
      if (G.snow) for (const [dx, dy] of TREES.tops(sh, thin, green)) { // what lies on its branches
        const px = x + dx, py = y + dy;
        if (px >= x0 && px < x1 && py >= 0 && py <= yR && py < H && hash(j * 41 + dx, dy) < 0.25 + 0.75 * G.snow) ix[py * W + px] = SNOWBANK + (dx > 0 ? 1 : 0);
      }
    }
  }

  // =============================================================================================================== WATER
  let drift = 0, flow = 0;
  function paintWater(G) { // drawn in runs: a run of ripple is one colour from end to end
    const { s, yR } = G, c = wat.c, depth = Math.max(20, H - yR), wx = (s.ms / HOUR) * 11 - s.canoeX, sunX = V.sunX, near = crest[3],
      rough = clamp(flow - 0.3, 0, 1), Q = s.quiet, lamps = V.night > 0.2 ? town.right : 0, mx = G.mist[3], ml = G.mistLen * 0.6;
    let deep = 0; for (let x = 0; x < W; x++) deep = Math.max(deep, yR - near[x]); deep = Math.min(deep * 0.5, depth);
    for (let y = Math.max(0, yR + 1); y < H; y++) {
      const dy = y - yR, p = dy / depth, u = clamp(p * 1.5 + 0.02, 0, 1) * 4, i = Math.min(3, u | 0), f = sstep(0.35, 0.65, u - i),
        a = c[i], b = c[i + 1], r = y * W, m = (y & 3) << 2;
      if (f <= 0.03) pic.fill(a, r, r + W);
      else if (f >= 0.97) pic.fill(b, r, r + W);
      else for (let x = 0; x < W; x++) pic[r + x] = BAYER[m | (x & 3)] < f ? b : a;
      const len = 5 + p * 30, off = drift * (10 + 46 * p) + wx * (1 + p * 0.6), row = dy * 7 + 3;
      if (dy < deep) { // the near ridge, upside down and broken by the current
        const wob = Math.round(Math.sin(dy * 1.9 + s.t * 1.6) * (0.6 + p * 5)), l2 = len * 1.6; let n0 = NaN, hv = 0;
        for (let x = 0; x < W; x++) {
          let rf = (yR - near[clamp(x + wob, 0, W - 1)]) * 0.5;
          if (x > mx) rf *= 1 - (x - mx) / ml; // mist has no reflection
          if (dy >= rf) continue;
          if (dy >= rf * 0.45) {
            const n = Math.floor((x + off) / l2);
            if (n !== n0) { n0 = n; hv = hash(n, row + 5) }
            if (hv >= 1.25 - (0.9 * dy) / rf) continue
          }
          pic[r + x] = dy < 4 ? wat.dark : wat.dk2
        }
      }
      const glade = 5 + dy * 0.3, quiet = Q && y >= Q[1] && y < Q[1] + Q[3];
      for (let n = Math.floor(off / len), e = Math.floor((W + off) / len); n <= e; n++) { // the glints
        const v = hash(n, row);
        let xa = Math.ceil(n * len - off), xb = Math.ceil((n + 0.3 + 0.6 * hash(n, row + 1)) * len - off);
        const mid = (xa + xb) / 2, path = sunX >= 0 ? clamp(1 - Math.abs(mid - sunX) / glade, 0, 1) : 0;
        const town1 = lamps && dy < 26 && dy > 1 && mid < lamps - 6 && v > 0.8 + dy * 0.007; // the city's lamps in the river
        if (!town1 && v <= 0.955 - 0.1 * rough - 0.34 * path) continue;
        xa = Math.max(0, xa);
        xb = Math.min(W, xb);
        if (quiet && xb > Q[0] && xa < Q[0] + Q[2]) continue;
        if (xb > xa) pic.fill(town1 ? (v > 0.86 ? wat.lamp : wat.lamp2) : (path > 0.1 && v > 0.7) || v > 0.985 - 0.02 * rough ? wat.gl : wat.g2,
          r + xa, r + (town1 ? Math.min(xb, xa + 3) : xb));
      }
    }
    const lvl = rise(Math.log2(Math.max(0.05, s.level || 1))), dry = clamp((-lvl - 0.08) * 6, 0, 1); // low water shows its stones
    if (dry > 0.05) {
      const X = Math.floor((s.ms / HOUR) * 13) - s.canoeX, set = (x, y, k) => {
        if (x >= 0 && x < W && y > yR && y < H) pic[y * W + x] = k
      };
      for (let j = Math.floor(X / 17); j <= (X + W) / 17; j++) {
        if (hash(j, 51) > 0.5 * dry) continue;
        const x = j * 17 + ((hash(j, 52) * 14) | 0) - X, y = yR + 4 + ((hash(j, 53) ** 2 * (H - yR) * 0.5) | 0),
          r = 2 + ((hash(j, 54) * 3) | 0);
        if (Math.abs(x - s.canoeX) < 32 && Math.abs(y - s.canoeY) < 12) continue;
        for (let q = -r; q <= r; q++) {
          set(x + q, y, wat.stone);
          if (Math.abs(q) < r) set(x + q, y - 1, q < 0 ? wat.stone2 : wat.stone);
          if (Math.abs(q) < r - 2) set(x + q, y - 2, wat.stone2)
        }
      }
    }
  }

  // ========================================================================================================= LIVING THINGS
  const motes = [], swell = [0, 0, 0, 0], flick = new Uint8Array(12);
  let worn = null, frost = 0, levelY = 0, bass = 0, hits = 0, leap = -1, leapAt = 0, look = 'ahead', lookTo = 0, boltT = -9, boltN = -1;
  V.note = (k, midi) => {
    void midi;
    if (k >= 0 && k < 4 && motes.length < 60) motes.push({ k, a: 0, x: (Math.random() - 0.5) * 8, v: 8 + Math.random() * 7,
      s: Math.random() * 9 })
  };
  const HERON = ['..ll....', '.lkgll..', '....gg..', '.....g..', '....gg..', '...ggG..', '..gggGG.', '..ggGGGk', '...GGGk.', '....l...',
    '....l...', '....l...', '....ll..'];

  // one stroke of lightning: straight pieces that turn sharply, twice as wide at the top, with a single fork. It only touches
  // sky, so it goes down behind Rosman's ridge
  function paintBolt(G, B, fading) {
    const hot = fromLab(lab([0.98, 0.04, 95])), pale = fromLab(mixLab(V.pal.hor, lab([0.95, 0.05, 280]), 0.6)), [x0, sky0, n] = G.bolt;
    const dot = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H && (ix[y * W + x] <= S_.far || (ix[y * W + x] >= LID && ix[y * W + x] <= SNOWFAR))) B[y * W + x] = c };
    const piece = (xa, ya, xb, yb, wide, c) => { // it falls, so one step is one row
      for (let y = Math.round(ya), e = Math.round(yb); y < e; y++) {
        const x = Math.round(lerp(xa, xb, (y - ya) / (yb - ya))), run = Math.max(1, Math.round(Math.abs((xb - xa) / (yb - ya))));
        for (let i = 0; i < Math.max(wide, run); i++) dot(x + i, y, c);
      }
    };
    const foot = crest[0][clamp(Math.round(x0), 0, W - 1)] + 14, y0 = Math.max(4, Math.min(sky0, foot - 60)), tall = foot - y0, main = fading ? pale : hot;
    let x = x0, y = y0;
    for (let i = 0; y < foot && i < 30; i++) {
      const side = (i & 1 ? 1 : -1) * (hash(n, 9) < 0.5 ? 1 : -1), nx = x + side * (3 + hash(n, i + 10) * 7), ny = y + 5 + hash(n, i + 40) * 9;
      piece(x, y, nx, ny, y - y0 < tall * 0.45 ? 2 : 1, main);
      if (i === 3) { // the fork leaves a corner, away from the way the trunk turns next
        const fx = nx + side * 7, fy = ny + 8;
        piece(nx, ny, fx, fy, 1, main); piece(fx, fy, fx - side * 3, fy + 7, 1, pale); piece(fx - side * 3, fy + 7, fx + side * 3, fy + 13, 1, pale)
      }
      x = nx; y = ny;
    }
  }

  function alive(G) {
    const { s, yR } = G, { t, canoeX, wide } = s, P = V.pal, day = V.day, B = PX.buf, tick = Math.floor(t * TICK),
      move = s.motion && !s.still;
    if (move) for (let i = 0; i < stars.length; i += 2) { // a few stars twinkle
      if (ix[stars[i]] === S_.star && (t * 1.3 + hash(stars[i + 1], 8) * 9) % 4 < 1) B[stars[i]] = PAL[S_.star2];
    }
    if (t - boltT < 0.27 && G.bolt) paintBolt(G, B, t - boltT > 0.13); // lightning, far off, when it pours
    // ---- the fish: they jump more when there is more oxygen
    const every = s.do == null ? 13 : clamp(26 - 1.7 * s.do, 7, 20), slot = Math.floor(t / every);
    if (move && slot !== leap) { leap = slot; leapAt = t + hash(slot, 65) * every * 0.4 + 0.6 }
    const fishX = Math.min(W - 16, canoeX + 40 + hash(leap, 66) * (wide ? 40 : 6)),
      fishY = s.canoeY + 3 + yR - s.floor + (wide ? 0 : hash(leap, 67) * 16), ft = (t - leapAt) / 0.95;
    if (move && ft >= 0 && ft <= 1.35) {
      const c = (l, C, h) => fromLab(mixLab(lab([l * lerp(0.65, 1, day), C, h]), P.lit, 0.08)),
        pal = { f: c(0.66, 0.09, 105), P: c(0.74, 0.13, 25), F: c(0.94, 0.03, 90), k: fromLab(P.near) }, q = Math.floor(ft * 14) / 14;
      if (q <= 1) BOAT.fish(Math.round(fishX + (q - 0.5) * 20), Math.round(fishY - Math.sin(Math.PI * q) * 17), q * 2 - 1, pal);
      const splash = (x, a) => {
        if (a < 0 || a > 0.35) return;
        const k = Math.round(a * 14);
        PX.set(x - 2 - k, fishY - 2 - k, wat.gl);
        PX.set(x + 2 + k, fishY - 2 - k, wat.gl);
        PX.set(x, fishY - 4 - k, wat.gl);
        PX.rect(x - 3 - k, fishY + 1, 2, 1, wat.gl);
        PX.rect(x + 2 + k, fishY + 1, 2, 1, wat.gl)
      };
      splash(Math.round(fishX - 10), ft); splash(Math.round(fishX + 10), ft - 1);
    }
    if (!s.motion) look = 'ahead';
    else if (move && ft > -0.15 && ft < 1.2) { look = 'fish'; lookTo = t + 0.4 }
    else if (t - boltT < 0.1) { look = 'up'; lookTo = t + 1.8 }
    else if (t > lookTo) look = hash(Math.floor(t / 7), 68) < 0.16 ? 'back' : 'ahead';
    if (s.heed) look = s.heed; // (critters.js: the dog has noticed something)
    const party = s.party ?? null; if (party != null && !s.heed) look = s.motion ? BOAT.look(party) : 'heedBack'; // (she stands up and waves: boat.js)
    const dress = { hood: (s.rain || 0) > 0.02 && !(s.snow > 0), wool: G.fall > 0.3 || (s.ground > 0.4 && !((s.rain || 0) > 0.02)) }; worn = party == null ? null : worn || dress; // (no other hat while she waves this one)
    const bored = s.pet === 'cat' && look === 'fish' && hash(leap, 69) < 0.5; // a cat does not get up for every fish
    // ---- the canoe
    const lift = s.still ? 0 : Math.sin(t * 1.7) * lerp(0.6, 1.6, clamp(flow, 0, 1)) + bass * 1.3,
      y = Math.round(yR + 1 + (s.canoeY - s.floor) + lift + (s.motion ? BOAT.bob(party) : 0)), stroke = s.stroke == null ? null : ((s.stroke % 1) + 1) % 1, lamp = day < 0.4;
    // its shadow in the water
    for (let r = 0; r < 7; r++) for (let x = 3 + r * 2; x < 45 - r * 2; x++) if (((x + r + (tick >> 2)) & 1) || r < 2) PX.set(canoeX - 24 + x,
      y + r, wat.dark);
    // and its wake
    if (move) for (let i = 0; i < 5; i++) {
      const a = (t * (0.5 + flow * 0.4) + i / 5) % 1, x = canoeX - 26 - a * 26;
      PX.rect(x, y + 1 + ((i * 5) % 6), 3 + 5 * a, 1, a < 0.6 ? wat.gl : wat.g2)
    }
    frost = clamp(frost + (s.snow > 0 && s.motion ? s.dt / 9 : s.snow > 0 ? 1 : G.jump || s.still ? -1 : -s.dt / 5), 0, 1); // a little lies on the canoe while it snows
    if (s.under) s.under(y); // (critters.js: something swims beneath the canoe)
    const o = BOAT.draw({ x: canoeX, y, pal: boatPal, pet: s.pet, t: move ? t : null, stroke, look: bored ? 'ahead' : look, wag: move && (tick >> 1) % 2 === 0 && (bass > 0.35 || look === 'fish'),
      blink: move && tick % 61 < 2, ears: look !== 'ahead' || bass > 0.7, lamp, party, still: !s.motion, ...(worn || dress), frost });
    PX.rect(canoeX - 21, y, 43, 1, wat.gl);
    if (party != null && s.motion) for (const [at, side, big] of BOAT.SPLASH) { // drops, where an end of the canoe goes down
      const u = (party - at) / 0.55; if (u > 0 && u < 1) for (let k = 0; k < 4 + 4 * big; k++) { const v = 0.4 + hash(k, at * 100); PX.set(Math.round(canoeX + side * (21 + (3 + 9 * v * big) * u + (k & 3))), Math.round(y - Math.sin(Math.PI * u) * 11 * v * big), k & 1 ? wat.gl : wat.g2) }
    }
    if (o.blade) { PX.rect(o.blade[0] - 3, y + 2, 3, 1, wat.gl); PX.rect(o.blade[0] + 2, y + 3, 3, 1, wat.gl) }
    // the lantern, in the river
    if (lamp) for (let k = 0; k < 8; k++) {
      const n = Math.sin(t * 2.1 + k * 1.7), l = 2 + ((hash(k, 95) * 5) | 0) - (k >> 2) + (n > 0 ? 1 : 0);
      PX.rect(o.lx - (l >> 1) + Math.round(n * 1.5), y + 2 + k * 2 + (k >> 1), l, 1, k < 3 ? wat.lamp : wat.lamp2)
    }
    if ((s.level || 1) < 0.9 && !s.titled) {
      const l = (L, C, h) => fromLab(mixLab(lab([L * lerp(0.5, 1, day), C, h]), P.haze, 0.2));
      PX.sprite(HERON, Math.round(canoeX - (wide ? 104 : 74)), yR - 8,
        { l: l(0.7, 0.08, 80), k: l(0.25, 0.02, 260), g: l(0.72, 0.03, 245), G: l(0.55, 0.045, 250) }, true)
    }
    // ---- notes lift off the ridge that played them
    if (!s.motion) motes.length = 0;
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i]; m.a += s.still ? 0 : s.dt; if (m.a > 1.5) { motes.splice(i, 1); continue }
      const x = Math.round(canoeX + m.x + Math.sin(m.a * 3 + m.s) * 1.6), y2 = Math.round(crest[m.k][clamp(x, 0, W - 1)] - 4 - m.v * m.a),
        c = PAL[SLOT[m.k] + VOICE];
      if (m.a < 0.8) {
        PX.rect(x, y2, 2, 2, c);
        if (m.a < 0.3) { PX.set(x - 1, y2, c); PX.set(x + 2, y2 + 1, c); PX.set(x, y2 - 1, c); PX.set(x + 1, y2 + 2, c) }
      } else PX.set(x, y2, c);
    }
    // fireflies in early summer
    if (s.doy > 135 && s.doy < 205 && V.night > 0.6 && !(s.rain > 0.02)) for (let i = 0; i < 26; i++) {
      const p = (t * 0.35 + hash(i, 61) * 7) % 3;
      if (p > 0.5) continue;
      const x = (hash(i, 62) * W + Math.sin(t * 0.4 + i) * 6) | 0, y3 = (s.floor - 6 - hash(i, 63) * (s.floor - s.top) * 0.32 + p * 6) | 0;
      PX.set(x, y3, fromLab(lab([0.9, 0.17, 112])));
      if (p < 0.25) PX.set(x + 1, y3, fromLab(lab([0.65, 0.13, 118])))
    }
    if (G.fall > 0.03) flakes(G, G.fall);
    const rain = clamp(Math.sqrt((s.rain || 0) / 0.3), 0, 1);
    if (rain > 0.02) {
      const n = Math.round((rain * (W * H)) / 420), c = fromLab(mixLab(P.hor, P.lit, lerp(0.75, 0.3, day)));
      for (let i = 0; i < n; i++) {
        const L = 3 + ((hash(i, 71) * 4) | 0), z = 0.7 + 0.6 * hash(i, 72), y4 = ((hash(i, 73) * H + t * 210 * z) % (H + 10)) - 5,
          x = (hash(i, 74) * W * 1.2 - y4 * 0.18 + W * 2) % W, end = yR + 3 + hash(i, 75) * (H - yR);
        if (y4 > end) { if (y4 < end + 8) { PX.set(x - 1, end, c); PX.set(x + 1, end, c) } continue }
        for (let q = 0; q < L; q++) {
          const X = (x - q * 0.18) | 0, Y = (y4 + q) | 0;
          if (X >= 0 && X < W && Y >= 0 && Y < H) { const k = Y * W + X; B[k] = PX.mix(B[k], c, 0.45) }
        }
      }
    }
  }

  // Flakes at two depths: far ones a pixel wide and slow, near ones four or five and faster. They sway, they never cross a lit
  // crest, and each goes out where it meets the water. Light snow has more of them at night, or it would pass for stars. With reduced
  // motion t stands at 0, so they hang still
  const LOUD = new Uint8Array(512); for (const b of SLOT) LOUD[b + VOICE] = 1;
  const SWAY = Float32Array.from({ length: 256 }, (_, i) => Math.sin((i * Math.PI) / 128)); let drops = null, tint = [];
  function flakes(G, much) { // much: 0..3
    const { s, yR } = G, t = s.t, B = PX.buf, P = V.pal, i0 = Math.min(2, much | 0), per = lerp([0, 0.9, 2.4][i0], [0.9, 2.4, 5.6][i0], much - i0) * (1 + 0.6 * V.night * clamp(2 - much, 0, 1)) / 1000, wide = W + 20, tall = H + 12;
    if (tint[0] !== P) tint = [P, fromLab(mixLab(lab([lerp(0.86, 0.985, V.day), 0.015, 250]), P.lit, 0.08)), fromLab(mixLab(P.haze, lab([0.9, 0.02, 250]), 0.35)), fromLab(mixLab(P.hor, lab([0.97, 0.015, 250]), 0.6))]; // new with each light
    const [, near, under, far] = tint;
    if (!drops || drops.n !== W * H) { // for each flake: speed, where it starts, how deep in the water it ends, its sway
      drops = { n: W * H, of: [1, 0.3].map((share, l) => Float32Array.from({ length: 6 * Math.round(W * H * 0.0056 * share) }, (_, j) => {
        const u = hash(((j / 6) | 0) + l * 4000, 172 + (j % 6)); return [0.75 + 0.5 * u, u * tall, u * wide, u * (l ? 1 : 0.5), u * 256, 0.7 + 0.8 * u][j % 6];
      })) };
    }
    const dot = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) { const k = y * W + x; if (y > yR || !LOUD[ix[k]]) B[k] = c } };
    for (let l = 0; l < 2; l++) {
      const D = drops.of[l], n = Math.min(D.length, 6 * Math.round(W * H * per * (l ? 0.3 : 1))), v = t * (l ? 34 : 17), sway = l ? 4 : 2, w = (t * 128) / Math.PI;
      for (let i = 0; i < n; i += 6) {
        const y = Math.floor((D[i + 1] + v * D[i]) % tall) - 6;
        if (y > yR + 2 + D[i + 3] * (H - yR)) continue;
        const x = Math.floor((D[i + 2] - y * 0.16 * D[i] + sway * SWAY[(w * D[i + 5] + D[i + 4]) & 255] + 2 * wide) % wide) - 10;
        if (!l) { if (x >= 0 && x < W && y >= 0) { const k = y * W + x; if (y > yR || !LOUD[ix[k]]) B[k] = far } }
        else if (i % 30) { dot(x, y, near); dot(x + 1, y, near); dot(x, y + 1, near); dot(x + 1, y + 1, under) }
        else { dot(x + 1, y - 1, near); dot(x - 1, y, near); dot(x, y, near); dot(x + 1, y, near); dot(x, y - 1, near); dot(x, y + 1, under); dot(x + 1, y + 1, under) }
      }
    }
  }

  // =============================================================================================================== FRAME
  let cover = 0, grey = 0, seen = false; // the sky as drawn, 0 clear .. 4 overcast, on its way to s.sky; seen: it has been known since the last jump in time
  const VEILED = [0, 0.1, 0.18, 0.37, 1, 1]; // what each state does to the sun, as cloud
  let depth = 0, fall = 0; // the snow as drawn: how much lies, 0..1, and how much falls, 0..3
  let sunLift = 0, lightKey = '', skyKey = '', landKey = '', wasSwell = false, level = 0, lastMs = 0, sunKey = '';
  const lies = new Uint8Array(256); let liesKey = '';
  V.FPS = TICK;
  V.stat = { full: 0, part: 0, light: 0 }; V.events = () => ({ leap: leapAt, bolt: boltT }); // for tests
  V.refresh = () => { skyKey = landKey = lightKey = shapeKey = '' }; // paint everything again at the next draw
  V.draw = (s) => {
    if (!s.motion) s = Object.assign({}, s, { t: 0, stroke: null }); // reduced motion: a picture that only changes with the river
    if (PX.W !== W || PX.H !== H) { alloc(PX.W, PX.H); skyKey = landKey = lightKey = '' }
    // at the music's pace the land moves less than a pixel in a fifth of a second, so that is how often it is repainted
    const { t, dt, top, floor, canoeX } = s, wide = s.wide, span = floor - top, pace = Math.abs(s.ms - lastMs) / HOUR / Math.max(dt, 0.001),
      hNow = pace < 1 ? Math.round((s.ms / HOUR) * 12.5) / 12.5 : s.ms / HOUR;
    const jump = Math.abs(s.ms - lastMs) > 6 * HOUR, glide = (tau) => (jump || s.still ? 1 : 1 - Math.exp(-dt / tau)); // from hour to hour things change softly
    lastMs = s.ms;
    // ---- light. Six minutes of river time, or a twentieth of cloud or mud, is one step: nothing is repainted between steps
    const sun = V.sunTimes(s.doy, s.utc), kh = clockOf(s.hour, sun), mud = mudOf(s.tu, s.level),
      q = (x, n) => Math.round(x * n) / n, leaf = leafAt(s.doy);
    let cloud = clamp(s.cloud || 0, 0, 1);
    // ---- the sky: known, or guessed from the greyness when an hour in between has no record
    const wet = s.rain || 0, known = Number.isFinite(s.sky) || s.snow > 0, least = s.snow > 0 || wet > 0.03 ? 4 : wet > 0.004 ? 3 : 0, wasSeen = seen; seen = known || (seen && !jump);
    if (seen && Math.abs(cloud - grey) > 0.01) cloud = grey + (cloud - grey) * glide(0.6);
    if (seen) { const to = Math.max(least, known ? clamp(s.sky || 0, 0, 4) : 1 + 3 * cloud); // nothing falls out of a blue sky
      if (!wasSeen) cover = grey > 0.05 ? 1 + 3 * grey : 0; // from what the old picture showed
      const step = (to - cover) * glide(0.9), slow = (cover + step > 2.95 ? 0.85 : 1.6) * dt; // states a second. The lid alone is most of what one sees of the sky, so it takes its time
      cover += jump || s.still ? step : clamp(step, -slow, slow); if (Math.abs(to - cover) < 0.03) cover = to }
    grey = cloud;
    // ---- the snow. depth: 0.1 inch is a quarter of it, one inch not quite half, six or more all of it
    const inches = Math.max(0, s.ground || 0), deep = inches <= 0 ? 0 : inches < 1 ? lerp(0.2, 0.42, (inches - 0.1) / 0.9) : clamp(0.42 + 0.58 * Math.log(inches) / Math.log(6), 0, 1);
    depth += (Math.max(0, deep) - depth) * glide(0.9); if (Math.abs(deep - depth) < 0.01) depth = deep;
    fall += (clamp(s.snow || 0, 0, 3) - fall) * glide(0.9); if (Math.abs((s.snow || 0) - fall) < 0.02) fall = clamp(s.snow || 0, 0, 3);
    const snow = q(depth, 16), fallq = q(fall / 3, 6);
    const cq = seen ? q(cover, 16) : 0, vi = cq | 0, veiled = seen ? lerp(VEILED[vi], VEILED[vi + 1], cq - vi) : cloud;
    level += ((s.loud || 0) - level) * (1 - Math.exp(-dt / 1.2));
    const b0 = s.env ? s.env[2] : 0;
    if (b0 > bass + 0.22 && V.night > 0.3 && s.motion) {
      hits++;
      for (let j = 0; j < 2; j++) { const g = (hash(hits, j + 80) * 12) | 0; flick[g] ^= 1 }
    }
    bass += (b0 - bass) * (1 - Math.exp(-dt / (b0 > bass ? 0.05 : 0.35)));
    if (V.night < 0.3) flick.fill(0);
    if (s.motion && (s.rain || 0) > 0.18 && !s.still) { // hard rain brings lightning, every ten seconds or so
      const n = Math.floor(t / 6);
      if (n !== boltN && hash(n, 69) < 0.65 && t - n * 6 > hash(n, 70) * 5) { boltN = n; boltT = t }
    }
    const wetness = clamp(Math.sqrt((s.rain || 0) / 0.3), 0, 1), flash = t - boltT < 0.09 ? 1 : t - boltT < 0.24 ? 0.5 : 0, len = sun.set - sun.rise,
      sunUp = s.hour > sun.rise - 0.6 && s.hour < sun.set + 0.6;
    // the light, and which way it falls, from the stepped clock
    const kq = q(kh, 10), azq = sunUp ? clamp((kq - 13.3) / 5.8, -1, 1) : -0.45;
    const lk = [kq, sunUp, q(cloud, 20), q(mud, 20), Math.round(s.doy / 2), s.year, q(level, 5), flash, flick.join('')].concat(seen ? [cq, q(wetness, 5)] : [], snow || fallq ? [snow, fallq] : []).join();
    let fresh = false;
    if (lk !== lightKey) {
      lightKey = lk;
      fresh = true;
      V.stat.light++;
      relight({ snow, fall: fallq, sky: seen, cover: cq, wet: q(wetness, 5), veiled: seen ? veiled : q(cloud, 20), kh: kq, cloud: q(cloud, 20), mud: q(mud, 20), doy: Math.round(s.doy / 2) * 2, year: s.year, az: azq,
        low: sunUp ? sstep(0.45, 0.95, Math.abs(azq)) : 0, sunUp, flash, level: q(level, 5), leaf: leafAt(Math.round(s.doy / 2) * 2),
        flick })
    }
    // ---- where everything is
    const lvl = clamp(rise(Math.log2(Math.max(0.05, s.level || 1))), -0.5, 1), lvY = floor - Math.round(lvl * (wide ? 9 : 13));
    levelY += (lvY - levelY) * (Math.abs(lvY - levelY) > 40 || s.still ? 1 : 1 - Math.exp(-dt / 0.5));
    const yR = Math.round(levelY);
    V.yR = yR;
    V.yB = floor;
    const bq = Math.round(leaf.bare * 4) / 4, G = { s, yR, hNow, jump, snow, fall, bare: bq, sunny: Math.abs(azq) < 0.3 ? -0.3 : q(azq, 5),
      off: LAYERS.map((L) => Math.round(hNow * L.px) - canoeX).concat(Math.floor(hNow * 11) - canoeX), half: wide ? 52 : 36,
      glow: [0, 0, 0, 0], mist: [], mistLen: wide ? (W - canoeX) * 2 : Math.max(30, (W - canoeX) * 0.72) }; // (on a wide screen a third of the picture lies ahead: there it is only a veil, and the ridges go on to the edge)
    const ahead = s.nowMs / HOUR - hNow; for (let k = 0; k < 5; k++) G.mist.push(canoeX + ahead * (k < 4 ? LAYERS[k].px : 11) + (wide ? 25 : 5));
    const plan = wide ? (H < SHORT ? 'short' : 'wide') : H < SMALL ? 'small' : 'tall';
    G.townY = Math.round(lerp(top + span * TOWN[plan], floor - (plan === 'wide' ? 15 : 13), s.titled || 0));
    G.rest = top + span * LAYERS[3].base;
    const left = s.left || 0; V.townSign = [{ tall: 13, small: 11, short: 11, wide: 32 }[plan] + left, G.townY + (wide ? 5 : 4)];
    // ---- sky: repainted when the sun has moved a pixel or the clouds have. When Rosman's ridge stands high the sun goes higher
    let head = 0; for (let h = -36; h <= 36; h += 6) { const v = s.rel('R', Math.round(hNow) + h); if (v > head) head = v }
    sunLift += (rise(head) * span * (wide ? 0.09 : 0.13) - sunLift) * (s.still || !lastMs ? 1 : 1 - Math.exp(-dt / 0.8));
    const horY = Math.round(top + span * 0.62); G.horY = horY; G.moon = -1; G.sr = 0; G.veil = 0; V.sunX = -1; const T = s.titled || 0;
    if (sunUp) {
      const u = (s.hour - sun.rise) / len, alt = Math.sin(Math.PI * clamp(u, 0, 1)) - (u < 0 || u > 1 ? 0.12 : 0);
      G.sx = lerp(W * (0.12 + 0.76 * u), s.lampX * W, T);
      G.sy = lerp(horY * 0.86 - alt * (horY * (wide ? 0.62 : 0.5) + sunLift), s.lampY || 0, T);
      if (veiled < SUNLESS) { G.sr = wide ? 8 : 7; G.gr = wide ? 24 : 20; G.veil = Math.round(sstep(VEIL, SUNLESS, veiled) * 8) / 8; V.sunX = G.veil > 0.8 ? -1 : G.sx }
    } else {
      const ph = moonPhase(s.ms), u = ((s.hour - sun.set + 24) % 24) / (24 - len), alt = Math.sin(Math.PI * clamp(u, 0, 1));
      if (Math.min(ph, 1 - ph) > 0.1 && veiled < 0.9) { // less than a tenth of it lit: there is nothing to see
        G.sx = lerp(W * (0.2 + 0.6 * u), s.lampX * W, T);
        G.sy = lerp(horY * 0.72 - alt * horY * (wide ? 0.5 : 0.4), s.lampY || 0, T);
        G.sr = 6;
        G.gr = 11;
        G.moon = ph;
        if (veiled < 0.5 && ph > 0.2 && ph < 0.8) V.sunX = G.sx
      }
    }
    G.lidY = Math.round(top + span * 0.31); G.heaps = []; G.shut = 0; G.thin = seen ? 0.25 * clamp(cq - 1, 0, 3) : 0;
    if (seen) { G.clouds = []; skyList(s, cq, G) } else G.clouds = cloudList(s, horY, cloud);
    G.bolt = [W * (0.12 + 0.76 * hash(boltN, 3)), Math.round(horY * 0.3), boltN];
    V.sunAt = G.sr ? [Math.round(G.sx), Math.round(G.sy)] : null; // the sun or the moon, for tests
    const sunAt = [G.sr && Math.round(G.sx), G.sr && Math.round(G.sy)].join(),
      sk = [horY, G.sr, G.veil, Math.round(G.moon * 40), V.night > 0.05, G.clouds.map((c) => c[1] + '.' + c[2])].concat(seen ? [G.shut, G.shut && G.lidX, G.lidY, G.thin, G.heaps.map((c) => c[1] + '.' + c[2] + '.' + c[3])] : []).join();
    let full = false;
    const spans = []; // the columns to repaint
    if (sk !== skyKey) { skyKey = sk; sunKey = sunAt; paintSky(G); full = true }
    // only the sun has moved
    else if (sunAt !== sunKey) {
      const o = +sunKey.split(',')[0], n = Math.round(G.sx), g = G.gr + 1;
      sunKey = sunAt;
      paintSky(G);
      spans.push([Math.max(0, Math.min(o, n) - g), Math.min(W, Math.max(o, n) + g)])
    }
    // ---- the town and the woods change with the season, the hills with time and readings
    const old = CITY.era(s.year), cut = plan === 'short' && s.titled > 0, sq = Math.ceil(snow * 5) / 5, shape = plan === 'wide' && W < NARROW ? 'mid' : plan, tk = [W, shape, bq, old, left, cut, sq].join();
    if (tk !== townKey) {
      townKey = tk;
      town = towns.get(tk);
      horizon(...{ tall: [13, 71], small: [11, 64], short: [13, 122], wide: [19, 166] }[plan].map((x) => x + left));
      if (!town) { if (towns.size > 9) towns.clear(); towns.set(tk, (town = CITY.build(W, shape, bq, old, left, cut, sq))) }
      full = true
    }
    townRow = G.townY - town.foot;
    const shp = s.ver + ',' + Math.round(span / 2);
    if (shp !== shapeKey) {
      shapeKey = shp;
      for (const m of chunks) m.clear();
      for (let k = 0; k < 4; k++) {
        const D = LAYERS[k].depth, deep = span * (0.2 + 0.09 * D), a = (hazeT[k] = new Uint8Array(4096));
        hazeD[k] = Math.floor(deep * 0.6); // less deep than this it is clear
        for (let d = 0; d < 256; d++) for (let b = 0; b < 16; b++) {
          const m = (d / deep - 0.5) * 4.4 + (BAYER[b] - 0.5) * 0.8;
          a[(d << 4) | b] = m <= 0 ? 0 : Math.min(k < 2 ? 4 : 2, m | 0)
        }
      }
    }
    if (snow && liesKey !== snow + shapeKey) { // how readily snow stays, by how far down from the top: only up there at first
      liesKey = snow + shapeKey; const reach = span * lerp(0.02, 0.5, snow ** 1.5);
      for (let d = 0; d < 256; d++) lies[d] = 255 * lerp(clamp(1 - d / reach, 0, 1) ** 0.7 * 0.95, 0.74 - 0.12 * clamp(d / span / 0.3, 0, 1), sstep(0.45, 1, snow));
    }
    G.lies = lies;
    const lift = (s.lift || [0, 0, 0, 0]).map((v) => q(v, 12));
    const lkey = [G.off.join(), yR, G.townY, top, floor, s.nowMs, shapeKey, lift.join(), G.sunny, snow, s.clear].join('|');
    if (lkey !== landKey) { landKey = lkey; full = true }
    // ---- the voices
    let live = false;
    for (let k = 0; k < 4; k++) {
      const e = (s.env ? s.env[k] : 0) * (s.motion ? 1 : 0.5);
      swell[k] += (e - swell[k]) * (1 - Math.exp(-dt / (e > swell[k] ? 0.06 : 0.4)));
      if (swell[k] < 0.02) swell[k] = 0;
      else live = true;
      if (k === 3 && s.drum > 0.1) live = true;
      G.glow[k] = clamp(swell[k] * 1.35 + (s.tags ? 0.5 : 0), 0, 1)
    }
    const x0 = full ? 0 : Math.max(0, canoeX - G.half - 6), x1 = full ? W : Math.min(W, canoeX + G.half + 6), // and the crowns at its edges
      some = live || wasSwell || s.tags;
    wasSwell = live || !!s.tags;
    if (full || some) {
      for (let k = 0; k < 4; k++) {
        const L = LAYERS[k], C = crest[k], A = base[k], SL = slope[k], Y = line[k], y0 = top + span * L.base;
        if (full) { heights(k, G.off[k], 0, W, s, A, lift[k]); if (k === 3) holdWood(A, y0, G) }
        // how far this voice lifts its ridge. The nearest one must at least clear the trees on the bank
        const cap = !s.motion ? 0 : k < 3 ? (wide ? 19 : 17) * swell[k]
          : Math.max(wide ? 15 : 14, Math.min(29, y0 - A[clamp(canoeX, 0, W - 1)] - (floor - 26))) * swell[k],
          lam = clamp(1.35 * 2 ** ((60 - ((s.midi && s.midi[k]) || 58)) / 30), 1, 2) * (wide ? 32 : 26),
          kick = k === 3 && s.motion ? (s.drum || 0) * 3 : 0;
        for (let x = x0; x < x1; x++) {
          let y = y0 - A[x];
          const u = (x - canoeX) / G.half;
          if (cap + kick > 0.3 && u > -1 && u < 1) {
            const c = Math.cos((Math.PI * u) / 2),
              w = s.wave ? s.wave(k, (x - canoeX) / lam) : Math.sin((2 * Math.PI * (x - canoeX)) / lam - t * 5);
            y -= c * c * (cap * (0.76 + 0.26 * w) + kick)
          }
          Y[x] = y;
          C[x] = Math.round(y);
        }
        for (let x = x0; x < x1; x++) SL[x] = clamp((Y[Math.min(W - 1, x + 3)] - Y[Math.max(0, x - 3)]) / 6, -1, 1);
      }
      for (let k = 0; k < 4; k++) {
        const next = crest[k + 1];
        for (let x = x0; x < x1; x++) limit[k][x] = Math.min(H, yR + 1, next ? next[x] + 1 : H)
      }
      if (full) V.stat.full++; else V.stat.part++;
    }
    if (full) spans.splice(0, 9, [0, W]);
    else if (some) spans.push([x0, x1]);
    for (const [a, b] of spans) paint(a, b, G);
    if (fresh) spans.splice(0, 9, [0, W]);
    for (const [a, b] of spans) for (let y = 0, e = Math.min(H, yR + 1); y < e; y++) {
      for (let i = y * W + a, n = y * W + b; i < n; i++) pic[i] = PAL[ix[i]];
    }
    const fl = clamp(0.35 + 0.65 * (lvl + 0.5), 0.2, 1.4);
    flow += (fl - flow) * (1 - Math.exp(-dt / 0.6));
    drift += dt * flow * (s.still ? 0 : 1);
    paintWater(G); PX.buf.set(pic); alive(G);
  };
  return V;
})();

// ===================================================================================================================
// HUD: everything drawn over the picture. It decides nothing: it is given the state (st), the readings (r) and what to call
// when something is pressed (act), and it names every control for UI.hit().
//   HUD.layout(insets) -> L             where things go, for this window. L.wide: the picture is a landscape one. L.row: the controls
//                                       fit in one row, else they take two
//   HUD.title(L, st, r, act)   HUD.river(L, st, r, act)   HUD.map(L, st, act)   HUD.about(L, st, act)
//   HUD.METERS                          the six readings, in order
// Sizes are in art pixels: 22 of them are at least 44 CSS pixels, the least a thumb needs.
// ===================================================================================================================
const HUD = (() => {
  'use strict';
  const { clamp, lerp, lab, mixLab, fromLab, color: C } = PX, D = RV.D, { hit } = UI;
  const fmt = (x) => Math.round(x).toLocaleString('en-US');
  const BLUE = [C(0.46, 0.14, 258), C(0.58, 0.15, 251), C(0.7, 0.13, 243), C(0.86, 0.07, 232)], DEEP = C(0.4, 0.13, 262);
  const INK = C(0.97, 0.02, 88), OUT = C(0.1, 0.03, 275), SUN = C(0.9, 0.15, 92);
  // the colour of each part, by its id in the engine; the first four are the ridges' own (vista.js)
  const PART = { 1: C(0.88, 0.07, 240), 2: C(0.86, 0.11, 185), 3: C(0.86, 0.13, 85), 4: C(0.8, 0.14, 30), 5: C(0.82, 0.08, 300), 6: C(0.82, 0.06, 225), 7: C(0.86, 0.04, 80), 8: C(0.86, 0.05, 120) };
  const PARTNAME = { 5: 'chords', 6: 'drops', 7: 'drums' };
  const H = { INK, OUT, PART };

  // ---- the panels take their tint from the sky of the hour ------------------------------------------------------------------
  let K = {};
  function skin() {
    const p = VS.pal, t = mixLab(p.top, p.near, 0.6), h = Math.atan2(t[2], t[1]) * 57.3, l = Math.min(0.24, t[0] * 0.55 + 0.05);
    K = { bg: C(l, 0.045, h), a: 0.8, out: OUT, edge: C(0.62, 0.05, h), edge2: C(0.4, 0.05, h), lit: BLUE[3], dim: C(0.82, 0.03, h), faint: C(0.64, 0.04, h), slot: C(l * 0.55, 0.03, h),
      on: C(0.86, 0.05, 230), off: C(0.42, 0.05, h), key: Math.round(h / 4) + ':' + Math.round(l * 50) }; // key: for MP.mini, which keeps its strip
  }
  const panel = (x, y, w, h, a) => PX.panel(x, y, w, h, a ? Object.assign({}, K, { a }) : K);
  const center = (s, x, w, y, c, sh) => PX.text(s, x + ((w - PX.textW(s) + 1) >> 1), y, c, sh), centerSmall = (s, x, w, y, c) => PX.small(s, x + ((w - PX.smallW(s) + 1) >> 1), y, c);
  function blue(x, y, w, h, down) { // the blue key: lit from above, two low ridges along its foot, like the view
    PX.rect(x + 1, y + 2, w - 2, h - 1, OUT); PX.rect(x, y + 3, w, h - 4, OUT); y += down;
    PX.rect(x + 1, y, w - 2, h - 2, BLUE[1]); PX.rect(x, y + 1, w, h - 4, BLUE[1]);
    for (let i = 1; i < w - 1; i++) {
      const far = Math.round(3 + 2.2 * Math.sin((i + 3) / (w / 7)) + 1.2 * Math.sin(i / (w / 15))), near = Math.round(1.5 + 1.8 * Math.sin((i + 14) / (w / 9)));
      PX.rect(x + i, y + h - 2 - far, 1, far, BLUE[0]); if (near > 0) PX.rect(x + i, y + h - 2 - near, 1, near, DEEP);
    }
    PX.rect(x + 2, y, w - 4, 1, BLUE[3]); PX.rect(x + 1, y + 1, w - 2, 1, BLUE[2]);
  }
  function ring(x, y, w, h) { // keyboard focus
    for (const [d, c] of [[2, SUN], [3, OUT]]) { PX.rect(x - d, y - d, w + 2 * d, 1, c); PX.rect(x - d, y + h + d - 1, w + 2 * d, 1, c); PX.rect(x - d, y - d, 1, h + 2 * d, c); PX.rect(x + w + d - 1, y - d, 1, h + 2 * d, c) }
  }
  function key(id, [x, y, w, h], label, act, paint, isBlue) { // one button: its face, what is on it, and its hit area
    const down = hit(id, x, y, w, h, label, act) ? 1 : 0;
    if (isBlue) blue(x, y, w, h, down); else panel(x, y + down, w, h);
    paint(x, y + down, w, h); if (UI.focused(id)) ring(x, y, w, h);
  }

  const wraps = new Map(); // lines of about the same length, so that no word ends up alone
  function wrap(text, w) {
    const k = w + text; if (wraps.has(k)) return wraps.get(k); let lines = PX.wrap(text, w), n = lines.length;
    for (let x = w - 2; n > 1 && x > w / 2; x -= 2) { const l = PX.wrap(text, x); if (l.length > n) break; lines = l }
    if (wraps.size > 60) wraps.clear(); wraps.set(k, lines); return lines;
  }

  // ---- small pictures -------------------------------------------------------------------------------------------------------
  const PLAY = ['w....', 'ww...', 'www..', 'wwww.', 'wwwww', 'wwww.', 'www..', 'ww...', 'w....'], PAUSE = Array(9).fill('www.www'), CROSS = Array.from({ length: 7 }, (_, j) => Array.from({ length: 7 }, (_, i) => (i === j || i === 6 - j ? 'w' : '.')).join(''));
  const FWD = ['w...w...', 'ww..ww..', 'www.www.', 'wwwwwwww', 'www.www.', 'ww..ww..', 'w...w...'], REW = FWD.map((r) => [...r].reverse().join('')), ARROW = ['w..', 'ww.', 'www', 'ww.', 'w..'];
  const FLAG = ['wffffff', 'wffffff', 'wffffff', 'wffffff', 'w......', 'w......', 'w......', 'w......'], DAYS = ['.w...w.', 'wwwwwww', 'w.....w', 'w.w.w.w', 'w.....w', 'w.w.w.w', 'wwwwwww'];
  const ICON = { // 9 x 9
    flow: ['.........', '..ww.....', '.w..w...w', 'w....www.', '..aa.....', '.a..a...a', 'a....aaa.', '.........', '.........'],
    up: ['....w....', '...www...', '..wwwww..', '.ww.w.ww.', '....w....', '....a....', '....a....', '....a....', '.........'], flat: ['.........', '.....w...', '.....ww..', 'aaaawwww.', 'aaaawwwww', 'aaaawwww.', '.....ww..', '.....w...', '.........'],
    rain: ['....w....', '....w....', '...www...', '...www...', '..waaaw..', '..waaaw..', '..waaaw..', '...www...', '.........'], mud: ['.........', '..w...w..', '.www.....', '..w.a....', '...aaa.w.', 'w...a.www', '.......w.', '.a.w.....', '.........'],
    oxygen: ['......ww.', '.....w..w', '.....w..w', '.www..ww.', 'w...w....', 'w.a.w.w..', 'w...w....', '.www.....', '.........'], temp: ['...ww....', '..w..w...', '..w..w.w.', '..w..w...', '..waaw.w.', '..waaw...', '.waaaaw..', '.waaaaw..', '..wwww...'],
  };
  ICON.down = [...ICON.up].reverse();

  // ---- the wordmark: hand-drawn letters, kept in the page as two paths -----------------------------------------------------------
  const cells = (id) => [...document.querySelector(id).getAttribute('d').matchAll(/M(\d+) (\d+)h(\d+)/g)].map((m) => [+m[1], +m[2], +m[3]]), SMALLWORDS = cells('#wm-ht'), BIGWORD = cells('#wm-br');
  function letters(list, x, y, k, foot) { // foot: the colours of its last rows
    for (const [a, b, n] of list) { PX.veil(x + a * k, y + b * k + Math.max(1, k >> 1), n * k, k, OUT, k > 2 ? 0.42 : 0.7); if (k === 1) PX.veil(x + a * k + 1, y + b * k, n * k, k, OUT, 0.35) }
    for (const [a, b, n] of list) PX.rect(x + a * k, y + b * k, n * k, k, foot && b > 5 ? foot[b - 6] : INK);
  }

  // ---- the six readings: how each is written ------------------------------------------------------------------------------------------
  const degF = (c) => Math.round(c * 1.8 + 32) + '°', signed = (p) => (Math.round(p) > 0 ? '+' : '') + Math.round(p) + '%';
  const METERS = H.METERS = [
    { id: 'flow', name: 'Flow', field: 'A', show: fmt, unit: (v) => fmt(v) + ' cfs' }, { id: 'trend', name: 'Trend', field: 'A', show: signed, unit: signed },
    { id: 'rain', name: 'Rain', field: 'rain', show: (v) => (v ? v.toFixed(2).replace(/^0/, '') : '0') + '"', unit: (v) => (v ? v.toFixed(2) + ' inches this hour' : 'no rain this hour') },
    { id: 'mud', name: 'Mud', field: 'tu', show: fmt, unit: (v) => `${fmt(v)} FNU, ${v < 10 ? 'clear' : v < 40 ? 'cloudy' : v < 120 ? 'muddy' : 'very muddy'}` },
    { id: 'oxygen', name: 'Oxygen', short: 'O2', field: 'do', show: (v) => v.toFixed(1), unit: (v) => v.toFixed(1) + ' mg/L' }, { id: 'temp', name: 'Temp', field: 'temp', show: degF, unit: (v) => degF(v) + 'F' },
  ];
  const due = (M, st) => st.waiting || (M.id === 'rain' ? st.read.due : !st.read.held); // still on its way
  // the hour's rain where there is more to say than the figure of the river's own gauge: it is the airport's, there was snow, or too little to
  // measure. Snow is always the airport's. 'and': an hour of snow may have had rain in it as well, and the gauge does not say how much was which
  const fallen = (v, r) => {
    const s = v ? v.toFixed(2) + ' inches' : ''; if (!r.airport) return !r.snow ? null : (s || 'no rain here') + ', snow at the airport';
    return (s ? s + (r.snow ? ' and snow' : '') : r.snow > 1 ? 'snow' : r.snow ? 'a few flakes' : r.trace ? 'a few drops' : 'no rain') + ' at the airport';
  };
  // what is true of a reading where we are, in a few words
  const worth = H.worth = (M, st) => {
    const r = st.read, v = RV.value(M.id, r), since = RV.since(M.field, r.ms);
    if (since) return `first read in ${since}`;
    if (v == null) return due(M, st) ? 'loading' : M.id === 'rain' && r.lost ? 'the rain data did not load' : 'no reading this hour';
    if (M.id === 'trend') return `${signed(v)} ${r.when}`; // (one figure for the meter, its label and the chords: see RV.read)
    if (M.id === 'temp' && st.mean != null) return `${M.unit(v)}, two-week mean ${degF(st.mean)}F`; // (the two weeks pick the scale)
    const s = (M.id === 'rain' && fallen(v, r)) || M.unit(v); return (st.pos.mode === 'now' && !/hour|airport/.test(s) ? nowWord(st.pos.ms) + ' ' : '') + s;
  };

  // ---- layout ------------------------------------------------------------------------------------------------------------------------------
  H.layout = (ins) => {
    const W = PX.VW, HH = PX.VH, u = PX.unit, wide = W > HH * 1.05, pad = (x) => Math.max(4, Math.ceil(x / u));
    const l = pad(ins.l), r = W - pad(ins.r), t = Math.max(4, Math.ceil(ins.t / u) + 1), b = HH - Math.max(2, Math.ceil(ins.b / u)); // (clear of the home bar and of the screen's round corners: opened from a Home Screen there is no browser bar below)
    const row = wide && r - l >= 270; // four keys, NOW among them, and six meters of 22
    const h = !row && HH < 340 ? 22 : 24, by = b - h, my = row ? by : by - 2 - h, k = row ? (r - l > 420 ? 32 : r - l < 300 ? 24 : 28) : 28; // k: a key's width
    const L = { W, H: HH, wide, row, l, r, t, by, my, h, k };
    // how much water there is between the bank and the controls: less in a short window. A meter's card lies beside the
    // canoe when the controls take one row, and else below it, so there the canoe floats higher
    const water = Math.round(row ? clamp(HH * 0.23, 40, 72) : clamp(HH * 0.23, clamp(HH * 0.25, 58, 70), 100)); L.floor = my - water;
    L.canoeY = L.floor + (row ? Math.round(water * 0.5) : clamp(water - 51, 8, 30)); L.canoeX = Math.round(W * (wide ? 0.62 : 0.6)); L.top = t + (wide ? 8 : 30);
    return L;
  };

  // ---- pieces of the two playing screens ----------------------------------------------------------------------------------------------------------
  const playKey = (L, st, act) => { const on = st.playing && !HTB_PLAYER.state.blocked; key('play', [L.l, L.by, L.k, L.h], on ? 'Pause' : 'Play', act.toggle, (x, y, w, h) => PX.sprite(on ? PAUSE : PLAY, x + ((w - 6) >> 1), y + ((h - 10) >> 1), { w: INK }), true) };
  const timeKey = (id, box, label, act, art, word, isBlue) => key(id, box, label, act, (x, y, w, h) => { PX.sprite(art, x + ((w - 8) >> 1), y + (h > 22 ? 5 : 4), { w: INK }); centerSmall(word, x, w, y + h - 5, INK) }, isBlue);
  const corner = (L, id, label, act, paint, under = 0) => { // the small key in the top corner, or one under it; a thumb gets more than it sees
    const down = hit(id, L.r - 20, L.t - 4 + under, 24, 24, label, act) ? 1 : 0, x = L.r - 15, y = L.t + under + down; panel(x, y, 15, 15); paint(x, y); if (UI.focused(id)) ring(x, y, 15, 15);
  };
  const PET = { cat: ['w.......w', 'ww.....ww', 'wwwwwwwww', 'wwwwwwwww', 'ww.www.ww', 'wwwwwwwww', '.www.www.', '..wwwww..'], dog: ['..aww....', '.aawwww..', 'aaaww.ww.', 'aaawwwwwa', 'aa.wwwwww', 'aa.wwww..', '...www...', '...www...'] };
  // The rare visitors, each in its place under the two keys in the corner: an outline until it has been found, then its picture
  const MET = {
    siren: ['...ooooo...', '..ohhHHho..', '.ohHffffHo.', '.ohfffffHo.', '.ohfefefHo.', '.ohfffffHo.', '.ohHfmfHho.', '.ohHHfHHho.', 'ohHdddddHho', 'ohdddDddDho', 'ohdDddDddho'],
    lights: ['...........', '.....oo....', '....oWWo...', '....oWWo...', '.oo..oo....', 'oWWo....oo.', 'oWWo...oWWo', '.oo....oWWo', '........oo.', '...kkkk....', 'kkkkkkkkkkk'],
    boojum: ['..g.ggg.g..', '.ggGGGGGgg.', '.gGGGGGGGg.', 'ggGfffffGgg', 'gGGfefefGGg', 'gGGfffffGGg', 'ggGgfmfgGgg', '.gGGgggGGg.', 'gGGGGgGGGGg', 'GGgGGGGGgGG', 'GgGGgGgGGgG'],
    hellbender: ['...bbbb....', '..bebbeb...', '..bbbbbb...', 'b..bllb..b.', '.bbbllbbb..', '...bldb....', '...blbb....', '.bbbdlbbb..', 'b..bllb..b.', '....bllb.bb', '.....bbbbb.'],
  };
  const TINT = { siren: { o: C(0.27, 0.04, 115), h: C(0.42, 0.06, 105), H: C(0.56, 0.07, 120), f: C(0.87, 0.045, 62), e: OUT, m: C(0.55, 0.13, 25), d: C(0.88, 0.03, 215), D: C(0.7, 0.05, 235) }, lights: { o: C(0.72, 0.14, 65), W: C(0.96, 0.08, 95), k: C(0.4, 0.05, 265) },
    boojum: { g: C(0.44, 0.03, 60), G: C(0.62, 0.035, 65), f: C(0.8, 0.07, 60), e: OUT, m: C(0.45, 0.08, 30) }, hellbender: { b: C(0.52, 0.09, 58), l: C(0.74, 0.1, 75), d: C(0.36, 0.06, 50), e: OUT } };
  const LINE = { // (rough on purpose: enough to see that there are four different ones)
    siren: ['...xxxxx...', '..x.....x..', '.x..xxx..x.', '.x.x...x.x.', '.x.x...x.x.', '.x.x...x.x.', '.x..xxx..x.', '.x.......x.', 'x..xx.xx..x', 'x.x.....x.x', 'x.x.....x.x'],
    lights: ['...........', '....xx.....', '...x..x....', '...x..x....', '....xx.....', '.xx....xx..', 'x..x..x..x.', 'x..x..x..x.', '.xx....xx..', '...........', '...........'],
    boojum: ['....xxx....', '...x...x...', '...x...x...', '.xx.....xx.', 'x.........x', 'x.x.....x.x', 'x.x.....x.x', 'xxx.....xxx', '..x..x..x..', '..x.x.x.x..', '..xxx.xxx..'],
    hellbender: ['...xxxx....', '..x....x...', '..x....x...', 'x..x..x..x.', '.xxx..xxx..', '...x..x....', '...x..x....', '.xxx..xxx..', 'x..x...x.x.', '....x...xx.', '.....xxxx..'],
  };
  const WHO = Object.keys(MET), SLOT = 15, STEP = 22; // (a thumb's 44 px)
  const metAt = (L) => (L.t + 48 + WHO.length * STEP < L.my ? { x: L.r - SLOT, y: L.t + 48, dx: 0, dy: STEP } : { x: L.r - 16 - WHO.length * STEP, y: L.t, dx: STEP, dy: 0 }); // in a low window beside the keys
  const metBox = (L) => { const p = metAt(L), n = WHO.length - 1; return [p.x, p.y, SLOT + n * p.dx, SLOT + n * p.dy] };
  function places(L, st, act) {
    const p = metAt(L);
    WHO.forEach((who, i) => {
      const met = st.met[who], x = p.x + i * p.dx, y1 = p.y + i * p.dy, since = st.fresh && st.fresh.who === who ? st.t - st.fresh.t : 9, bell = st.party ? st.party.a - (st.party.rang[i] ?? 2.4 + 0.625 * i) : -1, lit = (since < 4 && (act.calm || since % 0.5 < 0.3)) || (bell > 0 && bell < 1.6) || (!!st.party && act.calm); // (all four found: one after the other, on the notes of calls.js)
      const down = hit('met-' + who, x - (p.dx ? 4 : 5), y1 - (p.dx ? 4 : 3), p.dx || 24, p.dy || 24, act.metLabel(who, i), () => act.met(who)) ? 1 : 0, y = y1 + down; panel(x, y, SLOT, SLOT);
      if (met) { PX.rect(x + 2, y + 2, SLOT - 4, SLOT - 4, BLUE[lit ? 1 : 0]); PX.sprite(MET[who], x + 2, y + 2, TINT[who]) } else PX.sprite(LINE[who], x + 2, y + 2, { x: K.faint });
      if (lit || UI.focused('met-' + who)) ring(x, y1, SLOT, SLOT);
    });
  }
  const lamp = (x, y, id, st) => PX.rect(x, y, 4, 4, PX.mix(PX.mix(K.slot, PART[id], 0.35), PART[id], clamp(st.voice.all[id] * 1.4, 0, 1)));
  const dots = (st) => '. . .'.slice(0, 1 + 2 * (Math.floor(st.t * 3) % 3));

  function meter(M, x, L, w, st, r, act) {
    const on = st.sel === M.id, y = L.my, h = L.h, up = h < 24 ? 1 : 0, since = RV.since(M.field, r.ms), live = r.demo && r.demo.metric === M.id, v = live ? r.demo.value : RV.value(M.id, r), none = v == null, f = none ? null : RV.fill(M.id, r, st.pos), roomy = w >= 44;
    const down = hit('m-' + M.id, x, y, w, h, `${M.name}: ${worth(M, st)}. Hear what it does`, () => act.demo(M.id), { on }) ? 1 : 0;
    if (on || down) PX.rect(x + 1, y + 2, w - 2, h - 4, BLUE[0]);
    const quiet = !!since && !live, ink = quiet ? K.faint : on ? INK : K.dim, tx = roomy ? x + 15 : x, tw = roomy ? w - 18 : w, room = roomy ? tw : tw - 3, name = PX.smallW(M.name) <= room ? M.name : M.short || M.name.slice(0, 3);
    const line = (s, yy, c, big) => { const W = big ? PX.textW(s) : PX.smallW(s), at = roomy ? tx : tx + ((tw - W + 1) >> 1); if (big) PX.text(s, at, yy, c); else PX.small(s, at, yy, c) };
    if (roomy) PX.sprite(ICON[M.id === 'trend' ? (live ? (v > 2 ? 'up' : v < -2 ? 'down' : 'flat') : { rise: 'up', fall: 'down', flat: 'flat' }[r.way]) : M.id], x + 3, y + 5, quiet || none ? { w: K.faint, a: K.off } : { w: ink, a: BLUE[on ? 3 : 2] });
    line(name, y + 8 - up, ink);
    if (quiet) { if (PX.smallW('since ' + since) <= room) line('since ' + since, y + 17, K.faint); else { line('since', y + 14, K.faint); line(String(since), y + 21 - up, K.faint) } }
    else if (none) line(due(M, st) ? dots(st) : 'no data', y + 17, K.faint);
    else {
      const s = M.show(v), big = PX.textW(s) <= (roomy ? tw : tw - 5), small = PX.smallW(s) <= room; line(big || small ? s : Math.round(v / 1000) + 'k', y + (big || !small ? 17 : 16) - up, INK, big || !small); // (the bar must clear the tail of a comma)
      const bx = x + 4, bw = w - 8, by = y + h - 5 + up, at = Math.round(clamp(f, 0, 1) * (bw - 1)); PX.rect(bx, by, bw, 2, K.slot);
      if (M.id === 'flow' || M.id === 'trend') { const mid = bw >> 1; PX.rect(bx + Math.min(mid, at), by, Math.abs(at - mid) + 1, 2, BLUE[on ? 3 : 2]); PX.rect(bx + mid, by - 1, 1, 4, K.dim) } else if (at > 0) PX.rect(bx, by, at, 2, BLUE[on ? 3 : 2]);
      if (live) PX.rect(bx + at - 1, by - 2, 3, 5, SUN);
    }
    if (UI.focused('m-' + M.id)) ring(x + 1, y + 1, w - 2, h - 2);
  }

  // a box of words above the controls: a meter's sentence, or something the page has to say
  function box(L, st, text, small, extra) {
    const w = L.row ? Math.min(210, L.canoeX - 30 - L.l) : L.r - L.l, lines = wrap(text, w - 16), under = !small ? [] : PX.smallW(small) <= w - 16 ? [small] : small.split(', ');
    const h = lines.length * 10 + under.length * 8 + (small ? 2 : 0) + 8, x = L.l, y = L.my - 5 - h; let end = 0; st.boxAt = [x, y, w, h];
    panel(x, y, w, h, 0.9); lines.forEach((s, i) => PX.text(s, x + 8, y + 12 + i * 10, INK)); under.forEach((s, i) => { end = PX.small(s, x + 8, y + h - 6 - 8 * (under.length - 1 - i), K.dim) }); if (extra) extra(x + w - 8, y + h - 6, end);
  }
  function card(L, st, r) {
    const M = METERS.find((m) => m.id === st.sel), parts = ((r.demo && r.demo.parts) || HTB_ENGINE.metrics[M.id].parts).filter((id) => PARTNAME[id]);
    box(L, st, HTB_ENGINE.metrics[M.id].line, worth(M, st), (right, y, end) => { // the parts that are not ridges get a lamp here
      for (const id of parts.reverse()) { const w = PX.smallW(PARTNAME[id]) + 6; if (right - w < end + 6) return; right -= w; lamp(right, y - 5, id, st); PX.small(PARTNAME[id], right + 6, y, PART[id]); right -= 6 }
    });
  }
  // The names on the ridges: each where most of its ridge's face shows, none on top of another, none where its ridge is hidden behind the
  // next. The ridges rise and fall with the river, so a name that has lost its place looks for a new one. sign, card: the rectangles
  // of the date and of the words below, if there are any
  function names(L, st, sign, card, met) {
    const T = (st.tags = st.tags || []), C = VS.crest, end = PX.W - 1, street = VS.townTop(0, 0), over = (o, x, w, y) => x < o.x + o.w + 3 && o.x < x + w + 3 && Math.abs(o.y - y) < 13;
    const under = (r, x, w, y) => r && x < r[0] + r[2] + 2 && x + w > r[0] - 2 && y < r[1] + r[3] + 5 && y + 10 > r[1];
    const topOf = (i, x, w) => {
      const y = Math.min(C[i][x + 6], C[i][Math.min(end, x + w - 4)], VS.yR - 16) + 7; if (i !== 2) return y;
      const roof = VS.townTop(x - 2, x + w + 2); let low = 0, next = roof < street ? roof : 1e4; for (let k = x; k < Math.min(end, x + w); k++) { low = Math.max(low, C[2][k]); next = Math.min(next, C[3][k]) } return Math.max(y, Math.min(low + 4, next - 11)); // (Asheville's stands under the part that sounds: clear of its line, of the roofs and of the next ridge, where there is room)
    };
    const worthOf = (i, x, w) => { // how good a place is; -99: none at all
      const y = topOf(i, x, w), face = i < 3 ? Math.min(C[i + 1][x], C[i + 1][Math.min(end, x + (w >> 1))], C[i + 1][Math.min(end, x + w)]) + 7 - y : VS.yR + 7 - y;
      const boat = VS.yR + L.canoeY - L.floor - 23; // (the paddler's hat)
      if (face < 5 || under(card, x, w, y) || under(met, x, w, y) || (y + 10 > boat && over({ x: L.canoeX - 22, w: 44, y }, x, w, y)) || T.some((o, k) => o && k !== i && o.v > -99 && over(o, x, w, y))) return -99;
      const off = Math.abs(x + w / 2 - L.canoeX), roof = VS.townTop(x - 2, x + w + 2), town = i < 3 && y + 10 > roof; // (the town stands before Asheville's ridge: there the name would be the town's)
      return Math.min(26, face) - off / (i === 2 ? 5 : 10) - (i < 2 && off < 34 + w / 2 ? 8 : 0) - (x > L.W * 0.6 && i !== 2 ? 6 : 0) - (!town ? 0 : i < 2 ? 9 : roof < street ? 40 : 0); // near the part that sounds, but there one ridge hides another. Right of it is the mist. Not on the town
    };
    for (const i of [2, 3, 1, 0]) {
      const since = RV.since(RV.KEYS[i], st.pos.ms), s = RV.NAME[RV.KEYS[i]] + (since ? ` since ${since}` : ''), w = PX.smallW(s) + 6; let g = T[i]; // (a gauge that was not there yet says so)
      if (!g || g.w !== w || (st.t - g.t > 1 && worthOf(i, g.x, w) === -99)) {
        g = T[i] = { x: 0, y: 0, w, v: -99, t: st.t };
        for (let x = L.l + 2; x < L.r - w; x += 4) { const v = worthOf(i, x, w); if (v > g.v) { g.v = v; g.x = x; g.y = topOf(i, x, w) } }
      } else g.y += clamp(topOf(i, g.x, w) - g.y, i === 2 && !st.moving ? -0.05 : -1, 1); // it follows its ridge slowly, and Asheville's does not jump with every note
      if (g.v === -99) continue; const y = Math.round(g.y);
      if (under(sign, g.x, w, y) || under(card, g.x, w, y)) continue;
      PX.veil(g.x, y, w, 9, OUT, 0.72); PX.rect(g.x, y, 1, 9, PART[i + 1]); PX.small(s, g.x + 4, y + 7, PART[i + 1]);
    }
  }
  function sign(L, x, y, a, b, more, c) { // a date on a post, over the canoe, and under it perhaps a landmark. -> its rectangle
    const w = Math.max(PX.textW(a) + (more ? 12 : 0), PX.smallW(b), c ? PX.smallW(c) : 0) + 14, h = c ? 36 : 26, X = clamp(Math.round(x - w / 2), L.l, L.r - w), Y = y - h; panel(X, Y, w, h, 1);
    const ax = X + ((w - PX.textW(a) - (more ? 12 : 0) + 1) >> 1); PX.text(a, ax, Y + 12, INK); if (more) PX.sprite(DAYS, ax + PX.textW(a) + 5, Y + 5, { w: BLUE[3] });
    centerSmall(b, X, w, Y + 21, K.dim); if (c) centerSmall(c, X, w, Y + 31, BLUE[3]); for (let i = 0; i < 4; i++) PX.rect(x - 3 + i, y + i, 7 - 2 * i, 1, i ? K.bg : K.edge2);
    return [X, Y, w, h];
  }

  // ---- the river ---------------------------------------------------------------------------------------------------------------------------------
  // A copy that cannot reach USGS has a latest reading, and no now. ms: the reading meant, which is the one being played wherever the word
  // stands beside it (a fresh one may be here, and not be heard yet); without it, the newest, where NOW leads
  const nowWord = H.nowWord = (ms = HTB_RIVER.asOf) => (Date.now() - ms > 5 * RV.H ? 'latest' : 'now');
  const backTo = () => (nowWord() === 'now' ? 'Back to now' : 'Back to the latest reading');
  H.river = (L, st, r, act) => {
    skin(); const { pos } = st, past = pos.mode === 'past', W = L.k, date = RV.date(pos.ms), time = RV.clock(pos.ms, !past);
    letters(SMALLWORDS, L.l, L.t, 1); letters(BIGWORD, L.l, L.t + 11, 2);
    corner(L, 'about', 'About', act.about, (x, y) => PX.text('?', x + 6, y + 11, INK));
    const other = st.pet === 'cat' ? 'dog' : 'cat'; corner(L, 'pet', `Put the ${other} in the canoe`, act.pet, (x, y) => PX.sprite(PET[other], x + 3, y + 3, { w: INK, a: BLUE[3] }), 24); // it shows who would come aboard
    places(L, st, act);
    if (act.allMet() && st.playing && !st.sel) { const x = L.canoeX - 26, y = VS.yR + L.canoeY - L.floor - 19; hit('her', x, y, 28, 24, 'Wave to her', act.wave); if (UI.focused('her') && !st.party) ring(x + 3, y + 2, 20, 20) }
    playKey(L, st, act); let x = L.l + W + 2;
    timeKey('past', [x, L.by, W, L.h], 'Past: open the river of years', () => act.openMap('past'), REW, 'past'); x += W + 2;
    if (past) { timeKey('now', [x, L.by, W, L.h], backTo(), act.now, FWD, nowWord(), true); x += W + 2 }
    const w = L.row ? clamp(L.r - x - 6 * 27 - 4, 54, past ? 112 : 114 + W) : L.r - x;
    key('place', [x, L.by, w, L.h], `${past ? '' : nowWord(pos.ms) + ', '}${date}, ${time}. Open the river of years`, () => act.openMap('place'), (x, y, w, h) => {
      const word = past ? date : nowWord(pos.ms), today = `${RV.cal(pos.ms).mon} ${RV.cal(pos.ms).d}, `, small = st.waiting ? dots(st) : past ? time : today + (PX.smallW(today + time) < w - 8 ? time : RV.clock(pos.ms)), one = 10 + PX.textW(past ? 'Aug 28, 2008' : word) + (past ? 0 : 8) + 5 + PX.smallW(past ? '12 am' : small) <= w; let tx = x + 5; // (measured with the longest date, so that the strip does not come and go)
      st.little = one && [x + 5, w - 10]; // a finger can move along the strip too
     
      if (!past) { const lit = act.calm || !st.playing || st.t % 2.5 < 1.7; PX.rect(tx, y + 5, 4, 4, lit ? BLUE[2] : BLUE[0]); if (lit) PX.set(tx, y + 5, BLUE[3]); tx += 8 }
      const end = PX.textW(word) > w - 8 ? PX.small(word, tx, y + 10, INK) : PX.text(word, tx, y + 11, past ? INK : BLUE[3]); PX.small(small, one ? end + 5 : x + 5, one ? y + 10 : y + h - 5, K.dim);
      if (one) { const at = MP.mini(x + 5, y + 14, w - 10, h > 22 ? 7 : 5, pos.ms, K); PX.rect(at - 1, y + 13, 3, h - 15, BLUE[3]) } // where that is in the whole record
    });
    const x0 = L.row ? x + w + 4 : L.l, all = L.r - x0, cw = Math.min(58, Math.floor(all / 6)), first = L.r - cw * 6; panel(first, L.my, cw * 6, L.h);
    METERS.forEach((M, i) => { const mx = first + i * cw; if (i) PX.rect(mx, L.my + 3, 1, L.h - 6, K.edge2); meter(M, mx, L, cw, st, r, act) });
    const up = st.moving && sign(L, L.canoeX, VS.yR - (L.wide ? 5 : 1), date, RV.clock(pos.ms)), words = st.boxAt; st.boxAt = null; // (where the words were a frame ago)
    if (st.named) names(L, st, up, words, metBox(L)); else st.tags = null;
    if (st.sel) card(L, st, r); else if (st.msg) box(L, st, st.msg.text);
  };

  // ---- the river of years ----------------------------------------------------------------------------------------------------------------------------------
  const closeKey = (L, act) => corner(L, 'close', 'Close the map, back to what was playing', act.closeMap, (x, y) => PX.sprite(CROSS, x + 4, y + 4, { w: INK }));
  function noYears(L, st, act) { // the archive is still on its way, or did not come: say so, and offer only what works
    const s = st.noYears ? 'The years did not load. Trying again.' : 'Loading the years.', lines = wrap(s, L.r - L.l - 30), w = Math.max(...lines.map((x) => PX.textW(x))) + 20, x = (L.W - w) >> 1, y = Math.round(L.H * 0.4);
    st.strip = null; panel(x, y, w, lines.length * 10 + 12, 0.9); lines.forEach((t, i) => center(t, x, w, y + 14 + i * 10, INK));
    closeKey(L, act); playKey(L, st, act); key('go', [L.l + L.k + 2, L.by, L.r - L.l - L.k - 2, L.h], 'Back to the river', act.enter, (x, y, w, h) => center('back to the river', x, w, y + (h >> 1) + 3, INK, BLUE[0]), true);
  }
  H.map = (L, st, act) => {
    skin(); if (!RV.ov) return noYears(L, st, act);
    // the hour that plays, or the day under the finger, which is now only where letting go would lead there
    const ms = st.moving ? st.mapMs : st.pos.ms, atNow = st.moving ? act.isNow(ms) : st.pos.mode === 'now', m = act.landmark(ms), day = RV.date(ms), word = nowWord(st.moving ? undefined : ms);
    const flow = st.moving ? RV.daily(ms) : st.read.q.A, water = flow > 0 ? fmt(flow) + ' cfs' : 'no readings', sub = st.waiting ? dots(st) : st.moving ? water : `${RV.clock(ms, atNow)}  ${water}`;
    const [cx, cy] = MP.at, at = sign(L, cx, cy - 9, atNow ? word : day, sub, true, m && m.label); st.signAt = at; const iso = (t) => { const c = RV.cal(t); return `${c.y}-${String(c.mo + 1).padStart(2, '0')}-${String(c.d).padStart(2, '0')}` };
    if (st.playing && !st.moving && !act.calm && !st.waiting) for (const k of [0, 1]) { // rings on the water, one to a beat: this day is the one you hear
      const u = (((st.pos.cycle * 2 + k * 0.5) % 1) + 1) % 1, R = 9 + 12 * u; for (let a = 0; a < 44; a++) { const X = cx + R * Math.cos((a * Math.PI) / 22), Y = cy + 0.5 * R * Math.sin((a * Math.PI) / 22); if (a % 3 && Y > at[1] + at[3]) PX.veil(X, Y, 1, 1, INK, 0.75 * (1 - u)) }
    }
    hit('date', at[0], at[1] - 1, at[2], at[3], `${day}. Pick a date`, act.pick, { date: { min: iso(RV.first + D), max: iso(RV.now), value: iso(ms) } }); if (UI.focused('date')) ring(...at);
    hit('canoe', cx - 14, cy - 8, 28, 22, 'See this day', act.enter); if (UI.focused('canoe')) ring(cx - 8, cy - 5, 16, 10);
    closeKey(L, act);
    if (!st.everMoved) PX.text('Drag to go back', L.l, L.t + 11, INK, OUT);
    playKey(L, st, act);
    // the strip of the whole record between two landmark keys, then the key that goes there
    const hop = 28, gow = L.W < 330 ? 64 : 84, go = atNow ? (word === 'now' ? 'see it now' : 'see the latest') : 'see this day', x0 = L.row ? L.l + L.k + 2 : L.l, x1 = L.row ? L.r - L.k - 2 - gow - 2 : L.r; // on a phone the strip has the upper row
    const hopKey = (id, x, dir, label) => key(id, [x, L.my, hop, L.h], label, () => act.hop(dir), (x, y, w, h) => { PX.sprite(ARROW, x + (dir < 0 ? 6 : 19), y + ((h - 5) >> 1), { w: INK }, dir < 0); PX.sprite(FLAG, x + (dir < 0 ? 13 : 8), y + ((h - 8) >> 1), { w: INK, f: BLUE[2] }) });
    hopKey('prev', x0, -1, 'Previous landmark'); hopKey('next', x1 - hop, 1, 'Next landmark');
    const sx = x0 + hop + 2, sw = x1 - hop - 2 - sx, mx = sx + 5, mw = sw - 10; panel(sx, L.my, sw, L.h); st.strip = [mx, L.my, mw, L.h];
    const now = MP.mini(mx, L.my + 3, mw, L.h - 13, ms, K); PX.rect(now - 1, L.my + 2, 3, L.h - 11, BLUE[3]);
    for (let y = 1990; y < 2030; y += mw > 80 ? 10 : 20) { const x = Math.round(mx + MP.miniX(Date.UTC(y, 0, 1), mw)); PX.rect(x, L.my + L.h - 9, 1, 2, K.faint); PX.small(String(y), clamp(x - 7, mx, mx + mw - 15), L.my + L.h - 2, K.dim) }
    const gx = L.row ? x1 + 2 : L.l + L.k + 2, gw = atNow ? L.r - gx : L.r - L.k - 2 - gx;
    key('go', [gx, L.by, gw, L.h], atNow ? (word === 'now' ? 'See the river now' : 'See the latest reading') : `See ${day}`, act.enter, (x, y, w, h) => center(go, x, w, y + (h >> 1) + 3, INK, BLUE[0]), true);
    if (!atNow) timeKey('now', [L.r - L.k, L.by, L.k, L.h], backTo(), act.now, FWD, nowWord());
    if (st.msg) box(L, st, st.msg.text);
  };

  // ---- the title: lettering as large as the width allows, about a tenth of the way down, and never on the town ----------------------------------------------
  function wordmark(L) { // k: art pixels to a pixel of the big word; 2 is the last resort
    const ideal = Math.round(L.H * (L.wide ? 0.09 : 0.1)), least = Math.round(L.H * 0.07); let k = L.wide ? clamp(Math.floor((L.H * 0.21) / 9 / 2) * 2, 4, 6) : Math.max(4, Math.floor((L.W - 18) / 29 / 2) * 2);
    for (;; k -= 2) {
      const w = 29 * k, h = 14.5 * k, x = (L.W - w) >> 1, y = Math.min(ideal, VS.townTop(x, x + w) - 5 - h);
      if (y >= (k > 4 ? least : 2) || k <= 2) return { k, x, y: Math.max(2, y), w, h };
    }
  }
  H.title = (L, st, r, act) => {
    skin(); const { k, x, y, w, h } = wordmark(L), foot = [0.1, 0.3, 0.52].map((a) => PX.mix(INK, fromLab(mixLab(VS.pal.hor, VS.pal.lit, 0.4)), a));
    letters(SMALLWORDS, x, y, k / 2); letters(BIGWORD, x, y + 5.5 * k, k, foot); st.word = [x, y, w, h];
    // one line, or two where it does not fit or the reading is an old one
    const ms = HTB_RIVER.asOf, flow = r.q.A ? `${fmt(r.q.A)} cfs` : 'no reading', time = RV.clock(ms, true), old = nowWord() !== 'now', c = RV.cal(ms), one = `Asheville, ${c.mon} ${c.d}, ${time}: ${flow}`;
    const lines = old ? [`French Broad at Asheville: ${flow}`, `Last reading ${RV.date(ms)}, ${time}`] : PX.textW(one) < L.W - 10 ? [one] : [`Asheville: ${flow}`, `${c.mon} ${c.d}, ${time}`];
    const bw = 140, bh = 38, bx = (L.W - bw) >> 1, by = L.wide ? L.H - Math.round(clamp(L.H * 0.31, 66, 94)) : Math.round(L.H * 0.7), word = 'press start', tw = PX.textW(word, 2), tx = bx + ((bw - tw - 16) >> 1), lit = act.calm || st.t % 1.6 < 1.05;
    const down = UI.hit('start', 0, 0, L.W, L.H, `Hear the Broad. Start. ${lines.join(', ')}`, act.start) ? 1 : 0; // (a tap anywhere will do)
    blue(bx, by, bw, bh, down); PX.sprite(PLAY, tx, by + 13 + down, { w: lit ? INK : BLUE[2] }); PX.text(word, tx + 16, by + 23 + down, lit ? INK : BLUE[3], BLUE[0], 2); if (UI.focused('start')) ring(bx, by, bw, bh);
    const lw = Math.max(...lines.map((s) => PX.textW(s))), ly = by + bh + (L.wide ? 14 : 18);
    lines.forEach((s, i) => center(s, 0, L.W, ly + i * 11, INK, OUT)); st.quiet = [((L.W - lw) >> 1) - 6, ly - 10, lw + 12, lines.length * 11 + 6]; // the water stays calm under words
  };

  // ---- about -------------------------------------------------------------------------------------------------------------------------------------------------------
  const VOICES = [[1, 'Rosman', 'whistle'], [2, 'Fletcher', 'lead synth'], [3, 'Asheville', 'bass, chords'], [4, 'Marshall', 'reed, arpeggio']];
  H.about = (L, st, act) => {
    PX.veil(0, 0, PX.W, PX.H, (H.VEIL = OUT), 0.5); UI.dialog('About');
    // Both agencies correct new readings later. A copy that never reached USGS says where its own end
    const data = 'Data: USGS river gauges and NOAA weather at the airport, hourly' + (HTB_RIVER.checked ? ' since 1985. New readings may still be corrected.' : `, 1985 to ${RV.date(HTB_RIVER.asOf)}. The newest may be corrected.`);
    const words = ['Four gauges, four voices.', 'Now plays the latest reading, with tunes from the last four days. In the past, one bar is one hour and a day lasts a minute. Tap a meter to hear what it does.', data];
    const tight = L.H < 210, w = Math.min(L.r - L.l, tight ? 250 : 212), tw = w - 20, texts = words.map((s) => wrap(s, tw)), lh = tight ? 9 : 10, gap = tight ? 3 : 6, link = 22, row = w >= 232, links = row ? link : 2 * link; // (a low, wide window has all four links in one row)
    const h = 8 + texts.reduce((n, t) => n + t.length * lh + gap, 0) + 4 * (lh + 1) + gap + links + 2, x = (L.W - w) >> 1, y = Math.max(3, (L.H - h) >> 1); let yy = y + 14;
    UI.hit('about-off', 0, 0, L.W, L.H, 'Close', act.about, { mute: true }); // a tap beside the box closes it, and presses nothing else
    UI.hit('about-text', x, y, w, h, '', null, { text: [words[0], ...VOICES.map(([, name, what]) => `${name}: ${what}.`), words[1], words[2]] });
    panel(x, y, w, h, 0.97); const say = (t) => { for (const s of t) { PX.text(s, x + 10, yy, INK); yy += lh } yy += gap };
    say(texts[0]); for (const [id, name, what] of VOICES) { lamp(x + 10, yy - 5, id, st); PX.text(what, PX.text(name, x + 19, yy, PART[id]) + 6, yy, K.dim); yy += lh + 1 } yy += gap; say(texts[1]); say(texts[2]);
    const linkTo = (id, lx, s, label, href, act) => { const end = PX.text(s, lx, yy + 6, BLUE[3]); PX.rect(lx, yy + 7, end - lx, 1, BLUE[2]); UI.hit(id, lx - 4, yy - 8, end - lx + 8, link, label + ', opens a new tab', act, { href }); if (UI.focused(id)) ring(lx - 1, yy - 3, end - lx + 2, 11); return end };
    const last = x + w - 10 - PX.textW('USGS'), noaa = () => linkTo('l-noaa', row ? last - 11 - PX.textW('NOAA') : last, 'NOAA', 'NOAA, the weather record of Asheville Regional Airport', 'https://www.ncei.noaa.gov/cdo-web/datasets/GHCND/stations/GHCND:USW00003812/detail');
    let lx = linkTo('l-how', x + 10, 'How the music is made', 'How the music is made', window.HTB_HOW || 'how.html', act.hush) + 9; if (!row) { noaa(); lx = x + 10; yy += link } // that page plays too: the river stops for it
    const end = linkTo('l-strudel', lx, row ? 'Strudel, AGPL-3.0' : 'Synths: Strudel, AGPL-3.0', 'Synths: Strudel, licence AGPL-3.0', 'https://codeberg.org/uzu/strudel'); if (row) noaa(); linkTo('l-usgs', Math.max(end + 12, last), 'USGS', 'USGS, the gauge at Asheville', 'https://waterdata.usgs.gov/monitoring-location/USGS-03451500/');
    const down = UI.hit('about-close', x + w - 23, y - 1, 24, 24, 'Close', act.about) ? 1 : 0; PX.sprite(CROSS, x + w - 14, y + 7 + down, { w: INK }); if (UI.focused('about-close')) ring(x + w - 15, y + 6, 9, 9);
  };
  return H;
})();

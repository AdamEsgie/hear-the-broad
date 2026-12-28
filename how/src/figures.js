// ===================================================================================================================
// FIGURES: every picture on the page, drawn from HOW_DATA (tools/bake.mjs: the real engine on the example week) on the game's pixel grid.
//   HOW_FIGURES.mount()                finds every [data-board] and draws it. A board follows the width of its box
//   HOW_FIGURES.show(figure, view)     which version a figure stands at when nothing plays
//   HOW_FIGURES.live(pos)              pos: HOW_SOUND.position() or null. Redraws only the boards it touches, and only when a pixel moves
// A painter is { height(W), draw(b, at, view) }: at is the sixteenth being heard (null: this board is not playing). Sizes are art pixels.
// Words inside the pictures come from HOW_WORDS, so that no copy lives here.
// ===================================================================================================================
const HOW_FIGURES = (() => {
  'use strict';
  const D = HOW_DATA, WORDS = HOW_WORDS, C = PX.color, { clamp, mix } = PX;
  const PANEL = C(0.235, 0.045, 258), SLOT = C(0.15, 0.035, 262), GRID = C(0.31, 0.045, 258), RULE = C(0.42, 0.05, 258), DIM = C(0.82, 0.03, 258), FAINT = C(0.68, 0.04, 258), INK = C(0.97, 0.02, 88), SUN = C(0.9, 0.15, 92), OUT = C(0.1, 0.03, 275);
  const BLUE = [C(0.46, 0.14, 258), C(0.58, 0.15, 251), C(0.7, 0.13, 243), C(0.86, 0.07, 232)], DEEP = C(0.33, 0.09, 258), MUD = C(0.6, 0.09, 65);
  const PART = { R: C(0.88, 0.07, 240), F: C(0.86, 0.11, 185), A: C(0.86, 0.13, 85), M: C(0.8, 0.14, 30), chords: C(0.82, 0.08, 300), arp: C(0.8, 0.09, 330), drums: C(0.86, 0.04, 80), pedal: C(0.72, 0.14, 62), drops: C(0.82, 0.09, 225) };
  PART.bass = PART.A; PART.tune = PART[D.gauge]; PART.second = PART.M;
  const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const stepOf = (m) => { const k = m - 62, o = Math.floor(k / 12), i = MAJOR.findIndex((x) => x >= k - 12 * o); return 7 * o + (i < 0 ? 7 : i) - (MAJOR[i] === k - 12 * o ? 0 : 0.5) }; // steps of D major above the lowest D
  const hourName = (h) => (h % 24 === 0 ? '12 am' : h === 12 ? 'noon' : (h % 12 || 12) + (h % 24 < 12 ? ' am' : ' pm'));
  const num = (x) => Math.round(x).toLocaleString('en-US'), on = (n, at) => at != null && at >= n[0] && at < n[0] + Math.max(n[1], 0.8);
  const dimmed = (c, ground = PANEL) => mix(c, ground, 0.66);
  const small = PX.small, smallW = PX.smallW, text = PX.text, textW = PX.textW, rect = PX.rect, set = PX.set;

  // ---- small things to draw with ---------------------------------------------------------------------------------------
  function note(x0, x1, y, c, hot) { // one held note: a bar three pixels high, lit from above; the one being heard is taller and white
    const w = Math.max(2, x1 - x0); if (hot) { rect(x0 - 1, y - 2, w + 2, 6, OUT); rect(x0, y - 1, w, 4, INK); return }
    rect(x0, y, w, 3, c); rect(x0, y + 2, w, 1, mix(c, OUT, 0.45)); rect(x0, y, 1, 1, INK);
  }
  function hills(b, x0, x1, y0, yOf, c, lit) { // water under a line: solid at the surface, thinner as it goes down
    for (let x = x0; x < x1; x++) {
      const y = Math.round(yOf(x)); set(x, y, lit); set(x, y + 1, c);
      for (let j = y + 2; j < y0; j++) if (PX.BAYER[(j & 3) * 4 + (x & 3)] < 0.92 - 0.75 * ((j - y) / Math.max(8, y0 - y))) set(x, j, DEEP);
    }
  }
  const head = (x, y0, y1) => { rect(x, y0, 1, y1 - y0, SUN); rect(x - 1, y0, 3, 1, SUN) }; // where the ear is
  const center = (s, x, w, y, c) => small(s, x + ((w - smallW(s) + 1) >> 1), y, c);

  // the parts of the band as thin lanes of real notes. X: sixteenth -> column
  const DRUM = [0, 1, 2, 2]; // kick, toms, snares and brushes, hats and shakers: four heights
  function lane(part, notes, X, y, h, at, lit, ground) {
    const c = lit ? PART[part] : dimmed(PART[part], ground);
    if (part === 'drums') { for (const n of notes) { const hot = lit && on([n[0], 1.2], at); rect(X(n[0]), y + h - 2 - Math.round((n[2] / 3) * (h - 2)), n[2] || X(4) - X(0) < 4 ? 1 : 2, 2, hot ? INK : n[2] === 3 ? mix(c, ground, 0.35) : c) } return }
    if (!notes.length) return;
    const lo = Math.min(...notes.map((n) => n[2])), hi = Math.max(...notes.map((n) => n[2])), span = Math.max(1, hi - lo), t = part === 'pedal' || part === 'bass' ? 2 : 1;
    for (const n of notes) { const x = X(n[0]), w = Math.max(1, X(n[0] + n[1]) - x - (n[1] > 1 ? 1 : 0)); rect(x, y + Math.round((1 - (n[2] - lo) / span) * (h - t)), part === 'arp' ? Math.min(2, w) : w, t, lit && on(n, at) ? INK : c) }
  }

  // ---- [tune]: one day of flow, and the four bars made of it ------------------------------------------------------------------
  const TUNE = (() => {
    const N = D.morning.parts, tune = N[D.gauge], flow = D.flow[D.gauge], STEP = 7, TOP = 12, PLOT = 11 * STEP + 3;
    const LANES = [['second', N.M || [], 9], ['chords', N.chords, 11], ['bass', N.bass, 9], ['arp', N.arp, 9], ['drums', N.drums, 10]];
    const SHOWS = { raw: [], tune: [], chords: ['chords', 'bass'], band: ['second', 'chords', 'bass', 'arp', 'drums'] };
    const label = (k) => WORDS.parts[k], plan = (W) => {
      const wide = W >= 260, gut = wide ? Math.max(...LANES.map(([k]) => smallW(label(k)))) + 6 : 13; let y = TOP + PLOT + 20; const at = {};
      for (const [k, , h] of LANES) { if (!wide) y += k === 'second' ? 10 : 8; at[k] = y; y += h + (wide ? 6 : 4) }
      return { wide, gut, at, H: y - 2, X: (st) => gut + Math.round((st / 64) * (W - gut - 1)) };
    };
    const lineAt = (st) => { const k = clamp((st / 64) * 24 - 0.5, 0, 23), i = Math.min(22, Math.floor(k)); return D.line[i] + (D.line[i + 1] - D.line[i]) * (k - i) }; // an hour's reading stands in the middle of its hour
    const Y = (s) => TOP + 2 + Math.round((10.3 - s) * STEP);
    return {
      height: (W) => plan(W).H,
      hourAt: (b, x) => { const { gut } = plan(b.W); return x < gut ? null : clamp(Math.floor(((x - gut) / (b.W - gut - 1)) * 24), 0, 23) },
      draw(b, at, view) {
        const p = plan(b.W), { X, gut } = p, W = b.W, foot = TOP + PLOT, raw = view === 'raw', shows = SHOWS[view];
        for (let s = 0; s <= 10; s++) { const y = Y(s) + 1, home = s % 7 === 0; for (let x = gut; x < W; x += home ? 2 : 4) set(x, y, home ? RULE : GRID); const n = NOTE[(62 + 12 * Math.floor(s / 7) + MAJOR[s % 7]) % 12]; small(n, gut - 3 - smallW(n), y + 3, home ? DIM : FAINT) }
        for (let k = 0; k < 4; k++) { // bars above, hours below: the same width
          const x = X(16 * k); rect(x, 0, 1, foot + 16, k ? RULE : GRID); small(WORDS.bar + ' ' + (k + 1), x + 3, 7, FAINT);
          small(hourName(6 * k), x + 3, foot + 8, DIM); small(num(flow[6 * k]) + ' cfs', x + 3, foot + 16, FAINT);
        }
        const c = PART[D.gauge]; hills(b, gut + 1, W, foot, (x) => Y(lineAt(((x - gut) / (W - gut - 1)) * 64)) + 1, raw ? BLUE[2] : BLUE[0], raw ? c : BLUE[2]);
        if (raw) D.line.forEach((s, k) => { const x = X(((k + 0.5) / 24) * 64) - 1, y = Y(s), hot = on([(k / 24) * 64, 64 / 24], at); if (hot) rect(x - 1, y - 1, 5, 5, OUT); rect(x - (hot ? 1 : 0), y - (hot ? 1 : 0), hot ? 5 : 3, hot ? 5 : 3, hot ? INK : c) });
        else for (const n of tune) note(X(n[0]), X(n[0] + n[1]) - 1, Y(stepOf(n[2])), c, on(n, at));
        if (raw) for (const k of [0, flow.indexOf(Math.max(...flow.slice(3, 21))), 23]) { const s = num(flow[k]), w = smallW(s), x = clamp(X(((k + 0.5) / 24) * 64) - (w >> 1), gut + 3, W - w - 1); small(s, x, Y(D.line[k]) - 4, INK) }
        for (const [k, notes, h] of LANES) {
          const y = p.at[k], lit = shows.includes(k), col = lit ? DIM : mix(FAINT, PANEL, 0.4);
          rect(gut, y - 1, W - gut, h + 2, SLOT); for (let i = 1; i < 4; i++) rect(X(16 * i), y - 1, 1, h + 2, PANEL);
          if (p.wide) small(label(k), gut - 5 - smallW(label(k)), y + ((h + 5) >> 1), col); else small(label(k), gut, y - 3, col);
          if (k === 'chords') D.morning.chord.forEach((s, i) => text(s, X(16 * i) + 3, y + 9, lit ? (at != null && Math.floor(at / 16) === i ? INK : PART.chords) : dimmed(PART.chords, SLOT)));
          else lane(k, notes, X, y, h, at, lit, SLOT);
        }
        if (b.hour != null && at == null) { // under the pointer: the hour, its reading, and the note that falls there
          const x = X(((b.hour + 0.5) / 24) * 64), st = ((b.hour + 0.5) / 24) * 64, n = !raw && tune.find((t) => st >= t[0] && st < t[0] + t[1]);
          const s = hourName(b.hour) + '  ' + num(flow[b.hour]) + ' cfs' + (n ? '  ' + NOTE[n[2] % 12] : ''), w = smallW(s) + 6, x0 = clamp(x - (w >> 1), gut, W - w);
          rect(x, 9, 1, foot - 9, INK); rect(x0, 0, w, 9, INK); small(s, x0 + 3, 7, OUT);
        }
        if (at != null && at >= 0 && at <= 64) head(X(at), 9, p.H);
      },
    };
  })();

  // ---- [band]: the same four bars with Asheville's flow at four settings: the water, its name, the key, then what plays ---------------------
  const BAND = (() => {
    const kit = WORDS.rows.length === 8 ? [['kick', 'drums', 6, (n) => n[2] < 2], ['drums', 'drums', 9, (n) => n[2] > 1]] : [['drums', 'drums', 10]], N = D.heights.length, HILL = 50, KEYS = 28; // the copy may give the kick a row of its own
    const ROWS = [['tune', D.gauge, 9], ['second', 'M', 9], ['chords', 'chords', 8], ['bass', 'bass', 8], ['arp', 'arp', 8], ...kit, ['pedal', 'pedal', 5]];
    const word = (k) => WORDS.rows[ROWS.findIndex((r) => r[0] === k)];
    const plan = (W) => { // (a phone has no margin for words: the names of the lanes stand over them, and that of the dotted lines on a line of its own)
      const wide = W >= 260, gut = wide ? Math.max(...ROWS.map(([k]) => smallW(word(k)))) + 6 : 0, top = wide ? 0 : 11, river = top + HILL, keys = river + 14; let y = keys + KEYS + 2; const at = {};
      for (const [k, , h] of ROWS) { if (!wide) y += 8; at[k] = y; y += h + (wide ? 6 : 5) } return { wide, gut, top, river, keys, at, H: y - 3, w: (W - gut) / N };
    };
    const LO = Math.log2(0.36), HI = Math.log2(7.5), rise = (times) => 13 + Math.round((1 - (Math.log2(times) - LO) / (HI - LO)) * (HILL - 15));
    return {
      height: (W) => plan(W).H, vars: (W) => ({ gut: plan(W).gut, keys: plan(W).keys }),
      draw(b, at, view, id) {
        const p = plan(b.W), W = b.W, { gut, w, top, river } = p, yOf = (t) => top + rise(t), edge = (i) => Math.round(gut + i * w), foot = p.H;
        D.heights.forEach((h, i) => {
          const x0 = edge(i) + 1, x1 = edge(i + 1) - 1, playing = id === 'band.' + h.n, shown = view === String(h.n), X = (st) => x0 + 2 + Math.round((st / 64) * (x1 - x0 - 4)), four = h.water.map(yOf);
          if (shown) rect(x0, top, x1 - x0, foot - top, GRID);
          hills(b, x0, x1, river, (x) => { const k = clamp(((x - x0) / (x1 - x0)) * 4 - 0.5, 0, 2.999), j = Math.floor(k); return four[j] + (four[j + 1] - four[j]) * (k - j) }, BLUE[1], shown ? INK : BLUE[3]); rect(x0, river, x1 - x0, 1, OUT);
          center(WORDS.columns[i], x0, x1 - x0, river + 9, shown ? INK : DIM);
          for (const [k, src, hh, only] of ROWS) {
            const yy = p.at[k], notes = (h.parts[src] || []).filter(only || Boolean); rect(x0, yy - 1, x1 - x0, hh + 2, notes.length ? SLOT : shown ? mix(GRID, SLOT, 0.4) : mix(PANEL, SLOT, 0.4));
            if (notes.length) lane(k === 'kick' ? 'drums' : k, notes, X, yy, hh, playing ? at : null, true, SLOT); else rect(((x0 + x1) >> 1) - 2, yy + (hh >> 1), 4, 1, RULE);
          }
          if (playing && at != null && at >= 0 && at <= 64) head(X(at), p.keys + KEYS, foot);
        });
        for (const t of [D.edges.low, D.edges.high]) for (let x = gut + 1; x < W; x += 3) set(x, yOf(t), SUN); // the usual range for the date: between the two dotted lines
        D.heights.forEach((h, i) => { // how much water, as a multiple of normal, or how fast it rises
          const x0 = edge(i) + 1, w1 = edge(i + 1) - 1 - x0, s = h.n === 'rise' ? '+' + h.rate + '%/h' : h.times.toFixed(1) + '\u00d7', sw = textW(s), x = x0 + ((w1 - sw + 1) >> 1), y = Math.min(...h.water.map(yOf)) - 3, lit = view === String(h.n);
          rect(x - 1, y - 8, sw + 2, 9, lit ? GRID : PANEL); text(s, x, y, lit ? INK : DIM);
        });
        if (p.wide) small(WORDS.usual, gut - 5 - smallW(WORDS.usual), ((yOf(D.edges.low) + yOf(D.edges.high)) >> 1) + 3, SUN);
        else { for (let x = 1; x < 15; x += 3) for (const y of [2, 6]) set(x, y, SUN); small(WORDS.usual, 18, 7, SUN) }
        for (const [k] of ROWS) if (p.wide) small(word(k), gut - 5 - smallW(word(k)), p.at[k] + 7, DIM); else small(word(k), 1, p.at[k] - 3, DIM);
      },
    };
  })();

  // ---- [chords]: Asheville's day, and the four chords it got, each as high as its bass note ----------------------------------------------
  const chords = (way) => ({
    height: () => 90,
    draw(b, at) {
      const d = D.days[way], W = b.W, q = d.flow, all = q.map(Math.log2), lo = Math.min(...all), hi = Math.max(...all), y0 = 9, h = 22;
      const y = (v) => y0 + Math.round((1 - (Math.log2(v) - lo) / (hi - lo)) * h), at24 = (x) => { const k = clamp((x / (W - 1)) * 23, 0, 23), i = Math.min(22, Math.floor(k)); return q[i] + (q[i + 1] - q[i]) * (k - i) };
      for (let x = 0; x < W; x++) { const yy = y(at24(x)); set(x, yy, PART.A); set(x, yy + 1, dimmed(PART.A, SLOT)) }
      const first = num(q[0]) + ' cfs', last = num(q[23]) + ' cfs'; const clear = (x0, x1, up) => { let v = up ? 99 : 0; for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) v = up ? Math.min(v, y(at24(x)) - 3) : Math.max(v, y(at24(x)) + 9); return v }, wl = smallW(last), up = way === 'rise';
      small(first, 0, clear(0, smallW(first), up), DIM); small(last, W - wl, clear(W - wl, W, !up), DIM);
      const low = Math.min(...D.days.rise.bass, ...D.days.fall.bass), foot = 90, w = W / 4;
      d.chord.forEach((s, i) => {
        const x0 = Math.round(i * w) + (i ? 1 : 0), x1 = Math.round((i + 1) * w) - 1, yy = foot - 8 - (d.bass[i] - low) * 3, hot = at != null && Math.floor(at / 16) === i;
        rect(x0, yy, x1 - x0, 2, hot ? INK : PART.A); for (let j = yy + 2; j < foot; j++) for (let x = x0; x < x1; x++) if (PX.BAYER[(j & 3) * 4 + (x & 3)] < (hot ? 0.75 : 0.4)) set(x, j, hot ? PART.A : dimmed(PART.A, SLOT));
        text(s, x0 + 1, yy - 3, hot ? INK : PART.chords);
      });
      if (at != null && at >= 0 && at <= 64) head(Math.round((at / 64) * (W - 1)), y0 - 4, foot);
    },
  });

  // ---- [scales]: the thermometer, and which notes each scale has --------------------------------------------------------------------------
  const SCALES = [...D.scales].reverse(), EDGES = [...D.edges.scaleF].reverse(), MODES = { dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10], ionian: MAJOR, lydian: [0, 2, 4, 6, 7, 9, 11] };
  const THERMO = {
    height: (W, host) => Math.round(host.parentNode.querySelector('.rows').offsetHeight / unit),
    draw(b, at, view) {
      const H = b.H, W = b.W, n = SCALES.length, cuts = [EDGES[0] + 12, ...EDGES, EDGES[2] - 16], x = W - 9; // the ends are open: 12 degrees above, 16 below
      const y = (f) => { let i = 0; while (i < n - 1 && f < cuts[i + 1]) i++; return Math.round(((i + (cuts[i] - f) / (cuts[i] - cuts[i + 1])) / n) * H) };
      rect(x, 2, 7, H - 6, OUT); rect(x + 1, 1, 5, H - 4, RULE); rect(x + 2, 2, 3, H - 6, SLOT);
      const top = y(D.twoWeeksF); rect(x + 2, top, 3, H - 6 - top, PART.M); rect(x + 2, top, 1, H - 6 - top, mix(PART.M, INK, 0.5));
      EDGES.forEach((f, i) => { const yy = Math.round(((i + 1) / n) * H); for (let k = 0; k < W - 2; k += 2) set(k, yy, RULE); rect(x + 1, yy, 5, 1, DIM); small(f + '°', 0, yy - 2, DIM) });
      small(D.twoWeeksF + '°', 0, top + 3, PART.M); rect(x - 3, top, 3, 1, PART.M);
    },
  };
  const scale = (s) => ({
    height: () => 13,
    draw(b, at) {
      const w = b.W / 13, hot = at == null ? null : s.tune.find((n) => on(n, at)), has = [...MODES[s.mode], 12];
      for (let k = 0; k < 13; k++) {
        const x0 = Math.round(k * w), x1 = Math.round((k + 1) * w) - 1, name = NOTE[(k + 2) % 12], odd = k < 12 && !MAJOR.includes(k), now = hot && (hot[2] - 62 + 24) % 12 === k % 12 && (k === 12) === (hot[2] >= 74 && hot[2] % 12 === 2);
        if (!has.includes(k)) { rect(x0, 11, x1 - x0, 1, GRID); continue }
        const a = Math.min(x0, x1 - smallW(name) - 1), w1 = x1 - a; // on a phone a sharp is wider than its place. The place before a sharp is always free
        rect(a, 0, w1, 12, now ? INK : odd ? PART.A : DEEP); rect(a, 11, w1, 1, now ? DIM : odd ? mix(PART.A, OUT, 0.4) : BLUE[0]);
        center(name, a, w1, 8, now || odd ? OUT : INK);
      }
    },
  });

  // ---- [tone]: what rain, mud and oxygen do to the same four bars ---------------------------------------------------------------------------
  const strip4 = (b, H) => { for (let i = 1; i < 4; i++) rect(Math.round((i / 4) * b.W), 0, 1, H, PANEL) };
  const DROP = ['.o.', '.o.', 'ooo', 'ooo', '.o.'], SPOT = ['o', 'o', 'o']; // (on a phone a drop is one pixel wide)
  const rain = (d) => ({ height: () => 40, draw(b, at) { // every drop where it falls: across is time, up is pitch
    strip4(b, 40); const n = d.drops, wide = b.W >= 140, X = (st) => Math.round((st / 64) * (b.W - 3)) + (wide ? 0 : 1);
    for (const x of n) { const hot = on([x[0], 1.6], at), y = 2 + Math.round((1 - (x[2] - 62) / 22) * 26); PX.sprite(wide || hot ? DROP : SPOT, X(x[0]) - (hot && !wide ? 1 : 0), y, { o: hot ? INK : PART.drops }); if (hot) rect(X(x[0]) - 1, 37, 5, 1, PART.drops) }
    rect(0, 38, b.W, 2, DEEP); rect(0, 38, b.W, 1, BLUE[1]); if (at != null && at >= 0 && at <= 64) head(X(at) + 1, 0, 40);
  } });
  const mud = (d, i) => ({ height: () => 40, draw(b, at) { // how high the filter lets each note of the tune reach: 200 Hz at the foot, 4,000 at the top
    strip4(b, 40); const X = (st) => Math.round((st / 64) * b.W), c = i ? MUD : PART.R;
    for (const n of d.R) { const x0 = X(n[0]), x1 = Math.max(x0 + 1, X(n[0] + n[1]) - 1), h = Math.round(clamp(Math.log2(n[3] / 200) / Math.log2(20), 0.05, 1) * 38), hot = on(n, at); for (let j = 40 - h; j < 40; j++) for (let x = x0; x < x1; x++) if (hot || PX.BAYER[(j & 3) * 4 + (x & 3)] < 0.35 + 0.65 * ((j - 40 + h) / 24)) set(x, j, hot ? (i ? SUN : INK) : c); rect(x0, 40 - h, x1 - x0, 1, hot ? INK : mix(c, INK, 0.4)) }
    if (at != null && at >= 0 && at <= 64) head(X(at), 0, 40);
  } });
  const oxygen = (d, i) => ({ height: () => 40, draw(b, at) { // the held chords, and the two notes that high oxygen lays on top
    strip4(b, 40); const X = (st) => Math.round((st / 64) * b.W), low = new Set(D.tone.oxygen[0].chords.map((n) => n[0] + ':' + n[2])), all = D.tone.oxygen[1].chords.map((n) => n[2]), lo = Math.min(...all), hi = Math.max(...all);
    const held = d.chords.filter((n) => n[1] > 12), struck = d.chords.filter((n) => n[1] <= 12), Y = (m) => 2 + Math.round((1 - (m - lo) / (hi - lo)) * 34), c = i ? PART.chords : mix(PART.chords, SLOT, 0.42);
    for (const n of held) { const x0 = X(n[0]), close = held.some((m) => m[0] === n[0] && m[2] > n[2] && m[2] - n[2] < 3); rect(x0, Y(n[2]) + (close ? 1 : 0), Math.max(1, X(n[0] + n[1]) - x0 - 1), close ? 1 : 2, on(n, at) ? INK : low.has(n[0] + ':' + n[2]) ? c : SUN) }
    for (const n of struck) rect(X(n[0]), Y(n[2]) - 1, 1, 3, on(n, at) ? SUN : mix(c, INK, 0.35)); // the strums on top of the held chord
    if (at != null && at >= 0 && at <= 64) head(X(at), 0, 40);
  } });

  // ---- [clock]: the day, four hours to a line, like a page of music -------------------------------------------------------------------------------
  const clock = (d, i) => ({
    height: () => 43,
    draw(b, at) {
      const W = b.W, H = 43, X = (st) => 1 + Math.round((st / 64) * (W - 2)), sky = HOW_SKY.slice(d.hour, d.hour + 4).map((list) => list.map(hex));
      for (let x = 0; x < W; x++) for (let y = 0; y < 34; y++) { const h = clamp((x / W) * 4 - 0.5, 0, 2.999), k = Math.floor(h), n = sky[0].length, v = (y / 34) * (n - 1), t = PX.BAYER[(y & 3) * 4 + (x & 3)]; set(x, y, sky[h - k > t ? k + 1 : k][Math.min(n - 1, Math.floor(v + t * 0.99))]) } // the game's own sky at that hour
      rect(0, 34, W, 9, SLOT); for (let k = 1; k < 4; k++) rect(X(16 * k), 0, 1, H, PANEL);
      const lead = d.lead[0], other = lead === 'M' ? 'R' : 'M', Y = (m) => 3 + Math.round((1 - (m - 57) / 28) * 24);
      for (const n of d.parts[other] || []) rect(X(n[0]), Y(n[2]) + 1, Math.max(1, X(n[0] + n[1]) - X(n[0]) - 1), 1, mix(PART[other], SLOT, 0.35));
      for (const n of d.parts[lead] || []) note(X(n[0]), X(n[0] + n[1]) - 1, Y(n[2]), PART[lead], on(n, at));
      lane('bass', d.parts.bass || [], X, 29, 4, at, true, SLOT); lane('drums', d.parts.drums || [], X, 35, 7, at, true, SLOT);
      if ((d.parts.bells || []).some((n) => n[0] === 0)) PX.sprite(['..o..', '.ooo.', '.ooo.', '.ooo.', 'ooooo', '..o..'], 3, 3, { o: on([0, 6], at) ? INK : SUN });
      if (at != null && at >= 0 && at <= 64) head(X(at), 0, H);
    },
  });
  const hex = (s) => PX.pack(parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255);

  const PAINT = { tune: TUNE, band: BAND, thermo: THERMO, 'chords.rise': chords('rise'), 'chords.fall': chords('fall') };
  for (const s of D.scales) PAINT['scales.' + s.mode] = scale(s);
  D.tone.rain.forEach((d, i) => { PAINT['tone.rain.' + i] = rain(d, i) }); D.tone.mud.forEach((d, i) => { PAINT['tone.mud.' + i] = mud(d, i) }); D.tone.oxygen.forEach((d, i) => { PAINT['tone.oxygen.' + i] = oxygen(d, i) });
  D.clock.forEach((d, i) => { PAINT['clock.' + d.hour] = clock(d, i) });

  // ---- the boards: each has its own small canvas; PX draws into whichever is in hand -----------------------------------------------------------------
  let unit = 2; const boards = new Map(), view = { tune: 'tune', band: '0' }, GROUND = { tune: PANEL, band: PANEL, thermo: PANEL };
  function grid() { // whole device pixels, at any zoom
    const s = document.documentElement.style, dpr = window.devicePixelRatio || 1, css = getComputedStyle(document.documentElement);
    for (const k of [2, 3, 4, 6]) { const px = Math.max(1, Math.round(parseFloat(css.getPropertyValue('--c' + k)) * dpr)) / dpr; s.setProperty('--p' + k, px + 'px'); if (k === 2) unit = px }
    let v = unit; while (880 * v < innerWidth) v += 1 / dpr; s.setProperty('--v', v + 'px'); // (the picture is 880 wide)
  }
  function fit(b) {
    const W = Math.floor(b.host.clientWidth / unit); if (W < 8) return; const H = b.paint.height(W, b.host);
    if (b.W === W && b.H === H && b.unit === unit) return;
    Object.assign(b, { W, H, unit }); b.cv.width = W; b.cv.height = H; b.cv.style.width = W * unit + 'px'; b.cv.style.height = H * unit + 'px';
    b.cx = b.cv.getContext('2d', { alpha: false }); b.img = b.cx.createImageData(W, H); b.buf = new Uint32Array(b.img.data.buffer);
    if (b.paint.vars) for (const [k, v] of Object.entries(b.paint.vars(W))) b.host.style.setProperty('--' + k, v * unit + 'px'); draw(b, null);
  }
  function draw(b, at, id) {
    if (!b.buf) return; const f = b.name.split('.')[0]; PX.W = b.W; PX.H = b.H; PX.buf = b.buf; b.buf.fill(GROUND[b.name] || SLOT);
    b.paint.draw(b, at, view[f], id); b.cx.putImageData(b.img, 0, 0); b.key = null;
  }
  const F = {};
  F.mount = () => {
    grid();
    for (const host of document.querySelectorAll('[data-board]')) { const name = host.dataset.board, cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); host.prepend(cv); boards.set(name, { name, host, cv, paint: PAINT[name], W: 0, H: 0 }) }
    const all = () => { grid(); for (const b of boards.values()) fit(b) }; all();
    const ro = new ResizeObserver(() => all()); for (const b of boards.values()) ro.observe(b.host.parentNode); addEventListener('resize', all); if (document.fonts) document.fonts.ready.then(all);
    const t = boards.get('tune'), point = (h) => { if (t.hour !== h) { t.hour = h; if (!now || now.id.split('.')[0] !== 'tune') draw(t, null) } };
    for (const k of ['pointermove', 'pointerdown']) t.cv.addEventListener(k, (e) => point(TUNE.hourAt(t, e.offsetX / unit)));
    t.cv.addEventListener('pointercancel', () => point(null)); t.cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') point(null) }); document.addEventListener('pointerdown', (e) => { if (e.target !== t.cv) point(null) }); // (a finger leaves when it lifts: what it asked for stays until the next touch elsewhere)
  };
  F.show = (figure, v) => { if (view[figure] === v) return; view[figure] = v; if (boards.has(figure)) draw(boards.get(figure), null) };
  // which board an example is seen on: its own, or its figure's. The whole day runs down the six lines of the clock
  const where = (p) => { if (p.id === 'clock.day') { const i = clamp(Math.floor(p.at / 64), 0, 5); return ['clock.' + D.clock[i].hour, p.at - 64 * i] } return [boards.has(p.id) ? p.id : p.id.split('.')[0], p.at] };
  let now = null, last = null;
  F.live = (p) => {
    now = p; const [name, at] = p ? where(p) : [null, null];
    if (last && last !== name) draw(boards.get(last), null); last = name; if (!name) return null;
    const b = boards.get(name), key = p.id + Math.floor(at * (b.W / 64)) + ':' + Math.floor(at * 4); if (b.key !== key) { draw(b, at, p.id); b.key = key }
    return name;
  };
  return F;
})();

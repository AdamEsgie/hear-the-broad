/* The examples for the algorithm page. Each one is the real engine on the same real day with one input changed.
 * Plain script (window.HOW_EXAMPLES) and Node (globalThis). week: data/day.json. H0: the example day's first bar in that week.
 *   make(week)  -> the week to build (a copy)      opts -> what buildPiece gets      from, bars -> what to play
 *   only(v)     -> true for the sounds to keep (v: a hap's value); leave out: all of them */
(function () {
  'use strict';
  var H0 = 48, copy = function (x) { return JSON.parse(JSON.stringify(x)); };
  var day = function (a, f) { return a.map(function (x, i) { return i >= H0 && i < H0 + 24 ? f(x, i - H0) : x; }); };
  var STEP = 1.035; // one step of the staff that picks the chords. The chord lists are read round a wheel of seven steps, so whole sevens leave the choice where it was
  var A = function (f) { return function (w) { w = copy(w); w.g.A.q = f(w.g.A.q); return w; }; };
  var set = function (k, f) { return function (w) { w = copy(w); w[k] = f(w[k], w); return w; }; };
  var river = function (n) { return A(function (q) { return q.map(function (x) { return x * Math.pow(STEP, n); }); }); };
  var bend = function (q, f) { var q0 = q[H0], end = f(q[H0 + 23], q0) / q[H0 + 23]; return q.map(function (x, i) { return i < H0 ? x : i < H0 + 24 ? f(x, q0) : x * end; }); };
  var id = function () { var a = [].slice.call(arguments); return function (v) { return a.indexOf(v.analyze) >= 0; }; };
  var MORNING = H0 + 8, NOON = H0 + 12;
  var X = {
    // the tune, built up
    tune:    { make: copy, from: MORNING, bars: 4, only: id(1) },
    chords:  { make: copy, from: MORNING, bars: 4, only: function (v) { return v.analyze === 1 || v.analyze === 3 || (v.analyze === 5 && !v.arp); } },
    band:    { make: copy, from: MORNING, bars: 4 },
    // Asheville's flow: times 1.035^n for the whole week, nothing else. 'rise': as it was until 11 am, then 5% an hour on top of what
    // it did, for five hours. The real one rose about 2% an hour, so that makes 7. The new height stays, so there is no jump after it.
    // The flood holds its noon height all week: with the real day's rise in it, noon would be the quiet start of a climb
    height:  { steps: [-28, 0, 'rise', 46], at: function (n) { return { make: n === 'rise' ? A(function (q) { return q.map(function (x, i) { return x * Math.pow(1.05, bound(i - H0 - 11, 0, 5)); }); }) : n > 40 ? A(function (q) { return q.map(function () { return q[NOON] * Math.pow(STEP, n); }); }) : river(n), from: NOON, bars: 4 }; } },
    // Asheville's own 24 hours: as they were, held at their midnight reading, and turned upside down round it (in ratios: +10% becomes
    // -9%). The hours after midnight move by the same ratio, so that there is no jump at the end of the day
    rise:    { make: copy, from: MORNING, bars: 4 },
    level:   { make: A(function (q) { return bend(q, function (x, q0) { return q0; }); }), from: MORNING, bars: 4 },
    fall:    { make: A(function (q) { return bend(q, function (x, q0) { return q0 * q0 / x; }); }), from: MORNING, bars: 4 },
    // the two-week water temperature
    scale:   { temps: [7, 12, 20.62, 26], at: function (c) { return { make: function (w) { w = copy(w); w.temp14 = c; return w; }, from: NOON, bars: 4 }; } }, // (noon: in the morning's four bars this tune never touches the one note that 12 C and 20.6 C differ in)
    // one reading held at one value for the day
    rain:    { at: function (inches) { return { make: set('rain', function (a) { return day(a, function () { return inches; }); }), from: MORNING, bars: 4 }; } },
    mud:     { at: function (fnu) { return { make: set('tu', function (a) { return day(a, function () { return fnu; }); }), from: MORNING, bars: 4 }; } },
    oxygen:  { at: function (which) { return { make: set('do', function (a) { var x = (which === 'low' ? Math.min : Math.max).apply(null, a); return day(a, function () { return x; }); }), from: MORNING, bars: 4, only: function (v) { return v.analyze === 5 && !v.arp; } }; } }, // (the chords alone: in the full band the difference is under 2 dB)
  };
  // THE FLOW LINE AS RAW PITCHES. Not a piece the engine makes: this is the line it fits the tune to (engine.js:804-818 and 821-822,
  // copied), one note an hour, 24 notes in the same four bars as the tune, on Rosman's own voice and not rounded to any scale step.
  // lineOf(week) -> [{ hour, cfs, want (scale steps above D4), midi (with a fraction) }]; rawPattern(week) -> a Strudel pattern, 4 bars
  var MAJOR = [0, 2, 4, 5, 7, 9, 11], CENTRE = 5.07; // (u for the day is 0.760: engine.js:643, 821)
  var mean = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; }, bound = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var lineOf = function (w) {
    var q = w.g.R.q, x = [], k; for (k = 0; k < 24; k++) x.push(Math.log2(mean([q[H0 + k - 1], q[H0 + k], q[H0 + k + 1]])));
    var R = Math.max.apply(null, x) - Math.min.apply(null, x), a = mean(x.slice(0, 3)), net = mean(x.slice(21)) - a;
    var rest = x.map(function (y, k) { return y - (a + net * bound((k - 1) / 21, 0, 1)); }), mid = mean(rest); rest = rest.map(function (y) { return y - mid; });
    var rr = Math.max.apply(null, rest.map(Math.abs)), amp = 2.1 + 1.6 * Math.min(1, R / 0.8);
    var semi = function (s) { var o = Math.floor(s); return 12 * Math.floor(o / 7) + MAJOR[((o % 7) + 7) % 7]; };
    return x.map(function (y, k) { var want = CENTRE + amp * (0.7 * (net / R) * (2 * k / 23 - 1) + 0.75 * rest[k] / rr), lo = semi(want), hi = semi(Math.floor(want) + 1);
      return { hour: k, cfs: q[H0 + k], want: want, midi: 62 + lo + (hi - lo) * (want - Math.floor(want)) }; });
  };
  var rawPattern = function (w, ftype) {
    var v = { s: 'hb_whistle', velocity: 0.95, gain: 0.82, pan: 0.34, cutoff: 2300, resonance: 5, lpenv: 0.4, lpattack: 0.008, lpdecay: 0.3, lpsustain: 0.4, lprelease: 0.3, drive: 0.3, attack: 0.018, decay: 0.4, sustain: 0.72, release: 0.12,
      room: 0.22, roomsize: 3, delay: 0, orbit: 2, ftype: ftype || HB_FTYPE, fanchor: 0 };
    return hbEvents(lineOf(w).map(function (n) { return { b: n.hour / 6, e: n.hour / 6 + 0.15, v: Object.assign({ note: Math.round(n.midi * 1000) / 1000 }, v) }; }), 4, false).analyze(1).fft(5);
  };
  // for HTB_ENGINE.demoPiece: the same week, ending with the example day, so that a demo is built on that day's tune
  var endsWithTheDay = function (w) { w = copy(w); w.key += '-day'; Object.keys(w.g).forEach(function (k) { w.g[k].q = w.g[k].q.slice(0, H0 + 24); }); ['do', 'tu', 'temp', 'rain'].forEach(function (k) { w[k] = w[k].slice(0, H0 + 24); }); return w; };
  // an example as a pattern that starts at cycle 0 and stops after its bars. piece: what buildPiece gave for x.make(week)
  var cutOut = function (piece, x) { return piece.pattern.early(x.from).filterHaps(function (h) { var b = h.whole.begin.valueOf(); return b >= 0 && b < x.bars && (!x.only || x.only(h.value)); }); };
  (typeof window !== 'undefined' ? window : globalThis).HOW_EXAMPLES = { H0: H0, X: X, lineOf: lineOf, rawPattern: rawPattern, endsWithTheDay: endsWithTheDay, cutOut: cutOut };
})();

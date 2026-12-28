// Runs the site's engine on the example week and writes down what it does. Every figure on the page is drawn from this, so no number in a
// figure is typed by hand.   bake(read, week) -> the object the page calls HOW_DATA; read is source.mjs's.   node how/tools/bake.mjs prints it
// The example week, data/day.json, is what HTB_ARCHIVE.window() (src/archive.js) gives for 5 June 2019, 00:00 in Asheville, with a key of its own,
// without the fields the engine does not read (cond, latest and so on), and with "day": which of its hours the figures show (48 to 71, 7 June)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { HOW, source } from './source.mjs';

// The engine needs five things from Strudel to write a score. These are the plain versions, enough to ask a pattern what is in it
class Span { constructor(a, b) { this.begin = a; this.end = b } }
class Hap { constructor(whole, part, value) { Object.assign(this, { whole, part, value }) } }
class Pattern {
  constructor(query) { this.query = query }
  queryArc(a, b) { return this.query({ span: new Span(a, b) }) }
  map(f) { return new Pattern((s) => this.query(s).map(f)) }
  fmap(f) { return this.map((h) => new Hap(h.whole, h.part, f(h.value))) }
  with(k, v) { return this.fmap((x) => ({ ...x, [k]: v })) }
  analyze(v) { return this.with('analyze', v) } fft(v) { return this.with('fft', v) } postgain(v) { return this.with('postgain', v) }
  filterHaps(f) { return new Pattern((s) => this.query(s).filter(f)) }
  early(n) { return new Pattern((s) => this.query({ span: new Span(s.span.begin + n, s.span.end + n) }).map((h) => new Hap(new Span(h.whole.begin - n, h.whole.end - n), h.part, h.value))) }
}
const stack = (...p) => new Pattern((s) => p.flatMap((x) => x.query(s)));

export function bake(read, week) {
  const strudel = { stack, Pattern, Hap, TimeSpan: Span, Fraction: (x) => x };
  const box = vm.createContext({ console, performance, strudel }); box.window = box; box.globalThis = box;
  for (const f of ['engine.js', 'examples.js']) vm.runInContext(read(f), box, { filename: f });
  const { X, H0, lineOf, cutOut } = box.HOW_EXAMPLES, build = (w, o) => box.buildPiece(w, { loop: false, ...o });
  const f1 = (x) => Math.round(x * 10) / 10, f2 = (x) => Math.round(x * 100) / 100, F = (c) => c * 1.8 + 32, G = ['R', 'F', 'A', 'M'];

  // the notes of an example as they are sent to the synth: [start and length in sixteenths from its first bar, pitch], by part
  const PART = (v) => (v.arp ? 'arp' : v.s === 'hb_taurus' ? 'pedal' : { 1: 'R', 2: 'F', 3: 'bass', 4: 'M', 5: 'chords', 7: 'drums', 8: 'bells' }[v.analyze] || (v.s === 'hb_drop' ? 'drops' : 'water'));
  const ORDER = { hb_kick: 0, hb_boom: 0, hb_tom: 1, hb_taiko: 1, hb_conga: 1, hb_snare: 2, hb_brush: 2, hb_rim: 2, hb_hat: 3, hb_shaker: 3 }; // drums, from the floor up
  function heard(x) {
    const piece = build(x.make(week)), s = piece.score, out = {}, bars = Array.from({ length: x.bars }, (_, i) => x.from + i);
    for (const h of cutOut(piece, x).queryArc(0, x.bars)) {
      const v = h.value, k = PART(v), n = [Math.round(h.whole.begin * 16 * 100) / 100, f2((h.whole.end - h.whole.begin) * 16), k === 'drums' ? ORDER[v.s] : v.note == null ? null : Math.round(v.note)];
      if (v.cutoff && /R|chords/.test(k)) n.push(Math.round(v.cutoff));
      (out[k] = out[k] || []).push(n);
    }
    for (const k in out) out[k].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    return { parts: out, chord: bars.map((b) => s.chord[b]), bass: bars.map((b) => s.bass[b]), groove: s.groove[x.from], scale: s.scales[x.from], level: bars.map((b) => s.level[b]), band: bars.map((b) => s.band[b]), lead: bars.map((b) => s.speaker[b]), piece };
  }
  const slim = ({ piece, ...x }) => x, day = (a) => a.slice(H0, H0 + 24);

  const real = heard(X.band), S = real.piece.score, theme = S.themes.find((t) => t.from === H0);
  const D = {
    date: '2019-06-07', gauge: theme.gauge, names: Object.fromEntries(G.map((g) => [g, week.g[g].name])),
    flow: Object.fromEntries(G.map((g) => [g, day(week.g[g].q).map((q) => Math.round(q))])), rain: day(week.rain), mud: day(week.tu).map(f1), oxygen: day(week.do).map(f2), tempF: day(week.temp).map((c) => f1(F(c))),
    normal: week.normals.A, twoWeeksF: f1(F(week.temp14)), scale: S.mode,
    line: lineOf(week).map((n) => f2(n.want)), // the outline the tune is fitted to, in steps of the scale above the lowest D, one an hour
    morning: slim(real),
  };
  D.heights = X.height.steps.map((n) => { // water: Asheville's flow against normal in each of the four hours, smoothed as the engine does. rate: how much it rises in an hour over them, in percent
    const x = X.height.at(n), h = heard(x), q = x.make(week).g.A.q, i = x.from, water = [0, 1, 2, 3].map((k) => f2((q[i + k - 1] + q[i + k] + q[i + k + 1]) / 3 / week.normals.A.p50));
    return { n, times: water[0], water, rate: Math.round(100 * (Math.pow(q[i + 4] / q[i], 1 / 4) - 1)), ...slim(h) };
  });
  D.days = Object.fromEntries(['rise', 'level', 'fall'].map((k) => { const h = heard(X[k]), q = day(X[k].make(week).g.A.q); return [k, { flow: q.map(Math.round), chord: h.chord, bass: h.bass }] }));
  D.scales = X.scale.temps.map((c) => { const h = heard(X.scale.at(c)), s = h.piece.score; return { c, f: f1(F(c)), mode: s.mode, tune: h.parts.R } });
  const pick = (h, ...k) => Object.fromEntries(k.map((x) => [x, h.parts[x] || []]));
  D.tone = {
    rain: [0, 0.25].map((v) => ({ v, ...pick(heard(X.rain.at(v)), 'drops') })), mud: [4, 200].map((v) => ({ v, ...pick(heard(X.mud.at(v)), 'R') })),
    oxygen: ['low', 'high'].map((v) => ({ v: f1((v === 'low' ? Math.min : Math.max)(...week.do.filter((x) => x != null))), ...pick(heard(X.oxygen.at(v)), 'chords') })),
  };
  // the day as it goes by: six stretches of four bars
  D.clock = [0, 4, 8, 12, 16, 20].map((h) => { const x = heard({ make: (w) => w, from: H0 + h, bars: 4 }); const t = S.why[H0 + h].tune; return { hour: h, ...slim(x), day: t && t.from === H0 ? 'today' : 'yesterday' } });

  // WHERE THE RULES CHANGE, found by trying: the smallest input at which the engine does something else
  const edge = (lo, hi, test, eps) => { const was = test(lo); if (test(hi) === was) throw new Error('no edge between ' + lo + ' and ' + hi); while (hi - lo > eps) { const m = (lo + hi) / 2; if (test(m) === was) lo = m; else hi = m } return hi };
  const at = (c) => build({ ...week, temp14: c }).score, mode = (c) => at(c).mode, season = (c) => at(c).season;
  // a flood: how many times normal it takes for one to start, and how few to end it; and the hours after a crest at eight times normal
  const steady = (a, b = a) => ({ ...week, g: { ...week.g, A: { ...week.g.A, q: week.g.A.q.map((_, i) => week.normals.A.p50 * (i < H0 ? a : b)) } } }), wild = (w) => /phrygian|aeolian/.test(build(w).score.scales[H0 + 14]);
  const { piece: gone, parts: left, ...after } = heard({ make: (w) => { const v = steady(1); v.g.A.q = v.g.A.q.map((x, i) => x * (i < H0 - 12 ? 1.2 : i < H0 ? 1.2 * Math.pow(8 / 1.2, (i - H0 + 12) / 12) : 8 * Math.pow(0.975, i - H0))); return v }, from: H0 + 12, bars: 4 }); D.after = { ...after, notes: Object.values(left).flat().length, at: f2(Math.pow(0.975, gone.score.scales.indexOf('aeolian', H0) - H0)) };
  const all = new Set(), count = (x) => (typeof x === 'string' ? 1 : Object.values(x).reduce((n, y) => (y && typeof y === 'object' ? (all.has(y) ? n : (all.add(y), n + count(y))) : n + 1), 0)); D.progressions = count(box.HB_CHORDS); // (a list two scales share counts once)
  D.edges = { flood: [f2(edge(3, 12, (x) => wild(steady(x)), 0.005)), f2(edge(1.5, 9, (x) => wild(steady(9, x)), 0.005))], scaleF: [[7, 12], [12, 18], [18, 26]].map(([a, b]) => f1(F(edge(a, b, mode, 0.02)))), seasonF: [[7, 12], [18, 24]].map(([a, b]) => f1(F(edge(a, b, season, 0.02)))),
    low: f2(week.normals.A.p25 / week.normals.A.p50), high: f2(week.normals.A.p75 / week.normals.A.p50) };
  return D;
}

if (process.argv[1] === import.meta.filename) {
  const t = performance.now(), d = bake(source(), JSON.parse(fs.readFileSync(path.join(HOW, 'data/day.json'), 'utf8')));
  console.log(JSON.stringify(d)); console.error(JSON.stringify(d).length + ' bytes in ' + Math.round(performance.now() - t) + ' ms; edges ' + JSON.stringify(d.edges));
}

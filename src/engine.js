// hear the Broad: the composer. Four USGS gauges on the French Broad River in, a piece of music out.
// 1 bar = 1 river-hour at 0.4 bars a second (96 bpm), so a river-day is 24 bars, one minute. No samples: every sound is
// synthesized. Four Moog-style voices for the four gauges, chip voices, and a small band that changes with the season.
//
// HOW THE RIVER WRITES IT
//   The tune      Each day's 24-hour flow line at the gauge that moved most is the outline of a 4-bar tune. It is fitted
//                 to a hook, a rhythm and the day's chords (hbCompose), so it can be hummed, and it comes back all day.
//   The band      Asheville against the date's normal, and how fast the water is changing, pick the groove: still, walk, ease,
//                 drive, flood, half. The higher the river, the more of the band plays. The last stretch of a big rise is one build,
//                 20 hours at most: fuller at every third of the way, then eight bars of everyone at the crest (CLIMBS, BUILD).
//   A flood       When Asheville is really in flood, about twice a year, or on the last stretch to it, the season stops counting. The scale
//                 turns dark (Phrygian until the water falls, Aeolian after that), the tune goes down an octave, the drums go at half
//                 speed and hit hard, and the water runs under them at double speed. Then the season's scale comes back (HB_FLOOD, FLOOD).
//                 A river that would keep one groove for more than two days gives each day a feel of its own instead, picked by the
//                 largest thing its water did: the gauge that moved most, a rise or a fall, a warm afternoon, oxygen (factsOf). In
//                 low water these are sway, trickle, pulse, drift and dub (HB_LOW), all as quiet as still.
//   The chords    Asheville's place on its staff picks the progression; the day's trend picks which kind: rising water
//                 climbs, falling water steps down. In low water no chord is ever D, so the music does not get home until
//                 the river is back in its usual range, four bars that do end on D. (Cold low water stays round A and E minor.)
//   The scale     The water temperature (14-day mean): D Dorian in winter, Mixolydian, major, Lydian in high summer. It also
//                 picks the season, and with it the arpeggio, the chord voices, the kit and the bass figures (HB_COLOURS).
//   The tone      Mud closes every filter. Oxygen opens the chords and lays their octave over them. Rain is drops, tuned to
//                 the chord. A gauge that moves a step is one drop; a crest is a run up the chord.
//   The form      The clock. Night is sparse, dawn builds, the morning states the tune, noon answers it and comes home, the
//                 afternoon remembers yesterday's over other chords, dusk brings today's back and lets go. 4-bar phrases.
// Everything is keyed to the data and the absolute river hour, so the same week always plays the same music.
// What each of the six readings does, in a line each, is HB_METRICS below.
//
// USE. A plain script with no imports, for a page with @strudel/web@1.3.0, for strudel.cc, and for Node (the harness):
//   hbRegisterVoices(); hbInstallLimiter(); const { pattern, score } = buildPiece(week, opts); pattern.play()
// The page calls repl.setCps(0.4) itself. The voices exist only after initStrudel(), so build the pattern you play after it
// (building before is fine for the score). strudel.cc reads double quotes and backticks as mini-notation: this file has none.
//   week  { g: { R, F, A, M: { q[], area, name } }, do[], tu[], temp[], rain[], normals, hour0, t0, temp14, temp14Days }, one
//         value an hour. Any series may be null or have gaps. A missing gauge rests, except Asheville, which carries the bass:
//         its level is then worked out from Fletcher and Marshall and score.guess[bar] is true.
//         The archive's weeks also carry gaps: a rain gauge that was absent, or mostly silent and never wet, gives no rain meter
//   opts  (none)             THE PAST: bar i is hour i of the week. Loops, after loopGap bars of rest; loop: false plays it once
//         endsAtNow: true    the week's last bar leans on the dominant, with a fill and a run into today's tune, so that the now
//                            piece can start on the very next bar. Without it the week just ends, and the next week can follow
//         now: true          NOW: 256 bars (10 min 40 s) that loop without a seam. Groove, tone and level are the latest reading's
//                            all the way through; the tunes come from the last four days, today's most of all. Bars 128 to 255 go
//                            through the same day again, arranged another way. A reading up to a day late is taken as the last one
//                            that came. A newer week gives a new tune: swap it in at bar 0 or bar 128, which both begin with today's
//         thenNow: true      both in one pattern: the week, and from bar score.nowAt on the now piece (score.nowScore), looping
//         demo: metric       A DEMO of one reading (flow, trend, rain, mud, oxygen, temp; any other throws): 5 bars, 12.5 s, once
//         prevMode           the scale being heard (kept unless the water moved 0.75 C past its edge)
//         ftype              'ladder' | '24db' (when the ladder worklet cannot load; or set HB_FTYPE);  mix: { part: level }
// Analyser ids (.analyze): 1 Rosman, 2 Fletcher, 3 Asheville bass, 4 Marshall, 5 chords, 6 water, 7 drums, 8 bells.
//
// SCORE. Arrays have one entry per bar (index = cycle, or cycle - nowAt, modulo bars).
//   why[bar]      the engine's own reasons, the one place to write sentences from, each true of its bar: { groove, grooveWhy, trend,
//                 trendWhy, level (1 to 5, how full it was asked to be), levelName (what plays in it: 'the band', 'everyone' for the
//                 band and a second voice, or a list), scale, scaleWhy, season, colour, lead (gauge) and leadWhy (null when nobody
//                 has the tune), tune: { gauge, from, to, day }, key ('D', 'D#' and 'E' in the key lifts, null in low water: no home), guess }.
//                 groove is still, walk, ease, drive, flood (high water), half, sway, trickle, pulse, drift or dub; in a real flood
//                 surge, deluge or wake
//                 trend and trendWhy are the day's move, and in a climb the move since the river left its low. A demo is about no real
//                 day: there trendWhy and scaleWhy are null
//   hearing[bar]  the parts heard in it, by name: tune, second voice, chords, bass, arpeggio, light drums, drums
//   meters        { flow, trend, rain, mud, oxygen, temp: { value[bar], fill[bar] 0 to 1 } }, null where there is no sensor (rain: none
//                 before October 2009). trend is the figure in trendWhy; temp is the two-week mean that picks the scale, not the hour's
//                 reading; mud's fill is how far the filters have closed
//   leader[bar]   the gauge whose turn it is;  speaker[bar] the same, but null when nobody has the tune
//   demo          { metric, name, unit, parts (analyser ids to light up), line, valueAt[sixteenth], fillAt[sixteenth] }
//   hourOf[bar]   the hour of data a bar shows;  traceOf[bar] [from, to], the stretch of the flow line its tune is drawn from
//   themes        each day's tune on its own hours, to draw over the flow line;  tune: the notes the lead plays, bar by bar
//   scales[bar]   the scale a bar is in: mode, except in a flood
//   section, phraseStart, level, groove, band, trend, chord ('A#maj7', 'G > A7'; sharps only), chordRoot, chordPcs, bass, up
//   (1 or 2 while the key is lifted that many half tones), light, mud, rain, aboveNormal, drums, taurus, home, crests, guess, hourOfDay, staff, events
var HB_FTYPE = 'ladder'; // a page without the ladder worklet sets '24db'; buildPiece then remaps every ladder filter

// THE SIX READINGS: what each one controls (score.demo, the meters on the page and the tests all read this table)
var HB_METRICS = {
  flow: { name: 'Flow', unit: 'cfs', controls: 'size of the band', parts: [1, 2, 3, 4, 5, 7], line: 'The higher the river, the bigger the band. Floods play minor.' },
  trend: { name: 'Trend', unit: '% in a day', controls: 'which way chords move', parts: [3, 5, 4], line: 'Rising water climbs. Falling water steps down.' },
  rain: { name: 'Rain', unit: 'in an hour', controls: 'drops of sound', parts: [6], line: 'Rain adds drops. More rain, more drops.' },
  mud: { name: 'Mud', unit: 'FNU', controls: 'how dark it sounds', parts: [1, 2, 3, 4, 5], line: 'Mud makes every voice darker.' },
  oxygen: { name: 'Oxygen', unit: 'mg/L', controls: 'how bright chords are', parts: [5], line: 'More oxygen makes the chords brighter.' },
  temp: { name: 'Temperature', unit: 'C', controls: 'minor or major', parts: [1, 2, 4, 5], line: 'Cold water plays minor. Warm water plays major.' },
};

// ---------------------------------------------------------------------------------------------------------------
// VOICES. One envelope and one vibrato per note, 1 to 4 oscillators summed before the filter (Minimoog topology), a few
// cents of analog drift. osc: [wave, octave, cents, level]; p25 / p12 are band-limited pulse waves (the chip sounds).
// vib: [Hz, cents, delay s]: it fades in on held notes, the way a player does it.
var HB_VOICES = {
  // the four gauges: these never change, so a voice can be learned
  hb_whistle: { drift: 3, level: 0.36, vib: [5.4, 13, 0.26], osc: [['triangle', 0, 0, 1], ['sine', -1, 0, 0.35], ['p25', 0, 5, 0.2]] }, // Rosman
  hb_lead: { drift: 3, level: 0.34, vib: [5.1, 14, 0.26], osc: [['sawtooth', 0, -5, 0.6], ['sawtooth', 0, 6, 0.6], ['square', -1, 0, 0.3], ['triangle', 0, 0, 0.5]] }, // Fletcher
  hb_reed: { drift: 2, level: 0.36, vib: [4.8, 11, 0.28], osc: [['square', 0, 0, 0.7], ['triangle', 0, 4, 0.8], ['sine', -1, 0, 0.4]] }, // Marshall, when it has the tune
  hb_pluck: { drift: 2, level: 0.34, osc: [['sawtooth', 0, 0, 1], ['square', 0, 6, 0.3]] }, // Marshall, answering
  hb_bass: { drift: 1.5, level: 0.36, osc: [['sawtooth', 0, -4, 1], ['square', 0, 4, 0.5], ['sine', 0, 0, 0.8]] }, // Asheville
  hb_taurus: { drift: 1, level: 0.3, osc: [['sawtooth', 0, -6, 1], ['sawtooth', 0, 6, 1], ['square', 1, 0, 0.25]] }, // flood pedal
  // arpeggios and chords: one of each per season (see HB_COLOURS)
  hb_chip: { drift: 1, level: 0.3, osc: [['p25', 0, 0, 1], ['triangle', 0, 0, 0.5]] }, // winter arpeggio, and the run when a crest arrives
  hb_pad: { drift: 3, level: 0.3, osc: [['sawtooth', 0, -8, 0.8], ['sawtooth', 0, 8, 0.8], ['triangle', -1, 0, 0.4]] }, // strings
  hb_harp: { drift: 1, level: 0.34, osc: [['triangle', 0, 0, 1], ['p12', 0, 3, 0.4], ['sine', 1, 0, 0.25]] }, // spring
  hb_banjo: { drift: 1.5, level: 0.3, osc: [['p12', 0, 0, 1], ['sawtooth', 0, 5, 0.45]] }, // autumn
  hb_squeeze: { drift: 2, level: 0.3, osc: [['p25', 0, -7, 0.8], ['p25', 0, 7, 0.8], ['sine', -1, 0, 0.3]] }, // autumn chords: a squeeze box
  hb_organ: { drift: 0.5, level: 0.32, osc: [['sine', 0, 0, 1], ['sine', 1, 0, 0.7], ['sine', 1.585, 0, 0.45], ['p25', 0, 2, 0.12]] }, // summer chords
  hb_hollow: { drift: 3, level: 0.32, osc: [['triangle', 0, -5, 1], ['triangle', 0, 5, 0.8], ['sine', 1.585, 0, 0.12]] }, // low water: an empty drone
  hb_roll: { drift: 2, level: 0.3, osc: [['sawtooth', 0, -5, 0.8], ['p25', 0, 5, 0.7]] }, // storms: the rolling sequence
  hb_air: { drift: 4, level: 0.3, osc: [['sine', 0, -4, 1], ['triangle', 0, 5, 0.5]] }, // oxygen: the octave above the chords
  // a flood: the chords shake like strings under a fast bow (trem: [Hz, how deep]; 12.8 Hz is 32 to the bar), and the water runs on a low saw
  hb_dread: { drift: 4, level: 0.34, trem: [12.8, 0.6], osc: [['sawtooth', 0, -9, 0.8], ['sawtooth', 0, 9, 0.8], ['square', -1, 0, 0.35]] },
  hb_churn: { drift: 2, level: 0.32, osc: [['sawtooth', 0, -6, 1], ['square', -1, 0, 0.5]] },
};
var HB_FM = { // struck, two sines: [the second one's ratio, how far it bends the first, for how long s, how much of that stays]
  hb_keys: [1, 1.5, 0.35, 0.25], // spring chords: electric piano
  hb_marimba: [4, 0.6, 0.05, 0.02], // summer arpeggio
  hb_box: [5, 0.35, 0.12, 0.08], // midwinter arpeggio: a music box
  hb_glass: [3.5, 0.9, 0.5, 0.05], // low water: a wet finger on a glass
};

// The few Strudel names the engine needs: globals in strudel.cc and the harness; window.strudel in a page (so the
// score can be built before initStrudel() copies them onto globalThis).
function hbLib() {
  var W = typeof strudel !== 'undefined' ? strudel : {};
  var or = function (v, k) { return v !== undefined ? v : W[k]; };
  return {
    stack: or(typeof stack !== 'undefined' ? stack : undefined, 'stack'),
    Pattern: or(typeof Pattern !== 'undefined' ? Pattern : undefined, 'Pattern'),
    Hap: or(typeof Hap !== 'undefined' ? Hap : undefined, 'Hap'),
    TimeSpan: or(typeof TimeSpan !== 'undefined' ? TimeSpan : undefined, 'TimeSpan'),
    Fraction: or(typeof Fraction !== 'undefined' ? Fraction : undefined, 'Fraction'),
    registerSound: or(typeof registerSound !== 'undefined' ? registerSound : undefined, 'registerSound'),
    getAudioContext: or(typeof getAudioContext !== 'undefined' ? getAudioContext : undefined, 'getAudioContext'),
    getSuperdoughAudioController: or(typeof getSuperdoughAudioController !== 'undefined' ? getSuperdoughAudioController : undefined, 'getSuperdoughAudioController'),
  };
}
// ---- building blocks for the voices: plain Web Audio nodes, native oscillators, freed when the note has rung out ----
function hbPulse(ac, duty) { // a band-limited pulse wave, made once per audio context
  var store = ac.__hbWaves || (ac.__hbWaves = {});
  if (!store[duty]) {
    var n = 40, re = new Float32Array(n), im = new Float32Array(n);
    for (var k = 1; k < n; k++) { re[k] = 2 / (k * Math.PI) * Math.sin(2 * Math.PI * k * duty); im[k] = 2 / (k * Math.PI) * (1 - Math.cos(2 * Math.PI * k * duty)); }
    store[duty] = ac.createPeriodicWave(re, im);
  }
  return store[duty];
}
function hbNoise(ac) { // one second and a half of white noise, shared
  if (!ac.__hbNoise) {
    var b = ac.createBuffer(1, Math.round(ac.sampleRate * 1.5), ac.sampleRate), d = b.getChannelData(0), x = 12345;
    for (var i = 0; i < d.length; i++) { x = (x * 1103515245 + 12345) % 2147483648; d[i] = x / 1073741824 - 1; }
    ac.__hbNoise = b;
  }
  return ac.__hbNoise;
}
function hbDone(src, nodes, onended) { src.onended = function () { nodes.forEach(function (n) { try { n.disconnect(); } catch (e) {} }); onended(); }; }
var hbFreq = function (v, dflt) { return v.freq || 440 * Math.pow(2, ((typeof v.note === 'number' ? v.note : dflt) - 69) / 12); };

function hbTone(ac, spec, t, v, onended) { // a pitched note
  var f = hbFreq(v, 48), dur = v.duration, a = Math.max(0.002, v.attack || 0.002), d = Math.max(0.01, v.decay || 0.1);
  var s = v.sustain == null ? 0.7 : Math.max(0.0001, v.sustain), r = Math.max(0.02, v.release || 0.05), end = t + dur, off = end + r * 2.1;
  var env = new GainNode(ac, { gain: 0 }), nodes = [env], srcs = [], total = 0, lfo = null, lfoG = null, out = env;
  spec.osc.forEach(function (o) { total += o[3]; });
  var peak = spec.level * 1.3 / Math.max(1.3, total);
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(peak, t + a);
  env.gain.setTargetAtTime(peak * s, t + a, d / 3);
  if (end > t + a) env.gain.setTargetAtTime(0, end, r / 3.2); else env.gain.setTargetAtTime(0, t + a, r / 3.2);
  if (spec.vib && dur > spec.vib[2] + 0.15) {
    lfo = new OscillatorNode(ac, { frequency: spec.vib[0] * (0.97 + 0.06 * Math.random()) }); lfoG = new GainNode(ac, { gain: 0 });
    lfoG.gain.setValueAtTime(0, t + spec.vib[2]); lfoG.gain.linearRampToValueAtTime(spec.vib[1], t + spec.vib[2] + 0.45);
    lfo.connect(lfoG); lfo.start(t); lfo.stop(off); nodes.push(lfo, lfoG); srcs.push(lfo);
  }
  spec.osc.forEach(function (o) {
    var osc = new OscillatorNode(ac, { frequency: f * Math.pow(2, o[1]) }), c = o[2] + (Math.random() * 2 - 1) * spec.drift;
    if (o[0] === 'p25' || o[0] === 'p12') osc.setPeriodicWave(hbPulse(ac, o[0] === 'p25' ? 0.25 : 0.125)); else osc.type = o[0];
    if (v.glide) { osc.detune.setValueAtTime(c + 100 * v.glide, t); osc.detune.linearRampToValueAtTime(c, t + (v.gtime || 0.06)); } else osc.detune.value = c;
    if (lfoG) lfoG.connect(osc.detune);
    var g = o[3] === 1 ? env : new GainNode(ac, { gain: o[3] });
    osc.connect(g); if (g !== env) { g.connect(env); nodes.push(g); }
    osc.start(t); osc.stop(off); nodes.push(osc); srcs.push(osc);
  });
  if (spec.trem) {
    var bow = new OscillatorNode(ac, { frequency: spec.trem[0] }), deep = new GainNode(ac, { gain: spec.trem[1] / 2 });
    out = new GainNode(ac, { gain: 1 - spec.trem[1] / 2 }); bow.connect(deep); deep.connect(out.gain); env.connect(out); bow.start(t); bow.stop(off); nodes.push(bow, deep, out); srcs.unshift(bow);
  }
  hbDone(srcs[srcs.length - 1], nodes, onended);
  return { node: out, stop: function (x) { srcs.forEach(function (o) { try { o.stop(x); } catch (e) {} }); } };
}
function hbHit(ac, t, len, parts, onended) { // percussion: parts of { f0, f1, sweep, type } or { noise, type, f, q, f1 }, each with gain, a, d
  var out = new GainNode(ac, { gain: 1 }), nodes = [out], srcs = [];
  parts.forEach(function (p) {
    var g = new GainNode(ac, { gain: 0 }), src, tail = g; nodes.push(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p.gain, t + (p.a || 0.001)); g.gain.setTargetAtTime(0, t + (p.a || 0.001) + (p.hold || 0), p.d / 3);
    if (p.noise) {
      src = new AudioBufferSourceNode(ac, { buffer: hbNoise(ac), loop: true });
      var bq = new BiquadFilterNode(ac, { type: p.type, frequency: p.f, Q: p.q || 0.7 }); nodes.push(bq);
      if (p.f1) { bq.frequency.setValueAtTime(p.f, t); bq.frequency.exponentialRampToValueAtTime(p.f1, t + len); }
      src.connect(bq); bq.connect(g); src.start(t, (t * 7.3) % 1.4);
    } else {
      src = new OscillatorNode(ac, { type: p.type || 'sine', frequency: p.f0 });
      if (p.f1) { src.frequency.setValueAtTime(p.f0, t); src.frequency.exponentialRampToValueAtTime(p.f1, t + p.sweep); }
      src.connect(g); src.start(t);
    }
    src.stop(t + len); tail.connect(out); nodes.push(src); srcs.push(src);
  });
  hbDone(srcs[0], nodes, onended);
  return { node: out, stop: function (x) { srcs.forEach(function (o) { try { o.stop(x); } catch (e) {} }); } };
}
function hbFM(ac, spec, t, v, onended) { // a struck note
  var f = hbFreq(v, 60), end = t + v.duration, r = Math.max(0.02, v.release || 0.1), off = end + 2.1 * r, bend = f * spec[0] * spec[1];
  var c = new OscillatorNode(ac, { frequency: f }), m = new OscillatorNode(ac, { frequency: f * spec[0] }), mg = new GainNode(ac, { gain: 0 }), env = new GainNode(ac, { gain: 0 });
  mg.gain.setValueAtTime(bend, t); mg.gain.setTargetAtTime(bend * spec[3], t + 0.004, spec[2] / 2); m.connect(mg); mg.connect(c.frequency); c.connect(env);
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.34, t + 0.004); env.gain.setTargetAtTime(0.34 * (v.sustain || 0), t + 0.004, Math.max(0.02, v.decay || 0.3) / 3); env.gain.setTargetAtTime(0, Math.max(end, t + 0.01), r / 3.2);
  c.start(t); m.start(t); c.stop(off); m.stop(off); hbDone(c, [c, m, mg, env], onended);
  return { node: env, stop: function (x) { try { c.stop(x); m.stop(x); } catch (e) {} } };
}
var HB_HITS = { // name -> (value) -> [length s, parts]
  hb_kick: function () { return [0.5, [{ f0: 185, f1: 52, sweep: 0.07, gain: 0.9, d: 0.26 }, { type: 'triangle', f0: 900, f1: 110, sweep: 0.03, gain: 0.42, d: 0.05 }]]; },
  hb_snare: function () { return [0.26, [{ noise: 1, type: 'bandpass', f: 1900, q: 0.6, gain: 0.8, d: 0.15 }, { type: 'triangle', f0: 250, f1: 180, sweep: 0.05, gain: 0.45, d: 0.09 }]]; },
  hb_brush: function () { return [0.2, [{ noise: 1, type: 'bandpass', f: 3000, q: 0.4, gain: 0.55, a: 0.014, d: 0.1 }]]; },
  hb_hat: function (v) { var o = v.open ? 0.22 : 0.05; return [o * 1.6 + 0.02, [{ noise: 1, type: 'highpass', f: 6500, q: 0.7, gain: 0.5, d: o }]]; },
  hb_shaker: function (v) { return [0.12, [{ noise: 1, type: 'bandpass', f: v.grain || 4600, q: 0.9, gain: 0.6, a: 0.018, d: 0.06 }]]; }, // grain: thick mud shakes gravel, not sand
  hb_rim: function () { return [0.09, [{ type: 'triangle', f0: 820, f1: 620, sweep: 0.01, gain: 0.6, d: 0.045 }, { noise: 1, type: 'bandpass', f: 2600, q: 1.2, gain: 0.3, d: 0.02 }]]; },
  hb_tom: function (v) { var f = hbFreq(v, 45); return [0.4, [{ f0: f * 1.7, f1: f, sweep: 0.09, gain: 0.8, d: 0.26 }, { noise: 1, type: 'bandpass', f: 900, q: 0.8, gain: 0.15, d: 0.04 }]]; },
  hb_conga: function (v) { var f = hbFreq(v, 55); return [0.24, [{ f0: f * 1.35, f1: f, sweep: 0.03, gain: 0.8, d: 0.15 }, { noise: 1, type: 'bandpass', f: 1500, q: 1, gain: 0.25, d: 0.02 }]]; },
  hb_drop: function (v) { var f = hbFreq(v, 62); return [0.16, [{ f0: f * 1.8, f1: f, sweep: 0.035, gain: 0.6, a: 0.002, d: 0.1 }]]; },
  hb_wash: function (v) { // water breaking over a rock: the crash cymbal of this band. With rise: a swell that lands on the next bar line
    var n = v.duration; return v.rise ? [n, [{ noise: 1, type: 'bandpass', f: 350, f1: 3800, q: 0.8, gain: 0.5, a: n * 0.94, d: 0.05 }]]
      : [2.4, [{ noise: 1, type: 'bandpass', f: 5200, f1: 700, q: 0.5, gain: 0.6, a: 0.004, d: 1.5 }]]; },
  // a flood: a drum the size of a room (with enough in its middle for a phone), a wave that breaks low, and the river heaving
  hb_boom: function (v) { var f = hbFreq(v, 38); return [2, [{ f0: f * 2, f1: f * 0.75, sweep: 0.4, gain: 0.42, d: 0.45 }, { type: 'triangle', f0: f * 8, f1: f * 2.4, sweep: 0.18, gain: 0.7, d: 0.4 }, { noise: 1, type: 'bandpass', f: 1500, f1: 260, q: 0.5, gain: 0.95, a: 0.003, d: 0.55 }]]; },
  hb_taiko: function (v) { var f = hbFreq(v, 45); return [0.6, [{ f0: f * 1.8, f1: f, sweep: 0.08, gain: 0.35, d: 0.3 }, { type: 'triangle', f0: f * 5, f1: f * 2.5, sweep: 0.06, gain: 0.5, d: 0.16 }, { noise: 1, type: 'bandpass', f: 1000, q: 0.7, gain: 0.5, d: 0.07 }]]; },
  hb_break: function () { return [3.4, [{ noise: 1, type: 'bandpass', f: 1800, f1: 350, q: 0.5, gain: 0.8, a: 0.03, d: 2.4 }]]; },
  hb_heave: function (v) { var n = v.duration; return [n, [{ noise: 1, type: 'bandpass', f: 380, f1: 950, q: 0.6, gain: 0.8, a: n * 0.55, d: n * 0.3 }]]; },
};
function hbBell(ac, t, v, onended) { // two-operator FM, low and round
  var f = hbFreq(v, 57), out = new GainNode(ac, { gain: 0 }), c = new OscillatorNode(ac, { frequency: f }), m = new OscillatorNode(ac, { frequency: f * 2 });
  var mg = new GainNode(ac, { gain: 0 }), len = 4.8;
  mg.gain.setValueAtTime(f * 1.6, t); mg.gain.setTargetAtTime(0, t, 0.35); m.connect(mg); mg.connect(c.frequency); c.connect(out);
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.34, t + 0.004); out.gain.setTargetAtTime(0, t + 0.004, 0.75);
  c.start(t); m.start(t); c.stop(t + len); m.stop(t + len); hbDone(c, [c, m, mg, out], onended);
  return { node: out, stop: function (x) { try { c.stop(x); m.stop(x); } catch (e) {} } };
}
function hbDuck(t, how) { // the kick leans on the chords, the arpeggio and the tune: { orbit: [how far, back after s] }, to the sample
  var L = hbLib(), desk = L.getSuperdoughAudioController && L.getSuperdoughAudioController(), all = (desk && desk.nodes) || {};
  Object.keys(all).forEach(function (key) { // orbit 5 is '5', or '5/5', '5/8' on a page that gives every part its own channel
    var d = how[parseInt(key, 10)], g = all[key].output && all[key].output.gain; if (!d || !g) return;
    g.setTargetAtTime(1 - d[0], t, 0.008); g.setTargetAtTime(1, t + 0.05, d[1] / 3);
  });
}
function hbRegisterVoices() {
  var L = hbLib(), getAC = L.getAudioContext;
  if (typeof L.registerSound !== 'function' || typeof getAC !== 'function') return false;
  var add = function (name, play) { L.registerSound(name, function (t, value, onended) { return play(getAC(), t, value, onended); }, { type: 'synth', prebake: true }); };
  Object.keys(HB_VOICES).forEach(function (name) { add(name, function (ac, t, v, done) { if (name === 'hb_dread') hbOpen(t, v.duration); return hbTone(ac, HB_VOICES[name], t, v, done); }); });
  Object.keys(HB_FM).forEach(function (name) { add(name, function (ac, t, v, done) { return hbFM(ac, HB_FM[name], t, v, done); }); });
  Object.keys(HB_HITS).forEach(function (name) { add(name, function (ac, t, v, done) { if (v.duck) hbDuck(t, v.duck); var h = HB_HITS[name](v); return hbHit(ac, t, h[0], h[1], done); }); });
  add('hb_bell', hbBell);
  return true;
}

// The limiter's threshold (dBFS) and the trim that goes with it. At -6 it flattened floods, so their chords open it while they sound
var HB_LIMIT = { day: [-6, 0.68], flood: [-3.5, 0.795] };
function hbOpen(t, len) {
  var L = hbLib(), desk = L.getSuperdoughAudioController && L.getSuperdoughAudioController(), dg = desk && desk.output && desk.output.destinationGain, lim = dg && dg.__hbLimiter;
  if (lim) [lim.comp.threshold, lim.trim.gain].forEach(function (p, i) { p.cancelScheduledValues(t); p.setTargetAtTime(HB_LIMIT.flood[i], t, 0.03); p.setTargetAtTime(HB_LIMIT.day[i], t + len + 2.7, 0.1); }); // (a bar more: not every bar strikes a chord)
}

// MASTER: superdough has no limiter. Splice one between its output gain and the speakers. Call after the AudioContext
// exists; safe to repeat.
function hbInstallLimiter() {
  var L = hbLib();
  if (typeof L.getSuperdoughAudioController !== 'function' || typeof L.getAudioContext !== 'function') return false;
  var ac = L.getAudioContext(), out = L.getSuperdoughAudioController().output, dg = out && out.destinationGain;
  if (!dg) return false;
  if (dg.__hbLimiter) return true;
  // a DynamicsCompressor adds automatic makeup gain ((full-range gain)^-0.6 = +3.4 dB here); the trim cancels it, so the
  // limiter is transparent below -6 dBFS and holds louder passages near -6 dBFS (transients a little above)
  var comp = new DynamicsCompressorNode(ac, { threshold: HB_LIMIT.day[0], knee: 1, ratio: 20, attack: 0.002, release: 0.2 });
  var trim = new GainNode(ac, { gain: HB_LIMIT.day[1] });
  dg.disconnect(); dg.connect(comp); comp.connect(trim); trim.connect(ac.destination);
  dg.__hbLimiter = { comp: comp, trim: trim };
  return true;
}

// A pattern from a list of timed events {b, e (cycles), v (value)}; binary-searched, so a week-long score costs the
// scheduler the same as a one-bar loop. Starts at cycle from, and loops every n cycles when loop is true. Times are kept
// to a millionth of a bar: a longer decimal makes Fraction() search for hundreds of milliseconds.
function hbEvents(evs, n, loop, from0) {
  var L = hbLib(), TimeSpan = L.TimeSpan, Fraction = L.Fraction, Hap = L.Hap, Pattern = L.Pattern, F0 = from0 || 0;
  var tidy = function (x) { return Math.round(x * 1e6) / 1e6; };
  evs = evs.map(function (e) { return { b: tidy(e.b), e: tidy(e.e), v: e.v }; }).sort(function (x, y) { return x.b - y.b; });
  var B = evs.map(function (e) { return e.b; }), maxLen = 0;
  evs.forEach(function (e) { maxLen = Math.max(maxLen, e.e - e.b); });
  return new Pattern(function (state) {
    var span = state.span, qb0 = span.begin.valueOf() - F0, qe0 = span.end.valueOf() - F0, out = [];
    var p0 = loop ? Math.floor(qb0 / n) : 0, p1 = loop ? Math.floor((qe0 - 1e-9) / n) : 0;
    if (F0) p0 = Math.max(0, p0); // nothing before the start
    for (var p = p0; p <= p1; p++) {
      var off = p * n, qb = qb0 - off, qe = qe0 - off, lo = 0, hi = evs.length, from = qb - maxLen;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (B[mid] < from) lo = mid + 1; else hi = mid; }
      for (var k = lo; k < evs.length && (B[k] < qe || (qe === qb && B[k] === qb)); k++) {
        var e = evs[k];
        if (e.e <= qb) continue;
        var whole = new TimeSpan(Fraction(tidy(e.b + off + F0)), Fraction(tidy(e.e + off + F0)));
        var part = new TimeSpan(e.b >= qb ? whole.begin : span.begin, e.e <= qe ? whole.end : span.end);
        out.push(new Hap(whole, part, Object.assign({}, e.v)));
      }
    }
    return out;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// THE BOOK: what is written by hand. The river chooses from it.
// Chords, one bar each (a comma splits a bar in half). Tune progressions come in pairs: the first ends open, the second
// comes home to D. flat / rise / fall: what Asheville's water does that day (rising basses climb, falling ones descend).
// dry: the same for low water. No chord is D, so the music never gets home; in the cold scale it stays round A and E minor. home: the four bars in which the river comes
// back into its usual range, and D is reached at last.
var HB_CHORDS = {
  dorian: {
    flat: [['Dm7 F C G', 'Dm7 F C,G Dm'], ['Dm7 G Dm7 C', 'Dm7 G F,G Dm'], ['Dm7 Am7 F C', 'Dm7 Am7 F,C Dm']],
    rise: [['Dm7 Em7 F G', 'Dm7 Em7 F,G Dm'], ['Dm7 F G Am7', 'Dm7 F G,A7 Dm']],
    fall: [['Dm7 C G/B Bbmaj7', 'Dm7 C G/B,A7 Dm'], ['Dm7 Dm7/C G/B Bbmaj7', 'Dm7 Dm7/C Bbmaj7,A7 Dm'], ['Dm7 C Am7 G', 'Dm7 C Am7,G Dm']],
    bridge: [['Fmaj7 G Em7 Am7', 'Fmaj7 G A7sus4,A7 Dm'], ['Bbmaj7 C Dm7 F', 'Bbmaj7 C Bbmaj7,C Dm'], ['Am7 G Fmaj7 Em7', 'Am7 G F,G Dm']],
    night: ['Dm9 Dm9 Fmaj7 Fmaj7', 'Dm9 G/D Dm9 G/D', 'Bbmaj7 Bbmaj7 Dm9 Dm9'],
    dawn: ['Bb C Am7 A7sus4,A7', 'F G Am7 A7sus4,A7', 'Gm7 Am7 Bbmaj7 C'],
    dry: { flat: [['Am Am Em Em', 'Am Am F Em'], ['Em Em Am Am', 'Em Em C Am']], rise: [['Am C Em F', 'Am C Em Am'], ['Em F G Am', 'Em F G Em']], fall: [['Em C Am Am', 'Em C Am Em'], ['G Em Am Em', 'G Em Am Am']] }, dryNight: ['Am Am Em Em', 'Am Am F Em'], dryDawn: ['F F Em Am', 'Am C Em Am'],
    home: 'F G A7sus4,A7 Dm',
  },
  mixolydian: {
    flat: [['D C G/B G', 'D C G,A D'], ['D Am7 C G', 'D Am7 C,G D'], ['D G Em7 C', 'D G C,A7 D']],
    rise: [['D Em7 D/F# G', 'D Em7 G,A D'], ['D D/F# G C', 'D D/F# G,A D']],
    fall: [['D D/C G/B Gm/Bb', 'D D/C G/B,Gm/Bb D'], ['D C Bm7 G', 'D C Bm7,A D'], ['D C Am7 G', 'D C Am7,G D']],
    bridge: [['G Bm7 C Am7', 'G Bm7 C,A7 D'], ['Em7 G C D', 'Em7 G A7sus4,A7 D'], ['Bm7 Am7 G C', 'Bm7 Am7 G,A D']],
    night: ['Dadd9 Dadd9 Cmaj7 Cmaj7', 'Dadd9 Am7/D Dadd9 Am7/D', 'Gmaj7 Gmaj7 Dadd9 Dadd9'],
    dawn: ['Em7 G C A7sus4,A7', 'G Am7 C A7sus4,A7', 'Am7 Bm7 C A'],
    dry: { flat: [['G G C C', 'G G Am C'], ['C C G G', 'C C Am G']], rise: [['Am C Em G', 'Am C G C'], ['C Em G G', 'C Em G C']], fall: [['G Em C C', 'G Em Am C'], ['G G Em Am', 'G G Em C']] }, dryNight: ['G G C C', 'C C G G'], dryDawn: ['C C Em G', 'G G Am C'],
    home: 'G Am7 A7sus4,A7 D',
  },
  ionian: {
    flat: [['D A/C# Bm7 G', 'D A/C# G,A D'], ['D Bm7 G A', 'D Bm7 G,A D'], ['D G Bm7 A', 'D G Em7,A D']],
    rise: [['D Em7 D/F# G', 'D Em7 G,A D'], ['D D/F# G A', 'D D/F# G,A D']],
    fall: [['D A/C# Bm7 D/A', 'D A/C# Bm7,A7 D'], ['D A/C# C G/B', 'D A/C# C,A7 D'], ['G D/F# Em7 A', 'G D/F# Em7,A D']],
    bridge: [['Gmaj7 A F#m7 Bm7', 'Gmaj7 A G,A D'], ['Bm7 F#m7 G A', 'Bm7 F#m7 Em7,A7 D'], ['Em7 A F#m7 G', 'Em7 A G,A D']],
    night: ['Dadd9 Dadd9 Gmaj7 Gmaj7', 'Bm7 Bm7 Gmaj7 Gmaj7', 'Gmaj7 Dadd9 Gmaj7 Dadd9'],
    dawn: ['Em7 F#m7 G A7sus4,A7', 'G A Bm7 A7sus4,A7', 'Bm7 A G A'],
    dry: { flat: [['G G A A', 'G G Bm A'], ['Em Em G G', 'Em Em Bm G']], rise: [['Bm Em G A', 'Bm Em A G'], ['Em G G A', 'Em G Bm G']], fall: [['G Em Bm A', 'G Em A G'], ['G G Em A', 'G G Bm A']] }, dryNight: ['G G A A', 'Em Em G G'], dryDawn: ['Em Em G A', 'Bm Bm A G'],
    home: 'G Em7 A7sus4,A7 D',
  },
  lydian: {
    flat: [['Dmaj7 E C#m7 F#m7', 'Dmaj7 E Bm7,A D'], ['D F#m7 E Bm7', 'D F#m7 E,A D'], ['D Bm7 E A', 'D Bm7 E,A D']],
    rise: [['D E F#m7 A', 'D E F#m7,A D'], ['D F#m7 A Bm7', 'D F#m7 A D']],
    fall: [['D A/C# Bm7 A', 'D A/C# Bm7,A7 D'], ['D E/D C#m7 Bm7', 'D E/D C#m7,A7 D']],
    bridge: [['F#m7 E Bm7 D', 'F#m7 E Bm7,A D'], ['Amaj7 E/G# F#m7 D', 'Amaj7 E/G# Bm7,A D'], ['Bm7 C#m7 D E', 'Bm7 C#m7 E,A D']],
    night: ['Dmaj7 Dmaj7 E/D E/D', 'Dadd9 Dadd9 Bm7 Bm7', 'Bm7 E Bm7 E'],
    dawn: ['Bm7 C#m7 D A7sus4,A7', 'E F#m7 D A', 'Bm7 D E A'],
    dry: { flat: [['E E A A', 'E E Bm A'], ['Bm Bm E E', 'Bm Bm A E']], rise: [['Bm E F#m A', 'Bm E A E'], ['E F#m F#m A', 'E F#m Bm E']], fall: [['F#m E Bm A', 'F#m E A E'], ['E E Bm A', 'E E A E']] }, dryNight: ['E E A A', 'Bm Bm E E'], dryDawn: ['Bm Bm E A', 'E E F#m A'],
    home: 'E Bm7 A7sus4,A7 D',
  },
};
// A flood has its own two pages, whatever the season. phrygian: until the water falls. D and the chord half a tone above it, and never a
// dominant: nothing leads home. aeolian: the flood going down, plain minor.
HB_CHORDS.phrygian = {
  flat: [['Dm Dm Eb Cm', 'Dm Dm Eb,Cm Dm'], ['Dm Eb Cm Dm', 'Dm Eb Cm,Eb Dm'], ['Dm Gm Eb Cm', 'Dm Gm Eb,Cm Dm']],
  rise: [['Dm Eb Dm/F Gm', 'Dm Eb Dm/F,Eb Dm'], ['Dm Eb Gm Cm', 'Dm Eb Gm,Eb Dm']],
  fall: [['Dm Dm/C Gm/Bb Gm', 'Dm Dm/C Gm/Bb,Eb Dm'], ['Dm Cm Eb/Bb Gm', 'Dm Cm Eb/Bb,Cm Dm']],
  bridge: [['Cm Dm Eb Gm', 'Cm Dm Eb,Cm Dm'], ['Gm Eb Cm Dm', 'Gm Eb Cm,Eb Dm'], ['Cm Cm Eb Dm', 'Cm Cm Eb,Cm Dm']],
  night: ['Dm Dm Eb/D Dm', 'Dm Dm Cm Dm', 'Gm Gm Dm Dm'],
  dawn: ['Dm Dm Eb/D Dm/F', 'Cm Dm Dm/F Gm', 'Dm Eb/D Gm Eb'],
  dry: HB_CHORDS.dorian.dry, dryNight: HB_CHORDS.dorian.dryNight, dryDawn: HB_CHORDS.dorian.dryDawn, home: 'Gm Cm Eb Dm',
};
HB_CHORDS.aeolian = {
  flat: [['Dm Bb Gm Am', 'Dm Bb Gm,Am Dm'], ['Dm Am Bb Gm', 'Dm Am Bb,Gm Dm'], ['Dm Gm Dm Am', 'Dm Gm Bb,Am Dm']],
  rise: [['Dm Dm/F Gm Bb', 'Dm Dm/F Gm,Am Dm'], ['Dm Gm Am Bb', 'Dm Gm Bb,Am Dm']],
  fall: [['Dm Dm/C Bb Am', 'Dm Dm/C Bb,Am Dm'], ['Dm Am/C Gm/Bb Am', 'Dm Am/C Gm/Bb,Am Dm']],
  bridge: [['Gm Am Bb Am', 'Gm Am Bb,Gm Dm'], ['Bb Gm Dm Am', 'Bb Gm Bb,Am Dm'], ['Am Bb Gm Dm', 'Am Bb Gm,Am Dm']],
  night: ['Dm Dm Bb Bb', 'Dm Dm Gm Gm', 'Bb Bb Dm Dm'],
  dawn: ['Gm Am Bb Am', 'Bb Gm Am Am', 'Dm Gm Bb Am'],
  dry: HB_CHORDS.dorian.dry, dryNight: HB_CHORDS.dorian.dryNight, dryDawn: HB_CHORDS.dorian.dryDawn, home: 'Gm Bb Am Dm',
};
var HB_QUAL = { '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], m9: [0, 3, 10, 14], '7sus4': [0, 5, 7, 10], sus4: [0, 5, 7],
  sus2: [0, 2, 7], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14] };

var HB_NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Rhythms for a tune, one character per sixteenth: o a new note, - it holds, . a breath. a: the hook; b: its answer, which
// ends long; d: the close. Tunes run a b a d, or a a b d. Chosen by the day's groove, then by the date.
var HB_RHYTHMS = {
  long: [{ a: 'o-----o-o-------', b: 'o---------......', d: 'o---o---o-----..' }, { a: '....o---o---o---', b: 'o-------------..', d: '....o---o-----..' },
    { a: 'o-------o---o---', b: 'o-----------....', d: 'o-----o-o-----..' }],
  walk: [{ a: 'o-----o-o---o---', b: 'o-----o-o-----..', d: 'o-o-o---o-----..' }, { a: 'o---o-o-o---o-o-', b: 'o---o---o-----..', d: 'o---o-o-o-----..' },
    { a: 'o---o---o-o-o---', b: 'o---o---o-----..', d: 'o-o-o---o-----..' }],
  skip: [{ a: 'o--o--o-o---o---', b: 'o--o--o-------..', d: 'o--o--o-o-----..' }, { a: 'o-----o-----o-o-', b: 'o-----o-------..', d: 'o---o-o-------..' },
    { a: 'o--o--o---o-o-o-', b: 'o--o--o-------..', d: 'o--o--o-o-----..' }],
  call: [{ a: '..o-o-o-o---o---', b: '..o-o-o-------..', d: '..o-o---o-----..' }, { a: '....o-o-o---o---', b: '....o-o-o-----..', d: '....o---o-----..' }],
  run: [{ a: 'o-o-o-o-o---o-o-', b: 'o-o-o-o-o-----..', d: 'o---o-o-o-----..' }, { a: 'o-ooo---o-ooo---', b: 'o-ooo-o-o-----..', d: 'o---o---o-----..' },
    { a: 'o---o-o-o-o-o-o-', b: 'o-o-o---o-----..', d: 'o-o-o-o-o-----..' }],
};
// Hooks: the first bar of a tune as steps up and down the scale. The one that lies closest to the day's flow line and its
// chords is taken (a different one on a different day when several fit).
var HB_HOOKS = [[0, 2, 4, 3, 4, 2, 1, 2], [0, 4, 3, 2, 3, 1, 2, 4], [0, 3, 2, 4, 5, 4, 2, 3], [0, 1, 4, 3, 2, 4, 5, 4], [0, 1, 2, 4, 3, 2, 4, 5], [0, 0, 4, 3, 4, 5, 4, 2],
  [0, 2, 1, 4, 3, 2, 1, 2], [0, -1, 0, 2, 4, 2, 0, 1], [0, 2, 4, 2, 1, 0, -1, 0], [0, 4, 2, 1, 0, 2, 1, -1], [0, 3, 1, 0, -1, 1, 0, -2], [0, -3, 0, 1, 2, 0, -1, 0],
  [0, 1, 0, -3, -1, 0, 2, 0], [0, -1, -2, 1, 0, -2, -1, -3], [0, -3, -2, -1, -3, -2, -4, -3], [0, 1, -1, -3, -2, -1, -3, -4], [0, -2, -1, -3, -4, -2, -3, -5],
  [0, 2, 1, -1, 0, -2, -1, -3], [0, -1, -3, 0, -1, -3, -4, -2], [0, -2, 0, -1, -3, -2, -4, -3]];

// Grooves, two bars each. Bass: R root, r root again softer, o octave up, f fifth, a a step into the next chord.
// Arp: which chord tone, counting up. Stab: the chords, struck. Drums: x loud, o soft, X open.
// One groove per state of the river, held for 8 bars; alt is its other face, taken every second day.
var HB_GROOVES = {
  // low water: a heartbeat, a drip, single notes that ring
  still: { tune: ['long', 'call'], bass: ['R---------------', '................'], arp: ['0.......3.......', '....4.......2...'],
    kick: ['o...............', '................'], rim: ['...........o....', '..............o.'],
    alt: { bass: ['R-----------....', '........f-------'], arp: ['..3.......1.....', '0.......5.......'], kick: ['o.........o.....', '................'], rim: ['..............o.', '......o.........'] } },
  // in its usual range
  walk: { tune: ['walk', 'skip'], bass: ['R-----r-R---f-..', 'R-----r-f---a---'], arp: ['0.2.4.2.3.2.4.2.', '0.2.4.2.3.2.1.2.'],
    kick: ['x.......x.......', 'x.....o.x.......'], rim: ['....o.......o...', '....o.......o..o'], shaker: ['..x.o.x.o.x.o.x.', '..x.o.x.o.x.o.x.'],
    alt: { bass: ['R--R--f-..f-o---', 'R--R--f-..f-a---'], arp: ['..0...2...4...2.', '..1...3...4.3.2.'], kick: ['x.....x.....x...', 'x.....x.........'], rim: ['o..o..o...o.o...', 'o..o..o...o.o...'], shaker: ['..x...x...x...x.', '..x...x...x.o.x.'] } },
  // above it and falling
  ease: { tune: ['skip', 'call'], stab: '....x--.....x--.', bass: ['R--r--..r---o---', 'R--r--..f---a---'], arp: ['0..2..4.3..2..1.', '0..2..4.5..4..2.'],
    kick: ['x.........x.....', 'x......o..x.....'], snare: ['........x.......', '........x.......'], hat: ['x.o.x.o.x.o.x.o.', 'x.o.x.o.x.o.x.oo'], shaker: ['..o...o...o...o.', '..o...o...o...o.'],
    alt: { bass: ['R---..r-R--f--o-', 'R---..r-R--f--a-'], arp: ['..2.4.2...2.4.3.', '..2.4.2...3.4.5.'], kick: ['x..x......x.....', 'x..x......x..o..'], snare: ['....x.......x...', '....x.......x...'], hat: ['o.x.o.x.o.x.o.x.', 'o.x.o.x.o.x.oox.'] } },
  // the river jumps: four on the floor, a galloping bass, a sequence that never stops
  drive: { tune: ['run', 'run'], stab: 'x.o.x.o.x.o.x.o.', bass: ['R.rrR.rrR.rrR.rr', 'R.rrR.rrR.rrf.oa'], arp: ['0123012301230123', '0123123423453456'],
    kick: ['x...x...x...x...', 'x...x...x...x.x.'], snare: ['....x.......x...', '....x.......x..o'], hat: ['..X...X...X...X.', '..X...X...X...X.'], tom: ['...o..o....o..o.', '...o..o....o.ooo'],
    alt: { bass: ['R.oR.oR.R.oR.oR.', 'R.oR.oR.R.oR.foa'], arp: ['3210321032103210', '3210432154326543'], tom: ['......o..o....o.', '......o..o..oooo'] } },
  // high water
  flood: { tune: ['run', 'skip'], stab: 'x-.x-.x---o-..o-', bass: ['R--R--o-..R-o---', 'R--R--o-..R-f-a-'], arp: ['0.24.2.40.24.2.4', '0.24.2.45.42.3.1'],
    kick: ['x.....x...x.....', 'x.....x...x..o..'], snare: ['....x.......x...', '....x..o....x...'], hat: ['x.o.x.o.x.o.x.o.', 'x.o.x.o.x.o.x.X.'], shaker: ['..oo..oo..oo..oo', '..oo..oo..oo..oo'],
    alt: { stab: '..x-..x---..x-o-', bass: ['R-r-..o-R-r-..o-', 'R-r-..o-R-r-f-a-'], arp: ['4.2.0.2.4.2.0.2.', '4.2.0.2.5.4.2.1.'], kick: ['x..x..x...x...o.', 'x..x..x...x..x..'] } },
  // a small samba: a clave on the rim and no backbeat. The second time round now, and the warm days of a steady river
  sway: { tune: ['skip', 'call'], stab: 'x--x--x---x-x---', bass: ['R--rf--fR--rf--o', 'R--rf--fR--rf--a'], arp: ['0.2..4.2.3..2.4.', '0.2..4.2.5..4.3.'],
    kick: ['x.....o.x.....o.', 'x.....o.x..o..o.'], rim: ['x..x..x...x..x..', 'x..x..x...x.x...'], brush: ['....x.......x...', '....x.......x..o'], shaker: ['x.oox.oox.oox.oo', 'x.oox.oox.oox.oo'],
    alt: { bass: ['R-----f-R--o--f-', 'R-----f-R--f--a-'], arp: ['4.2..0.2.4..2.0.', '5.3..1.2.4..2.1.'], kick: ['x..o..x.x.....o.', 'x..o..x.x..o....'], rim: ['..x..x..x..x..x.', '..x..x..x..x.x..'] } },
  // a great flood going down, and the change of pace inside other grooves
  half: { tune: ['call', 'long'], bass: ['R-------....f---', 'R-------....a---'], arp: ['0.1.2.3.4.3.2.1.', '0.1.2.3.4.5.4.2.'],
    kick: ['x.........o.....', 'x..........o....'], snare: ['........x.......', '........x.......'], hat: ['o...o...o...o...', 'o...o...o...o...'], shaker: ['..o...o...o...o.', '..o...o...o...o.'],
    alt: { arp: ['0..1..2.3..4..3.', '0..1..2.5..4..2.'], bass: ['R-----..r---f---', 'R-----..r---a---'] } },
};
// THE SEASONS, by water temperature, and the two states of the river that override them. Each gives the band around the tune
// (the four gauges keep their voices all year):
//   arp      its voice; len, decay, sustain, release shape a note; body: how loud behind a tune; lo: higher by so many semitones; hi: its top note;
//            tone: brighter; echo. night: how loud it goes on when the band has gone to bed; hush: the one drum that stays up with it
//   held     the voice that holds the chords and how loud; struck: the voice that strikes them, how loud, and from which
//            fullness on; under: how much of the held chord stays below it; roll: sixteenths between the notes of a chord
//   bass     how loud a bass note is, how it falls away (decay, sustain) and how open it is
//   swing    how late the off sixteenths come;  soft, climb: the arpeggio at night and in a build
//   grooves  what this season plays in place of HB_GROOVES
var HB_COLOURS = {
  winter: { arp: { s: 'hb_chip', len: 1.5, gain: 1, body: 0.62, lo: 0, tone: 1, decay: 0.16, sustain: 0.08, release: 0.09, echo: 0.24 }, held: ['hb_pad', 1], struck: ['hb_pad', 1, 5], under: 0, roll: 0,
    bass: { gain: 1, decay: 0.5, sustain: 0.62, open: 1 }, swing: { walk: 0.16, ease: 0.22, half: 0.2, flood: 0.08 }, night: 0.55, hush: ['rim', 'x.......o...o...'],
    soft: ['0.1.2.3.4.3.2.1.', '0.1.2.3.4.5.4.2.'], climb: ['0242032402420324', '0242032405420342'], grooves: {} },
  // under 6 C, in the past only (now always plays winter): a music box in eighths, a heavy half-time beat
  midwinter: { arp: { s: 'hb_box', len: 3, gain: 0.48, body: 0.85, lo: 7, tone: 2.6, decay: 0.8, sustain: 0.03, release: 0.4, echo: 0.36 }, held: ['hb_pad', 1], struck: ['hb_pad', 1, 5], under: 0, roll: 0,
    bass: { gain: 1.1, decay: 0.9, sustain: 0.55, open: 0.85 }, swing: {}, night: 0.6, hush: ['rim', '........x.......'],
    soft: ['0...2...4...3...', '0...2...4...5...'], climb: ['0.2.4.2.0.3.2.4.', '0.2.4.2.5.4.3.5.'],
    grooves: {
      walk: { arp: ['0...2...4...3...', '0...2...4...5...'], bass: ['R-------r-----f-', 'R-------r-----a-'], kick: ['x...............', 'x.........o.....'], rim: ['........x.......', '........x.....o.'], shaker: ['..o...o...o...o.', '..o...o...o...o.'],
        alt: { arp: ['4...2...0...2...', '5...3...1...2...'], bass: ['R---------r-f---', 'R---------r-a---'], kick: ['x.....o.........', 'x.........x.....'] } },
      ease: { arp: ['0.2...4.3...2...', '0.2...4.5...2...'], bass: ['R-----R-----f---', 'R-----R-----a---'], kick: ['x.........x.....', 'x.....o...x.....'], hat: ['x...o...x...o...', 'x...o...x...o.o.'], shaker: null,
        alt: { arp: ['4.2...0.2...3...', '4.2...0.1...5...'], bass: ['R---R-------f-o-', 'R---R-------f-a-'], kick: ['x..x......x.....', 'x..x......x.....'], snare: ['........x.......', '........x.......'] } },
      flood: { arp: ['0.2...4.3...2...', '0.2...4.5...2...'], stab: 'x-------..x-----', bass: ['R-----R---R-f---', 'R-----R---R-a---'], kick: ['x.........x.x...', 'x.........x..x..'], snare: ['........x.......', '........x......o'], hat: ['x...x...x...x...', 'x...x...x...x.X.'], shaker: null,
        alt: { arp: ['4.2...0.2...3...', '4.2...0.1...5...'], stab: 'x-----x-..x-----', bass: ['R---R-----R-o---', 'R---R-----R-a---'], kick: ['x...x.....x.....', 'x...x.....x..o..'] } },
      half: { arp: ['0...2...4...3...', '0...2...4...5...'], shaker: null, alt: { arp: ['4...2...0...2...', '5...3...1...2...'] } },
    } },
  // mild and warming: a harp in threes, electric piano, brushes
  spring: { arp: { s: 'hb_harp', len: 2, gain: 0.64, body: 0.68, lo: 5, tone: 1.7, decay: 0.5, sustain: 0.05, release: 0.35, echo: 0.3 }, held: ['hb_pad', 0.42], struck: ['hb_keys', 0.66, 1], under: 1, roll: 0.3,
    bass: { gain: 1.2, decay: 0.7, sustain: 0.45, open: 0.9 }, swing: {}, night: 0.6, hush: ['brush', '......x.....o...'], soft: ['0.2.4.0.2.4.0.2.', '4.1.2.4.1.2.4.2.'], climb: ['0240240240240242', '0240240240250543'],
    grooves: {
      walk: { tune: ['skip', 'skip'], stab: 'x-----x-----x---', bass: ['R-----r-----f---', 'R-----r-----a---'], arp: ['0.2.4.0.2.4.3.2.', '1.2.4.1.2.5.4.2.'], kick: ['x.....o.....o...', 'x.....o.....x...'], rim: null, shaker: null, brush: ['...o..x..o..x...', '...o..x..o..x.o.'],
        alt: { stab: 'x-----x---o-----', bass: ['R-----f-----o---', 'R-----f-----a---'], arp: ['4.2.0.4.2.0.1.2.', '5.3.1.4.2.0.1.2.'], kick: ['x..o......x.....', 'x..o......x..o..'], brush: ['....x..o.o..o.x.', '....x..o.o..x.o.'] } },
      ease: { tune: ['skip', 'run'], stab: 'x--x--x-----x---', bass: ['R--r--f-R--r--o-', 'R--r--f-R-r-f-a-'], arp: ['0240240240240242', '0240240240250543'], kick: ['x.....x.....x...', 'x.....x.....x.o.'], snare: null, brush: ['...o..x..o..x..o', '...o..x..o..x.oo'], hat: ['o.o.o.o.o.o.o.o.', 'o.o.o.o.o.o.o.o.'],
        alt: { stab: 'x--x--x--x--x-o-', bass: ['R--f--o-R--f--r-', 'R--f--o-R--f--a-'], arp: ['4204204204204202', '4204204205315342'], kick: ['x..o..x.....x...', 'x..o..x...x.x...'] } },
      flood: { tune: ['skip', 'run'], stab: 'x--x--x---x-----', arp: ['0240240240240242', '0240240240250543'], alt: { stab: 'x--x--x--x--x---', arp: ['4204204204204202', '4204204205315342'], bass: ['R--R--o-R--R--o-', 'R--R--o-R-R-f-a-'] } },
      half: { stab: 'x-----------x---', arp: ['0...2...4...2...', '0...2...5...3...'], snare: null, brush: ['........x.......', '........x.....o.'], alt: { arp: ['4...2...0...2...', '5...3...1...2...'] } },
    } },
  // warm: a marimba off the beat, organ chops, congas, a loose swing
  summer: { arp: { s: 'hb_marimba', len: 1.5, gain: 0.92, body: 0.68, lo: 0, tone: 2, decay: 0.42, sustain: 0, release: 0.12, echo: 0.16 }, held: ['hb_pad', 0.3], struck: ['hb_organ', 0.86, 2], under: 1, roll: 0,
    bass: { gain: 1.6, decay: 0.26, sustain: 0.3, open: 1.15 }, swing: { walk: 0.3, ease: 0.3, half: 0.26, flood: 0.2 }, night: 0.6, hush: ['shaker', 'o.xoo.xoo.xoo.xo'], soft: ['..0..3...2..4...', '..1..3...2..5...'], climb: ['0.24.2.40.24.2.5', '0.24.2.40.35.4.2'],
    grooves: {
      walk: { tune: ['call', 'call'], stab: '..x...x...x...x.', bass: ['R--...r-..f-..o-', 'R--...r-..f-..a-'], arp: ['..2..4...3..2...', '..2..4...5..3.1.'], kick: ['x.......x.......', 'x.......x.....o.'], rim: null, conga: ['....o..x....o.xx', '....o..x....o.x.'], shaker: ['o.xoo.xoo.xoo.xo', 'o.xoo.xoo.xoo.xo'],
        alt: { bass: ['R-..f-..R-..o-..', 'R-..f-..R-..a-..'], arp: ['4..2..1...2..3..', '4..2..1...0..2..'], kick: ['x.....x...o.....', 'x.....x...x.....'], conga: ['..o.x..o..o.x.o.', '..o.x..o..oxx.o.'], shaker: ['x.oox.oox.oox.oo', 'x.oox.oox.oox.oo'], stab: '..x...x...x..x..' } },
      ease: { tune: ['call', 'skip'], stab: '..x...x...x...x.', bass: ['R--r..o-..R-f-o-', 'R--r..o-..R-f-a-'], arp: ['..24..2...43..2.', '..24..2...45..3.'], kick: ['x.....x...x.....', 'x.....x...x...o.'], snare: ['....x.......x...', '....x.......x...'], hat: null, conga: ['..o..oo...o..oo.', '..o..oo...o.oo.x'], shaker: ['ooxoooxoooxoooxo', 'ooxoooxoooxoooxo'],
        alt: { stab: '..x...x...x..x..', bass: ['R-..R-f-..o-R-..', 'R-..R-f-..o-a-..'], arp: ['4..2.42...3.2..1', '4..2.42...5.4..3'], kick: ['x..x......x..o..', 'x..x......x.....'] } },
      flood: { tune: ['call', 'skip'], stab: '..x...x...x...x.', arp: ['0.24.2.40.24.2.5', '0.24.2.40.35.4.2'], conga: ['..o..o....o..oo.', '..o..o....o.oooo'], alt: { stab: '..x...x...x..x..', arp: ['4.20.2.04.20.2.1', '4.20.2.05.42.3.1'], bass: ['R-..R-o-..R-f-o-', 'R-..R-o-..R-f-a-'] } },
      half: { stab: '..x.......x.....', arp: ['..2...4...3...2.', '..2...4...5...3.'], conga: ['......o.....o.o.', '......o.....ooo.'], alt: { arp: ['..4...2...1...2.', '..4...2...0...1.'] } },
    } },
  // mild and cooling: a banjo roll, a squeeze box that chops the backbeat, brushes going like a train
  autumn: { arp: { s: 'hb_banjo', len: 1, gain: 1.42, body: 0.72, lo: 0, tone: 1.2, decay: 0.2, sustain: 0.02, release: 0.1, echo: 0.1 }, held: ['hb_squeeze', 0.8], struck: ['hb_squeeze', 0.77, 3], under: 0.75, roll: 0,
    bass: { gain: 1.5, decay: 0.32, sustain: 0.22, open: 0.85 }, swing: { walk: 0.12, ease: 0.12, half: 0.1, flood: 0.08 }, night: 0.55, hush: ['brush', 'o.o.x.o.o.o.x.o.'], soft: ['0.3.2.4.0.3.2.4.', '0.3.2.4.1.3.2.5.'], climb: ['0324032403240324', '0324032413241325'],
    grooves: {
      walk: { tune: ['walk', 'run'], stab: '....x-......x-..', bass: ['R-----..f-----..', 'R-----..f---a---'], arp: ['0.3.2.4.0.3.2.4.', '0.3.2.4.1.3.2.5.'], kick: ['x.......x.......', 'x.......x.....o.'], rim: null, shaker: null, brush: ['o.o.x.o.o.o.x.oo', 'o.o.x.o.o.o.xooo'],
        alt: { bass: ['R-----r-f-----r-', 'R-----r-f---a---'], arp: ['0.2.4.3.0.2.4.3.', '1.3.5.4.0.2.4.3.'], kick: ['x.....o...x.....', 'x.....o...x..o..'], brush: ['..x.o.xo..x.o.xo', '..x.o.xo..x.oox.'], rim: ['....o.......o...', '....o.......o..o'] } },
      ease: { tune: ['run', 'walk'], stab: '....x-......x-..', bass: ['R---f---R---f---', 'R---f---R-r-f-a-'], arp: ['0324032403240324', '0324032413241325'], kick: ['x...o...x...o...', 'x...o...x...x...'], snare: null, hat: null, shaker: null, brush: ['ooooxoooooooxooo', 'ooooxoooooooxoxo'], rim: ['....x.......x...', '....x.......x...'],
        alt: { bass: ['R---f-r-R---o-f-', 'R---f-r-R---f-a-'], arp: ['0243024302430243', '0243024313541354'] } },
      flood: { tune: ['run', 'walk'], stab: '....x-......x-..', arp: ['0324032403240324', '0324032413241325'], alt: { arp: ['0243024302430243', '0243024313541354'] } },
      half: { stab: '........x---....', arp: ['0...3...2...4...', '0...3...2...5...'], snare: null, brush: ['o...o...x...o...', 'o...o...x...o.o.'], hat: null, alt: { arp: ['4...2...3...0...', '5...2...3...1...'] } },
    } },
  // low water, any season: glass over an empty drone, with a lot of room round it
  drought: { arp: { s: 'hb_glass', len: 6, gain: 0.5, body: 0.8, lo: 5, hi: 76, tone: 2.5, decay: 1.6, sustain: 0.1, release: 0.9, echo: 0.5 }, held: ['hb_hollow', 0.75], struck: ['hb_hollow', 0, 6], under: 0, roll: 0,
    bass: { gain: 0.9, decay: 1.4, sustain: 0.62, open: 0.7 }, swing: {}, night: 0.7, soft: ['0.......3.......', '....4.......2...'], climb: ['0.....2.....4...', '3.....2.....5...'], grooves: {} },
  // the river jumps, any season: a rolling sequence and a short, hard bass; the chords stay the season's
  storm: { arp: { s: 'hb_roll', len: 1, gain: 1.25, body: 0.8, lo: -5, tone: 1.25, decay: 0.14, sustain: 0.12, release: 0.06, echo: 0.12 }, under: 0.6,
    bass: { gain: 1.2, decay: 0.2, sustain: 0.4, open: 1.35 }, swing: {}, soft: ['0.1.2.3.0.1.2.3.', '0.1.2.3.1.2.3.4.'], climb: ['0123012301230123', '0123123423453456'], grooves: {} },
};
// LOW WATER THAT STAYS LOW. A river that is down for weeks would play still for weeks, so from its second day on each day has a
// feel of its own, picked by what the water did that day (factsOf). All of them are as quiet as still and leave as much room: what
// changes is the beat, the voice of the arpeggio, how the bass moves and how the chords sound.
//   low: the bass, two bars (the second only while the chord stays); down: Fletcher sings an octave lower; chop: chords struck, by the
//   season's own voice; colour: what differs from HB_COLOURS.drought, with hush the one soft drum under the thin bars
var HB_LOW = {
  // the water warmed: a slow rocking in threes, on a harp
  sway: { tune: ['skip', 'long'], low: ['R-----f---------', '......f-----....'], arp: ['0.....2.....4...', '......3.....2...'], kick: ['o.....o.........', 'o...............'], brush: ['......o.....o...', '......o.....o.o.'],
    colour: { arp: { s: 'hb_harp', len: 5, gain: 0.62, body: 0.85, lo: 5, hi: 77, tone: 1.8, decay: 0.9, sustain: 0.05, release: 0.5, echo: 0.42 }, hush: ['brush', '......o.....o...'] } },
  // the air in the water, or the little river at Rosman: short runs on a music box, and hardly any bass
  trickle: { tune: ['call', 'long'], low: ['R-----------....', '................'], arp: ['012.............', '........432.....'], shaker: ['....o.......o...', '....o.......o...'],
    colour: { arp: { s: 'hb_box', len: 3, gain: 0.58, body: 0.95, lo: 12, tone: 2.6, decay: 0.7, sustain: 0.03, release: 0.4, echo: 0.5 }, held: ['hb_hollow', 1] } },
  // the big gauges swung: a pulse in the bass, wood against it
  pulse: { tune: ['walk', 'call'], low: ['R--.r--.....r--.', 'R--.r--.....f--.'], arp: ['....0.......2...', '....1.......3...'], kick: ['o...............', 'o.......o.......'], rim: ['....o.......o...', '....o.......o..o'],
    colour: { arp: { s: 'hb_marimba', len: 1.5, gain: 1.2, body: 0.9, lo: 0, hi: 74, tone: 1.8, decay: 0.4, sustain: 0, release: 0.12, echo: 0.3 }, held: ['hb_hollow', 0.75], bass: { gain: 0.95, decay: 0.3, sustain: 0.25, open: 0.9 } } },
  // Asheville fell: no drums, strings, a low tune
  drift: { tune: ['long', 'long'], down: true, low: ['R---------------', '........f-------'], arp: ['............2...', '..........0.....'],
    colour: { arp: { s: 'hb_glass', len: 8, gain: 0.7, body: 0.95, lo: 5, hi: 76, tone: 2.5, decay: 1.8, sustain: 0.1, release: 1, echo: 0.55 }, held: ['hb_pad', 0.85] } },
  // Asheville rose: a dub, the drum on the third beat and the chords after the second and fourth
  dub: { tune: ['call', 'skip'], chop: '....x.......x...', low: ['R--.r-..f---....', 'R--.r-..f---....'], arp: ['........4.......', '............3...'], kick: ['........o.......', '........o.....o.'], rim: ['........o.......', '........o.......'],
    colour: { arp: { s: 'hb_chip', len: 1, gain: 0.7, body: 0.8, lo: 0, hi: 76, tone: 1.2, decay: 0.16, sustain: 0.05, release: 0.1, echo: 0.55 }, under: 0.95, bass: { gain: 1.1, decay: 0.5, sustain: 0.45, open: 0.75 }, hush: ['rim', '........o.......'] } },
};
// A FLOOD, in any season. The bar is still an hour long, but the drums take it at half speed and the water (the arpeggio, low; fast: two notes
// for one when the band is up) at double. surge: on the way up. deluge: at the top and as long as it stays there. wake: going down.
//   boom: the big drum;  toms: how low the others are;  colour: as in HB_COLOURS
var HB_FLOOD = {
  surge: { tune: ['call', 'long'], bass: ['R-r-r-r-R-r-r-r-', 'R-r-r-r-R-r-r-a-'], arp: ['0102010201020102', '0102010201030104'], boom: ['x...............', '................'],
    kick: ['x..o....x..o....', 'x..o....x..o..o.'], tom: ['........o.....o.', '....o...o..o.ooo'],
    alt: { bass: ['R-..r-r-R-..r-r-', 'R-..r-r-R-r-r-a-'], arp: ['2010201020102010', '2010201030104010'], kick: ['x.....o.x.....o.', 'x.....o.x...o.o.'], tom: ['...o......o..o..', '...o..o...o.oooo'] } },
  deluge: { tune: ['long', 'call'], bass: ['R-----------r---', 'R-------R---a---'], arp: ['0121012101210121', '0121012102320343'], boom: ['x...............', '........o.......'],
    kick: ['x.....x.........', 'x.....x...x.....'], snare: ['........x.......', '........x.......'], tom: ['....o.o.....o.oo', '....o.o...x.xxxx'],
    third: { bass: ['R---R-------r---', 'R---R-----R-a---'], arp: ['1012101210121012', '1012101223213432'], kick: ['x.........x.....', 'x...x.....x.....'], tom: ['......o.....o.o.', '..o...o...xx.xxx'] },
    alt: { bass: ['R-------....R---', 'R-----R-----a---'], arp: ['2101210121012101', '2101210132123234'], kick: ['x..x......x.....', 'x..x......x..x..'], tom: ['..o...o...o.o...', '..o...o...xxx.xx'] } },
  wake: { tune: ['long', 'walk'], bass: ['R---------------', 'R-------f-------'], arp: ['0...1...2...1...', '0...1...3...2...'], boom: ['o...............', '................'],
    kick: ['x...............', 'x.........o.....'], tom: ['............o.o.', '..............o.'],
    third: { bass: ['R-----------r---', 'R-----f-----a---'], arp: ['0...2...1...2...', '1...2...3...2...'], kick: ['x.......o.......', 'x.....o.........'], tom: ['......o.......o.', '..........o.o...'] },
    alt: { bass: ['R-------....f---', 'R-----------a---'], arp: ['2...1...0...1...', '3...2...0...1...'], kick: ['x.........o.....', 'x...............'], tom: ['..........o...o.', '............o...'] } },
};
(function () {
  var churn = { s: 'hb_churn', hp: 180, len: 0.9, gain: 1.45, body: 0.85, lo: -9, hi: 65, tone: 3, decay: 0.12, sustain: 0.2, release: 0.05, echo: 0.06, fast: 1 }, none = ['hb_dread', 0, 6];
  var bass = { gain: 0.9, decay: 0.7, sustain: 0.4, open: 1.9 }, hush = ['kick', 'x..o............'];
  HB_FLOOD.surge.colour = { arp: churn, held: ['hb_dread', 1], struck: none, under: 0, roll: 0, bass: bass, swing: {}, night: 0.9, hush: hush, soft: ['0102010201020102', '0102010201030104'], climb: ['0121012101210121', '0121023212323434'], grooves: {} };
  HB_FLOOD.deluge.colour = Object.assign({}, HB_FLOOD.surge.colour, { held: ['hb_dread', 1], bass: Object.assign({}, bass, { decay: 1.2 }) });
  HB_FLOOD.wake.colour = Object.assign({}, HB_FLOOD.surge.colour, { arp: { s: 'hb_keys', len: 4, gain: 0.8, body: 0.9, lo: -5, hi: 69, tone: 2, decay: 1.1, sustain: 0.1, release: 0.6, echo: 0.45 }, held: ['hb_pad', 1.15],
    bass: { gain: 1.1, decay: 1.4, sustain: 0.6, open: 0.9 }, night: 0.8, soft: ['0.......1.......', '2.......1.......'], climb: ['0...1...2...3...', '0...2...3...4...'] });
})();
// How a flood plays the parts of the day, when it is not one build: as long as it is up, and going down
var HB_FLOODDAY = {
  phrygian: { night: { mel: 'low', lv: [3, 3, 3, 3], gain: [0.72, 0.72, 0.76, 0.8] }, dawn: { lv: [3, 3, 4, 4], gain: [0.8, 0.86, 0.92, 1] }, day: { lv: [4, 4, 4, 4], gain: [0.96, 0.96, 0.96, 0.96] },
    noon: { lv: [5, 5, 5, 5], gain: [1.08, 1.08, 1.08, 1.08] }, bridge: { lv: [4, 4, 4, 4], gain: [0.84, 0.84, 0.88, 0.92] }, dusk: { lv: [5, 5, 4, 4], gain: [1.05, 1.05, 0.95, 0.85] },
    odd: { day: { lv: [4, 4, 5, 5], gain: [0.92, 0.92, 1.04, 1.04] }, noon: { lv: [5, 5, 4, 4], swap: true, gain: [1.08, 1.08, 0.96, 0.92] }, bridge: { lv: [3, 3, 4, 4], swap: true }, dusk: { lv: [4, 4, 5, 5], gain: [0.92, 0.96, 1.05, 1.05] } } },
  aeolian: { night: { mel: 'low', lv: [2, 2, 2, 2], gain: [0.66, 0.62, 0.62, 0.62] }, dawn: { build: false, lv: [2, 2, 2, 2], gain: [0.62, 0.62, 0.62, 0.64] }, day: { lv: [3, 3, 3, 3], gain: [0.72, 0.72, 0.72, 0.72] },
    noon: { lv: [4, 4, 4, 3], gain: [0.8, 0.8, 0.76, 0.7] }, bridge: { lv: [2, 2, 3, 3], gain: [0.62, 0.62, 0.68, 0.68] }, dusk: { lv: [3, 3, 2, 2], gain: [0.7, 0.68, 0.64, 0.6] },
    odd: { night: { mel: 'none' }, day: { lv: [2, 2, 3, 3], swap: true }, noon: { lv: [3, 3, 4, 4] }, bridge: { lv: [3, 3, 2, 2] }, dusk: { lv: [3, 3, 3, 2], swap: true } } },
};
function hbColour(season, groove, dry) {
  if (HB_FLOOD[groove]) return HB_FLOOD[groove].colour;
  if (groove === 'still') return HB_COLOURS.drought;
  var L = dry && HB_LOW[groove];
  if (L) return Object.assign({}, HB_COLOURS.drought, { soft: L.arp, climb: L.arp, struck: [HB_COLOURS[season].struck[0], L.chop ? 0.72 * HB_COLOURS[season].struck[1] : 0, 2] }, L.colour);
  if (groove !== 'drive') return HB_COLOURS[season];
  var S = HB_COLOURS[season], T = HB_COLOURS.storm; // a storm keeps the season's chords, struck from fullness 4 on
  return Object.assign({}, T, { held: S.held, struck: [S.struck[0], 0.8 * S.struck[1], 4], roll: S.roll });
}
function hbKit(season, groove, other, dry) { // the groove as this season plays it; other: its second face
  if (dry && HB_LOW[groove]) return Object.assign({ stab: HB_LOW[groove].chop }, HB_LOW[groove]);
  if (HB_FLOOD[groove]) return Object.assign({}, HB_FLOOD[groove], other === 2 ? HB_FLOOD[groove].third : other ? HB_FLOOD[groove].alt : null);
  var base = HB_GROOVES[groove], own = hbColour(season, groove).grooves[groove], kit = Object.assign({}, base, own || {}), alt = own ? own.alt : base.alt;
  return other && alt ? Object.assign(kit, alt) : kit;
}
// WHICH SEASON a water temperature is (C). Between cold and warm it depends on whether the year is warming or cooling.
function hbSeason(temp, dayOfYear) { return temp < 9 ? 'winter' : temp >= 21 ? 'summer' : dayOfYear > 20 && dayOfYear < 203 ? 'spring' : 'autumn'; }
// A busier bar for a tune that comes round again (it takes the place of one bar, and the notes are found anew)
var HB_FILL = { long: 'o---o---o-o-o---', walk: 'o-o-o-o-o---o-o-', skip: 'o--o--o-o-o-o-o-', call: '..o-o-o-o-o-o-o-', run: 'o-o-o-o-o-o-o-o-' };
// The other rhythm family for the second tune of the day, so the two never sound alike
var HB_OTHER = { long: 'call', walk: 'call', skip: 'long', call: 'walk', run: 'skip' };

// Average water temperature of the French Broad at Asheville over the year, for weeks without a thermometer (C)
function hbSeasonTemp(dayOfYear) { return 14.8 + 10.4 * Math.cos(2 * Math.PI * (dayOfYear - 203) / 365.25); }

// ---------------------------------------------------------------------------------------------------------------
// COMPOSE: the best singable line for an outline. Every note is a scale step; a second-order Viterbi search weighs, note
// by note: how far it strays from the outline, whether it belongs to the chord (more on strong and long notes), the size
// of the step, whether a leap turns back, and whether a repeated bar keeps the shape of the bar it repeats. Exact, and
// under a millisecond.
//   notes  [{ st, du, ch (chord), want (outline, in steps), strong, like (index of the note it echoes) }]
//   o      { lo, hi, end: 'open' | 'home' | null, fixed: { index: step }, fit(step, chord) -> 0..3, tritone(step, step) }
function hbCompose(notes, o) {
  var n = notes.length, W = o.hi - o.lo + 1, INF = 1e9, S = 2 * W + 1, i, k, a, b, c;
  var own = new Float64Array(n * W); // the cost of each step on its own
  notes.forEach(function (x, i) {
    var w = (x.strong ? 1 : 0.35) * (x.du >= 6 ? 1.5 : x.du >= 4 ? 1.1 : 0.8);
    for (var s = 0; s < W; s++) {
      var deg = o.lo + s, d7 = ((deg % 7) + 7) % 7, off = Math.abs(deg - x.want), cost = 0.32 * off + 0.05 * off * off + w * [0, 1.6, 3.4, 8][o.fit(deg, x.ch)];
      if (i === 0 && o.fit(deg, x.ch)) cost += 3;                             // a tune starts inside its chord
      if (i === n - 1 && o.end === 'home') cost += [0, 5, 1.6, 5, 3, 6, 6][d7];
      if (i === n - 1 && o.end === 'open') cost += [2.5, 0, 0.4, 0.3, 0.1, 0.3, 0.3][d7];
      own[i * W + s] = o.fixed && o.fixed[i] != null && o.fixed[i] !== deg ? INF : cost;
    }
  });
  var hop = [0.9, 0, 0.35, 0.9, 1.3, 2.4, 3.4, 2.6, 6, 9, 12, 15, 18, 20, 22], turn = new Float64Array(S * S); // a step after a step
  for (a = -W; a <= W; a++) for (b = -W; b <= W; b++) {
    var x = 0;
    if (Math.abs(a) >= 3 && a * b > 0) x += 1.6;                            // a leap that keeps going
    if (Math.abs(a) >= 3 && a * b < 0 && Math.abs(b) <= 2) x -= 0.5;        // a leap that turns back
    if (a === 0 && b === 0) x += 2.5;                                       // the same note three times
    if (a === -b && a) x += 0.45;                                           // a trill
    turn[(a + W) * S + b + W] = x;
  }
  var into = function (i) { // the cost of every interval into note i: its size, and whether it echoes the note it repeats
    var out = new Float64Array(S), j = notes[i].like, want = null;
    if (j && notes[j].bar === notes[j - 1].bar && o.fixed && o.fixed[j] != null && o.fixed[j - 1] != null) want = o.fixed[j] - o.fixed[j - 1];
    for (var d = -W; d <= W; d++) out[d + W] = hop[Math.min(14, Math.abs(d))] + (want == null ? 0 : d === want ? -1.7 : Math.sign(d) === Math.sign(want) ? -0.5 : 0.8);
    return out;
  };
  var sour = new Float64Array(W * W); // the tritone, unless the chord asks for it
  for (a = 0; a < W; a++) for (b = 0; b < W; b++) sour[a * W + b] = o.tritone(o.lo + a, o.lo + b) ? 1.8 : 0;
  var least = function (row, len) { var m = 0; for (var q = 1; q < len; q++) if (row[q] < row[m]) m = q; return m; };
  if (n === 1) return [o.lo + least(own, W)];
  var cost = new Float64Array(W * W), back = [], iv = into(1);
  for (a = 0; a < W; a++) for (b = 0; b < W; b++) cost[a * W + b] = own[a] + own[W + b] + iv[b - a + W] + sour[a * W + b];
  for (k = 2; k < n; k++) {
    var nc = new Float64Array(W * W).fill(INF * 9), bk = new Uint8Array(W * W); iv = into(k);
    for (c = 0; c < W; c++) {
      if (own[k * W + c] >= INF) continue;
      for (b = 0; b < W; b++) {
        if (own[(k - 1) * W + b] >= INF) continue;
        var best = INF * 9, at = 0;
        for (a = 0; a < W; a++) { var y = cost[a * W + b] + turn[(b - a + W) * S + c - b + W] + 0.6 * sour[a * W + c]; if (y < best) { best = y; at = a; } }
        nc[b * W + c] = best + own[k * W + c] + iv[c - b + W] + sour[b * W + c]; bk[b * W + c] = at;
      }
    }
    cost = nc; back.push(bk);
  }
  var end = least(cost, W * W), pb = Math.floor(end / W), pc = end % W, out = [pc, pb];
  for (k = n - 3; k >= 0; k--) { var pa = back[k][pb * W + pc]; out.push(pa); pc = pb; pb = pa; }
  return out.reverse().map(function (s) { return o.lo + s; });
}

// ---------------------------------------------------------------------------------------------------------------
function buildPiece(data, opts) {
  opts = opts || {};
  hbRegisterVoices();
  if (opts.demo && !HB_METRICS[opts.demo]) throw new Error('no such reading: ' + opts.demo);
  var DEMO = opts.demo || null, NOW = !!opts.now || !!DEMO; // a demo is drawn from the latest day, like now
  var FT = opts.ftype || HB_FTYPE, LADDER = FT === 'ladder', LIB = hbLib();
  var KEYS = ['R', 'F', 'A', 'M'], VO = ['R', 'F', 'M'], ID = { R: 1, F: 2, A: 3, M: 4 };
  var NM = data.normals || {}, N = 0; // N: hours of data (the piece itself is BARS long)
  KEYS.forEach(function (k) { if (data.g[k] && data.g[k].q) N = Math.max(N, data.g[k].q.length); });
  var HOUR0 = data.hour0 || 0, T0 = data.t0 || 0;
  var bound = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var log2 = function (x) { return Math.log(x) / Math.LN2; };
  var hash = function (a, k) { var x = Math.sin(a * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }; // a: an absolute river hour or day
  var arr = function (x) { var a = (x || []).slice(0, N); while (a.length < N) a.push(null); return a.map(function (y) { return y == null || !isFinite(+y) ? null : +y; }); };
  var mean = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; };
  var hh = function (i) { return bound(i, 0, N - 1); };
  // now: a reading that has not arrived yet is the last one that did, up to a day old. The past leaves the gap a gap
  var held = function (a) {
    var last = N - 1; while (last >= 0 && a[last] == null) last--;
    return NOW && last >= 0 && last > N - 26 ? a.map(function (x, i) { return i > last ? a[last] : x; }) : a;
  };

  // ---- THE SEASON: the scale on D and the band, from the 14-day mean water temperature, with hysteresis. With no thermometer
  // (most past years) the average water temperature for the date stands in, and score.tempC is null so the page does not quote it ----
  var MODES = { dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10], ionian: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11],
    phrygian: [0, 1, 3, 5, 7, 8, 10], aeolian: [0, 2, 3, 5, 7, 8, 10] }; // (the last two are a flood's, HB_FLOOD)
  var SCALES = [['dorian', -99], ['mixolydian', 9], ['ionian', 15], ['lydian', 23]]; // lower edge in C
  var temps = arr(data.temp).filter(function (x) { return x != null; });
  var tempC = data.temp14 != null && data.temp14Days !== 0 ? +data.temp14 : temps.length >= 24 ? mean(temps) : null;
  var TEMP = held(arr(data.temp));
  var DOY = ((Math.floor((T0 + N / 2) / 24) % 365.25) + 365.25) % 365.25; // t0 counts hours from 1 January 2026
  var temp = tempC != null ? tempC : data.temp14 != null ? +data.temp14 : hbSeasonTemp(DOY);
  var scaleAt = function (c) { var m; SCALES.forEach(function (s) { if (c >= s[1]) m = s[0]; }); return m; };
  var mode = scaleAt(temp), SEASON = hbSeason(temp, DOY), FACE = !NOW && temp < 6 ? 'midwinter' : SEASON; // the face of the season the band wears
  var pi = SCALES.findIndex(function (m) { return m[0] === opts.prevMode; });
  if (pi >= 0) { // keep the scale being heard unless the temperature is 0.75 C past its edges
    var loE = SCALES[pi][1] - 0.75, hiE = pi + 1 < SCALES.length ? SCALES[pi + 1][1] + 0.75 : 99;
    if (temp >= loE && temp < hiE) mode = opts.prevMode;
  }
  var SC, INSCALE, BOOK, parsed, TONIC = 2, useScale = function (m) { if (SC === MODES[m]) return; INSCALE = m; SC = MODES[m]; BOOK = HB_CHORDS[m]; parsed = {}; }; // (a flood changes the scale on the way, and two of the demos)
  useScale(mode);
  var m7 = function (s) { return ((s % 7) + 7) % 7; }, pcm = function (m) { return ((m % 12) + 12) % 12; };
  var semis = function (s) { return 12 * Math.floor(s / 7) + SC[m7(s)]; };

  // ---- THE GAUGES: 3-hour smoothing (Marshall also median-filtered for its dam dips); a missing hour rests ----
  var CFG = { R: { area: 67.9, name: 'Rosman' }, F: { area: 640, name: 'Fletcher' }, A: { area: 945, name: 'Asheville' }, M: { area: 1332, name: 'Marshall' } };
  var smooth = function (raw, med) {
    var a = raw.slice();
    if (med) a = raw.map(function (x, i) {
      if (x == null || raw[i - 1] == null || raw[i + 1] == null) return x;
      return [raw[i - 1], x, raw[i + 1]].sort(function (p, q) { return p - q; })[1];
    });
    return a.map(function (x, i) { return x == null ? null : mean([a[i - 1], x, a[i + 1]].filter(function (y) { return y != null; })); });
  };
  var STEP = Math.log(1.035), G = {};
  KEYS.forEach(function (v) {
    var gd = data.g[v] || {}, c = CFG[v], nm = NM[v] || {}, area = gd.area || c.area, p50 = nm.p50 || area * 1.1;
    var g = G[v] = { v: v, name: gd.name || c.name, area: area, p25: nm.p25 || p50 * 0.7, p50: p50, p75: nm.p75 || p50 * 1.7 };
    g.cap = Math.max(16 * area, 2 * g.p75); // 16 cfs per square mile: about Asheville's median annual flood
    g.raw = held(arr(gd.q).map(function (x) { return x != null && x > 0 ? x : null; }));
  });
  // Asheville carries the bass, the chords and the groove, so where its gauge is silent its level is worked out from Fletcher
  // and Marshall (their flow against normal, leaning on Asheville's own last and next readings). GUESS marks those hours
  var GUESS = (function () {
    var A = G.A.raw, near = [], lean = [], i, a, b, got = A.map(function (x) { return x == null; });
    for (i = 0; i < N; i++) near.push(mean(['F', 'M'].filter(function (v) { return G[v].raw[i] != null; }).map(function (v) { return Math.log(G[v].raw[i] / G[v].p50); })) || 0);
    A.forEach(function (x, i) { lean.push(x == null ? null : Math.log(x / G.A.p50) - near[i]); });
    for (i = 0; i < N; i++) if (got[i]) {
      a = i; while (a >= 0 && lean[a] == null) a--; b = i; while (b < N && lean[b] == null) b++;
      var la = a >= 0 ? lean[a] : b < N ? lean[b] : 0, lb = b < N ? lean[b] : la;
      A[i] = G.A.p50 * Math.exp(near[i] + la + (lb - la) * (a >= 0 && b < N ? (i - a) / (b - a) : 0));
    }
    return got;
  })();
  // step: where a gauge stands on a staff with a line every 3.5% of flow per square mile. It moves only when it is a whole step
  // away from where it was, so its own rounding cannot make it flicker. mv: the moves; each is a drop of water in the music
  KEYS.forEach(function (v) {
    var g = G[v], rk = Math.max(0.3, log2(g.p75 / g.p50)), cur = null, gap = true; g.q = smooth(g.raw, v === 'M');
    g.step = []; g.mv = []; g.u = []; g.I = [];
    g.q.forEach(function (x) {
      if (x == null) { g.step.push(null); g.mv.push(0); g.u.push(null); g.I.push(0); gap = true; return; }
      var pos = Math.log(x / g.area / 1.06) / STEP, before = cur, r = log2(x / g.p50);
      if (cur === null || Math.abs(pos - cur) >= 1) cur = Math.round(pos);
      g.step.push(cur); g.mv.push(gap || before === null ? 0 : cur - before);
      g.u.push(r <= -1.5 ? 0 : r <= 0 ? 0.55 * (r + 1.5) / 1.5 : r <= rk ? 0.55 + 0.3 * r / rk : 0.85 + 0.15 * bound(Math.log(x / g.p75) / Math.log(g.cap / g.p75), 0, 1)); // 0 low, 0.55 normal for the date, 1 flood
      g.I.push(bound(Math.log(x / g.p50) / Math.log(g.cap / g.p50), 0, 1)); // how far into a flood
      gap = false;
    });
  });
  var GAh = G.A, IA = GAh.I;

  // ---- THE WATER: what each reading does to the tone ----
  var hourOfDay = function (i) { return (((HOUR0 + i) % 24) + 24) % 24; };
  // oxygen: 0 the week's lowest, 1 its highest. It follows the daylight; with no sensor, the clock does. air: how far above the
  // dull end it is, which opens the chords a lot more and lays their octave over them
  var DO = held(arr(data.do)), doV = DO.filter(function (x) { return x != null; });
  var doLo = doV.length ? Math.min.apply(null, doV) : 7, doHi = doV.length ? Math.max(doLo + 1, Math.max.apply(null, doV)) : 11;
  var LIGHT = DO.map(function (x, i) { return x != null ? (x - doLo) / (doHi - doLo) : 0.5 - 0.42 * Math.cos(2 * Math.PI * (hourOfDay(i) - 3) / 24); });
  var airOf = function (light) { return bound((light - 0.2) / 0.8, 0, 1); };
  // mud: clear water opens every filter past its usual place, muddy water closes it, and a flood's worth closes it far down
  var TU = held(arr(data.tu)), clearOf = function (t) { return t == null ? 0.95 : t <= 8 ? 1 + 0.18 * bound(log2(8 / Math.max(t, 0.5)), 0, 2) : t <= 32 ? Math.sqrt(8 / t) : t <= 45 ? 0.5 : Math.max(0.16, 0.5 * Math.pow(45 / t, 0.55)); };
  var murkOf = function (clear) { return Math.min(1, 0.2 + 1.6 * clear); }, shineOf = function (clear) { return 1 + 0.25 * bound(2 * clear - 1, 0, 1.36); }; // muddier than 45 FNU closes every filter further; clearer than 32 lets the voices shine
  // how dark mud has made a singing voice, 0 at 2 FNU to 1 at 400: how far down its filter tops out, on a log scale, squared, since the
  // first of it only shaves off overtones that are hardly there
  var closed = function (t) { var top = function (x) { var c = clearOf(x), m = murkOf(c); return log2((1.8 + 2.4 * c) * m * shineOf(c)) + 0.9 * m; }; return Math.pow(Math.max(0, top(2) - top(t)) / (top(2) - top(400)), 2); };
  var mudOf = function (t) { return t == null ? 0.15 : bound(Math.log(Math.max(t, 1) / 8) / Math.log(250 / 8), 0, 1); }; // 0 clear, 1 thick: the shaker
  // where the archive has no rain gauge (before October 2009) it writes dry hours, and says so in gaps: that is no reading, so the meter has none
  // (the same if it was silent for over half the week and recorded nothing in the rest)
  var DRY = !(data.rain || []).some(function (p) { return p > 0; });
  var NORAIN = data.preview || Object.keys(data.gaps || {}).some(function (k) { return /:00045$/.test(k) && (data.gaps[k].absent || (DRY && data.gaps[k].missing_hours > N / 2)); });
  var RAIN = held(arr(NORAIN ? null : data.rain)), rainOf = function (p) { return bound((p || 0) / 0.25, 0, 1); }; // USGS rain gauge at Asheville, inches an hour
  // THE TONE of an hour, or of a sixteenth in a demo: everything the voices ask the readings
  var toneOf = function (r) { // r: { tu, light, rain, I (flood at Asheville), flow (against normal, in doublings), of: { R, F, M: flood at each } }
    var clear = clearOf(r.tu), sung = {};
    VO.forEach(function (v) { sung[v] = Math.max(r.of[v] || 0, 0.7 * r.I); });
    return { clear: clear, murk: murkOf(clear), shine: shineOf(clear), mud: mudOf(r.tu), light: r.light, air: airOf(r.light), rain: rainOf(r.rain), I: r.I, sung: sung,
      dyn: Math.pow(2, r.flow < 0 ? 0.2 * Math.max(-1.5, r.flow) : 0.1 * Math.min(3, r.flow)) }; // the band plays softer in low water, harder in flood
  };
  var TONES = GAh.q.map(function (x, i) { return toneOf({ tu: TU[i], light: LIGHT[i], rain: RAIN[i], I: IA[i], flow: log2(x / GAh.p50), of: { R: G.R.I[i], F: G.F.I[i], M: G.M.I[i] } }); });
  // Asheville against the date: dry (< p25), normal, high (> p75), with 8% hysteresis at each edge
  var BAND = [], st = null;
  GAh.q.forEach(function (x) {
    if (st === null) st = x < GAh.p25 ? 'dry' : x > GAh.p75 ? 'high' : 'normal';
    else if (st === 'dry') { if (x > GAh.p25 * 1.08) st = x > GAh.p75 ? 'high' : 'normal'; }
    else if (st === 'high') { if (x < GAh.p75 / 1.08) st = x < GAh.p25 ? 'dry' : 'normal'; }
    else if (x < GAh.p25) st = 'dry'; else if (x > GAh.p75) st = 'high';
    BAND.push(st);
  });
  // the river comes back after a day or more below p25: the next phrase is a homecoming
  var BACK = [], dryRun = 0;
  BAND.forEach(function (b, i) { if (b === 'dry') { dryRun += 1; BACK.push(false); } else { BACK.push(dryRun >= 24 && i > 0); dryRun = 0; } });
  // A FLOOD: Asheville is 80% of the way, in doublings, from normal for the date to the flood of an ordinary year (about six times
  // normal, and never under 9,000 cfs in 42 years), until it is less than 60% of the way. That is twice a year, for three or four
  // days. High water under that line plays as any other day does: at 60% it was five times a year, and too much
  var FLOOD = [], wild = N > 6 && IA[0] >= 0.6 && GAh.q[0] > GAh.q[6]; // (a week that begins on the way down is still in it)
  IA.forEach(function (x, i) { wild = BAND[i] === 'high' && x >= (wild ? 0.6 : 0.8); FLOOD.push(wild); });
  // EBB: is a flood past its crest. Down once it is a fifth under its own highest hour (a tenth, if it is over within 16 hours), up again only after
  // a rise of a tenth. A week that begins in a flood begins on the way down, with the crest before it
  var EBB = [], ebb = false, mark = 0;
  FLOOD.forEach(function (f, i) {
    var x = GAh.q[i]; if (!f) { ebb = false; mark = 0; EBB.push(false); return; }
    if (!i) mark = 1.18 * x;
    if (ebb) { mark = Math.min(mark, x); if (x > 1.1 * mark) { ebb = false; mark = x; } }
    else { mark = Math.max(mark, x); if (x < (i + 16 < N && !FLOOD[i + 16] ? 0.9 : 0.8) * mark) { ebb = true; mark = x; } }
    EBB.push(ebb);
  });
  var PEDAL = function (band, I) { return band === 'high' && I > 0.3; }; // the Taurus pedal, in floods
  // CRESTS: where each gauge tops out after rising by a third or more
  var CRESTS = [];
  KEYS.forEach(function (v) {
    var q = G[v].q, last = -99;
    for (var i = 6; i < N - 2; i++) {
      if (q[i] == null) continue; var lo = q[i], top = true;
      for (var j = Math.max(0, i - 18); j <= Math.min(N - 1, i + 6); j++) { if (q[j] == null) continue; if (q[j] > q[i] || (q[j] === q[i] && j < i)) top = false; if (j < i) lo = Math.min(lo, q[j]); }
      if (!top || q[i] < 1.3 * lo || i - last < 12) continue;
      last = i; CRESTS.push({ bar: i, gauge: v });
    }
  });
  // THE CLIMBS: the last stretch of every rise that at least doubles Asheville. It starts in the hour the river really leaves its
  // low, 20 hours before the top at most (16 for a small one), with no more than five of them standing still, so that the build
  // keeps moving. big: a top worth the whole band, 60% of the week's highest or more. crest: false when the week ends on the way up.
  // TOP: the hour of the top, for the eight hours or so of its crest
  var CLIMBS = [], TOP = [];
  (function () {
    var q = GAh.q, most = Math.max.apply(null, q), since = 0;
    var PEAKS = []; FLOOD.forEach(function (f, i) { if (!f) return; var k = PEAKS.length - 1; if (!i || !FLOOD[i - 1]) PEAKS.push(i); else if (q[i] > q[PEAKS[k]]) PEAKS[k] = i; }); PEAKS = PEAKS.filter(function (i) { return i > 6 && i < N - 2; });
    CRESTS.filter(function (c) { return c.gauge === 'A'; }).map(function (c) { return c.bar; }).concat(PEAKS, N - 1).sort(function (a, b) { return a - b; }).filter(function (x, i, all) { return x !== all[i - 1]; }).forEach(function (top) {
      var low = top, higher = false, still = 0, big = q[top] >= 0.6 * most, from, out, i;
      for (i = top; i >= Math.max(since, top - 40); i--) { if (q[i] > q[top]) higher = true; if (q[i] < q[low]) low = i; }
      since = top; if (PEAKS.indexOf(top) < 0 && !(FLOOD[top] && top < N - 1) && (higher || !(q[top] >= 2 * q[low]))) return; if (higher) low = top - 4;
      for (from = top; from > low && q[from - 1] >= 1.15 * q[low];) from--;
      out = from; from = Math.max(from, top - (big ? 20 : 16));
      for (i = top; i > from; i--) if (q[i] <= 1.002 * q[i - 1] && ++still > 5) from = i + 1;
      for (i = from; i < top; i++) if (q[i] <= q[from]) from = i; // (from its own lowest hour)
      CLIMBS.push({ out: out, from: from, top: top, crest: top < N - 1, big: big, flood: FLOOD[top] }); // out: the hour it left its low;  flood: it ends in one
    });
  })();
  var up01 = function (a, i, b) { return bound(Math.log(GAh.q[i] / GAh.q[a]) / Math.log(GAh.q[b] / GAh.q[a]), 0, 1); }; // how far up from one hour to another, 0 to 1

  // THE GROOVE over a stretch of hours: how high Asheville is for the date, and how fast the water is changing. The reason goes
  // with it, for the page: say(i) is the sentence for hour i, so that it is true of every bar
  var ratePerHour = function (v, a, b) { var g = G[v].q, x = g[hh(a - 1)], y = g[hh(b)]; return x && y && hh(b) > hh(a - 1) ? Math.log(y / x) / (hh(b) - hh(a - 1)) : 0; };
  var JUMP = { A: 0.025, F: 0.05, M: 0.05, R: 0.12 }; // rising this fast, an hour, is a jump
  var times = function (i) { var r = GAh.q[i] / GAh.p50; return (r < 0.95 ? r.toFixed(2) : r < 9.95 ? r.toFixed(1) : Math.round(r)) + ' times normal for the date'; };
  var falling = function (i) { return i < 1 || GAh.q[i] <= GAh.q[Math.max(0, i - 4)]; };
  var range = function (i) { var q = GAh.q[i]; return 'Asheville is ' + (q < GAh.p25 ? 'below' : q > GAh.p75 ? 'above' : 'in') + ' its usual range, at ' + times(i); };
  var SAY = {
    still: function (i) { return GAh.q[i] < GAh.p25 ? range(i) : 'Asheville is at the bottom of its usual range, at ' + times(i); }, walk: range,
    ease: function (i) { return GAh.q[i] > GAh.p75 ? range(i) : 'Asheville is near the top of its usual range, at ' + times(i); },
    flood: function (i) { return 'Asheville is at ' + times(i); },
    up: function (i) { return 'Asheville is rising to a flood, now at ' + times(i); },
    deluge: function (i) { return 'Asheville is in flood, at ' + times(i); }, wake: function (i) { return falling(i) ? 'the flood is going down at Asheville, now at ' + times(i) : 'Asheville is past its crest but still at ' + times(i); },
    past: function (i) { return falling(i) ? 'Asheville is falling from its crest' : 'Asheville is past its crest, at ' + times(i); },
    half: function (i) { return falling(i) ? 'Asheville is falling from its crest but still at ' + times(i) : 'Asheville is past its crest but still at ' + times(i); },
    crest: function (i) { // near it, at it, just past it; and a first crest is not the crest when the next one towers over it
      var next = 0, j; for (j = i; j <= Math.min(N - 1, i + 30); j++) next = Math.max(next, GAh.q[j]);
      if (GAh.q[i] < 0.6 * next) return 'a first crest at Asheville, at ' + times(i) + ', with a bigger one coming';
      return 'Asheville is ' + (i < TOP[i] - 1 ? 'near' : GAh.q[i] > 0.97 * GAh.q[TOP[i]] ? 'at' : 'just past') + ' its crest, at ' + times(i);
    },
  };
  var pastCrest = function (b) { var top = 0; for (var i = Math.max(0, b - 36); i <= b; i++) top = Math.max(top, GAh.q[i]); return GAh.q[b] < 0.8 * top; }; // well past the last crest: the recession
  var grooveOf = function (a, b) {
    a = hh(a); b = hh(b);
    var band = BAND[b], fast = ['A', 'F', 'M', 'R'].filter(function (v) { return ratePerHour(v, a, b) >= JUMP[v]; })[0];
    if (fast) return { name: 'drive', say: function (i) {
      var q = G[fast].q, r = ratePerHour(fast, a, b), n = hh(b) - hh(a - 1);
      return G[fast].name + (q[i] > q[hh(i - 1)] ? ' is rising ' + Math.round(100 * (Math.exp(r) - 1)) + '% an hour' : ' rose ' + Math.round(100 * (Math.exp(r * n) - 1)) + '% in ' + n + ' hours');
    } };
    if (band === 'dry') return { name: 'still', say: SAY.still };
    var past = pastCrest(b);
    if (IA[b] > 0.2 && band === 'high' && !past) return { name: 'flood', say: SAY.flood };
    if (IA[b] > 0.6 && band === 'high') return { name: 'half', say: SAY.half };
    if (past) return { name: 'ease', say: SAY.past };
    return band === 'high' ? { name: 'ease', say: SAY.ease } : { name: 'walk', say: SAY.walk };
  };
  // ---- CHORDS ----
  var chord = function (name) {
    if (parsed[name]) return parsed[name];
    var m = /^([A-G][#b]?)(maj7|madd9|m7|m9|m|7sus4|sus4|sus2|add9|7)?(?:\/([A-G][#b]?))?$/.exec(name);
    var pcN = function (s) { return pcm({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0)); };
    var root = pcN(m[1]), pcs = HB_QUAL[m[2] || ''].map(function (x) { return pcm(root + x); }), alt = {};
    pcs.forEach(function (p) { // a borrowed note bends the scale under it: C sharp on the dominant, B flat on Gm
      if (SC.indexOf(pcm(p - TONIC)) >= 0) return;
      var d = [6, 6, 0, 1, 1, 2, 2, 3, 3, 4, 5, 5][p], x = pcm(TONIC + SC[d]); alt[d] = pcm(p - x) === 1 ? 1 : -1;
    });
    var c = { name: name, root: root, bass: m[3] ? pcN(m[3]) : root, pcs: pcs, alt: alt, fits: [], q: m[2] || '' };
    parsed[name] = c; return c;
  };
  var pitch = function (deg, ch) { return 62 + semis(deg) + ((ch && ch.alt[m7(deg)]) || 0); }; // a step of the tune's staff (0 = D4) as MIDI
  var fit = function (deg, ch) { // 0 in the chord, 1 a ninth or sixth over it, 2 passing, 3 rubs a semitone above a chord tone
    var d = m7(deg); if (ch.fits[d] != null) return ch.fits[d];
    var p = pcm(pitch(deg, ch)), iv = pcm(p - ch.root);
    return (ch.fits[d] = ch.pcs.indexOf(p) >= 0 ? 0 : ch.pcs.indexOf(pcm(p - 1)) >= 0 ? 3 : iv === 2 || iv === 9 ? 1 : 2);
  };
  var tritone = function (a, b) { return Math.abs(semis(a) - semis(b)) === 6; };
  // above the date's normal range, chords take their (minor) sevenths; below it, major chords take a ninth
  var colour = function (name, band) {
    var m = /^([A-G][#b]?)(m?)(\/[A-G][#b]?)?$/.exec(name); if (!m) return name;
    var slash = m[3] || '', c = chord(name), up = function (iv) { return SC.indexOf(pcm(c.root + iv - TONIC)) >= 0; };
    if (band === 'dry') return !m[2] && up(2) ? m[1] + 'add9' + slash : name; // (over a minor chord the ninth would rub against the third)
    if (band === 'high' && !slash && m[1] !== 'D') return m[2] ? name + '7' : up(10) ? m[1] + '7' : name;
    return name;
  };
  var progression = function (line, band) { // 'Dm7 F C,G Dm' -> four bars of one or two chords
    return line.split(' ').map(function (b) { return b.split(',').map(function (x) { return chord(colour(x, band)); }); });
  };
  var chAt = function (prog, st) { var b = prog[Math.floor(st / 16) % prog.length]; return b.length > 1 && st % 16 >= 8 ? b[1] : b[0]; };
  // the bass under a progression, every half bar. When the water rises (way 1) it goes on up where it can, to C3; when it falls (-1), down, to G1
  var B0 = 33, rootOf = function (c) { return B0 + pcm(c.bass - B0); }; // A1 to G#2: low, with the filter open enough that its overtones reach a phone's speaker
  var walkOf = function (prog, bars, way) {
    var out = []; for (var x = 0; x < 2 * bars; x++) { var m = rootOf(chAt(prog, 8 * x)), p = out[x - 1]; if (x && way > 0 && m < p && m + 12 <= 48) m += 12; if (x && way < 0 && m > p && m - 12 >= 31) m -= 12; out.push(m); }
    return out;
  };
  var climbing = function (line) { var w = walkOf(progression(line, 'normal'), 3, 1); return w.every(function (m, i) { return !i || m >= w[i - 1]; }); }; // does the bass climb over its first three bars
  // ---- THE DAY'S TUNES. dayOf(h0): the 24 hours from h0. The gauge that moved most gives the day's tune (a) its outline and
  // its voice; the one after it sings yesterday's tune over other chords (b) ----
  var slotsOf = function (bars) { // four rhythm strings -> [{ st, du, bar }]
    var out = [];
    bars.forEach(function (s, b) {
      for (var i = 0; i < 16; i++) if (s[i] === 'o') { var j = i + 1; while (j < 16 && s[j] === '-') j++; out.push({ st: b * 16 + i, du: j - i, bar: b, strong: i % 8 === 0 || j - i >= 4 }); }
    });
    return out;
  };
  var outline = function (v, h0, key) { // the flow line of one day, scaled to about -1..1: the day's trend plus its own shape
    var x = [], j, last = null;
    for (j = 0; j < 24; j++) { var q = G[v].q[hh(h0 + j)]; x.push(q == null ? null : log2(q)); }
    x.forEach(function (y, k) { if (y != null) last = y; else if (last != null) x[k] = last; });
    for (j = 23; j >= 0; j--) { if (x[j] != null) last = x[j]; else x[j] = last == null ? 0 : last; }
    var R = Math.max.apply(null, x) - Math.min.apply(null, x), a = mean(x.slice(0, 3)), b = mean(x.slice(21)), net = b - a;
    var rest = x.map(function (y, k) { return y - (a + net * bound((k - 1) / 21, 0, 1)); }), mid = mean(rest);
    rest = rest.map(function (y) { return y - mid; });
    var rr = Math.max.apply(null, rest.map(Math.abs));
    var shape = x.map(function (y, k) {
      if (R < 0.004) return (hash(key, 41) < 0.5 ? 1 : -1) * (Math.sin(Math.PI * k / 23) * 1.4 - 0.7); // a dead level day: a plain arch
      return 0.7 * (net / R) * (2 * k / 23 - 1) + (rr > 1e-6 ? 0.75 * rest[k] / rr : 0);
    });
    return { v: v, range: R, net: net, x: x, at: function (t) { var p = bound(t, 0, 1) * 23, i = Math.min(22, Math.floor(p)); return shape[i] + (shape[i + 1] - shape[i]) * (p - i); } };
  };
  var LO = 0, HI = 10; // the tune's staff: D4 to G5, whoever sings it
  var tuneFrom = function (line, h0, key, family, pair, band, salt, again0) { // again0: a tune already heard, to be set over new chords
    var u = mean(G[line.v].u.slice(hh(h0), hh(h0) + 24).filter(function (x) { return x != null; })); if (u == null) u = 0.5;
    var centre = 3.4 + 2.2 * u, amp = 2.1 + 1.6 * Math.min(1, line.range / 0.8), want = function (st) { return centre + amp * line.at(st / 64); };
    var set = HB_RHYTHMS[family], ry = again0 ? again0.ry : set[Math.floor(hash(key, 7 + salt) * set.length)];
    var sentence = line.net > 0.1 || hash(key, 8 + salt) < 0.35; // rising days push on (a a b d); the others ask and answer (a b a d)
    var bars = sentence ? [ry.a, ry.a, ry.b, ry.d] : [ry.a, ry.b, ry.a, ry.d], slots = slotsOf(bars), rep = sentence ? 1 : 2;
    var hook = slots.filter(function (s) { return s.bar === 0; }), n0 = hook.length, first = 0; while (slots[first].bar < rep) first++;
    var make = function (line2, end, fixed, other) {
      var prog = progression(line2, band);
      var notes = (other || slots).map(function (s, i) {
        return { st: s.st, du: s.du, bar: s.bar, strong: s.strong, ch: chAt(prog, s.st), want: want(s.st + s.du / 2), like: !other && s.bar === rep ? i - first : null };
      });
      return { prog: prog, notes: notes, end: end, fixed: fixed };
    };
    var solve = function (m) {
      var degs = hbCompose(m.notes, { lo: LO, hi: HI, end: m.end, fixed: m.fixed, fit: fit, tritone: tritone });
      return { prog: m.prog, notes: m.notes.map(function (x, i) { return { st: x.st, du: x.du, bar: x.bar, deg: degs[i], strong: x.strong }; }) };
    };
    // the hook: tried at every height, in its own bar and in the bar that repeats it
    var open = make(pair[0], 'open', {}), best = null, w = function (x) { return (x.strong ? 1 : 0.35) * (x.du >= 4 ? 1.2 : 0.8); };
    HB_HOOKS.forEach(function (hk, hi) {
      if (again0 && hi !== again0.hook) return;
      for (var s0 = LO; s0 <= HI; s0++) {
        var c = 1.6 * hash(key, 100 + salt + hi), bad = false, again = 99;
        for (var i = 0; i < n0; i++) {
          var d = s0 + hk[i % 8]; if (d < LO || d > HI) { bad = true; break; }
          c += 0.34 * Math.abs(d - open.notes[i].want) + w(open.notes[i]) * [0, 1.4, 3, 8][fit(d, open.notes[i].ch)] + (i === 0 && fit(d, open.notes[0].ch) ? 3 : 0);
          if (i && tritone(d, s0 + hk[(i - 1) % 8])) c += 1.8; if (i > 1 && tritone(d, s0 + hk[(i - 2) % 8])) c += 1;
        }
        if (bad) continue;
        for (var sh = -2; sh <= 2; sh++) { // the repeat, moved to fit its own chord
          var c2 = 0.3 * Math.abs(sh);
          for (i = 0; i < n0; i++) { d = s0 + sh + hk[i % 8]; c2 += d < LO || d > HI ? 9 : 0.2 * Math.abs(d - open.notes[first + i].want) + w(open.notes[first + i]) * [0, 1.4, 3, 8][fit(d, open.notes[first + i].ch)]; }
          again = Math.min(again, c2);
        }
        c += 0.7 * again;
        if (!best || c < best.c) best = { c: c, s0: s0, hk: hk, id: hi };
      }
    });
    for (var i = 0; i < n0; i++) open.fixed[i] = best.s0 + best.hk[i % 8];
    var A = solve(open), home = make(pair[1], band === 'dry' ? 'open' : 'home', {});
    A.notes.forEach(function (x, i) { if (x.bar < 2) home.fixed[i] = x.deg; }); // the same tune again, with a different ending
    var H = solve(home);
    var refill = function (ver, which) { // the same tune, with one bar in a busier rhythm
      var src = ver === 'home' ? H : A, bb = bars.slice(); bb[which] = HB_FILL[family]; var sl = slotsOf(bb), fx = {};
      sl.forEach(function (x, i) { if (x.bar !== which) { var y = src.notes.filter(function (n) { return n.st === x.st; })[0]; if (y) fx[i] = y.deg; } });
      return solve(make(pair[ver === 'home' ? 1 : 0], ver === 'home' && band !== 'dry' ? 'home' : 'open', fx, sl));
    };
    return { gauge: line.v, h0: h0, key: key, open: A, home: H, refill: refill, hook: best.id, ry: ry, rhythm: family, sentence: sentence, outline: line };
  };
  var days = {};
  var dayOf = function (h0, key, dry, turn) { // in the scale that is in use. key: the day's number; dry: set over the chords that never reach home; turn: which of the day's progressions
    var hb = h0 - 24; // the day before
    h0 = bound(h0, 0, Math.max(0, N - 24));
    var FL = HB_FLOODDAY[INSCALE] ? INSCALE : null, id = [h0, key, dry, FL].join(); if (days[id]) return days[id];
    var h1 = hh(h0 + 23), lines = VO.map(function (v) { return outline(v, h0, key); });
    var live = lines.filter(function (l) { var n = 0; for (var i = h0; i <= h1; i++) if (G[l.v].q[i] != null) n++; return n >= Math.min(12, (h1 - h0 + 1) / 2); });
    if (!live.length) live = [lines[1]];
    live.sort(function (a, b) { return b.range - a.range; });
    var first = live[0], second = live[1] || live[0];
    var net = log2(GAh.q[h1] / GAh.q[h0]), trend = net > 0.12 ? 'rise' : net < -0.045 ? 'fall' : 'flat';
    var count = {}, top = null, k; for (k = 0; k < 24; k += 4) { var g = grooveOf(h0 + k, h0 + k + 3).name; count[g] = (count[g] || 0) + 1; if (!top || count[g] > count[top]) top = g; }
    var mid = BAND[hh(h0 + 12)], band = FL ? 'flood' : dry ? 'dry' : mid === 'dry' ? 'normal' : mid, fam = hbKit(SEASON, FL === 'aeolian' ? 'wake' : FL ? 'deluge' : top).tune[Math.floor(hash(key, 3) * 2)]; // (a flood's chords stay plain: no sevenths)
    var pick = function (list, off) { return list[m7(GAh.step[hh(h0 + 12)] + off + (turn || 0)) % list.length]; }; // Asheville's place on its staff
    var two = function (list) { var a = pick(list, 0), z = pick(list, 1); return [a, z !== a ? z : list[(list.indexOf(a) + 1) % list.length]]; }; // two different ones
    var tunes = two((dry ? BOOK.dry : BOOK)[trend]);
    var b = { h0: h0, key: key, pair: tunes[0], first: first.v, second: second.v, moved: first.range, trend: trend, net: net, groove: top, band: band, scale: INSCALE,
      night: pick(dry ? BOOK.dryNight : BOOK.night, 0), dawn: pick(dry ? BOOK.dryDawn : BOOK.dawn, 1), alt: tunes[1] };
    b.climb = function () { return { up: two(BOOK.rise), bridge: pick(BOOK.bridge.filter(function (p) { return climbing(p[0]); }), 0), build: pick(BOOK.dawn.filter(climbing), 1) }; }; // for a climb: only chords that go up
    b.sing = function (family) { b.a = tuneFrom(first, h0, key, family, b.pair, band, 0); };
    b.sing(fam);
    b.over = function (k) { // today's tune over chords the day has not had: another afternoon's (k: which)
      var had = [b.pair, b.alt, pick(dry ? BOOK.dry.flat : BOOK.bridge, dry ? 1 : 0)], more = (dry ? BOOK.dry.rise.concat(BOOK.dry.fall) : BOOK.bridge).filter(function (p) { return had.indexOf(p) < 0; });
      return more[k % more.length];
    };
    b.b = function () { // yesterday's tune, over other chords (before the first day: the second gauge's own)
      var over = pick(dry ? BOOK.dry.flat : BOOK.bridge, dry ? 1 : 0), y = hb > -24 ? dayOf(hb, key - 1, dry, turn && turn - 1) : null;
      return (b.b2 = b.b2 || (y ? tuneFrom(y.a.outline, y.h0, y.key, y.a.rhythm, over, band, 0, y.a) : tuneFrom(second, h0, key, HB_OTHER[fam], over, band, 50)));
    };
    days[id] = b; return b;
  };

  // ---- WHAT THE WATER DID IN A DAY: the reasons for the feel of a steady day. Each has its size (1 is an ordinary day of a steady
  // river, over the archive since 1986), the feel it asks for, and its sentence ----
  var warmed = function (a, h0) { // the most a reading went up from an hour to a later one, in the 24 hours from h0
    var least = null, up = 0; for (var i = h0; i < Math.min(N, h0 + 24); i++) { if (a[i] == null) continue; if (least == null || a[i] < least) least = a[i]; up = Math.max(up, a[i] - least); }
    return up;
  };
  var factsOf = function (b, own, low) { // own: the river's own groove; low: in low water
    var pc = function (x) { return Math.abs(100 * (Math.pow(2, x) - 1)); }, out = [], most = pc(b.moved), net = pc(b.net), warm = warmed(TEMP, b.h0), air = warmed(DO, b.h0);
    var fact = function (size, name, text, after) { out.push({ size: size, name: name, say: function () { return text + ' ' + dayOn(b.h0) + (after || ''); } }); };
    if (most >= 0.5) fact(most / (low ? { R: 5, F: 5, M: 6 } : { R: 10, F: 13, M: 17 })[b.first], !low ? (own === 'ease' ? 'walk' : 'ease') : b.first === 'R' ? 'trickle' : 'pulse', G[b.first].name + ' moved most', ', by ' + Math.round(most) + '%');
    if (net >= 0.5) { if (b.net < 0) fact(net / (low ? 3.5 : 11), low ? 'drift' : 'half', 'Asheville fell ' + Math.round(net) + '%'); else fact(net / (low ? 3.5 : 6), low ? 'dub' : 'sway', 'Asheville rose ' + Math.round(net) + '%'); }
    if (warm >= 0.3) fact(warm / (low ? 2.3 : 1.8), 'sway', 'the water warmed ' + warm.toFixed(1) + ' C');
    if (low && air >= 0.3) fact(air / 1.3, 'trickle', 'oxygen rose ' + air.toFixed(1) + ' mg/L');
    return out.sort(function (x, y) { return y.size - x.size; });
  };

  // ---- THE FORM: a list of phrases, four bars each. The past: six a day, on the river's clock. Now: a written-out plan ----
  //   mel   aug (the hook at half speed), frag (its first notes, climbing), tune, low (the bass has the hook), calls (the gauges
  //         say the hook one after the other, down the river), hook (the hook again and again, for the demos), none
  //   how   what a returning tune does differently: deco (ornaments), push (syncopated), fill: n (bar n in a busier rhythm)
  //   lv    how full the band is, bar by bar: 1 pad and voice, 2 + bass and arpeggio, 3 + light drums, 4 the band, 5 everyone
  var PHRASES = [], BARS = N, dayKey = function (i) { return Math.floor((T0 + i) / 24); };
  var SECTION = { night: { mel: 'aug', lv: [1, 1, 1, 1] }, dawn: { mel: 'frag', build: true, lv: [2, 2, 3, 3] }, day: { mel: 'tune', ver: 'open', lv: [4, 4, 4, 4], answer: true },
    noon: { mel: 'tune', ver: 'home', lv: [5, 5, 5, 5], harmony: true }, bridge: { mel: 'tune', second: true, ver: 'open', lv: [3, 3, 3, 3], answer: true },
    dusk: { mel: 'tune', ver: 'home', lv: [5, 5, 4, 2], doubled: true, fill: 2, deco: true }, river: { mel: 'calls', lv: [2, 2, 2, 3] },
    climb: { mel: 'frag', build: true, lv: [4, 4, 4, 4] }, crest: { mel: 'tune', lv: [5, 5, 5, 5] }, demo: { mel: 'hook', lv: [4] } };
  var CLOCK = ['night', 'dawn', 'day', 'noon', 'bridge', 'dusk'], SOFTEN = { flood: 'half', drive: 'half', ease: 'half', walk: 'half', sway: 'half', still: 'still', half: 'ease' };
  // The day has four shapes, taken in turn, so that a steady week does not arrange every noon like the noon before. swap: the
  // other gauge leads; keep: the afternoon keeps the day's groove (lift: except in normal water, where it goes a little faster)
  var SHAPES = [{ day: { lv: [3, 4, 4, 4] } },
    { night: { mel: 'low', lv: [2, 2, 1, 1] }, day: { swap: true, lv: [3, 3, 3, 4] }, noon: { fill: 1, harmony: false, doubled: true }, bridge: { lv: [4, 4, 4, 4], keep: true, push: true }, dusk: { lv: [4, 4, 3, 2], doubled: false, harmony: true, fill: null } },
    { night: { mel: 'none', lv: [2, 1, 1, 1] }, dawn: { lv: [1, 2, 2, 3], vary: 1 }, day: { lv: [2, 3, 3, 4], fill: 1 }, noon: { lv: [4, 5, 5, 5], deco: true }, bridge: { ver: 'home', lv: [5, 5, 4, 4], keep: true, lift: true, answer: false, doubled: true }, dusk: { swap: true, lv: [3, 3, 2, 1], push: true, doubled: false } },
    { night: { lv: [1, 1, 2, 2] }, dawn: { lv: [3, 3, 4, 4], vary: 2 }, day: { lv: [5, 5, 5, 5], push: true, doubled: true, answer: false }, noon: { lv: [4, 4, 3, 3], harmony: false, push: true, fill: 1 }, bridge: { mel: 'calls', lv: [2, 2, 2, 2], keep: true }, dusk: { lv: [4, 5, 5, 3], fill: 1 } }];
  var FULLEST = { still: 3, walk: 4 }, THIN = [0, 1, 1, 2, 2, 3]; // the bigger the river, the bigger the band
  var phrase = function (sec, b, more) {
    var p = Object.assign({ sec: sec, b: b, n: 4, vary: 0, season: FACE, mode: mode }, SECTION[sec], more || {});
    if (p.dry) { p.lv = p.lv.map(function (x) { return THIN[x]; }); p.harmony = p.doubled = p.deco = p.push = false; p.fill = null; if (p.touch) p.flip = p.touch % 2; } // low water sounds low (touch: the times it has played this tune before; each time a note or two of it changes, or the other gauge answers)
    else if (p.flood) { p.harmony = p.deco = p.push = p.answer = false; p.fill = null; p.lv = p.lv.map(function (x) { return Math.max(2, x); }); p.doubled = true; } // (nothing playful, and never bare)
    else if (sec !== 'demo') p.lv = p.lv.map(function (x) { return Math.min(x, FULLEST[p.groove] || 5, FULLEST[p.size] || 5); }); // (size: the river's own groove, whatever the pace)
    if (p.swap) p.lead = p.second ? b.first : b.second;
    p.lead = p.lead || (p.second ? b.second : b.first); p.other = p.lead === b.first ? b.second : b.first;
    var t = p.theme = p.second ? b.b() : b.a;
    var played = p.over ? tuneFrom(t.outline, t.h0, t.key, t.rhythm, p.over, b.band, 0, t) : t; // (over: the same tune, other chords)
    p.tune = p.fill != null ? played.refill(p.ver, p.fill) : played[p.ver || 'open'];
    p.prog = p.prog || (p.sec === 'night' || p.sec === 'river' ? progression(b.night, b.band) : p.build || (p.flood && p.sec === 'dawn') ? progression(b.dawn, b.band) : p.tune.prog);
    p.kit = hbKit(p.season, p.groove, p.flood ? (((b.key + (p.sec === 'night' ? 1 : 0) + (CLOCK.indexOf(p.clock || p.sec) >> 1)) % 3) + 3) % 3 : ((b.key % 2) + 2) % 2 === 1, p.dry); p.colour = hbColour(p.season, p.groove, p.dry);
    p.low = p.groove === 'still' || (p.dry && !!HB_LOW[p.groove]); // the empty, quiet way of playing
    if (p.mel === 'calls') { p.calls = KEYS.filter(function (v) { return G[v].q[hh(p.hour != null ? p.hour : N - 1)] != null; }); if (p.upstream) p.calls.reverse(); if (!p.calls.length) p.calls = ['A']; }
    return p;
  };
  // A climb is one build, whatever the clock says. Its phrases, by how many there is room for, so that none comes round unchanged:
  // today's tune; yesterday's over a bridge; today's pushed on, over other chords and by the other gauge; today's with a busier bar;
  // and the climb, the hook going up a step a bar. All of it over chords that go up (over: which pair of them)
  var BUILD = [['climb'], ['today', 'climb'], ['today', 'push', 'climb'], ['today', 'bridge', 'push', 'climb'], ['today', 'bridge', 'push', 'busy', 'climb']];
  var STEPS = { today: ['day', { over: 0 }], bridge: ['bridge', {}], push: ['day', { over: 1, swap: true, push: true, answer: false, doubled: true }],
    busy: ['noon', { over: 0, fill: 1, deco: true, harmony: false }], climb: ['climb', {}] };
  var pastForm = function () {
    var PLAN = {}, num = function (i) { return Math.floor((HOUR0 + i) / 4); }; // what each phrase has to do with a climb: before it, rising, its crest, after
    CLIMBS.forEach(function (c) {
      var last = num(c.top) - (c.crest ? 1 : 0), first = Math.max(last - 4, num(c.from + 1)), k;
      for (k = num(c.out); k < first; k++) PLAN[k] = PLAN[k] || { c: c, part: 'before' };
      for (k = first; k <= last; k++) PLAN[k] = { c: c, part: 'rising', k: k - first, of: last - first + 1 };
      for (k = c.top - 4; c.crest && k < Math.min(N, c.top + 8); k++) TOP[k] = c.top;
      if (c.crest) { PLAN[last + 1] = { c: c, part: 'crest', k: 0 }; PLAN[last + 2] = { c: c, part: 'crest', k: 1 }; PLAN[last + 3] = { c: c, part: 'after' }; }
    });
    var home = false, heard = null, swapped = 0, four = [0, 1, 2, 3], any = function (marks, a, b) { for (var i = Math.max(0, a); i <= Math.min(N - 1, b); i++) if (marks[i]) return true; return false; };
    // first the grooves, phrase by phrase, as the river has them
    var LINE = [], prev = null;
    for (var pk = num(0); pk * 4 - HOUR0 < N; pk++) {
      var x = { at: pk * 4 - HOUR0, slot: ((pk % 6) + 6) % 6, plan: PLAN[pk], next: PLAN[pk + 1] }; // the phrase's first hour, and its place in the day
      x.mid = hh(x.at + 1); x.end = hh(x.at + 3); x.d0 = Math.floor(pk / 6) * 24 - HOUR0; x.key = dayKey(x.mid); x.shape = ((x.key % 4) + 4) % 4;
      x.back = any(BACK, x.at - 3, x.at); x.dry = !x.back && (BAND[hh(x.at)] === 'dry' || BAND[x.end] === 'dry');
      x.g = grooveOf(x.at, x.at + 3);
      if (x.slot % 2 && x.g.name !== 'drive' && prev && prev.name !== 'drive' && x.at > 0 && (prev.name === 'still') === x.dry) x.g = prev; // a groove holds for 8 bars; only a rise breaks in
      prev = x.g; if (x.plan && x.dry && x.plan.part !== 'crest') x.plan = null; // (still low: it plays as low water)
      var on = x.plan && (x.plan.part === 'crest' || (x.plan.part === 'rising' && IA[x.end] >= 0.5)) && x.plan.c.flood, was = LINE[LINE.length - 1]; // in a flood, or on the last stretch to one, with the water already up
      x.flood = on ? 'phrygian' : x.dry || !(FLOOD[x.mid] || FLOOD[x.end]) ? null : (EBB[x.end] || (!FLOOD[x.end] && EBB[x.mid])) && ratePerHour('A', x.at, x.at + 3) < JUMP.A ? 'aeolian' : 'phrygian'; x.enter = !!x.flood && !(was && was.flood);
      x.ebb = !!was && !!was.flood && !x.flood && !x.dry; // the first phrase after one
      LINE.push(x);
    }
    var built = function (x) { return !!x.plan && (x.plan.part === 'rising' || x.plan.part === 'crest'); };
    var plays = function (x) { // the groove a phrase really has: a climb and a crest are a flood, the afternoon changes the pace, a flood's night is in half time
      var n = x.g.name, how = SHAPES[x.shape].bridge || {}; if (x.flood) return x.flood === 'aeolian' ? 'wake' : (x.plan && x.plan.part === 'rising') || (n === 'drive' && !built(x)) ? 'surge' : 'deluge';
      if (n === 'drive') return n;
      if (built(x)) return 'flood';
      if (x.slot === 4) return how.lift && n === 'walk' ? 'ease' : how.keep ? n : x.dry && x.steady ? (n === 'drift' ? 'still' : 'drift') : SOFTEN[n];
      return x.slot === 0 && !x.dry && IA[x.end] > 0.3 ? 'half' : n;
    };
    // A STEADY RIVER: where one groove would go on for more than 48 bars, every day from the first full one on has the feel of the largest
    // thing its water did. Not yesterday's feel again, and one that the week has had weighs less
    for (var a = 0, z, e; a < LINE.length; a = z) {
      var one = plays(LINE[a]), low = LINE[a].dry, start = Math.max(0, LINE[a].at), used = {}, last = one, d;
      for (z = a + 1; z < LINE.length && plays(LINE[z]) === one;) z++;
      if (one === 'drive' || HB_FLOOD[one] || Math.min(N, LINE[z - 1].at + 4) - start <= 48) continue;
      for (d = a; d < z && (LINE[d].slot || LINE[d].at - start < 20);) d++;
      for (used[one] = 1; d < z; d = e) {
        for (e = d + 1; e < z && LINE[e].slot;) e++;
        var x0 = LINE[d], day = dayOf(x0.d0, x0.key, x0.dry, x0.key), best = { size: one === last ? 0 : 0.8, name: one }, feel = null; // (0.8: on a day when nothing much moved the river's own groove comes back)
        var weight = function (f) { return f.size / (1 + (used[f.name] || 0)); };
        // (a day that the river cuts short by moving on has its own groove too: what the water did later is no reason for these hours)
        if (e < z || z === LINE.length || !LINE[z].slot || one === last) factsOf(day, one, low).forEach(function (f) { if (f.name !== last && weight(f) > weight(best)) feel = best = f; });
        LINE.slice(d, e).forEach(function (x) { if (built(x)) return; x.own = one; x.steady = true; if (feel) x.g = feel; });
        if (feel && low) { day.sing(HB_LOW[feel.name].tune[Math.floor(hash(x0.key, 3) * 2)]); day.groove = feel.name; }
        if (d) LINE[d - 1].join = true; // (the bar before it makes room for the change)
        last = best.name; used[last] = (used[last] || 0) + 1;
      }
    }
    LINE.forEach(function (x, li) {
      var at = x.at, mid = x.mid, end = x.end, slot = x.slot, name = CLOCK[slot], d0 = x.d0, key = x.key, shape = x.shape, back = x.back || x.ebb, dry = x.dry, plan = x.plan, g = x.g, fl = x.flood, P; useScale(fl || mode);
      var more = { at: at, hour: mid, dry: dry, flip: shape > 1 && !x.enter ? 1 : 0, enter: x.enter, clock: name, groove: plays(x), why: g.say, size: x.own, join: x.join, flood: fl, mode: fl || mode };
      var today = dayOf(d0, key, dry, key), yesterday = d0 >= 0 ? dayOf(d0 - 24, key - 1, dry, key - 1) : today;
      if (!plan || plan.part !== 'rising') home = false;
      if (plan && plan.part === 'rising') { // fuller at every third of the way, and louder with the river
        var c = plan.c, step = STEPS[BUILD[plan.of - 1][plan.k]]; name = step[0];
        if (g.name !== 'drive') { more.why = (function (from, before) { return function (i) { return i < from ? before(i) : 'Asheville is rising to a crest, at ' + times(i); }; })(c.from, g.say); }
        more = Object.assign(more, step[1], { part: 'rising', from: c.from, out: Math.max(0, c.out - 1), vary: plan.k, way: 1, trend: 'rise' });
        var up = today.climb(), swap = plan.k ? swapped : (swapped = heard === today.a ? 1 : 0); // (the way here may have just played today's tune over the first pair: then the second comes first)
        if (step === STEPS.today && swap) more.deco = true;
        if (more.over != null) more.over = up.up[more.over ^ swap]; else if (name === 'bridge') more.over = up.bridge; else more.prog = progression(up.build, today.band);
        more.lv = four.map(function (j) { var p = (4 * plan.k + j) / (4 * plan.of); return !c.big ? (p < 0.5 ? 3 : 4) : home ? (p < 0.58 ? 4 : 5) : p < 0.34 ? 3 : p < 0.67 ? 4 : 5; });
        more.gain = four.map(function (j) { return 0.73 + (c.big ? 0.29 : 0.19) * up01(c.from, hh(at + j), c.top); });
      } else if (plan && plan.part === 'crest') { // it lands, and stays for eight bars. The biggest of the week is the loudest
        name = 'crest'; more.why = SAY.crest; more.part = 'crest';
        more = Object.assign(more, plan.k ? { ver: 'home', harmony: plan.c.big, deco: true } : { ver: 'open', doubled: true }, plan.c.big ? { lv: [5, 5, 5, 5], gain: [1.12, 1.12, 1.12, 1.12] } : { lv: [4, 4, 4, 4], gain: [0.94, 0.94, 0.94, 0.94] });
        if (fl) { more.grand = IA[plan.c.top] >= 0.9; more.over = BOOK.flat[(((key + plan.k) % 3) + 3) % 3]; more.doubled = true; more.flip = 0; } // the chords stop climbing and stand on D
      } else {
        if (name === 'bridge' && !fl && more.groove !== g.name) { more.why = 'a change of pace for the afternoon'; more.size = g.name; }
        if (fl) { more = Object.assign(more, HB_FLOODDAY[fl][name], shape % 2 ? HB_FLOODDAY[fl].odd[name] : null); more.size = null; if (g.name !== 'drive') more.why = fl === 'aeolian' ? SAY.wake : SAY.deluge; }
        else if (!back && g.name !== 'drive') more = Object.assign(more, SHAPES[shape][name]);
        if (dry) more.touch = { noon: shape, dusk: shape + 1 }[name] || 0;
        if (fl && name === 'dusk') more.over = BOOK.flat.filter(function (p) { return p !== today.pair; })[((key % 2) + 2) % 2]; // (noon's tune comes back over other chords)
        if (fl) more.touch = 0; else if (g.name === 'drive' && slot < 2) more.lv = slot ? [3, 3, 4, 4] : [2, 2, 3, 3]; // a smaller jump keeps the band up at night
        else if (name === 'night' && !dry && IA[end] > 0.3) more = Object.assign(more, { mel: 'low', lv: [3, 2, 2, 3] }); // a flood goes on through the night
        if (plan) { // room before a climb and after a crest
          var most = plan.part === 'after' ? 3 : 4; more.lv = (more.lv || SECTION[name].lv).map(function (x) { return Math.min(most, x); });
          if (plan.part === 'before') { more.gain = [0.8, 0.8, 0.8, 0.8]; if ((x.next || {}).part === 'rising') more.lv = more.lv.map(function (x, j) { return Math.min(x, j < 2 ? 3 : 2); }); }
        }
        if (!fl && (LINE[li + 1] || {}).enter) more.lv = (more.lv || SECTION[name].lv).map(function (x, j) { return Math.min(x, j < 2 ? 4 : 2); }); // (and before a flood: its first bar must not be smaller than the bar before it)
        if (name === 'day' || name === 'noon') heard = today.a;
      }
      if (back) { // the river comes back into its usual range: home at last
        more.homecoming = true; if (!plan || plan.part !== 'rising') more.lv = x.ebb ? [3, 3, 4, 4] : [4, 5, 5, 5]; else if (plan.c.big) { more.lv[3] = Math.max(4, more.lv[3]); home = true; }
        more.over = more.prog = null; P = phrase('noon', today, more);
        P.tune = tuneFrom(P.theme.outline, P.theme.h0, key, P.theme.rhythm, [BOOK.home, BOOK.home], 'normal', 0).home; P.prog = P.tune.prog;
      } else P = phrase(name, name === 'night' && !dry ? yesterday : today, more);
      PHRASES.push(P);
    });
    useScale(mode);
  };
  // NOW: today (the last 24 hours) keeps coming back; between, the music looks at yesterday and the day before. The groove, the
  // tone and the level are the latest reading's all the way through. Twice 128 bars: the second time round (AGAIN) tells the same day
  // another way, with other gauges in front, other chords under the tune, a beat of its own (in low water, two that the day's water picks),
  // three quarters of a minute with hardly a band, and a lift in two steps. Both halves begin with today's tune, so a newer week can come in at either
  var FLNOW = !NOW && !(opts.endsAtNow || opts.thenNow) || DEMO || !FLOOD[N - 1] ? null : EBB[N - 1] && ratePerHour('A', N - 4, N - 1) < JUMP.A ? 'aeolian' : 'phrygian'; // is now in a flood
  var latest = function () { return dayOf(N - 24, dayKey(N - 1), BAND[N - 1] === 'dry'); };
  var nowForm = function () {
    BARS = 256; useScale(FLNOW || mode);
    var dry = BAND[N - 1] === 'dry', g0 = grooveOf(N - 4, N - 1), kd = dayKey(N - 1), D0 = latest(), D1 = N >= 48 ? dayOf(N - 48, kd - 1, dry) : D0, D2 = N >= 72 ? dayOf(N - 72, kd - 2, dry) : D1;
    var alt = { still: ['walk', 'still'], walk: ['ease', 'half'], ease: ['walk', 'half'], drive: ['flood', 'half'], flood: ['ease', 'half'], half: ['ease', 'flood'] }[g0.name];
    if (FLNOW) { // a flood keeps to its own three beats
      g0 = FLNOW === 'aeolian' ? { name: 'wake', say: SAY.wake } : g0.name === 'drive' ? { name: 'surge', say: g0.say } : { name: 'deluge', say: SAY.deluge };
      alt = { surge: ['deluge', 'wake'], deluge: ['surge', 'wake'], wake: ['deluge', 'surge'] }[g0.name];
    }
    var third = VO.filter(function (v) { return v !== D0.first && v !== D0.second && G[v].q[N - 1] != null; })[0] || D0.second;
    var PLAN = [
      ['day', D0, { opening: true }], ['noon', D0, {}],                                                   // today's tune, twice
      ['bridge', D0, { groove: alt[1] }], ['dusk', D0, { lv: [5, 5, 5, 4], fill: null }],                   // yesterday's over new chords, and home
      ['night', D0, {}], ['dawn', D0, {}],                                                                // down, and back up: a minute in
      ['day', D0, { lv: [5, 5, 5, 5], doubled: true, push: true, vary: 2 }], ['noon', D0, { doubled: true, fill: 2, vary: 2 }],
      ['river', D0, { groove: alt[1] }], ['noon', D0, { lead: third, vary: 1, deco: true }],               // down the river, gauge by gauge; then another voice takes it
      ['day', D1, { groove: alt[0] }], ['noon', D1, { groove: alt[0], lv: [4, 4, 5, 5], fill: 1 }],         // yesterday in full
      ['bridge', D1, { groove: alt[1] }], ['bridge', D1, { groove: alt[1], ver: 'home', deco: true, lv: [4, 4, 4, 3], vary: 1 }], // the day before, over new chords
      ['night', D1, { mel: 'low', lv: [2, 2, 2, 2] }], ['dawn', D0, { vary: 1, lead: D0.second }],
      ['day', D0, { lv: [5, 5, 5, 5], fill: 1, deco: true, vary: 3 }], ['noon', D0, { push: true, fill: 2, vary: 3 }],
      ['day', D2, { groove: alt[1], lv: [3, 3, 3, 3] }], ['noon', D2, { groove: alt[1], lv: [4, 4, 4, 4], fill: 2 }],
      ['bridge', D0, { groove: g0.name, lv: [4, 4, 4, 4], push: true, vary: 2 }], ['bridge', D0, { groove: g0.name, ver: 'home', deco: true, fill: 2, lv: [5, 5, 5, 4], vary: 2 }],
      ['night', D2, { vary: 2 }], ['dawn', D0, { vary: 2 }],
      ['day', D0, { alter: true, vary: 4 }], ['noon', D0, { alter: true, deco: true, vary: 4, into: 'B7sus4' }], // today's tune over other chords
      ['day', D0, { lv: [5, 5, 5, 5], doubled: true, push: true, deco: true, vary: 5, up: 2 }], ['dusk', D0, { lv: [5, 5, 5, 4], fill: 1, vary: 5, up: 2, into: 'G7sus4' }], // and once more, a tone higher
      ['bridge', D2, { groove: alt[1], vary: 3 }], ['dusk', D1, { groove: alt[0], lv: [4, 4, 4, 2], vary: 3 }],
      ['night', D0, { mel: 'none', lv: [2, 1, 1, 2], vary: 4 }], ['dawn', D0, { vary: 5, lv: [2, 3, 3, 3] }],
    ];
    var facts = dry ? factsOf(D0, g0.name, true).filter(function (f, i, all) { return f.name !== 'drift' && all.findIndex(function (y) { return y.name === f.name; }) === i; }) : [], say = {};
    facts.forEach(function (f) { say[f.name] = f.say; });
    var one = FLNOW ? alt[0] : dry ? (facts[0] || g0).name : 'sway', two = dry ? (facts[1] || g0).name : alt[0], slow = dry ? 'drift' : alt[1], X = D0.over(0), Y = D0.over(1); // the beats and the chords of the second time round
    var AGAIN = [
      ['day', D0, { groove: one, lead: D0.second, vary: 6 }], ['noon', D0, { groove: one, lead: D0.second, harmony: false, doubled: true, vary: 6 }],     // today's tune by another gauge, to the new beat
      ['bridge', D0, { groove: one, second: false, over: X, lv: [4, 4, 4, 4], push: true, vary: 6 }], ['bridge', D0, { groove: one, second: false, over: X, ver: 'home', lv: [5, 5, 4, 2], deco: true, answer: false, vary: 6 }], // over other chords
      ['night', D0, { mel: 'low', lv: [2, 1, 1, 1], vary: 6 }], ['night', D1, { lead: third, lv: [1, 1, 1, 1], vary: 6 }],                                // the bass has it, alone; then hardly anyone
      ['river', D0, { groove: slow, upstream: true, lv: [1, 1, 2, 2] }], ['dawn', D0, { groove: two, lead: D0.second, lv: [2, 2, 3, 3], vary: 1 }],            // up the river this time
      ['day', D1, { groove: two, lead: D1.second, push: true, vary: 6 }], ['noon', D1, { groove: two, lead: D1.second, lv: [5, 5, 5, 4], fill: 2, vary: 6 }],    // yesterday's
      ['bridge', D0, { groove: slow, second: false, over: Y, lead: third, vary: 7 }], ['bridge', D0, { groove: slow, second: false, over: Y, ver: 'home', lead: third, lv: [3, 4, 4, 4], fill: 1, vary: 7 }],
      ['day', D2, { lead: D2.second, vary: 6 }], ['noon', D2, { harmony: false, doubled: true, fill: 1, vary: 6 }],                                         // the day before that
      ['bridge', D1, { groove: two, lv: [4, 4, 4, 4], vary: 6 }], ['dusk', D0, { groove: two, lead: D0.second, lv: [5, 4, 3, 2], vary: 7 }],
      ['night', D0, { mel: 'none', lv: [2, 1, 1, 1], vary: 7 }], ['dawn', D0, { groove: one, vary: 2, lv: [2, 2, 3, 3] }],
      ['day', D0, { groove: one, push: true, lv: [4, 4, 5, 5], vary: 7 }], ['noon', D0, { groove: one, deco: true, vary: 7 }],                              // the new beat, and the gauge that moved most
      ['bridge', D2, { groove: slow, second: false, over: D2.over(0), vary: 6 }], ['river', D0, { groove: slow, lv: [2, 2, 3, 3] }],
      ['night', D2, { lead: third, lv: [1, 1, 1, 1], vary: 8 }], ['dawn', D0, { lv: [3, 3, 4, 4], vary: 3, into: 'Bb7' }],
      ['day', D0, { lv: [5, 5, 5, 5], doubled: true, vary: 8, up: 1 }], ['noon', D0, { push: true, fill: 1, vary: 8, up: 1, into: 'Bb7' }],                    // up by half a tone: the note that was home leads on
      ['day', D0, { lead: D0.second, lv: [5, 5, 5, 5], doubled: true, deco: true, vary: 9, up: 2 }], ['dusk', D0, { lv: [5, 5, 5, 4], push: true, vary: 9, up: 2, into: 'G7sus4' }], // and again
      ['bridge', D0, { groove: slow, second: false, over: X, lead: D0.second, vary: 9 }], ['dusk', D0, { groove: slow, lead: D0.second, lv: [3, 3, 2, 1], doubled: false, vary: 10 }],
      ['night', D0, { lv: [1, 1, 1, 1], vary: 10 }], ['dawn', D0, { vary: 6 }],                                                                       // down, and round to bar 0
    ];
    PLAN = PLAN.concat(AGAIN);
    var played = {};
    PHRASES = PLAN.map(function (x, k) {
      if (FLNOW) x[2] = Object.assign({ flood: FLNOW, mode: FLNOW }, x[2], { up: 0, into: null }, FLNOW === 'aeolian' && x[0] === 'dawn' ? { build: false, lv: [2, 2, 2, 2] } : null); // nor does a flood
      if (dry) { var id = [x[0] === 'bridge', x[1].key]; x[2] = Object.assign({ touch: played[id] || 0 }, x[2], { up: 0, into: null }); played[id] = (played[id] || 0) + 1; } // low water does not lift
      var P = phrase(x[0], x[1], Object.assign({ at: k * 4, groove: g0.name, dry: dry }, x[2]));
      P.why = P.groove === g0.name ? g0.say : k < 32 ? 'a change of pace before the tune comes back' : say[P.groove] || 'a change of pace, the second time round';
      P.join = dry && k > 31 && !!PLAN[k + 1] && (PLAN[k + 1][2].groove || g0.name) !== P.groove;
      if (P.alter) { // the same tune over other chords
        var r = tuneFrom(P.theme.outline, P.theme.h0, x[1].key, P.theme.rhythm, x[1].alt, x[1].band, 0); P.tune = r[P.ver]; P.prog = P.tune.prog;
      }
      if (P.into) { P.prog = P.prog.slice(0, 3).concat([[P.prog[3][0], chord(P.into)]]); } // the last half bar leans into the next key
      return P;
    });
    useScale(mode);
  };
  // A DEMO: five bars in which one reading goes from low to high and nothing else moves. It runs through the same code as the
  // piece, on made-up readings; today's hook, in the scale and the season of now. valueAt: the reading at every sixteenth;
  // fillAt: the same as 0 to 1, for a meter
  var fillOf = { // a reading as 0 to 1, for a meter: flow half way up is normal for the date, trend half way up is no change
    flow: function (v) { return bound(0.5 + log2(v / GAh.p50) / 6, 0, 1); }, trend: function (v) { return bound(0.5 + log2(1 + v / 100) / 3, 0, 1); }, rain: function (v) { return bound(v / 0.3, 0, 1); },
    mud: function (v) { return bound(closed(v), 0, 1); }, oxygen: function (v) { return bound((v - doLo) / (doHi - doLo), 0, 1); }, temp: function (v) { return bound(v / 30, 0, 1); },
  };
  var DEMOS = { // each: say(x -> the reading, x from 0 to 1); then what it does to the tone, and how each bar is played
    flow: function (say) { // up through the river's own marks: far below normal, the usual range, high water, a flood
      var marks = [0.4 * GAh.p25, GAh.p25, GAh.p50, GAh.p75, Math.sqrt(GAh.p75 * GAh.cap), GAh.cap];
      var q = say(function (x) { var k = Math.min(4, Math.floor(5 * x)); return marks[k] * Math.pow(marks[k + 1] / marks[k], 5 * x - k); });
      return { tone: function (i) { return { flow: log2(q[i] / GAh.p50), I: bound(Math.log(q[i] / GAh.p50) / Math.log(GAh.cap / GAh.p50), 0, 1) }; }, chords: 'home', part: function (j) {
        return [{ groove: 'still', dry: true, lv: [1], band: 'dry', quiet: true }, { groove: 'walk', lv: [2], band: 'normal' }, { groove: 'walk', lv: [3], band: 'normal' }, { groove: 'flood', lv: [4], band: 'high' }, { groove: 'deluge', lv: [5], band: 'high', doubled: true, flood: 'phrygian', mode: 'phrygian' }][j];
      } };
    },
    trend: function (say) { // the chords step down, wait, and climb; Marshall runs the same way
      say(function (x) { var r = 3 * (2 * x - 1); return 100 * (Math.pow(2, r * Math.abs(r) / 6) - 1); });
      return { chords: 'trend', part: function (j) { return { groove: 'walk', lv: [2], mel: 'run', bare: true, way: [-1, -1, 0, 1, 1][j] }; } };
    },
    rain: function (say) { var p = say(function (x) { return x < 0.1 ? 0 : 0.3 * Math.pow((x - 0.1) / 0.9, 1.4); }); return { tone: function (i) { return { rain: p[i] }; }, part: function () { return { groove: 'half', lv: [2], mel: 'none', bare: true, quiet: true }; } }; },
    mud: function (say) { // from a clear day (8 FNU) to the thickest flood, darker by the same amount in every bar; on Fletcher's voice, the one with most overtones to lose
      var t = say(function (x) { var lo = 8, hi = 400, want = closed(8) + (1 - closed(8)) * x, mid; for (var k = 0; k < 24; k++) { mid = Math.sqrt(lo * hi); if (closed(mid) < want) lo = mid; else hi = mid; } return hi; });
      return { tone: function (i) { return { tu: t[i], light: 0.85 }; }, // (held bright, so that there is something to darken)
        part: function () { return { groove: 'walk', lv: [3], noDrums: true, doubled: true, lead: 'F' }; } };
    },
    oxygen: function (say) { say(function (x) { return doLo + (doHi - doLo) * x; }); return { tone: function (i) { return { light: i / 79 }; }, part: function () { return { groove: 'half', lv: [2], mel: 'none', bare: true, noBass: true }; } }; },
    temp: function (say) { // through the four scales, and the seasons that go with them
      var c = say(function (x) { return 29 * x; }), warming = DOY > 20 && DOY < 203 ? 100 : 300;
      return { chords: 'temp', part: function (j) { var mid = c[16 * j + 8]; return { groove: 'ease', lv: [4], mode: scaleAt(mid), season: hbSeason(mid, warming), hook: [0, 2, 4, 2, 1, 2, 0], beat: 'o-o-o---o-o-o---' }; } };
    },
  };
  var DEMOTONE = null, METER = null;
  var demoForm = function () {
    BARS = 5; var S16 = 16 * BARS, b = latest(), values = [], flat = { tu: 8, light: 0.35, rain: 0, I: 0.12, flow: 0.4, of: {} };
    var say = function (value) { for (var i = 0; i < S16; i++) values.push(value(i / (S16 - 1))); METER = { valueAt: values.map(function (v) { return +v.toFixed(3); }), fillAt: values.map(function (v) { return +fillOf[DEMO](v).toFixed(3); }) }; return values; };
    var D = DEMOS[DEMO](say), home = { dorian: 'Dm', mixolydian: 'D', ionian: 'D', lydian: 'D' };
    DEMOTONE = values.map(function (x, i) { return toneOf(Object.assign({}, flat, D.tone ? D.tone(i) : {})); });
    var dn = BOOK.fall[0][0].split(' '), up = BOOK.rise[0][0].split(' '), hold = BOOK.flat[0][0].split(' ');
    var plan = { trend: [dn[0] + ',' + dn[1], dn[2] + ',' + dn[3], up[0], up[0] + ',' + up[1], up[2] + ',' + up[3]], home: hold.concat(home[mode]) }[D.chords] || [hold[0], hold[1], hold[2], hold[3], hold[0]];
    PHRASES = plan.map(function (c, j) {
      var x = D.part(j); if (x.mode) { useScale(x.mode); c = { dorian: 'Dm,C', mixolydian: 'D,C', ionian: 'D,A', lydian: 'D,E', phrygian: 'Dm,Eb' }[x.mode]; }
      return phrase('demo', b, Object.assign({ at: j, n: 1, fill: null, why: 'a demo', prog: progression(c, 'normal') }, x));
    });
    useScale(mode);
  };
  var LOUD = { flow: 1.3, trend: 2, rain: 2.6, mud: 1.3, oxygen: 3, temp: 1.2 }; // (a demo has fewer parts: this brings each up to the loudness of the piece)
  if (DEMO) demoForm(); else if (NOW) nowForm(); else pastForm();
  // which hour of data each bar shows. The past: its own. Now: the bar's part of the day its tune is drawn from, for the
  // picture (TRACE: from and to); the tone is always the latest hour's
  var HOUROF = [], TRACE = [], PHR = [];
  PHRASES.forEach(function (P, k) {
    for (var j = 0; j < P.n; j++) {
      var b = P.at + j; if (b < 0 || b >= BARS) continue;
      PHR[b] = k;
      HOUROF[b] = DEMO ? N - 1 : NOW ? hh(P.theme.h0 + 6 * j + 3) : b; TRACE[b] = NOW ? [hh(P.theme.h0 + 6 * j), hh(P.theme.h0 + 6 * j + 6)] : [b, Math.min(N - 1, b + 1)];
    }
  });
  var HEARD = FLNOW ? 0 : 32; // the first bars of now, which the owner has heard and wants left alone: the kick's lean and the cleaner chords start after them
  var hourAt = function (b) { return NOW ? N - 1 : hh(b); }; // whose tone the bar has
  var reading = function (at) { return DEMO ? DEMOTONE[bound(Math.floor(at), 0, DEMOTONE.length - 1)] : TONES[hourAt(Math.floor(at / 16))]; };
  // what the readings do to the tone, except that in a flood oxygen opens nothing, mud cannot close the filters all the way (it would take the
  // force out of the band), and the higher the water the louder
  var tone = function (at) {
    var T = reading(at), P = PHRASES[PHR[Math.floor(at / 16)]]; if (!P || !P.flood) return T;
    return T.wild || (T.wild = Object.assign({}, T, { air: 0, light: Math.min(T.light, 0.3), clear: bound(T.clear, 0.45, 0.95), murk: Math.max(T.murk, 0.75), shine: 1, dyn: T.dyn * (1 + 0.1 * bound((T.I - 0.6) / 0.4, 0, 1)) }));
  };
  var eachBar = function (P, fn) { useScale(P.mode); for (var j = 0; j < P.n; j++) if (P.at + j >= 0 && P.at + j < BARS) fn(j, P.at + j); };

  // ---- EVENTS ----
  var EVENTS = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [], 8: [] }, SCORE_EV = [];
  var TURN = !NOW && !!(opts.endsAtNow || opts.thenNow) && N >= 8; // the last bar leans on the dominant, and now lands on it
  var LAST = (BARS - 1) * 16, FULLGAIN = [1, 0.86, 0.86, 0.84, 0.93, 1];
  var HEARING = []; // per bar, which parts are heard in it: { tune, second, chords, bass, arpeggio, drums, light }
  for (var hb = 0; hb < BARS; hb++) HEARING.push({});
  var add = function (id, g, at, dur, v, midi, vel, part) { // at, dur in sixteenths from bar 0; g: whose sound (a gauge, 'arp', 'pad', 'kick' ...); part: its name in HEARING
    var b = Math.floor(at / 16); if (at < 0 || b >= BARS) return;
    if (TURN && at < LAST && at + dur > LAST && g !== 'pad') dur = LAST - at;
    var P = PHRASES[PHR[b]], step = at - b * 16; if (step % 2 === 1) at += P.colour.swing[P.groove] || 0; // off sixteenths lie back a little
    dur = Math.min(dur, BARS * 16 - at); if (dur <= 0) return;
    for (var h = b; part && (h === b || h * 16 < at + dur - 1); h++) HEARING[h][part] = true; // (a last sixteenth that hangs over into a bar is not a part of it)
    if (id !== 6 && v.velocity != null) v.velocity *= tone(at).dyn * FULLGAIN[P.lv[b - P.at]] * (P.gain ? P.gain[b - P.at] : 1);
    if (P.up && midi != null && id !== 7 && g !== 'clock') { midi += P.up; if (midi > 81) midi -= 12; v.note = midi; }
    var shown = { id: id, g: g, bar: b, step: step, dur: dur, midi: midi == null ? null : midi, vel: vel == null ? 1 : vel };
    EVENTS[id].push({ b: at / 16, e: (at + dur) / 16, v: v, second: part === 'second', shown: shown }); SCORE_EV.push(shown);
  };
  var thin = function () { // a ladder filter is the dear part of a voice: where more than 14 would ring at once, the latest note of a second voice is left out
    var ring = [], gone = [];
    [].concat(EVENTS[1], EVENTS[2], EVENTS[3], EVENTS[4]).filter(function (e) { return !e.v.arp; }).sort(function (x, y) { return x.b - y.b; }).forEach(function (e) {
      ring = ring.filter(function (x) { return x.e + 0.84 * (x.v.release || 0.05) > e.b; }); ring.push(e); // (0.84: it rings on for 2.1 times its release, at 0.4 bars a second)
      for (var k = ring.length - 1; k >= 0 && ring.length > 14; k--) if (ring[k].second) gone.push(ring.splice(k, 1)[0]);
    });
    if (!gone.length) return;
    [1, 2, 4].forEach(function (id) { EVENTS[id] = EVENTS[id].filter(function (e) { return gone.indexOf(e) < 0; }); });
    SCORE_EV = SCORE_EV.filter(function (s) { return !gone.some(function (e) { return e.shown === s; }); });
  };
  var ladder = function (o) { // the page's biquad fallback: measured remap of the ladder's numbers onto '24db'
    if (!LADDER && o.cutoff != null) { o.cutoff *= 0.6; o.resonance = Math.min(3, 0.5 + 0.06 * (o.resonance || 1)); }
    return o;
  };
  var envCap = function (cut, env, peak) { return Math.max(0, Math.min(env, log2(peak / cut))); };
  var hz = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  var lastNote = {}; // per voice: { m, end } for glide
  // a note on one of the three singing voices. how: { vel, soft, pluck, second: not the tune but a voice beside it }. Filters track the keyboard; mud closes them, floods open them
  var sing = function (v, at, dur, m, how) {
    var T = tone(at), I = T.sung[v], md = T.clear, f0 = hz(m), o, last = lastNote[v], soft = (how.soft ? 0.72 : 1) * (how.open || 1) * T.murk, sh = T.shine;
    var rise = function (cut, env, peak) { return envCap(cut, env + log2(sh), peak * sh); };
    if (v === 'R') {
      var cr = Math.min(2600, f0 * (1.8 + 2.4 * md) * (1 + 0.4 * I)) * soft;
      o = { s: 'hb_whistle', cutoff: cr, lpenv: rise(cr, 0.9, 3000), resonance: 5, drive: 0.3, attack: 0.018, decay: 0.4, sustain: 0.72, release: 0.22 };
    } else if (v === 'F') {
      var cf = Math.min(2800, f0 * (1.8 + 2.6 * md) * (1 + 0.6 * I)) * soft;
      o = { s: 'hb_lead', cutoff: cf, lpenv: rise(cf, 1.3 + 0.7 * I, 4200), resonance: 10 + 4 * I, drive: 0.4 + 0.3 * I, attack: 0.012, decay: 0.5, sustain: 0.66, release: 0.2 };
    } else if (how.pluck) {
      var cm = Math.max(120, f0 * (1.0 + 1.3 * md) * (1 + 0.8 * I)) * soft;
      o = { s: 'hb_pluck', cutoff: cm, lpenv: rise(cm, 3.2 + 0.6 * I, 3500), resonance: 18, drive: 0.6 + 0.5 * I, attack: 0.002, decay: 0.32, sustain: 0.05, release: 0.12, lpdecay: 0.12, lpsustain: 0 };
    } else {
      var ch = Math.min(2600, f0 * (1.7 + 2.3 * md) * (1 + 0.5 * I)) * soft;
      o = { s: 'hb_reed', cutoff: ch, lpenv: rise(ch, 1.6, 3600), resonance: 9, drive: 0.4, attack: 0.008, decay: 0.45, sustain: 0.55, release: 0.18 };
    }
    if (T.murk < 1) o.lpenv *= T.murk;
    o.note = m; o.velocity = how.vel;
    if (last && at - last.end <= 2 && at >= last.end - 1 && last.m !== m && Math.abs(last.m - m) <= 7 && !how.pluck) { o.glide = last.m - m; o.gtime = Math.abs(o.glide) <= 3 ? 0.07 : 0.045; }
    lastNote[v] = { m: m, end: at + dur };
    add(ID[v], v, at, dur, ladder(o), m, how.vel, how.second ? 'second' : 'tune');
  };

  var known = function (P) { return NOW && !P.flood && P.season === 'winter' && P.at < 128; }; // the first time round of the winter now is the piece the owner heard and likes: it keeps its bare nights, its low reed and its long chords

  // ---- THE TUNE, per phrase ----
  var toChord = function (deg, ch, worst) { // the nearest step that sits well in the chord, up to A5 (HI + 1)
    for (var k = 0; k < 4; k++) { if (fit(deg - k, ch) <= worst) return deg - k; if (deg + k <= HI + 1 && fit(deg + k, ch) <= worst) return deg + k; }
    return deg;
  };
  var push = function (notes) { // the notes on beats 1 and 3 arrive an eighth early, where the note before leaves room
    var out = notes.map(function (n) { return Object.assign({ cs: n.st }, n); }), moved = 0;
    out.forEach(function (n, i) {
      var pv = out[i - 1]; if (!pv || n.st % 8 || n.du < 4 || (n.st % 16 === 0 && n.bar !== 1 && n.bar !== 3)) return;
      var gap = n.st - pv.st - pv.du; if (gap < 2 && pv.du - (2 - gap) < 2) return;
      if (gap < 2) pv.du -= 2 - gap; n.st -= 2; n.du += 2; moved++;
    });
    return moved ? out : null;
  };
  var ornament = function (notes, key, most) { // long notes walk to the next one, or turn round it (most: so many of them at the most)
    var out = [], left = most || 99;
    notes.forEach(function (n, i) {
      var nx = notes[i + 1], d = nx ? nx.deg - n.deg : 0, joined = nx && nx.st === n.st + n.du;
      if (!nx || n.du < 4 || n.bar === 3 || hash(key, 200 + i) < 0.3 || left < 1) { out.push(n); return; }
      left--;
      if (joined && Math.abs(d) === 2) { out.push(Object.assign({}, n, { du: n.du - 2 }), { st: n.st + n.du - 2, du: 2, bar: n.bar, deg: n.deg + d / 2 }); return; }
      if (joined && Math.abs(d) >= 3) { var sg = Math.sign(d); out.push(Object.assign({}, n, { du: n.du - 2 }), { st: n.st + n.du - 2, du: 1, bar: n.bar, deg: nx.deg - 2 * sg }, { st: n.st + n.du - 1, du: 1, bar: n.bar, deg: nx.deg - sg }); return; }
      if (n.du >= 6) { out.push(Object.assign({}, n, { du: n.du - 4 }), { st: n.st + n.du - 4, du: 2, bar: n.bar, deg: n.deg + 1 }, { st: n.st + n.du - 2, du: 2, bar: n.bar, deg: n.deg }); return; }
      out.push(n);
    });
    return out;
  };
  var under = function (deg, ch) { // a second voice below the tune: a third if the chord agrees, else the nearest chord tone further down
    var c = [-2, -3, -5, -4, -1]; for (var k = 0; k < c.length; k++) if (fit(deg + c[k], ch) === 0) return deg + c[k];
    return deg - 2;
  };
  var MEL = []; // per phrase: the notes the lead plays (for the picture and the score)
  PHRASES.forEach(function (P, pi) {
    useScale(P.mode);
    var T = P.at * 16, L = P.lead, O = P.other, t = P.tune.notes, key = P.b.key * 7 + P.vary * 13 + (P.sec.charCodeAt(0) % 5), notes = [];
    var len = Math.max(0, 16 * Math.min(P.n, BARS - P.at - (TURN ? 1 : 0)));
    var hookBar = P.theme.open.notes.filter(function (n) { return n.bar === 0; });
    if (P.mel === 'tune') { notes = P.deco ? ornament(t, key) : P.touch ? ornament(t, key + 31 * P.touch, 1 + P.touch % 2) : t; if (P.push) notes = push(notes) || ornament(notes, key + 1); }
    else if (P.mel === 'aug' || P.mel === 'low') { // the hook at half speed, then space
      hookBar.forEach(function (n) { notes.push({ st: n.st * 2, du: n.du * 2, bar: Math.floor(n.st / 8), deg: toChord(n.deg, chAt(P.prog, n.st * 2), n.du >= 4 ? 0 : 1), strong: n.strong }); });
      var z = notes[notes.length - 1], c3 = chAt(P.prog, 44);
      notes.push({ st: 40, du: 8, bar: 2, deg: toChord(Math.min(HI + 1, z.deg + 1), c3, 1), strong: true }, { st: 48, du: 10, bar: 3, deg: toChord(z.deg - 1, chAt(P.prog, 48), 0), strong: true });
    } else if (P.calls) { // down the river: each gauge says the hook in its own voice, Asheville on the bass
      P.calls = [0, 1, 2, 3].map(function (j) { return P.calls[j % P.calls.length]; });
      P.calls.forEach(function (g, j) {
        var c = chAt(P.prog, j * 16), by = toChord(hookBar[0].deg, c, 0) - hookBar[0].deg;
        hookBar.forEach(function (n) { notes.push({ st: j * 16 + n.st, du: n.du, bar: j, deg: n.deg + by, strong: n.strong, g: g }); });
      });
    } else if (P.mel === 'hook') { // the demos: the hook, moved to sit on each bar's chord
      var hk = P.hook ? slotsOf([P.beat]).map(function (x, i) { return Object.assign(x, { deg: P.hook[i] }); }) : hookBar, shift = P.hook ? 0 : toChord(hk[0].deg, chAt(P.prog, 0), 0) - hk[0].deg;
      hk.forEach(function (n) { notes.push({ st: n.st, du: n.du, bar: 0, deg: n.deg + shift, strong: n.strong }); });
    } else if (P.mel === 'run') { // the trend demo: Marshall runs up or down the chord, or stays where it is
      for (var x = 0; x < 16; x += 2) { var cx = chAt(P.prog, x), tx = [], mx; for (mx = 57; mx <= 81; mx++) if (cx.pcs.indexOf(pcm(mx)) >= 0) tx.push(mx);
        sing('M', T + x, 2, tx[bound(Math.round((tx.length - 1) * (P.way > 0 ? x / 14 : P.way < 0 ? 1 - x / 14 : 0.45 + (x % 4 ? 0.15 : 0))), 0, tx.length - 1)], { vel: 0.95, pluck: true }); }
    } else if (P.mel === 'frag') { // the first notes of the hook, one step higher each bar, then a run into the tune
      var cut = hookBar.filter(function (n) { return n.st < 8; }), tail = hookBar.filter(function (n) { return n.st >= 8; }), twice = P.vary % 3 === 1;
      if (P.vary % 3 === 2 && tail.length > 1) cut = tail.map(function (n) { return Object.assign({}, n, { st: n.st - 8 }); }); // another time: its last notes
      if (cut.length < 2) cut = hookBar.slice(0, 3);
      for (var j = 0; j < 3; j++) {
        var c0 = chAt(P.prog, j * 16), base = toChord(cut[0].deg + (P.flood === 'aeolian' ? 1 - j : j - 1), c0, 0) - cut[0].deg;
        [0].concat(twice && j ? [8] : []).forEach(function (off) { cut.forEach(function (n, k) { if (twice && j && n.st >= 8) return; // (or twice a bar)
          var d = Math.min(HI + 1, n.deg + base), st = j * 16 + n.st + off; if (n.st + off >= 16) return;
          notes.push({ st: st, du: Math.min(n.du, (off ? 16 : twice && j ? 8 : 16) - n.st), bar: j, deg: k === cut.length - 1 ? toChord(d, chAt(P.prog, st), 0) : d, strong: n.strong });
        }); });
      }
      var next = (PHRASES[pi + 1] || P).tune.notes[0], goal = next ? next.deg : 4, dir = goal >= 5 && P.flood !== 'aeolian' ? 1 : -1;
      [8, 10, 12, 14].forEach(function (x, k) { notes.push({ st: 48 + x, du: 2, bar: 3, deg: goal - dir * (4 - k), strong: false }); });
    }
    notes = notes.filter(function (n) { return n.st < len; }).map(function (n) { return Object.assign({}, n, { du: Math.min(n.du, len - n.st) }); });
    var top = 0, lowest = 99;
    notes.forEach(function (n) { n.ch = chAt(P.prog, n.cs != null ? n.cs : n.st); n.m = pitch(n.deg, n.ch); top = Math.max(top, n.m); lowest = Math.min(lowest, n.m); });
    var forward = !known(P) && (P.mel === 'aug' || P.mel === 'frag'); // the band is awake at night: so is the voice
    var oct = P.mel === 'low' ? -24 : P.flood ? (lowest >= 60 ? -12 : 0) : P.low && P.kit.down && L === 'F' && lowest > 62 ? -12 : L === 'M' && lowest > (known(P) ? 66 : 71) ? -12 : L === 'R' && top <= 69 ? 12 : 0;
    var deep = oct === -12 && (P.flood || (P.low && P.kit.down)); // (down there a phone hears only the overtones: let them through)
    var W = P.harmony ? VO.filter(function (v) { return v !== L && v !== O && G[v].q[hourAt(Math.max(0, P.at))] != null; })[0] : O !== L ? O : null; // who doubles the tune
    var loud = P.quiet ? 0.85 : { aug: 0.6, frag: P.lv[0] > 3 ? 0.95 : 0.72, tune: 0.95 }[P.mel] || 0.9;
    if (forward) loud *= P.mel === 'aug' ? 1.3 : P.sec === 'climb' ? 1.25 : 1.45; // (a climb goes high: it must not outdo its crest)
    if (P.sec === 'crest') loud *= 1.14;
    notes.forEach(function (n) {
      var who = n.g || L, swell = 0.86 + 0.14 * (top > lowest ? (n.m - lowest) / (top - lowest) : 1), vel = loud * swell * (n.strong || n.st % 4 === 0 ? 1 : 0.88), at = T + n.st, ch = n.ch;
      var g = n.du >= 2 && !P.low && P.mel !== 'aug' ? n.du - (n.du >= 4 ? 0.5 : 0.25) : n.du;
      n.at = at; n.m += n.g === 'A' ? -24 : oct; n.g = P.mel === 'low' ? 'A' : who;
      if (n.g === 'A') { bassNote(at, n.du, n.m, P.calls ? 0.4 : 0.95, P, 'tune'); if (P.calls || P.flood) bassNote(at, n.du, n.m + 12, (P.flood ? 2.3 : 1.65) * Math.pow(2, (47 - n.m) / 16), P, 'tune', 3); return; } // (its own turn, or a flood: an octave up as well and wide open, so that a phone plays it as loud as the others)
      sing(who, at, g, n.m, { vel: vel * (deep ? (P.flood === 'phrygian' ? 0.9 : 1.25) : 1), soft: P.mel === 'aug', open: deep ? (P.flood ? 2.4 : 1.7) : 1 });
      if (P.harmony && O !== L) { var hm = pitch(under(n.deg, ch), ch) + oct; if (hm < 57) hm += 12; if (Math.abs(n.m - hm) >= 3) sing(O, at, g, hm, { vel: 0.5 * vel, soft: true, second: true }); }
      if (P.doubled && W) sing(W, at, g, n.m + (top + oct <= (P.flood ? 72 : 69) ? 12 : -12), { vel: (P.flood ? 0.85 : 0.42) * vel, soft: !P.flood, second: true });
    });
    // the answer: where the tune holds its long notes (bars 2 and 4), the other gauge fills with three or four chord tones, up if its water is rising
    if ((P.dry ? P.touch % 3 === 2 : P.answer) && O !== L) [1, 3].forEach(function (j) {
      if ((j + 1) * 16 > len || P.lv[j] < (P.dry ? 2 : 3)) return;
      var c = chAt(P.prog, j * 16 + 10), up = ratePerHour(O, hourAt(P.at + j) - 3, hourAt(P.at + j)) >= 0 ? 1 : -1, tones = [], m;
      for (m = 57; m <= 76; m++) if (c.pcs.indexOf(pcm(m)) >= 0) tones.push(m);
      var k0 = up > 0 ? Math.floor(tones.length * 0.2) : Math.floor(tones.length * 0.75), pat = P.low ? [10, 14] : hash(key, 60 + j) < 0.5 ? [10, 12, 14] : [9, 11, 12, 14];
      pat.forEach(function (x, k) { var mm = tones[bound(k0 + up * k, 0, tones.length - 1)]; sing(O, T + j * 16 + x, (pat[k + 1] || 16) - x, mm, { vel: 0.5, pluck: true, soft: O !== 'M', second: true }); });
    });
    notes.forEach(function (n) { n.m += P.up || 0; });
    MEL.push(notes);
  });

  // ---- BASS (Asheville): the groove's own two-bar figure on the chord's bass note ----
  function bassNote(at, dur, m, vel, P, part, wide) { // part 'tune': it sings, and then it has one voice all year, like the other gauges. wide: opens the filter so many times
    var T = tone(at), I = T.I, how = part === 'tune' ? HB_COLOURS.winter.bass : P.colour.bass, open = how.open * (wide || 1), cut = Math.min(900 * Math.max(1, open), hz(m) * (4.2 + 2.6 * I) * (0.6 + 0.4 * T.clear) * (wide || 1)) * T.murk * how.open, last = lastNote.A;
    var o = { s: 'hb_bass', note: m, velocity: vel * how.gain, cutoff: cut, lpenv: envCap(cut, 1.5 + 0.8 * I, 2600) * T.murk, resonance: 9 + 4 * I, drive: 1.1 + 0.6 * I, attack: 0.005, decay: how.decay, sustain: how.sustain, release: P.low && P.colour.bass.decay > 0.6 ? 0.3 : 0.12 };
    if (last && at === last.end && last.m !== m && Math.abs(last.m - m) <= 5) { o.glide = last.m - m; o.gtime = 0.05; }
    lastNote.A = { m: m, end: at + dur };
    add(3, 'A', at, dur, ladder(o), m, vel, part || 'bass');
  }
  var lowLine = function (P) { return walkOf(P.prog, P.n, P.way != null ? P.way : P.tune.prog !== P.prog || P.second ? 0 : P.b.trend === 'rise' ? 1 : P.b.trend === 'fall' ? -1 : 0); };
  var BASSBAR = [], CHORDNAME = [], CHORDPCS = [], ROOTS = [];
  var each = function (str, fn) { // a rhythm string -> fn(step, char, length to the next character that is not a hold)
    for (var i = 0; i < 16; i++) { var c = str[i]; if (c === '-' || c === '.') continue; var j = i + 1; while (j < 16 && str[j] === '-') j++; fn(i, c, j - i); }
  };
  var firstChord = function (pi) { var Q = PHRASES[pi + 1] || PHRASES[0]; return chAt(Q.prog, 0); };
  var stops = function (P, j) { return P.build && j === P.n - 1 && !P.low ? 12 : 16; }; // the band stops for the last beat before the tune
  var spell = function (c, up) { // a chord's name in sharps, moved up with the key: A#maj7, G/B
    return c.name.replace(/[A-G][#b]?/g, function (x) { return HB_NOTE[pcm({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[x[0]] + (x[1] === '#' ? 1 : x[1] === 'b' ? -1 : 0) + (up || 0))]; });
  };
  PHRASES.forEach(function (P, pi) {
    var low = lowLine(P);
    eachBar(P, function (j, b) {
      var c0 = chAt(P.prog, j * 16), c1 = chAt(P.prog, j * 16 + 8), r0 = low[2 * j], r1 = low[2 * j + 1], next = j < P.n - 1 ? low[2 * j + 2] : rootOf(firstChord(pi)), lv = P.lv[j], T = b * 16, up = P.up || 0;
      BASSBAR[b] = r0 + up; CHORDNAME[b] = c0 === c1 ? spell(c0, up) : spell(c0, up) + ' > ' + spell(c1, up); CHORDPCS[b] = c0.pcs.map(function (p) { return pcm(p + up); }); ROOTS[b] = pcm(c0.root + up);
      if (TURN && b === BARS - 1) return;
      if (P.mel === 'low' || P.noBass || (P.calls && P.calls[j] === 'A')) return; // the bass has the tune
      var brk = stops(P, j), same = function (k) { return k >= 0 && k < P.n && chAt(P.prog, k * 16) === c0 && c0 === c1; };
      if (P.low && P.kit.low && lv > 1) { // low water in one of its feels
        each(P.kit.low[j % 2 && same(j - 1) ? 1 : 0], function (x, k, n) { var r = x >= 8 ? r1 : r0, c = x >= 8 ? c1 : c0; bassNote(T + x, n, k === 'f' ? r + (c.pcs.indexOf(pcm(r + 7)) < 0 ? 12 : 7) : r, k === 'R' ? 0.8 : k === 'r' ? 0.5 : 0.6, P); });
        return;
      }
      if (P.dry && P.n > 1) { // low water: one long root, and nothing until the chord moves
        if (!(j % 2 && same(j - 1))) bassNote(T, j % 2 === 0 && same(j + 1) ? 28 : c0 === c1 ? 14 : 8, r0, 0.8, P);
        if (c0 !== c1) bassNote(T + 8, 7, r1, 0.7, P);
        return;
      }
      if (lv <= 2 || P.sec === 'night') { // a long root, and its fifth on the way out
        if (lv >= 1 && (P.sec !== 'night' || j % 2 === 0 || c0 !== chAt(P.prog, j * 16 - 16 < 0 ? 0 : j * 16 - 16))) bassNote(T, P.sec === 'night' ? 14 : c0 === c1 ? brk : 8, r0, 0.8, P);
        if (c0 !== c1 && P.sec !== 'night') bassNote(T + 8, brk - 8, r1, 0.8, P);
      } else each(P.kit.bass[(j + (P.n === 1 ? b : 0) + (P.flip || 0)) % 2], function (x, k, n) {
        if (x >= brk) return;
        var c = x >= 8 ? c1 : c0, r = x >= 8 ? r1 : r0, m = r, nr = next;
        if (x === 8 && c1 !== c0) k = 'R';
        if (k === 'o') m = r + 12; else if (k === 'f') { m = r + 7; if (c.pcs.indexOf(pcm(m)) < 0) m = r + 12; }
        else if (k === 'a') { m = nr > r ? nr - 2 : nr < r ? nr + 2 : r - 5; var sc = pcm(m - TONIC); if (SC.indexOf(sc) < 0 && c.pcs.indexOf(pcm(m)) < 0) m += nr > r ? 1 : -1; }
        bassNote(T + x, Math.min(n, brk - x), m, k === 'R' ? 1 : k === 'o' ? 0.72 : 0.8, P);
      });
      if (PEDAL(NOW ? P.band || BAND[N - 1] : BAND[hh(b)], tone(T + 8).I) && lv >= 2) { // the flood pedal: the root an octave down, held
        var tm = 26 + pcm(r0 - 2), It = tone(T + 8).I;
        add(3, 'taurus', T, c0 === c1 ? brk : 8, ladder({ s: 'hb_taurus', note: tm, velocity: 1, cutoff: 130 * (1 + It) * tone(T + 8).murk, resonance: 5, lpenv: 2.4, lpattack: 0.01, lpdecay: 1.0, lpsustain: 0.35, lprelease: 0.6,
          drive: 0.9, attack: 0.02, decay: 2, sustain: 0.8, release: 0.5, gain: (LADDER ? 1 : 0.7) * (0.1 + 0.16 * It) * (P.flood ? 0.45 : 1) }), tm, 0.17 + 0.3 * It, 'bass');
      }
    });
  });

  // ---- THE CHORDS: voice-led between D3 and G4, held and struck by the season's voices; oxygen opens them, mud closes them; they
  // lean back when the band is full. In low water a major chord is empty, only root, fifth and ninth; a minor one keeps its third ----
  var PADLO = 50, PADHI = 67, prevV = [55, 58, 62, 65];
  var voicing = function (ch, empty) { // the closest inversion to the last chord
    var pcs = ch.pcs.slice(0, 4), best = null; if (ch.q === 'maj7') pcs = pcs.slice(1); // (the bass has the root)
    if (empty) pcs = [ch.root, pcm(ch.root + 7)].concat(pcs.filter(function (p) { return p === pcm(ch.root + 2) || p === pcm(ch.root + 3); }));
    var sets = pcs.map(function (p) { var o = []; for (var m = PADLO; m <= PADHI; m++) if (pcm(m) === p) o.push(m); return o; });
    (function go(i, cur) {
      if (i === sets.length) {
        var v = cur.slice().sort(function (a, b) { return a - b; }), c = 0;
        for (var k = 0; k < v.length; k++) { c += Math.abs(v[k] - prevV[Math.min(prevV.length - 1, Math.round(k * (prevV.length - 1) / Math.max(1, v.length - 1)))]); if (k && v[k] - v[k - 1] < 2) c += 14; if (k && v[k] < 55 && v[k] - v[k - 1] < 4) c += 3; }
        c += 0.4 * Math.abs(mean(v) - 59);
        if (!best || c < best.c) best = { c: c, v: v };
        return;
      }
      sets[i].forEach(function (m) { go(i + 1, cur.concat([m])); });
    })(0, []);
    prevV = best.v; return best.v;
  };
  // a chord leaves out a note a semitone from one the tune holds. HELD: the tune's longer notes, by the bar they begin in
  var HELD = PHR.map(function () { return []; });
  MEL.forEach(function (notes) { notes.forEach(function (n) { var b = Math.floor(n.at / 16); if (n.du >= 3 && HELD[b]) HELD[b].push(n); }); });
  var rubs = function (m, from, to) {
    var sour = function (n) { return Math.abs(n.m - m) === 1 && Math.min(to, n.at + n.du) - Math.max(from, n.at) >= 3; };
    for (var b = Math.max(0, Math.floor(from / 16) - 1); b * 16 < to && b < BARS; b++) if (HELD[b].some(sour)) return true;
    return false;
  };
  var segs = [];
  PHRASES.forEach(function (P) {
    eachBar(P, function (j, b) {
      if (TURN && b === BARS - 1) return;
      var c0 = chAt(P.prog, j * 16), c1 = chAt(P.prog, j * 16 + 8), parts = c0 === c1 ? [[0, 16, c0]] : [[0, 8, c0], [8, 8, c1]];
      parts.forEach(function (p) {
        var last = segs[segs.length - 1], n = p[1]; if (p[0] + n === 16) n -= 16 - stops(P, j);
        if (last && last.ch === p[2] && last.P === P && last.at + last.n === b * 16 + p[0]) last.n += n; else segs.push({ at: b * 16 + p[0], n: n, ch: p[2], P: P, lv: P.lv[j], j: j });
      });
    });
  });
  var leanOn = FLNOW === 'aeolian' ? ['Gm', 'Am'] : FLNOW ? ['Cm', 'Eb'] : BAND[N - 1] === 'dry' ? ['G', 'C'] : ['A7sus4', 'A7']; useScale(FLNOW || mode); leanOn = leanOn.map(function (x) { return chord(colour(x, FLNOW ? 'flood' : BAND[N - 1])); }); // into now (low water has no dominant)
  if (TURN) leanOn.forEach(function (c, k) { segs.push({ at: LAST + 8 * k, n: 8, ch: c, P: PHRASES[PHRASES.length - 1], lv: 4, j: 3 }); });
  segs.forEach(function (sg) {
    useScale(sg.P.mode);
    var P = sg.P, T = tone(sg.at), C = P.colour, sec = sg.n / 16 / 0.4, v = voicing(sg.ch, P.dry); if (!NOW || P.at >= HEARD) v = v.filter(function (m) { return !rubs(m + (P.up || 0), sg.at, sg.at + sg.n); });
    var calm = sg.lv <= 2, build = P.build ? 0.7 + 0.35 * sg.j : 1;
    var open = (2.2 + 2.2 * T.light + 3.6 * T.air) * T.murk, roof = 3200 + 2600 * T.air, pan = function (k) { return v.length > 1 ? 0.18 + 0.64 * k / (v.length - 1) : 0.5; };
    var stab = P.kit.stab, full = P.sec === 'noon' || P.sec === 'dusk' || P.sec === 'crest' || P.strike; // the full band: the chords are struck in the groove's rhythm, over or instead of the held ones
    var strike = stab && C.struck[1] > 0 && !P.build && sg.lv >= C.struck[2] && (C.struck[2] < 5 || full);
    if (strike) for (var b0 = Math.floor(sg.at / 16); b0 * 16 < sg.at + sg.n; b0++) each(stab, function (x, c, n) {
      var t = b0 * 16 + x; if (t < sg.at || t >= sg.at + sg.n) return;
      var A = tone(t), fm = HB_FM[C.struck[0]], long = fm ? Math.max(3, n) : n; if (!known(P)) long = Math.min(long, sg.at + sg.n - t); // (not over the next chord)
      v.forEach(function (m, k) { add(5, 'pad', t + C.roll * k, Math.max(1, long - (known(P) ? 0 : C.roll * k)), { s: C.struck[0], note: m, velocity: C.struck[1] * (c === 'o' ? 0.8 : 1.05) * (P.sec === 'night' ? 0.7 : 1), cutoff: Math.min(3600 + 2000 * A.air, hz(m) * (2.6 + 2 * A.light + 3 * A.air) * (0.65 + 0.35 * A.clear) * A.murk * (fm ? 2 : 1)), lpenv: 1.2 * A.murk, lpattack: 0.003, lpdecay: 0.16, lpsustain: 0.3, pan: pan(k),
        attack: 0.006, decay: fm ? 0.9 : 0.25, sustain: fm ? 0.12 : 0.45, release: 0.14 }, m, 0.7, 'chords'); });
    });
    if (strike && !C.under) return;
    v.forEach(function (m, k) {
      var cut = hz(m) * open * (0.6 + 0.4 * T.clear) * (1 + 0.4 * T.I) * build * (P.flood ? 1.7 : 1);
      add(5, 'pad', sg.at, sg.n, { s: C.held[0], note: m, velocity: (P.quiet ? 0.6 : 1) * C.held[1] * (strike ? C.under : 1) * (calm ? 1 : sg.lv >= 4 ? 0.72 : 0.85) * (1 - 0.25 * T.air), cutoff: Math.min(roof, cut), pan: pan(k),
        hcutoff: P.flood ? 170 : undefined, attack: calm ? Math.min(0.9, 0.35 * sec) : 0.12, release: calm ? 0.9 : 0.45 }, m, 0.9, 'chords');
    });
    if (P.flood && sg.lv >= 4 && P.groove !== 'wake') v.slice(-2).forEach(function (m, k) { add(5, 'pad', sg.at, sg.n, { s: C.held[0], note: m + 12, velocity: 0.5 * C.held[1], cutoff: 2400 * T.murk, pan: 0.25 + 0.5 * k, attack: 0.12, release: 0.45 }, m + 12, 0.6, 'chords'); });
    // a lot of oxygen: the top of the chord again, an octave up, like light on the water
    if (T.air > 0.3 && !P.dry) v.slice(-2).forEach(function (m, k) { if (!rubs(m + 12 + (P.up || 0), sg.at, sg.at + sg.n)) add(5, 'pad', sg.at, sg.n, { s: 'hb_air', note: m + 12, velocity: 0.7 * T.air * (calm ? 1 : 0.8), cutoff: 5200 * T.murk * (0.6 + 0.4 * T.clear), pan: 0.3 + 0.4 * k, attack: Math.min(0.7, 0.3 * sec), release: 0.8 }, m + 12, 0.4 * T.air); });
  });

  // ---- THE ARPEGGIO: chord tones in the groove's own figure, on the season's voice. Marshall's, unless Marshall is singing ----
  var strum = function (V, id, g, at, m, vel, open) {
    var T = tone(at), cut = Math.min(3400 + 1600 * T.air, hz(m) * (1.6 + 1.6 * T.light + 1.6 * T.air) * (0.7 + 0.3 * T.clear) * T.murk * V.tone * open);
    add(id, g, at, V.len, { s: V.s, note: m, velocity: V.gain * vel, cutoff: cut, lpenv: 1.2 * T.murk, lpattack: 0.002, lpdecay: 0.12, lpsustain: 0.1,
      attack: 0.003, decay: V.decay, sustain: V.sustain, release: V.release, delay: V.echo, hcutoff: V.hp, pan: at % 4 < 2 ? 0.3 : 0.7, arp: 1 }, m, 0.5 * vel, 'arpeggio');
  };
  var rungs = function (c, base, top) { var out = [], m; for (m = base; m <= Math.min(top || 81, base + 24); m++) if (c.pcs.indexOf(pcm(m)) >= 0) out.push(m); return out; }; // a chord's notes, going up
  PHRASES.forEach(function (P, pi) {
    var V = P.colour.arp, own = P.lead !== 'M' && !(P.other === 'M' && (P.harmony || P.doubled || P.answer)) && P.mel !== 'low', front = P.build || P.sec === 'night' || P.sec === 'bridge' || P.sec === 'demo';
    if (P.join && P.low && PHRASES[pi + 1]) { // half a bar before the feel changes, the next one's voice comes in with three notes
      var W = PHRASES[pi + 1].colour.arp, up3 = rungs(chAt(P.prog, 16 * P.n - 4), 57 + W.lo, W.hi);
      [10, 12, 14].forEach(function (x, k) { strum(W, 5, 'arp', (P.at + P.n - 1) * 16 + x, up3[Math.min(k, up3.length - 1)], 0.6 + 0.1 * k, 1); });
    }
    if (P.calls || P.bare) return;
    eachBar(P, function (j, b) {
      var alone = P.lv[j] < 2 && P.sec === 'night' && !known(P) && P.colour.night; // it goes on through the night, softly
      if ((P.lv[j] < 2 && !alone) || (TURN && b === BARS - 1) || (P.opening && j < 2)) return;
      var q = (j + (P.n === 1 ? b : 0) + (P.flip || 0)) % 2, str = (P.build ? (j < 2 ? P.colour.soft : P.colour.climb) : P.sec === 'night' ? P.colour.soft : P.kit.arp)[q];
      var base = (front ? 57 : 53) + V.lo, open = P.build ? 0.7 + 0.35 * j : 1, end = P.join && P.low && j === P.n - 1 ? 8 : stops(P, j);
      for (var x = 0; x < end; x++) {
        if (str[x] === '.' || str[x] === undefined) continue;
        var tones = rungs(chAt(P.prog, j * 16 + x), base, V.hi);
        strum(V, own ? 4 : 5, own ? 'M' : 'arp', b * 16 + x, tones[Math.min(tones.length - 1, +str[x])], (alone ? P.colour.night : front ? 1 : V.body) * (x % 4 === 0 ? 1 : x % 2 === 0 ? 0.8 : 0.62), open);
        if (V.fast && P.lv[j] >= 4) strum(V, own ? 4 : 5, own ? 'M' : 'arp', b * 16 + x + 0.5, tones[Math.min(tones.length - 1, +str[x] ? +str[x] - 1 : 1)], 0.5 * V.body, open);
      }
    });
  });

  // ---- DRUMS: one kit, a pattern per groove, a fill every 8 bars. Muddy water shakes the shaker ----
  var LIGHT_KIT = { brush: 1, rim: 1, shaker: 1, conga: 1 };
  var hit = function (at, s, vel, o, as) { add(7, s, at, 1, Object.assign({ s: 'hb_' + (as || s), velocity: vel }, o || {}), s === 'kick' ? 31 : s === 'tom' || s === 'conga' ? o.note : null, vel, LIGHT_KIT[s] ? 'light' : 'drums'); };
  PHRASES.forEach(function (P, pi) {
    var K = P.kit, still = P.low, quiet = still ? 0.8 : P.groove === 'walk' ? 0.8 : 1;
    var lean = NOW && P.at < HEARD ? null : P.groove === 'drive' ? { 5: [0.34, 0.24], 4: [0.2, 0.16], 2: [0.12, 0.16] } : P.flood === 'phrygian' ? { 5: [0.5, 0.3], 4: [0.4, 0.22], 2: [0.35, 0.22], 1: [0.4, 0.22] } : { 5: [0.22, 0.26], 4: [0.12, 0.16], 2: [0.07, 0.16] };
    eachBar(P, function (j, b) {
      var lv = P.lv[j], T = b * 16, q = (j + (P.n === 1 ? b : 0) + (P.flip || 0)) % 2, x;
      if (P.noDrums || (TURN && b === BARS - 1)) return;
      var turn = P.join && j === P.n - 1; // the last bar before the feel changes: a fill, or in low water two taps in an empty half bar
      if (turn && still) { hit(T + 12, 'rim', 0.4); hit(T + 14, 'rim', 0.28); }
      if (lv < 3) { if (P.colour.hush && !DEMO && !known(P) && (lv > 1 || !still)) each(P.colour.hush[1], function (x, c) { if (!turn || !still || x < 8) hit(T + x, P.colour.hush[0], c === 'x' ? 0.45 : 0.2); }); return; }
      var eight = Math.floor((T0 * (NOW ? 0 : 1) + b) / 4) % 2 === 1, fill = j === 3 && (P.build || P.sec === 'noon' || eight || turn) && !still, stop = turn && still ? 8 : fill ? (P.build ? 8 : 12) : 16;
      var line = function (s, str, gain, min, o) {
        if (!str || lv < min) return;
        for (x = 0; x < stop; x++) { var c = str[q][x]; if (c === '.' || c === undefined) continue; hit(T + x, s, gain * quiet * (c === 'o' ? 0.45 : 1), Object.assign({}, o, c === 'X' ? { open: 1 } : {}, s === 'conga' || s === 'tom' ? { note: s === 'tom' ? (P.flood ? [45, 43, 40] : [50, 47, 43])[Math.floor(x / 6)] : c === 'o' ? 55 : 60 } : {}), s === 'tom' && P.flood ? 'taiko' : null); }
      };
      line('kick', K.kick, P.flood ? 0.8 : 1, 3, lean ? { duck: lean } : null); line('snare', K.snare, P.flood ? 1.2 : 0.9, 4); line('rim', K.rim, 0.8, still ? 3 : 4); line('hat', K.hat, 0.7, 4);
      line('brush', K.brush, 0.9, 3); line('conga', K.conga, 0.8, 3); line('tom', K.tom, P.flood ? 1.3 : 0.8, 4); line('boom', P.grand ? ['x.......x.......', 'x.......x.......'] : K.boom, 1, 3, lean ? { duck: lean } : null);
      var mud = tone(T).mud; line('shaker', K.shaker, 0.45 + 0.6 * mud, 3, mud > 0.5 ? { grain: 4600 * Math.pow(0.3, (mud - 0.5) / 0.5) } : null);
      if (fill) {
        var F = P.flood ? (P.build ? [[8, 'tom', 0.45, 45], [9, 'tom', 0.4, 45], [10, 'tom', 0.6, 45], [11, 'tom', 0.5, 43], [12, 'tom', 0.8, 43], [13, 'tom', 0.75, 43], [14, 'tom', 1, 40], [15, 'tom', 1.1, 40]] : [[12, 'tom', 0.9, 45], [13, 'tom', 0.6, 45], [14, 'tom', 1, 43], [15, 'tom', 1, 40]])
          : P.build ? [[8, 'snare', 0.4], [10, 'snare', 0.5], [11, 'snare', 0.4], [12, 'tom', 0.9, 50], [13, 'snare', 0.6], [14, 'tom', 0.95, 45], [15, 'tom', 1, 41]]
          : P.groove === 'walk' || P.groove === 'half' || P.groove === 'ease' ? [[12, 'rim', 0.7], [14, 'tom', 0.6, 48], [15, 'tom', 0.6, 43]] : [[12, 'snare', 0.7], [13, 'snare', 0.45], [14, 'tom', 0.9, 48], [15, 'tom', 0.9, 43]];
        F.forEach(function (f) { hit(T + f[0], f[1], f[2] * quiet, f[3] ? { note: f[3], pan: f[3] > (P.flood ? 43 : 47) ? 0.35 : 0.65 } : {}, P.flood ? 'taiko' : null); });
      }
    });
  });

  // ---- MARKERS: the few sounds that point at something ----
  var HOURS = [], HOME = [], i;
  for (i = 0; i < BARS; i++) { HOURS.push(hourOfDay(HOUROF[i])); HOME.push(false); }
  var bell = function (at, m, vel) { add(8, 'clock', at, 12, { note: m, velocity: vel }, m, vel); };
  var wash = function (at, vel) { add(6, 'wash', at, 8, { s: 'hb_wash', velocity: vel, gain: 0.2 }, null, vel); };
  var swell = function (at, vel) { add(6, 'swell', at, 32, { s: 'hb_wash', rise: 1, velocity: vel, gain: 0.2 }, null, 0.6); };
  if (!DEMO) PHRASES.forEach(function (P, pi) {
    var T = P.at * 16;
    if (NOW ? P.sec === 'night' : hourOfDay(P.at) === 0) bell(T, 57, 1);                                 // midnight
    if (NOW ? pi === 0 : hourOfDay(P.at) === 12) bell(T, 62, 0.8);                                       // noon
    if (P.build && !P.low) swell(T + 32, 0.7);
    var before = PHRASES[pi - 1] || (NOW ? PHRASES[PHRASES.length - 1] : null);
    if (P.flood && (P.enter || (P.groove !== 'wake' && P.lv[0] >= 4))) add(6, 'wash', T, 24, { s: 'hb_break', velocity: P.enter || P.sec === 'crest' ? 1 : 0.6, gain: 0.55 }, null, 1);
    else if (before && !P.low && P.lv[0] >= 4 && (before.build || before.sec === 'bridge' || P.up && !before.up || (P.groove === 'drive' && before.groove !== 'drive'))) wash(T, 1);
    if (NOW && pi === 0) wash(T, 0.7);
    if (P.homecoming && P.at + 3 < BARS) { bell(T + 48, 62, 1); bell(T + 52, 69, 0.8); HOME[P.at + 3] = true; }
  });
  // a crest reaching a gauge: that gauge runs up the chord, like a coin
  var PLACE = { R: 0.25, F: 0.4, A: 0.55, M: 0.75 }; // where each gauge stands from left to right
  if (!NOW) CRESTS.forEach(function (c) {
    var P = PHRASES[PHR[c.bar]], v = c.gauge, ch = chAt(P.prog, (c.bar - P.at) * 16 + 8), m, tones = []; for (m = v === 'M' || v === 'A' ? 57 : 62; tones.length < 6; m++) if (ch.pcs.indexOf(pcm(m)) >= 0) tones.push(m);
    if (P.flood) { m = 45 + pcm(ch.root - 45); ({ R: [12, 0], F: [7, 0], A: [0, -12], M: [-5, -12] })[v].forEach(function (d) { add(8, 'crest', c.bar * 16 + 8, 16, { note: m + d, velocity: 1.6, pan: PLACE[v] }, m + d, 1); }); return; } // (in a flood it is one low bell)
    tones.forEach(function (m, k) { if (m <= 81) add(8, 'crest', c.bar * 16 + 8 + k, k === 5 ? 3 : 1, { s: 'hb_chip', note: m, velocity: 0.55 + 0.09 * k, cutoff: 2600, attack: 0.003, decay: 0.2, sustain: 0.2, release: 0.12, gain: 0.2, pan: PLACE[v] }, m, 0.8); });
  });

  // ---- WATER: a drop when a gauge moves a step, drops and a hiss when it rains, the riverbed's roar in a flood ----
  for (i = 0; i < BARS; i++) {
    var P0 = PHRASES[PHR[i]], T1 = tone(i * 16), moved = NOW ? [] : KEYS.filter(function (v) { return G[v].mv[i] !== 0; }).slice(0, 2); useScale(P0.mode);
    moved.forEach(function (v, k) {
      var c = chAt(P0.prog, (i - P0.at) * 16), up = G[v].mv[i] > 0, m = up ? 69 : 62; while (c.pcs.indexOf(pcm(m)) < 0) m++;
      add(6, 'drop', i * 16 + (k ? 11 : 3) + (hash(T0 + i, 40 + k) < 0.5 ? 0 : 2), 2, { s: 'hb_drop', note: m, velocity: 0.7, pan: { R: 0.2, F: 0.4, A: 0.6, M: 0.8 }[v] }, m, 0.8);
    });
    for (var x = 0; x < 16; x++) { // each sixteenth is a drop or not, more likely the harder it rains; the drops are notes of the chord
      var Tr = tone(i * 16 + x), roll = hash((NOW ? N : T0) + i, 300 + x); if (Tr.rain <= 0.02 || roll > 0.12 + 0.75 * Tr.rain) continue;
      var ring = [], cr = chAt(P0.prog, (i - P0.at) * 16 + x), mr; for (mr = 64; mr <= 81; mr++) if (cr.pcs.indexOf(pcm(mr)) >= 0) ring.push(mr);
      mr = ring[Math.floor(hash(i, 400 + x) * ring.length)];
      add(6, 'rain', i * 16 + x, 2, { s: 'hb_drop', note: mr, velocity: 0.5 + 0.9 * hash(i, 500 + x), gain: 0.2 + 0.12 * Tr.rain, pan: 0.1 + 0.8 * hash(i, 600 + x) }, mr, Tr.rain);
    }
    var hiss = NOW && !DEMO ? 64 : 16;
    if (T1.rain > 0.02 && i % (hiss / 16) === 0) add(6, 'rain', i * 16, hiss, { s: 'crackle', density: 0.04 + 0.36 * T1.rain, gain: 0.12 + 0.2 * T1.rain }, null, T1.rain);
    if (P0.flood && i % 2 === 0) add(6, 'heave', i * 16, 32, { s: 'hb_heave', velocity: (P0.groove === 'wake' ? 0.7 : 1) * (0.25 + 0.75 * T1.I * T1.I), gain: 0.8 }, null, T1.I);
    if (T1.I > 0.05 && !DEMO && i % 4 === (NOW ? 0 : ((-HOUR0 % 4) + 4) % 4)) add(6, 'roar', i * 16, 64, Object.assign({ s: 'brown', cutoff: 260 + 900 * T1.I, gain: 0.7 * Math.pow(T1.I, 0.7) }, P0.flood ? { cutoff: 700 + 900 * T1.I, hcutoff: 160, gain: (P0.groove === 'wake' ? 0.6 : 1) * (0.5 + 1.2 * T1.I * T1.I) } : {}), null, T1.I);
  }

  // ---- THE TURN: the last bar before now. The chord that leads home, a fill, and three notes that run into today's tune ----
  if (TURN) {
    useScale(FLNOW || mode);
    var D9 = latest(), goal = D9.a.open.notes[0].deg, dg = goal >= 5 ? 1 : -1, Lp = PHRASES[PHRASES.length - 1], c9 = leanOn[1], r9 = rootOf(leanOn[0]);
    [[0, 5, r9], [6, 2, r9], [8, 2, rootOf(c9) + 12], [10, 2, rootOf(c9)]].forEach(function (n) { bassNote(LAST + n[0], n[1], n[2], 0.9, Lp); });
    [6, 8, 10, 12].forEach(function (x, k) { sing(D9.first, LAST + x, 2, pitch(goal - dg * (4 - k), c9), { vel: 0.8 }); });
    if (!Lp.low) {
      [[0, 'kick', 1], [8, 'snare', 0.4], [10, 'snare', 0.5], [11, 'snare', 0.4], [12, 'tom', 0.9, 50], [13, 'snare', 0.6], [14, 'tom', 0.95, 45], [15, 'tom', 1, 41]].forEach(function (f) { hit(LAST + f[0], f[1], f[2] * 0.9, f[3] ? { note: f[3] } : {}); });
      swell(LAST - 16, 0.6);
    }
    CHORDNAME[BARS - 1] = spell(leanOn[0]) + ' > ' + spell(c9); CHORDPCS[BARS - 1] = c9.pcs; ROOTS[BARS - 1] = c9.root; BASSBAR[BARS - 1] = r9;
  }

  thin();
  // ---- PATTERNS: static patch settings per voice (per-note values win). Orbits share effects, one room size each:
  // 1 bass (dry) | 2 the singers (room 3 s, dotted-eighth echo) | 4 arpeggio and pluck (echo) | 5 chords and bells (5 s) | 8 drums and water (2.5 s)
  var gl = function (x) { return LADDER ? x : 0.7 * x; }; // the biquad fallback runs hotter
  var with0 = function (pat, stat) { return pat.fmap(function (v) { return Object.assign({}, stat, v); }); };
  var lad = { ftype: FT, fanchor: 0 }, soft12 = { ftype: '12db', fanchor: 0 };
  var LOOP = opts.loop !== false && !DEMO && !opts.thenNow, LOOPN = BARS + (NOW ? 0 : Math.max(0, +opts.loopGap || 0));
  var ev = function (id, f) { return hbEvents(f ? EVENTS[id].filter(f) : EVENTS[id], LOOPN, LOOP, +opts.from || 0); };
  var MIX = Object.assign({ R: 0.82, F: 1.5, M: 0.92, A: 0.46, pad: 0.34, arp: 1.1, bell: 0.34, kick: 0.48, snare: 0.36, boom: 0.55, brush: 0.5, hat: 0.32, shaker: 0.32, rim: 0.24, tom: 0.42, taiko: 0.42, conga: 0.42, drop: 0.14 }, opts.mix || {});
  var lead0 = Object.assign({ lpattack: 0.008, lpdecay: 0.3, lpsustain: 0.4, lprelease: 0.3, room: 0.22, roomsize: 3, delay: 0.2, delaysync: 3 / 16, delayfeedback: 0.32, orbit: 2 }, lad);
  var headwaters = with0(ev(1), Object.assign({}, lead0, { gain: gl(MIX.R), pan: 0.34 })).analyze(1).fft(5);
  var valley = with0(ev(2), Object.assign({}, lead0, { gain: gl(MIX.F), pan: 0.46 })).analyze(2).fft(5);
  var city = with0(ev(3), Object.assign({ lpattack: 0.004, lpdecay: 0.3, lpsustain: 0.3, lprelease: 0.12, orbit: 1, gain: gl(MIX.A) }, lad)).analyze(3).fft(7);
  var chip = Object.assign({ orbit: 4, delay: 0.24, delaysync: 3 / 16, delayfeedback: 0.35, gain: MIX.arp }, soft12);
  var below = with0(ev(4, function (e) { return !e.v.arp; }), Object.assign({}, lead0, { orbit: 4, gain: gl(MIX.M), pan: 0.62 })).analyze(4).fft(6);
  var arpM = with0(ev(4, function (e) { return e.v.arp; }), chip).analyze(4).fft(6);
  var arpX = with0(ev(5, function (e) { return e.v.arp; }), chip).analyze(5).fft(5);
  var pad = with0(ev(5, function (e) { return !e.v.arp; }), Object.assign({ decay: 1, sustain: 0.85, room: 0.4, roomsize: 5, orbit: 5, gain: MIX.pad, lpenv: 0 }, soft12)).analyze(5).fft(5);
  var KIT = { kick: { room: 0.04 }, snare: { room: 0.2 }, boom: { room: 0.2 }, brush: { room: 0.15, pan: 0.56 }, hat: { pan: 0.62 }, shaker: { pan: 0.36 }, rim: { room: 0.25, pan: 0.42 }, tom: { room: 0.2 }, taiko: { room: 0.25 }, conga: { room: 0.2, pan: 0.6 } };
  var KITS = {}; Object.keys(KIT).forEach(function (k) { KITS['hb_' + k] = Object.assign({ orbit: 8, roomsize: 2.5, gain: MIX[k] }, KIT[k]); });
  var drums = ev(7).fmap(function (v) { return Object.assign({}, KITS[v.s], v); }).analyze(7).fft(5);
  var WATER = { brown: { ftype: '12db', attack: 1.2, sustain: 1, release: 2, orbit: 8 }, crackle: { attack: 0.3, sustain: 1, release: 0.8, cutoff: 3200, hcutoff: 400, orbit: 8 },
    hb_drop: { gain: MIX.drop, room: 0.3, roomsize: 2.5, orbit: 8, decay: 0.09, sustain: 0 }, hb_wash: { room: 0.3, roomsize: 2.5, orbit: 8, decay: 0.8, sustain: 0 } };
  var water = ev(6).fmap(function (v) { return Object.assign({}, WATER[v.s], v); }).analyze(6).fft(5);
  var bells = with0(ev(8), { s: 'hb_bell', room: 0.45, roomsize: 5, orbit: 5, gain: MIX.bell, decay: 2, sustain: 0 }).analyze(8).fft(5);
  var pattern = LIB.stack(city, pad, headwaters, valley, below, arpM, arpX, bells, water, drums).postgain(DEMO ? LOUD[DEMO] : 1);

  // ---- SCORE for the page: per-bar arrays (index = bar) plus every event ----
  useScale(mode);
  var perBar = function (f) { var a = []; for (var i = 0; i < BARS; i++) a.push(f(i, PHRASES[PHR[i]], i - PHRASES[PHR[i]].at)); return a; };
  var NAMES = { night: 'night', dawn: 'dawn', day: 'morning', noon: 'noon', bridge: 'afternoon', dusk: 'dusk', river: 'down the river', up: 'up the river', demo: 'demo' };
  var leads = function (i, P, j) { return P.mel === 'low' ? 'A' : P.calls ? P.calls[j] : P.lead; };
  // WHY: the engine's own reasons, one object per bar (bars of a phrase that agree share it). The page writes its sentences from
  // these and from nothing else
  var SCALENAME = { dorian: ' minor (Dorian)', mixolydian: ' major with a flat seventh (Mixolydian)', ionian: ' major', lydian: ' major with a raised fourth (Lydian)', phrygian: ' minor with a flat second (Phrygian)', aeolian: ' minor (Aeolian)' };
  var span = data.temp14 != null ? (data.temp14Days == null ? 14 : +data.temp14Days) : temps.length / 24; // days with a reading
  var scaleWhy = DEMO ? null : tempC != null ? 'the water averaged ' + tempC.toFixed(1) + ' C over ' + (span >= 13 ? 'two weeks' : Math.max(1, Math.round(span)) === 1 ? 'a day' : Math.round(span) + ' days') : 'the water is usually about ' + Math.round(temp) + ' C on this date';
  var dayName = function (h) { return new Date(Date.UTC(2026, 0, 1) + (T0 + h) * 36e5).toUTCString().slice(0, 11).replace(',', ''); }; // 'Thu 24 Dec'
  var AGO = ['the last 24 hours', 'the day before', 'two days before', 'three days before'];
  var dayAt = function (h0) { // the 24 hours from h0, by name. A week that is not cut at midnight begins and ends with a day that is no date
    if (NOW) return AGO[Math.round((N - 24 - h0) / 24)] || dayName(h0 + 12);
    return hourOfDay(h0) === 0 ? dayName(h0 + 12) : h0 === 0 ? 'the first 24 hours' : 'the last 24 hours';
  };
  var dayOn = function (h0) { var d = dayAt(h0); return /^the (first|last)/.test(d) ? 'in ' + d : /\d/.test(d) ? 'on ' + d : d; };
  var pct = function (doublings) { var p = 100 * (Math.pow(2, doublings) - 1); return (p > 0 ? '+' : '') + Math.round(p) + '%'; };
  // THE TREND of a bar: a climb's own, as soon as the river has left its low; before that, and everywhere else, the day's. The word,
  // the sentence and the meter are all read from here
  var moved = function (i, P) {
    if (DEMO) return { way: P.way < 0 ? 'fall' : P.way > 0 ? 'rise' : 'flat', by: 0 };
    var up = P.trend && i > P.out ? log2(GAh.q[i] / GAh.q[P.out]) : 0, n = i - P.out;
    return up > 0.01 ? { way: P.trend, by: up, when: n === 1 ? 'in an hour' : 'in ' + n + ' hours' } : { way: P.b.trend, by: P.b.net, when: dayOn(P.b.h0) };
  };
  var heardIn = function (h) { // the parts of a bar by name, from what was written into it
    return [h.tune && 'tune', h.second && 'second voice', h.chords && 'chords', h.bass && 'bass', h.arpeggio && 'arpeggio', h.drums ? 'drums' : h.light && 'light drums'].filter(Boolean);
  };
  var levelName = function (h) {
    var all = heardIn(h), band = h.tune && h.chords && h.bass && h.arpeggio && h.drums;
    return band ? (h.second ? 'everyone' : 'the band') : all.length < 2 ? all.join('') : all.slice(0, -1).join(', ') + ' and ' + all[all.length - 1];
  };
  var WHY = perBar(function (i, P, j) {
    var b = P.b, t = P.theme, m = moved(i, P), who = P.mel === 'none' ? null : leads(i, P, j), low = P.dry || P.band === 'dry';
    return { groove: P.groove, grooveWhy: typeof P.why === 'function' ? P.why(hourAt(i)) : P.why, trend: m.way, trendWhy: DEMO ? null : 'Asheville moved ' + pct(m.by) + ' ' + m.when, level: P.lv[j], levelName: levelName(HEARING[i]), scale: HB_NOTE[2 + (P.up || 0)] + SCALENAME[P.mode], scaleWhy: P.flood && !DEMO ? (P.part === 'rising' ? SAY.up : P.flood === 'aeolian' ? SAY.wake : SAY.deluge)(hourAt(i)) : scaleWhy, season: P.season === 'midwinter' ? 'winter' : P.season, colour: P.flood ? 'flood' : P.low ? 'low water' : P.groove === 'drive' ? 'storm' : P.season,
      lead: who, leadWhy: !who ? null : P.calls ? 'each gauge says the hook in turn, ' + (P.upstream ? 'up' : 'down') + ' the river' : P.mel === 'low' ? 'the bass takes the hook' : who === b.first ? G[who].name + ' moved most ' + dayOn(b.h0) : who === b.second ? G[who].name + ' moved second most ' + dayOn(b.h0) : 'a change of voice',
      tune: { gauge: t.gauge, from: t.h0, to: hh(t.h0 + 23), day: dayAt(t.h0) }, key: low ? null : HB_NOTE[2 + (P.up || 0)], guess: NOW ? GUESS[N - 1] : GUESS[hh(i)] };
  });
  // THE METERS: the six readings a bar listens to. value in the reading's own unit (null: no sensor), fill 0 to 1
  var READ = { flow: GAh.q, rain: RAIN, mud: TU, oxygen: DO, temp: GAh.q.map(function () { return tempC; }) }, METERS = {}; // temp: the two-week mean that picks the scale, not the hour's
  Object.keys(fillOf).forEach(function (k) {
    var val = perBar(function (i, P) { var x = k === DEMO ? METER.valueAt[16 * i + 8] : k === 'trend' ? 100 * (Math.pow(2, moved(i, P).by) - 1) : k === 'flow' && GUESS[hourAt(i)] ? null : READ[k][hourAt(i)]; return x == null ? null : +x.toFixed(2); });
    METERS[k] = { value: val, fill: val.map(function (x) { return x == null ? null : +fillOf[k](x).toFixed(3); }) };
  });
  var toneBar = function (key) { return perBar(function (i) { return reading(i * 16 + 8)[key]; }); };
  var score = {
    bars: BARS, loopBars: LOOPN, cps: 0.4, hour0: HOUR0, t0: T0, dataBars: N, now: NOW && !DEMO, startBar: NOW ? 0 : undefined, hourOf: HOUROF, traceOf: TRACE, hourOfDay: HOURS,
    mode: mode, season: SEASON, tempC: tempC == null ? null : +tempC.toFixed(2), modeFrom: tempC == null ? 'season' : 'thermometer', tonic: TONIC,
    why: WHY, meters: METERS, metrics: HB_METRICS,
    leader: perBar(leads), answer: perBar(function (i, P) { return P.other; }), speaker: perBar(function (i, P, j) { return P.mel === 'none' ? null : leads(i, P, j); }),
    chord: CHORDNAME, chordPcs: CHORDPCS, chordRoot: ROOTS, bass: BASSBAR,
    scales: perBar(function (i, P) { return P.mode; }),
    section: perBar(function (i, P) { return P.part && !(i < P.from) ? P.part : P.homecoming ? 'home' : NAMES[P.upstream ? 'up' : P.part ? P.clock : P.sec]; }), phraseStart: perBar(function (i, P) { return P.at; }), level: perBar(function (i, P, j) { return P.lv[j]; }), groove: perBar(function (i, P) { return P.groove; }), up: perBar(function (i, P) { return P.up || 0; }),
    light: toneBar('light'), mud: toneBar('mud'), rain: toneBar('rain'), aboveNormal: toneBar('I'), band: perBar(function (i, P) { return P.band || BAND[hourAt(i)]; }), taurus: perBar(function (i, P) { return PEDAL(P.band || BAND[hourAt(i)], tone(i * 16 + 8).I); }),
    drums: HEARING.map(function (h) { return !!(h.drums || h.light); }), hearing: HEARING.map(heardIn), home: HOME, crests: NOW ? [] : CRESTS, trend: perBar(function (i, P) { return moved(i, P).way; }), guess: perBar(function (i) { return GUESS[hourAt(i)]; }),
    // the days' tunes, for drawing a tune over the flow line it came from: gauge, the hours it covers, and its notes (hour, MIDI)
    themes: Object.keys(days).map(function (k) {
      var b = days[k], line = function (v) { useScale(b.scale); return v.notes.map(function (n) { return { hour: +(b.h0 + n.st * 24 / 64).toFixed(2), hours: +(n.du * 24 / 64).toFixed(2), midi: pitch(n.deg, chAt(v.prog, n.st)) }; }); };
      return { from: b.h0, to: hh(b.h0 + 23), trend: b.trend, groove: b.groove, gauge: b.first, rhythm: b.a.rhythm, notes: line(b.a.open), home: line(b.a.home) };
    }),
    // the tune as it is played: bar, length in bars, MIDI, and who sings it
    tune: [].concat.apply([], MEL.map(function (notes, k) { return notes.filter(function (n) { return n.at >= 0 && n.at < BARS * 16; }).map(function (n) { return { b: n.at / 16, d: n.du / 16, m: n.m, g: n.g }; }); })),
    staff: {}, events: SCORE_EV, tuneIds: [1, 2, 4], ftype: FT,
    analyzers: { 1: { fft: 5, size: 1024 }, 2: { fft: 5, size: 1024 }, 3: { fft: 7, size: 4096 }, 4: { fft: 6, size: 2048 }, 5: { fft: 5, size: 1024 }, 6: { fft: 5, size: 1024 }, 7: { fft: 5, size: 1024 }, 8: { fft: 5, size: 1024 } },
    voices: { 1: 'Rosman: whistle', 2: 'Fletcher: singing lead', 3: 'Asheville: bass, and the chords (+ Taurus pedal in flood)', 4: 'Marshall: reed lead, bubble pluck, arpeggio', 5: 'chords', 6: 'water', 7: 'drums', 8: 'bells' },
  };
  KEYS.forEach(function (v) {
    var g = G[v];
    score.staff[v] = { name: g.name, area: g.area, normals: { p25: g.p25, p50: g.p50, p75: g.p75 }, q: v === 'A' ? g.q.map(function (x, i) { return GUESS[i] ? null : x; }) : g.q, step: g.step, intensity: g.I };
  });
  if (DEMO) score.demo = Object.assign({ metric: DEMO, name: HB_METRICS[DEMO].name, unit: HB_METRICS[DEMO].unit, parts: HB_METRICS[DEMO].parts.filter(function (id) { return EVENTS[id].length > 0; }), line: HB_METRICS[DEMO].line }, METER);
  if (opts.thenNow && !NOW) { // the week, and from its last hour on, now (in a page this calls the adapter's wrapper, so both scores have one shape)
    var next = buildPiece(data, Object.assign({}, opts, { now: true, thenNow: false, from: BARS, prevMode: mode }));
    pattern = LIB.stack(pattern, next.pattern); score.nowAt = BARS; score.nowScore = next.score;
  }
  return { pattern: pattern, score: score };
}
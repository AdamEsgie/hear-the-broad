// ===================================================================================================================
// CALLS: what the four rare visitors of critters.js sound like. Load it after critters.js and before game.js.
//
//   CALLS.frame({ visit, pos, playing, view, light })   once per drawn frame, right after the scene or the map is drawn
//       visit    CRITTERS.visit, or null
//       pos      what HTB_PLAYER.position() gave for this frame
//       playing  true while the river sounds, is not being moved by hand, not loading, and no meter's demo runs
//       view     'river' | 'map' | 'title';   light: HTB_ENGINE.light, the phone has fallen behind
//     With no visit, not playing or not on the river, all of it is gone within 0.1 s. After a jump it starts afresh by itself
//   CALLS.sings   true while a note of the Siren's sounds, by the river's clock, which the picture goes by too. Not in the hum she begins with, for that
//                 the mouth is shut. For her head in critters.js
//   CALLS.notes   the last 60 sounds, for the tests: { kind, at (audio time), midi or hz, dur, level }
//   CALLS.out     the one gain everything goes through, or null while nobody is here
//
//   'siren'       a woman's voice without words, one or two notes to a bar, A3 to D5
//   'lights'      one low bell on the bar line for the light that flares there
//   'boojum'      two glass notes as the stone in his hand flashes, his steps, and Hootin' Annie's two notes from the next ridge
//   'hellbender'  bubbles, and one low swell as it goes under the canoe
//   'four'        all four found (game.js: st.party, in place of a visit): four low notes going up, one for each place that lights, and a bump as she sits down
//
// How it keeps time: every frame looks LOOK seconds ahead and goes over the sixteenths of the river's bars that have come into sight,
// once each. The bars are the player's own, position(audio time). What a visitor does in the picture has an age (critters.js, TIMES);
// what it sounds like falls on the first sixteenth after it. LOOK is as short as it is because the player may put other hours in a
// bar's place until a quarter of a second before it.
// How it stays in tune: it reads the notes the band plays in those same bars (score.events) and never takes one a semitone or a
// minor ninth from a chord or bass note that sounds with it.
// ===================================================================================================================
const CALLS = (() => {
  'use strict';
  const { clamp, lerp, sstep, hash } = PX, BAR = 2.5, LOOK = 0.25, HOUR = 36e5, T = { ...CRITTERS.TIMES, four: [0, 0, BOAT.PARTY - 1, BOAT.PARTY, 1] };
  const C = { notes: [], out: null, get sings() { const t = me && me.sang.length ? me.line + HTB_PLAYER.position().cycle * BAR : 0; return !!t && me.sang.some(([a, b]) => t >= a && t < b) } };
  let ac = null, me = null, hall = null, sung = { k: 0, no: -1 }; // the audio context; whoever is here, with all its nodes; the echo of the valley, made once: { buffer, i: how far it is, y }; how many songs the Siren of now has sung, and which one last
  const hz = (m) => 440 * 2 ** ((m - 69) / 12), odd = (n) => hash(me.v.from / HOUR, n), told = (kind, at, x) => { C.notes.push({ kind, at, ...x }); if (C.notes.length > 60) C.notes.shift() };

  // ---- the river's bars ------------------------------------------------------------------------------------------------
  const barAt = (t) => { const p = HTB_PLAYER.position(t); return { t0: t - p.frac * BAR, b: p.bar, at: p.frac, score: p.score } };
  const zero = (t) => t + 5 - HTB_PLAYER.position(t + 5).cycle * BAR; // the audio time of cycle 0. Another one: the player has jumped

  // ---- in tune with the band --------------------------------------------------------------------------------------------
  const SCALE = { dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10], ionian: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], phrygian: [0, 1, 3, 5, 7, 8, 10], aeolian: [0, 2, 3, 5, 7, 8, 10] }, RING = 0.12; // (a held note rings on for so much of a bar)
  let read = null, bars = null;
  function band(score, b) { // the notes with a pitch that sound in bar b and the one after it: no water, no drums
    if (read !== score) { read = score; bars = new Map() } let l = bars.get(b); if (l) return l; bars.set(b, (l = []));
    const n = score.now ? score.loopBars || score.bars : 0; // (now goes round: after its last bar comes its first)
    for (const e of score.events) if (e.m != null && e.v !== 6 && e.v !== 7) for (const at of n ? [e.b - n, e.b, e.b + n] : [e.b]) if (at < b + 2 && at + e.d + RING > b) l.push({ m: e.m, b: at, d: e.d, held: e.v === 3 || e.k === 'pad' });
    return l;
  }
  function rub(m, score, b, from, to) { // how badly note m sits in bar b between from and to (0 to 1, or a little more): 0 a note of the chord, Infinity no
    let c = 0; const pcs = new Set();
    for (const e of band(score, b)) {
      const over = Math.min(b + to, e.b + e.d + RING) - Math.max(b + from, e.b), d = Math.abs(m - e.m); if (over <= 0) continue;
      if (e.held) pcs.add(e.m % 12);
      if (d % 12 === 1) c += e.held ? Infinity : 3 * Math.min(1, over * 6); else if (d % 12 === 11) c += e.held ? 0.8 : 0.4;
      if (d === 0 && !e.held) c += 0.5; // (the tune's own note says nothing new)
    }
    if (!pcs.size) for (const p of score.chordPcs[b] || []) pcs.add(p);
    if (!pcs.has(m % 12)) c += SCALE[(score.scales && score.scales[b]) || score.mode].includes((m + 22 - ((score.up && score.up[b]) || 0)) % 12) ? 1.6 : Infinity;
    return c;
  }
  function pick(want, last, lo, hi, x, from, to, shun) { // the best note near want, coming from last, in the bar x; shun: rather not that one
    let best = null, least = Infinity;
    for (let m = lo; m <= hi; m++) { const leap = last == null ? 0 : Math.abs(m - last), c = rub(m, x.score, x.b, from, to) + 0.36 * Math.abs(m - want) + (last != null && !leap ? 1.4 : 0) + 0.5 * Math.max(0, leap - 9) + (m === shun ? 0.8 : 0); if (c < least) { least = c; best = m } }
    return best;
  }

  // ---- building blocks. Every source is in me.on until it has ended, so that all of them can be stopped --------------------
  const gain = (x, ...to) => { const g = new GainNode(ac, { gain: x }); to.forEach((n) => g.connect(n)); return g };
  function run(src, at, end, nodes = []) { const s = me; s.on.add(src); src.onended = () => { s.on.delete(src); for (const n of [src, ...nodes]) n.disconnect() }; src.start(at, src.loop ? (at * 7.3) % 1.4 : undefined); if (end) src.stop(end); return src }
  const osc = (f, at, end, nodes, type = 'sine') => run(new OscillatorNode(ac, { type, frequency: f }), at, end, nodes);
  const noise = (at, end, nodes) => run(new AudioBufferSourceNode(ac, { buffer: hbNoise(ac), loop: true }), at, end, nodes); // (engine.js)
  const go = (p, x, at, tau) => p.setTargetAtTime(x, at, tau); // every move is one of these: from wherever it is, without a corner
  function swell(at, up, hold, down, x, ...to) { const g = gain(0, ...to); go(g.gain, x, at, up / 3); go(g.gain, 0, at + up + hold, down / 3); return g } // up, hold, down: seconds
  function echo() { // the valley: 2.8 s of noise, darker as it dies, and in it the ridge across the water, that answers after an eighth of a bar and once more. An eighth of it is made in each frame, and it is given out when all of it is there
    const r = ac.sampleRate, n = Math.round(2.8 * r), gap = Math.round(0.03 * r); if (!hall) hall = { buffer: ac.createBuffer(2, n, r), i: gap, y: [0, 0] };
    for (const till = Math.min(n, hall.i + n / 8); hall.i < till; hall.i += 64) {
      const { i } = hall, u = i / n, k = 0.42 - 0.36 * Math.sqrt(u), ridge = [1.5, 0.8].reduce((x, g, j) => x + g * Math.max(0, 1 - Math.abs(i / r - (j + 1) * 0.3125 - 0.02) / 0.02), 0), a = Math.exp(-6.2 * u) * Math.min(1, (i - gap) / (0.05 * r)) + ridge;
      for (let c = 0; c < 2; c++) { const d = hall.buffer.getChannelData(c); let y = hall.y[c]; for (let j = i; j < Math.min(n, i + 64); j++) d[j] = (y += k * (Math.random() * 2 - 1 - y)) * a; hall.y[c] = y }
    }
    return hall.i >= n ? hall.buffer : null;
  }
  function open(v, light) {
    const out = (C.out = gain(0, HTB_ENGINE.out())); me = { v, light, out, on: new Set(), line: 0, upto: 0, did: {}, born: ac.currentTime, heardAt: 0, power: null, song: null, voice: null, sang: [] };
    me.pan = new StereoPannerNode(ac); me.pan.connect(out); me.near = gain(0, me.pan); me.far = gain(0);
  }
  function close() { // whatever sounds fades now. (In a context that sleeps nothing sounds: then it is simply taken off, or its last breath would be heard on waking)
    if (!me) return; const { out, on } = me, t = ac.currentTime; me = null; C.out = null;
    if (ac.state !== 'running') { out.disconnect(); for (const s of on) s.stop(); return }
    out.gain.cancelScheduledValues(t); go(out.gain, 0, t, 0.02); for (const s of on) s.stop(t + 0.15); setTimeout(() => out.disconnect(), 400);
  }

  // ---- THE SIREN ---------------------------------------------------------------------------------------------------------
  // The voice: the buzz of the vocal cords, weaker with every overtone, and a little breath, through the three lowest resonances of the
  // mouth, one after the other. Where those lie makes the vowel, and moving them slowly is what a mouth does. The lowest is never let
  // under the note that is sung: a soprano opens her mouth as she goes up for the same reason, or her high notes would go thin.
  const VOWEL = { mm: [310, 760, 2300], oo: [380, 850, 2500], oh: [520, 920, 2650], ah: [780, 1200, 2800] }, SHARP = [3, 4.5, 8]; // Hz; how sharp each resonance is
  const cord = (n) => 1 / (n * (1 + (n / 10) ** 2)), mouth = (vowel, f) => VOWEL[vowel].map((x, k) => (k ? x : Math.max(x, 1.04 * f)));
  function carries(vowel, f) { // how loud a note comes out of that mouth. Divided by it, every note is as loud as it was meant
    let s = 0; for (let n = 1; n < 9; n++) { let a = cord(n); mouth(vowel, f).forEach((x, k) => { const u = (n * f) / x; a /= Math.hypot(1 - u * u, u / SHARP[k]) }); s += a * a } return Math.sqrt(s);
  }
  function voice() {
    const t = ac.currentTime, nodes = [], keep = (n) => { nodes.push(n); return n }, s = {}, [f1, f2, f3] = (s.mouth = SHARP.map((q, k) => keep(new BiquadFilterNode(ac, { type: 'lowpass', frequency: VOWEL.mm[k], Q: 20 * Math.log10(q) }))));
    const head = keep(new BiquadFilterNode(ac, { type: 'highshelf', frequency: 2100, gain: 13 })); // (what the resonances above the third would add)
    f1.connect(f2); f2.connect(f3); f3.connect(head); head.connect(me.near); head.connect(me.far); s.cords = keep(gain(0, f1)); s.breath = keep(gain(0, f1));
    s.osc = osc(300, t, null, nodes); s.osc.setPeriodicWave(ac.createPeriodicWave(new Float32Array(26), new Float32Array(26).map((_, n) => (n ? cord(n) : 0)))); s.osc.connect(s.cords);
    s.lfo = osc(5 + 0.4 * odd(3), t); s.vib = keep(gain(0, s.osc.detune)); s.lfo.connect(s.vib);
    if (!me.light) { s.air = noise(t); s.air.connect(s.breath); s.waver = noise(t); s.waver.playbackRate.value = 0.0002; s.waver.connect(keep(gain(8, s.osc.detune))); s.waver.connect(keep(gain(0.7, s.lfo.frequency))) } // (nobody holds a note like a ruler, or shakes it like a clock)
    return s;
  }
  function sing(at, m, dur, level, from, to, more) { // one note, from one vowel to another. more: another note follows it on the same breath
    const s = me.voice, first = s.last == null, f = hz(m), slide = 0.055 + 0.007 * Math.min(9, Math.abs(m - (s.last ?? m))), a = s.cords.gain, b = s.breath.gain, soon = Math.max(at - 0.09, ac.currentTime), l0 = level / carries(from, f), l1 = level / carries(to, f);
    const shape = (vowel, t, tau) => mouth(vowel, f).forEach((x, k) => go(s.mouth[k].frequency, x, t, tau));
    if (first) { s.osc.frequency.setValueAtTime(0.955 * f, at - 0.02); shape(from, at - 0.02, 0.001) } else { for (const p of [a, b, s.vib.gain]) p.cancelScheduledValues(soon); go(a, 0.42 * l0, soon, 0.045); shape(from, soon, 0.09) }
    go(s.osc.frequency, f, at - (first ? 0 : 0.06), slide); // she slides into every note, and longer into a far one
    go(a, l0, at, first ? 0.22 : 0.15); go(a, l1, at + 0.25, 0.42); go(a, 0.8 * l1, at + 0.6 * dur, 0.5); shape(to, at + 0.25, 0.42);
    go(b, 0.1 * l0, soon, 0.04); go(b, 0.035 * l1, at + 0.2, 0.15);
    go(s.vib.gain, 4, at - 0.06, 0.05); if (dur > 0.8) go(s.vib.gain, 36, at + 0.5, 0.3); else go(s.vib.gain, 14, at + 0.25, 0.2);
    const end = at + dur + (more ? 0.35 : 0); for (const p of [a, b]) go(p, 0, end, more ? 0.08 : 0.17); // (with more: only in case it never comes)
    s.last = m; told('siren', at, { midi: m, hz: f, dur, level, vowel: from + '-' + to });
  }
  function rest(at) { const s = me.voice; if (!s) return; for (const x of [s.osc, s.lfo, s.air, s.waver]) if (x) x.stop(at); me.voice = null }
  // Her songs: the height to aim at (MIDI) in each bar, and for some how far the second note, in the last third of the bar, lies from the
  // first. Which notes they become the river's chords decide. A song of fewer bars leaves out the later ones; all end with one low note
  const SONGS = [
    [[62], [70, -3], [72, -2], [74, -5], [67, 2], [71, -4], [69, -2]],
    [[64], [71], [69, 3], [74, -3], [67], [70, -5], [66, 3]],
    [[60], [67, 2], [74], [71, -4], [66, -2], [72, -3], [69]],
    [[64], [73, -2], [69, -5], [71, 3], [74, -2], [67], [70, -4]],
    [[59], [66, 5], [71, -4], [74], [70, -2], [66, 3], [69, -3]],
  ];
  function song(n) { // a night of the past always has the same one; now, never the same twice running
    const k = me.v.stay ? sung.k++ : 0; let no = Math.floor(odd(11 + k) * SONGS.length); if (me.v.stay) { if (no === sung.no) no = (no + 1) % SONGS.length; sung.no = no } return (me.song = { k, n, i: 0, wait: 0, no });
  }
  const GONE = 0.9; // she and the lights are given this many seconds more than the picture's last full moment to begin a sound in

  // ---- STRUCK AND BLOWN --------------------------------------------------------------------------------------------------
  function bell(at, m, level, ring, up, ratio, bend, ...to) { // two sines, one bending the other for a moment, and a third just beside the first, so that it lives. up: how slowly it comes
    const f = hz(m), end = at + up + 6 * ring, g = swell(at, up, 0, 3 * ring, level, ...to), mod = gain(0), low = gain(0.45, g), c = osc(f, at, end, [g, mod, low]);
    c.connect(g); osc(1.0025 * f, at, end).connect(low); osc(ratio * f, at, end).connect(mod); mod.connect(c.frequency); go(mod.gain, bend * f, at, up / 2); go(mod.gain, 0, at + up, ring / 3);
  }
  function hoot(at, m, dur, level) { // an owl of a woman, a ridge away: one round tone that starts a little low, and falls off at the end
    const f = hz(m), end = at + dur + 0.6, g = swell(at, 0.12, dur - 0.12, 0.3, level, me.near, me.far), low = node(new BiquadFilterNode(ac, { type: 'lowpass', frequency: 1.7 * f }), g), o = osc(0.9 * f, at, end, [g, low], 'triangle');
    o.connect(low); go(o.frequency, f, at, 0.05); go(o.frequency, 0.93 * f, at + dur - 0.05, 0.12); if (!me.light) { const b = gain(0.12, low); noise(at, end, [b]).connect(b) } told('hoot', at, { midi: m, dur, level });
  }
  const node = (n, to) => { n.connect(to); return n };
  function thud(at, level, snow) { const f = snow ? 560 : 170, g = swell(at, 0.03, 0, 0.12, level * (snow ? 1.8 : 3.5), me.near), b = node(new BiquadFilterNode(ac, { type: 'lowpass', frequency: f, Q: 4 }), g); noise(at, at + 0.4, [g, b]).connect(b); told('step', at, { hz: f, dur: 0.15, level }) }
  function blip(at, m, level) { const f = hz(m), g = swell(at, 0.012, 0.02, 0.09, level, me.near, me.far), o = osc(0.6 * f, at, at + 0.3, [g]); o.connect(g); o.frequency.setValueAtTime(0.6 * f, at); o.frequency.exponentialRampToValueAtTime(f, at + 0.085); told('bubble', at, { midi: m, dur: 0.12, level }) }

  const once = (name) => !me.did[name] && (me.did[name] = true);
  const VISIT = { // called once for every sixteenth of the river's bars. x: { t (audio time), t0 (its bar's), b (bar), score, six (0 to 15), at (six / 16), left (s to the next bar), age (of the visit, s) }
    siren(x) {
      const { v } = me, a = x.age, end = T.siren[2] + GONE;
      if (!me.song) { // the dog has just looked up. She hums into the next bar line, if that is far enough off
        song(v.stay ? 5 : 1 + Math.max(1, Math.floor((end - a - (x.six ? x.left : 0)) / BAR)));
        if (x.six) { const m = a < 2.5 && x.left > 0.8 && pick(SONGS[me.song.no][0][0] - 3, null, 57, 67, x, x.at, 1.1); if (m) { me.voice = voice(); sing(x.t, m, x.left - 0.05, 0.8, 'mm', 'oo', true) } return }
      }
      if (x.six) return; let s = me.song;
      if (s.wait) { if (--s.wait) return; s = song(4 + Math.floor(5 * odd(31 + s.k))) }
      if (!v.stay && a > end) return;
      const last = s.i >= s.n - 1 || (!v.stay && a + BAR > end), [high, by] = SONGS[s.no][s.i % 7], z = me.voice || (me.voice = voice()), long = last || !by;
      const m = pick(last && z.last ? z.last - 5 : high, z.last, last ? 59 : 57, 74, x, 0, long ? 1 : 0.7, z.high), n = !long && m && pick(m + by, m, 57, 74, x, 0.62, 1), loud = last ? 0.62 : (s.i ? 0.92 : 0.75) + 0.01 * (m - 66);
      z.high = m; if (m) me.sang = [...me.sang.slice(-1), [x.t, x.t + (last ? 1.5 : BAR - 0.15)]]; // (from when to when her mouth is open: she takes a breath before the next bar line)
      if (m) sing(x.t, m, last ? 1.5 : n ? 0.625 * BAR : 0.9 * BAR, loud, last ? 'oh' : 'oo', last ? 'oo' : 'ah', !last); if (n) sing(x.t + 0.625 * BAR, n, 0.3 * BAR, 0.72 * loud, 'ah', 'oh', true);
      s.i++; if (last) { rest(x.t + 3); s.wait = 17 + Math.floor(12 * odd(51 + s.k)) }
    },
    lights(x) { // which light flares is the picture's to say (CRITTERS.bell). The nearer ones to the canoe are the lower ones
      if (x.six) return; const { v } = me, a = x.age, i = CRITTERS.bell(x.b, 4), there = Math.min(sstep(T.lights[1] - 2.4, T.lights[1], a), 1 - sstep(T.lights[2], T.lights[3], a)); if (1.7 * there - 0.16 * i <= 0.9) return;
      if (v.stay) { const s = me.song || song(6); if (s.wait) { s.wait--; return } if (++s.i >= s.n) { const n = 3 + Math.floor(4 * odd(31 + s.k)), w = 16 + Math.floor(12 * odd(51 + s.k)); song(n).wait = w } }
      const m = pick([62, 69, 72, 66][i], me.rang, 57, 74, x, 0, 1.6); if (!m) return; me.rang = m; bell(x.t, m, 0.5, 0.95, 0.09, 2, 0.9, me.near, me.far); told('bell', x.t, { midi: m, dur: 4, level: 0.5, light: i });
    },
    boojum(x) {
      const { v } = me, a = x.age, on = x.six % 4 === 0, [come, go, beat] = CRITTERS.WALK, comes = a < 5.3, step = beat * (comes ? v.step || 1 : 1), foot = (a - (comes ? come : go) + 0.07) / step, n = Math.floor(foot); // step n begins (0.07: a frame either way)
      if (((a > 2.3 && comes) || (a > 9 && a < 11.4)) && (foot - n) * step < BAR / 16 && once('foot' + n)) thud(x.t, n & 1 ? 0.75 : 1, v.by === 'snow'); // his foot comes down, and on the beat: snow creaks, wet leaves only give
      if (a > 6.5 && a < 8.9 && (v.t + a - v.a - 0.17) % 1.7 < BAR / 16 && once('gem' + Math.floor((v.t + a - v.a - 0.17) / 1.7))) { // the stone flashes every 1.7 s: he holds it up for one or two of them
        const m = pick(me.rang ? me.rang + 4 : 66, me.rang, 60, 74, x, x.at, x.at + 0.7); if (m) { bell(x.t, m, me.rang ? 0.27 : 0.34, 0.55, 0.012, 3.5, 0.5, me.near, me.far); told('gem', x.t, { midi: m, dur: 2, level: 0.3 }) } me.rang = m }
      if (on && a > 9.6 && a < 10.3 && once('annie')) { me.rang = null; const m = pick(67, null, 60, 71, x, x.at, x.at + 0.2), n = m && pick(m - 3, m, 57, 71, x, x.at + 0.24, x.at + 0.6); if (m) hoot(x.t, m, 0.42, 0.24); if (n) hoot(x.t + 0.25 * BAR, n, 0.75, 0.29) }
    },
    hellbender(x) {
      const a = x.age, m = Math.floor(a / 0.8), born = m * 0.8; // critters.js: what it breathes out comes up every 0.8 s
      if (a - born < BAR / 16 && born > T.hellbender[0] + 0.6 && a < 12.4 && odd(m * 5 + me.n) < 0.6 && once('breath' + m)) for (let k = 0, n = 1 + Math.floor(3 * odd(m)), t = x.t; k < n; k++, t += 0.07 + 0.06 * hash(m, k)) { const p = pick(59 + 9 * odd(m * 3 + k), null, 52, 69, x, x.at, x.at + 0.1); if (p) blip(t, p, 0.66 - 0.13 * k) }
      if (!x.six && a > 3.6 && once('under')) { // it takes a bar to rise, and by then the long back is under the canoe
        const p = pick(43, null, 38, 50, x, 0, 1.9); if (!p) return; const end = x.t + 6, g = swell(x.t, 2.4, 0.2, 2.2, 0.32, me.near), up = gain(0.3, g), low = node(new BiquadFilterNode(ac, { type: 'lowpass', frequency: 260 }), g), air = gain(0.5, low);
        osc(hz(p), x.t, end, [g, up, low, air]).connect(g); osc(2 * hz(p), x.t, end, [], 'triangle').connect(up); noise(x.t, end).connect(air); told('swell', x.t, { midi: p, dur: 4.8, level: 0.32 });
      }
    },
  };

  VISIT.four = (x) => {
    const p = me.v, a = x.age; p.midi ??= [];
    if (once('again')) { while (p.rang.length && p.rang[p.rang.length - 1] > p.a - 0.12) { p.rang.pop(); p.midi.pop() } if (p.sat > p.a) p.sat = null } // (after a pause: what was planned and had not sounded yet, or only just, comes now)
    const k = p.rang.length, last = p.midi[k - 1];
    if (k < 4 && a > 1.8 && a < 5.5 && x.six % 4 === 0 && !(a - p.rang[k - 1] < 0.4)) { const m = pick([54, 57, 61, 66][k], last, last ? last + 2 : 50, 69, x, x.at, x.at + 1.2); if (m) { p.rang.push(a); p.midi.push(m); bell(x.t, m, 0.4, 0.8, 0.04, 2, 0.5, me.near, me.far); told('four', x.t, { midi: m, dur: 2.5, level: 0.4 }) } }
    if (a > BOAT.TIMES.SIT + 0.2 && a < BOAT.TIMES.LAND && !p.sat) { p.sat = a; thud(x.t, 0.8) }
  };

  // ---- how loud ------------------------------------------------------------------------------------------------------------
  const SPACE = { siren: [1, 0.7, 0.116], lights: [0.7, 0.6, 0.125], boojum: [0.6, 0.8, 0.25], hellbender: [1, 0.25, 0.2], four: [0.8, 0.5, 0.17] }; // how much comes straight to us, how much by way of the valley; and how loud all of it is on a quiet night
  const PART = [0, 1, 1, 0.6, 1, 1, 0, 0.4], QUIET = 0.0032; // how much each part of the band counts (analyser ids: tunes, bass, arpeggio, chords, drums), and what a quiet night comes to
  function loud(now) { // the band as it has been these last seconds, against a quiet night: a flood is four times as loud, and they keep their place in it
    let s = 0; PART.forEach((w, id) => { const b = w && HTB_PLAYER.wave(id); if (!b) return; let x = 0; for (let i = 0; i < b.length; i += 4) x += b[i] * b[i]; s += (4 * w * x) / b.length });
    const dt = now - me.heardAt; me.heardAt = now; me.power = me.power == null ? s : me.power + (s - me.power) * (1 - Math.exp(-dt / Math.min(2, 0.3 + now - me.born)));
    return clamp(Math.sqrt(me.power / QUIET), 0.7, 3.5);
  }

  // ---- once a frame ---------------------------------------------------------------------------------------------------------
  C.frame = ({ visit: v, pos, playing, view, light }) => {
    if (!v || v.cut != null || !playing || view !== 'river' || !pos.score || pos.score.demo) return close();
    ac = HTB_ENGINE.context(); const now = ac.currentTime, line = zero(now);
    if (me && (me.v !== v || Math.abs(line - me.line) > 0.02)) close(); // someone else, or somewhere else
    if (!me) { open(v, light); me.line = line; me.upto = Math.max(now + 0.03, line + 1e-3); me.n = v.n /* (just after a jump the clock has not begun, and position() stands still until it does) */ } else if (me.n !== v.n) { me.n = v.n; me.did = {} } // (it has come by again)
    const heard = line + pos.cycle * BAR, t4 = T[v.kind], [near, far, full] = SPACE[v.kind], come = v.kind === 'siren' ? sstep(0.2, 3.6, v.a) : 1;
    ease('near', me.near.gain, near * come, 0.12); ease('far', me.far.gain, far * lerp(0.6, 1, come), 0.12); if (v.x != null) ease('pan', me.pan.pan, clamp((2 * v.x) / PX.W - 1, -1, 1) * 0.5, 0.3);
    if (light && !me.light) { me.light = true; const { room, wet } = me; if (room) { go(wet.gain, 0, now, 0.05); setTimeout(() => room.disconnect(), 600) } } // (the echo is what costs most)
    if (!me.light && !me.room) { const buffer = echo(); if (buffer) { me.room = new ConvolverNode(ac, { buffer }); me.far.connect(me.room); me.room.connect((me.wet = gain(1, me.out))) } }
    ease('out', me.out.gain, full * loud(now) * (1 - sstep(t4[2] + 0.4, t4[3] - 0.1, v.a)), 0.15, 0.04);
    me.upto = Math.max(me.upto, now - 0.2); // (a tab in the back draws no frames, for hours perhaps)
    for (let x = barAt(me.upto + 1e-4); ; x = barAt(me.upto + 1e-4)) { // the sixteenths that have come into sight
      const six = Math.floor(x.at * 16 + 1e-6) + 1, t = x.t0 + (six * BAR) / 16; if (t > now + LOOK) break; me.upto = t; if (t < now + 0.01) continue; // (a frame that took too long: gone is gone)
      const y = barAt(t + 1e-4), at = (six % 16) / 16; if (!y.score || !y.score.events) break;
      Object.assign(y, { t, six: six % 16, at, left: (1 - at) * BAR, age: v.stay && !t4[4] ? Math.min(v.a + t - heard, Math.max(v.a, t4[2])) : v.a + t - heard }); VISIT[v.kind](y);
    }
  };
  function ease(name, p, x, tau, by = 0.015) { const was = me[name + '0'] ?? 9; if (x === was || (x && Math.abs(x - was) < by * (name === 'out' ? was : 1))) return; me[name + '0'] = x; go(p, x, ac.currentTime, tau) }
  return C;
})();

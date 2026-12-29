/* HTB_PLAYER: the only owner of position, playing and mode. Position is a time on the river (ms), read from the audio clock.
 *
 *   THE STATES                                                                       what sounds
 *   idle      nothing asked yet                                                      nothing
 *   loading   a place was asked for; its week or the sound is on the way             nothing (or, as a flag, the old place)
 *   playing   now: the endless piece of the latest day. past: hour after hour        the list of segments below
 *   paused    held on an exact spot                                                  nothing; the phone's audio sleeps
 *   scrubbing a finger is on the river of time                                       the scrub voice only
 *   Every request raises `turn`, and what was still loading for an older turn is dropped: the last request always wins. The
 *   place asked for but not heard (loading, paused, scrubbing) is `held`; its ms is null for now, which moves on with the river.
 *   SEGMENTS: one pattern is given to the scheduler once and asks `segs`: [c0, c1) in cycles plays `piece` from bar b0. A jump
 *   (lay) cuts the sound, empties the list and restarts the clock at cycle 0. Playing on only adds to the list, 16 bars before
 *   it runs out: the next week, or, at the latest hour, now. So no gap. What is added but not begun is laid again when the
 *   river has more hours to put before it. A newer now takes over at the next line of swapBars bars, but one
 *   that is hours newer does so within 8 bars, from its own bar 0. Daily means stand in for a week that is slow to load; its hours
 *   take over at the next bar.
 *   blocked (the browser wants a tap) and interrupted (a call, a lock, another page's sound) are flags beside the state: the clock
 *   stands still with the audio, the next tap or return wakes it, and if it stays silent for 2 s in full view it goes to paused.
 *
 *   prepare()               at page load: gets everything ready in short steps, silent
 *   start(), playNow(), playFrom(ms), pause(), resume()       call the first of them inside a tap
 *   scrubStart(), scrubTo(ms), scrubEnd()                     letting go plays on from that hour, whatever played before
 *   scrubCancel()           instead of scrubEnd, when the phone took the finger away: all as before scrubStart, paused if it was paused
 *   position(audioTime?)    -> { ms, mode: 'now' | 'past', hourMs, bar, frac, cycle, piece, score, week, section }   what is heard
 *                           Smooth enough for every frame. ms does not run backwards or past the latest reading; in now it
 *                           stays there, while hourMs is the hour being quoted. bar is an index into score's arrays; cycle
 *                           counts bars since the last jump. piece, score, week are null while scrubbing or still loading
 *   demo(metric)            the demo of one reading, five bars, then the river goes on where it was; demo() ends it. position()
 *                           then keeps the river's ms and mode, and score is the demo's
 *   solo(ids, ms)           bring analyser ids forward for a while (default 4 s), then give the others back; solo() ends it
 *   levels()                -> [, id 1 .. id 8]  how loud each part is now, 0-1. Call once a frame.  wave(id): its raw signal
 *   state                   { status, mode, loading, blocked, interrupted, preview, light, solo, demo, error }
 *   onChange(fn)            -> off()   fn(state)
 *   scrubVoice              (ctx, out) => { move({ ms, speed 0-1, cfs, normal }), end() }   replace it to change the feel */
(() => {
  'use strict';
  const W = window, HOUR = 36e5, CPS = 0.4;
  const LEAD = 0.11, AHEAD = 16, WAIT = 300; // s from a clock start to its first note; bars; ms to wait for a week before the daily means play
  const E = () => W.HTB_ENGINE, S = () => W.strudel;
  let R = null; // HTB_RIVER
  const state = { status: 'idle', mode: 'now', loading: false, blocked: false, interrupted: false, preview: false, light: false, solo: null, demo: null, error: null };
  const fns = new Set(), P = { state, scrubVoice: reel };
  function set(x) {
    if (!Object.keys(x).some((k) => state[k] !== x[k])) return;
    Object.assign(state, x);
    for (const f of fns) try { f(state) } catch (e) { console.error(e) }
  }
  P.onChange = (f) => { fns.add(f); return () => fns.delete(f) };
  const hourOf = (ms) => Math.floor(ms / HOUR) * HOUR, startOf = (w) => hourOf(Date.parse(w.start));
  const later = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- segments, and the one pattern that reads them ---------------------------------------------------------------------
  let sch = null, ctx = null, segs = [], turn = 0;
  let onAir = false, line = 0; // is the clock running; the audio time of cycle 0
  let held = null; // the place asked for but not heard: { ms (null: now), c } (c: its cycle, if segs still hold it)
  const lastSeg = () => segs[segs.length - 1], playing = (g) => onAir && segs.includes(g);
  function query(st) {
    const { Hap, TimeSpan, Fraction } = S(), a = st.span.begin.valueOf(), b = st.span.end.valueOf(), out = [], g1 = lastSeg();
    for (const g of segs) {
      if (g.c1 <= a || g.c0 >= b) continue;
      const by = g.c0 - g.b0, lo = Math.max(a, g.c0) - by, hi = Math.min(b, g.c1) - by;
      for (const h of g.piece.pattern.queryArc(lo, hi)) {
        const v = Object.assign({}, h.value, { orbit: (h.value.orbit || 1) + '/' + h.value.analyze }), end = h.whole.end.valueOf();
        let at = h.whole.begin.valueOf();
        if (at < lo) { // already sounding. Where we drop in, chords, bass and rain start again; struck notes stay missed
          if (!g.join || lo !== g.b0 || end - lo < 0.2 || v.sustain === 0) continue;
          at = lo; v.attack = Math.min(v.attack ?? 0, 0.05);
        }
        if (state.light) delete v.delay;
        const span = new TimeSpan(Fraction(at + by), Fraction(end + by));
        out.push(new Hap(span, span, v));
      }
    }
    if (g1 && !g1.asked && b > g1.c1 - AHEAD) { g1.asked = true; setTimeout(() => onward(g1), 0) }
    return out;
  }
  const nowPiece = (prevMode) => E().nowPiece(R.now, { prevMode });
  const nowSeg = (c0, b0, prevMode) => ({ kind: 'now', c0, c1: Infinity, b0, week: R.now, piece: nowPiece(prevMode), asked: true });
  function pastSeg(c0, ms, plan, week, prevMode) {
    const t0 = startOf(week), piece = E().pastPiece(week, { endsAtNow: plan.stopMs > R.nowMs, prevMode });
    return { kind: 'past', c0, c1: c0 + (plan.stopMs - ms) / HOUR, b0: (ms - t0) / HOUR, t0, stopMs: plan.stopMs, plan, week, piece };
  }
  function lay(g, next) { // the jump: silence the old place and start the clock on the new one
    E().cut(); sch.clock.stop();
    g.join = true; segs = next ? [g, next] : [g]; held = null; off = null; seen = -1; onAir = true;
    sch.lastEnd = sch.lastBegin = 0; line = ctx.currentTime + LEAD;
    sch.start().then(() => { line = sch.seconds_at_cps_change + sch.latency }); // (exact; a microtask from now)
    set({ status: 'playing', mode: g.metric ? (g.ms == null ? 'now' : 'past') : g.kind, demo: g.metric || null, loading: false, interrupted: false, preview: !!g.week.preview, error: null });
    refine(next || g); const my = turn;
    setTimeout(() => { if (my === turn && onAir && ctx.state !== 'running' && !state.interrupted) set({ blocked: true }) }, 1000);
  }
  function hush(fade) { if (onAir) { sch.clock.stop(); E().cut(fade); onAir = false } }

  async function weekFor(p, wait) { // the hours if they are here within `wait` ms, else the daily means, else the hours however long they take
    const real = R.window(p.startMs, p.hours), week = await Promise.race([real.catch(() => null), later(wait)]);
    return week || R.preview(p.startMs, p.hours) || real;
  }
  async function refine(g) { // while daily means stand in for a week, keep asking for its hours
    if (g.metric || !g.week.preview || !playing(g)) return;
    const week = await R.window(g.plan.startMs, g.plan.hours).catch(() => null);
    if (week) swap(g, (c, b) => pastSeg(c, g.t0 + b * HOUR, g.plan, week), 1); else setTimeout(() => refine(g), 5000);
  }
  async function onward(g) { // g is about to run out: after it comes the next week, or now
    const stop = g.stopMs, ms = R.after(stop), mode = g.piece.score.mode;
    let p = null, week = null;
    if (ms <= R.nowMs) {
      p = R.plan(ms); // (decided a second before the sound would end)
      week = await weekFor(p, ((g.c1 - sch.lastEnd) / CPS - 1) * 1000).catch(() => null);
    }
    const begun = segs[segs.indexOf(g) + 1]?.c0 <= sch.lastEnd;
    if (!playing(g) || g.stopMs !== stop || begun) return; // the listener has left, or g ends elsewhere by now
    if (R.after(stop) !== ms) return onward(g); // hours came in while we waited
    const next = week ? pastSeg(g.c1, ms, p, week, mode) : nowSeg(g.c1, 0, mode);
    segs = segs.filter((x) => x.c1 > sch.lastEnd - 8 && x.c0 < g.c1).concat(next);
    if (week) { prefetch(next); refine(next) }
  }
  function prefetch(g) { // the week after this one, while there is time
    const ms = R.after(g.stopMs), p = ms <= R.nowMs && R.plan(ms);
    if (p) setTimeout(() => R.window(p.startMs, p.hours).catch(() => {}), 3000);
  }
  function swap(g, make, bars) { // from the next line of `bars` bars on something else plays in g's place, without a break
    if (!playing(g)) return;
    const by = g.c0 - g.b0, c = Math.max(g.c0, Math.ceil((sch.lastEnd + 0.1 - by) / bars) * bars + by);
    if (c >= g.c1) return;
    const i = segs.indexOf(g), x = Object.assign(make(c, c - by), { c1: g.c1, stopMs: g.stopMs, asked: g !== lastSeg() });
    if (c === g.c0) { x.join = g.join; segs[i] = x; return } // g has not begun: left in the list with no length, its first notes would sound as well
    g.c1 = c; g.stopMs = g.t0 + (c - by) * HOUR; segs.splice(i + 1, 0, x);
    segs = segs.filter((y) => y.c1 > sch.lastEnd - 8); // what is over goes, or a page left on now for days would keep every hour's piece
  }
  function newer() { // the river moved on, or days missing from the record are there now
    const g = lastSeg(), from = (x) => (x.kind === 'now' ? R.nowMs + HOUR : x.t0 + x.b0 * HOUR); // the hour a segment begins with
    const early = (x, k) => segs[k + 1]?.c0 > sch.lastEnd && x.kind === 'past' && R.after(x.stopMs) < from(segs[k + 1]);
    const before = onAir && segs.find(early); // what follows this one has not begun, and there are hours to hear first
    if (before) onward(before);
    else if (onAir && g.kind === 'now' && g.week !== R.now) {
      // An hour's news can wait for the next tune. A reading hours old is not now: the gauges answered after the tap, or the page
      // was away. Then the new piece begins at its bar 0, on the next 8-bar line, or on the next bar if the old one has hardly begun
      const old = R.asOf - W.HTB_LIVE.asOf(g.week) > 2 * HOUR, bars = !old ? g.piece.swapBars : sch.lastEnd - g.c0 < 8 ? 1 : 8;
      swap(g, (c, b) => nowSeg(c, old ? 0 : b, g.piece.score.mode), bars);
    }
    if (state.status === 'idle' && sch) setTimeout(nowPiece, 200); // so that it is ready for the tap
  }

  // ---- getting ready -------------------------------------------------------------------------------------------------------
  let ready = null;
  P.prepare = () => (ready = ready || (async () => {
    R = W.HTB_RIVER; R.start(); R.on('now', newer); R.on('archive', newer);
    const b = await E().prepare({ cps: CPS });
    ctx = b.ctx; sch = b.repl.scheduler; E().onState = audio;
    E().rooms(nowPiece().pattern);
    await b.repl.setPattern(new (S().Pattern)(query), false);
  })().catch((e) => { ready = null; throw e }));

  // ---- going somewhere: ms, or null for now ----------------------------------------------------------------------------------
  async function go(ms) {
    const prepared = P.prepare(), my = ++turn, old = () => my !== turn;
    prepared.catch(() => {}); // (in a browser with no audio the next line throws, and nobody waits for this one)
    E().unpark(); letGo(); // (unpark: in the same breath as the tap)
    if (ms > R.nowMs) ms = null; else if (ms != null && R.overview) ms = R.nearestPlayable(ms);
    held = { ms, c: null };
    set({ loading: true, mode: ms == null ? 'now' : 'past', status: onAir ? 'playing' : 'loading', interrupted: false, error: null });
    try {
      await prepared; if (old()) return;
      if (ms != null && !R.overview && ms < startOf(R.now)) {
        await R.start(); if (old()) return;
        if (!R.overview) throw new Error('the years before this week did not load');
      }
      if (ms == null) lay(nowSeg(0, 0));
      else {
        ms = R.nearestPlayable(ms);
        const p = R.plan(ms), week = await weekFor(p, WAIT); if (old()) return;
        lay(pastSeg(0, ms, p, week)); prefetch(segs[0]);
      }
    } catch (e) {
      if (old()) return;
      console.error(e); set({ status: onAir ? 'playing' : 'paused', loading: false, error: String((e && e.message) || e) });
      if (onAir) held = null; else E().park();
    }
  }
  function here() { // the place to hold: the one on its way, else the one being heard
    if (held) return held;
    const { ms, mode } = P.position();
    if (state.demo) { segs = back.segs; set({ demo: null }); return back.held }
    return { ms: mode === 'now' ? null : ms, c: Math.max(0, seen) }; // (seen is negative before the first note)
  }
  P.playNow = () => go(null);
  P.playFrom = (ms) => go(isNaN(ms) ? null : hourOf(ms));
  P.start = () => (state.status === 'idle' ? go(null) : P.resume());
  P.pause = () => {
    if (state.status === 'idle' || state.status === 'paused') return;
    turn++; letGo(); held = here(); hush(0.1);
    set({ status: 'paused', loading: false }); E().park();
  };
  P.resume = () => (/playing|loading/.test(state.status) ? E().unpark() : again());
  function again() { // from the exact spot, to a sixteenth. Now goes on in its form, or begins again if the river has moved on
    const g = held && held.c != null && segAt(held.c);
    if (!g) return go(held && held.ms);
    if (g.kind === 'now' && g.week !== R.now) return go(null);
    const b = Math.floor((held.c - g.c0 + g.b0) * 16) / 16;
    turn++; E().unpark();
    lay(Object.assign(g, { b0: b, c1: g.c1 - (b - g.b0 + g.c0), c0: 0, asked: false }));
  }

  // ---- the audio went away or came back (adapter.js says so) -------------------------------------------------------------------
  let doubtT = 0;
  function audio(what) {
    if (what === 'light') return set({ light: true });
    if (what === 'stopped') return P.pause();
    if (what === 'play') return P.start();
    clearTimeout(doubtT);
    if (what === 'running') return set({ blocked: false, interrupted: false });
    if (!onAir || state.blocked) return;
    set({ interrupted: true }); if (what === 'lost') P.pause(); else doubtT = setTimeout(doubt, 2000, document.hidden);
  }
  function doubt(wasHidden) { // (just back in view, it gets another 2 s)
    if (!state.interrupted || !onAir) return;
    if (document.hidden || wasHidden) doubtT = setTimeout(doubt, 2000, document.hidden); else P.pause();
  }

  // ---- where are we --------------------------------------------------------------------------------------------------------------
  // The audio time being heard at this moment. The browser reports it in steps, so it is carried on by the page's own clock,
  // which leans (0.4 s) on the reports. A context that has just woken can report nonsense: then the plain clock counts.
  let off = null, offT = 0, seen = -1; // seen: the last cycle given out; it never goes back
  function heard() {
    const wall = performance.now() / 1000, plain = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
    if (ctx.state !== 'running') { off = null; return plain }
    const ts = ctx.getOutputTimestamp?.(), t = ts && ts.performanceTime ? ts.contextTime + wall - ts.performanceTime / 1000 : plain;
    const now = (Math.abs(t - plain) > 0.25 ? plain : t) - wall;
    if (off == null || Math.abs(now - off) > 0.06) off = now; else off += (now - off) * (1 - Math.exp((offT - wall) / 0.4));
    offT = wall; return wall + off;
  }
  const segAt = (c) => segs.reduce((g, x) => (!g || x.c0 <= c ? x : g), null);
  P.position = (at) => {
    if (!R) R = W.HTB_RIVER;
    const still = held || { ms: null, c: null };
    if (onAir && at == null) seen = Math.max(seen, (heard() - line) * CPS);
    let c = !onAir ? still.c : at == null ? seen : (at - line) * CPS;
    const g = c == null ? null : segAt(c);
    if (!g) {
      const ms = still.ms ?? R.asOf;
      return { ms, mode: still.ms == null ? 'now' : 'past', hourMs: hourOf(ms), bar: 0, frac: 0, cycle: 0, piece: null, score: null, week: null, section: null };
    }
    c = Math.max(c, g.c0);
    if (g.metric) {
      const b = Math.min(c, g.c1 - 1e-6), i = Math.floor(b), ms = g.ms ?? R.asOf;
      return { ms, mode: g.ms == null ? 'now' : 'past', hourMs: hourOf(ms), bar: i, frac: b - i, cycle: c, piece: g.piece, score: g.piece.score, week: g.week, section: 'demo' };
    }
    const now = g.kind === 'now', b = c - g.c0 + g.b0, i = Math.floor(b + 1e-9), score = g.piece.score, bar = now ? i % (score.loopBars || score.bars) : i;
    if (at == null && onAir && !state.loading) set({ mode: g.kind, demo: null, preview: !!g.week.preview }); // the past has reached now, the hours have come
    return {
      ms: now ? W.HTB_LIVE.asOf(g.week) : Math.min(g.t0 + b * HOUR, R.asOf), mode: g.kind,
      hourMs: startOf(g.week) + (now && score.hourOf ? score.hourOf[bar] : bar) * HOUR,
      bar, frac: Math.max(0, b - i), cycle: c, piece: g.piece, score, week: g.week, section: score.section ? score.section[bar] : null,
    };
  };

  // ---- a finger on time ------------------------------------------------------------------------------------------------------------
  let voice = null, last = null, restT = 0, from = null; // from: how it was before the hand came, for scrubCancel
  function letGo() { // the voice carries over until the river is back
    clearTimeout(restT); const v = voice; voice = null; if (v) setTimeout(() => v.end(), 60);
  }
  P.scrubStart = () => {
    const rest = state.demo ? back.rest : /paused|idle/.test(state.status), spot = here(), { ms } = spot; if (state.status !== 'scrubbing') from = { spot, rest };
    turn++; E().unpark(); hush(0.08); held = { ms, c: null }; last = { ms: ms ?? R.asOf, t: performance.now() };
    set({ status: 'scrubbing', loading: false, interrupted: false, preview: false });
  };
  P.scrubTo = (ms) => {
    if (state.status !== 'scrubbing' || isNaN(ms)) return;
    ms = Math.max(R.overview ? R.firstMs : 0, Math.min(R.asOf, ms)); // (before the years are there go() waits for them)
    held = { ms: ms > R.nowMs ? null : ms, c: null };
    const t = performance.now(), hoursPerSec = Math.abs(ms - last.ms) / HOUR / Math.max(0.008, (t - last.t) / 1000); last = { ms, t };
    if (!voice && ctx && ctx.state === 'running') voice = P.scrubVoice(ctx, E().out());
    if (voice && hoursPerSec > 0) voice.move(Object.assign({ ms, speed: Math.min(1, Math.log10(1 + hoursPerSec) / 4) }, R.flow(ms)));
    clearTimeout(restT); restT = setTimeout(() => { // the finger rests: probably this week
      if (R.overview && ms <= R.nowMs) { const p = R.plan(R.nearestPlayable(ms)); R.window(p.startMs, p.hours).catch(() => {}) }
    }, 120);
    set({ mode: held.ms == null ? 'now' : 'past' });
  };
  P.scrubCancel = () => { // the hand was taken away and never let go: as it was before, to the sixteenth, and what was paused stays paused
    if (state.status !== 'scrubbing') return;
    turn++; letGo(); held = from.spot; if (!from.rest) return again();
    set({ status: 'paused', mode: held.ms == null ? 'now' : 'past' }); E().park();
  };
  P.scrubEnd = () => { if (state.status === 'scrubbing') return held.ms == null ? P.playNow() : P.playFrom(held.ms) };
  // The reel: one soft low voice, as high as the river and as loud as the hand is fast. It moves on the D pentatonic, which
  // fits every scale the river uses
  function reel(ac, out) {
    const g = new GainNode(ac, { gain: 0 }), f = new BiquadFilterNode(ac, { type: 'lowpass', frequency: 400, Q: 4 });
    const osc = [['triangle', 1, 1], ['sawtooth', 1.004, 0.25], ['sine', 0.5, 0.5]].map(([type, k, x]) => {
      const o = new OscillatorNode(ac, { type, frequency: 147 * k }), a = new GainNode(ac, { gain: x });
      o.connect(a); a.connect(f); o.start(); return [o, k];
    });
    f.connect(g); g.connect(out); let was = 0;
    return {
      move({ speed, cfs, normal }) {
        const t = ac.currentTime, step = cfs > 0 ? Math.max(-7, Math.min(12, Math.round(3 * Math.log2(cfs / normal)))) : 0;
        const hz = 146.8 * 2 ** (Math.floor(step / 5) + [0, 2, 5, 7, 9][((step % 5) + 5) % 5] / 12);
        if (hz !== was) for (const [o, k] of osc) o.frequency.setTargetAtTime(hz * k, t, 0.012);
        was = hz; f.frequency.setTargetAtTime(Math.min(2400, hz * (1.6 + 4 * speed)), t, 0.03);
        g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.04 + 0.08 * speed, t, 0.02); g.gain.setTargetAtTime(0, t + 0.15, 0.12);
      },
      end() {
        const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.05);
        for (const [o] of osc) o.stop(t + 0.4); setTimeout(() => g.disconnect(), 600);
      },
    };
  }

  // ---- one reading's demo: its five bars, once, in place of the river -------------------------------------------------------------
  let back = null, demoT = 0; // back: { held, segs, rest }, where the river was; rest: it was paused, and will be again
  P.demo = (metric) => { // a key of HTB_ENGINE.metrics; none ends the one that plays. -> false when there is no river to come back to yet
    if (!sch || state.loading || !/playing|paused/.test(state.status)) return false;
    if (!metric) { P.position(); if (!state.demo) return false } // (over already)
    const spot = here(), rest = spot === back?.held ? back.rest : state.status === 'paused', g = spot.c == null ? null : segAt(spot.c);
    turn++; clearTimeout(demoT); held = spot; back = null;
    if (!metric) { if (!rest) again(); else { hush(0.1); set({ status: 'paused' }); E().park() } return true }
    E().unpark();
    const moved = g && g.kind === 'now' && g.week !== R.now, week = !g || moved ? R.now : g.week; // moved: a newer now is here, and comes after the demo
    const piece = E().demoPiece(week, metric), n = piece.score.bars, by = g && g.c0 - g.b0, b = g && Math.ceil(spot.c - by - 1e-6);
    const next = rest || !g ? null : moved ? nowSeg(n, 0, g.piece.score.mode) : Object.assign({}, g, { join: true, asked: false, b0: b, c0: n, c1: n + Math.max(0, g.c1 - by - b) }); // from its next bar on
    back = { held: spot, segs, rest };
    lay({ kind: 'demo', metric, ms: spot.ms, c0: 0, c1: n, b0: 0, week, piece, asked: true }, next);
    const my = turn; if (!next) demoT = setTimeout(() => { if (my === turn) P.demo() }, 1000 * (LEAD + (n + 0.5) / CPS)); // (and time to ring out)
    return true;
  };

  // ---- one part forward, and how loud each is ----------------------------------------------------------------------------------------
  let soloT = 0;
  P.solo = (ids, ms = 4000) => {
    clearTimeout(soloT); ids = ids == null || !onAir ? null : [].concat(ids);
    if (ids || state.solo) E().mix(ids);
    set({ solo: ids }); if (ids) soloT = setTimeout(() => P.solo(), ms);
  };
  const lev = Array(9).fill(0), peak = Array(9).fill(0.004), bufs = {}; let levT = 0;
  P.wave = (id) => {
    const a = onAir && S().analysers && S().analysers[id]; if (!a) return null;
    const b = bufs[id] && bufs[id].length === a.fftSize ? bufs[id] : (bufs[id] = new Float32Array(a.fftSize));
    a.getFloatTimeDomainData(b); return b;
  };
  P.levels = () => { // each part against its own recent loudest, quick to rise and slow to fall
    const t = performance.now() / 1000, dt = Math.min(0.2, t - levT); levT = t;
    for (let v = 1; v <= 8; v++) {
      const b = P.wave(v); let sum = 0; if (b) for (let i = 0; i < b.length; i += 2) sum += b[i] * b[i];
      const rms = b ? Math.sqrt((2 * sum) / b.length) : 0, back = state.solo && !state.solo.includes(v) ? 0.3 : 1;
      peak[v] = Math.max(rms, peak[v] * Math.exp(-dt / 8), 0.004);
      const x = Math.min(1, rms / (0.85 * peak[v])) * Math.min(1, peak[v] / 0.006) * back;
      lev[v] += (x - lev[v]) * (1 - Math.exp(-dt / (x > lev[v] ? 0.03 : 0.3)));
    }
    return lev;
  };
  W.HTB_PLAYER = P;
})();

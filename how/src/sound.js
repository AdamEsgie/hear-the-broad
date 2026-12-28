// ===================================================================================================================
// SOUND: plays one short example at a time and says where in it the listener is. The synth, the audio context and all that phones
// need are HTB_ENGINE's (adapter.js); this is the small player on top of it, for pieces that begin, end and never follow each other.
//   HOW_SOUND.define(id, bars, make)     make() -> a Strudel pattern whose first bar is cycle 0. It is made once, when first needed
//   HOW_SOUND.prepare()                  before any tap: library, voices, reverbs. Makes no sound. Rejects when the library cannot load
//   HOW_SOUND.warm(id)                   build an example ahead of its tap
//   HOW_SOUND.play(id)                   call it inside the tap. Whatever sounded before is gone at once
//   HOW_SOUND.stop()
//   HOW_SOUND.position()                 -> { id, at } the sixteenth being heard, counted from the example's first bar, or null
//   HOW_SOUND.state                      { id, status: 'idle' | 'loading' | 'playing', error: null | 'library' | 'blocked' }
//   HOW_SOUND.onChange(fn)
// ===================================================================================================================
const HOW_SOUND = (() => {
  'use strict';
  const CPS = 0.4, LEAD = 0.11, RING = 1.6; // bars a second; s from a start to its first note; s for the last note to ring out
  const E = () => window.HTB_ENGINE, S = () => window.strudel;
  const state = { id: null, status: 'idle', error: null }, P = { state }, fns = [], defs = new Map(), made = new Map();
  function set(x) { Object.assign(state, x); for (const f of fns) f(state) }
  P.onChange = (f) => { fns.push(f) };
  P.define = (id, bars, make) => { defs.set(id, { bars, make }) };

  let sch = null, ctx = null, ready = null, turn = 0, light = false;
  let haps = [], bars = 0, onAir = false, line = 0, tailT = 0, checkT = 0; // line: the audio time of the example's first bar
  function piece(id) {
    if (!made.has(id)) {
      const { bars, make } = defs.get(id), list = make().queryArc(0, bars).filter((h) => h.hasOnset());
      made.set(id, { bars, haps: list.map((h) => ({ b: h.whole.begin.valueOf(), whole: h.whole, v: Object.assign({}, h.value, { orbit: (h.value.orbit || 1) + '/' + h.value.analyze }) })) }); // (adapter.js mixes by 'orbit/part')
    }
    return made.get(id);
  }
  addEventListener('unhandledrejection', (e) => { if (/synth library did not load/.test(String(e.reason))) e.preventDefault() }); // (the page says so in words; the console needn't call it a crash)
  P.warm = (id) => { if (sch && !made.has(id)) piece(id) };
  P.sounds = (id) => piece(id).haps; // for tests
  function query(st) { // the one pattern the scheduler ever sees: it asks what is laid out at the moment
    const { Hap } = S(), a = st.span.begin.valueOf(), b = st.span.end.valueOf(), out = [];
    for (const h of haps) if (h.b >= a && h.b < b) { const v = Object.assign({}, h.v); if (light) delete v.delay; out.push(new Hap(h.whole, h.whole, v)) }
    return out;
  }
  P.prepare = () => (ready = ready || (async () => {
    const b = await E().prepare({ cps: CPS }); ctx = b.ctx; sch = b.repl.scheduler; E().onState = audio;
    await b.repl.setPattern(new (S().Pattern)(query), false);
    if (state.error === 'library') set({ error: null });
  })().catch((e) => { ready = null; set({ error: 'library' }); throw e })); // (the next tap asks again)
  P.rooms = (id) => { const p = piece(id); E().rooms({ queryArc: () => p.haps.map((h) => ({ value: h.v })) }) }; // its reverbs, worked out ahead

  function lay(id) { // empty the desk, put the example on it, start the clock at its first bar
    const p = piece(id); E().cut(); sch.clock.stop();
    haps = p.haps; bars = p.bars; off = null; seen = -1; onAir = true;
    sch.lastEnd = sch.lastBegin = 0; line = ctx.currentTime + LEAD;
    sch.start().then(() => { line = sch.seconds_at_cps_change + sch.latency }); // (exact; a microtask from now)
    set({ id, status: 'playing', error: null }); const my = turn;
    checkT = setTimeout(() => { if (my === turn && onAir && ctx.state !== 'running') { P.stop(); set({ error: 'blocked' }) } }, 1500);
    watch(my);
  }
  function watch(my) { // the end comes when the listener has heard the last bar, whatever the page's own clock says
    if (my !== turn || !onAir) return;
    const left = bars / CPS - (heard() - line);
    if (left > 0.02) return void setTimeout(watch, Math.min(1000, Math.max(20, left * 1000)), my);
    set({ id: null, status: 'idle' });
    tailT = setTimeout(() => { if (my === turn) hush(0.3) }, RING * 1000);
  }
  function hush(fade) { if (!onAir) return; onAir = false; haps = []; sch.clock.stop(); E().cut(fade); E().park() }
  function clear() { turn++; clearTimeout(tailT); clearTimeout(checkT) }
  P.play = (id) => {
    clear(); const my = turn; E().unpark(); // (first thing in the tap)
    if (sch && ready) return lay(id);
    set({ id, status: 'loading', error: null });
    P.prepare().then(() => { if (my === turn) lay(id) }).catch((e) => { if (my !== turn) return; console.warn(String((e && e.message) || e)); set({ id: null, status: 'idle' }); E().park() });
  };
  P.stop = () => { clear(); if (onAir) hush(0.1); else if (state.status === 'loading') E().park(); if (state.id || state.status !== 'idle') set({ id: null, status: 'idle' }) };

  // the phone takes the sound away (a call, a lock, another page) or falls behind
  let awayT = 0;
  function audio(what) {
    if (what === 'light') light = true;
    else if (what === 'stopped' || what === 'lost') P.stop();
    else if (what === 'suspended') { clearTimeout(awayT); awayT = setTimeout(() => { if (onAir && ctx.state !== 'running') P.stop() }, 2000) }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) P.stop() });
  addEventListener('pagehide', P.stop);

  // The audio time being heard at this moment (the same reckoning as the main page's player.js): the browser reports it in steps, so it
  // is carried on by the page's clock, which leans on the reports
  let off = null, offT = 0, seen = -1;
  function heard() {
    const wall = performance.now() / 1000, plain = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
    if (ctx.state !== 'running') { off = null; return plain }
    const ts = ctx.getOutputTimestamp && ctx.getOutputTimestamp(), t = ts && ts.performanceTime ? ts.contextTime + wall - ts.performanceTime / 1000 : plain;
    const now = (Math.abs(t - plain) > 0.25 ? plain : t) - wall;
    if (off == null || Math.abs(now - off) > 0.06) off = now; else off += (now - off) * (1 - Math.exp((offT - wall) / 0.4));
    offT = wall; return wall + off;
  }
  P.position = () => {
    if (!onAir || !state.id || state.status !== 'playing') return null;
    seen = Math.max(seen, (heard() - line) * CPS); return { id: state.id, at: seen * 16 };
  };
  return P;
})();

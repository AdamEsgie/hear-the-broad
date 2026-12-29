// ===================================================================================================================
// ADAPTER: the page's side of the sound engine (engine.js above is the same file the strudel.cc sketches inline).
//   window.buildPiece(week, opts) -> { pattern, score }   score.events in the scene's shape: { v, b, d, m, g }
//   window.HTB_ENGINE =
//     prepare()                before any tap: context, library, worklet, voices, in short steps; makes no sound
//     nowPiece(week, opts)     -> { pattern, score, swapBars }  the river as it is this hour: 256 bars, endless from cycle 0. A newer
//                              week may take over every swapBars bars (128): it brings a new tune, and bars 0 and 128 both begin
//                              with today's. It goes on at the same bar of its own piece. opts: { prevMode }
//     pastPiece(week, opts)    -> { pattern, score }  the week once, bar 0 at cycle 0. opts: { endsAtNow, prevMode }. With endsAtNow
//                              its last bar leads into now: start nowPiece at cycle 0 of its own on the very next bar
//     demoPiece(week, metric)  -> { pattern, score }  five bars, once: one reading goes from low to high (score.demo). metric: a key of
//     metrics                  the six readings: { name, unit, controls, parts, line } (HB_METRICS in engine.js); any other throws
//     unpark(), park()         keep the audio running (first thing in the tap) | let it sleep 0.7 s from now
//     cut(fade)                everything sounding is gone in `fade` s, tails too, and what starts now is not touched by it
//     mix(ids, up, down)       bring some analyser ids forward and the rest back, held notes and echoes too; mix() evens it
//     rooms(pattern)           compute the reverbs a pattern will ask for;  out(): where any other sound should connect
//     onState(name)            set by the player: 'running' | 'suspended' | 'stuck' | 'lost' | 'light' (the phone fell behind; also .light),
//                              and 'stopped' | 'play' from the lock screen or headphones
//     context(), masterNode()  the AudioContext; the last node before it
// Boot invariants (Safari / iOS, a strict content security policy, superdough 1.3.0 internals; re-check if the pinned version changes):
//   - resume() runs synchronously inside the tap, before any await; the AudioContext is ours, so that works even while
//     the library is still loading
//   - initAudioOnFirstClick({ disableWorklets: true, maxPolyphony: 128 }) is armed before initStrudel(): superdough's
//     own first-click init would load its worklets from data: URLs (blocked) and parse maxPolyphony to NaN
//   - the scheduler ticks from a blob: Worker timer, so a hidden tab keeps time
//   - the ladder worklet loads from jsDelivr (superdough's own data: URLs are blocked by script-src); if it cannot, or keeps
//     a listener waiting for 1.5 s, every ladder filter is remapped to a 24 dB biquad
//   - window.speechSynthesis is hidden while the library loads: it asks for the computer's voices at once (we never use
//     them), and on a Mac that holds up all of Chrome for 1.3 s, the first sound included. So a page should leave loading it to us
//   - the pattern that plays is built AFTER initStrudel(): the custom Moog voices exist only then
//   - cut() and mix() replace superdough's getOrbit(): a note's orbit is then 'orbit/analyser id', one mixer channel each
// ===================================================================================================================
(() => {
  'use strict';
  const W = window, API = (W.HTB_ENGINE = { light: false, onState: null });
  const coreBuild = W.buildPiece;
  const LOOP_GAP = 1; // after the latest reading, one bar (2.5 s) of rest while the last chord rings out, then bar 0
  W.buildPiece = function (week, opts) {
    const r = coreBuild(week, Object.assign({ loopGap: LOOP_GAP }, opts));
    const raw = r.score.events;
    r.score.rawEvents = raw;
    r.score.events = raw.map((e) => ({ v: e.id, b: e.bar + e.step / 16, d: e.dur / 16, m: e.midi, g: Math.min(1, e.vel), k: e.g }));
    return r;
  };

  const later = (ms) => new Promise((r) => setTimeout(r, ms));
  const WORKLET_CDN = 'https://cdn.jsdelivr.net/npm/superdough@1.3.0/worklets.mjs/+esm';
  async function ladder(ctx) { // -> the filter to build with
    try { await ctx.audioWorklet.addModule(WORKLET_CDN); new AudioWorkletNode(ctx, 'ladder-processor'); return 'ladder' } catch { return '24db' }
  }
  // The scheduler is a main-thread setInterval; a timer in a blob: Worker keeps ticking when the tab is hidden.
  async function workerTimers() {
    try {
      const src = 'const t={};onmessage=(e)=>{const d=e.data;if(d.c==="s")t[d.id]=setInterval(()=>postMessage(d.id),d.ms);else if(d.c==="c"){clearInterval(t[d.id]);delete t[d.id]}else postMessage(0)}';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), w = new Worker(url), cbs = new Map();
      let n = 0;
      const ok = await new Promise((res) => { const to = setTimeout(() => res(false), 400); w.onmessage = () => { clearTimeout(to); res(true) }; w.onerror = () => { clearTimeout(to); res(false) }; w.postMessage({ c: 'p' }) });
      if (!ok) { w.terminate(); return {} }
      w.onmessage = (e) => { const f = cbs.get(e.data); if (f) f() };
      return { setInterval: (f, ms) => { const id = ++n; cbs.set(id, f); w.postMessage({ c: 's', id, ms }); return id },
        clearInterval: (id) => { cbs.delete(id); w.postMessage({ c: 'c', id }) } };
    } catch { return {} }
  }
  const LIBRARY = 'https://cdn.jsdelivr.net/npm/@strudel/web@1.3.0/dist/index.js';
  let first = null;
  function library() {
    if (W.strudel) return Promise.resolve(W.strudel); // (the page may also bring it in a script tag before this one)
    const speech = Object.getOwnPropertyDescriptor(W, 'speechSynthesis'), hide = speech && speech.configurable;
    if (hide) Object.defineProperty(W, 'speechSynthesis', { value: undefined, configurable: true });
    return new Promise((res, rej) => {
      const script = Object.assign(document.createElement('script'), { src: LIBRARY, onerror: rej });
      script.onload = () => res(W.strudel = first = first || W.strudel); // (after a retry a second copy may come: the first stays)
      document.head.append(script); setTimeout(rej, 15000); // (a request can also hang; the next tap asks again)
    }).catch(() => { throw new Error('the synth library did not load') })
      .finally(() => { if (hide) Object.defineProperty(W, 'speechSynthesis', speech) });
  }

  // ---- the audio context's life: awake while someone listens, asleep otherwise, back after a call or a lock ---------------
  let ctx = null, wanted = false, parkT = 0, watchT = 0, silent = null, away = 0, tap = null; // away: when the context was last taken from us
  const tapped = new Promise((r) => { tap = r });
  let was = '', napped = -1e9; // the state before this one; when the page itself last sent the context to sleep
  const nap = () => { napped = performance.now(); return ctx.suspend() };
  function context() {
    if (ctx) return ctx;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback' } catch {} // or the ring switch mutes Web Audio
    ctx = new AudioContext({ latencyHint: 'playback' }); // a bigger buffer: 20 ms later, and a slow phone drops far less
    ctx.addEventListener('statechange', () => {
      const before = was; was = ctx.state; if (!wanted) return;
      // Headphones pulled out, the car switched off: the iPhone stops all of a page's sounds, without the 'interrupted' of a call. It stays stopped
      if (was === 'suspended' && before === 'running' && silent?.paused && performance.now() - napped > 2000) return API.onState?.('stopped');
      if (ctx.state !== 'running') away = performance.now();
      API.onState?.(ctx.state === 'running' ? 'running' : 'suspended');
      if (ctx.state === 'suspended') { wake(); setTimeout(wake, 500) } // (Safari's 'interrupted': something else has the sound, leave it)
    });
    for (const e of ['pointerup', 'touchend', 'keydown', 'click']) document.addEventListener(e, wake, true); // any tap counts
    for (const e of ['focus', 'pageshow']) W.addEventListener(e, wake); document.addEventListener('visibilitychange', wake);
    return ctx;
  }
  function wake() { // only in view: from behind, an iPhone would take the sound away from the page in front
    if (wanted && !document.hidden && ctx.state !== 'running') { ctx.resume().catch(() => {}); ring() }
  }
  // iPhones before iOS 17 have no audioSession and some 17s ignore it: a silent media element moves the page to 'playback'
  const IPHONE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  function ring() {
    if (!IPHONE) return;
    if (!silent) { // a WAV file of a quarter second, 8 bit, 8 kHz
      const n = (x, k) => String.fromCharCode(...Array.from({ length: k }, (_, i) => (x >> (8 * i)) & 255));
      const format = n(16, 4) + n(1, 2) + n(1, 2) + n(8000, 4) + n(8000, 4) + n(1, 2) + n(8, 2);
      silent = new Audio('data:audio/wav;base64,' + btoa('RIFF' + n(2036, 4) + 'WAVEfmt ' + format + 'data' + n(2000, 4) + '\x80'.repeat(2000)));
      silent.loop = true; silent.setAttribute('playsinline', '');
      silent.onplaying = () => { if (!wanted) silent.pause() }; // the phone starts it again by itself when a call is over
      const press = (button, name) => navigator.mediaSession?.setActionHandler(button, () => API.onState?.(name)); // on the lock screen
      press('play', 'play'); press('pause', 'stopped');
      silent.onpause = () => setTimeout(() => {
        if (!wanted || !silent.paused || ctx.state !== 'running') return;
        if (performance.now() - away < 2000) ring(); else API.onState?.('stopped'); // the end of a short interruption, or someone at the lock screen
      }, 300);
    }
    silent.play().catch(() => {});
  }
  function unpark() {
    wanted = true; tap(); clearTimeout(parkT); context(); ring(); last = null; watchT = watchT || setInterval(watch, 1000);
    return ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => {});
  }
  function park() {
    wanted = false; clearTimeout(parkT);
    parkT = setTimeout(() => { if (wanted) return; nap(); silent?.pause(); clearInterval(watchT); watchT = 0 }, 700);
  }
  // Once a second: does the audio clock keep up with the wall? Standing still means the phone took the sound away without
  // saying so. Losing 3% twice in a row over five seconds means dropouts: go light (fewer voices, no reverb or echo).
  let last = null, still = 0, kicks = 0, slow = 0;
  function watch() {
    const wall = performance.now() / 1000, t = ctx.currentTime;
    if (!prepared || ctx.state !== 'running' || document.hidden || !last || wall - last.wall > 3) { last = { wall, t, wall0: wall, t0: t }; still = 0; return }
    if (t - last.t < 0.05) still++; else still = kicks = 0;
    last.wall = wall; last.t = t;
    if (still === 2) { still = 0; API.onState?.(++kicks > 2 ? 'lost' : 'stuck'); nap().then(wake, () => {}) } // asleep and awake again often helps
    if (wall - last.wall0 < 5) return;
    slow = !kicks && t - last.t0 < 0.97 * (wall - last.wall0) ? slow + 1 : 0; last = null;
    if (slow === 2 && !API.light) {
      API.light = true; W.strudel.setMaxPolyphony(voices()); API.onState?.('light');
      if (desk) for (const k in desk.rooms) desk.rooms[k].disconnect();
    }
  }
  const voices = () => (API.light ? 40 : 128);

  // ---- prepare: each step is short, with a breath between, unless a tap is already waiting -----------------------------------
  let ready = null, prepared = false;
  const breath = () => (wanted ? null : later(20));
  function prepare({ cps = 0.4 } = {}) {
    ready = ready || (async () => {
      const loading = library().then((S) => { S.setAudioContext(context()); return S }), timing = workerTimers(); // (ours, before anything asks superdough for one)
      loading.catch(() => {}); // (it can fail before the line that waits for it, and is reported there)
      await breath(); // making the context takes 0.1 s: after the first picture
      const c = context(), filter = ladder(c), [S, timers] = await Promise.all([loading, timing]);
      const ftype = (W.HB_FTYPE = await Promise.race([filter, tapped.then(() => later(1500)).then(() => '24db')]));
      await breath();
      S.initAudioOnFirstClick?.({ disableWorklets: true, maxPolyphony: 128 });
      const repl = await S.initStrudel(timers); // synths only: no samples, no eval
      await breath();
      hbRegisterVoices(); hbInstallLimiter();
      repl.setCps(cps); if (!wanted) nap(); // (where the browser lets it run before a tap)
      prepared = true;
      return { repl, ftype, ladder: ftype === 'ladder', ctx: c };
    })().catch((e) => { ready = null; throw e }); // a failed start can be retried on the next tap
    return ready;
  }

  // ---- the mixer -----------------------------------------------------------------------------------------------------------
  // superdough mixes on numbered orbits, each with its own echo and reverb. Here every orbit a part plays on is a channel
  // of its own, the reverbs of one size are shared, and all of it hangs on one desk. A cut fades the desk and sets up a new
  // one with the same (empty) rooms; the old notes are stopped as well, so they cost nothing and leave the analysers.
  let Orbit = null, desk = null, level = {};
  const impulses = {}, impulse = (args) => (impulses[args] = impulses[args] || new Promise((res) => setTimeout(() => { // superdough computes it: 15 ms on a laptop
    const c = ctx.createReverb(...args), look = () => (c.buffer ? res(c.buffer) : setTimeout(look, 10)); look();
  }, 0)));
  const master = () => W.strudel.getSuperdoughAudioController().output.destinationGain;
  const gain = (x, to) => { const g = new GainNode(ctx, { gain: x, channelCount: 2, channelCountMode: 'explicit' }); if (to) g.connect(to); return g };
  function channel(key) {
    const part = key.split('/')[1], o = new Orbit(ctx), dry = gain(level[part] ?? 1, desk.out), send = gain(level[part] ?? 1);
    send.ir = null; // (so that the first note asks for its room)
    send.generate = (...a) => {
      [send.duration, send.fade, send.lp, send.dim, send.ir, send.irspeed, send.irbegin] = a;
      send.disconnect(); if (!API.light) send.connect(room(a));
    };
    o.output.connect(dry); o.reverbNode = send; desk.parts.push({ part, dry, send });
    return o;
  }
  function room(args) {
    const r = desk.rooms; if (r[args]) return r[args];
    const c = (r[args] = ctx.createConvolver()); c.connect(desk.out); impulse(args).then((b) => { c.buffer = b }); return c;
  }
  function cut(fade = 0.05) {
    const S = W.strudel, C = S.getSuperdoughAudioController(), old = desk, t = ctx.currentTime;
    if (!Orbit) { Orbit = C.getOrbit('probe', [0, 1]).constructor; C.getOrbit = (key) => C.nodes[key] || (C.nodes[key] = channel(String(key))) }
    if (old) {
      S.setMaxPolyphony(-1e6); // superdough steals the oldest voices before each sound: here all of them, before a rest
      S.superdough({ s: '~', orbit: 'none' }, t, 0.01, 0.4, 0).catch(() => {}); S.setMaxPolyphony(voices());
      const nodes = Object.values(C.nodes), g = old.out.gain; g.setValueAtTime(1, t); g.setTargetAtTime(0, t, fade / 3);
      setTimeout(() => { for (const n of [...nodes, ...old.parts.map((p) => p.dry), ...Object.values(old.rooms), old.out]) n.disconnect() }, 3000 * fade + 300);
    }
    C.nodes = {}; desk = { out: gain(1, master()), parts: [], rooms: {} };
  }
  function mix(ids, up = 1.3, down = 0.2, tau = 0.12) {
    level = {}; if (ids) for (let k = 1; k <= 8; k++) level[k] = ids.includes(k) ? up : down;
    const t = ctx?.currentTime;
    for (const p of desk ? desk.parts : []) for (const { gain: g } of [p.dry, p.send]) {
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(level[p.part] ?? 1, t, tau);
    }
  }
  function rooms(pattern) { // the reverbs the first bars of a pattern ask for
    for (const { value: v } of pattern.queryArc(0, 16)) if (v.room > 0) impulse([v.roomsize, v.roomfade, v.roomlp, v.roomdim, undefined, v.irspeed, v.irbegin]);
  }

  // ---- the pieces --------------------------------------------------------------------------------------------------------------
  const made = new Map();
  const stamp = (week) => { // a late reading changes the week but not its key
    let h = 0; const mix = (a) => { for (const x of a || []) h = (h * 31 + Math.round((x ?? -7) * 100)) | 0 };
    for (const k in week.g) mix(week.g[k] && week.g[k].q); for (const k of ['do', 'tu', 'temp', 'rain']) mix(week[k]); mix([week.temp14]); return h;
  };
  function piece(kind, week, opts) { // the last few are kept (start: when summer time ends, two live weeks have one key)
    const key = JSON.stringify([kind, week.key, week.start, stamp(week), W.HB_FTYPE, opts]), p = made.get(key) || W.buildPiece(week, Object.assign({ loopGap: 0 }, opts));
    made.delete(key); made.set(key, p); if (made.size > 12) made.delete(made.keys().next().value);
    return p;
  }
  const pastPiece = (week, { endsAtNow = false, prevMode } = {}) => piece('past', week, { loop: false, endsAtNow, prevMode });
  const nowPiece = (week, { prevMode } = {}) => { const p = piece('now', week, { now: true, prevMode }); return Object.assign(p, { swapBars: p.score.bars / 2 }) };
  const demoPiece = (week, metric) => piece('demo', week, { demo: metric });

  Object.assign(API, {
    prepare, nowPiece, pastPiece, demoPiece, metrics: W.HB_METRICS, unpark, park, cut, mix, rooms, out: master, context,
    masterNode: () => { try { const dg = ctx && master(); return dg.__hbLimiter ? dg.__hbLimiter.trim : dg } catch { return null } },
  });
})();

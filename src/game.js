// ===================================================================================================================
// GAME: the three screens (title, river, map of years), every gesture and key, and the loop that draws. HTB_PLAYER owns time
// and sound; this file only asks it (start, pause, scrub, demo) and draws where it says it is.
//
// Moving through time is the same everywhere: grab() silences the river and starts the reel, move() goes, letGo() plays from
// there. On the river a finger moves hours; on the map it moves years, may be flung, and the place it settles on is heard at once.
// ===================================================================================================================
(() => {
  'use strict';
  const { clamp, lerp, sstep, fromLab } = PX, { H, D } = RV, P = HTB_PLAYER, R = HTB_RIVER, doc = document, $ = (s) => doc.querySelector(s), canvas = $('#scene');
  const args = new URLSearchParams(location.search), quiet = matchMedia('(prefers-reduced-motion: reduce)'), touch = matchMedia('(pointer: coarse)').matches;
  const HOURPX = 6.4; // art pixels to an hour: the near bank stays under the finger (vista.js, layer M)
  const FLING = 100, REACH = 270; // art pixels, two days each: how far a fling runs on, and the most a drag and its fling cover together (18 months)
  const st = {
    view: 'title', t: 0, pos: null, read: null, voice: null, playing: false, waiting: false, about: false, pet: 'dog',
    moving: false, by: 0, drag: null, glide: null, keys: 0, // moving through time by hand: when it last moved (by), and what holds it
    mapMs: 0, back: null, went: false, everMoved: false, // the map: where it is, what played before, and whether it went anywhere
    sel: null, ask: null, msg: null, names: 0, mean: null, shift: null, titled: 1, hints: [], dragged: -1, // (when a drag last ended)
  };
  const calm = () => quiet.matches || args.get('motion') === 'reduce';

  // ---- words ----------------------------------------------------------------------------------------------------------
  const say = (text, secs = 5) => { st.msg = { text, until: st.t + secs }; UI.say(text) };
  const where = (ms, minutes) => `${RV.date(ms)}, ${RV.clock(ms, minutes)}`; // (the latest reading has its minutes, an hour of the past has none)
  const month = (ms) => { const c = RV.cal(ms); return `${c.mon} ${c.y}` };
  function hole(ms) { // the stretch of days without readings at Asheville that ms falls in, if it does
    const s = R.overview ? R.overview.spans.A : [], k = s.findIndex((x) => x[1] > ms);
    return k > 0 && ms < s[k][0] && s[k][0] - s[k - 1][1] > 1.5 * D ? [s[k - 1][1], s[k][0]] : null;
  }
  const sayHole = ([a, b]) => say(b - a < 40 * D ? `No river readings until ${RV.date(b)}.` : `The Asheville gauge has no hourly readings from ${month(a)} to ${month(b)}.`); // (its daily flow goes on, and so does the airport's weather)

  // Everything that may start the sound goes through here: a browser with no audio at all throws, and then the page says so
  const mute = () => { say('This browser cannot play the sound.', 8); wake() };
  const ask = (name, ms) => { try { const r = P[name](ms); if (r && r.catch) r.catch(mute) } catch { mute() } };

  // What the player tells, as it happens. Not looked up once a frame: pressed again, play can fail faster than a frame, and with the same words
  let prior = {}; // the player before this news of it
  let fault = null, news = null; // a failure that stands, and its words on the screen; what a screen reader is told once there is sound
  function told(s) {
    const p = prior; prior = { status: s.status, loading: s.loading };
    if (s.status === 'paused' && p.loading) st.ask = null; // paused before the demo of a meter could begin: then it does not
    if (s.status === 'paused' && p.status === 'scrubbing' && st.moving) { st.glide = st.drag = null; st.moving = false } // headphones pulled out under a moving hand: it stops there
    if (fault && s.error !== fault.error) { if (st.msg === fault.msg) st.msg = null; fault = null; UI.say('') } // tried again: its words go, so that the same ones are news if it fails again
    if (s.error) { news = null; if (!fault) { say(/library/.test(s.error) ? 'The sound did not load. Press play to try again.' : 'Those readings did not load. Try again in a moment.', 8); fault = { error: s.error, msg: st.msg } } }
    if (news && s.status === 'playing' && !s.loading) { UI.say(news()); news = null }
    wake();
  }

  // ---- going somewhere ------------------------------------------------------------------------------------------------------
  function start() {
    if (st.view !== 'title') return;
    const to = wanted(); news = () => `Playing. ${to ? where(to) : where(R.asOf, true)}`; if (to) ask('playFrom', to); else ask('start'); st.view = 'river'; st.names = st.t + 8;
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: 'Hear the Broad', artist: 'French Broad River' }) } catch {} // the lock screen's card
    st.hints = [[st.t + 9, 'Drag the river to go back.', () => !st.everMoved], [st.t + 26, `${touch ? 'Tap' : 'Click'} a meter to hear what it does.`, () => !st.everAsked]];
    wake();
  }
  function toggle() {
    const { status, blocked } = P.state;
    if (/paused|idle/.test(status) || blocked) { if (!blocked) news = () => 'Playing'; ask('resume') }
    else { st.glide = st.drag = null; st.moving = false; news = null; P.pause(); UI.say('Paused') }
    wake();
  }
  function now() { st.party = null; st.moving = false; st.glide = null; if (st.msg && st.msg.glide) st.msg = null; st.sel = null; st.prev = null; ask('playNow'); if (st.view === 'map') shift(() => { st.view = 'river' }); UI.say(`${HUD.nowWord()}, ${where(R.asOf, true)}`); wake() }

  function grab() {
    if (st.moving) return; endDemo(); st.msg = null; st.moving = st.everMoved = true; st.exact = false; st.handMs = st.view === 'map' ? st.mapMs : P.position().ms; if (st.view === 'map') st.went = true;
    P.scrubStart();
  }
  function moveTo(ms) { st.handMs = clamp(ms, RV.first, R.asOf); st.by = st.t; st.speed = Math.min(1, Math.abs(st.handMs - (st.lastMs ?? st.handMs)) / (12 * D)); st.lastMs = st.handMs; if (st.view === 'map') st.mapMs = st.handMs; P.scrubTo(st.handMs); wake() }
  const move = (px) => { st.exact = false; moveTo(st.handMs + (st.view === 'map' ? px * MP.DPP * D : (px / HOURPX) * H)) };
  function letGo(hour) { // plays on from here. On the map a day begins in the morning. A hand near a landmark means the landmark, and starts where its water begins to move; a key or a date (st.exact) means that day; hour: that very hour
    let ms = hour || st.handMs; st.moving = false; st.glide = null; st.prev = null;
    if (st.view === 'map' && !hour) {
      const m = !st.exact && landmark(ms), c = RV.cal(ms);
      ms = isNow(ms) ? R.asOf : m ? m.from : RV.msOf(c.y, c.mo, c.d, 7);
    }
    const gap = hole(ms); P.scrubTo(ms); ask('scrubEnd');
    if (gap) sayHole(gap); else { const m = st.view === 'map' && !hour && landmark(ms); UI.say(ms > RV.now ? HUD.nowWord() : where(ms) + (m ? `. ${m.label}` : '')) }
    wake();
  }

  // ---- the map of years ------------------------------------------------------------------------------------------------------------
  const landmark = (ms) => { let best = null, d = 3.2 * D; for (const m of MP.moments) { const e = Math.min(Math.abs(m.ms - ms), Math.abs(m.from - ms)); if (e < d) { d = e; best = m } } return best };
  const isNow = (ms) => ms > RV.now - 1.5 * D && (!st.exact || RV.date(ms) === RV.date(RV.now)); // on the map a hand this near the end means now
  const fixed = () => st.view === 'map' && !R.overview; // no years, nowhere to go
  function askYears() { // the archive did not come with the page, or not yet: ask for as long as the map is open
    if (R.overview || st.view !== 'map') return; UI.say(st.noYears ? 'The years did not load. Trying again.' : 'Loading the years.');
    R.start().then(() => { if (R.overview) { st.noYears = false; if (st.view === 'map') UI.say(HELP) } else { st.noYears = true; clearTimeout(st.again); st.again = setTimeout(askYears, 4000) } wake() });
  }
  const HELP = 'The river of years. Left and right arrows move by a day, up and down by a landmark. Enter shows the day.';
  function openMap(from, atOnce) { // from: the control it was opened with, which gets the focus back. atOnce: a finger is already moving along the years
    if (st.view !== 'river' || st.shift) return; endDemo(); st.msg = null; if (st.moving) letGo(); st.opener = from || 'play'; // (opened with a letter key: then the space bar still plays and pauses)
    const pos = P.position(); st.back = { ms: pos.mode === 'now' ? null : pos.ms, paused: P.state.status === 'paused' }; st.mapMs = pos.ms; st.went = false;
    const show = () => { st.view = 'map'; UI.focus('go'); if (fixed()) askYears(); else UI.say(HELP) };
    if (atOnce) { show(); st.shift = calm() ? null : { t: 0.2 } } else shift(show);
  }
  function enter() { if (st.view !== 'map' || st.shift) return; const g = st.glide; if (g) { moveTo(g.to); land(g); if (g.clue) return } else if (st.moving) letGo(); shift(leave) }
  const leave = () => { st.view = 'river'; UI.focus(st.opener) };
  function closeMap() { // without choosing: what played before plays again
    if (st.view !== 'map' || st.shift) return; const b = st.back; st.moving = false; st.glide = null; st.msg = null; st.prev = null;
    if (st.went) {
      if (b.paused) { P.scrubStart(); P.scrubTo(b.ms ?? R.asOf); P.pause() } else if (b.ms == null) ask('playNow'); else ask('playFrom', b.ms);
      UI.say(b.ms == null ? `${HUD.nowWord()}, ${where(R.asOf, true)}` : where(b.ms)); // (or a screen reader would be left with the last day of the map)
    }
    shift(leave);
  }
  function glideTo(ms, secs, ease, clue) {
    grab(); st.exact = false; const g = { from: st.handMs, to: clamp(ms, RV.first, R.asOf), t0: st.t, secs, ease, clue };
    if (clue && MP.found(clue)) st.msg = { text: NAME[clue.kind], until: st.t + 2.5, glide: g }; // (who was seen there. Before that, no word)
    if (calm()) { moveTo(ms); return land(g) } st.glide = g; wake();
  }
  function land(g) { g.over = true; if (!g.clue) return letGo(); letGo(g.to); shift(leave) } // the end of a glide. From a clue it goes on into the river
  const smoothly = (u) => u * u * (3 - 2 * u), HOP = 0.8 /* seconds */, hopTo = (ms) => { st.glide = null; glideTo(ms, HOP, smoothly) };
  function hop(dir) {
    if (fixed()) return;
    const at = st.glide ? st.glide.to : st.mapMs, list = MP.moments.filter((m) => (dir < 0 ? m.from < at - D : m.from > at + D)), m = dir < 0 ? list[list.length - 1] : list[0];
    hopTo(m ? m.from : dir < 0 ? RV.first : R.asOf);
  }
  const pick = ([y, m, d]) => { st.glide = null; grab(); moveTo(RV.msOf(y, m - 1, d, 7)); st.exact = true; letGo() };

  // ---- the rare visitors. eggs.js has the rules, critters.js the pictures, calls.js the sound; data/eggs.json has the nights with a clue on the map --------
  CRITTERS.who = RV.who;
  const { BEFORE } = RV; // two hours: the river begins this long before a visit, 3.4 s of music until the dog looks up (one hour would leave 0.9)
  const NAME = { siren: 'The Siren', lights: 'Brown Mountain Lights', boojum: 'The Boojum', hellbender: 'Hellbender' };
  const MEET = { siren: 'the Siren', lights: 'the Brown Mountain Lights', boojum: 'the Boojum', hellbender: 'a hellbender' };
  const TOLD = { siren: 'A woman sits on the rocks and sings.', lights: 'Warm lights float above a far ridge.', boojum: 'A tall, hairy man walks along the nearest ridge.', hellbender: 'A giant salamander swims under the canoe.' }; // to a screen reader only
  const visit = (clue) => { st.glide = null; glideTo(clue.ms - BEFORE, HOP, smoothly, clue) };
  // Which nights of the map have been seen, each for itself: kept in this browser. A store that cannot be used, or has something else in it, changes nothing
  const SEEN = 'htb-seen', nameOf = (kind, ms) => `${kind} ${ms}`, nights = new Set(Object.entries(MP.dates || {}).flatMap(([kind, l]) => l.map(([ms]) => nameOf(kind, ms))));
  const kept = () => { try { const l = JSON.parse(localStorage.getItem(SEEN)); return Array.isArray(l) ? l.filter((x) => nights.has(x)) : [] } catch { return [] } };
  const seen = new Set(kept()); MP.found = (clue) => seen.has(nameOf(clue.kind, clue.ms));
  // Who has been met, on any night: each fills its place on the right. The hour it came is kept in this browser, so that a tap leads back to it
  const MET = 'htb-met', keptMet = () => { try { const o = JSON.parse(localStorage.getItem(MET)); return Object.fromEntries(Object.keys(NAME).filter((k) => o && Number.isFinite(o[k])).map((k) => [k, o[k]])) } catch { return {} } };
  st.met = keptMet(); for (const x of seen) { const [kind, ms] = x.split(' '); if (NAME[kind]) st.met[kind] ??= +ms } // (nights seen before there were places)
  const metLabel = (who, i) => (st.met[who] ? `${NAME[who]}, found. Go back to ${RV.date(st.met[who])}` : `Sighting ${i + 1} of 4, not found yet`);
  function met(who) {
    const ms = st.met[who]; if (!ms) return say('Not found yet. Look around in the past.', 4); if (st.shift) return;
    shift(() => { endDemo(); st.party = null; st.moving = false; st.glide = st.drag = st.prev = null; ask('playFrom', ms - BEFORE); say(`${NAME[who]}, ${RV.date(ms)}`, 4) });
  }
  // All four found: once their last visitor has gone she stands up in the canoe and waves her hat (boat.js), by itself once in this browser, and then whenever she is tapped
  const WAVED = 'htb-waved', PLAYED = 4, sham = /^#four$/i.test(location.hash); let waved = false; try { waved = !!localStorage.getItem(WAVED) } catch {} // (PLAYED: after so many seconds it has been seen)
  if (sham) { waved = false; for (const [i, k] of Object.keys(NAME).entries()) st.met[k] ??= [588736800000, 1541556000000, 1264888800000, 1090458000000][i] } // #four, to try it: as if all four had been found. Nothing of that is kept
  const store = (k, v) => { if (!sham) try { localStorage.setItem(k, v) } catch {} }, allMet = () => Object.keys(NAME).every((k) => st.met[k]);
  const free = () => st.view === 'river' && !st.titled && !st.shift && !st.moving && !st.sel && !st.ask && !st.about && !P.state.demo;
  const soon = () => [1, 2, 3, 4].some((k) => { const n = RV.who(st.pos.ms + k * H); return n && n.from > st.pos.ms }); // (someone else is about to come: a night picked on the map)
  function wave() { if (st.party || !allMet() || !free() || !st.playing) return; st.party = { kind: 'four', from: st.pos.ms, a: 0, rang: [], first: !waved }; UI.say('She stands up in the canoe and waves to you.'); wake() }
  function party(dt) { // it goes by its own clock, which stands while the river is paused; whatever else is begun ends it
    const p = st.party, v = CRITTERS.visit;
    if (!p) { if (!waved && allMet() && free() && st.playing && !st.waiting && !st.msg && !P.state.blocked && (!v || (v.stay && v.t > 14)) && !soon()) wave(); return }
    if (!free()) { st.party = null; return } if (!st.playing) return; const was = p.a; p.a += dt;
    if (p.first && was < 1.5 && p.a >= 1.5) say('You found all four!', 5.5);
    if (!waved && p.a > PLAYED) { waved = true; store(WAVED, '1') }
    if (p.a > (calm() ? 6.4 : BOAT.PARTY)) { st.party = null; UI.say('She sits down again.') }
  }
  CRITTERS.onSeen = (v) => {
    UI.say(TOLD[v.kind]); if (!st.met[v.kind]) { st.fresh = { who: v.kind, t: st.t }; st.msg = { text: `You found ${MEET[v.kind]}!`, until: st.t + 5 }; st.met = { ...keptMet(), ...st.met, [v.kind]: v.from }; store(MET, JSON.stringify(st.met)); wake() }
    const night = ((MP.dates || {})[v.kind] || []).find(([ms, hours]) => ms < v.to && v.from < ms + hours * H); if (!night) return; // (most nights have no clue)
    seen.add(nameOf(v.kind, night[0])); store(SEEN, JSON.stringify([...new Set([...kept(), ...seen])])); // (another tab may have seen others)
  };
  // To try one: with #siren, #lights and so on after the page's address (or ?egg=siren) the first tap starts a little before one of its nights, not now
  const TRY = { __proto__: null, siren: 588736800000, lights: 1541556000000, boojum: 1264888800000, 'boojum-fog': 662421600000, hellbender: 1090458000000, 'hellbender-day': 1031922000000 }; // Aug 27, 1988; Nov 6, 2018; Jan 30, 2010; Dec 28, 1990; Jul 21, 2004; Sep 13, 2002
  const wanted = () => { const from = TRY[location.hash.slice(1).toLowerCase()] || TRY[(args.get('egg') || '').toLowerCase()]; return from && from - BEFORE };

  // ---- a meter's demo --------------------------------------------------------------------------------------------------------------------
  function demo(id) {
    if (st.sel === id) return endDemo();
    st.sel = st.ask = id; st.everAsked = true; st.msg = null; st.selUntil = st.t + 8; const M = HUD.METERS.find((m) => m.id === id);
    UI.say(`${M.name}. ${HTB_ENGINE.metrics[id].line} ${HUD.worth(M, st)}`); wake();
  }
  function endDemo() { if (st.sel) { st.sel = null; st.ask = null; P.demo(); wake() } }

  const about = () => { st.about = !st.about; UI.focus(st.about ? 'about-close' : 'about'); wake() };
  const hush = () => { if (!/paused|idle/.test(P.state.status)) toggle() }; // on the way to a page with sound of its own
  const PET = 'htb-pet'; try { st.pet = localStorage.getItem(PET) === 'cat' ? 'cat' : 'dog' } catch {} // who sits in the bow: kept in this browser
  const pet = () => { st.pet = st.pet === 'cat' ? 'dog' : 'cat'; store(PET, st.pet); UI.say(`The ${st.pet} is in the canoe.`); wake() };
  const act = { start, toggle, now, hush, openMap, closeMap, enter, hop, pick, demo, landmark, isNow, about, pet, met, metLabel, wave, allMet, get calm() { return calm() } };

  // the screen breaks into big pixels and comes back somewhere else
  function shift(mid) { if (calm()) mid(); else st.shift = { t: 0, mid }; wake() }
  function mosaic(n) {
    if (n < 2) return; const B = PX.buf, W = PX.W, HH = PX.H;
    for (let y = 0; y < HH; y += n) for (let x = 0; x < W; x += n) {
      const c = B[Math.min(HH - 1, y + (n >> 1)) * W + Math.min(W - 1, x + (n >> 1))];
      for (let j = y; j < Math.min(HH, y + n); j++) B.fill(c, j * W + x, j * W + Math.min(W, x + n));
    }
  }

  // ---- fingers, wheel, keys ------------------------------------------------------------------------------------------------------------------
  const artX = (e) => e.clientX / PX.unit, artY = (e) => e.clientY / PX.unit;
  const inStrip = (x, y) => { const s = st.strip; return st.view === 'map' && s && y >= s[1] && y < s[1] + s[3] && x >= s[0] - 5 && x < s[0] + s[2] + 5 };
  const along = (x, x0, w) => { st.exact = false; moveTo(RV.first + clamp((x - x0) / (w - 1), 0, 1) * (R.asOf - RV.first)) }, stripTo = (x) => along(x, st.strip[0], st.strip[2]);
  const TIP = 22; // real pixels: a fingertip
  let led = null; // the last tap on the map that led somewhere: { x, y, t }. A second one on that spot before it is there is a double tap, and changes nothing
  const near = (x, y, o) => Math.hypot(x - o.x, y - o.y) * PX.unit < TIP;
  function press(e) {
    if (st.drag || st.shift || st.view === 'title' || e.button || fixed() || (e.target === canvas && e.clientY > innerHeight - insets.b)) return; // (the lowest edge belongs to the phone)
    const x = artX(e), y = artY(e), on = st.glide, again = !!led && st.t - led.t < HOP && near(x, y, led), little = !again && e.target.dataset.id === 'place' && R.overview && st.little; // little: the strip of the years in the river view
    if (!again) st.glide = led = null;
    st.drag = { id: e.pointerId, little, again, bare: e.target === canvas, y, x, x0: x, t: e.timeStamp, t0: e.timeStamp, v: 0, strip: !again && inStrip(x, y), going: st.moving, on, mapMs: st.mapMs, went: st.went }; if (st.drag.strip) { grab(); hold(e); stripTo(x) } wake();
  }
  const hold = (e) => { if (/^(date|her)$/.test(doc.activeElement.dataset.id)) doc.activeElement.blur(); try { canvas.setPointerCapture(e.pointerId) } catch {} };
  canvas.addEventListener('pointerdown', press);
  // the date and the canoe lie in the middle of the map, where a thumb begins, and the little strip looks made for dragging: a drag may
  // start on them, and is then no press
  $('#ui').addEventListener('pointerdown', (e) => { if (/^(date|canoe|place|her)$/.test(e.target.dataset.id)) press(e) });
  $('#ui').addEventListener('click', (e) => {
    const id = e.target.dataset.id, x = artX(e), y = artY(e), stop = () => { e.stopPropagation(); e.preventDefault() };
    if (st.t - st.dragged < 0.35 && /^(date|canoe|place|her)$/.test(id)) stop();
    else if (id === 'canoe' && e.detail && !st.shift && (Math.abs(x - MP.at[0]) > 7 || Math.abs(y - MP.at[1]) > 4)) { const clue = MP.clueAt(x, y, 0); if (clue) { stop(); led = { x, y, t: st.t }; visit(clue) } } // the canoe's place is larger than the canoe, and a clue may lie beside it
  }, true);
  const sideways = (e, d) => { const x = Math.abs(artX(e) - d.x0), y = Math.abs(artY(e) - d.y); return x >= 3 && (x > y || (x >= 8 && 2 * x > y)) }; // (up from the bottom is the way out of the app, and never quite straight. A thumb's arc is flatter)
  addEventListener('pointermove', (e) => {
    const d = st.drag; if (!d || e.pointerId !== d.id) return; let x = artX(e); if (d.strip) return stripTo(x);
    if (d.again) { if (st.shift || Math.abs(x - d.x0) < 3) return; d.again = false; st.glide = led = null } // (the second tap was the beginning of a drag)
    if (d.little) { // it opens the map and goes on along the same strip
      if (st.view === 'river' && sideways(e, d)) { hold(e); openMap('place', true); grab() }
      return st.view === 'map' ? along(x, ...d.little) : undefined;
    }
    if (st.view === 'map') { const far = REACH + 0.3 * Math.max(0, e.timeStamp - d.t0 - 200); x = d.x0 + clamp(x - d.x0, -far, far) } // (a whip across a wide window is a fling too)
    if (!st.moving) { if (!sideways(e, d)) return; grab(); hold(e); d.x = d.x0 + 3 * Math.sign(x - d.x0) }
    const dx = x - d.x, dt = Math.max(1, e.timeStamp - d.t) / 1000; d.v = lerp(d.v, dx / dt, 0.4); d.x = x; d.t = e.timeStamp; move(-dx);
  });
  function drop(e) {
    const d = st.drag; if (!d || e.pointerId !== d.id) return; st.drag = null; if (st.moving || d.again) st.dragged = st.t; wake(); if (d.again) return;
    if (!st.moving) {
      if (st.view === 'river') { if (st.sel && d.bare) endDemo(); else if (d.bare) st.names = st.names > st.t ? 0 : st.t + 6 } // a tap: the names of the ridges; on the map a flag, or a clue
      else if (d.bare && Math.abs(artY(e) - d.y) * PX.unit < TIP) { const { flag, clue } = MP.tapped(d.x, d.y, TIP / PX.unit); if (clue || flag) led = { x: d.x, y: d.y, t: st.t }; if (clue) visit(clue); else if (flag) hopTo(flag.from) } // (a swipe up or down is no tap)
      return;
    }
    const run = d.strip || d.little || st.view !== 'map' || e.timeStamp - d.t > 80 ? 0 : -d.v * 0.28, most = Math.min(FLING, Math.max(0, REACH - Math.abs(d.x - d.x0)));
    if (Math.abs(run) > 6 && !calm()) glideTo(st.handMs + clamp(run, -most, most) * MP.DPP * D, 0.7, (u) => 1 - (1 - u) ** 3); else letGo();
  }
  // The phone took the finger for itself: the way home, the next app, a call. That is no tap and no letting go: all is as it was before
  function undo(d) {
    if (d.going) { if (!d.on) return letGo(); moveTo(d.on.to); return land(d.on) } // (it was on its way somewhere already)
    st.moving = false; st.glide = null; st.prev = null; st.mapMs = d.mapMs; st.went = d.went; ask('scrubCancel'); if (d.little && st.view === 'map') { st.shift = null; leave() }
  }
  function taken(e) { const d = st.drag; if (!d || e.pointerId !== d.id) return; st.drag = null; if (st.moving && !d.again) undo(d); wake() }
  addEventListener('pointerup', drop); addEventListener('pointercancel', taken);
  const atEnd = (dir) => dir > 0 && !st.moving && P.state.status === 'playing' && P.position().mode === 'now'; // nothing lies beyond now: let it play
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) return; // that is the page being enlarged, by wheel or by pinch
    if (st.view === 'title' || st.about || st.shift || st.drag || fixed()) return; const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (!d || atEnd(d)) return;
    st.glide = null; grab(); move(clamp((d * (e.deltaMode ? 20 : 1) * 0.7) / PX.unit, -40, 40));
  }, { passive: true });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key, on = doc.activeElement, onButton = on && on.dataset.id;
    if (st.view === 'title') { if (/^(Enter| |Arrow.*)$/.test(k)) { e.preventDefault(); start() } return }
    if (k === 'Escape') { if (st.about) act.about(); else if (st.view === 'map') closeMap(); else endDemo(); return }
    if (on && on.tagName === 'INPUT') return;
    if (k === ' ' && (!onButton || onButton === 'play')) { e.preventDefault(); return toggle() }
    if (st.about) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -365, PageDown: 365 }[k];
    if (step && !st.shift) { // held down, it gathers speed
      e.preventDefault(); if (fixed() || atEnd(step)) return; st.glide = null; grab(); st.exact = true; st.keys = e.repeat ? st.keys + 1 : 1; const more = e.shiftKey ? 24 : 1 + Math.min(st.keys >> 2, 9);
      return moveTo(st.handMs + step * (st.view === 'map' ? D * (Math.abs(step) > 1 ? 1 : more) : H * (Math.abs(step) > 1 ? 24 / 365 : more)));
    }
    if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); if (st.view === 'map') hop(k === 'ArrowUp' ? -1 : 1); else if (k === 'ArrowUp') openMap(); return }
    if (k === 'Enter' && !onButton && st.view === 'map') return enter();
    if (/^[pm]$/i.test(k)) return st.view === 'map' ? closeMap() : openMap();
    if (/^n$/i.test(k)) return now(); if (k === '?') return act.about();
    if (st.view === 'river' && k >= '1' && k <= '6') demo(HUD.METERS[k - 1].id);
  });
  addEventListener('keyup', () => { st.keys = 0 });

  // ---- one frame ---------------------------------------------------------------------------------------------------------------------------------
  const insets = { t: 0, r: 0, b: 0, l: 0 };
  function notch() { const s = getComputedStyle($('#safe')); insets.t = parseFloat(s.paddingTop) || 0; insets.r = parseFloat(s.paddingRight) || 0; insets.b = parseFloat(s.paddingBottom) || 0; insets.l = parseFloat(s.paddingLeft) || 0 }
  function step(dt) { // what moves by itself: a glide, the end of a turn of the wheel, words that have had their time, a demo that is over
    const t = st.t, s = P.state;
    if (st.glide) { const g = st.glide, u = clamp((t - g.t0) / g.secs, 0, 1); moveTo(lerp(g.from, g.to, g.ease(u))); if (u >= 1) land(g) }
    else if (st.moving && !st.drag && !st.keys && t - st.by > 0.3) letGo();
    if (!st.moving) { st.lastMs = null; st.speed = (st.speed || 0) * Math.exp(-dt / 0.15) }
    st.playing = !['idle', 'paused'].includes(s.status); st.waiting = s.loading || s.status === 'loading';
    if (st.ask && P.demo(st.ask)) { st.ask = null; st.selUntil = Infinity } // (as soon as there is a river to come back to)
    if (st.sel && !st.ask && !s.demo) st.sel = null; else if (st.sel && t > st.selUntil) st.sel = st.ask = null;
    if (st.msg && (t > st.msg.until || (st.msg.glide && st.msg.glide !== st.glide && !st.msg.glide.over))) st.msg = null; // (a glide broken off takes its words with it)
    if (st.hints.length && t > st.hints[0][0] && st.view === 'river' && !st.shift && !st.sel && !st.msg && !st.moving && !st.about && !CRITTERS.visit && !st.party) { const [, text, due] = st.hints.shift(); if (due()) say(text, 6) }
    if (s.blocked && !st.msg) say(`${touch ? 'Tap' : 'Click'} anywhere for sound.`);
    party(dt);
    if (st.shift) { const x = st.shift; x.t += dt; if (x.mid && x.t >= 0.2) { x.mid(); x.mid = null } if (x.t >= 0.4) st.shift = null }
  }
  function place() { // where the player is, and what the river was doing then
    const pos = P.position(), was = st.prev; st.pos = pos; st.voice = RV.listen(pos);
    if (was && !st.moving && !st.waiting && !P.state.demo && st.playing) { // the river went on by itself
      if (was.mode === 'past' && pos.mode === 'now') say(HUD.nowWord(pos.ms) === 'now' ? 'Back to now.' : 'Back to the latest reading.', 4);
      else if (pos.mode === 'past' && pos.ms - was.ms > 1.5 * D) { const h = hole((was.ms + pos.ms) / 2); if (h) sayHole(h) }
    }
    st.prev = st.moving || st.waiting ? null : { ms: pos.ms, mode: pos.mode };
    if (!(st.moving && st.view === 'map')) RV.near(pos.ms);
    st.read = RV.read(pos.ms, pos); if (pos.score && !pos.score.demo) st.mean = pos.score.tempC;
  }
  let soft = null; // the readings glide from one hour to the next, unless we have jumped
  function smooth(r, dt) {
    const jump = !soft || Math.abs(r.ms - soft.ms) > 6 * H || r.demo, k = jump ? 1 : 1 - Math.exp(-dt / 0.35), to = (a, b) => (b == null || a == null ? b : a + (b - a) * k);
    const s = Object.assign({}, r), o = soft || r; for (const f of ['trend', 'rain', 'tu', 'do', 'temp', 'cloud', 'shower', 'ground']) s[f] = to(o[f], r[f]);
    s.q = {}; s.x = {}; for (const g of RV.KEYS) { s.q[g] = to(o.q[g], r.q[g]); s.x[g] = to(o.x[g], r.x[g]) }
    s.lift = r.lift.map((x, i) => (r.demo ? x : o.lift[i] * Math.exp(-dt / 0.35))); for (const f of ['rain', 'shower']) if (s[f] < 0.004 && r[f] === 0) s[f] = 0; // (a hundredth of an inch must be able to rise from nothing)
    return (soft = s);
  }
  function drawRiver(L, r, dt) {
    const { pos, voice, t } = st, c = RV.cal(pos.ms), T = calm() ? +(st.view === 'title') : sstep(0, 1, st.titled), hour = c.h + c.mi / 60 + ((pos.ms / 9e5) % 1) / 4, title = st.view === 'title', rests = pos.mode === 'now' && !r.demo && pos.bar % 4 === 3;
    const top = T > 0 ? Math.round(lerp(L.top, Math.max(L.H * (L.wide ? 0.37 : 0.31), st.word ? st.word[1] + st.word[3] - 2 : 0), T)) : L.top; // under the big letters
    CRITTERS.draw({ // VS.draw, and into its picture a rare visitor, if there is one (critters.js)
      top, left: L.l - 4, floor: L.floor, canoeX: Math.round(lerp(L.canoeX, L.wide ? Math.min(Math.max(L.W * 0.76, L.W / 2 + 98), L.W - 30) : L.W * 0.5, T)), canoeY: L.canoeY, wide: L.wide,
      keep: title ? st.word : [L.l - 2, L.t - 2, 63, 34], quiet: title ? st.quiet : null, titled: T, lampX: L.wide ? 0.82 : 0.8, lampY: st.word ? st.word[1] + Math.round(st.word[3] * 0.1) : 0,
      ms: pos.ms, nowMs: RV.now, hour, doy: c.doy, year: c.y, utc: c.off, rel: RV.rel, ver: RV.ver, lift: r.lift, level: r.x.A || 1, tu: r.tu, do: r.do, rain: r.shower, cloud: r.cloud, sky: r.sky, snow: r.snow, ground: r.ground,
      env: voice.env, drum: voice.drum, loud: voice.loud, wave: voice.wave, midi: voice.midi, stroke: st.party ? null : st.moving || st.waiting ? t * 1.6 : st.playing && !rests ? pos.cycle * 2 : null,
      t, dt, motion: !calm(), still: calm() || !(st.playing || title || st.moving), tags: !!st.sel || st.names > t, mode: pos.mode, beat: (pos.bar || 0) + (pos.frac || 0), busy: st.moving || st.waiting || !!P.state.demo, pet: st.pet, party: st.party ? st.party.a : null,
    });
  }
  function drawMap(L) {
    const x = MP.xOf(st.mapMs), W = L.W; MP.layout(PX.H, L.t + (L.wide ? 20 : 34), L.my - 4);
    const cx = clamp(W * 0.8 - (MP.xOf(RV.now) - x), W * 0.5, W * 0.8) - clamp(W * 0.3 - (x - MP.xOf(RV.first)), 0, W * 0.3); // mid-screen, except near either end of the record
    const back = st.glide ? st.glide.to < st.glide.from : st.drag ? st.drag.v > 0 : false;
    MP.draw({ ms: st.mapMs, cx, t: calm() ? 0 : st.t, wake: Math.min(1, st.speed * 1.4), dir: back ? -1 : 1, sign: st.signAt });
  }
  const tall = $('#tall'); // 100svh: coming back from another tab, Safari on an iPhone may report an innerHeight that reaches under its bar
  function frame(dt) {
    PX.size(innerWidth, Math.min(innerHeight, tall.offsetHeight || innerHeight)); st.t += dt; UI.begin(); step(dt); place();
    if (st.view === 'map' && !st.moving) st.mapMs += (st.pos.ms - st.mapMs) * (calm() ? 1 : 1 - Math.exp(-dt / 0.12)); // the canoe rides along
    if (st.view !== 'title') st.titled = Math.max(0, st.titled - dt / 1.6);
    const L = HUD.layout(insets), r = smooth(RV.demo(st.pos, st.read), dt); st.names = st.names > st.t ? st.names : 0; st.L = L;
    if (st.view === 'map') drawMap(L); else drawRiver(L, r, dt);
    const s = P.state; CALLS.frame({ visit: CRITTERS.visit && !CRITTERS.visit.stay ? CRITTERS.visit : st.party || CRITTERS.visit, /* (she never talks over a visitor who comes and goes) */ pos: st.pos, playing: st.playing && !st.moving && !st.waiting && !s.demo && !s.blocked && !s.interrupted, view: st.view, light: HTB_ENGINE.light });
    if (st.shift) { const u = st.shift.t / 0.2; mosaic(1 + Math.round(15 * Math.max(0, u < 1 ? u : 2 - u) ** 1.4)) }
    st.named = !st.party && ((st.names > 0 && !st.titled) || (!!st.sel && !!r.demo)); // the gauges' names stand on their ridges at first, when asked, and through a demo
    if (st.view === 'title') HUD.title(L, st, r, act); else if (st.view === 'map') HUD.map(L, st, act); else HUD.river(L, st, r, act);
    if (st.about) HUD.about(L, st, act);
    PX.flush(); UI.end(); tint();
  }
  // the browser's own bar takes the colour of the sky it meets
  let tinted = '', tintAt = 0, tintOf;
  function tint() {
    if (st.t < tintAt && st.about === tintOf) return; tintAt = st.t + 0.5; tintOf = st.about; let c = st.view === 'map' ? VS.skyAtHour(13)[0] : fromLab(VS.pal.top); if (st.about) c = PX.mix(c, HUD.VEIL, 0.5); const s = `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`;
    if (s === tinted) return; tinted = s; doc.documentElement.style.backgroundColor = doc.body.style.backgroundColor = s; $('meta[name=theme-color]').content = s;
  }

  // ---- the loop. A hand on the river gets every frame; the picture alone runs at its own 15 a second; a paused one is not drawn at all ----------
  const FPS = touch || Math.min(screen.width, screen.height) < 820 ? 30 : 60, stat = { ms: 0, fps: 0, n: 0, t0: 0 };
  let last = 0, rested = 0, asleep = false;
  function wake() { rested = 0; if (asleep) { asleep = false; last = performance.now() - 40; requestAnimationFrame(tick) } }
  function tick(n) {
    const hand = st.moving || st.drag || st.shift || UI.held() || (st.view === 'river' && st.titled > 0);
    if (n - last >= 1000 / (hand ? FPS : VS.FPS) - 4) {
      const dt = Math.min(0.1, (n - last) / 1000), t0 = performance.now(); last = n; try { frame(dt) } catch (e) { console.error(e) }
      stat.ms += (performance.now() - t0 - stat.ms) * 0.05; stat.n++; if (n - stat.t0 > 1000) { stat.fps = (1000 * stat.n) / (n - stat.t0); stat.n = 0; stat.t0 = n }
      const busy = st.playing || hand || st.msg || st.names || st.sel || (st.view === 'title' && st.t < 120 && !calm()); rested = busy ? 0 : rested + dt; // (a title nobody touches rests after two minutes)
      if (rested > 0.8) { asleep = true; return }
    }
    requestAnimationFrame(tick);
  }

  // ---- begin ---------------------------------------------------------------------------------------------------------------------------------------------
  PX.attach(canvas); notch(); UI.onTouch = wake; P.onChange(told); R.on('now', wake); R.on('weather', wake); R.on('archive', () => { MP.find().then(wake, () => {}); wake() });
  const fit = () => { notch(); st.tags = null; wake() }; addEventListener('resize', fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe($('#safe'), { box: 'border-box' }); // (from a Home Screen an iPhone may tell the size of its edges late, and of that alone there is no event)
  for (const e of ['visibilitychange', 'focusin', 'focusout']) doc.addEventListener(e, wake);
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) return; const g = st.glide, d = st.drag; st.drag = null; if (!st.moving) return; if (g) { moveTo(g.to); land(g) } else if (d) undo(d); else letGo() }); // no frame would come to end the move
  if (args.has('htbdebug')) window.HTB = { st, act, stat, start, toggle, goPast: P.playFrom, get asleep() { return asleep } };
  requestAnimationFrame(tick);
  setTimeout(() => P.prepare().catch((e) => console.warn('[hear the Broad] the sound is not ready:', e.message)), 60); // behind the title, so that the first tap only opens the door
})();

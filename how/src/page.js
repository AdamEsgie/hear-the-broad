// PAGE: ties the buttons to the examples and the examples to the figures. Nothing moves unless something is playing.
(() => {
  'use strict';
  const X = HOW_EXAMPLES.X, week = HOW_WEEK, SND = HOW_SOUND, FIG = HOW_FIGURES, $$ = (q) => [...document.querySelectorAll(q)];

  // ---- the examples: the real engine on the same week, one thing changed (examples.js). An id is figure.version ------------------------------
  const cut = (x) => () => HOW_EXAMPLES.cutOut(HTB_ENGINE.pastPiece(x.make(week)), x), add = (id, x) => SND.define(id, x.bars, cut(x));
  const TUNE_ALONE = X.tune.only; // [scales] plays the tune by itself: with the band, cold and hot water would change the instruments too
  SND.define('tune.raw', 4, () => HOW_EXAMPLES.rawPattern(week, window.HB_FTYPE));
  add('tune.tune', X.tune); add('tune.chords', X.chords); add('tune.band', X.band);
  for (const h of HOW_DATA.heights) add('band.' + h.n, X.height.at(h.n));
  add('chords.rise', X.rise); add('chords.fall', X.fall);
  for (const s of HOW_DATA.scales) add('scales.' + s.mode, Object.assign(X.scale.at(s.c), { only: TUNE_ALONE }));
  for (const k of ['rain', 'mud', 'oxygen']) HOW_DATA.tone[k].forEach((d, i) => add(`tone.${k}.${i}`, X[k].at(k === 'oxygen' ? ['low', 'high'][i] : d.v)));
  for (const c of HOW_DATA.clock) add('clock.' + c.hour, { make: (w) => w, from: HOW_EXAMPLES.H0 + c.hour, bars: 4 });
  add('clock.day', { make: (w) => w, from: HOW_EXAMPLES.H0, bars: 24 });

  // ---- the buttons -------------------------------------------------------------------------------------------------------------------------------
  FIG.mount();
  const buttons = $$('[data-play]'), WORDS = HOW_WORDS; let asked = null; // asked: the figure of the last tap, where a message belongs
  for (const b of buttons) {
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => { const id = b.dataset.play; asked = b.closest('figure'); if (SND.state.id === id) SND.stop(); else SND.play(id) });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && SND.state.id) SND.stop() });

  let raf = 0;
  function frame() { raf = 0; const p = SND.position(); FIG.live(p); if (SND.state.status !== 'idle') raf = requestAnimationFrame(frame) }
  SND.onChange((s) => {
    for (const b of buttons) { const on = b.dataset.play === s.id; b.classList.toggle('on', on && s.status === 'playing'); b.classList.toggle('wait', on && s.status === 'loading'); b.setAttribute('aria-pressed', String(on)) }
    if (s.id) { const [f, v] = s.id.split('.'); FIG.show(f, v); for (const b of buttons) if (b.dataset.play.startsWith(f + '.') && b.classList.contains('key')) b.classList.toggle('shown', b.dataset.play === s.id && f === 'tune') }
    if (s.status === 'idle') FIG.live(null); else if (!raf) raf = requestAnimationFrame(frame);
    const say = s.error && WORDS.errors[s.error]; // a failed start says so at the top of the page and next to the button that was pressed
    for (const p of $$('.say')) { const here = say && (p.closest('figure') === asked || (p.id === 'say-top' && s.error === 'library')); p.hidden = !here; p.textContent = here ? say : '' }
  });

  // ---- ready before the first tap. Then each figure's sounds are worked out as it comes near, one at a time, never while something plays ------------
  const queue = []; let busy = false;
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 80);
  function next() { if (busy || !queue.length) return; busy = true; idle(() => { busy = false; if (SND.state.status === 'idle') { const id = queue.shift(); if (id) try { SND.warm(id) } catch (e) { console.warn(String(e)) } } setTimeout(next, SND.state.status === 'idle' ? 30 : 1000) }) }
  const near = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { near.unobserve(e.target); for (const b of e.target.querySelectorAll('[data-play]')) queue.push(b.dataset.play); next() } }, { rootMargin: '400px' });
  const start = () => SND.prepare().then(() => { SND.rooms('tune.band'); for (const f of $$('figure')) near.observe(f) }, () => {});
  if (document.readyState === 'complete') setTimeout(start, 200); else addEventListener('load', () => setTimeout(start, 200));
})();

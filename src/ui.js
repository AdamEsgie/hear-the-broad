// ===================================================================================================================
// UI: the picture is one canvas, so every control you see in it gets a real, see-through <button> laid over it. The keyboard, a
// screen reader and a thumb all press the same thing. The HUD calls hit() for each control it draws, every frame.
//   UI.begin()                                     start of a frame
//   UI.hit(id, x, y, w, h, label, act, more)       -> is it held down?   more: { on (aria-pressed), href, date: { min, max, value },
//                                                  text: [...] (words to be read out, no control), mute: only a finger needs it }
//   UI.dialog(label)                               this frame's controls are a box of their own, with this name
//   UI.focus(id)                                   the focus goes there as soon as it is on the screen
//   UI.focused(id)                                 -> draw the focus mark?      UI.held() -> is anything held down?
//   UI.end()                                       end of a frame: the buttons follow
//   UI.say(text)                                   told to screen readers, politely, once
// ===================================================================================================================
const UI = (() => {
  'use strict';
  const doc = document, root = doc.querySelector('#ui'), live = doc.querySelector('#live'), pool = new Map();
  let hits = [], sig = '', pressed = null, focus = null, wish = null, keyed = false, box = null; // keyed: the keyboard was used last
  const U = { onTouch: () => {}, say: (t) => { if (live.textContent !== t) live.textContent = t }, held: () => pressed !== null };
  for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, () => { if (pressed !== null) { pressed = null; U.onTouch() } });
  addEventListener('keydown', () => { keyed = true }, true); addEventListener('pointerdown', () => { keyed = false }, true);
  // A picker gives a whole date at once. Typed, every part of it is a change: then wait for the end, and show the field meanwhile
  function dated(e) {
    let wait = 0, had = '';
    const go = () => { clearTimeout(wait); if (e.value && e.value !== had && e.value >= e.min && e.value <= e.max) { had = e.value; e._act(e.value.split('-').map(Number)) } e.classList.remove('typing') };
    e.addEventListener('focus', () => { had = '' }); e.addEventListener('blur', () => { if (e.classList.contains('typing')) go() });
    e.addEventListener('click', () => { try { e.showPicker() } catch {} }); // (a phone opens its own by itself)
    e.addEventListener('keydown', (k) => {
      if (k.key === 'Escape' && e.classList.contains('typing')) { clearTimeout(wait); e.classList.remove('typing'); e.value = e._now; k.stopPropagation() } // as it was, and the map stays
      else if (k.key === 'Enter') go(); else if (/^(\d|Arrow.*|Backspace)$/.test(k.key)) e.classList.add('typing');
    });
    e.addEventListener('change', () => { if (e.classList.contains('typing')) { clearTimeout(wait); wait = setTimeout(go, 1500) } else go() });
  }
  function make(b) {
    const e = doc.createElement(b.text ? 'div' : b.href ? 'a' : b.date ? 'input' : 'button'); e.dataset.id = b.id;
    if (b.text) { e.append(...b.text.map((t) => Object.assign(doc.createElement('p'), { textContent: t }))); return e }
    if (b.href) Object.assign(e, { href: b.href, target: '_blank', rel: 'noopener' }); else e.type = b.date ? 'date' : 'button';
    if (b.mute) { e.tabIndex = -1; e.setAttribute('aria-hidden', 'true') }
    if (b.date) dated(e); else e.addEventListener('click', () => e._act && e._act());
    e.addEventListener('pointerdown', () => { pressed = b.id; U.onTouch() });
    return e;
  }
  U.begin = () => { hits = []; box = null; const a = doc.activeElement; focus = keyed && a && a.dataset.id ? a.dataset.id : null };
  U.hit = (id, x, y, w, h, label, act, more) => { hits.push({ id, x, y, w, h, label, act, ...more }); return pressed === id };
  U.dialog = (label) => { box = label; hits = [] }; // what was drawn before lies under it
  U.focus = (id) => { wish = id };
  U.focused = (id) => focus === id;
  function follow() { // make, move, name and drop the buttons
    const u = PX.unit, now = u + (box || '') + hits.map((b) => [b.id, b.x, b.y, b.w, b.h, b.label, b.on, b.date && b.date.value].join()).join('|');
    if (now === sig) return false; sig = now;
    const ids = new Set(hits.map((b) => b.id)); let lost = false, before = null;
    if (box) { root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true') } else { root.removeAttribute('role'); root.removeAttribute('aria-modal') } root.setAttribute('aria-label', box || 'Controls');
    for (const [id, e] of pool) if (!ids.has(id)) { lost = lost || doc.activeElement === e; e.remove(); pool.delete(id) }
    for (const b of hits) {
      let e = pool.get(b.id); if (!e) { e = make(b); e._act = b.act; pool.set(b.id, e) }
      e.style.cssText = `left:${b.x * u}px;top:${b.y * u}px;width:${b.w * u}px;height:${b.h * u}px`;
      if (!b.text && e.getAttribute('aria-label') !== b.label) e.setAttribute('aria-label', b.label);
      if (b.on !== undefined) e.setAttribute('aria-pressed', b.on);
      if (b.date) { e.min = b.date.min; e.max = b.date.max; e._now = b.date.value; if (doc.activeElement !== e) e.value = e._now }
      const next = before ? before.nextSibling : root.firstChild; if (next !== e) root.insertBefore(e, next); // the order of drawing is the order of Tab
      before = e;
    }
    return lost;
  }
  U.end = () => {
    for (const b of hits) { const e = pool.get(b.id); if (e) e._act = b.act }
    const lost = follow(), to = pool.get(wish) || (lost && pool.get('play')); if (pool.has(wish)) wish = null;
    if (to) to.focus({ preventScroll: true });
  };
  return U;
})();

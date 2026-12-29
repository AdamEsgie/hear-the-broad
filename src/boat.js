// ===================================================================================================================
// BOAT: the canoe, a woman paddling in the stern and her dog, or her cat, in the bow. 48 pixels long: a quarter of a phone's width.
//   BOAT.draw(b)   b: { x, y: the waterline under the middle of the hull, pal: letters -> packed colours (BOAT.palette),
//                       stroke: null at rest, else 0..1 through one paddle stroke, look: 'ahead' | 'up' | 'fish' | 'back',
//                       pet: 'dog' | 'cat', t: seconds, for the cat's own small moves (null: it lies still), wag, blink, ears: booleans, for the dog, lamp: is the lantern lit, hood: is it raining, wool: is it a day for a wool hat,
//                       frost: 0..1, how much snow lies on the canoe,
//                       party: null, or how many seconds ago she began to get up and wave (BOAT.PARTY long), still: true, only the one pose with the hat in the air }
//   BOAT.look(party)      where the dog or the cat looks meanwhile   BOAT.bob(party)  how far the canoe sinks or rises, pixels
//   BOAT.palette(light)   light: { P, day, cloud, lamp }  -> pal, already lit by the hour and, at night, by the lantern
//   BOAT.fish(x, y, a, c)  a leaping fish at angle a (-1 going up, 0 over the top, 1 going down)
// ===================================================================================================================
const BOAT = (() => {
  'use strict';
  const { clamp, lerp, lab, mixLab, fromLab, BAYER } = PX;

  // the hull, row 0 is the top of the stems. The waterline is under the last row
  const HULL = [
    'KK............................................KK',
    'CKK..........................................KKC',
    'CCKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKCC',
    '.CccccccccccccccccccccccccccccccccccccccccccccC.',
    '.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC.',
    '..DCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCD..',
    '....DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD....',
  ];
  const HAT = ['....hhh.....', '...hhhhh....', '...HHHHH....', '.hhhhhhhhhh.'];
  const HOOD = ['............', '...jjjjj....', '..jjjjjjj...', '..jjjjjjjj..'],
    HOODFACE = ['..jjqssks...', '..jjqssss...', '...jqsS.....'];
  const WOOL = ['....ww......', '...Mmmmm....', '..MMmmmmm...', '..wwwwwww...']; // a knitted hat with a bobble
  const FACE = ['...qssks....', '..uqssss....', '..uq.sS.....'];
  const HAIR = [['uqq.', 'uqq.', 'qqq.', 'qqQ.', '.qQ.', '.Q..'], ['.uqq', '.uqq', 'uqq.', 'qqQ.', 'qQ..', 'Q...']]; // it swings as she leans into a stroke
  const LOCK = ['uq.', 'uqq', 'uqq', 'qqQ', 'qQ.', '.Q.']; // what falls out of the hood in the rain
  const COAT = ['....jjjj....', '...jjjjjj...', '..Jjjjjjj...', '..Jjjjjjj...', '..JJjjjj....', '..JJjjjj....', '...JJjjj....',
    '..JJjjjjj...', '..pppppppp..', '..pppppppppp'];
  // one stroke: where the front hand is, the paddle's grip and its blade [hand x,y, grip x,y, blade x,y]. Rows from the hat down
  const STROKES = [[13, 8, 10, 1, 19, 20], [13, 9, 9, 2, 17, 22], [12, 10, 9, 3, 14, 23], [11, 10, 10, 3, 10, 23], [10, 10, 12, 3, 6, 21],
    [11, 9, 13, 2, 5, 19], [13, 8, 13, 1, 11, 18], [13, 8, 11, 1, 17, 18]];
  const REST = [9, 10, 13, 8, -6, 20]; // the paddle trails behind, as a rudder

  // the dog, sitting. The head is a sprite of its own, so it can turn
  const BODY = ['...aawww....', '..aawwwww...', '..aawwwww...', '.aaawwwww...', '.aawwwwww...', '.aawwwwww...', '..wwwwwww...'];
  const HEADS = {
    ahead: ['..ee......', '..eewwww..', '.eeewkwwwn', '..eewwwww.', '...rrrr...'],
    ears: ['.ee.e.....', '..eewwww..', '..eewkwwwn', '...wwwwww.', '...rrrr...'],
    up: ['..e....wn.', '.eeewkwww.', '.eeewwww..', '..eewww...', '...rrrr...'],
    fish: ['..........', '..eewww...', '..eewwww..', '.eeewwkww.', '...rrrwwn.'],
    back: ['......ee..', '..wwwwee..', 'nwwwkweee.', '.wwwwwee..', '...rrrr...'],
  };
  const DOG = {}; // the dog on its feet, by the name of a look: { rows, x, y, over: rows that go in front of the hull }. critters.js draws them
  const TAIL = [['w..', '.w.', '.ww'], ['...', 'w..', '.ww']];

  // the cat, a small orange tabby, lying in the bow with its paws tucked in and its face to us. The face is a sprite of its own
  const LOAF = ['..ttttt......', '.tTtTtt......', '.tTtTttt.....', 'tttttttwwwt..', 'Tttwwttwwww..'];
  const EARS = ['t.....t', 'tyt.tyt'], FACES = { // under the ears
    ahead: ['tttTttt', 'tgtTtgt', 'tktttkt', 'twwywwt'],
    shut: ['tttTttt', 'tttTttt', 'tTtttTt', 'twwywwt'],
    up: ['tgtTtgt', 'tktttkt', 'twwywwt', 'twwwwwt'],
    fish: ['tttTttt', 'tGktkGt', 'tkktkkt', 'twwywwt', '.wwwww.'], // all eyes, and a neck
    back: ['ttTtttt', 'tgttgtt', 'tkttktt', 'wwywwtt'],
  };
  FACES.ears = FACES.fish; // it has heard something
  const TWITCH = ['......t', 'tt..tyt']; // one ear
  const CATTAIL = [['.....', 'T....', '.tTtt'], ['T....', 't....', '.Ttt.'], ['.T...', '.t...', '..Ttt']]; // it lies along the bottom of the canoe; only the end of it moves
  const CAT = {}; // the cat on its feet: as DOG

  const COL = { // [L, C, h]
    C: [0.6, 0.17, 30], c: [0.71, 0.155, 36], D: [0.42, 0.125, 25], K: [0.9, 0.035, 82], h: [0.86, 0.09, 88], H: [0.55, 0.12, 30],
      s: [0.76, 0.07, 55], S: [0.62, 0.07, 45], q: [0.52, 0.11, 45], Q: [0.4, 0.09, 38], u: [0.62, 0.115, 52], k: [0.2, 0.02, 280],
    m: [0.59, 0.17, 12], M: [0.47, 0.145, 8], f: [0.98, 0.012, 240], F: [0.78, 0.045, 255],
    j: [0.66, 0.12, 238], J: [0.52, 0.12, 250], p: [0.4, 0.05, 265], P: [0.3, 0.045, 268], w: [0.93, 0.025, 85], a: [0.6, 0.085, 58], e: [0.5, 0.085, 50],
      n: [0.22, 0.02, 280], r: [0.62, 0.17, 28], o: [0.74, 0.085, 72], O: [0.92, 0.03, 85], i: [0.24, 0.02, 270], L: [0.97, 0.09, 95],
      l: [0.86, 0.15, 78], t: [0.75, 0.135, 62], T: [0.58, 0.125, 48], y: [0.7, 0.11, 15], g: [0.24, 0.03, 120], G: [0.93, 0.025, 85],
  };
  const GLOW = new Set(['L', 'l']);
  function palette({ P, day, cloud, lamp }) {
    const out = {}, warm = lab([0.8, 0.12, 72]);
    for (const k in COL) {
      const c = lab(COL[k]); if (GLOW.has(k)) { out[k] = fromLab(lamp ? c : lab([0.62, 0.05, 85])); continue }
      const l = lerp(0.6, 1, day) * (1 - 0.06 * cloud), q = lerp(0.68, 1, day);
      let v = [c[0] * l, c[1] * q, c[2] * q]; v = mixLab(v, P.lit, 0.07 + 0.05 * day);
      out[k] = fromLab(v);
      if (lamp) out[k + '*'] = fromLab(mixLab([c[0] * 0.92, c[1], c[2]], warm, 0.3)); // the same letter by lantern light
    }
    if (lamp) out.g = out['g*'] = out.G = out['G*'] = fromLab(lab([0.88, 0.17, 125])); // a cat's eyes in the dark
    return out;
  }

  // what a cat does when there is nothing to do, by the clock: mostly nothing. Every nine seconds or so it may turn over the end of its tail, once and
  // slowly, twitch an ear, close its eyes for a moment, or doze
  function idle(t) {
    const n = Math.floor(t / 9), a = t - n * 9, r = (k) => PX.hash(n, k), since = (k) => a - 1 - 6 * r(k);
    const f = r(71) < 0.6 ? since(72) : -1, e = r(73) < 0.4 ? since(74) : -1, b = since(75);
    return { tail: f < 0 || f > 1.2 ? 0 : f < 0.3 || f > 0.9 ? 1 : 2, twitch: e > 0 && e < 0.16, shut: r(76) < 0.3 || (b > 0 && b < 0.5) };
  }

  // ---- all four rare visitors found: she lays the paddle down, stands up, turns to us and waves her hat, nearly goes over the side, sits down hard, and the
  // hat, which had flown off, lands on her head. Seen from the front. Rows from the top; the hull hides what is lowered into it
  // (as big as she is when she sits: the eyes three rows above the coat, the same hat)
  const face = (brow, eyes, cheeks, chin) => ['..uuu..', '.uuuuu.', brow, eyes, cheeks, chin], cowl = (brow, eyes, cheeks, chin) => ['..jjj..', '.jjjjj.', brow, eyes, cheeks, chin];
  const FRONT = { calm: face('quusuuq', 'usksksu', 'usssssu', 'qusSsuq'), oh: face('quusuuq', 'usksksu', 'usssssu', 'qusksuq'), up: face('usksksu', 'usssssu', 'usskssu', 'qusssuq') },
    HOODED = { calm: cowl('jjsssjj', 'jsksksj', 'jsssssj', '.jsSsj.'), oh: cowl('jjsssjj', 'jsksksj', 'jsssssj', '.jsksj.'), up: cowl('jsksksj', 'jsssssj', 'jsskssj', '.jsssj.') };
  const LOCKS = ['qu...uq', 'qu...uq', 'Q.....Q'], CHEST = ['..jjj..', '.jjjjj.', '.jjjjj.', '.Jjjjj.', '.Jjjjj.', '.JJjjj.', '.JJjjj.'], LEGS = ['ppppp', 'ppppp', ...Array(10).fill('ppPpp')];
  const turned = (rows) => rows.map((x) => [...x].reverse().join('')), HATS = { // upright, tipped to the right, on its head, tipped to the left
    straw: [['...hhh...', '..hhhhh..', '..HHHHH..', 'hhhhhhhhh'], ['...hhh..', 'h..hhhh.', '.hHhhhhh', '..hHhhh.', '...hHhh.', '....hHh.', '.....hh.', '......hh']],
    wool: [['...ww..', '.Mmmmm.', 'MMmmmmm', 'wwwwwww'], ['.....ww', '..mmmww', '.mmmmm.', 'wmmmmmm', 'wwmmmmm', '.wwwmm.', '...www.']],
  };
  for (const h of Object.values(HATS)) h.push([...h[0]].reverse(), turned(h[1]));
  const PARTY = 8.4, UPAT = 0.95, TIP = 4.4, FLY = 5.75, SIT = 6.5, LAND = 7.15, TURN = 7.85; // seconds: she stands; she begins to sway; the hat flies off; she drops; it lands; she turns back to the river
  const { sstep } = PX, UP = 5; // (UP: how much higher her shoulders are when she stands)
  function sway(a) { // how far she leans, pixels at her head: to and fro, more each time, and then she hangs there
    if (a < TIP || a > SIT + 0.35) return 0; const grow = lerp(0.8, 4, clamp((a - TIP) / 1.4, 0, 1)), hang = Math.min(a, 6.02);
    return grow * Math.sin((2 * Math.PI * (hang - TIP)) / 0.93) * (1 - sstep(SIT, SIT + 0.3, a));
  }
  const bob = (a) => (a == null ? 0 : a < UPAT ? -Math.sin((Math.PI * clamp((a - 0.35) / 0.6, 0, 1))) : a > SIT + 0.25 && a < SIT + 1.1 ? 2.4 * Math.exp(-(a - SIT - 0.25) * 4) * Math.cos((a - SIT - 0.25) * 12) : 0);
  const partyLook = (a) => (a < 0.35 ? 'ahead' : a < 0.7 ? 'ears' : a < TURN ? 'heedBack' : 'ahead');
  function stands(b, x, y) { // the woman, and the hat where it is. x, y: the canoe's
    const a = b.still ? UPAT + 0.78 : b.party, cx = x + 11, rise = sstep(0.35, UPAT, a) * (1 - sstep(SIT, SIT + 0.25, a)), lean = sway(a), low = y + 6, hood = b.hood, kind = b.wool ? 'wool' : 'straw', pal = b.pal, far = b.lamp ? lerp(25, 80, sstep(0.35, UPAT, a) * (1 - sstep(TURN - 0.35, TURN, a))) : 0, ink = (k) => (far > 45 && pal[k + '*']) || pal[k]; // (by night the lantern shines farther while she stands, or nobody would see her wave)
    const neck = y - 8 - Math.round(UP * rise) + (a > LAND && a < LAND + 0.14 ? 1 : 0), hx = cx + Math.round(lean), bx = cx + Math.round(lean / 2), oh = a > TIP + 0.35 && a < LAND;
    const on = (rows, X, Y) => rows.forEach((row, j) => { if (Y + j <= low) stamp([row], X, Y + j, pal, x + 45, y - 4, far) });
    on(LEGS, cx - 2, neck + 7); on(CHEST, bx - 3, neck); on((hood ? HOODED : FRONT)[!oh ? 'calm' : a > SIT + 0.25 ? 'up' : 'oh'], hx - 3, neck - 6); // (once she sits she looks up after the hat)
    const arm = (side, dx, dy) => { const sx = bx + side * 2, sy = neck + 1, X = Math.round(sx + dx), Y = Math.round(sy + dy); PX.line(sx, sy + 1, X, Y + 1, ink('J')); PX.line(sx, sy, X, Y, ink('j')); PX.rect(X - (side < 0 ? 1 : 0), Y - (dy < 0 ? 1 : 0), 2, 2, ink('s')); return [X, Y] };
    const swing = Math.sin((2 * Math.PI * (a - 1.5)) / 0.74), lift = sstep(UPAT, 1.45, a), flail = Math.sin(a * 23); let hand;
    if (a < UPAT || a > SIT + 0.2) { const w = a > LAND + 0.1 && a < TURN ? 1 : 0; arm(-1, -3, 6); arm(1, 3, 6 - w) } // hands on the sides of the canoe
    else if (a < TIP) { arm(-1, lerp(-3, -4, lift), lerp(6, 4, lift)); hand = arm(1, lerp(3, 4 + 3 * swing, lift), lerp(6, -9 + 1.5 * swing * swing, lift)) }
    else { const k = sstep(TIP, TIP + 0.25, a), f = a > 6 ? 2 * flail : 0; arm(-1, lerp(-4, -7, k), lerp(4, -2 + 1.3 * lean + f, k)); hand = arm(1, lerp(4 + 3 * swing, 7, k), lerp(-9 + 1.5 * swing * swing, -4 - 1.3 * lean - f, k)) } // the arms go out
    if (hood) return;
    on(LOCKS, Math.round((hx + bx) / 2) - 3, neck);
    const hat = (k, X, Y) => { const rows = HATS[kind][k & 3]; stamp(rows, Math.round(X - (rows[0].length - 1) / 2), Math.round(Y - rows.length), pal, x + 45, y - 4, far) }, brow = neck - 3; // (Y: under its lowest row)
    if (a < 1.38 || a >= LAND) hat(0, hx, brow); // on her head
    else if (a < FLY) hat(a < 1.5 || Math.abs(swing) < 0.4 || a > TIP ? 0 : swing > 0 ? 1 : 3, hand[0] + 1, hand[1] + (Math.abs(swing) < 0.4 || a > TIP ? 0 : 3));
    else { const u = (a - FLY) / (LAND - FLY); hat(Math.floor(u * 8), lerp(cx + 11, cx, u), lerp(y - 11 - UP, y - 11, u) - 21 * 4 * u * (1 - u)) } // two turns in the air
  }

  // draw rows of letters; letters in reach of the lantern take their lamp-lit colour. The light ends in a few dithered pixels
  function stamp(rows, x, y, pal, lx, ly, r) {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const k = row[i];
        if (k === '.') continue;
        const X = x + i, Y = y + j, near = r && Math.hypot(X - lx, Y - ly) + 5 * BAYER[(((Y - ly) & 3) << 2) | ((X - lx) & 3)] < r;
        PX.set(X, Y, (near && pal[k + '*']) || pal[k])
      }
    }
  }
  function draw(b) {
    const x = Math.round(b.x) - 24, y = Math.round(b.y) - HULL.length, pal = b.pal, lx = x + 45, ly = y - 4, R = b.lamp ? 25 : 0;
    const put = (rows, dx, dy, r = R) => stamp(rows, x + dx, y + dy, pal, lx, ly, r);
    // she leans into the stroke
    const nod = b.stroke == null ? 0 : b.stroke > 0.2 && b.stroke < 0.6 ? 1 : 0, px = 5 + nod, py = -15;
    const q = b.stroke == null ? REST : STROKES[Math.floor(b.stroke * 8) & 7], ox = x + 5, oy = y + py;
    const party = b.party != null, a = b.party, seat = !party || (!b.still && (a < 0.35 || a > TURN)); const tilt = party && !b.still ? clamp(sway(a) * 0.7, -2.4, 2.4) : 0;
    if (party) { PX.line(x + 17, y + 1, x + 33, y + 1, pal.o); PX.rect(x + 33, y, 5, 2, pal.O) } // the paddle, laid down
    const cat = b.pet === 'cat', dog = (cat ? CAT : DOG)[b.look]; // up on its feet? then the whole of it is one drawing
    const paw = Math.round((tilt * 12) / 24); // (how far the bow's end of the canoe goes down with whoever is in it)
    if (dog) put(dog.rows, dog.x, dog.y + paw); else if (cat) {
      const i = b.t == null ? {} : idle(b.t), ahead = b.look === 'ahead', up = b.look === 'fish' ? -1 : 0; // a fish: it lifts its head
      put(CATTAIL[(ahead && i.tail) || 0], 25, -1, R && 40); put(LOAF, 29, -3);
      put(ahead && i.twitch ? TWITCH : EARS, 35, -6 + up); put(FACES[ahead && i.shut ? 'shut' : b.look] || FACES.ahead, 35, -4 + up);
    } else {
      put(TAIL[b.wag ? 1 : 0], 27, -3); put(BODY, 28, -5);
      put(HEADS[b.look === 'ahead' ? (b.ears ? 'ears' : 'ahead') : b.look] || HEADS.ahead, 31, -10 + (b.look === 'fish' ? 1 : 0));
      if (b.blink) PX.set(x + 36, y - 8, pal.w);
    }
    if (seat) {
      put(b.hood ? HOOD : b.wool ? WOOL : HAT, px, py); put(b.hood ? HOODFACE : FACE, px, py + 4); put(COAT, px, py + 7);
      if (b.hood) put(LOCK, px + 2, py + 6); else put(HAIR[nod], px + 1 - nod, py + 7);
    } else stands(b, x, y);
    // the paddle passes in front of the coat, the blade goes behind the near side of the hull only when it is lifted
    if (!party) PX.line(ox + q[2], oy + q[3], ox + q[4], oy + Math.min(21, q[5]), pal.o);
    if (tilt) hull(x, y, tilt, pal, lx, ly, R); else put(HULL, 0, 0);
    if (dog && dog.over) put(dog.over, dog.x, dog.y); // what hangs over the near side
    if (b.frost > 0) for (let i = 2; i < 46; i++) if (PX.hash(i >> 1, 7) < 0.7 * b.frost) PX.set(x + i, y + 1 + Math.round((tilt * (i - 24)) / 24), i & 1 && PX.hash(i, 8) < 0.5 ? pal.F : pal.f); // along the gunwale
    if (party) { if (seat) { PX.line(ox + 6, oy + 9, ox + 11, oy + 13, pal.j); PX.line(ox + 6, oy + 10, ox + 11, oy + 14, pal.J); PX.rect(ox + 11, oy + 13, 2, 2, pal.s) } } else if (q[5] > 15) {
      PX.line(ox + q[2], oy + q[3], ox + q[4], oy + Math.min(21, q[5]), pal.o);
      if (b.stroke > 0.7) PX.rect(ox + q[4] - 2, oy + q[5] - 1, 5, 2, pal.O);
      else PX.rect(ox + q[4] - 1, oy + q[5] - 3, 3, Math.min(5, 25 - q[5]), pal.O)
    } else PX.rect(ox + q[4] - 1, oy + q[5] - 2, 3, 4, pal.O);
    if (!party) {
      PX.line(ox + 6 + nod, oy + 9, ox + q[0], oy + q[1], pal.j);
      PX.line(ox + 6 + nod, oy + 10, ox + q[0], oy + q[1] + 1, pal.J);
      PX.rect(ox + q[0], oy + q[1], 2, 2, pal.s);
    }
    // the lantern hangs from a short pole at the bow
    const Y = y + Math.round((tilt * 21) / 24);
    PX.rect(x + 45, Y - 7, 1, 8, pal.i);
    PX.rect(x + 45, Y - 7, 3, 1, pal.i);
    PX.rect(x + 46, Y - 6, 3, 1, pal.i);
    PX.rect(x + 46, Y - 5, 3, 3, pal.l);
    PX.set(x + 47, Y - 4, pal.L);
    PX.rect(x + 46, Y - 2, 3, 1, pal.i);
    return { lx: x + 47, ly: Y - 4, x0: x, x1: x + 47, blade: !party && b.stroke != null && q[5] > 19 ? [ox + q[4], oy + q[5]] : null };
  }

  function hull(x, y, tilt, pal, lx, ly, r) { // the canoe, one end down: each column a little lower than the last. What dips under is under, and where it lifts its dark side shows
    for (let i = 0; i < 48; i++) {
      const d = Math.round((tilt * (i - 24)) / 24), col = HULL.map((row) => [row[i]]); stamp(d > 0 ? col.slice(0, 7 - d) : col, x + i, y + d, pal, lx, ly, r);
      if (d < 0 && i > 3 && i < 44) stamp(Array(-d).fill(['D']), x + i, y + 7 + d, pal, lx, ly, r);
    }
  }

  const FISH = { // a trout: olive back, a pink stripe, a pale belly
    up: ['.....fff', '....ffkf', '...ffPFF', '..ffPFF.', '.ffPFF..', 'fffFF...', '.ff.....', '..f.....'],
    over: ['f...ffff...', 'ff.ffffffk.', '.ffPPPPPPff', 'ff.FFFFFFF.', 'f...FF.F...'],
    down: ['..f.....', '.ff.....', 'fffff...', '.FFPff..', '..FFPff.', '...FFPff', '....FFkf', '.....fff'],
  };
  const fish = (x, y, a, c) => PX.sprite(FISH[a < -0.4 ? 'up' : a > 0.4 ? 'down' : 'over'], x - 5, y - 4, c);
  return { draw, palette, fish, idle, DOG, CAT, LEN: 48, PARTY, bob, look: partyLook, SPLASH: [[4.86, -1, 0.4], [5.33, 1, 0.7], [5.79, -1, 1], [SIT + 0.22, -1, 1.5], [SIT + 0.22, 1, 1.5]], TIMES: { UPAT, TIP, FLY, SIT, LAND, TURN } };
})();

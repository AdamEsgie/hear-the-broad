// ===================================================================================================================
// CITY: downtown Asheville, placed by hand, one letter to a pixel. It is a landmark: it stands still on its own wooded
// rise while the hills (which are time) go by behind it and in front of it.
//   CITY.build(W, plan, bare, old, left, cut, snow)  -> { w, h, foot, right, roof, buf }   the town as palette slots, 255 where there is nothing.
//                                 plan 'tall' (a phone held upright) or 'wide'; where there is little room 'small' (a tiny
//                                 phone held upright: the same town, set lower), 'short' (a phone on its side: that low town) or 'mid'
//                                 (a tablet: 'wide' without the north end).
//                                 cut: nothing in it stands under the lettering in the middle of the title. bare 0..1: how
//                                 leafless the trees are.
//                                 left: columns at the edge that stay woods, where a notch would cover a building.
//                                 old: the year, or CITY.era(year), which changes only when the town does. (true: 2017, false: today.)
//                                 foot: the row in buf that the buildings stand on. right: where the town ends.
//                                 snow: 0..1, how much lies on its roofs and trees.
//                                 roof[x]: the row of the highest roof in column x, or foot where nobody has built
//   CITY.deeper[slot]          the same thing one tone darker: the scene uses it for the trees nearest the water
//   CITY.colours(put, light)   fills the town's palette slots for this light: put(slot, lab)
//     light { P: the sky's colours, day 0..1, az -1 morning .. 1 evening, low 0..1 sun near the horizon, cloud,
//             snow: 0 when none lies, leaf: [lit, shade, evergreen, odd], year, hour, flick: Uint8Array(12) }
//   CITY.SLOT0, CITY.SLOTS     the palette range it uses, and with snow CITY.SNOW .. SNOW + 5
// Drawn from photographs of the real buildings: proportions, storeys and colours are theirs, a little compressed.
// ===================================================================================================================
const CITY = (() => {
  'use strict';
  const { clamp, lerp, sstep, hash, lab, mixLab } = PX;
  const SLOT0 = 346, NONE = 255; // above the snow: the 64 slots below vista.js's 228 are too few for this many materials

  // ---- materials: [L, C, h] by day, face (-1 looks left, 0 at us, 1 right), how much air is in front of it, and what it
  // does at night: 'flood' floodlit gold, 'wash' the edge of that light, 'tiles' lit from below, 'lantern' lit inside, 'strip' lamps behind it,
  // 'crown' the gold line round the top of the Arras, 'sign' a lit sign, 'pale' a
  // white wall that still shows against the hills
  const NEAR = 0.17, MIDDLE = 0.25, BACK = 0.38, SLAB = 0.27; // City Hall leads; the plain blocks stand back
  const MATS = {
    // City Hall: its brick goes from rose at the foot to buff at the top, and only the set-back corners are floodlit
    brick: [0.705, 0.095, 50, 0, NEAR, 'wash'], brickM: [0.745, 0.095, 53, 0, NEAR, 'wash'], brickT: [0.8, 0.092, 56, 0, NEAR, 'wash'],
    brickR: [0.63, 0.082, 48, 1, NEAR, 'wash'], brickN: [0.55, 0.07, 46, 1, NEAR, 'wash'], corner: [0.78, 0.095, 54, 0, NEAR, 'lantern'],
    marble: [0.86, 0.04, 50, 0, NEAR], coping: [0.88, 0.04, 62, 0, NEAR, 'wash'],
    roof: [0.66, 0.125, 16, 0, NEAR], roofR: [0.6, 0.115, 20, 1, NEAR], hip: [0.8, 0.075, 14, 0, NEAR], eave: [0.46, 0.07, 25, 0, NEAR],
    band: [0.64, 0.075, 95, 0, NEAR], gold: [0.79, 0.095, 88, 0, NEAR, 'tiles'], pier: [0.76, 0.08, 10, 0, NEAR, 'tiles'],
    pierR: [0.64, 0.085, 10, 1, NEAR, 'tiles'], open: [0.3, 0.04, 330, 0, NEAR, 'lantern'], cap: [0.8, 0.05, 180, 0, NEAR],
    copperR: [0.56, 0.075, 178, 1, NEAR],
    verd: [0.75, 0.09, 172, -1, MIDDLE, 'pale'], // the church spire: the same green farther off, and with no lamps on it at night
    trim: [0.88, 0.035, 78, 0, MIDDLE], stone: [0.8, 0.078, 66, 0, MIDDLE], stoneR: [0.62, 0.045, 62, 1, MIDDLE],
    recess: [0.64, 0.045, 68, 0, MIDDLE], stoneFl: [0.8, 0.078, 66, 0, MIDDLE, 'flood'], stoneRFl: [0.62, 0.045, 62, 1, MIDDLE, 'flood'], trimFl: [0.88, 0.035, 78, 0, NEAR, 'flood'], sash: [0.42, 0.07, 155, 0, MIDDLE],
    terra: [0.86, 0.105, 74, 0, MIDDLE], terraS: [0.77, 0.11, 72, 0, MIDDLE], terraR: [0.48, 0.045, 55, 1, MIDDLE], redroof: [0.52, 0.135, 25, 0, MIDDLE], cream: [0.94, 0.06, 74, 0, MIDDLE],
    // the Arras: white ribs, green glass, the pale edge of a floor against it, the band round its crown (lit from its foot), the white panel in the middle of it, and the grey stone below
    slab: [0.94, 0.03, 75, 0, SLAB, 'wash'], slabR: [0.4, 0.035, 235, 1, SLAB], glass: [0.61, 0.105, 180, 0, SLAB], glass2: [0.73, 0.055, 180, 0, SLAB],
    crest: [0.76, 0.035, 60, 0, SLAB, 'crown'], oval: [1, 0.012, 80, 0, 0.2, 'crown'],
    red: [0.53, 0.115, 33, 0, MIDDLE], redR: [0.46, 0.11, 32, 1, MIDDLE], clay: [0.56, 0.095, 36, 0, BACK], clayR: [0.49, 0.09, 34, 1, BACK],
    // the plain blocks round them: brown brick and white metal of the Detention Center, pale stone of the courts, tan of the Biltmore Building, sea-green of the AC Hotel
    brown: [0.68, 0.08, 62, 0, MIDDLE], brownR: [0.52, 0.042, 52, 1, MIDDLE], tin: [0.93, 0.006, 250, 0, MIDDLE], tinR: [0.82, 0.01, 255, 1, MIDDLE], slit: [0.76, 0.06, 66, 0, MIDDLE, 'strip'], pane: [0.4, 0.035, 235, 1, MIDDLE],
    ashlar: [0.82, 0.016, 80, 0, MIDDLE], buff: [0.8, 0.055, 74, 0, MIDDLE], buffR: [0.62, 0.05, 68, 1, MIDDLE], aqua: [0.73, 0.06, 192, 0, MIDDLE], aquaR: [0.56, 0.055, 205, 1, MIDDLE],
    oldbrick: [0.5, 0.088, 33, 0, MIDDLE], oldbrickR: [0.42, 0.08, 31, 1, MIDDLE], rooftile: [0.4, 0.055, 24, 0, MIDDLE],
    tan: [0.74, 0.045, 74, 0, BACK], tanR: [0.65, 0.045, 70, 1, BACK], grey: [0.72, 0.016, 240, 0, BACK], greyR: [0.62, 0.02, 245, 1, BACK],
    bay: [0.42, 0.03, 240, 0, BACK, 'strip'], dome: [0.6, 0.085, 50, 0, MIDDLE], // between the floors of a parking deck; new copper
  };
  // the bank tower in the same slots: bronze aluminium between bands of dark glass, its louvres, its fascia and the white sign on it
  const OLD = { slab: [0.5, 0.075, 64, 0, SLAB], slabR: [0.36, 0.045, 55, 1, SLAB], glass: [0.27, 0.025, 235, 0, 0.26], glass2: [0.17, 0.015, 60, 0, 0.24],
    oval: [0.57, 0.07, 68, 0, SLAB], crest: [0.95, 0.02, 80, 0, 0.18, 'sign'] };
  const COPPER = 2026, GREEN = { dome: [0.76, 0.055, 178, 0, MIDDLE] }; // the dome of St. Lawrence was green until it got new copper in 2026
  const NAMES = Object.keys(MATS), at = {}; NAMES.forEach((n, i) => { at[n] = SLOT0 + i });
  // then the trees: the six tones of TREES.crown, two for those far off, lit and middle of the odd one, and the darkest shade
  const WIN = SLOT0 + NAMES.length, WINS = 12, GWIN = WIN + WINS, TREE = GWIN + WINS; // GWIN: the green windows of the courthouse
  const SLOTS = NAMES.length + 2 * WINS + 11;
  const SNOW = 340; // roofs, their shady side, trees, the blue on them, the trees far off, the ground
  const deeper = Uint16Array.from({ length: 512 }, (_, i) => i);
  [1, 2, 10, 4, 10, 2, 6, 7, 9, 2, 10].forEach((to, i) => { deeper[TREE + i] = TREE + to });
  deeper[SNOW + 2] = deeper[SNOW + 5] = SNOW + 3;

  // ---- the buildings
  // Asheville City Hall, 1928, from the east (its back): an octagon in brick under a two-tiered tile roof and an open lantern. The roof
  // stands a little nearer the corner on the right, whose far side, the north one, is in the shade
  const hall = {
    key: { g: 'cap', R: 'roof', t: 'roofR', h: 'hip', e: 'eave', y: 'gold', z: 'band', p: 'pier', P: 'pierR', d: 'open',
      b: 'brick', m: 'brickM', u: 'brickT', k: 'brickR', N: 'brickN', f: 'corner', S: 'coping', M: 'marble' },
    rows: [
      '.............g.............',
      '............ggg............',
      '...........RRhtt...........',
      '..........pypypyP..........',
      '..........pdpdpdP..........',
      '..........pdpdpdP..........',
      '..........pypypyP..........',
      '.........RhRRhtttt.........',
      '.......RRRhRRRhttttt.......',
      '.......hzzhzzzhzzzzR.......',
      '......RRRhRRRRhtttttt......',
      '.....RRRRhRRRRRhtttttt.....',
      '....eeeeeeeeeeeeeeeeeee....',
      '...SfwwuSuwSwwSuuwwwffkkk..',
      '...SSSSSSSSSSSSSSSSSSSkkk..',
      '...fffuuSSuSSuSSuukfffNNN..',
      '...fffuuwwuwwuwwuukfffNwN..',
      '...fffuuwwuwwuwwuukfffNwN..',
      '..SSSSuuuuuuuuuuuuSSSSkNN..',
      '..mmmmmmmmmmmmmmmmmmmkkNN..',
      '..mmwmmmwwmwwmwwmmmwmkkwN..',
      '..mmmmmmmmmmmmmmmmmmmkkNN..',
      '..mmwmmmwwmwwmwwmmmwmkkwN..',
      '..bbbbbbbbbbbbbbbbbbbkkNN..',
      '..bbwbbbwwbwwbwwbbbwbkkwN..',
      '..bbbbbbbbbbbbbbbbbbbkkNN..',
      '..bbwbbbwwbwwbwwbbbwbkkwN..',
      '..bbbbbbbbbbbbbbbbbbbkkNN..',
      '..bbwbbbwwbwwbwwbbbwbkkwN..',
      '..bbbbbbbbbbbbbbbbbbbkkNN..',
      'SSSSSSSSSSSSSSSSSSSSSSSSSSS',
      'MMMMMMMMMMMMMMMMMMMMMMMMMkk',
      'MMMMwMMMwwMwwMwwMMMwMMMMMkk',
      'MMMMwMMMwwMwwMwwMMMwMMMMMkk',
      'MMMMMMMMMMMMMMMMMMMMMMMMMkk',
      'MMMMMMMMMMMMMMMMMMMMMMMMMkk',
    ],
  };
  const court = { // Buncombe County Courthouse, 1928, from behind, as Beaucatcher saw it until about 2011: tan brick, a pier up the middle,
    // columns either side of it, on a wide lower block
    key: { l: 'stone', L: 'stoneFl', c: 'trim', C: 'trimFl', d: 'recess', v: 'stoneR', V: 'recess', F: 'stoneRFl', g: 'sash' },
    rows: [
      '.............ccccc.............',
      '.........lllcdllld.............',
      '.........lglcdlgld.............',
      '....llllllllcdllllllllvvv......',
      '....lglgglglcdlglgglglvWv......',
      '...ccccccccccdccccccccVVVV.....',
      '....lglgglglcdlglgglglvWv......',
      '....cccccccccdccccccccVVV......',
      '....lWlCWCWCldCWCWClWlvWv......',
      '....lllClClCldClClClllvvv......',
      '....lWlCWCWCldCWCWClWlvWv......',
      '....lllClClCldClClClllvvv......',
      '....lWlCWCWCldCWCWClWlvWv......',
      '....lllClClCldClClClllvvv......',
      '....lWlCWCWCldCWCWClWlvWv......',
      '....lllCCCCCldCCCCClllvvv......',
      '....CCCCCCCCCdCCCCCCCCVVV......',
      '....LLLLLLLLLdLLLLLLLLFFF......',
      '....LWLLWLWLLdLWLWLLWLFWF......',
      '....LLLLLLLLLdLLLLLLLLFFF......',
      '....LWLLWLWLLdLWLWLLWLFWF......',
      '....LLLLLLLLLdLLLLLLLLFFF......',
      '....LWLLWLWLLdLWLWLLWLFWF......',
      'llllldllllllldllllllllllllvvvv.',
      'ccccccccccccccccccccccccccVVVVV',
      'llllldllllllldllllllllllllvvvv.',
      'lwlwldllwlwlldlwlwllllwlwlvwvw.',
      'llllldllllllldllllllllllllvvvv.',
      'lwlwldllwlwlldlwlwllllwlwlvwvw.',
      'llllldllllllldllllllllllllvvvv.',
      'lwlwldllwlwlldlwlwllllwlwlvwvw.',
      'ccccccccccccccccccccccccccVVVV.',
      'llllllllllllllllllllllllllvvvv.',
      'lwlwllwlwlwlwlwlwlwlllwlwlvwvw.',
      'llllllllllllllllllllllllllvvvv.',
      'llllllllllllllllllllllllllvvvv.',
      'lwlwllwlwlwlwlwlwlwlllwlwlvwvw.',
      'llllllllllllllllllllllllllvvvv.',
      'llllllllllllllllllllllllllvvvv.',
    ],
  };
  // the Jackson Building, 1924, from the east: five bays, the top storey under the red roof, the one below it arched,
  // a Gothic parapet, and the tower on its north end, to the right from here, with the little stair turret against it
  const jackson = (() => {
    const win = 'jwjwjwjwjwjv', wall = 'jyjyjyjyjyjv', band = 'cccccccccccv', rows = [
      '......i..i..',
      '......cccv..',
      '.....cjxjv..',
      '.....jjxjv..',
      '.....jjxjv..',
      '.....ccccv..',
      '....ojjjjv..',
      'iooooooooo.i',
      'cooooooooooc',
      'cyxyxyxyxyyc',
      band, 'jajajajajajv', win, 'jjjjjjjjjjjv', win, band];
    for (let i = 0; i < 8; i++) rows.push(win, i < 7 ? wall : band);
    rows.push('cwcwcwcwcwcv', band, 'cacacacacacv', 'cwcwcwcwcwcv', band);
    return { key: { j: 'terra', y: 'terraS', v: 'terraR', o: 'redroof', a: 'recess', c: 'cream', i: 'tan', x: 'terraR' }, rows };
  })();
  const arras = (() => { // the Arras from the east: the bank's tower of 1965 in the new skin it got in 2018. A wide bay of glass, a narrow one, the middle
    // one, a narrow one and a wide one, between white ribs: nine floors of glass, two between dark piers, then stone down to
    // the trees. The north side is in the shade
    const row = (a, b, c, d, e, side) => a + 's' + b + 's' + c + 's' + d + 's' + e + side, line = row('ggggg', 'g', 'ggg', 'g', 'ggggg', 'vx');
    const rows = ['tt.....sttts.......tv', row('ttttt', 'a', 'ooo', 'a', 'ttttt', 'tv'), row('aaaaa', 'a', 'ooo', 'a', 'aaaaa', 'vv'), row('ccccc', 'g', 'ccc', 'g', 'ccccc', 'vv')];
    for (const p of ['GGGGG G www G GGGGG', 'GGGww w www G GGGww', 'GGGGG G GGG G GGGGG', 'wwwGG G GGG G GGGGG', 'GGGGG G GGG G wwGGG', 'GGGww G GGG w GGGww', 'GGGGG G GGG G GGGGG',
      'GGwww w wGG w GGGGG', 'GGGGG G GGG G wwGGG']) rows.push(row(...p.split(' '), 'vv'), line);
    rows[21] = row('ddddd', 'g', 'ggg', 'g', 'ddddd', 'vx');
    rows.push(row('dGdwd', 'G', 'GGG', 'G', 'dGdGd', 'vv'), row('dgdgd', 'g', 'ggg', 'g', 'dgdgd', 'vx'), row('dwdGd', 'G', 'GGG', 'G', 'dwdGd', 'vv'), row('aaaaa', 'g', 'ggg', 'g', 'aaaaa', 'vx'));
    for (let i = 0; i < 6; i++) rows.push(row(i & 1 ? 'awaGa' : 'aGawa', 'G', 'GGG', 'G', i & 1 ? 'aGawa' : 'awaGa', 'vv'), row('aaaaa', 'g', 'ggg', 'g', 'aaaaa', 'vx'));
    rows.push(row('twtwt', 'w', 'www', 'w', 'twtwt', 'vv'), row('ttttt', 't', 'ttt', 't', 'ttttt', 'vx'));
    while (rows.length < 47) rows.push(row('tGtGt', 'G', 'GGG', 'G', 'tGtGt', 'vv'));
    return { key: { s: 'slab', t: 'trim', a: 'ashlar', c: 'crest', o: 'oval', G: 'glass', g: 'glass2', d: 'recess', v: 'slabR', x: 'greyR' }, rows };
  })();
  const bbt = (() => { // the same tower as a bank, 1965 to 2017: a flat slab of bronze aluminium in thin bands, a row lower than the Arras. Under a plain fascia
    // with the sign at its right end come the louvres, the darkest part, then the floors and a tall lobby
    const s = 's'.repeat(19), rows = ['.'.repeat(21), 'a'.repeat(19) + 'vv', 'a'.repeat(15) + 'ccca' + 'vv', 'n'.repeat(19) + 'nn', 'n'.repeat(19) + 'nn'];
    const lit = { 2: 'GGGGGGGGwwwGGGGGGGG', 3: 'wwwwwwwGGwwwwwwwwww', 4: 'GGGGGwwwGGGGGGGGGGG', 9: 'GwwGGGGGGGGGGGwwGGG', 11: 'GGGGGGGGGGGwwwwGGGG' };
    for (let i = 0; i < 17; i++) rows.push(s + 'vv', (lit[i] || 'G'.repeat(19)) + 'Gv');
    rows.push(s + 'vv');
    while (rows.length < 47) rows.push('sGGGGGsGGGGGsGGGGGsvv');
    return { key: { s: 'slab', a: 'oval', c: 'crest', v: 'slabR', G: 'glass', n: 'glass2' }, rows };
  })();
  const frame = (() => { // 2018: the bank's skin is gone, the new glass goes on, and there is no crown yet
    const rows = arras.rows.map((r, y) => y ? r.replace(/w/g, 'G').replace(y < 4 ? /[toc]/g : /$^/g, 'a').replace(y < 9 ? /[Gg]/g : /$^/g, 'x') : '.x....x...x....x...x.');
    return { key: { ...arras.key, s: 'trim' }, rows };
  })();
  const hotel = { // the Battery Park Hotel, 1924, fourteen storeys: its east side, the one seen from here. Tiled roofs; a cream storey under the wide
    // eave; three bays of windows, a recess in the shade, and the blank shaft of the chimney at the right end
    key: { B: 'oldbrick', K: 'oldbrickR', R: 'rooftile', s: 'trim', d: 'recess' },
    rows: [
      '...........KK',
      '.....KKK...BB',
      '...RRRRRRRRBB',
      '.RRRRRRRRRRBB',
      '.BsBsBsBsBsBB',
      'RRRRRRRRRRRBB',
      'sssssssssddss',
      '.sdsdsdsKwKBB',
      '.BBBBBBKKKKBB',
      '.BwBwBwKwKwBB',
      '.BBBBBBKKKKBB',
      '.BwBwBwKwKwBB',
      '.BBBBBBKKKKBB',
      '.BwBwBwKwKwBB',
      '.BBBBBBKKKKBB',
      '.BwBwBwKwKwBB',
      '.BBBBBBKKKKBB',
      '.ssssssssssss',
      '.BwBwBwBBBBBB',
      '.BBBBBBBBBBBB',
      '.BBBBBBBBBBBB',
      '.BBBBBBBBBBBB',
      '.BBBBBBBBBBBB',
    ],
  };
  const spire = { // First Presbyterian Church, commissioned 1884, at 40 Church Street, some 500 yards behind City Hall: its green copper spire and the
    // top of its brick tower show just over the right-hand slope of City Hall's roof, which hides the rest
    key: { g: 'verd', G: 'copperR', B: 'red', K: 'redR' },
    rows: ['g.', 'g.', 'g.', 'g.', 'gG', 'gG', 'gG', 'BK', 'BK', 'BK', 'BK', 'BK'] };
  const block = (w, h, m, gap = 3, side = 2) => { // a plain downtown block: cornice, rows of windows, a side in the shade
    const rows = ['s'.repeat(w - side) + 'S'.repeat(side)];
    for (let y = 1; y < h; y++) {
      let r = '';
      for (let x = 0; x < w - side; x++) r += y % 3 === 2 && x % gap === 1 ? 'w' : 'f';
      rows.push(r + 'r'.repeat(side))
    }
    return { key: { s: 'trim', S: 'recess', f: m, r: m + 'R' }, rows };
  };
  // ---- the real blocks between them, as this side of each looks from Beaucatcher
  const jail = (() => { // the county Detention Center, 1995, before City Hall's corner and the courthouse: white metal on brown brick, in slits
    const wall = 'bbbbbbbbbbbbkkkkkkkkkkttttttkkkkkkkk', slot = 'bqqbqqbqqbbbkkqqkqqkkktwwwwtkqqkqqkk', fins = 'tbtbtbtbtbbbkktktktkkkttttttktktktkk';
    return { key: { t: 'tin', T: 'tinR', b: 'brown', k: 'brownR', q: 'slit' }, rows: [
      '..tttttTTTTTTTTTTTTTTTTTTTTTTT..ttTT', '..ttttttttttttTTTTTTTTTTTTTTTT..ttTT', '..ttttttttttttTTTTTTTTTTTTTTTT..ttTT',
      '..ttttttttttttTTTTTTTTTTTTTTkkkkkkkk', wall, fins, fins.replace('tttttt', 'twwwwt'), fins, 'ttttttttttbbkkkkkkkkkkttttttkkkkkkkk',
      wall, slot, wall, slot, wall, slot, wall] };
  })();
  const annex = { // the courts' stone and glass entrance tower, 2013, against the back of the courthouse
    key: { l: 'ashlar', a: 'aquaR', v: 'stoneR' },
    rows: ['.....lllllll....', 'llllllllllllllvv'].concat(Array(13).fill('aallwlaalwllvaav')),
  };
  const courts = { // and the courts themselves, 2013: a low pale block with a white roof
    key: { l: 'ashlar', t: 'tin', T: 'tinR', a: 'aquaR' },
    rows: ['....TTTTTTTTTTTTT...........', '...TTTTTTTTttttttttttttt....', '..TTTTTTTTTttttttttttttttt..', 'llllllllllllllllllllllllllll', 'llllllllllllllllllllllllllll'].concat(
      Array(6).fill('laallaaallllllaaalllllllaaal')),
  };
  const akzona = { // the Biltmore Building on Pack Square, 1980, at the foot of the tower: bands of tan and dark glass
    key: { f: 'buff', r: 'buffR' },
    rows: ['...........fff', '......ffffffff', '.wwwwwfffrrfff', 'fffffffffrrfff', 'wwwwwwfffwwfff', 'fffffffffrrfff', 'wwwwwwfffwwfff', 'fffffffffrrfff', 'wwwwwwfffwwfff', 'fffffffffrrfff', 'wwwwwwfffwwfff', 'fffffffffrrfff'],
  };
  const ac = { // the AC Hotel on Broadway, 2017: sea-green, a low blank wing towards us with a terrace on top and one dark slot down it
    key: { a: 'aqua', A: 'aquaR', s: 'tin', d: 'pane' },
    rows: ['.ssssssssssssssssssssss', '.aaaaaaaaaaAAaaaaaaaaAA', '.awwaawwwaaAAaaaawaaaAA', '.awwaawwwaaAAaaaaaaaaAA', 'aaaaaaaaaaaAAwawwawwaAA']
      .concat(Array(5).fill(['aaaadaaaaaaAAaaaaaaaaAA', 'aaaadaaaaaaAAwawwawwaAA']).flat()),
  };
  const service = (() => { // the Public Service Building on Patton Avenue, 1929: dark brick, cream terracotta at its corners
    const rows = ['..KKKK......', '..KKKK......', 'sBsBBBBBBsBs', 'swswBwwBwsws', 'sBsBBBBBBsBs'];
    for (let i = 0; i < 7; i++) rows.push('BwBwBwwBwBwB', 'BBBBBBBBBBBB');
    return { key: { B: 'red', K: 'redR', s: 'trim' }, rows };
  })();
  const flatiron = (() => { // the Flat Iron Building, 1926: eight storeys, a green copper cornice, a penthouse
    const rows = ['..sssrrsss.', '..swssswss.', 'ggggggggggg'];
    for (let i = 0; i < 7; i++) rows.push('fwfwfwfwfwr', 'ffffffffffr');
    return { key: { s: 'trim', g: 'copperR', f: 'buff', r: 'buffR' }, rows };
  })();
  const condo = { // 21 Battery Park Avenue, 2005, seven storeys with deep balconies
    key: { f: 'tan', r: 'tanR' },
    rows: ['ffffffffffffffff.....', 'rwfffffffffffrff.....', 'rrffwwwwwwfffrrrrrrrr', 'rwfffffffffffrwrwrwrr', 'rrffwwwwwwfffrrrrrrrr', 'rwfffffffffffrwrwrwrr', 'rrffwwwwwwfffrrrrrrrr'],
  };
  const haywood = { // before it, the grey front of the Haywood Park Hotel
    key: { g: 'grey', s: 'trim' },
    rows: ['sssssssssssssssssssss', 'ggggggggggggggggggggg', 'gwwgwwgwwgwwgwwgwwgww', 'ggggggggggggggggggggg', 'gwwgwwgwwgwwgwwgwwgww', 'ggggggggggggggggggggg'],
  };
  const arcade = { // the Grove Arcade, 1929: long and pale, a smaller storey on top. The Cambria hides most of it
    key: { f: 'tan', r: 'tanR', s: 'trim' },
    rows: ['...sssssssss.........', '...fwfwfwfwf.........', 'sssssssssssssssssssss'].concat(Array(3).fill(['fwfwfwfwfwfwfwfrwrwrw', 'fffffffffffffffrrrrrr']).flat()),
  };
  const cambria = (() => { // the Cambria Hotel on Page Avenue, 2017: red brick under two dark storeys, a pale panel towards us
    const rows = ['ssssssssssssssssss', 'rrssssrwwrwwrwwrwr', 'rrssssrrrrrrrrrrrr', 'ssssssssssssssssss'];
    for (let i = 0; i < 5; i++) rows.push('BBssssBwBwwBwwBwBK', 'BBssssBBBBBBBBBBBK');
    return { key: { s: 'trim', r: 'tanR', B: 'clay', K: 'clayR' }, rows };
  })();
  const phone = { // the telephone building on O. Henry Avenue, and the lattice mast on its roof: so many rows, on which no snow lies
    mast: 9,
    key: { m: 'greyR', B: 'clay', K: 'clayR', s: 'trim' },
    rows: ['......m..........', '.....mmm.........', '......m..........', '.....mmm.........', '......m..........', '.....mmm.........', '.....m.m.........', '.....m.m.........', '.....m.m.........',
      'ssssssssssss.KKKK', 'BBBBBBBBBBBBKBBBB', 'BsBBsBsBsBsBKBBBB', 'BBBBBBBBBBBBKBBBB', 'BsBBsBsBsBsBKBBBB', 'BBBBBBBBBBBBKBBBB', 'BBBBBBBBBBBBKBBBB', 'BBBBBBBBBBBBKBBBB', 'BBBBBBBBBBBBKBBBB'],
  };
  const indigo = (() => { // the Hotel Indigo, 2009: a grey spine, glass and white balconies above, buff walls below
    const rows = ['.ssssssssss'];
    for (let i = 0; i < 3; i++) rows.push('fwwwwrrrwww', 'fssssrrrsss');
    for (let i = 0; i < 6; i++) rows.push('fwfwfrrrbwb', 'fffffrrrbbb');
    return { key: { f: 'tan', r: 'greyR', s: 'trim', b: 'buff' }, rows };
  })();
  const college = (w) => ({ // the low building at 120 College Street: a blank ochre wall over brick
    key: { s: 'tin', o: 'terra', B: 'red' },
    rows: ['..sss'.padEnd(w - 8, '.') + 'ss......', 's'.repeat(w), 'o'.repeat(w), 'o'.repeat(w), 'o'.repeat(w), 'o'.repeat(w), 'B'.repeat(w), 'BBwBBB'.repeat(6).slice(0, w), 'B'.repeat(w)],
  });
  const deck = { // the Civic Center's parking deck
    key: { s: 'trim', d: 'bay' },
    rows: [0, 1, 2, 3, 4].flatMap(() => ['s'.repeat(39), 'dddddds'.repeat(6).slice(0, 39)]),
  };
  const municipal = { // the Municipal Building, 1926, beside City Hall: the fire and police headquarters
    key: { b: 'redR', s: 'greyR' },
    rows: ['.....ssssssss', '....bbbbbbbbb', '..ssbwbbwbbwb', '.sssbwbbwbbwb', 'bbbbbbbbbbbbb', 'bwwbwbwbwbwbb', 'bwwbwbwbwbwbb', 'bbbbbbbbbbbbb', 'bbbbbbbbbbbbb', 'bbbbbbbbbbbbb', 'bbbbbbbbbbbbb', 'bbbbbbbbbbbbb'],
  };
  const vanderbilt = (() => { // the Vanderbilt Apartments (the George Vanderbilt Hotel, 1924), in front of the Battery Park from here: it hides its foot
    const plain = 'BBBBBKKKKKKKK', win = 'BwBwBKKKKwKKK', band = 'sssssKKKKKKKK',
      rows = ['......BBB....', '......BBB....', '......ssssss.', 'sssssKKKKKKKK', plain, band, win, plain, win, plain, win, plain, band];
    for (let i = 0; i < 7; i++) rows.push(win, plain);
    return { key: { B: 'red', K: 'redR', s: 'trim' }, rows };
  })();
  const woodfin = (() => { // the concrete hotel tower on Woodfin Street, nearer still: a broad pale shaft between two dark slots of glass
    const rows = ['.....rrrrrr..', '.rrrrrrrrrr..', '.rrrrrrrfff..', 'fffffffffffff', 'fffffffffffff'];
    for (let i = 0; i < 6; i++) rows.push('fwwwftttfwwwf', 'fdddftttfdddf');
    return { key: { f: 'tan', r: 'tanR', t: 'ashlar', d: 'pane' }, rows };
  })();
  const arena = (() => { // the north end of town: the brick stage house of the Thomas Wolfe Auditorium, and the white roof and framed panels of the Civic Center, 1974, over a dark foot
    const box = 'BBBBBBBBBBBBBBK', n = 25, sky = '.'.repeat(n), line = 's'.repeat(n), panel = 'sdd'.repeat(8) + 's', side = [sky, sky, 's'.repeat(n - 2) + '..', 'T'.repeat(n - 1) + '.', line, panel, panel, line, 'w'.repeat(n - 1) + 's', line];
    return { key: { s: 'trim', T: 'greyR', B: 'red', K: 'redR', d: 'clayR', p: 'pane' }, rows: side.concat(Array(8).fill('p'.repeat(n))).map((r, y) => (y ? box : 's'.repeat(14) + 'K') + r) };
  })();
  const wing = { key: { s: 'trim', B: 'red' }, rows: ['sssssssss'].concat(Array(6).fill('BBBBBBBBB')) }; // the auditorium's low wing
  const basilica = { // the Basilica of St. Lawrence, 1909. The auditorium stands before it: from here only the top of its towers, one behind the other, and a slice of the dome show
    key: { g: 'copperR', B: 'red', K: 'redR', D: 'dome', s: 'trim' },
    rows: ['.g............', 'ggg...........', 'BBK...........', 'BwK.....ss....', 'BBKK..DDDDDD..', 'BBKKDDDDDDDDDD', 'BBKKDDDDDDDDDD'],
  };
  const market = { // the glass and cream condominium at 60 North Market Street, 2008
    key: { s: 'trim', t: 'terra' }, rows: ['.......ssss..', 'sssssssssssss'].concat(Array(14).fill('swwswwsttttw.')),
  };
  const gapL = { // between City Hall and the Jackson Building: a red brick block with a cream storey on top, a white box before it
    key: { s: 'cream', B: 'red', t: 'tin', f: 'stone' }, rows: ['..ssss', '..wwww', '..ssss', 'BBBBBB', 'BwBwBB', 'BBBttB', 'BwBttB', 'BBBttB', 'ffffff', 'fwfwff', 'ffffff', 'ffffff'],
  };
  const gapR = { // and between the courthouse and the tower: a red roof, a grey block, more brick
    key: { B: 'red', R: 'redroof', g: 'ashlar' }, rows: ['...ggg', '...ggg', 'RR.ggg', 'RRRggg', 'RRRggg', 'BBBBBB', 'BwBBwB', 'BBBBBB', 'BwBBwB', 'BBBBBB', 'BBBBBB', 'BBBBBB'],
  };
  // where each one stands: [building, x, how many rows its top is below the top of City Hall, the year it went up, the year it went].
  // Measured in photographs from Beaucatcher, at the scale of the drawing: tall and short in one of July 2023, wide in one of August 2023
  // that takes in the north end of town. A number for a building: trees, that wide. Back to front.
  // hall: the row of City Hall's top. slope, drop: how the ground falls away to the river on the right. TOWER: the one that stood there that year
  const TOWER = 'tower', ARRAS = 2018, ERAS = [1995, 2005, 2008, 2009, 2012, 2013, 2017, ARRAS, ARRAS + 1];
  const era = (year) => ERAS.reduce((a, y) => year >= y ? y : a, 1985);
  const PLAN = {
    tall: { right: 122, slope: 38, drop: 46, hall: 32,
      list: [[gapL, 27, 7], [16, 22, 16], [gapR, 65, 4], [TOWER, 71, -16], [service, 96, 0], [26, 59, 13], [akzona, 73, 7], [20, 86, 16], [14, 103, 17], [ac, 93, 5, 2017], [college(24), 85, 17], [32, 83, 23], [9, 109, 21], [9, 113, 26], [9, 117, 31], [spire, 22, 2], [jackson, 32, -5], [court, 40, -5],
        [annex, 45, 12, 2012], [hall, 2, 0], [courts, 58, 21, 2013], [jail, 22, 17, 1995]] },
    short: { right: 117, slope: 60, drop: 40, hall: 42,
      list: [[gapL, 27, 7], [gapR, 65, 4], [TOWER, 71, -16], [service, 96, 0], [26, 59, 13], [akzona, 73, 7], [20, 86, 16], [14, 103, 17], [ac, 93, 5, 2017], [college(24), 85, 17], [spire, 22, 2], [jackson, 32, -5], [court, 40, -5],
        [annex, 45, 12, 2012], [hall, 2, 0], [jail, 22, 17, 1995]] },
    // (a window too narrow for wide: the same as far as the Flat Iron, so that nothing stands before the line of the river)
    mid: { right: 160, slope: 60, drop: 48, hall: 32,
      list: [[TOWER, 97, -13], [gapL, 51, 8], [18, 47, 15], [gapR, 91, 6], [flatiron, 137, 3], [service, 122, 4], [34, 80, 14], [22, 134, 13], [akzona, 97, 9], [34, 108, 17], [ac, 118, 9, 2017], [block(12, 6, 'tin', 2), 138, 20], [10, 151, 20], [college(21), 109, 18], [56, 104, 25],
        [spire, 47, 4], [jackson, 57, -3], [court, 62, -4], [annex, 66, 13, 2012], [municipal, 13, 18], [hall, 24, 0], [courts, 78, 22, 2013], [jail, 42, 17, 1995]] },
    wide: { right: 290, slope: 74, drop: 52, hall: 32,
      list: [[TOWER, 97, -13], [arcade, 172, 4], [cambria, 171, -1, 2017], [condo, 155, 3, 2005], [haywood, 155, 10], [phone, 196, -5], [hotel, 220, -6], [indigo, 242, -4, 2009], [24, 262, 11], [9, 283, 16], [9, 287, 21], [9, 291, 26], [basilica, 252, 7], [block(8, 8, 'tin', 2), 213, 3], [flatiron, 137, 3], [service, 122, 4],
        [14, 209, 8], [gapL, 51, 8], [18, 47, 15], [gapR, 91, 6], [34, 80, 14], [36, 134, 13], [26, 166, 10], [24, 188, 10], [44, 208, 11], [deck, 186, 16], [akzona, 97, 9], [34, 108, 17], [block(9, 12, 'clay', 2), 175, 7],
        [ac, 118, 9, 2017], [block(12, 7, 'clay', 4), 162, 13], [block(10, 9, 'tan'), 149, 17], [block(12, 6, 'tin', 2), 138, 20], [block(9, 9, 'brown', 2), 166, 17], [college(21), 109, 18], [88, 104, 25], [28, 188, 25],
        [wing, 238, 14], [arena, 247, 11], [vanderbilt, 226, 2], [16, 224, 17], [54, 234, 21], [market, 236, 16, 2008], [woodfin, 212, 12],
        [spire, 47, 4], [jackson, 57, -3], [court, 62, -4], [annex, 66, 13, 2012], [municipal, 13, 18], [hall, 24, 0], [courts, 78, 22, 2013], [jail, 42, 17, 1995]] },
  };
  PLAN.small = PLAN.short;

  // ---- the town as one picture
  const TILES = /^(roof[LR]?|hip|redroof|rooftile)$/;
  const UP = 62, DOWN = 74; // rows kept above and below the foot line
  function build(W, plan, bare, old, left = 0, cut = false, snow = 0) {
    const h = UP + DOWN, buf = new Uint16Array(W * h).fill(NONE), roof = new Int16Array(W).fill(UP);
    const { slope, drop, list, hall: at0 } = PLAN[plan], year = old === true ? ARRAS - 1 : old || 9999, right = PLAN[plan].right + left, roll = plan === 'wide' || plan === 'mid' ? 3 : 1.8;
    const put = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < h) buf[y * W + x] = c };
    // the rise the town stands on: level under the streets, a long shoulder down to the river on the right
    const hill = (x) => {
      const u = (x - right + 12) / slope;
      return UP + 1 - roll * Math.sin((x - left + 30) / 34) + (u > 0 ? (u * u) / (0.45 + u) * drop : 0);
    };
    const crown = (cx, cy, r, n, far) => { // one tree
      const kind = hash(n, 5) < 0.22 ? 'green' : hash(n, 6) < bare ? 'bare' : 'leaf', odd = kind !== 'green' && hash(n, 8) < 0.26,
        t = TREES.crown(r, kind, !far && hash(n, 7) < 0.4, n, snow && clamp(Math.floor(snow * 3 + hash(n, 9) - 0.4), 0, 3)), X = Math.round(cx), Y = Math.round(cy);
      for (let i = 0; i < t.length; i += 3) {
        const c = t[i + 2];
        put(X + t[i], Y + t[i + 1], c >= TREES.WHITE ? SNOW + (far ? 4 : c - TREES.WHITE + 2) : TREE + (far ? (c === TREES.LIT ? 6 : 7) : odd && c < 2 ? 8 + c : c));
      }
    };
    // trees behind the streets, the buildings, then trees in front, thicker and nearer as the ground falls
    for (let x = -4; x < W + 4; x++) for (let y = Math.max(0, Math.round(hill(x))); y < h; y++) put(x, y, snow > 0.5 ? SNOW + 5 : TREE + 1);
    for (let i = -Math.ceil(left / 5); i * 5 < W + 12; i++) {
      const x = left + i * 5 - 4 + hash(i, 1) * 4;
      crown(x, hill(x) - 1 - hash(i, 2) * 2, 3 + hash(i, 3) * 1.6, i, true)
    }
    for (const [item, x, under, from = 0, to = Infinity] of list) {
      const x0 = x + left, top = at0 + under;
      if (year < from || year >= to) continue;
      if (typeof item === 'number') { // trees among the streets
        if (!cut || x0 + item <= W / 2 - 60) for (let y = top + 3, r = 0; y < Math.min(hill(x0 + item / 2), UP) + 4; y += 3, r++) for (let i = 0; i * 4 < item - 5; i++) {
          const n = i + x * 7 + r * 31; crown(x0 + 3 + i * 4 + (r & 1) + hash(n, 31), y + hash(n, 32) * 1.4, 2.7 + hash(n, 33) * 0.9, n + 400, true);
        }
        continue;
      }
      const b = item !== TOWER ? item : year < ARRAS ? bbt : year < ARRAS + 1 ? frame : arras;
      if (cut && x0 + b.rows[0].length > W / 2 - 60) continue; // the title's lettering is 116 wide, in the middle
      b.rows.forEach((r, y) => {
        for (let x = 0; x < r.length; x++) {
          const c = r[x];
          if (c === '.' || top + y > hill(x0 + x) + 2) continue; // (the ground covers its foot)
          if (x0 + x < W) roof[x0 + x] = Math.min(roof[x0 + x], top + y);
          const open = snow && (y === 0 || (b.rows[y - 1][x] || '.') === '.'), flat = open && y >= (b.mast || 0) && ((r[x - 1] || '.') !== '.' || (r[x + 1] || '.') !== '.'), m = b.key[c],
            shade = m && /R$/.test(m) ? 1 : 0; // snow lies on whatever is open to the sky, not on a mast, and in patches on the tiles
          if (flat && hash(x0 + x, top + y) < 0.35 + snow) {
            put(x0 + x, top + y, SNOW + shade); if (snow > 0.5) put(x0 + x, top + y - 1, SNOW + shade); continue;
          }
          if (snow && TILES.test(m) && hash((x0 + x) >> 1, top + y + 50) < 0.6 * snow) { put(x0 + x, top + y, SNOW + shade); continue }
          put(x0 + x, top + y, c === 'w' || c === 'W' ? (c === 'w' ? WIN : GWIN) + ((hash((x0 + x) >> 1, (top + y) >> 1) * WINS) | 0) : at[b.key[c]])
        }
      });
    }
    for (let row = 0; row * 5 < DOWN; row++) for (let i = -Math.ceil(left / 6); i * 6 < W + 16; i++) {
      const n = row * 131 + i, x = left + i * 6 - 6 + (row & 1) * 3 + hash(n, 11) * 3, y = hill(x) + 3 + row * 5 + hash(n, 12) * 2;
      if (y > h + 6 || (row === 0 && hash(n, 13) < 0.28)) continue;
      crown(x, y, 3.4 + hash(n, 14) * 1.5 + Math.min(1.2, row * 0.25), n + 900, false);
    }
    return { w: W, h, foot: UP, right, roof, buf };
  }

  // ---- its colours
  function colours(put, light) {
    const { P, day, az, low, cloud, snow, leaf, year, hour, flick } = light, sun = day * (1 - 0.75 * cloud), old = year < ARRAS;
    // the town lights up from sunset (19.1 on this clock) and goes out at sunrise (7.5)
    const dark = hour > 12 ? sstep(18.7, 20, hour) : 1 - sstep(6.1, 7.4, hour), warm = lab([0.86, 0.115, 78]), haze = mixLab(P.haze, P.hor, 0.18);
    const wash = (c, face, h, up = 0) => { // the light of the hour on one face, then the air in front of it. up: lit from below
      const on = az * face * 0.85 + (face === 0 ? 0.25 : 0), l = lerp(0.36 + 0.33 * up, 1, day), k = lerp(0.34 + 0.38 * up, 1 + 0.25 * low, day);
      let v = [c[0] * l, c[1] * k, c[2] * k];
      v = on > 0 ? mixLab(v, P.lit, on * sun * (0.2 + 0.42 * low)) : mixLab(v, P.near, -on * 0.34 * day);
      return mixLab(mixLab(v, P.near, 0.1 * (1 - day) * (1 - up)), haze, h * (1 - 0.5 * up * (1 - day)));
    };
    NAMES.forEach((n, i) => {
      const m = (old && OLD[n]) || (year < COPPER && GREEN[n]) || MATS[n], kind = m[5];
      let v = wash(lab(m), m[3], m[4], kind === 'tiles' ? 1 : 0);
      if (kind === 'pale') v[0] += 0.075 * (1 - day);
      if (kind === 'flood') v = mixLab(v, lab([0.42 + 0.42 * m[0], 0.105, 92]), 0.72 * dark);
      if (kind === 'crown') v = mixLab(v, lab([0.42 + 0.42 * m[0], 0.1, 72]), 0.66 * dark);
      if (kind === 'strip') v = mixLab(v, lab([0.8, 0.12, 98]), 0.75 * sstep(0, 0.4, dark));
      if (kind === 'wash') v = mixLab(v, lab([0.62, 0.095, 62]), 0.4 * dark);
      if (kind === 'sign') v = mixLab(v, lab([0.97, 0.02, 95]), 0.95 * dark);
      if (kind === 'lantern') v = mixLab(v, lab([0.88, 0.12, 82]), 0.95 * dark);
      put(SLOT0 + i, v);
    });
    // windows: dark glass by day, a few catching a low sun, then lamps: most of them in the evening, few after midnight
    const h = hour, lit = h > 16 && h < 22 ? 0.72 : h >= 22 ? lerp(0.72, 0.3, (h - 22) / 2) : h < 5 ? 0.24 : 0.5;
    for (let g = 0; g < WINS; g++) {
      let on = hash(g, 77) * 0.98 < lit * dark; if (dark > 0.3 && flick && flick[g]) on = !on;
      const sunny = low * sun * (g % 3 === 0 ? 0.75 : 0.15);
      [[WIN, [0.4, 0.05, 235]], [GWIN, [0.42, 0.07, 155]]].forEach(([at, glass]) => put(at + g,
        on ? mixLab(lab(g % 5 === 4 ? [0.86, 0.05, 105] : [0.85, 0.125, 76 + (g % 3) * 6]), haze, 0.1)
          : mixLab(wash(lab(glass), 0, 0.3), sunny > 0 ? P.lit : warm, sunny)));
    }
    const tr = (c, m, h2) => {
      const l = lerp(0.42, 1, day) * m, k = lerp(0.4, 1, day);
      return mixLab(mixLab([c[0] * l, c[1] * k, c[2] * k], P.near, 0.3 - 0.16 * day), haze, h2)
    };
    const T = [mixLab(tr(leaf[0], 1.12, 0.24), P.lit, 0.12 * sun), tr(leaf[0], 0.88, 0.26), tr(leaf[1], 0.8, 0.28), tr(leaf[2], 1, 0.24),
      tr(leaf[2], 0.76, 0.26), mixLab(tr(leaf[0], 1.25, 0.2), P.lit, 0.1 * sun), tr(leaf[0], 1, 0.46), tr(leaf[1], 0.92, 0.46),
      mixLab(tr(leaf[3], 1.05, 0.22), P.lit, 0.1 * sun), tr(leaf[3], 0.84, 0.25), tr(leaf[1], 0.62, 0.2)];
    T.forEach((c, i) => put(TREE + i, c));
    if (snow) {
      const white = (l, face, h2) => wash(lab([l * (1 - 0.07 * cloud), lerp(0.1, 0.012, day), lerp(252, 90, day)]), face, h2, 0.5 + 0.3 * (1 - day));
      [white(0.98, az < 0 ? -0.5 : 0.5, 0.1), white(0.8, az < 0 ? 1 : -1, 0.16), white(0.95, 0, 0.16), mixLab(white(0.74, 0, 0.2), lab([lerp(0.32, 0.7, day), 0.06, 258]), 0.4),
        white(0.9, 0, 0.42), white(0.88, 0, 0.2)].forEach((c, i) => put(SNOW + i, c));
    }
  }
  return { build, colours, deeper, SLOT0, SLOTS, SNOW, WIN, WINS, PLAN, NONE, ARRAS, COPPER, ERAS, TOWERS: [bbt, frame, arras], era }; // ARRAS: the year without the bank's skin; the new tower stands from the year after
})();

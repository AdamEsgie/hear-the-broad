// ===================================================================================================================
// TREES: every tree in the picture, as lists of pixels, so the town's hill, the near ridge and the bank share one hand.
//   TREES.crown(r, kind, trunk, n, snow)  a tree seen from across the valley, r pixels wide each way: [dx, dy, tone, ...] round
//                                its middle. kind 'leaf' a round head lit from above, 'bare' the same in winter, its top
//                                broken into twigs, 'green' an evergreen that comes to a point. n: no two alike
//                                snow 0..3: how much lies on it, in two tones more, WHITE and BLUE
//   TREES.LIT MID SHADE GREEN GREEN2 TWIG   what a crown's tones mean; the caller maps them to its own colours
//   TREES.PINE, HEAD, SNAG       whole trees that stand on their own: [[dx, dy, tone]] up from the foot
//   TREES.tops(tree, bare, green)  where snow rests on one of those: [[dx, dy]]
// ===================================================================================================================
const TREES = (() => {
  'use strict';
  const { lerp, hash } = PX, LIT = 0, MID = 1, SHADE = 2, GREEN = 3, GREEN2 = 4, TWIG = 5, WHITE = 6, BLUE = 7;

  function crown(r, kind, trunk, n = 0, snow = 0) {
    const green = kind === 'green', bare = kind === 'bare', ry = green ? r * 1.25 : r * 0.9, out = [];
    for (let x = -Math.ceil(r); x <= r; x++) {
      const half = 1.04 - (x / r) ** 2;
      if (half < 0) continue;
      const foot = Math.floor(ry * Math.sqrt(half)); let top = -foot;
      // a bare tree has no smooth outline: twigs stand up out of it, one here, two there, never evenly
      if (bare) top += [-1, 0, 1, 1, 2, 2][(hash(x + 60, n) * 6) | 0];
      if (green) top = Math.max(top, Math.ceil(Math.abs(x) / 0.8 - ry));
      for (let y = top; y <= foot; y++) {
        const d = y - top, shelf = (y + 30 - Math.ceil(-ry)) % 3;
        if (snow && (green ? (shelf === 0 && (snow > 1 ? x < r * [0, 0, 0.2, 0.7][snow] : y < 1 - ry)) || (shelf === 1 && snow > 2 && x < -r * 0.2)
          : d < [0, Math.abs(x + 0.5) < r * 0.45 ? 1 : 0, x < r * 0.5 ? 2 : 1, x < r * 0.5 ? 3 : 2][snow])) { // on the shelves of an evergreen, on top of any other
          out.push(x, y, x > r * 0.35 || d > 2 && !green ? BLUE : WHITE); continue;
        }
        out.push(x, y, green ? (x < 0 && y < ry * 0.3 ? GREEN : GREEN2) : bare && trunk && x === 0 && y > 0 ? TWIG
          : y + x * 0.35 < -ry * 0.28 ? LIT : y > ry * 0.45 ? SHADE : MID);
      }
    }
    return Int8Array.from(out);
  }

  const PINE = [], HEAD = [], SNAG = [];
  for (let n = 0; n < 6; n++) { // evergreens. Tones: 0 lit, 1 shade
    const h = 5 + n, t = [];
    for (let y = 0; y < h; y++) {
      const w = Math.min(3, Math.round(y * 0.42 - (y % 3 === 0 ? 0.6 : 0)));
      for (let x = -w; x <= w; x++) t.push([x, y - h, x < 0 ? 0 : 1]);
    }
    PINE.push(t);
  }
  for (let n = 0; n < 8; n++) { // round heads on a short trunk. Tones: 0 lit, 1 middle, 2 shade
    const r = 2.6 + (n % 4) * 0.75, hh = Math.round(r * 2 + 3), t = [], m = new Map();
    for (let y = hh - 3; y < hh; y++) t.push([0, y - hh, 2]);
    for (let b = 0; b < 6; b++) {
      const cx = (hash(n, b) - 0.5) * r * 1.7, cy = r + 1 + (hash(n, b + 9) - 0.5) * r * 0.8, q = r * (0.55 + 0.3 * hash(n, b + 17));
      for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y < q * q) {
        m.set((Math.round(cy + y) << 6) | (Math.round(cx + x) + 32), x + y < -q * 0.45 ? 0 : x + y > q * 0.6 ? 2 : 1);
      }
    }
    for (const [k, v] of m) t.push([(k & 63) - 32, (k >> 6) - hh, v]);
    HEAD.push(t);
  }
  for (let n = 0; n < 6; n++) { // bare trees: a trunk and limbs that fork once. Tones: 5 trunk, 6 limb
    const h = 9 + n, t = [], line = (x0, y0, x1, y1, c) => {
      const m = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= m; i++) t.push([Math.round(lerp(x0, x1, i / m)), Math.round(lerp(y0, y1, i / m)), c]);
    };
    line(0, 0, 0, -h * 0.55, 5);
    for (let b = 0; b < 5; b++) {
      const a = lerp(-1, 1, b / 4) + (hash(n, b) - 0.5) * 0.3, l = h * (0.42 + 0.2 * hash(n, b + 7)),
        y0 = -h * lerp(0.3, 0.55, hash(n, b + 3)), x1 = Math.sin(a) * l, y1 = y0 - Math.cos(a) * l * 0.9;
      line(0, y0, x1, y1, 6);
      line(x1 * 0.6, lerp(y0, y1, 0.6), x1 * 0.6 + (a > 0 ? 1 : -1) * 2, lerp(y0, y1, 0.6) - 3, 6);
    }
    SNAG.push(t);
  }
  // Where snow comes to rest on a standing tree: every pixel with none of the tree above it, on an evergreen the left end of each
  // tier too. On a bare tree it lies on top of the limbs
  const rest = new Map();
  function tops(t, bare, green) {
    let out = rest.get(t);
    if (!out) {
      const has = new Set(t.map(([x, y]) => x * 100 + y)), open = t.filter(([x, y]) => !has.has(x * 100 + y - 1) || (green && x < 1 && (y + 60) % 3 === 0));
      rest.set(t, (out = [...new Set(open.map(([x, y]) => x + ',' + (bare ? y - 1 : y)))].map((k) => k.split(',').map(Number))));
    }
    return out;
  }
  return { crown, tops, PINE, HEAD, SNAG, LIT, MID, SHADE, GREEN, GREEN2, TWIG, WHITE, BLUE };
})();

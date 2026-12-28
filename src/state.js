// ===================================================================================================================
// STATE: turns what HTB_PLAYER and HTB_RIVER say into what the picture asks for. It keeps no time of its own and starts no sound.
//   RV.now, .first, .ov, .ver     latest hour, first hour on record, the overview; ver changes when rel() would answer anew
//   RV.cal(ms), .clock, .date, .msOf     Asheville's calendar
//   RV.daily(ms), .normals(ms)    one flow a day since 1985; the usual flow for a date
//   RV.rel(k, h)                  log2(flow / normal) of one gauge at an absolute hour, for the ridges. Never waits
//   RV.near(ms)                   asks for the weeks around a place, so that rel() soon knows their hours
//   RV.read(ms, pos)              the readings of that hour: { q, x (times normal), trend, way, when, rain, tu, do, temp } and its weather:
//                                 { airport (rain is the airport's: the river had no gauge), trace, sky, cloud, snow,
//                                 ground, shower (the rain in the picture: 0 while it snows), due (the rain is still on its way),
//                                 lost (its file did not load) }. Only what is loaded: near() sees to that
//   RV.since(k, ms)               the year this reading began, if it is later than ms
//   RV.listen(pos)                once a frame: how loud each voice is, its note and its wave, from the score being played
//   RV.demo(pos, r)               the readings while a demo plays: score.demo's instead of the river's
//   RV.fill(k, r, pos)            a reading as 0 to 1 for its meter
//   RV.who(ms)                    the rare visit that hour belongs to, { kind, from, to, by } or null: the rules of eggs.js on the readings, and
//                                 the nights on the map (data/eggs.json) as they are listed there. For critters.js. Never waits
// ===================================================================================================================
const RV = (() => {
  'use strict';
  const R = HTB_RIVER, P = HTB_PLAYER, H = 36e5, D = 24 * H, KEYS = ['R', 'F', 'A', 'M'], { clamp, lerp, sstep } = PX;
  const V = { H, D, KEYS, NAME: { R: 'Rosman', F: 'Fletcher', A: 'Asheville', M: 'Marshall' }, ver: 0,
    get now() { return R.nowMs }, get first() { return R.firstMs ?? startOf(R.now) }, get ov() { return R.overview } };
  const hourOf = (ms) => Math.floor(ms / H) * H, startOf = (w) => hourOf(Date.parse(w.start));

  // ---- Asheville's calendar, by the quarter hour --------------------------------------------------------------------
  const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], days = new Map();
  V.cal = (ms) => { // { y, mon, mo, d, h, mi, doy, off (hours from UTC) }
    const k = Math.floor(ms / 9e5); let c = days.get(k); if (c) return c;
    const o = {}; for (const p of NY.formatToParts(new Date(k * 9e5))) o[p.type] = p.value;
    c = { y: +o.year, mon: o.month, mo: MONTHS.indexOf(o.month), d: +o.day, h: +o.hour % 24, mi: +o.minute };
    c.doy = Math.round((Date.UTC(c.y, c.mo, c.d) - Date.UTC(c.y, 0, 1)) / D);
    c.off = Math.round((Date.UTC(c.y, c.mo, c.d, c.h, c.mi) - k * 9e5) / H);
    if (days.size > 4000) days.clear(); days.set(k, c); return c;
  };
  V.date = (ms) => { const c = V.cal(ms); return `${c.mon} ${c.d}, ${c.y}` };
  V.clock = (ms, minutes) => { const c = V.cal(ms); return (c.h % 12 || 12) + (minutes ? ':' + String(c.mi).padStart(2, '0') : '') + (c.h < 12 ? ' am' : ' pm') };
  V.msOf = (y, mo, d, h) => { // when it was that hour in Asheville
    const t = Date.UTC(y, mo, d, h + 5), c = V.cal(t);
    return c.h === h ? t : t - (((c.h - h + 36) % 24) - 12) * H;
  };

  // ---- the hours we hold ----------------------------------------------------------------------------------------------
  let weeks = [], rels = new Map(), visits = new Map(), asked = new Set(), nearDay = null, skyDay = null;
  function add(w) {
    if (weeks.some((x) => x.w === w)) return;
    const ms0 = startOf(w); weeks.unshift({ w, ms0, n: w.g.A.q.length, end: ms0 + w.g.A.q.length * H });
    for (const x of weeks.splice(9)) asked.delete(x.ms0); // (the oldest go, and may be asked for again)
    rels = new Map(); visits.clear(); V.ver++;
  }
  function renew() { weeks = []; asked = new Set(); nearDay = null; add(R.now) }
  R.on('now', renew); R.on('archive', renew);
  const RETRY = 5000; // near() is called every frame: a file that cannot be had is asked for again after this many ms, not at the next frame
  V.near = (ms) => {
    const day = Math.floor(ms / D); if (day !== skyDay) { skyDay = day; R.weather(ms) }
    if (day === nearDay || !R.overview) return; nearDay = day;
    for (const t of [ms, ms - 5 * D, ms + 5 * D]) {
      const p = R.plan(R.nearestPlayable(Math.max(V.first, t))); if (asked.has(p.startMs)) continue;
      asked.add(p.startMs); const mine = asked;
      R.hours(p.startMs, p.hours).then((w) => { if (mine === asked) add(w) }, () => setTimeout(() => { mine.delete(p.startMs); nearDay = null }, RETRY));
    }
  };
  const hold = (ms) => weeks.find((x) => ms >= x.ms0 && ms < x.end);
  function raw(k, ms) { // one hour of a gauge or of a reading at Asheville; null: none was taken, undefined: not here (yet)
    const x = hold(ms); if (!x) return undefined;
    return (x.w.g[k] ? x.w.g[k].q : x.w[k])[Math.round((hourOf(ms) - x.ms0) / H)] ?? null;
  }
  const last = (k, ms) => { for (let i = 0; i < 4; i++) { const v = raw(k, ms - i * H); if (v != null) return v } return null };

  // ---- normal, and the picture's ridges ---------------------------------------------------------------------------------
  const usual = new Map();
  V.normals = (ms) => {
    const day = Math.floor((ms - 5 * H) / D); let n = usual.get(day);
    if (!n) { n = HTB_LIVE.normalsFor(new Date(day * D).toISOString().slice(0, 10)); if (usual.size > 3000) usual.clear(); usual.set(day, n) }
    return n;
  };
  V.daily = (ms) => { const o = R.overview, i = o ? Math.floor((ms - o.dayMs) / D) : -1; return i >= 0 && i < o.days ? o.flow[i] : NaN };
  const dayRel = (ms) => { const q = V.daily(ms); return q > 0 ? Math.log2(q / V.normals(ms).A.p50) : NaN };
  V.rel = (k, h) => { // smoothed over three hours, as the engine does; past the latest reading it holds
    const key = h * 4 + KEYS.indexOf(k), known = rels.get(key); if (known !== undefined) return known;
    const at = Math.min(h, V.now / H); let s = 0, n = 0;
    for (let j = at - 1; j <= at + 1; j++) { const q = raw(k, j * H); if (q > 0) { s += q; n++ } }
    let v = n ? Math.log2(s / n / V.normals(at * H)[k].p50) : NaN;
    if (!n && !hold(at * H)) { // no hours here yet: Asheville's daily record stands in, from noon to noon
      const ms = at * H - D / 2, a = dayRel(ms), b = dayRel(ms + D);
      v = lerp(a, b, ((ms - 5 * H) / D) % 1);
    }
    if (rels.size > 30000) rels.clear(); rels.set(key, v); return v; // (NaN: the ridge keeps the height it had)
  };

  // ---- the readings of one hour ---------------------------------------------------------------------------------------------
  const spans = (k) => (R.overview && R.overview.spans[k]) || [];
  V.since = (k, ms) => { const s = k !== 'rain' && spans(k)[0]; return s && ms < s[0] ? V.cal(s[0]).y : null }; // (before the river's rain gauge there is the airport's)

  // ---- the weather of an hour, from the airport (weather.js). Null where nobody knows: that is never taken for a clear sky ----------------
  const GREY = [0, 0.08, 0.2, 0.45, 0.75], NONE = {}, wx = (h) => HTB_WEATHER.at(h) || NONE; // GREY: how grey the light is under a clear sky .. an overcast one
  const fell = (h) => (R.gauged(h) ? raw('rain', h) : wx(h).rain) ?? null; // inches in that hour. The river's own gauge comes first
  function skyOf(h) { // an hour or two without a report: the nearest one there is, and the cloudier of two that are as near
    for (let j = 0; j < 3; j++) { const a = wx(h - j * H).sky ?? null, b = wx(h + j * H).sky ?? null; if (a != null || b != null) return Math.max(a, b) }
    return null;
  }
  function grey(h) {
    const s = skyOf(h), a = wx(h), rain = fell(h) || 0; if (a.snow > 0) return GREY[4];
    if (s != null) return Math.max(GREY[s], rain > 0 ? clamp(Math.sqrt(rain / 0.2), 0.5, 1) : 0); // no rain out of a blue sky
    let wet = 0; for (let j = -4; j <= 3; j++) wet = Math.max(wet, (fell(h + j * H) || 0) * (1 - Math.abs(j) / 7)); // unknown: the clouds gather before a rain and leave after it
    return clamp(Math.sqrt(wet / 0.2), 0, 1);
  }
  let told = null; // the trend as the music last told it: { trend, way, when, ms }. A demo has none of its own, so it stands until the river is back
  V.read = (ms, pos) => {
    ms = Math.min(ms, V.now + 0.999 * H); const h = hourOf(ms), f = (ms - h) / H, next = Math.min(V.now, h + H), n = V.normals(ms), r = { ms, n, q: {}, x: {} };
    const at = (k) => { const a = last(k, h), b = last(k, next); return a == null ? null : lerp(a, b ?? a, f) };
    for (const k of KEYS) { r.q[k] = at(k); r.x[k] = r.q[k] == null ? null : r.q[k] / n[k].p50 }
    if (r.q.A == null) { const a = R.flow(ms); r.q.A = a.cfs; r.x.A = a.cfs == null ? null : a.cfs / a.normal } // (the week is still on its way)
    const before = last('A', h - 24 * H) ?? R.flow(h - 24 * H).cfs;
    r.trend = r.q.A > 0 && before > 0 ? 100 * (r.q.A / before - 1) : null; r.when = 'in 24 hours'; r.way = r.trend > 2 ? 'rise' : r.trend < -2 ? 'fall' : 'flat';
    // In the past the chords follow the engine's own trend, a whole day's move or a climb's. So the page shows that one, and says which day
    const sc = pos && pos.mode === 'past' && pos.score, why = sc && !sc.demo && sc.why[pos.bar];
    if (why && why.trendWhy) told = { trend: sc.meters.trend.value[pos.bar], way: why.trend, when: why.trendWhy.replace(/^.*% /, '').replace(/on \w+ 0?(\d+) (\w+)$/, 'on $2 $1'), ms };
    else if (!(sc && sc.demo && told && Math.abs(told.ms - ms) < 2 * H)) told = null;
    if (told) { r.trend = told.trend; r.way = told.way; r.when = told.when }
    r.tu = at('tu'); r.do = at('do'); r.temp = at('temp'); r.held = !!hold(h); r.lift = [0, 0, 0, 0];
    const a = wx(h), side = f < 0.5 ? h - H : h + H; // the sky changes with the hour and the picture softens that; the light goes from the middle of one to the middle of the next
    r.rain = fell(h); r.airport = !R.gauged(h); r.trace = r.airport && !!a.trace;
    r.sky = skyOf(h); r.cloud = lerp(grey(h), side > V.now ? grey(h) : grey(side), Math.abs(f - 0.5));
    r.snow = a.snow || 0; r.ground = a.ground == null ? 0 : lerp(a.ground, wx(next).ground ?? a.ground, f);
    r.shower = r.snow ? 0 : r.rain || (r.trace ? 0.005 : 0); // (a trace is a drizzle)
    const late = r.airport && !HTB_WEATHER.rain(h, 1); r.due = r.airport ? late && !R.noWeather : !r.held; r.lost = late && R.noWeather; // the rain may still come; its file did not (river.js tries again)
    return r;
  };

  // ---- the rare visitors --------------------------------------------------------------------------------------------------------------------
  // Two rains are not the river's here but always the airport's (wet, wet3), as when the nights on the map were chosen.
  // Each reading is looked up only when a rule comes to it. One whose file is not here yet makes the whole answer null: near() has asked for
  // the days around, and what comes in empties the memory, so the question is put again
  // The two hours before a night on the map are its own: a tap on its clue starts there, and an unlisted visitor would be met in its place
  V.BEFORE = 2 * H;
  const LISTED = Object.entries((window.HTB_DATA || {}).eggs || {}).flatMap(([kind, l]) => l.map(([from, hours, by]) => ({ kind, from, to: from + hours * H, by: by || null })));
  let late = false; R.on('weather', () => visits.clear());
  const usualOn = (ms) => { const c = V.cal(ms); return HTB_LIVE.normalsFor(new Date(Date.UTC(c.y, c.mo, c.d)).toISOString().slice(0, 10)).A.p50 }; // (by Asheville's own date, summer time and all)
  const sky = (h) => { const a = HTB_WEATHER.at(h); if (!a && !HTB_WEATHER.rain(h, 1)) late = true; return a || NONE };
  function hourAt(h) {
    let wet = null; const before = () => (wet = wet || HTB_EGGS.rainBefore(h, (t) => sky(t).rain));
    return {
      get x() { const q = raw('A', h); if (q === undefined && h <= V.now && h >= V.first) late = true; return q > 0 ? q / usualOn(h) : null },
      get sky() { return sky(h).sky }, get rain() { return sky(h).rain }, get trace() { return sky(h).trace }, get fog() { return sky(h).fog }, get ground() { return sky(h).ground },
      get wet() { return before().wet }, get wet3() { return before().wet3 },
    };
  }
  V.who = (ms) => {
    const h = hourOf(ms); if (visits.has(h)) return visits.get(h);
    let v = LISTED.find((e) => h >= e.from && h < e.to) || null;
    if (!v) { late = false; v = HTB_EGGS.run(h, hourAt); if (v && (late || LISTED.some((e) => e.from - V.BEFORE < v.to && v.from < e.to))) v = null } // (a listed night is as long as the list says)
    if (visits.size > 3000) visits.clear(); visits.set(h, v); return v;
  };

  // ---- meters. Flow half way up is normal for the date, trend half way up is no change: the engine's own scales -------------------
  const FIELD = { flow: (r) => r.q.A, trend: (r) => r.trend, rain: (r) => r.rain, mud: (r) => r.tu, oxygen: (r) => r.do, temp: (r) => r.temp };
  V.value = (k, r) => FIELD[k](r);
  // Mud: how far down it has closed a voice's filter, 0 at 2 FNU to 1 at 400: the curve is the engine's (closed() in engine.js), kept here
  // because the page also needs it while a demo plays or time is dragged and no score of the river is at hand
  const open = (t) => (t <= 8 ? 1 + 0.18 * clamp(Math.log2(8 / Math.max(t, 0.5)), 0, 2) : t <= 32 ? Math.sqrt(8 / t) : t <= 45 ? 0.5 : Math.max(0.16, 0.5 * (45 / t) ** 0.55));
  const top = (t) => { const c = open(t), m = Math.min(1, 0.2 + 1.6 * c); return Math.log2((1.8 + 2.4 * c) * m * (1 + 0.25 * clamp(2 * c - 1, 0, 1.36))) + 0.9 * m };
  let air = [7, 11]; // oxygen: from the lowest to the highest of the week that plays, as the engine has it. Kept while no week is there
  const airOf = (w) => { const v = w.do.filter((x) => x != null), a = v.length ? Math.min(...v) : 7; return v.length ? [a, Math.max(a + 1, ...v)] : [7, 11] }, airs = new WeakMap();
  const SCALE = { flow: (v, r) => 0.5 + Math.log2(v / r.n.A.p50) / 6, trend: (v) => 0.5 + Math.log2(1 + v / 100) / 3, rain: (v) => v / 0.3, temp: (v) => v / 30,
    mud: (v) => (Math.max(0, top(2) - top(v)) / (top(2) - top(400))) ** 2, oxygen: (v) => (v - air[0]) / (air[1] - air[0]) };
  V.fill = (k, r, pos) => {
    if (r.demo && r.demo.metric === k) return r.demo.fill;
    const v = V.value(k, r); if (v == null) return null;
    if (k === 'oxygen' && pos.week) { if (!airs.has(pos.week)) airs.set(pos.week, airOf(pos.week)); air = airs.get(pos.week) }
    return clamp(SCALE[k](v, r), 0, 1);
  };
  V.demo = (pos, r) => { // the page moves with the demo's own figures
    const d = pos.score && pos.score.demo; if (!d) return r;
    const s = Math.min(d.valueAt.length - 1, 16 * (pos.bar + pos.frac)), i = Math.floor(s), at = (a) => lerp(a[i], a[Math.min(a.length - 1, i + 1)], s - i);
    const v = at(d.valueAt), e = Object.assign({}, r, { q: Object.assign({}, r.q), x: Object.assign({}, r.x) }), done = s / d.valueAt.length;
    e.demo = { metric: d.metric, value: v, fill: at(d.fillAt), parts: d.parts };
    if (d.metric === 'flow') { // every ridge goes where Asheville goes
      e.x.A = v / r.n.A.p50; e.q.A = v; const by = Math.log2(e.x.A), was = KEYS.map((k) => (r.x[k] > 0 ? Math.log2(r.x[k]) : 0));
      e.lift = was.map((w) => (by - w) * sstep(0, 0.08, done));
    }
    if (d.metric === 'trend') { e.trend = v; e.lift = KEYS.map(() => 1.3 * ((2 * done - 1) ** 2 - 1)) } // down with the falling chords, up with the rising ones
    if (d.metric === 'rain') { e.rain = e.shower = v; e.cloud = 0.9 * sstep(0, 0.1, done); e.sky = null; e.snow = 0; e.trace = false } // (its own sky)
    if (d.metric === 'mud') e.tu = v;
    if (d.metric === 'oxygen') e.do = v;
    if (d.metric === 'temp') e.temp = v;
    return e;
  };

  // ---- the voices, from the score and the player's levels -----------------------------------------------------------------------------
  const byBar = new WeakMap(), voice = { env: [0, 0, 0, 0], all: null, drum: 0, loud: 0, midi: [74, 68, 38, 48], wave: null }, cycles = [0, 1, 2, 3].map(() => new Float32Array(16));
  const barsOf = (score) => {
    let b = byBar.get(score); if (b) return b;
    b = Array.from({ length: score.bars }, () => []); for (const e of score.events) if (e.v < 5 && b[Math.floor(e.b)]) b[Math.floor(e.b)].push(e);
    byBar.set(score, b); return b;
  };
  let was = { score: null, b: 0 }, bass = 0, heardAt = 0;
  function struck(pos) { // the notes begun since the last frame: a spark each, and the length of the voice's wave
    const b = pos.bar + pos.frac, fresh = pos.score !== was.score || b < was.b || b - was.b > 0.5;
    if (!fresh) for (let i = Math.floor(was.b); i <= pos.bar; i++) for (const e of barsOf(pos.score)[i] || []) if (e.b > was.b && e.b <= b) {
      if (typeof e.m === 'number') voice.midi[e.v - 1] = e.m;
      VS.note(e.v - 1, e.m);
    }
    was = { score: pos.score, b };
  }
  function steady(k) { // one cycle of what gauge k's voice sounds like now, held still, so that its ridge ripples and does not flicker
    const b = P.wave(k + 1), out = cycles[k]; if (!b || voice.env[k] < 0.03) return;
    const len = Math.round(HTB_ENGINE.context().sampleRate / (440 * 2 ** ((voice.midi[k] - 69) / 12))); if (len < 16 || len * 2 >= b.length) return;
    let i0 = 1; while (i0 < b.length - len - 1 && !(b[i0 - 1] < 0 && b[i0] >= 0)) i0++; // from where it crosses zero
    if (i0 >= b.length - len - 1) return;
    let top = 1e-6; const one = []; for (let j = 0; j < 16; j++) { const x = b[i0 + Math.floor((j * len) / 16)]; one.push(x); top = Math.max(top, Math.abs(x)) }
    for (let j = 0; j < 16; j++) out[j] += (one[j] / top - out[j]) * 0.5;
  }
  voice.wave = (k, u) => { const x = (((u % 1) + 1) % 1) * 16, i = Math.floor(x), t = x - i, e = t * t * (3 - 2 * t); return cycles[k][i & 15] * (1 - e) + cycles[k][(i + 1) & 15] * e };
  V.listen = (pos) => {
    const l = P.levels(); voice.all = l; voice.drum = l[7]; voice.env = [l[1], l[2], l[3], l[4]];
    // Asheville plays the bass and the chords. Where no bass has sounded for a while, its ridge follows the chords
    bass = Math.max(l[3], bass * Math.exp(-(performance.now() - heardAt) / 1500)); heardAt = performance.now(); if (bass < 0.12) voice.env[2] = Math.max(l[3], 0.8 * l[5]);
    voice.loud = clamp((l[1] + l[2] + l[3] + l[4] + l[5] + l[7]) / 4, 0, 1);
    if (pos.score && P.state.status === 'playing') { struck(pos); for (let k = 0; k < 4; k++) steady(k) }
    return voice;
  };
  renew();
  return V;
})();

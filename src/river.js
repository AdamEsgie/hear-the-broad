/* HTB_RIVER: the one source of data. The newest week (the page's snapshot, then the live gauges) and any week since 1985.
 * No picture, no sound. Plain script; load normals.js, live.js, archive.js and weather.js first (without the archive it knows only now).
 *
 *   .now, .nowMs, .asOf   the newest week; the start of its latest hour; the time of its last reading (ms)
 *   .source, .checked     'snapshot' | 'saved' (an earlier visit) | 'live'; when the gauges last answered (ms, 0: not yet)
 *   .start()              -> Promise, done when the archive's overview is there (or cannot be had; it never rejects). Also asks
 *                         for now, then every 15 minutes while the page is visible or playing: the copy of USGS's answer that the site keeps
 *                         beside the page (tools/update.mjs), and USGS itself if there is none or it is late. A refusal (429) is obeyed
 *   .on(type, fn)         -> off()   'now' (a newer week: fn(week)), 'archive' (the years are there, or days missing from them
 *                         have been filled in: fn(overview)), 'weather' (hours of it came in: HTB_WEATHER.at() knows them)
 *   .firstMs, .overview   the first hour on record; HTB_ARCHIVE.overview (both null until 'archive')
 *   .playable(ms), .nearestPlayable(ms)   is there water at Asheville then; the closest hour worth landing on
 *   .after(ms)            the next hour with water, for playing on
 *   .plan(ms)             -> { startMs, hours, stopMs }   which week to play that hour from, and how far. The record is cut into
 *                         7-day weeks that overlap by a day each side and join at midnight in Asheville, so an hour sounds the
 *                         same however it was reached, and joins fall where the music breathes. The last one ends now
 *   .window(startMs, hours) -> Promise<week>   from the archive with the live hours on top; the last few are kept. In the hours
 *                         without a rain gauge of the river's own its rain is the airport's: this waits for that file, or for its failure
 *   .hours(startMs, hours) -> Promise<week>    the same, but the river's own readings only: it never waits for the weather
 *   .preview(startMs, hours) -> week | null    what can be played at once while window() loads (week.preview is true): those own readings
 *                         if only the rain is late, else the same shape from Asheville's daily means (the other gauges are guesses
 *                         in proportion). The player takes the whole week in at the next bar, so nothing ever waits for the weather
 *   .gauged(ms)           did the river's own rain gauge read that hour? It began on 2 October 2009 and has been out since, for days at
 *                         a time. Where it did not, the airport's hour counts (weather.js)
 *   .weather(ms)          asks for the weather of the days around a place. Call it as often as you like; after a failure it asks again by
 *                         itself. .noWeather: the last try failed
 *   .flow(ms)             -> { cfs, normal, hourly } at Asheville, cfs null where unknown. Never waits: for scrubbing */
(() => {
  'use strict';
  const W = window, HOUR = 36e5, DAY = 24 * HOUR, KEYS = ['R', 'F', 'A', 'M'], WEEK = 168, STEP = 5; // STEP: days from one week's start to the next
  const EVERY = 15 * 6e4, SAVED = 'htb.now.1', HOLE = 36 * HOUR; // HOLE: a longer gap at Asheville is stepped over, not played
  const LATE = 3.5 * HOUR; // the site's copy is made every half hour, and the gauges report once an hour: older than this and something is stuck
  const L = () => W.HTB_LIVE, A = () => W.HTB_ARCHIVE, iso = (ms) => L()._test.isoNY(ms), later = (ms) => new Promise((r) => setTimeout(r, ms));
  const hourOf = (ms) => Math.floor(ms / HOUR) * HOUR, startOf = (w) => hourOf(Date.parse(w.start)), lastOf = (w) => startOf(w) + (w.g.A.q.length - 1) * HOUR;
  const R = { now: null, nowMs: 0, asOf: 0, source: null, checked: 0, firstMs: null, overview: null, get noWeather() { return wx.no > 0 } };
  const fns = { now: new Set(), archive: new Set(), weather: new Set() };
  const tell = (type, x) => fns[type].forEach((f) => { try { f(x) } catch (e) { console.error(e) } });
  R.on = (type, f) => { fns[type].add(f); return () => fns[type].delete(f) };

  // ---- now ------------------------------------------------------------------------------------------------------------
  function adopt(w, source) { // only if it is newer than what we have
    if (!w || !w.g || !(lastOf(w) > R.nowMs)) return;
    mute = silent(w); w = own(w);
    Object.assign(R, { now: w, nowMs: lastOf(w), asOf: L().asOf(w), source });
    for (const [k, x] of kept) if (x.end > startOf(w)) kept.delete(k); // these can be longer now
    if (R.overview) { A().merge(w); R.overview = A().overview } // (done at once, the files are here)
    tell('now', w);
    if (mute) rainNow();
  }
  const seen = (r) => { R.overview = r.overview; R.firstMs = r.firstMs };

  // ---- rain and sky at the airport: NOAA's record, with the National Weather Service for the newest hours (weather.js) ------------------
  const X = () => W.HTB_WEATHER, GAUGE = 'A:03451500:00045', ASKS = !(W.HTB_SAVED || /[?&]snap/.test((W.location || {}).search)); // (a saved copy never asks anybody)
  let mute = false; // the rain gauge of the newest week is silent
  // Silent is what the engine calls it too: no readings at all, or none for over half the week and no rain in the rest. live.js and
  // archive.js write 0 where there was no reading; those are taken out here, so that nobody takes them for a dry hour
  const silent = (w) => { const g = w.gaps && w.gaps[GAUGE]; return !!g && (g.absent || (g.missing_hours > w.rain.length / 2 && !w.rain.some((x) => x > 0))) };
  const own = (w) => (silent(w) ? Object.assign({}, w, { rain: w.rain.map(() => null) }) : w);
  R.gauged = (ms) => (ms >= startOf(R.now) ? !mute : !!R.overview && R.overview.spans.rain.some((s) => ms >= s[0] && ms < s[1]));
  function rained(w) { // the week with the airport's rain in the hours without a gauge; null if that is not here
    const t0 = startOf(w), n = w.rain.length, from = X() && X().rain(t0, n); if (!from) return null;
    const rain = w.rain.map((x, i) => (R.gauged(t0 + i * HOUR) ? x : from[i])), none = rain.filter((x) => x == null).length;
    return Object.assign({}, w, { rain, gaps: Object.assign({}, w.gaps, { [GAUGE]: { missing_hours: none, absent: none === n } }) });
  }
  function rainNow() { // the newest week, if its gauge is silent: the player takes it in as it does any late reading
    const w = mute && rained(R.now); if (w && w.rain.join() !== R.now.rain.join()) { R.now = w; tell('now', w) }
  }
  const wx = { at: 0, no: 0, until: 0, timer: 0 }; // where the weather is wanted; failures in a row, and when to try again
  R.weather = (ms) => {
    if (!X()) return; wx.at = ms; clearTimeout(wx.timer);
    if (Date.now() < wx.until) { wx.timer = setTimeout(R.weather, wx.until - Date.now(), ms); return }
    X().load(ms - 10 * DAY, 20 * 24).then(() => { wx.no = 0; tell('weather') }, () => { // 5 s after a failure, then 10, 20 and so on up to 5 minutes
      if (Date.now() >= wx.until) wx.until = Date.now() + Math.min(3e5, 5000 * 2 ** wx.no++);
      if (wx.at === ms) R.weather(ms);
    });
  };
  const newestSky = () => { if (ASKS && !blocked && X()) X().live().then(() => tell('weather')) }; // (once in 15 minutes at most; it sees to that itself)
  fns.weather.add(rainNow);

  // Each source has its own deadline and its own silence after a refusal. One answer holds 15 days, so the same text also
  // fills the days between the end of the archive files and the live week.
  const sources = { site: { wait: 9000, until: 0, no: 0 }, ogc: { wait: 9000, until: 0, no: 0 }, nwis: { wait: 20000, until: 0, no: 0 } };
  async function get(s, url, o) { // every request to USGS goes through here
    const r = await fetch(url, o), after = r.headers.get('retry-after');
    if (r.status === 429) s.until = Date.now() + 1000 * (+after || (Date.parse(after) - Date.now()) / 1000 || 600); // seconds, or a date
    return r;
  }
  let asking = null, blocked = false, text = '';
  const refresh = () => {
    setTimeout(newestSky, R.checked ? 3000 : 200); // (by then a page that may not ask USGS knows it, and does not try this either. 3 s: past the 15 minutes)
    return (asking = asking || ask().finally(() => { asking = null }));
  };
  async function ask() {
    for (const name of [...(W.HTB_DATA && W.HTB_DATA.now ? ['site'] : []), ...(blocked ? [] : ['ogc', 'nwis'])]) {
      const s = sources[name]; if (Date.now() < s.until) continue;
      let body = '';
      const keep = async (url, o) => {
        const r = await get(s, url, name === 'site' ? { ...o, cache: 'no-cache' } : o); return { ok: r.ok, status: r.status, text: async () => (body = await r.text()) };
      };
      const w = await L().load({ sources: [name], timeoutMs: s.wait, fetch: keep });
      if (w) {
        s.no = 0; text = body; R.checked = Date.now(); if (lastOf(w) === R.nowMs) R.source = 'live';
        adopt(w, 'live'); if (lastOf(w) >= R.nowMs) try { localStorage.setItem(SAVED, JSON.stringify(w)) } catch {}
        if (name === 'site' && Date.now() - L().asOf(w) > LATE) continue;
        return bridge();
      }
      const why = L().lastError || '';
      if (/Content-Security-Policy/.test(why)) blocked = true; // the hosted copy may not ask: play what we have
      if (blocked || /offline/.test(why)) break;
      s.until = Math.max(s.until, Date.now() + Math.min(36e5, 6e4 * 2 ** s.no++));
    }
    if (text) return bridge(); // (the site's copy was late and nobody had a newer one)
  }

  // The archive files end when the site was built. The days since then come from USGS too: up to 15 of them are in the
  // answer we already have; an older build asks for the rest, 45 days at a time, at most four times.
  let bridging = false, filesEnd = 0;
  async function bridge() {
    if (bridging || !R.overview || !text) return;
    bridging = true;
    try {
      for (let asked = 0, before = 0; asked < 4;) {
        const [from, to] = gap(); if (!(from > before)) break; // nothing missing, or the last answer did not help
        before = from; let csv = text; const was = R.overview;
        if (from < Date.now() - 14 * DAY) {
          const z = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z', time = `time=${z(from - DAY)}/${z(Math.min(to + DAY, from + 45 * DAY))}`;
          asked++; await later(1500); if (Date.now() < sources.ogc.until) break;
          const o = { credentials: 'omit', referrerPolicy: 'no-referrer', signal: W.AbortSignal?.timeout?.(30000) };
          const r = await get(sources.ogc, L().urls.ogc.replace('time=P15D', time), o);
          if (!r.ok) break; csv = await r.text();
        }
        for (let end = from + (WEEK - 1) * HOUR, more = true; more; end += WEEK * HOUR) { // laid over the record a week at a time
          await later(30); more = end < to;
          try { const w = L().fromIV(csv, { end: Math.min(end, to) }); if (lastOf(w) < from) break; seen(await A().merge(own(w))); more = more && lastOf(w) >= end } catch { break }
        }
        kept.clear(); if (R.overview !== was) tell('archive', R.overview);
      }
    } catch {} // blocked or offline: the hole stays, and nobody lands in it
    bridging = false; text = '';
  }
  function gap() { // the first stretch after the files' end with no hours at Asheville
    const s = R.overview.spans.A, k = s.findIndex((x, i) => i && s[i - 1][1] >= filesEnd - DAY && x[0] > s[i - 1][1]);
    return k > 0 ? [s[k - 1][1], s[k][0]] : [0, 0];
  }

  let started = null, awake = false, misses = 0;
  function watch() {
    const years = () => { if (!R.overview) R.start() }; // (they did not come the first time)
    const wanted = () => !document.hidden || W.HTB_PLAYER?.state.status === 'playing', back = () => { years(); if (Date.now() - R.checked > EVERY) refresh() };
    awake = true; refresh(); setInterval(() => { if (wanted()) { refresh(); years() } }, EVERY); W.addEventListener('online', back);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) back() });
  }
  R.start = () => (started = started || (async () => {
    if (!awake) watch();
    try {
      const r = await A().ready(); filesEnd = r.lastMs + HOUR; seen(r); seen(await A().merge(R.now));
      tell('archive', R.overview); bridge();
    } catch { started = null; if (++misses < 4) setTimeout(R.start, misses * 15000) } // (and so does a jump into those years)
  })());

  // ---- where can one land -------------------------------------------------------------------------------------------------
  const spans = () => (R.overview ? R.overview.spans.A : [[startOf(R.now), R.nowMs + HOUR]]);
  R.playable = (ms) => ms < R.nowMs + HOUR && spans().some((s) => ms >= s[0] && ms < s[1]);
  R.nearestPlayable = (ms) => {
    ms = Math.min(hourOf(ms), R.nowMs); if (R.playable(ms)) return ms;
    const s = spans(), k = s.findIndex((x) => x[0] > ms), next = k < 0 ? Infinity : s[k][0], had = s[(k < 0 ? s.length : k) - 1];
    const back = had ? Math.max(had[0], had[1] - DAY) : -Infinity; // a day to listen to before the gap
    return ms - back < next - ms ? back : next;
  };
  R.after = (ms) => { const s = spans().find((x) => x[1] > ms); return s ? Math.max(ms, s[0]) : ms };

  // ---- which week to play an hour from --------------------------------------------------------------------------------------
  const midnight = (day) => { const t = R.overview.dayMs + day * DAY; return t - +iso(t).slice(11, 13) * HOUR }; // (dayMs is a winter midnight: 1 am in summer)
  R.plan = (ms) => {
    const end = R.nowMs + HOUR; if (!R.overview) return { startMs: startOf(R.now), hours: R.now.g.A.q.length, stopMs: end };
    const short = (k) => end - midnight(STEP * k) < 72 * HOUR; // week k would be under three days long: the one before it runs on to now
    let day = Math.floor((ms - R.overview.dayMs) / DAY); if (midnight(day + 1) <= ms) day++;
    let k = Math.max(0, Math.floor((day - 1) / STEP)); while (k > 0 && short(k)) k--;
    const startMs = midnight(STEP * k), last = short(k + 1), s = spans();
    let stopMs = last ? end : midnight(STEP * (k + 1) + 1);
    for (let j = s.findIndex((x) => ms < x[1]); j >= 0 && j < s.length && s[j][1] < stopMs; j++) if (!s[j + 1] || s[j + 1][0] - s[j][1] > HOLE) { stopMs = s[j][1]; break }
    return { startMs, hours: last ? (end - startMs) / HOUR : WEEK, stopMs };
  };

  // ---- weeks ---------------------------------------------------------------------------------------------------------------
  const kept = new Map(); // 'hour+hours' -> { end, week: Promise, got: that week, whole: Promise of it with the airport's rain }, the least recently used first
  const isNow = (startMs, hours) => startMs === startOf(R.now) && hours === R.now.g.A.q.length, keyOf = (startMs, hours) => startMs / HOUR + '+' + hours;
  function keep(startMs, hours) {
    const key = keyOf(startMs, hours); let x = kept.get(key);
    if (x) kept.delete(key);
    else {
      x = { end: startMs + hours * HOUR, got: null, whole: null, week: A() ? A().window(startMs, hours) : Promise.reject(new Error('no archive')) };
      x.week.then((w) => { x.got = w }, () => { if (kept.get(key) === x) kept.delete(key) });
    }
    kept.set(key, x); if (kept.size > 6) kept.delete(kept.keys().next().value);
    return x;
  }
  R.hours = (startMs, hours = WEEK) => { startMs = hourOf(startMs); return isNow(startMs, hours) ? Promise.resolve(R.now) : keep(startMs, hours).week };
  R.window = (startMs, hours = WEEK) => {
    startMs = hourOf(startMs); if (isNow(startMs, hours)) return Promise.resolve(R.now);
    const x = keep(startMs, hours); return (x.whole = x.whole || whole(x, startMs, hours));
  };
  async function whole(x, startMs, hours) {
    const sky = X() ? X().load(startMs, hours).then(() => true, () => false) : false, w = await x.week; // (asked for together)
    if (w.rain.every((_, i) => R.gauged(startMs + i * HOUR))) return w;
    if (!(await sky)) x.whole = null; // no rain then, as if nobody knew; asked for again the next time
    return rained(w) || w;
  }
  R.preview = (startMs, hours = WEEK) => {
    startMs = hourOf(startMs);
    const had = kept.get(keyOf(startMs, hours)), w = had && had.got; if (w) return silent(w) ? Object.assign({}, w, { preview: true }) : w; // only the rain is late. (With some of its own the week plays as it is)
    const o = R.overview; if (!o) return null;
    const start = iso(startMs), end = iso(startMs + (hours - 1) * HOUR), hour0 = +start.slice(11, 13), normalsDate = iso(startMs + (hours >> 1) * HOUR).slice(0, 10);
    const normals = L().normalsFor(normalsDate), none = Array(hours).fill(null), x = none.map((_, i) => R.flow(startMs + i * HOUR, true).cfs / normals.A.p50), g = {};
    for (const k of KEYS) {
      const from = o.spans[k][0] ? o.spans[k][0][0] : Infinity;
      g[k] = Object.assign({}, R.now.g[k], { q: x.map((v, i) => (v > 0 && startMs + i * HOUR >= from ? v * normals[k].p50 : null)) });
    }
    const year = (startMs - Date.UTC(2000, 0, 22)) / DAY / 365.25, temp14 = 14.3 - 9.6 * Math.cos(2 * Math.PI * year); // the river's usual year: only to pick a scale
    return { key: 'preview-' + startMs / HOUR + '+' + hours, preview: true, label: '', start, end, hour0, normalsDate, normals, g, gaps: {}, temp14, temp14Days: 0,
      t0: Math.round((Date.parse(start.slice(0, 10) + 'T00:00Z') - Date.UTC(2026, 0, 1)) / DAY) * 24 + hour0, temp: none, do: none, tu: none, cond: none, rain: none.map(() => 0) };
  };

  // ---- one number, at once ---------------------------------------------------------------------------------------------------
  R.flow = (ms, daily) => {
    const h = hourOf(Math.min(ms, R.nowMs)), o = R.overview;
    for (const w of daily ? [] : [R.now, ...[...kept.values()].map((x) => x.got)]) {
      const cfs = w && h >= startOf(w) ? w.g.A.q[(h - startOf(w)) / HOUR] : null;
      if (cfs != null) return { cfs, normal: w.normals.A.p50, hourly: true };
    }
    if (!o) return { cfs: null, normal: R.now.normals.A.p50, hourly: false };
    const x = Math.max(0, (h - o.dayMs) / DAY - 0.5), i = Math.min(o.days - 1, Math.floor(x)), a = o.flow[i], b = o.flow[Math.min(o.days - 1, i + 1)];
    const cfs = b === b ? a + (b - a) * (x - i) : a; // from noon to noon
    return { cfs: cfs === cfs ? cfs : null, normal: o.normal[i], hourly: false };
  };

  W.HTB_RIVER = R;
  try { X().addRecent(W.HTB_DATA.weeks.snapshot.weather) } catch {} // the sky of the saved week
  adopt(W.HTB_DATA && W.HTB_DATA.weeks.snapshot, 'snapshot');
  try { adopt(JSON.parse(localStorage.getItem(SAVED)), 'saved') } catch {}
})();

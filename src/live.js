/* HTB_LIVE: the river right now, built in the browser. Fetches the last 15 days of USGS readings for the four gauges
 * and builds the same week object the page embeds (as an older Python script did), so the
 * page can swap it in for its snapshot. Plain script, no dependencies; needs window.HTB_NORMALS (normals.js) first.
 *
 *   HTB_LIVE.load(opts)        -> Promise<week | null>   never rejects; null on CSP block, network, timeout, bad data
 *   HTB_LIVE.fromIV(src, opts) -> week                   throws on bad data. src: legacy NWIS IV JSON (object or text),
 *                                                         OGC API CSV text or GeoJSON, or an array of these (merged)
 *   HTB_LIVE.normalsFor('YYYY-MM-DD') -> {R,F,A,M: {p10,p25,p50,p75,p90,years}}
 *   HTB_LIVE.asOf(week)        -> ms of the last reading the week plays (works for the embedded snapshot too)
 *   HTB_LIVE.lastError         -> why the last load() returned null (string), for debugging
 * load opts: timeoutMs (6000), sources (['ogc', 'nwis']; 'site' is the copy beside the page), fetch (a fetch function), now (ms), debug (console.warn)
 * fromIV opts: now (ms, for `generated`), end (ms or ISO: cap the window end, for comparing two fetches), source
 *
 * Binning rules (that older script's; it is not in the repo): hourly means of the 15-minute readings in [h, h+1) America/New_York; precipitation
 * is the hourly sum, missing = 0. The window is the 168 hours ending at the latest hour whose :45 reading exists at
 * all four discharge gauges (one that stopped over 6 hours before Asheville does not hold the others up). Bins run over a 24 h pad each side so an edge gap interpolates from real neighbours;
 * gaps of <= 6 h are filled linearly, a trailing gap of <= 2 h (reporting lag) holds the last value, longer gaps stay
 * null (the engine rests that voice). Rounding replicates Python's round() (half-to-even on the exact binary value).
 * One deliberate difference: hours are absolute here, while the older script does wall-clock arithmetic, so in the two weeks
 * a year that span a DST change its window is shifted one hour; this one stays the latest 168 real hours. */
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;
  var HOUR = 3600000, DAY = 24 * HOUR, N = 168, PAD = 24, MAX_INTERP = 6, MAX_HOLD = 2;
  var GAUGES = { // area mi2, gauge elevation ft, river mile above the mouth
    R: { id: '03439000', name: 'Rosman', area: 67.9, elev: 2174.0, mile: 212.7 },
    F: { id: '03447687', name: 'Fletcher', area: 640, elev: 2032.8, mile: 161.7 },
    A: { id: '03451500', name: 'Asheville', area: 945, elev: 1949.9, mile: 142.3 },
    M: { id: '03453500', name: 'Marshall', area: 1332, elev: 1646.5, mile: 123.5 },
  };
  var KEYS = ['R', 'F', 'A', 'M'], AVL = GAUGES.A.id;
  // Asheville water quality: [week field, USGS parameter, decimals the bins keep before r3()]
  var WQ = [['temp', '00010', 2], ['do', '00300', 2], ['tu', '63680', 1], ['cond', '00095', 1], ['rain', '00045', 2]];
  var PARAMS = ['00060'].concat(WQ.map(function (x) { return x[1]; }));
  var OGC = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items';
  var NWIS = 'https://waterservices.usgs.gov/nwis/iv/'; // legacy WaterServices, decommissioning planned for Q1 2027
  var SITES = KEYS.map(function (k) { return GAUGES[k].id; });
  var URLS = {
    site: 'data/now/river.csv', // the answer to the next one, kept beside the page and at most an hour or so old (tools/update.mjs). Only where the build found one
    // one request: discharge at the four gauges plus everything at Asheville, 15 days, CSV (about 46 kB gzipped)
    ogc: OGC + '?f=csv&skipGeometry=true&limit=50000&time=P15D' +
      '&properties=time_series_id,monitoring_location_id,parameter_code,time,value' +
      '&monitoring_location_id=' + SITES.map(function (s) { return 'USGS-' + s; }).join(',') +
      '&parameter_code=' + PARAMS.join(',') +
      '&filter=' + encodeURIComponent("monitoring_location_id='USGS-" + AVL + "' OR parameter_code='00060'"),
    nwis: NWIS + '?format=json&sites=' + SITES.join(',') + '&parameterCd=' + PARAMS.join(',') + '&period=P15D&siteStatus=all',
  };

  // ---- Python round(): correctly rounded on the exact binary value, ties to even ---------------------------------
  function pyRound(x, nd) {
    if (x == null || !isFinite(x) || x === 0) return x;
    var neg = x < 0, a = neg ? -x : x;
    if (a >= 1e21) return x;
    var exact = a.toFixed(100), dot = exact.indexOf('.'), frac = exact.slice(dot + 1);
    var r;
    if (frac.charAt(nd) === '5' && /^0*$/.test(frac.slice(nd + 1))) { // an exact tie: keep the even neighbour
      var trunc = exact.slice(0, nd ? dot + 1 + nd : dot), last = +trunc.charAt(trunc.length - 1);
      r = last % 2 === 0 ? +trunc : +a.toFixed(nd); // toFixed rounds an exact tie away from zero
    } else r = +a.toFixed(nd);
    return neg ? -r : r;
  }
  function r3(x) { // three decimals, as that script rounds
    if (x == null) return null;
    var a = Math.abs(x);
    return a >= 100 ? pyRound(x, 0) : a >= 10 ? pyRound(x, 1) : pyRound(x, 2);
  }

  // ---- America/New_York via Intl --------------------------------------------------------------------------------
  var NYF = null, WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function ny(t) { // -> { y, mo, d, h, mi, s, off (minutes east of UTC), wd }
    NYF = NYF || new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric',
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    var p = {};
    NYF.formatToParts(new Date(t)).forEach(function (x) { p[x.type] = x.value; });
    var o = { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
    o.off = Math.round((Date.UTC(o.y, o.mo - 1, o.d, o.h, o.mi, o.s) - Math.floor(t / 1000) * 1000) / 60000);
    o.wd = new Date(Date.UTC(o.y, o.mo - 1, o.d)).getUTCDay();
    return o;
  }
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  function offStr(off) { var a = Math.abs(off); return (off < 0 ? '-' : '+') + p2(Math.floor(a / 60)) + ':' + p2(a % 60); }
  function isoNY(t, minutesOnly) { // Python datetime.isoformat() in America/New_York
    var o = ny(t);
    return o.y + '-' + p2(o.mo) + '-' + p2(o.d) + 'T' + p2(o.h) + ':' + p2(o.mi) + (minutesOnly ? '' : ':' + p2(o.s)) + offStr(o.off);
  }
  function dateNY(t) { var o = ny(t); return o.y + '-' + p2(o.mo) + '-' + p2(o.d); }
  function labelNY(t) { var o = ny(t); return WD[o.wd] + ' ' + p2(o.d) + ' ' + MON[o.mo - 1] + ' ' + p2(o.h) + ':' + p2(o.mi); }
  function tzName(t) { var off = ny(t).off; return off === -240 ? 'EDT' : off === -300 ? 'EST' : 'UTC' + offStr(off); }

  // ---- normals (normals.js) -------------------------------------------------------------------------------------
  var NROWS = null;
  function normalRows() {
    if (NROWS) return NROWS;
    var T = W.HTB_NORMALS;
    if (!T || !T.d || !T.y) throw new Error('HTB_NORMALS missing (load normals.js before live.js)');
    NROWS = {};
    KEYS.forEach(function (k) {
      var d = T.d[k], yrs = [], rows = [], prev = [0, 0, 0, 0, 0];
      T.y[k].forEach(function (yr) { for (var i = 0; i < yr[1]; i++) yrs.push(yr[0]); });
      for (var r = 0; r < 366; r++) {
        prev = prev.map(function (v, c) { return v + d[r * 5 + c]; });
        rows.push(prev.concat([yrs[r]]));
      }
      if (rows.length !== 366 || yrs.length !== 366) throw new Error('HTB_NORMALS malformed');
      NROWS[k] = rows;
    });
    return NROWS;
  }
  function normalsFor(date) { // 'YYYY-MM-DD' -> the normals for that date
    var rows = normalRows(), T = W.HTB_NORMALS, y = +date.slice(0, 4), mo = +date.slice(5, 7), d = +date.slice(8, 10);
    var md = date.slice(5, 10), leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    var idx = Math.round((Date.UTC(2028, mo - 1, d) - Date.UTC(2028, 0, 1)) / DAY), out = {};
    KEYS.forEach(function (k) {
      var row = (leap && T.leap && T.leap[k] && T.leap[k][md]) || rows[k][idx];
      out[k] = { p10: row[0] / 10, p25: row[1] / 10, p50: row[2] / 10, p75: row[3] / 10, p90: row[4] / 10, years: row[5] };
    });
    return out;
  }

  // ---- parsing: -> { 'site|param': [[ms, value], ...] in time order } ---------------------------------------------
  var TRE = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(\.\d+)?)?\s*(Z|[+-]\d\d:?\d\d)$/;
  function parseTime(s) {
    var m = TRE.exec(String(s).trim());
    if (!m) return NaN;
    var off = 0;
    if (m[8] !== 'Z') { var z = m[8].replace(':', ''); off = (z[0] === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(3, 5)); }
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) + Math.round(+(m[7] || 0) * 1000) - off * 60000;
  }
  function parseVal(s) { // as Python's float(), and -999 or less is no data
    if (s == null) return null;
    s = String(s).trim();
    if (!s) return null;
    var x = Number(s);
    return isFinite(x) && x > -999 ? x : null;
  }
  function addBlock(blocks, key, id, t, x) {
    var b = blocks[key] || (blocks[key] = { order: [], pts: {} });
    if (!b.pts[id]) { b.pts[id] = []; b.order.push(id); }
    if (t === t && x != null) b.pts[id].push([t, x]);
  }
  function longest(blocks) { // per (site, param) keep the longest series (first one on a tie)
    var out = {};
    Object.keys(blocks).forEach(function (key) {
      var best = [];
      blocks[key].order.forEach(function (id) { if (blocks[key].pts[id].length > best.length) best = blocks[key].pts[id]; });
      if (best.length) out[key] = best;
    });
    return out;
  }
  function fromNWIS(d) {
    var blocks = {};
    d.value.timeSeries.forEach(function (ts) {
      var key = ts.sourceInfo.siteCode[0].value + '|' + ts.variable.variableCode[0].value;
      (ts.values || []).forEach(function (vals, bi) {
        addBlock(blocks, key, 'b' + bi, NaN, null);
        (vals.value || []).forEach(function (v) { addBlock(blocks, key, 'b' + bi, parseTime(v.dateTime), parseVal(v.value)); });
      });
    });
    return longest(blocks);
  }
  function siteOf(id) { return String(id).replace(/^USGS-/, ''); }
  function fromCSV(text) {
    var lines = text.split(/\r?\n/), unq = function (c) { return c.length > 1 && c[0] === '"' ? c.slice(1, -1).replace(/""/g, '"') : c; };
    var head = lines[0].split(',').map(unq), ix = function (n) { return head.indexOf(n); };
    var iS = ix('monitoring_location_id'), iP = ix('parameter_code'), iT = ix('time'), iV = ix('value'), iI = ix('time_series_id');
    if (iS < 0 || iP < 0 || iT < 0 || iV < 0) throw new Error('unexpected CSV columns: ' + head.join(','));
    var blocks = {};
    for (var i = 1; i < lines.length; i++) {
      if (!lines[i]) continue;
      var c = lines[i].split(',').map(unq);
      addBlock(blocks, siteOf(c[iS]) + '|' + c[iP], iI < 0 ? '-' : c[iI], parseTime(c[iT]), parseVal(c[iV]));
    }
    return longest(blocks);
  }
  function fromGeoJSON(d) {
    var blocks = {};
    d.features.forEach(function (f) {
      var p = f.properties || {};
      addBlock(blocks, siteOf(p.monitoring_location_id) + '|' + p.parameter_code, p.time_series_id || '-', parseTime(p.time), parseVal(p.value));
    });
    return longest(blocks);
  }
  function parseAny(src) {
    if (Array.isArray(src)) { // several responses: union per (site, param), a later one wins a duplicate timestamp
      var all = {};
      src.forEach(function (s) {
        var one = parseAny(s);
        Object.keys(one).forEach(function (k) { var m = all[k] || (all[k] = new Map()); one[k].forEach(function (p) { m.set(p[0], p); }); });
      });
      var out = {};
      Object.keys(all).forEach(function (k) { out[k] = Array.from(all[k].values()); });
      return out;
    }
    if (typeof src === 'string') {
      var s = src.replace(/^﻿/, '').trim();
      if (s[0] === '{') return parseAny(JSON.parse(s));
      return fromCSV(s);
    }
    if (src && src.value && src.value.timeSeries) return fromNWIS(src);
    if (src && src.type === 'FeatureCollection') return fromGeoJSON(src);
    throw new Error('unrecognised data');
  }
  function sortAll(S) {
    Object.keys(S).forEach(function (k) { S[k].sort(function (a, b) { return a[0] - b[0]; }); }); // stable
    return S;
  }

  // ---- the latest complete hour, and the hourly bins -------------------------------------------------------------
  function lastT(pts) { var m = -Infinity; for (var i = 0; i < pts.length; i++) if (pts[i][0] > m) m = pts[i][0]; return m; }
  function endHourOf(t) { // the latest local hour whose :45 reading exists (NY offsets are whole hours)
    var h = t - (((t % HOUR) + HOUR) % HOUR);
    return Math.floor((t - h) / 60000) >= 45 ? h : h - HOUR;
  }
  function sum(b) { var s = 0; for (var i = 0; i < b.length; i++) s += b[i]; return s; } // Python 3.9 sum(): plain left to right
  function binSeries(pts, start, n, code) {
    var s0 = start - PAD * HOUR, nn = n + 2 * PAD, lo = PAD, hi = PAD + n, bins = [], k, i;
    for (k = 0; k < nn; k++) bins.push([]);
    if (!pts || !pts.length) { // a series that is absent: it is all rest (rain: dry)
      var none = [];
      for (k = lo; k < hi; k++) none.push(code === '00045' ? 0 : null);
      return [none, { missing_hours: n, absent: true }];
    }
    pts.forEach(function (p) { var j = Math.floor((p[0] - s0) / HOUR); if (j >= 0 && j < nn) bins[j].push(p[1]); });
    var lastK = Math.floor((lastT(pts) - s0) / HOUR), partial = 0;
    for (k = lo; k < Math.min(hi, lastK + 1); k++) if (bins[k].length > 0 && bins[k].length < 4) partial++;
    if (code === '00045') {
      var r0 = bins.map(function (b) { return pyRound(sum(b), 2); }), miss = 0;
      for (k = lo; k < hi; k++) if (!bins[k].length) { r0[k] = 0; miss++; }
      return [r0.slice(lo, hi), { missing_hours: miss, filled_zero: miss, partial_hours: partial }];
    }
    var r = bins.map(function (b) { return b.length ? sum(b) / b.length : null; });
    var rec = { missing_hours: 0, interpolated: 0, held: 0, null: 0, longest_gap_h: 0, partial_hours: partial };
    for (k = lo; k < hi; k++) if (r[k] == null) rec.missing_hours++;
    k = 0;
    while (k < nn) {
      if (r[k] != null) { k++; continue; }
      var j = k;
      while (j < nn && r[j] == null) j++;
      var run = j - k, inwin = 0;
      for (i = k; i < j; i++) if (i >= lo && i < hi) inwin++;
      rec.longest_gap_h = Math.max(rec.longest_gap_h, inwin);
      if (k > 0 && j < nn && run <= MAX_INTERP) {
        var a = r[k - 1], b = r[j];
        for (i = k; i < j; i++) r[i] = a + (b - a) * (i - k + 1) / (run + 1);
        rec.interpolated += inwin;
      } else if (k > 0 && j === nn && k > lastK && inwin <= MAX_HOLD) {
        for (i = k; i < j; i++) r[i] = r[k - 1];
        rec.held += inwin;
      } else rec.null += inwin;
      k = j;
    }
    return [r.slice(lo, hi), rec];
  }

  // ---- the week object ----------------------------------------------------
  function build(S, opts) {
    opts = opts || {};
    var ends = {}, end = Infinity;
    KEYS.forEach(function (k) {
      var id = GAUGES[k].id + '|00060', pts = S[id] = (S[id] || []).filter(function (p) { return p[1] > 0; }); // (nought or less is a gauge out of order: this river does not dry up)
      ends[k] = pts && pts.length ? lastT(pts) : -Infinity;
    });
    if (ends.A === -Infinity) throw new Error('no discharge readings for ' + GAUGES.A.name);
    KEYS.forEach(function (k) { if (ends[k] > ends.A - MAX_INTERP * HOUR) end = Math.min(end, endHourOf(ends[k])); }); // one that has been silent for longer rests, and now goes on without it
    if (opts.end != null) { // cap the window's last hour (testing: compare two fetches over the same hours)
      var cap = typeof opts.end === 'number' ? opts.end : parseTime(opts.end);
      if (cap === cap) end = Math.min(end, cap - (((cap % HOUR) + HOUR) % HOUR));
    }
    var start = end - (N - 1) * HOUR, so = ny(start), now = opts.now != null ? +opts.now : Date.now();
    var t0 = Math.round((Date.UTC(so.y, so.mo - 1, so.d) - Date.UTC(2026, 0, 1)) / DAY) * 24 + so.h;
    var w = {
      key: 'live-' + isoNY(end).slice(0, 13), live: true,
      label: 'Latest 7 days: ' + labelNY(start) + ' to ' + labelNY(end) + ' ' + tzName(end) + ' ' + ny(end).y,
      start: isoNY(start), end: isoNY(end), hour0: so.h, t0: t0,
      normalsDate: dateNY(start + (N >> 1) * HOUR), generated: isoNY(now, true), g: {}, gaps: {},
    };
    KEYS.forEach(function (k) {
      var G = GAUGES[k], bs = binSeries(S[G.id + '|00060'], start, N, '00060');
      w.g[k] = { id: G.id, name: G.name, area: G.area, elev: G.elev, mile: G.mile, q: bs[0].map(function (x) { return x == null ? null : pyRound(x, 1); }) };
      w.gaps[k + ':' + G.id + ':00060'] = bs[1];
    });
    // the 14-day mean water temperature at Asheville (raw readings in [end+1h-14d, end+1h))
    var tp = S[AVL + '|00010'] || [], tEnd = end + HOUR, tBeg = tEnd - 14 * DAY, sel = [], tLo = Infinity, tHi = -Infinity;
    tp.forEach(function (p) {
      if (p[0] >= tBeg && p[0] < tEnd) { sel.push(p[1]); tLo = Math.min(tLo, p[0]); tHi = Math.max(tHi, p[0]); }
    });
    WQ.forEach(function (q) {
      var bs = binSeries(S[AVL + '|' + q[1]], start, N, q[1]);
      w[q[0]] = bs[0].map(q[1] === '00045' ? function (x) { return pyRound(x || 0, 2); } : function (x) { return r3(x == null ? null : pyRound(x, q[2])); });
      w.gaps['A:' + AVL + ':' + q[1]] = bs[1];
    });
    var tw = w.temp.filter(function (x) { return x != null; });
    w.temp14 = sel.length ? pyRound(sum(sel) / sel.length, 2) : tw.length ? pyRound(sum(tw) / tw.length, 2) : null;
    w.temp14Days = sel.length ? Math.round((tHi - tLo) / DAY * 10) / 10 : 0; // how much of the 14 days had readings
    w.normals = normalsFor(w.normalsDate);
    w.latest = isoNY(end + 45 * 60000); // the last reading the week plays (the :45 of its last hour)
    w.lastObs = {};
    KEYS.forEach(function (k) { w.lastObs[k] = ends[k] === -Infinity ? null : isoNY(ends[k]); });
    w.source = opts.source || 'file';
    w.fetched = isoNY(now, true);
    return w;
  }
  function fromIV(src, opts) { return build(sortAll(parseAny(src)), opts); }
  function asOf(w) { return w.latest ? parseTime(w.latest) : parseTime(w.end) + 45 * 60000; }

  // ---- load(): fetch with a hard deadline, try the OGC API then the legacy service, never throw --------------------
  var API = { lastError: null };
  function load(opts) {
    opts = opts || {};
    var timeoutMs = opts.timeoutMs || 6000, sources = opts.sources || ['ogc', 'nwis'];
    var doFetch = opts.fetch || (typeof fetch === 'function' ? fetch.bind(W) : null);
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, done = false, timer = null;
    var cspHit = false, onCsp = function (e) { if (/usgs\.gov/.test(e.blockedURI || '')) cspHit = true; };
    var doc = W.document;
    if (doc && doc.addEventListener) doc.addEventListener('securitypolicyviolation', onCsp);
    var why = function (m) { API.lastError = m; if (opts.debug) try { console.warn('[HTB_LIVE] ' + m); } catch (e) {} };
    var tick = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    async function attempt(name) {
      var res = await doFetch(URLS[name], { signal: ctl ? ctl.signal : undefined, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error(name + ' HTTP ' + res.status);
      var text = await res.text();
      if (done) throw new Error('late');
      var w = fromIV(text, { source: name === 'nwis' ? 'usgs-nwis-iv' : 'usgs-ogc-api', now: opts.now });
      w.bytes = text.length;
      return w;
    }
    async function run() {
      if (!doFetch) throw new Error('no fetch');
      if (W.navigator && W.navigator.onLine === false) throw new Error('offline');
      normalRows();
      var errs = [];
      for (var i = 0; i < sources.length && !done; i++) {
        try { return await attempt(sources[i]); } catch (e) {
          errs.push(String(e && e.message || e));
          if (done) break;
          if (e && e.name === 'TypeError') { await tick(30); if (cspHit) { errs.push('blocked by Content-Security-Policy'); break; } }
        }
      }
      throw new Error(errs.join('; ') || 'no source');
    }
    var deadline = new Promise(function (res) {
      timer = setTimeout(function () { if (!done) why('timeout after ' + timeoutMs + ' ms'); done = true; try { ctl && ctl.abort(); } catch (e) {} res(null); }, timeoutMs);
    });
    var work = run().then(function (w) { return w; }, function (e) { if (!done) why(String(e && e.message || e)); return null; });
    return Promise.race([work, deadline]).then(function (w) {
      done = true; clearTimeout(timer);
      if (doc && doc.removeEventListener) doc.removeEventListener('securitypolicyviolation', onCsp);
      if (w) API.lastError = null;
      return w;
    });
  }

  API.load = load; API.fromIV = fromIV; API.normalsFor = normalsFor; API.asOf = asOf; API.urls = URLS;
  API._test = { pyRound: pyRound, r3: r3, isoNY: isoNY, parseTime: parseTime, binSeries: binSeries };
  W.HTB_LIVE = API;
})();

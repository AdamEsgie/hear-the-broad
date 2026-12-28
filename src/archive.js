/* HTB_ARCHIVE: any week the four gauges have on file, from October 1985 on. Reads the small files tools/archive.mjs writes
 * (data/archive/ beside the page) and builds the same week object HTB_LIVE.fromIV does, with live.js's own binning, so
 * the engine and the picture cannot tell an old week from the live one. Plain script; load normals.js and live.js first
 * (it needs HTB_LIVE.normalsFor and, from HTB_LIVE._test, isoNY, binSeries, pyRound and r3).
 *
 *   HTB_ARCHIVE.ready()              -> Promise<{ firstMs, lastMs, overview }>   first and last river-hour (start of the hour)
 *   HTB_ARCHIVE.overview             -> null until ready(), then what a timeline needs to draw:
 *       { dayMs, days, flow, normal, spans }   dayMs: start of slot 0; one slot a day (midnight to midnight, Eastern
 *       Standard Time). flow: Float32Array, Asheville's mean cfs that day (USGS's own daily figure where the hours are
 *       missing, so ask spans, not flow, whether a day can be played). normal: Float32Array, the median cfs for that
 *       date. spans: { R, F, A, M, rain, temp, do, tu, cond } -> [[fromMs, toMs), ...] where that series has
 *       readings (gaps of 6 hours or less, which the weeks fill, do not break a span)
 *   HTB_ARCHIVE.window(ms, hours=168) -> Promise<week>   the week starting in the hour that holds ms. Series that did not
 *       exist yet, and gaps, are null; rain is 0 there (as live.js does it) and week.gaps says which. Before the water
 *       temperature record (Sept 2013) temp14 is the usual one for the date and temp14Days is 0. week.key is
 *       unique to the hours (and to the merges, when they reach into it).
 *   HTB_ARCHIVE.merge(week)          -> Promise, as ready()   lays a live week over the end of the record. Weeks add up, so
 *       several calls can bridge the time since the files were built.
 *   HTB_ARCHIVE.findMoments({ yearly }) -> Promise<[{ ms, kind, cfs, xNormal, fromMs, days? }]>   places worth landing, oldest
 *       first. ms: the hour itself; fromMs: where to start playing to hear it arrive. kind: 'crest' (highest of its decade),
 *       'rise' (fastest rise), 'spring' (the latest spring's first big rise), 'dry' (longest dry run, days long), 'low'
 *       (lowest water). yearly: every year's crest instead.
 *   HTB_ARCHIVE.base                 -> folder of the files, relative to the page ('data/archive/')
 * A failed fetch rejects that call only; the next one tries again. A request left without an answer is sent a second time
 * after 12 s, and whichever answer comes first counts; after 30 s the call fails. */
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;
  var HOUR = 3600000, DAY = 24 * HOUR, PAD = 24, EST = 5; // PAD: the hours either side live.js fills gaps from
  var GAUGES = { // as in live.js
    R: { id: '03439000', name: 'Rosman', area: 67.9, elev: 2174.0, mile: 212.7 },
    F: { id: '03447687', name: 'Fletcher', area: 640, elev: 2032.8, mile: 161.7 },
    A: { id: '03451500', name: 'Asheville', area: 945, elev: 1949.9, mile: 142.3 },
    M: { id: '03453500', name: 'Marshall', area: 1332, elev: 1646.5, mile: 123.5 },
  };
  var KEYS = ['R', 'F', 'A', 'M'], WQ = [['temp', '00010', 2], ['do', '00300', 2], ['tu', '63680', 1], ['cond', '00095', 1], ['rain', '00045', 2]];
  var ALL = KEYS.concat(WQ.map(function (q) { return q[0]; }));
  var API = { base: 'data/archive/', overview: null };
  var file = null, shown = null, years = {}; // file: overview.json; shown: what ready() answers; years: year -> Promise
  var merges = 0, top = null; // top: merged live hours: { h0, n, s: { R: Float32Array ... } }, NaN where they say nothing

  // ---- files: text -> hourly numbers (the encoding is described in tools/archive.mjs) --------------------------------
  var CODE = {};
  (function () { for (var c = 33, k = 0; c < 127; c++) if (c !== 34 && c !== 92) CODE[c] = k++; })();
  function decode(x, q, n) { // { b, d } -> Float32Array(n), NaN where there are no readings
    var out = new Float32Array(n).fill(NaN), s = x.d, v = x.b, i = 0, p = 0;
    var num = function (k) { return q.log ? Math.exp(k * q.log) : k * q.lin; };
    var pair = function () { p += 2; return CODE[s.charCodeAt(p - 2)] * 92 + CODE[s.charCodeAt(p - 1)]; };
    while (p < s.length && i < n) {
      var c = CODE[s.charCodeAt(p++)];
      if (c === 84) { i += pair(); continue; }
      if (c > 62 && c < 83) { for (var k = c - 61; k > 0 && i < n; k--) out[i++] = num(q.sum ? 0 : v); continue; }
      var step = c === 83 ? pair() - 4232 : c - 31;
      if (q.sum) out[i++] = num(step); else out[i++] = num(v += step);
    }
    return out;
  }
  function getJSON(name) {
    return new Promise(function (done, fail) {
      function ask(second) { // (the same request again would wait 20 s behind the first in Chrome's cache: reload goes past it)
        fetch(API.base + name, second ? { cache: 'reload' } : {}).then(function (r) {
          if (!r.ok) throw new Error('river archive: ' + name + ' HTTP ' + r.status);
          return r.json();
        }).then(end(done), end(fail));
      }
      function end(f) { return function (x) { clearTimeout(again); clearTimeout(late); f(x); }; }
      var again = setTimeout(ask, 12000, true), late = setTimeout(end(fail), 30000, new Error('river archive: ' + name + ' did not answer'));
      ask();
    });
  }
  function year(y) { // -> Promise<{ hour0, n, s: { R: Float32Array ... } }>
    if (!years[y]) {
      years[y] = getJSON(y + '.json').then(function (f) {
        var s = {};
        Object.keys(f.s).forEach(function (k) { s[k] = decode(f.s[k], file.series[k], f.n); });
        return { hour0: f.hour0, n: f.n, s: s };
      });
      years[y].catch(function () { delete years[y]; });
    }
    return years[y];
  }

  // ---- the record as a whole ------------------------------------------------------------------------------------
  function live() { if (!W.HTB_LIVE) throw new Error('load live.js before archive.js'); return W.HTB_LIVE; }
  function date(t) { return live()._test.isoNY(t).slice(0, 10); } // the calendar date in Asheville
  var usual = {}; // MM-DD -> median flow at Asheville (leap years read a different row, so they keep their own)
  function medianOn(d) {
    var y = +d.slice(0, 4), k = (y % 4 ? '' : 'L') + d.slice(5);
    return usual[k] || (usual[k] = live().normalsFor(d).A.p50);
  }
  var normals = []; // slot -> the median for that date
  function dateEST(i) { return new Date(file.day0 * HOUR + i * DAY - EST * HOUR).toISOString().slice(0, 10); }
  function compose() { // overview.json, with the merged hours on top
    var end = file.hour0 + file.hours, stop = top ? Math.max(end, top.h0 + top.n) : end;
    var n = Math.ceil((stop - file.day0) / 24), had = file.days, i, h;
    var flow = new Float32Array(n).fill(NaN), normal = new Float32Array(n);
    flow.set(decode(file.flow, { log: file.flowLog }, had));
    for (i = 0; i < n; i++) normal[i] = normals[i] || (normals[i] = medianOn(dateEST(i)));
    var spans = {};
    ALL.forEach(function (k) { spans[k] = (file.spans[k] || []).map(function (s) { return [s[0] * HOUR, s[1] * HOUR]; }); });
    if (top) {
      for (i = Math.max(0, Math.floor((top.h0 - file.day0) / 24)); i < n; i++) {
        var sum = 0, m = 0;
        for (h = file.day0 + i * 24; h < file.day0 + i * 24 + 24; h++) {
          var x = h >= top.h0 && h < top.h0 + top.n ? top.s.A[h - top.h0] : NaN;
          if (x === x) { sum += x; m++; }
        }
        if (m && (m === 24 || i >= had - 1 || flow[i] !== flow[i])) flow[i] = sum / m; // a day it only clips keeps its mean
      }
      ALL.forEach(function (k) {
        var list = spans[k];
        for (var a = 0; a < top.n; a++) if (top.s[k][a] === top.s[k][a]) {
          var from = (top.h0 + a) * HOUR, last = list[list.length - 1];
          if (last && from <= last[1] + 6 * HOUR) last[1] = Math.max(last[1], from + HOUR);
          else list.push([from, from + HOUR]);
        }
      });
    }
    API.overview = { dayMs: file.day0 * HOUR, days: n, flow: flow, normal: normal, spans: spans };
    shown = { firstMs: file.hour0 * HOUR, lastMs: (stop - 1) * HOUR, overview: API.overview };
    return shown;
  }
  var loading = null;
  function ready() {
    if (shown) return Promise.resolve(shown);
    if (!loading) {
      loading = getJSON('overview.json').then(function (f) { file = f; loading = null; return compose(); });
      loading.catch(function () { loading = null; });
    }
    return loading;
  }
  function merge(w) {
    var h0 = Math.round(Date.parse(w.start) / HOUR), n = w.g.A.q.length;
    var from = top ? Math.min(top.h0, h0) : h0, to = Math.max(h0 + n, top ? top.h0 + top.n : 0), next = { h0: from, n: to - from, s: {} };
    ALL.forEach(function (k) {
      var s = next.s[k] = new Float32Array(next.n).fill(NaN), x = w.g[k] ? w.g[k].q : w[k] || [];
      if (top) s.set(top.s[k], top.h0 - from);
      for (var i = 0; i < n; i++) if (x[i] != null) s[h0 - from + i] = x[i];
    });
    top = next; merges++;
    if (file) compose();
    return ready();
  }

  // ---- a week, as HTB_LIVE.fromIV builds it ----------------------------------------------------------------------
  function mean(pts) { var s = 0; pts.forEach(function (p) { s += p[1]; }); return s / pts.length; }
  function build(h0, hours, files) {
    var T = live()._test, start = h0 * HOUR, end = start + (hours - 1) * HOUR;
    function at(k, h) { // a merged live hour first, else the file's
      if (top && h >= top.h0 && h < top.h0 + top.n && top.s[k][h - top.h0] === top.s[k][h - top.h0]) return top.s[k][h - top.h0];
      for (var i = 0; i < files.length; i++) if (h >= files[i].hour0 && h < files[i].hour0 + files[i].n) return files[i].s[k] ? files[i].s[k][h - files[i].hour0] : NaN;
      return NaN;
    }
    function points(k, a, b) { // that series over river-hours [a, b), one reading an hour, as live.js's binSeries takes them
      var out = [];
      for (var h = a; h < b; h++) { var x = at(k, h); if (x === x) out.push([h * HOUR, x]); }
      return out;
    }
    var iso = T.isoNY(start), isoEnd = T.isoNY(end), y = +iso.slice(0, 4), now = T.isoNY(Date.now(), true);
    var say = function (s) { return new Date(s.slice(0, 10) + 'T00:00:00Z').toUTCString().slice(0, 11).replace(',', '') + ' ' + s.slice(11, 16); };
    var w = {
      key: 'archive-' + new Date(start).toISOString().slice(0, 13) + (hours === 168 ? '' : '+' + hours) + (top && h0 + hours > top.h0 ? '~' + merges : ''), live: false,
      label: say(iso) + ' to ' + say(isoEnd) + (/-04:00$/.test(isoEnd) ? ' EDT ' : ' EST ') + isoEnd.slice(0, 4),
      start: iso, end: isoEnd, hour0: +iso.slice(11, 13),
      t0: Math.round((Date.UTC(y, +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(2026, 0, 1)) / DAY) * 24 + +iso.slice(11, 13),
      normalsDate: date(start + (hours >> 1) * HOUR), generated: now, g: {}, gaps: {},
    };
    function bin(pts, code) { // (the files do not say how many quarter-hours a mean had)
      var bs = T.binSeries(pts, start, hours, code);
      if (bs[1].partial_hours) bs[1].partial_hours = 0;
      return bs;
    }
    var seen = {};
    KEYS.forEach(function (k) {
      var G = GAUGES[k], pts = points(k, h0 - PAD, h0 + hours + PAD), bs = bin(pts, '00060');
      w.g[k] = { id: G.id, name: G.name, area: G.area, elev: G.elev, mile: G.mile, q: bs[0].map(function (x) { return x == null ? null : T.pyRound(x, 1); }) };
      w.gaps[k + ':' + G.id + ':00060'] = bs[1];
      var inside = pts.filter(function (p) { return p[0] >= start && p[0] <= end; });
      seen[k] = inside.length ? T.isoNY(inside[inside.length - 1][0] + 45 * 60000) : null;
    });
    WQ.forEach(function (q) {
      var bs = bin(points(q[0], h0 - PAD, h0 + hours + PAD), q[1]);
      w[q[0]] = bs[0].map(q[1] === '00045' ? function (x) { return T.pyRound(x || 0, 2); } : function (x) { return T.r3(x == null ? null : T.pyRound(x, q[2])); });
      w.gaps['A:' + GAUGES.A.id + ':' + q[1]] = bs[1];
    });
    var warm = points('temp', h0 + hours - 14 * 24, h0 + hours); // the 14 days up to the end of the week
    w.temp14 = warm.length ? T.pyRound(mean(warm), 2) : usualTemp(isoEnd);
    w.temp14Days = warm.length ? Math.round((warm[warm.length - 1][0] - warm[0][0]) / DAY * 10) / 10 : 0;
    w.normals = live().normalsFor(w.normalsDate);
    w.latest = T.isoNY(end + 45 * 60000);
    w.lastObs = seen;
    w.source = 'archive';
    w.fetched = now;
    return w;
  }
  function usualTemp(iso) { // the mean 14-day water temperature on that date over the years that have one
    var i = Math.round((Date.UTC(2028, +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(2028, 0, 1)) / DAY);
    var t = file.temp14 ? decode(file.temp14, { lin: 0.1 }, 366)[i] : NaN;
    return t === t ? live()._test.pyRound(t, 1) : null;
  }
  function weekAt(ms, hours) {
    var h0 = Math.floor(+ms / HOUR), n = hours == null ? 168 : Math.round(+hours);
    if (!isFinite(h0) || !(n > 0)) return Promise.reject(new Error('river archive: no such window'));
    return ready().then(function () {
      var a = h0 - PAD, b = h0 + n + PAD, warm = file.spans.temp.length ? file.spans.temp[0][0] : Infinity, need = [];
      if (h0 + n > warm) a = Math.min(a, Math.max(warm, h0 + n - 14 * 24)); // the 14 days of temperature
      a = Math.max(a, file.hour0); b = Math.min(b, file.hour0 + file.hours);
      if (a < b) for (var y = new Date(a * HOUR).getUTCFullYear(); y <= new Date((b - 1) * HOUR).getUTCFullYear(); y++) need.push(year(y));
      return Promise.all(need);
    }).then(function (files) { return build(h0, n, files); });
  }

  function findMoments(opts) {
    return ready().then(function () {
      return (opts && opts.yearly ? file.crests : file.moments).map(function (m) {
        var o = { ms: m.h * HOUR, kind: m.kind, cfs: m.cfs, xNormal: m.x, fromMs: m.from * HOUR };
        if (m.days) o.days = m.days;
        return o;
      });
    });
  }

  API.ready = ready; API.window = weekAt; API.merge = merge; API.findMoments = findMoments;
  API._test = { decode: decode };
  W.HTB_ARCHIVE = API;
})();

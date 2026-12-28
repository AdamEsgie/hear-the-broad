/* HTB_WEATHER: the weather at Asheville Regional Airport, hour by hour, from January 1985 on. NOAA's record. Plain script, no
 * dependencies. Reads the small files tools/noaa/build.mjs writes (data/weather/ beside the page): about 1 KB once, then one file of
 * about 5 KB for each three months visited. Hours are the river archive's: whole hours since 1970, UTC.
 *
 *   HTB_WEATHER.ready()               -> Promise<{ firstMs, lastMs, asosMs, credit, sources }>   first and last hour of the files (start of the hour)
 *   HTB_WEATHER.load(ms, hours=168)   -> Promise<true>   fetches what at() and rain() need for the hours from the one that holds ms.
 *       Hours outside the record are no error; they stay unknown. A failed fetch rejects that call only; the next tries again
 *   HTB_WEATHER.live()                -> Promise<ms or null>   asks the National Weather Service (part of NOAA) for the same station's reports
 *       since the files were built. at() and rain() then know sky, fog, snow, rain and trace for those hours; the other fields stay
 *       null there. Answers with the start of the newest hour known that way, which may still be in progress. Never rejects:
 *       where the service cannot be reached nothing changes (HTB_WEATHER.lastError says why). Call it when the page opens and
 *       whenever the river is asked again: it asks once in 15 minutes at most, over reloads too (it keeps the time and the
 *       hours in localStorage), and answers at once in between. One answer holds the newest 500 reports, 4 days or a little
 *       more: if the files are older than that, the hours between stay unknown until the files are built again. Where the site keeps
 *       those hours beside the page (now/sky.json, tools/update.mjs), they are read first, and the service is asked only if they are late
 *   HTB_WEATHER.recent()              -> those hours as a small object for the page's saved snapshot, { hour0, sky, snow, rain, fog }; null if there are none
 *   HTB_WEATHER.addRecent(saved)      -> lays such an object in again (fog may be missing). Any time, any order; the files win where they know the hour
 *   HTB_WEATHER.at(ms)                -> at once, the hour that holds ms; null if it is outside the record or not loaded yet:
 *       { rain, trace, temp, sky, fog, snow, ground, thunder, wind }     every one of them is null when nobody knows
 *         rain     inches that fell in that hour (rain, or melted snow). trace: true if something fell, too little to measure (rain is 0):
 *                  drizzle, a few drops, a light snow
 *         temp     F
 *         sky      0 clear, 1 few clouds, 2 scattered, 3 broken, 4 overcast (or hidden by fog or snow); names in HTB_WEATHER.SKY.
 *                  From asosMs on (1 June 1996) a machine looks straight up and sees no cloud above 12,000 ft, so 0 then means
 *                  no low cloud. Before that, people looked at the whole sky. Clear hours go from 1 in 5 to 1 in 2 on that day
 *         fog      0 none, 1 mist, 2 fog (under 5/8 of a mile)
 *         snow     falling in that hour: 0 none, 1 light, 2 moderate, 3 heavy. 0 too if the hour ended in rain, enough to measure
 *         ground   inches of snow lying; 0.1 for a trace. NOAA has one reading a day, at about 7 am. In between, a rise is put into
 *                  the hours when snow was falling and a melt is spread evenly, so snow that came and went in a day is missed
 *         thunder  true or false
 *         wind     { mph, from }   from: the compass point it blows from, 0 north, 45, 90 east ... 315; null if calm or shifting
 *       The report made at the end of the hour speaks for the hour. A new object each time, the caller's to keep
 *   HTB_WEATHER.rain(ms, hours=168)   -> at once, inches for each hour, null where unknown: what the engine takes as week.rain. The whole
 *       answer is null if some of it is not loaded. For a week from before the river's own gauge (2 October 2009):
 *           HTB_WEATHER.load(start).then(function () {
 *             week.rain = HTB_WEATHER.rain(start);
 *             var n = week.rain.filter(function (x) { return x == null; }).length;
 *             week.gaps['A:03451500:00045'] = { missing_hours: n, absent: n === week.rain.length };  // the engine asks this whether there is a gauge
 *           });
 *       The airport is 10 miles south and gets more rain: 1.35 inches for each inch in the river's gauge (2010 to 2025)
 *   HTB_WEATHER.base                  -> folder of the files, relative to the page ('data/weather/')
 * Credit to show: HTB_WEATHER.credit, once ready. A request left without an answer is sent a second time after 12 s, past the browser's
 * cache, and whichever answer comes first counts; after 30 s the call fails. */
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis;
  var HOUR = 3600000, NONE = -32768;
  var API = { base: 'data/weather/', credit: null, SKY: ['clear', 'few clouds', 'scattered clouds', 'broken clouds', 'overcast'] };
  var file = null, loading = null, parts = {}, here = {}; // file: overview.json; parts: '1993Q1' -> Promise; here: the same, arrived

  // ---- files: text -> hourly integers (the encoding is described in tools/noaa/build.mjs) ------------------------------------------
  var CODE = {};
  (function () { for (var c = 33, k = 0; c < 127; c++) if (c !== 34 && c !== 92) CODE[c] = k++; })();
  function decode(x, n, how) { // { b, d } -> Int16Array(n), NONE where nothing is known
    var out = new Int16Array(n).fill(NONE), s = x.d, v = x.b, i = 0, p = 0;
    var digit = function () { return CODE[s.charCodeAt(p++)]; }, pair = function () { var a = digit(); return a * 92 + digit(); };
    while (p < s.length && i < n) {
      var c = digit();
      if (c === 84) { i += pair(); continue; }
      if (how === 'pair') {
        if (c === 82) out[i++] = v += digit() - 46;
        else { out[i++] = v += Math.floor(c / 9) - 4; out[i++] = v += c % 9 - 4; }
        continue;
      }
      if (c > 62 && c < 83) { for (var k = c - 61; k > 0 && i < n; k--) out[i++] = v; continue; }
      var step = c === 83 ? pair() - 4232 : c - 31;
      out[i++] = how === 'sum' ? step : (v += step);
    }
    return out;
  }
  function getJSON(name, anew) { // as archive.js: a second try after 12 s, given up after 30
    return new Promise(function (done, fail) {
      function ask(second) { // (the same request again would wait behind the first in Chrome's cache: reload goes past it)
        fetch(API.base + name, second ? { cache: 'reload' } : {}).then(function (r) {
          if (!r.ok) throw new Error('weather archive: ' + name + ' HTTP ' + r.status);
          return r.json();
        }).then(end(done), end(fail));
      }
      function end(f) { return function (x) { clearTimeout(again); clearTimeout(late); f(x); }; }
      var again = setTimeout(ask, 12000, true), late = setTimeout(end(fail), 30000, new Error('weather archive: ' + name + ' did not answer'));
      ask(anew);
    });
  }
  function ready(anew) {
    if (!loading) {
      loading = getJSON('overview.json', anew).then(function (f) {
        file = f; API.credit = f.credit;
        return { firstMs: f.hour0 * HOUR, lastMs: (f.hour0 + f.hours - 1) * HOUR, asosMs: f.asos * HOUR, credit: f.credit, sources: f.sources };
      });
      loading.catch(function () { loading = null; });
    }
    return loading;
  }
  function nameOf(h) { var d = new Date(h * HOUR); return d.getUTCFullYear() + 'Q' + (Math.floor(d.getUTCMonth() / 3) + 1); }
  function part(name, anew) {
    if (!parts[name] || anew) {
      parts[name] = getJSON(name + '.json', anew).then(function (f) {
        var o = { hour0: f.hour0, n: f.n };
        ['rain', 'temp', 'sky', 'type', 'wind', 'ground'].forEach(function (k) { o[k] = decode(f.s[k], f.n, { rain: 'sum', wind: 'sum', temp: 'pair' }[k]); });
        here[name] = o;
      });
      parts[name].catch(function () { delete parts[name]; });
    }
    return parts[name];
  }

  function hoursOf(ms, hours) { // -> [first hour, how many]
    var h = Math.floor(+ms / HOUR), n = hours == null ? 168 : Math.round(+hours);
    return isFinite(h) && n > 0 ? [h, n] : null;
  }
  function inside(h) { return h >= file.hour0 && h < file.hour0 + file.hours; }
  function load(ms, hours) {
    var a = hoursOf(ms, hours);
    if (!a) return Promise.reject(new Error('weather archive: no such window'));
    return ready().then(function () {
      var names = {};
      for (var h = Math.max(a[0], file.hour0), to = Math.min(a[0] + a[1], file.hour0 + file.hours); h < to; h++) names[nameOf(h)] = 1;
      return Promise.all(Object.keys(names).map(function (name) { return part(name); }));
    }).then(function () { return true; });
  }
  function known(x) { return x === NONE ? null : x; }
  function inches(x) { return x == null || x === NONE ? null : Math.max(0, x) / 100; }
  function find(h) { // -> { p: its quarter, i: its place in it }, or null. (A quarter from an older build in the browser's cache may be too short)
    var p = file && inside(h) && here[nameOf(h)], i = p && h - p.hour0;
    return p && i < p.n ? { p: p, i: i } : null;
  }
  function at(ms) {
    var h = Math.floor(+ms / HOUR), f = find(h), n = fresh[h];
    if (!f) return n ? { rain: inches(n.rain), trace: n.rain == null ? null : n.rain === -1, temp: null, sky: n.sky, fog: n.fog, snow: n.snow, ground: null, thunder: null, wind: null } : null;
    var p = f.p, i = f.i, rain = p.rain[i], type = p.type[i], w = p.wind[i], lying = p.ground[i], known3 = type !== NONE, snow = Math.floor(type / 3) % 5, thunder = Math.floor(type / 15);
    if (w < 0 && w !== NONE) w = 31 - w;
    return {
      rain: inches(rain), trace: rain === NONE ? null : rain === -1,
      temp: known(p.temp[i]), sky: known(p.sky[i]),
      fog: known3 ? type % 3 : null, snow: known3 && snow < 4 ? snow : null, thunder: known3 && thunder < 2 ? thunder === 1 : null,
      ground: lying === NONE ? null : lying === -1 ? 0.1 : lying,
      wind: w === NONE ? null : w === 0 ? { mph: 0, from: null } : { mph: Math.round((3.5 + 2 * Math.floor((w - 1) / 9)) * 1.150779), from: (w - 1) % 9 === 8 ? null : (w - 1) % 9 * 45 },
    };
  }
  function rain(ms, hours) {
    var a = hoursOf(ms, hours), out = [];
    if (!a || !file) return null;
    for (var h = a[0]; h < a[0] + a[1]; h++) {
      var f = find(h);
      if (!f && inside(h) && !here[nameOf(h)]) return null;
      out.push(inches(f ? f.p.rain[f.i] : fresh[h] && fresh[h].rain));
    }
    return out;
  }

  // ---- the hours since the files were built: the station's last reports from the National Weather Service ----------------
  // An hour is read as tools/noaa/read.mjs reads it: the report made at minute 54 speaks for it, a later or earlier one if that is missing, and snow
  // counts if any report has it, unless that one has rain in its gauge and no snow. The service's own lists of clouds and weather are often empty where
  // the report has them, so the text of the report comes first. Between the reports there are bare readings every 5 minutes, without rain.
  var NWS = 'https://api.weather.gov/stations/KAVL/observations', WAIT = 15 * 60000, STORE = 'htb-weather', DAYS = 60, SITE = 'data/now/sky.json', LATE = 3.5 * HOUR;
  var LEVEL = { CLR: 0, SKC: 0, FEW: 1, SCT: 2, BKN: 3, OVC: 4, VV: 4 };
  var fresh = {}, newest = null, asked = 0, asking = null; // fresh: hour -> { sky, snow, fog, rain: hundredths, -1 a trace }; asked: when, ms
  function mist(body) { // 0 none, 1 mist, patches or fog nearby, 2 fog; null if the text says neither why it is hazy nor how far one sees
    var far = /(?:^|\s)M?(\d+ )?(?:(\d+)\/(\d+)|(\d+))SM\b/.exec(body), miles = far && (+far[1] || 0) + (far[4] ? +far[4] : far[2] / far[3]), any = false, v = 0;
    body.split(/\s+/).forEach(function (w) {
      var m = /^(\+|-|VC)?(MI|PR|BC|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP)*)(BR|FG|FU|VA|DU|SA|HZ|PY)?$/.exec(w);
      if (!m || !(m[2] || m[3] || m[4])) return;
      any = true; if (m[4] === 'BR') v = Math.max(v, 1); if (m[4] === 'FG') v = Math.max(v, m[1] === 'VC' || /MI|PR|BC/.test(m[2]) ? 1 : 2);
    });
    return miles == null || (!any && miles < 5.6) ? null : v; // (when one sees less than that the cause is always given, or else the text is cut short)
  }
  function report(p) { // one of the service's observations -> { t, rank, sky, snow, fog, rain, liquid }, null where it does not say
    var text = (p.rawMessage || '').split(/\bRMK\b/), body = text[0].split(/\s+/), rmk = text[1] || '', t = Date.parse(p.timestamp);
    var o = { t: t, rank: t % HOUR === 54 * 60000 ? 0 : /\bSLP/.test(rmk) ? 1 : 2, sky: null, snow: null, fog: mist(text[0]), rain: null, liquid: false }, fell = /(RA|SN|DZ|PL|UP|GS|GR)[BE]\d/.test(rmk), snow = 0, m;
    function cloud(x) { if (x in LEVEL) o.sky = Math.max(o.sky || 0, LEVEL[x]); }
    body.forEach(function (w) { if ((m = /^(CLR|SKC|FEW|SCT|BKN|OVC|VV)(\d{3}|$)/.exec(w))) cloud(m[1]); });
    if (o.sky == null) (p.cloudLayers || []).forEach(function (c) { cloud(c.amount); });
    (text[0] ? body : (p.presentWeather || []).map(function (w) { return w.rawString || ''; })).forEach(function (w) {
      if (!(m = /^([-+]?)(?:SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP)+)(?:BR|FG)?$/.exec(w))) return;
      fell = true; if (/RA|DZ/.test(m[2])) o.liquid = true;
      if (/SN|SG/.test(m[2])) snow = Math.max(snow, m[1] === '-' ? 1 : m[1] === '+' ? 3 : 2);
    });
    if (snow) o.liquid = false;
    else if (/SN[BE]\d/.test(rmk) && !(p.temperature && p.temperature.value >= 10)) snow = 1; // (in warm air it is a slip)
    if (snow || (o.sky != null || p.textDescription) && !/\bPWINO\b/.test(rmk)) o.snow = snow;
    var mm = p.precipitationLastHour;
    if ((m = /\bP(\d{4})\b/.exec(rmk))) o.rain = +m[1] || -1;
    else if (text[0]) { if (/\bAO2\b/.test(rmk) && !/\bPNO\b/.test(rmk) && !fell && o.sky != null) o.rain = 0; }
    else if (mm && mm.value != null && /mm$/.test(mm.unitCode)) o.rain = Math.round(mm.value / 0.254) || -1; // (given only if something fell)
    return o;
  }
  function put(h, x) { // what is not known now keeps what was
    var o = fresh[h] = fresh[h] || { sky: null, snow: null, fog: null, rain: null };
    [['sky', 0, 4], ['snow', 0, 3], ['fog', 0, 2], ['rain', -1, 1000]].forEach(function (k) { var v = x[k[0]]; if (typeof v === 'number' && v >= k[1] && v <= k[2]) o[k[0]] = Math.round(v); });
    if (o.sky == null && o.snow == null && o.fog == null && o.rain == null) delete fresh[h]; else newest = Math.max(h, newest || h);
  }
  function take(list, from) { // the service's observations -> fresh, from that hour on
    var hours = {};
    list.forEach(function (f) { var o = report(f.properties), h = Math.ceil(o.t / HOUR) - 1; if (h >= from) (hours[h] = hours[h] || []).push(o); });
    Object.keys(hours).forEach(function (h) {
      var x = { sky: null, snow: null, fog: null, rain: null }, ended = null; // ended: the hourly report has rain, enough to measure, and no snow
      hours[h].sort(function (a, b) { return a.rank - b.rank || b.t - a.t; }).forEach(function (o) {
        if (x.sky == null) x.sky = o.sky;
        if (x.fog == null) x.fog = o.fog;
        if (x.rain == null && o.rank < 2) x.rain = o.rain;
        if (o.snow != null) x.snow = Math.max(x.snow || 0, o.snow);
        if (o.rank < 2 && ended == null) ended = o.liquid && o.rain > 0;
      });
      if (ended) x.snow = 0;
      put(+h, x);
    });
  }
  function end() { return file ? file.hour0 + file.hours : 0; } // the first hour the files do not have
  function recent() {
    var hs = Object.keys(fresh).map(Number).filter(function (h) { return h >= end() && h > newest - DAYS * 24; }), out = { hour0: Math.min.apply(null, hs), sky: [], snow: [], rain: [], fog: [] };
    if (!hs.length) return null;
    for (var h = out.hour0; h <= newest; h++) ['sky', 'snow', 'rain', 'fog'].forEach(function (k) { out[k].push(fresh[h] ? fresh[h][k] : null); });
    return out;
  }
  function addRecent(r) {
    if (r && r.hour0 > 0 && r.sky && r.snow && r.rain) for (var i = 0; i < r.sky.length; i++) put(r.hour0 + i, { sky: r.sky[i], snow: r.snow[i], rain: r.rain[i], fog: r.fog && r.fog[i] }); // (the week saved in December 2026 has no fog)
  }
  function store(x) { // read, or write if there is something to; a page without storage does without
    try { if (!x) return JSON.parse(W.localStorage.getItem(STORE)); W.localStorage.setItem(STORE, JSON.stringify(x)); } catch (e) { return null; }
  }
  function lastLive() { return newest != null && newest >= end() ? newest * HOUR : null; }
  function longer(r) { // the files have grown since this tab read them (r.files: where they end now): the hours that went from there into them are read again
    if (!file || !r || !(r.files > end())) return;
    var from = end() - 1, last = nameOf(from); loading = null;
    return ready(true).then(function () { return part(last, true); }).then(function () { return load(from * HOUR, end() - from); });
  }
  function beside() { // the hours the site keeps beside the page
    if (!(W.HTB_DATA && W.HTB_DATA.now)) return null;
    var timer;
    return Promise.race([
      fetch(SITE, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) { addRecent(r); return longer(r); }),
      new Promise(function (done) { timer = setTimeout(done, 9000); }),
    ]).catch(function () {}).then(function () { clearTimeout(timer); });
  }
  function live() {
    if (asking) return asking;
    var now = Date.now(), kept = store(), timer, from;
    if (kept && kept.asked > asked) { asked = kept.asked; addRecent(kept.recent); } // another tab, or before a reload
    if (now >= asked && now - asked < WAIT) return Promise.resolve(lastLive());
    asked = now; store({ asked: asked, recent: recent() });
    asking = ready().catch(function () {}).then(beside).then(function () {
      if (newest != null && now - newest * HOUR < LATE && W.HTB_DATA && W.HTB_DATA.now) return { features: [] };
      from = Math.max(end(), newest == null ? 0 : newest - 1, Math.floor(now / HOUR) - DAYS * 24); // the last two hours again: they may have been in progress
      return Promise.race([
        fetch(NWS + '?start=' + new Date(from * HOUR).toISOString().slice(0, 19) + 'Z').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
        new Promise(function (done, fail) { timer = setTimeout(fail, 30000, new Error('no answer')); }),
      ]);
    }).then(function (j) { take(j.features, from); store({ asked: asked, recent: recent() }); }).catch(function (e) { API.lastError = String(e && e.message || e); }).then(function () {
      clearTimeout(timer); asking = null;
      return lastLive();
    });
    return asking;
  }

  API.ready = ready; API.load = load; API.at = at; API.rain = rain; API.live = live; API.recent = recent; API.addRecent = addRecent;
  API._test = { decode: decode, report: report, take: take };
  W.HTB_WEATHER = API;
})();

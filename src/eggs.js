/* HTB_EGGS: which of the four rare visitors, if any, an hour holds. Decided from the readings and the date alone, so a night is
 * the same for everyone who lands on it. No picture, no sound, no dependencies. Plain script; also runs in node.
 *
 *   'siren'       the Siren of the French Broad: 10 pm to 3 am, clear sky, moon more than 93% lit, Asheville's flow under 0.8 of normal
 *   'lights'      the Brown Mountain Lights: 9 pm to 4 am, clear sky, moon under 25% lit, 0.1 inch of rain or more in the 24 hours before
 *   'boojum'      the Boojum: 5 to 8 pm, with an inch or more of snow lying; or, November to March, mist or fog and no rain, not a drop
 *   'hellbender'  the river's giant salamander: flow under 0.9 of normal, under 0.05 inch of rain in three days, and then by night in June,
 *                 July and August (9 pm to 4 am) and by day in September (9 am to 6 pm)
 *   That is also the order when two hold in the same hour. Only the Siren and the hellbender ever do: a dry summer night, the moon full.
 *
 *   HTB_EGGS.is(ms, hour)     -> one of those names, or null. ms: anywhere in the hour. hour: its readings,
 *       { x, sky, rain, trace, fog, ground, wet, wet3 }. x: Asheville's flow over the normal for the date. sky, rain, trace, fog, ground:
 *       as HTB_WEATHER.at() gives them (inches; sky 0 is clear). wet, wet3: from rainBefore(). What is null or missing is not known,
 *       and what is not known never makes a condition true
 *   HTB_EGGS.rainBefore(ms, rainAt) -> { wet, wet3 }   rainAt(ms): that hour's inches, or null. wet: what is known to have fallen in the 24
 *       hours before. wet3: in the 72 hours that end with this one; null if a single one of them is not known, since it may have rained then
 *   HTB_EGGS.run(ms, hourAt)  -> { kind, from, to, by } or null   the whole visit this hour belongs to: from its first hour to the end of its
 *       last. hourAt(ms): the readings, or null. A visit takes two hours at least; one hour alone is null. by, the Boojum's: 'snow' or 'fog'
 *   HTB_EGGS.moonLit(ms)      -> 0 new to 1 full, from the date alone: the moon vista.js draws (its moonPhase)
 *   HTB_EGGS.ORDER            -> the names, in that order
 * From late September to the end of October 2024 there is nothing: those are Hurricane Helene's weeks, and no time for tales. */
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : globalThis, HOUR = 3600000, LEAST = 2;
  var QUIET = [Date.UTC(2024, 8, 20, 4), Date.UTC(2024, 10, 1, 4)];
  var NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric', hour: 'numeric', hourCycle: 'h23' }), last = {};
  function clock(ms) { // -> { m: 1 to 12, h: 0 to 23 } in Asheville
    var k = Math.floor(ms / HOUR); if (last.k === k) return last;
    var o = {}; NY.formatToParts(k * HOUR).forEach(function (p) { o[p.type] = +p.value; });
    return (last = { k: k, m: o.month, h: o.hour % 24 });
  }
  function moonLit(ms) { return (1 - Math.cos(2 * Math.PI * ((ms - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588853))) / 2; }
  // comparisons that a missing reading always fails (null < 1 is true in JavaScript)
  function under(v, top) { return typeof v === 'number' && v < top; }
  function least(v, low) { return typeof v === 'number' && v >= low; }
  function late(h, from, to) { return h >= from || h < to; }

  function snowy(r) { return least(r.ground, 1); }
  function foggy(m, r) { return (m >= 11 || m <= 3) && least(r.fog, 1) && r.rain === 0 && !r.trace; }
  var HOLDS = {
    siren: function (ms, m, h, r) { return late(h, 22, 3) && r.sky === 0 && moonLit(ms) > 0.93 && under(r.x, 0.8); },
    lights: function (ms, m, h, r) { return late(h, 21, 4) && r.sky === 0 && moonLit(ms) < 0.25 && least(r.wet, 0.1); },
    boojum: function (ms, m, h, r) { return h >= 17 && h < 20 && (snowy(r) || foggy(m, r)); },
    hellbender: function (ms, m, h, r) { return (m >= 6 && m <= 8 ? late(h, 21, 4) : m === 9 && h >= 9 && h < 18) && under(r.x, 0.9) && under(r.wet3, 0.05); },
  };
  var ORDER = Object.keys(HOLDS);
  function is(ms, hour) {
    if (!hour || !isFinite(ms) || (ms >= QUIET[0] && ms < QUIET[1])) return null;
    ms = Math.floor(ms / HOUR) * HOUR; // the moon is the hour's, so the answer cannot change within it
    var c = clock(ms);
    for (var i = 0; i < ORDER.length; i++) if (HOLDS[ORDER[i]](ms, c.m, c.h, hour)) return ORDER[i];
    return null;
  }
  function run(ms, hourAt) {
    var at = function (t) { return is(t, hourAt(t)); }, from = Math.floor(ms / HOUR) * HOUR, to = from + HOUR, kind = at(from), snow = false;
    if (!kind) return null;
    while (at(from - HOUR) === kind) from -= HOUR;
    while (at(to) === kind) to += HOUR;
    if (to - from < LEAST * HOUR) return null;
    for (var t = from; t < to; t += HOUR) snow = snow || snowy(hourAt(t));
    return { kind: kind, from: from, to: to, by: kind === 'boojum' ? (snow ? 'snow' : 'fog') : null };
  }
  function rainBefore(ms, rainAt) {
    var h = Math.floor(ms / HOUR), wet = 0, wet3 = 0, all = true;
    for (var j = 0; j < 72; j++) {
      var v = rainAt((h - j) * HOUR);
      if (typeof v !== 'number') { all = false; continue; }
      wet3 += v; if (j >= 1 && j <= 24) wet += v;
    }
    return { wet: Math.round(wet * 100) / 100, wet3: all ? Math.round(wet3 * 100) / 100 : null };
  }
  W.HTB_EGGS = { ORDER: ORDER, is: is, run: run, rainBefore: rainBefore, moonLit: moonLit };
})();

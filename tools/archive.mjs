// Builds the river archive: every hour USGS has on file for the four gauges, as small text files the page can fetch.
//   node tools/archive.mjs [--raw dir] [--out dir] [--refresh days] [--offline]
//     --raw      where the raw CSV answers are cached, gzipped (default: a folder in the system temp dir). Runs resume from it.
//     --out      default data/public/archive (build.mjs copies data/public to dist/data)
//     --refresh  ask again for quarters that ended less than this many days ago (default 45). USGS keeps revising recent
//                readings, so now and then run it with --refresh 400.
//     --offline  only encode what the cache holds
// Hourly values come out of live.js's own binning (HTB_LIVE._test.binSeries), so the archive and the live week agree.
//
// FILES (all JSON; src/archive.js reads them)
//   overview.json  the record at a glance: Asheville's daily mean flow (USGS's own daily figure where the hours are missing),
//                  where each series has data, the 14-day water temperature by day of year, the places worth landing
//   YYYY.json      one UTC calendar year of hourly values:
//                  { v, hour0: hours since 1970 of slot 0, n: hours, s: { R|F|A|M|rain|temp|do|tu|cond: { b, d } } }
//                  A series the record does not have that year is left out.
// ENCODING: value -> integer (see SERIES), then the change from the hour before, one character for most hours.
//   b is the integer the changes start from. Characters are the 92 printable ASCII ones JSON never escapes, as digits 0-91:
//     0..62   change of digit - 31          63..82  the same value again for digit - 61 hours (2..21)
//     83 x y  change of x * 92 + y - 4232   84 x y  no readings for x * 92 + y hours
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

const HOUR = 3600000, DAY = 24 * HOUR;
const here = import.meta.dirname, src = path.join(here, '..', 'src');
const FIRST = Date.UTC(1985, 9, 1, 4); // 1985-10-01 00:00 in Asheville: the first quarter-hourly readings USGS serves
const GAUGE = { R: '03439000', F: '03447687', A: '03451500', M: '03453500' };
const ASHE = { rain: '00045', temp: '00010', do: '00300', tu: '63680', cond: '00095' };
// log: steps of that ratio (0.002 is 0.2%, so at most 0.1% off); lin: steps of that size; sum: hourly totals, not a level
export const SERIES = {
  R: { log: 0.002 }, F: { log: 0.002 }, A: { log: 0.002 }, M: { log: 0.002 },
  rain: { lin: 0.01, sum: 1 }, temp: { lin: 0.025 }, do: { lin: 0.025 }, tu: { log: 0.01 }, cond: { lin: 0.25 }, // (a mean of four readings in tenths is a multiple of 0.025)
};

// ---- encoding ---------------------------------------------------------------------------------------------------
const ALPH = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter((c) => c !== '"' && c !== '\\').join('');
const two = (x) => ALPH[Math.floor(x / 92)] + ALPH[x % 92];
export function quantise(x, q) { return x == null ? null : q.log ? Math.round(Math.log(Math.max(x, 0.01)) / q.log) : Math.round(x / q.lin) }
export function encode(ints, sum) { // integers or null -> { b, d }
  const first = ints.find((x) => x != null);
  if (first === undefined) return null;
  const b = sum ? 0 : first;
  let d = '', prev = b, i = 0;
  while (i < ints.length) {
    if (ints[i] == null) {
      let n = 0;
      while (i < ints.length && ints[i] == null && n < 8463) { n++; i++ }
      d += ALPH[84] + two(n);
      continue;
    }
    let n = 0;
    while (i + n < ints.length && ints[i + n] === (sum ? 0 : prev) && n < 21) n++;
    if (n >= 2) { d += ALPH[61 + n]; i += n; continue }
    const c = ints[i] - (sum ? 0 : prev);
    if (Math.abs(c) <= 31) d += ALPH[c + 31];
    else if (Math.abs(c) < 4232) d += ALPH[83] + two(c + 4232);
    else throw new Error('a change of ' + c + ' steps in one hour');
    if (!sum) prev = ints[i];
    i++;
  }
  return { b, d };
}

// ---- download: one quarter per request (about 35 000 rows of flow, 44 000 of water quality; the API's limit is 50 000) ----
const LIMIT = 50000, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = (t) => new Date(t).toISOString().slice(0, 19) + 'Z';
function quarters(from, to) {
  const out = [];
  let d = new Date(from), y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3);
  for (;;) {
    const a = Date.UTC(y, q * 3, 1), b = Date.UTC(y, q * 3 + 3, 1);
    if (a > to) return out;
    out.push({ name: `${y}Q${q + 1}`, a, b });
    if (++q > 3) { q = 0; y++ }
  }
}
async function download({ raw, refresh, offline, now }) {
  const base = HTB_LIVE.urls.ogc.replace(/&(time|parameter_code|monitoring_location_id|filter)=[^&]*/g, '');
  const jobs = [{ kind: 'daily', name: 'asheville', b: now, url: base.replace('/continuous/', '/daily/').replace('time_series_id,', '') +
    `&time=${stamp(FIRST).slice(0, 10)}/${stamp(now).slice(0, 10)}&monitoring_location_id=USGS-${GAUGE.A}&parameter_code=00060&statistic_id=00003` }];
  for (const q of quarters(FIRST, now)) {
    jobs.push({ ...q, kind: 'flow', sites: Object.values(GAUGE), codes: ['00060'] });
    if (q.b > Date.UTC(2009, 9, 1)) jobs.push({ ...q, kind: 'asheville', sites: [GAUGE.A], codes: Object.values(ASHE) }); // rain starts Oct 2009
  }
  for (const j of jobs) {
    j.file = path.join(raw, `${j.kind}-${j.name}.csv.gz`);
    j.url ||= `${base}&time=${stamp(j.a)}/${stamp(j.b - 1000)}&monitoring_location_id=${j.sites.map((s) => 'USGS-' + s)}&parameter_code=${j.codes}`;
  }
  if (offline) return jobs;
  fs.mkdirSync(raw, { recursive: true });
  const stale = (j) => !fs.existsSync(j.file) || (now - j.b < refresh * DAY && now - fs.statSync(j.file).mtimeMs > HOUR);
  const todo = jobs.filter(stale);
  let bytes = 0, done = 0, resume = 0, older = 0;
  async function get(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (r.ok) return r.text();
    throw Object.assign(new Error('HTTP ' + r.status), { status: r.status, after: +r.headers.get('retry-after') || 0 });
  }
  async function fromAPI(j) {
    const text = await get(j.url), rows = text.split('\n').length - 2;
    if (!/^[^\n]*parameter_code[^\n]*,time,value/.test(text)) throw new Error('not the CSV we asked for');
    if (rows >= LIMIT - 1) throw Object.assign(new Error(`${rows} rows, over the limit`), { status: 400 });
    return text;
  }
  async function fromNWIS(j) { // the same readings from the older service live.js also falls back to, as the same CSV
    // (in summer it reads a Z time an hour early, so ask for more and cut)
    const d = JSON.parse(await get(`https://nwis.waterservices.usgs.gov/nwis/iv/?format=json&siteStatus=all&sites=${j.sites}&parameterCd=${j.codes}` +
      `&startDT=${stamp(j.a).slice(0, 16)}Z&endDT=${stamp(j.b + 2 * HOUR).slice(0, 16)}Z`)), out = ['monitoring_location_id,parameter_code,time,value'];
    for (const ts of d.value.timeSeries) { // several sensors for one parameter: the longest series, as live.js does
      const best = ts.values.map((v) => v.value).sort((p, q) => q.length - p.length)[0] || [];
      for (const v of best) if (HTB_LIVE._test.parseTime(v.dateTime) >= j.a && HTB_LIVE._test.parseTime(v.dateTime) < j.b) out.push(`USGS-${ts.sourceInfo.siteCode[0].value},${ts.variable.variableCode[0].value},${v.dateTime},${v.value}`);
    }
    return out.join('\n') + '\n';
  }
  async function ask(j) {
    for (let k = 0; ; k++) {
      const quota = resume > Date.now(); // the API allows an address so much an hour; until then, the older service
      try {
        if (!quota) return await fromAPI(j);
        if (j.sites) { older++; return await fromNWIS(j) }
        if (fs.existsSync(j.file)) return zlib.gunzipSync(fs.readFileSync(j.file)).toString(); // the daily figures are only on the API: an older copy will do
        console.log(`  over the API's hourly quota: waiting ${Math.ceil((resume - Date.now()) / 60000)} min for the daily figures`);
        await sleep(resume - Date.now()); k--;
      } catch (e) {
        if (e.status === 429 && !quota) { resume = Date.now() + Math.max(60, e.after) * 1000; k--; continue }
        if (k >= 7 || (e.status && e.status !== 429 && e.status < 500)) throw new Error(`${j.kind} ${j.name}: ${e.message}`);
        await sleep(Math.min(60000, Math.max(e.after ? e.after * 1000 : 0, 1500 * 2 ** k)) * (0.75 + Math.random() / 2));
      }
    }
  }
  const queue = todo.slice();
  await Promise.all([0, 1, 2].map(async () => { // three at a time, a breath between
    for (let j; (j = queue.shift());) {
      const text = await ask(j);
      fs.writeFileSync(j.file + '.part', zlib.gzipSync(text)); fs.renameSync(j.file + '.part', j.file);
      bytes += text.length;
      if (++done % 20 === 0 || done === todo.length) console.log(`  ${done}/${todo.length} (${(bytes / 1e6).toFixed(0)} MB)`);
      await sleep(250);
    }
  }));
  console.log(`downloaded ${todo.length} of ${jobs.length} files (${older} from the older service, over the API's hourly quota)`);
  return jobs;
}

// ---- readings -> hours ------------------------------------------------------------------------------------------
function readings(csv) { // one raw answer -> { 'site|parameter': [[ms, value], ...] }, live.js's rules: time zone kept, -999999 is no reading
  const lines = csv.split('\n'), head = lines[0].trim().split(','), at = (n) => head.indexOf(n), T = HTB_LIVE._test;
  const iS = at('monitoring_location_id'), iP = at('parameter_code'), iT = at('time'), iV = at('value'), iI = at('time_series_id'), all = {}, out = {};
  for (let i = 1; i < lines.length; i++) {
    const c = lines[i].trim().split(',');
    if (c.length < head.length || c[iV] === '') continue;
    const t = T.parseTime(c[iT]), x = Number(c[iV]);
    if (t !== t || !(x > -999)) continue;
    const k = c[iS].replace('USGS-', '') + '|' + c[iP];
    ((all[k] ||= {})[iI < 0 ? '' : c[iI]] ||= []).push([t, x]);
  }
  for (const k in all) { // two sensors at one place, for a time: the one with more readings counts, and the other only in hours when it has none
    const [main, ...more] = Object.values(all[k]).sort((a, b) => b.length - a.length), has = new Set(main.map((p) => Math.floor(p[0] / HOUR))); out[k] = main;
    for (const s of more) { const extra = s.filter((p) => !has.has(Math.floor(p[0] / HOUR))); for (const p of extra) has.add(Math.floor(p[0] / HOUR)); out[k] = out[k].concat(extra) }
  }
  for (const k in out) out[k].sort((a, b) => a[0] - b[0]);
  return out;
}
export function hourly(jobs, hour0) { // -> { n, s: { R: [value or null per river-hour] ... } }
  const codeOf = Object.fromEntries([...Object.entries(GAUGE).map(([k, id]) => [id + '|00060', k]), ...Object.entries(ASHE).map(([k, p]) => [GAUGE.A + '|' + p, k])]);
  const s = Object.fromEntries(Object.keys(SERIES).map((k) => [k, []])), last = {};
  let rained = -Infinity;
  for (const j of jobs.filter((q) => q.kind !== 'daily')) {
    const got = readings(zlib.gunzipSync(fs.readFileSync(j.file)).toString());
    for (let [code, pts] of Object.entries(got)) {
      if (codeOf[code] === 'rain') { // the first reading after an outage is everything that fell meanwhile (3.25 in on 26 Dec 2009): not a cloudburst, so out
        const before = rained;
        rained = pts[pts.length - 1][0];
        pts = pts.filter((p, i) => p[0] - (i ? pts[i - 1][0] : before) <= HOUR);
      }
      if (codeOf[code] in GAUGE) pts = pts.filter((p) => p[1] > 0); // nought or less is a gauge out of order
      if (!pts.length) continue;
      const k = codeOf[code], n = (j.b - j.a) / HOUR, off = j.a / HOUR - hour0, has = new Set(pts.map((p) => Math.floor(p[0] / HOUR) - j.a / HOUR));
      const v = HTB_LIVE._test.binSeries(pts, j.a, n, code.split('|')[1])[0]; // hourly means (rain: sums), short gaps filled in...
      for (let h = 0; h < n; h++) if (has.has(h) && off + h >= 0) s[k][off + h] = v[h]; // ...but the archive keeps a gap a gap: archive.js fills it
      if (k in GAUGE) last[k] = pts[pts.length - 1][0];
    }
  }
  // the record ends with the last hour all four gauges have in full (its :45 reading), as the live week does. A gauge that stopped 6 hours before Asheville's holds nobody up
  const full = (t) => Math.floor(t / HOUR) - (Math.floor(t / 60000) % 60 >= 45 ? 0 : 1);
  const n = Math.min(...Object.values(last).filter((t) => !(t <= last.A - 6 * HOUR)).map(full)) + 1 - hour0;
  for (const k in s) s[k] = Array.from({ length: n }, (_, h) => s[k][h] ?? null);
  return { n, s };
}

// ---- the record at a glance -------------------------------------------------------------------------------------
export function spansOf(v, hour0, maxGap = 6) { // [[from, to), ...] in hours since 1970; a gap a week can fill does not break a span
  const out = [];
  v.forEach((x, h) => {
    if (x == null) return;
    const a = out[out.length - 1];
    if (a && hour0 + h - a[1] <= maxGap) a[1] = hour0 + h + 1; else out.push([hour0 + h, hour0 + h + 1]);
  });
  return out;
}
const isoEST = (h) => new Date((h - 5) * HOUR).toISOString();
export function dailyMean(v, hour0, day0) { // Eastern Standard days; a day needs 18 of its 24 hours (the last one takes what there is)
  const days = Math.ceil((hour0 + v.length - day0) / 24), out = [];
  for (let d = 0; d < days; d++) {
    const x = v.slice(day0 - hour0 + d * 24, day0 - hour0 + d * 24 + 24).filter((y) => y != null);
    out.push(x.length >= 18 || (d === days - 1 && x.length) ? x.reduce((a, b) => a + b, 0) / x.length : null);
  }
  return out;
}
export function usualTemp14(temp, hour0) { // day of year (leap calendar) -> mean water temperature of the 14 days ending then
  const sum = new Array(366).fill(0), n = new Array(366).fill(0), doy = (h) => { const s = isoEST(h); return Math.round((Date.UTC(2028, +s.slice(5, 7) - 1, +s.slice(8, 10)) - Date.UTC(2028, 0, 1)) / DAY) };
  temp.forEach((x, h) => { if (x != null) { const d = doy(hour0 + h); sum[d] += x; n[d]++ } });
  const over = (d, a, b) => { let s = 0, m = 0; for (let k = a; k <= b; k++) { const i = (d + k + 366) % 366; s += sum[i]; m += n[i] } return m ? s / m : null };
  return sum.map((_, d) => over(d, -13 - 5, 5)); // 14 days, softened by 5 at each end: 13 years is a short record
}
// Late September and October 2024 is left out of every list on purpose.
const SKIP = [Date.UTC(2024, 8, 20) / HOUR, Date.UTC(2024, 10, 1) / HOUR];
export function moments(a, hour0, days, day0, others = []) { // a: Asheville's hourly flow; days: its daily means from hour day0; others: the other gauges
  const memo = {}, usual = (h) => { const d = isoEST(h).slice(0, 10); return (memo[d] ||= HTB_LIVE.normalsFor(d).A.p50) };
  const at = (h) => (h >= SKIP[0] && h < SKIP[1] ? null : a[h - hour0] ?? null), N = a.length;
  const three = (x) => +x.toPrecision(3);
  const make = (kind, h, from, more) => ({ h, kind, cfs: three(at(h)), x: three(at(h) / usual(h)), from: Math.max(hour0, from), ...more });
  const foot = (h) => { let lo = h - 12; for (let k = h - 12; k >= h - 48; k--) if (at(k) != null && (at(lo) == null || at(k) < at(lo))) lo = k; return lo - 6 }; // where the climb to h begins
  const highest = (from, to) => { let best = null; for (let h = from; h < to; h++) if (at(h) != null && (best == null || at(h) > at(best))) best = h; return best };
  const jan1 = (y) => Date.UTC(y, 0, 1, 5) / HOUR, y0 = +isoEST(hour0).slice(0, 4), y1 = +isoEST(hour0 + N - 1).slice(0, 4);
  const crests = [], out = [];
  for (let y = y0; y <= y1; y++) { const h = highest(Math.max(hour0, jan1(y)), Math.min(hour0 + N, jan1(y + 1))); if (h != null) crests.push(make('crest', h, foot(h))) }
  for (let d = Math.floor(y0 / 10); d <= Math.floor(y1 / 10); d++) {
    const c = crests.filter((m) => Math.floor(+isoEST(m.h).slice(0, 4) / 10) === d).sort((p, q) => q.cfs - p.cfs)[0];
    if (c) out.push(c);
  }
  // the fastest rise: the biggest factor in 6 hours that ends above twice the usual flow
  let rise = null, best = 0;
  for (let h = hour0 + 12; h < hour0 + N; h++) if (at(h) != null && at(h - 6) && at(h) > 2 * usual(h) && at(h) / at(h - 6) > best) { best = at(h) / at(h - 6); rise = h }
  if (rise != null) out.push(make('rise', rise, rise - 18));
  // the latest spring's first big rise: doubled in a day, past 1.5 times the usual; the hour is its crest
  spring: for (let y = y1; y >= y0; y--) {
    if (Date.UTC(y, 5, 1) / HOUR > hour0 + N) continue;
    for (let h = Date.UTC(y, 2, 1) / HOUR; h < Date.UTC(y, 5, 1) / HOUR; h++) if (at(h) != null && at(h - 24) && at(h) > 2 * at(h - 24) && at(h) > 1.5 * usual(h)) {
      const top = highest(h, h + 48); out.push(make('spring', top, foot(top))); break spring;
    }
  }
  // the longest dry run: days in a row under 60% of the usual flow; the hour is its last, so the water that ends it comes next
  const runs = [], begun = others.map((v) => v.findIndex((x) => x != null));
  const heard = (h) => { // is every gauge there to play the two days either side?
    for (let k = h - 48; k < h + 48; k++) if (at(k) == null || others.some((v, i) => begun[i] >= 0 && k - hour0 >= begun[i] && v[k - hour0] == null)) return false;
    return true;
  };
  days.forEach((x, d) => {
    const h = day0 + d * 24, last = runs[runs.length - 1];
    if (x == null || (h >= SKIP[0] && h < SKIP[1]) || x >= 0.6 * usual(h + 12)) return;
    if (last && last.h === h - 1) { last.h += 24; last.days++ } else runs.push({ days: 1, h: h + 23 });
  });
  const dry = runs.filter((r) => heard(r.h)).sort((p, q) => q.days - p.days)[0];
  if (dry) out.push(make('dry', dry.h, dry.h - 48, { days: dry.days }));
  let low = null;
  for (let h = hour0; h < hour0 + N; h++) if (at(h) != null && (low == null || at(h) < at(low))) low = h;
  out.push(make('low', low, low - 24));
  return { moments: out.sort((p, q) => p.h - q.h), crests };
}

// ---- files ------------------------------------------------------------------------------------------------------
export function dailyFigures(j) { // USGS's own daily means -> { 'YYYY-MM-DD': cfs }
  const [head, ...rows] = zlib.gunzipSync(fs.readFileSync(j.file)).toString().split('\n').map((l) => l.trim().split(',')), t = head.indexOf('time'), v = head.indexOf('value');
  return Object.fromEntries(rows.filter((c) => +c[v] > 0).map((c) => [c[t].slice(0, 10), +c[v]]));
}
export function build({ n, s }, hour0, figures = {}) { // -> { 'overview.json': object, '1985.json': object, ... }
  const files = {}, end = hour0 + n, ints = Object.fromEntries(Object.entries(SERIES).map(([k, q]) => [k, s[k].map((x) => quantise(x, q))]));
  for (let y = new Date(hour0 * HOUR).getUTCFullYear(); Date.UTC(y, 0, 1) / HOUR < end; y++) {
    const a = Math.max(hour0, Date.UTC(y, 0, 1) / HOUR), b = Math.min(end, Date.UTC(y + 1, 0, 1) / HOUR), f = { v: 1, hour0: a, n: b - a, s: {} };
    for (const [k, q] of Object.entries(SERIES)) { const e = encode(ints[k].slice(a - hour0, b - hour0), q.sum); if (e) f.s[k] = e }
    files[y + '.json'] = f;
  }
  const day0 = Math.ceil((hour0 - 5) / 24) * 24 + 5, daily = dailyMean(s.A, hour0, day0).map((x, d) => x ?? figures[isoEST(day0 + d * 24).slice(0, 10)] ?? null), flowLog = 0.01;
  files['overview.json'] = {
    v: 1, hour0, hours: n, series: SERIES, day0, days: daily.length, flowLog, flow: encode(daily.map((x) => quantise(x, { log: flowLog }))),
    spans: Object.fromEntries(Object.keys(SERIES).map((k) => [k, spansOf(s[k], hour0)])),
    temp14: encode(usualTemp14(s.temp, hour0).map((x) => quantise(x, { lin: 0.1 }))),
    ...moments(s.A, hour0, daily, day0, [s.R, s.F, s.M]),
  };
  return files;
}

export function options(argv) {
  const o = { raw: path.join(os.tmpdir(), 'htb-archive-raw'), out: path.join(here, '..', 'data', 'public', 'archive'), refresh: 45, offline: false, now: Date.now() };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--offline') o.offline = true;
    else if (argv[i] === '--raw' || argv[i] === '--out') o[argv[i].slice(2)] = path.resolve(argv[++i]);
    else if (argv[i] === '--refresh') o.refresh = +argv[++i];
    else throw new Error('unknown option ' + argv[i]);
  }
  return o;
}
async function main() {
  const o = options(process.argv.slice(2));
  globalThis.window = globalThis;
  for (const f of ['normals.js', 'live.js']) vm.runInThisContext(fs.readFileSync(path.join(src, f), 'utf8'), f);
  const jobs = (await download(o)).filter((j) => fs.existsSync(j.file)), hour0 = FIRST / HOUR;
  const hours = hourly(jobs, hour0), files = build(hours, hour0, dailyFigures(jobs[0]));
  fs.mkdirSync(o.out, { recursive: true });
  let total = 0, biggest = ['', 0], gz = 0;
  for (const [name, f] of Object.entries(files)) {
    const text = JSON.stringify(f);
    fs.writeFileSync(path.join(o.out, name), text);
    total += text.length; gz += zlib.gzipSync(text).length;
    if (name !== 'overview.json' && text.length > biggest[1]) biggest = [name, text.length];
  }
  const kb = (x) => (x / 1024).toFixed(1) + ' KB', ov = JSON.stringify(files['overview.json']);
  console.log(`${stamp(FIRST)} .. ${stamp((hour0 + hours.n - 1) * HOUR)}: ${hours.n} hours`);
  console.log(`overview ${kb(ov.length)} (${kb(zlib.gzipSync(ov).length)} gzipped); ${Object.keys(files).length - 1} years, largest ${biggest[0]} ${kb(biggest[1])}; all ${kb(total)} (${kb(gz)} gzipped)`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) await main();

// Builds the weather archive: every hour NOAA has on file for Asheville Regional Airport since 1985, as small text files.
//   node tools/noaa/build.mjs [--raw dir] [--out dir]     reads raw/ (fetch.mjs fills it) and writes data/public/weather/. No network
//
// SOURCES  1985 to 27 August 2025 03:54 UTC: Global Hourly, also called ISD (72315003812), where that dataset stops
//          after that: GHCNh, NOAA's hourly successor to it (USW00003812), read from the METAR text it carries
//          daily rain and snow depth: Daily Summaries, also called GHCN-Daily (USW00003812)
// How a report becomes an hour, and what the daily totals settle, is in read.mjs.
//
// FILES (all JSON; src/weather.js reads them)
//   overview.json  { v, hour0: hours since 1970 of the first hour, hours, asos, credit, sources }
//                  asos: the hour the automatic station took over from the observers (1 June 1996, 05:00 UTC)
//   YYYYQn.json    three calendar months, UTC: { v, hour0, n, s: { ... } } with { b, d } for each of
//                  rain, temp, sky, type, wind, ground
// ENCODING: as the river archive's (../archive.mjs): integers, one character for most hours. Characters are the 92 printable
// ASCII ones JSON never escapes, as digits 0-91:
//     0..62   change of digit - 31          63..82  the same again for digit - 61 hours (2..21)
//     83 x y  change of x * 92 + y - 4232   84 x y  nothing known for x * 92 + y hours
//   rain and wind are written hour by hour, not as changes: digit - 31 is the value, and 63..82 are runs of nought.
//   temp has its own: 0..80 two hours at once, changes of floor(digit / 9) - 4 and digit % 9 - 4;  82 x one hour, x - 46;  84 x y as above
//   rain    hundredths of an inch that fell in the hour; -1 a trace
//   temp    whole F
//   sky     0 clear, 1 few, 2 scattered, 3 broken, 4 overcast or hidden
//   type    fog + 3 * snow + 15 * thunder.  fog: 0 none, 1 mist, 2 fog.  snow: 0 none, 1 light, 2 moderate, 3 heavy, 4 unknown.
//           thunder: 0, 1, 2 unknown (the lightning sensor was out)
//   wind    0 calm, else c = 1 + from + 9 * k, written as c up to 31 and as 31 - c above. from: 0 north, 1 north-east ... 7 north-west,
//           8 variable.  k: steps of 2 knots, 3 to 4 knots being 0
//   ground  snow lying, whole inches; -1 a trace, under half an inch. From NOAA's one reading a day; see lying()
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { HOUR, csv, ghcnhReports, hours, isdReport, noWarmSnow, settle, text } from './read.mjs';

const here = import.meta.dirname;
export const FIRST = Date.UTC(1985, 0, 1) / HOUR, CUT = Date.UTC(2025, 7, 27, 4), ASOS = Date.UTC(1996, 5, 1, 5) / HOUR;
export const CREDIT = 'Weather: NOAA National Centers for Environmental Information, Asheville Regional Airport';
const SOURCES = [
  { from: FIRST, to: CUT / HOUR, name: 'Global Hourly (Integrated Surface Database), station 72315003812', cite: 'NOAA National Centers for Environmental Information (2001): Global Surface Hourly. NOAA National Centers for Environmental Information.' },
  { from: CUT / HOUR, name: 'Global Historical Climatology Network hourly (GHCNh), station USW00003812', cite: 'Menne, Matthew J.; Noone, Simon; Casey, Nancy W.; Dunn, Robert H.; McNeill, Shelley; Kantor, Diana; Thorne, Peter W.; Orcutt, Karen; Cunningham, Sam; Risavi, Nicholas. 2023. Global Historical Climatology Network-Hourly (GHCNh). NOAA National Centers for Environmental Information. https://doi.org/10.25921/jp3d-3v19' },
  { from: FIRST, name: 'Daily Summaries (GHCN-Daily), station USW00003812: daily rain totals and snow depth', cite: 'Menne, Matthew J., Imke Durre, Bryant Korzeniewski, Shelley McNeill, Kristy Thomas, Xungang Yin, Steven Anthony, Ron Ray, Russell S. Vose, Byron E. Gleason, and Tamara G. Houston (2012): Global Historical Climatology Network - Daily (GHCN-Daily), Version 3. NOAA National Climatic Data Center. doi:10.7289/V5D21VHZ' },
];

// ---- encoding ---------------------------------------------------------------------------------------------------
const ALPH = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter((c) => c !== '"' && c !== '\\').join('');
const two = (x) => ALPH[Math.floor(x / 92)] + ALPH[x % 92];
export function encode(v, how) { // integers or null -> { b, d }; how: 'level' (changes), 'sum' (each on its own), 'pair' (temp)
  const b = how === 'sum' ? 0 : v.find((x) => x != null) ?? 0, n = v.length;
  let d = '', prev = b, i = 0;
  while (i < n) {
    if (v[i] == null) { let m = 0; while (i < n && v[i] == null && m < 8463) { m++; i++ } d += ALPH[84] + two(m); continue }
    const c = v[i] - prev;
    if (how === 'pair') {
      const e = i + 1 < n && v[i + 1] != null ? v[i + 1] - v[i] : 99;
      if (Math.abs(c) <= 4 && Math.abs(e) <= 4) { d += ALPH[(c + 4) * 9 + e + 4]; prev = v[i + 1]; i += 2; continue }
      if (Math.abs(c) > 45) throw new Error('a change of ' + c + ' F in one hour');
      d += ALPH[82] + ALPH[c + 46]; prev = v[i++];
      continue;
    }
    let m = 0;
    while (i + m < n && v[i + m] === prev && m < 21) m++;
    if (m >= 2) { d += ALPH[61 + m]; i += m; continue }
    if (Math.abs(c) <= 31) d += ALPH[c + 31]; else if (Math.abs(c) < 4232) d += ALPH[83] + two(c + 4232); else throw new Error('out of range: ' + c);
    if (how !== 'sum') prev = v[i];
    i++;
  }
  return { b, d };
}
export function windCode(w) { // { mph, dir } -> integer
  if (!w) return null;
  const knots = Math.round(w.mph / 1.150779);
  if (!knots) return 0;
  const c = 1 + (w.dir == null ? 8 : Math.round(w.dir / 45) % 8) + 9 * Math.max(0, Math.floor((knots - 3) / 2));
  return c <= 31 ? c : 31 - c;
}
export const typeCode = (fog, snow, thunder) => (fog == null ? null : fog + 3 * (snow ?? 4) + 15 * (thunder ?? 2));

// Snow depth is read once a day, about 7 am (12:00 UTC): on 18 December 2009 10.1 inches fell and the day's depth is 0, the next day's
// 10. Between two readings a rise goes into the hours when snow was falling (heavier snow, more of it) and a melt is spread evenly.
export function lying(daily, snow, hour0) { // { 'YYYY-MM-DD': inches, -1 a trace }, hourly 0-3 -> hourly, whole inches
  const n = snow.length, out = new Array(n).fill(null), depth = (v) => (v === -1 ? 0.1 : v), whole = (x) => (x <= 0.01 ? 0 : x < 0.5 ? -1 : Math.round(x));
  for (let day = Math.floor(hour0 / 24) - 1; day * 24 < hour0 + n; day++) {
    const date = (d) => new Date(d * 24 * HOUR).toISOString().slice(0, 10), a = depth(daily[date(day)]), b = depth(daily[date(day + 1)]), at = day * 24 + 12 - hour0;
    if (a == null || b == null) continue;
    const fell = Array.from({ length: 24 }, (_, k) => [0, 1, 2, 4][snow[at + k] ?? 0] ?? 0), all = fell.reduce((t, x) => t + x, 0);
    let sum = 0;
    for (let k = 0; k < 24; k++) { sum += fell[k]; if (at + k >= 0 && at + k < n) out[at + k] = whole(a + (b - a) * (b > a && all ? sum / all : (k + 1) / 24)) }
  }
  return out;
}

export function pack(s, hour0, ground = {}) { // s: hourly arrays from read.mjs; ground: { 'YYYY-MM-DD': inches } -> { 'overview.json': object, ... }
  const n = s.rain.length, end = hour0 + n, files = {};
  const ints = { rain: s.rain, temp: s.temp, sky: s.sky, type: s.fog.map((f, h) => typeCode(f, s.snow[h], s.thunder[h])), wind: s.wind.map(windCode), ground: lying(ground, s.snow, hour0) };
  files['overview.json'] = { v: 1, hour0, hours: n, asos: ASOS, credit: CREDIT, sources: SOURCES };
  for (let y = new Date(hour0 * HOUR).getUTCFullYear(); Date.UTC(y, 0, 1) / HOUR < end; y++) for (let q = 0; q < 4; q++) {
    const a = Math.max(hour0, Date.UTC(y, q * 3, 1) / HOUR), b = Math.min(end, Date.UTC(y, q * 3 + 3, 1) / HOUR);
    if (a >= b) continue;
    const part = Object.fromEntries(Object.entries(ints).map(([k, v]) => [k, encode(v.slice(a - hour0, b - hour0), { rain: 'sum', wind: 'sum', temp: 'pair' }[k] || 'level')]));
    files[`${y}Q${q + 1}.json`] = { v: 1, hour0: a, n: b - a, s: part };
  }
  return files;
}

export function readRaw(raw) { // everything in raw/ -> { s, did, daily, ground, before }
  const reports = [], fives = new Map(), list = (dir) => fs.readdirSync(path.join(raw, dir)).filter((f) => f.endsWith('.gz')).sort().map((f) => path.join(raw, dir, f));
  for (const f of list('isd')) for (const r of csv(text(f))) { const o = isdReport(r); if (o && o.t < CUT) reports.push(o) }
  for (const f of list('ghcnh')) { const g = ghcnhReports(text(f), CUT); for (const r of g.reports) reports.push(r); for (const [h, a] of g.five) fives.set(h, a) }
  let last = 0; for (const r of reports) if (r.rank === 0 && r.t > last) last = r.t;
  const n = Math.ceil(last / HOUR) - FIRST, got = hours(reports, FIRST, n, fives), daily = {}, ground = {}, lows = {};
  for (const d of csv(text(path.join(raw, 'daily', 'USW00003812.csv.gz')))) {
    if (d.PRCP.trim()) daily[d.DATE] = Math.round(+d.PRCP * 100);
    if (d.TMIN.trim()) lows[d.DATE] = +d.TMIN;
    if (d.SNWD.trim()) ground[d.DATE] = +d.SNWD > 0 ? Math.max(1, Math.round(+d.SNWD)) : d.SNWD_ATTRIBUTES.startsWith('T') ? -1 : 0;
  }
  const warm = noWarmSnow(got, FIRST, lows), before = got.s.rain.slice(), did = { ...settle(got, FIRST, daily), warm };
  return { s: got.s, did, daily, ground, before };
}

async function main() {
  const o = { raw: path.join(here, 'raw'), out: path.join(here, '..', '..', 'data', 'public', 'weather') }, argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) if (/^--(raw|out)$/.test(argv[i]) && argv[i + 1]) o[argv[i].slice(2)] = path.resolve(argv[i + 1]); else throw new Error('unknown option ' + argv[i]);
  const { s, did, ground } = readRaw(o.raw), files = pack(s, FIRST, ground), n = s.rain.length;
  fs.mkdirSync(o.out, { recursive: true });
  for (const f of fs.readdirSync(o.out)) if (/^(\d{4}Q\d|overview)\.json$/.test(f) && !files[f]) fs.rmSync(path.join(o.out, f));
  let total = 0, gz = 0; const sizes = [];
  for (const [name, f] of Object.entries(files)) { const t = JSON.stringify(f), z = zlib.gzipSync(t).length; fs.writeFileSync(path.join(o.out, name), t); total += t.length; gz += z; if (name !== 'overview.json') sizes.push([t.length, z, name]) }
  sizes.sort((p, q) => p[0] - q[0]); const kb = (x) => (x / 1024).toFixed(1) + ' KB', mid = sizes[sizes.length >> 1], big = sizes.at(-1);
  console.log(`${new Date(FIRST * HOUR).toISOString().slice(0, 13)} to ${new Date((FIRST + n - 1) * HOUR).toISOString().slice(0, 13)} UTC: ${n} hours`);
  console.log(`${sizes.length} quarters, usually ${kb(mid[0])} (${kb(mid[1])} gzipped), largest ${big[2]} ${kb(big[0])} (${kb(big[1])}); all ${kb(total)} (${kb(gz)} gzipped)`);
  console.log(`rain settled by the daily totals: ${did.kept.length} suspect hours kept, ${did.parts} filled from specials or 5-minute depths, ${did.emptied.length} false ones emptied, noughts on ${did.doubted.length} days made unknown, and ${did.silent.length} more from hours the station was down`);
  console.log(`${did.traces} noughts made traces, because the reports say something fell; ${did.warm} hours of snow in warm air struck out`);
  console.log('hours unknown: ' + Object.keys(s).map((k) => `${k} ${s[k].filter((x) => x == null).length}`).join(', '));
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) await main();

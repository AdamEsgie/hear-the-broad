// NOAA's raw files -> one list of weather reports in one shape -> one value an hour. build.mjs packs what comes out.
// Field meanings are from NCEI's "Federal Climate Complex Data Documentation for Integrated Surface Data" and, for
// the raw METAR text, the Federal Meteorological Handbook No. 1.
import fs from 'node:fs';
import zlib from 'node:zlib';

export const HOUR = 3600000;
export const text = (file) => zlib.gunzipSync(fs.readFileSync(file)).toString();
export function csv(s) { // quoted CSV -> objects
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') cur += c; else if (s[i + 1] === '"') { cur += '"'; i++ } else q = false }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = '' }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = '' }
    else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row) }
  const head = rows.shift();
  return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

// A report: { t, rank, rain, temp, wind, sky, fog, snow, thunder }. null means the report does not say.
//   rank     0 the hourly report at its usual minute, 1 the hourly report sent early or late (minute 45 to 59), 2 the end of the
//            hour from another feed or a special, 3 a special in between; see rankOf()
//   rain     hundredths of an inch in the hour that ends with the report; -1 is a trace. Specials give a running total since
//            the last hourly report, so only one from minute 45 to 54 will do, and only where that report is missing
//   doubt    the same, but NOAA's automatic check called the value suspect (they are mostly the heaviest showers); see settle()
//   wet      true if the report mentions anything falling
//   bare     true if a machine's report has rain or snow falling and no P group: its gauge was out, and a nought is NOAA's filling; see settle()
//   seen     true if it says so in a way that makes a depth of nought a trace: see fell()
//   temp     whole F.   wind  { mph, dir }: dir in degrees it blows from, null when calm or variable
//   sky      0 clear, 1 few (1-2 eighths), 2 scattered (3-4), 3 broken (5-7), 4 overcast or hidden
//   said     true if the METAR text has a sky group, false if it has none, null if there is no text to tell. NOAA codes a missing
//            sky as clear, so clear needs more than the code
//   out      true if the row has no temperature: the station was down, and a nought for rain may be NOAA's filling; see settle()
//   fog      0 none, 1 mist, patches or fog nearby, 2 fog: under 5/8 mile
//   snow     0 none, 1 light, 2 moderate, 3 heavy; hint: true if only the remarks speak of it, see noWarmSnow().   thunder  0 or 1
//   liquid   true if rain or drizzle was falling as it was made, freezing or not, and no snow with it: see hours()
//   deaf     true if the report says its lightning sensor was out (TSNO)
const good = (q) => q !== '2' && q !== '3' && q !== '6' && q !== '7'; // 2 and 6 suspect, 3 and 7 wrong; letters are values a person checked
const F = (c) => Math.round(c * 1.8 + 32) + 0; // + 0: no minus nought
const mph = (ms) => Math.round(Math.round(ms * 1.943844) * 1.150779); // the anemometer reports whole knots
const FOG = 1006; // metres: 5/8 of a mile, where METAR changes from mist to fog
// The tower sends the hourly report a few minutes early or late now and then. The rain counter starts again right after it, so
// it goes ahead of any special, and a special after it already counts for the next hour. onTheHour: this source files hourly
// reports at minute 0 too (ISD does)
export function rankOf(min, routine, onTheHour) {
  const end = min >= 45 || (min === 0 && onTheHour);
  if (routine && end) return min === 54 || min === 0 ? 0 : 1;
  return end && min < 55 ? 2 : 3;
}
export const eighths = (n) => (n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 7 ? 3 : 4);

// ---- the raw text of a METAR (the only form used after August 2025; before that it settles a few doubts) -----------------
export function metar(s) {
  const m = /KAVL (\d{6})Z (.*)/.exec(s || '');
  if (!m) return null;
  const [body, rmk = ''] = m[2].replace(/=\s*$/, '').split(/\bRMK\b/), o = { rain: null, temp: null, wind: null, sky: null, fog: null, snow: null, thunder: null };
  let vis = null, layers = -1, fog = 0, snow = 0, thunder = 0, wet = false, groups = 0, x;
  if ((x = /\b(M?)(\d+ )?(?:(\d+)\/(\d+)|(\d+))SM\b/.exec(body))) vis = ((+x[2] || 0) + (x[5] ? +x[5] : x[3] / x[4])) * 1609.344 - (x[1] ? 1 : 0);
  if ((x = /\b(\d{3}|VRB)(\d{2,3})(?:G\d+)?KT\b/.exec(body))) o.wind = { mph: Math.round(+x[2] * 1.150779), dir: +x[2] && x[1] !== 'VRB' ? +x[1] || 360 : null };
  for (const w of body.split(/\s+/)) {
    if (/^(CLR(M?\d\d\/.*)?|CR|CL|LR)$/.test(w)) layers = Math.max(layers, 0); // clear, and four ways it arrives garbled: CLR16/09, CR, CL, LR
    if ((x = /^(CLR|SKC|FEW|SCT|BKN|OVC|VV)(\d{3}|$)/.exec(w))) layers = Math.max(layers, { CLR: 0, SKC: 0, FEW: 1, SCT: 2, BKN: 3, OVC: 4, VV: 4 }[x[1]]);
    if (!(x = /^(\+|-|VC)?(MI|PR|BC|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|IC|PL|GR|GS|UP)*)(BR|FG|FU|VA|DU|SA|HZ|PY)?$/.exec(w)) || !(x[2] || x[3] || x[4])) continue;
    const how = x[1] || '', kind = x[2] || '';
    groups++;
    if (kind === 'TS') thunder = 1;
    if (/SN|SG/.test(x[3]) && kind !== 'BL' && kind !== 'DR') snow = Math.max(snow, how === '-' ? 1 : how === '+' ? 3 : 2);
    if (x[3] && how !== 'VC') wet = true;
    if (/RA|DZ/.test(x[3]) && how !== 'VC') o.liquid = true;
    if (x[4] === 'FG') fog = Math.max(fog, how === 'VC' || /MI|PR|BC/.test(kind) ? 1 : 2);
    if (x[4] === 'BR') fog = Math.max(fog, 1);
  }
  const auto = /\bAO2\b/.test(rmk), un = (k) => new RegExp('\\b' + k + '\\b').test(rmk + ' ' + body);
  if (layers >= 0) o.sky = layers;
  if ((x = /\bT([01])(\d{3})/.exec(rmk))) o.temp = F((x[1] === '1' ? -1 : 1) * x[2] / 10); else if ((x = /\s(M?)(\d\d)\/(?:M?\d\d)?(?=\s|$)/.exec(body))) o.temp = F((x[1] ? -1 : 1) * x[2]);
  if ((x = /\bP(\d{4})\b/.exec(rmk))) o.rain = +x[1] || -1;

  if (/TS[BE]\d/.test(rmk)) thunder = 1; // began or ended since the last hourly report
  if (snow) o.liquid = false; else if (/SN(B\d*|E\d+)/.test(rmk)) { snow = 1; o.hint = true }
  o.wet = wet || /(RA|SN|DZ|PL|UP|GS|GR)[BE]\d/.test(rmk);
  const spoke = layers >= 0 || vis != null || o.temp != null; // it said something, so silence on the weather means none
  if (!groups && vis != null && vis < 9000) { o.cut = true; o.vis = vis } // below 7 miles the cause is always given, so the text is cut short here
  else if (spoke) {
    o.fog = fog; o.snow = un('PWINO') && !snow ? null : snow; o.thunder = thunder || (un('TSNO') ? null : 0); // TSNO: the lightning sensor was out
  }
  o.pno = un('PNO'); o.p = o.rain != null; o.deaf = un('TSNO');
  if (!o.p && auto && !o.pno && !o.wet && (spoke || o.wind)) o.rain = 0; // the P group is only left out when nothing fell, or when the station is down
  return o;
}

// ---- Global Hourly (ISD) rows: 1985 to August 2025 -----------------------------------------------------------------------
const SNOW_MW = { 22: 1, 26: 1, 68: 1, 69: 2, 70: 1, 71: 1, 72: 2, 73: 2, 74: 3, 75: 3, 77: 1, 78: 1, 83: 1, 84: 2, 85: 1, 86: 2 }; // 22, 26: in the hour before, not now
const SNOW_AW = { 24: 1, 67: 1, 68: 2, 70: 1, 71: 1, 72: 2, 73: 3, 77: 1, 78: 1, 85: 1, 86: 2, 87: 3 };
function automatic(codes, vis) { // the AW numbers
  const o = { fog: 0, snow: 0, thunder: 0, wet: false };
  for (const c of codes) {
    if (c === 26 || (c >= 90 && c <= 96)) o.thunder = 1;
    o.snow = Math.max(o.snow, SNOW_AW[c] || 0);
    if (c === 10 || c === 20 || c === 31) o.fog = Math.max(o.fog, 1);
    if (c === 30 || (c >= 32 && c <= 35)) o.fog = Math.max(o.fog, vis != null && vis <= FOG ? 2 : 1);
    if ((c >= 21 && c <= 25) || (c >= 40 && c <= 89) || c === 92 || c === 93 || c === 95 || c === 96) o.wet = true;
  }
  return o;
}
// A trace is coded as a depth of 0 marked 2, but the mark is missing from every hourly report before June 1996 and from some later
// ones: 0 marked as an ordinary depth, with rain in the same report. Two things in a report say that something fell all the same: the code for
// what was falling as it was made (not 95 or 97 alone: they are also used for thunder without rain), and the remarks on what
// began and ended since the last one: RB18E45 from the observers (R, L drizzle, S snow, IP ice, Z freezing, W showers),
// RAB18E45 from the machine, which adds a P group when its gauge felt any of it. See hours() for what is done with it
const liquid = (c) => (c >= 50 && c <= 67) || (c >= 80 && c <= 82); // drizzle, rain, showers of rain
const falling = (c) => (c >= 50 && c <= 75) || c === 77 || c === 79 || (c >= 80 && c <= 90);
const BEGAN = /(?<![A-Z\d])(?:R|RW|L|ZR|ZL|S|SW|SP|SG|IP|IPW)[-+]*(?:[BE]\d\d(?:\d\d)?)+(?!\d)/, BEGAN2 = /(?:RA|SN|DZ|PL|UP|GS|GR)[BE]\d/, PGROUP = /\bP\d{4}\b/;
function fell(mw, rem, raw) {
  if (mw.some(falling)) return true;
  if (rem.startsWith('AWY')) return BEGAN.test(rem.slice(6)); // AWY and the length of the text, three figures
  return PGROUP.test(rem) && (raw ? !!raw.wet : BEGAN2.test(rem));
}
export function isdReport(r) {
  const type = r.REPORT_TYPE.trim(), t = Date.parse(r.DATE + 'Z'), min = +r.DATE.slice(14, 16);
  if (!/^(SAO|SAOSP|FM-1[256]|SY-MT|SY-SA|AUTO)$/.test(type)) return null; // NSRDB is solar only; SOD and SOM are summaries
  const special = /SAOSP|FM-16|AUTO/.test(type), rank = rankOf(min, !special && type !== 'FM-12', true), raw = metar(r.REM);
  const o = { t, rank, rain: null, temp: null, wind: null, sky: null, fog: null, snow: null, thunder: null, out: r.TMP.startsWith('+9999'), said: raw ? raw.sky != null : /^SYN.* 72315 \S{5} \//.test(r.REM) ? false : null }; // SYNOP: a / where the cloud cover goes
  const list = (k, n) => Array.from({ length: n }, (_, i) => (r[k + (i + 1)] || '').split(',')).filter((a) => a[0]);
  let a = r.TMP.split(',');
  if (a[0] !== '+9999' && good(a[1])) o.temp = F(+a[0] / 10);
  a = r.WND.split(',');
  if (a[3] !== '9999' && good(a[4])) o.wind = { mph: mph(+a[3] / 10), dir: +a[3] && a[0] !== '999' && good(a[1]) && a[2] !== 'V' ? +a[0] : null };
  a = r.VIS.split(',');
  const vis = a[0] !== '999999' && good(a[1]) ? +a[0] : null;
  // rain: AA1 to AA4 are depths over 1, 3, 6 or 24 hours; only the one-hour depth counts, so nothing is added twice
  const mine = rank < 3 && !(special && min === 0); // a special on the hour has the next hour's rain
  if (mine) for (a of list('AA', 4)) if (a[0] === '01' && a[1] !== '9999' && !/[1578]/.test(a[2])) {
    const v = a[2] === '2' ? -1 : Math.round(+a[1] / 2.54);
    if (!good(a[3])) { if (!/[37]/.test(a[3])) o.doubt = v; continue }
    if (v === 0 && raw && raw.pno && !raw.p) continue; // the rain sensor was out: a nought from it says nothing
    o.rain = v; o.checked = /[45A-Z]/.test(a[3]);
  }
  if (mine && o.rain === null && o.doubt == null && raw && !r.AA1.startsWith('01')) o.rain = raw.rain;
  // sky: total cover, else the highest of the running sums, else the thickest layer
  const cover = (c) => { c = +c; return c <= 8 ? eighths(c) : c === 9 ? 4 : c >= 11 && c <= 13 ? 2 : c >= 14 && c <= 16 ? 3 : c >= 17 && c <= 19 ? 4 : -1 };
  const top3 = (xs) => { const m = Math.max(-1, ...xs); return m < 0 ? null : m };
  a = (r.GF1 || '').split(',');
  if (a[0] && good(a[2])) o.sky = top3([cover(a[0])]);
  o.sky ??= top3(list('GD', 4).filter((g) => good(g[2])).map((g) => ({ 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 4 })[g[0]] ?? -1));
  o.sky ??= top3(list('GA', 6).filter((g) => good(g[1])).map((g) => cover(g[0])));
  // present weather: AU is the METAR group code by code, MW and AW the synoptic numbers for the same
  const mw = list('MW', 5).filter((g) => good(g[1])).map((g) => +g[0]), aw = list('AW', 4).filter((g) => good(g[1])).map((g) => +g[0]), au = list('AU', 4).filter((g) => good(g[6]));
  o.seen = fell(mw, r.REM, raw); o.p = PGROUP.test(r.REM); o.bare = !o.p && /^(MET|SYN)/.test(r.REM) && mw.some(falling); o.deaf = /\bTSNO\b/.test(r.REM);
  // An empty row: no temperature, no wind, visibility missing or nought, no weather. NOAA fills it with a clear sky and no rain
  if (o.out && r.WND.split(',')[3] === '9999' && !vis && !o.sky && !r.GF1 && !mw.some((c) => c) && !aw.length && !au.length) {
    const said = raw || {};
    return Object.assign(o, { wet: !!said.wet, sky: said.sky ?? null, fog: said.fog ?? null, snow: said.snow ?? null, thunder: said.thunder ?? null });
  }
  if (o.sky === 0 && o.said === false) o.sky = null;
  if (o.temp == null && vis == null && !mw.length && !aw.length && !au.length && o.sky == null) return o; // nothing in it on the weather
  let fog = 0, thunder = 0, snow = 0, how = 2;
  for (const g of au) {
    if (g[5] !== '3') how = +g[0]; // the second half of a joined group (rain and snow) takes the strength of the first
    if (g[1] === '7') thunder = 1;
    if ((g[2] === '03' || g[2] === '04') && g[1] !== '4' && g[1] !== '5' && how !== 4) snow = Math.max(snow, how === 1 ? 1 : how === 3 ? 3 : 2);
    if (g[3] === '1') fog = Math.max(fog, 1);
    if (g[3] === '2') fog = Math.max(fog, how === 4 || /[123]/.test(g[1]) ? 1 : 2);
  }
  for (const c of mw) {
    if (c === 17 || c === 29 || c >= 91) thunder = 1;
    if (!au.length) snow = Math.max(snow, SNOW_MW[c] || 0);
    if (c === 10 || c === 11 || c === 12 || c === 28 || c === 40 || c === 41) fog = Math.max(fog, 1);
    if (c >= 42 && c <= 49) fog = Math.max(fog, vis != null && vis <= FOG ? 2 : 1); // before METAR an observer's F was any visibility up to 7 miles
  }
  const w = automatic(aw, vis);
  thunder ||= w.thunder; fog = Math.max(fog, w.fog); if (!au.length && !mw.length) snow = w.snow;
  o.liquid = !snow && (mw.some(liquid) || !!(raw && raw.liquid));
  if (raw) { thunder ||= raw.thunder || 0; if (!snow && raw.snow) { snow = raw.snow; o.hint = raw.hint } } // what began and ended between reports is only in the remarks
  o.wet = !!(raw && raw.wet) || au.some((g) => g[2] !== '00' && g[2] !== '99') || mw.some((c) => (c >= 20 && c <= 27) || (c >= 50 && c <= 99 && c !== 76)) || w.wet;
  o.fog = fog;
  o.snow = !snow && /\bPWINO\b/.test(r.REM) ? null : snow;
  o.thunder = !thunder && o.deaf ? null : thunder;
  return o;
}

// ---- GHCNh rows: from where ISD stops. Every one carries its METAR ----------------------------------------------------------
export function ghcnhReports(s, from) { // s: the text of the file
  const L = s.split('\n'), head = L[0].trim().split('|'), at = (k) => head.indexOf(k), iD = at('DATE'), iR = at('REM'), iT = at('REM_Report_Type'), i5 = at('precipitation_5_minute'), iA = [1, 2, 3].map((k) => at('pres_wx_AW' + k));
  const reports = [], five = new Map(), seen = new Set();
  for (let i = 1; i < L.length; i++) {
    const c = L[i].split('|');
    if (c.length < 20) continue;
    const t = Date.parse(c[iD] + 'Z'), m = metar(c[iR]);
    if (t < from) continue;
    if (c[i5] !== '' && c[i5] !== undefined) { const h = Math.floor(t / HOUR), a = five.get(h) || []; a.push(+c[i5]); five.set(h, a) }
    if (!m || seen.has(t + c[iR])) continue;
    seen.add(t + c[iR]);
    if (m.cut) { const aw = iA.map((k) => +((c[k] || '').split(':')[1] || NaN)).filter((x) => x === x); if (aw.length) Object.assign(m, automatic(aw, m.vis)) } // (NOAA's coded groups survive the cut)
    const rank = rankOf(new Date(t).getUTCMinutes(), c[iT] !== 'FM16', false);
    reports.push({ ...m, t, rank, rain: rank === 3 ? null : m.rain, said: m.sky != null });
  }
  return { reports, five };
}

// ---- reports -> hours -----------------------------------------------------------------------------------------------------
// The report made at the END of an hour speaks for that hour: h:54, or (h+1):00 before 1 July 1996. That is when the depth of the
// hour's rain is read, and it keeps rain and sky in step. Thunder and snow count if any report in the hour has them, but for snow in a
// special or the remarks when the hourly report has rain, enough of it to measure, and no snow: that was an hour of rain. (A trace stays snow:
// the machine calls the last flakes of a cold, windy hour freezing rain.) An hour with a depth of nought in which something was seen falling
// is marked slight: settle() makes it a trace.
export const hourOf = (t) => Math.ceil(t / HOUR) - 1;
const dateOf = (h) => new Date((h - 5) * HOUR).toISOString().slice(0, 10); // NOAA's days run on Eastern Standard Time all year
function running(reports) { // in order of time -> those before the rain counter started again: from the first smaller total on, it is the next hour's
  const size = (v) => (v === -1 ? 0.5 : v), out = [];
  let last = 0;
  for (const r of reports) { const v = r.rain ?? r.doubt; if (v != null) { if (size(v) < last) break; last = size(v) } out.push(r) }
  return out;
}
export function hours(reports, hour0, n, fives = new Map()) { // fives: hour -> the 5-minute depths in it, mm (2026 only)
  const five = (h) => { const a = fives.get(h); return a && a.length === 12 ? a.reduce((t, v) => t + Math.round(v / 0.254), 0) : null };
  const bins = Array.from({ length: n }, () => []), s = Object.fromEntries(['rain', 'temp', 'wind', 'sky', 'fog', 'snow', 'thunder'].map((k) => [k, new Array(n).fill(null)]));
  for (const r of reports) { const h = hourOf(r.t) - hour0; if (h >= 0 && h < n) bins[h].push(r) }
  const doubt = new Array(n).fill(null), part = new Array(n).fill(null), wet = new Array(n).fill(false), out = new Array(n).fill(false), slight = new Array(n).fill(false), hint = new Array(n).fill(false);
  bins.forEach((b, h) => {
    b.sort((p, q) => p.rank - q.rank || q.t - p.t); // the hourly report first, then the latest
    let main = b.filter((r) => r.rank === 0).sort((p, q) => !!q.checked - !!p.checked);
    if (!main.length) { main = running(b.filter((r) => r.rank === 1).reverse()).reverse(); b = [...main, ...b.filter((r) => !main.includes(r))] }
    const first = (k, from = b) => { for (const r of from) if (r[k] != null) return r[k]; return null };
    for (const k of ['temp', 'wind', 'fog']) s[k][h] = first(k);
    // If the texts at the end of the hour give no sky, a clear one that is only coded, in a row without a text, is NOAA's filling
    const told = b.filter((r) => r.rank < 3 && r.said != null), mute = told.length > 0 && !told.some((r) => r.said);
    s.sky[h] = first('sky', mute ? b.filter((r) => r.sky !== 0 || r.said) : b);
    const from = main.find((r) => r.rain != null);
    if (from) { s.rain[h] = from.rain; out[h] = from.rain === 0 && (!!from.out || main.some((r) => r.bare) && !main.some((r) => r.p)); const at = Math.max(...main.map((r) => r.t)); slight[h] = from.rain === 0 && b.some((r) => r.seen && r.t <= at) }
    else {
      const until = main.length ? Math.max(...main.map((r) => r.t)) : Infinity, early = [...main, ...running(b.filter((r) => r.rank < 3 && r.t <= until).sort((p, q) => p.t - q.t)).reverse()];
      doubt[h] = first('doubt', early); part[h] = first('rain', early) ?? five(h + hour0);
    }
    wet[h] = b.some((r) => r.wet);
    const any = b.filter((r) => r.thunder != null), white = b.filter((r) => r.snow != null), whole = (xs) => xs.some((r) => r.rank < 3);
    if (any.some((r) => r.thunder)) s.thunder[h] = 1; else if (whole(any) && !b.some((r) => r.deaf && r.rank < 3)) s.thunder[h] = 0;
    if (main.some((r) => r.liquid && (r.rain ?? r.doubt) > 0) && !main.some((r) => r.snow && !r.hint)) s.snow[h] = 0;
    else if (white.some((r) => r.snow)) { s.snow[h] = Math.max(...white.map((r) => r.snow)); hint[h] = white.every((r) => !r.snow || r.hint) } else if (whole(white)) s.snow[h] = 0;
  });
  for (let h = 1; h < n - 1; h++) { // a lone reading 14 F or more off both its neighbours is a slip (there is one: 9 November 2004)
    const [a, b, c] = s.temp.slice(h - 1, h + 2);
    if (a != null && b != null && c != null && Math.min(b - a, b - c) >= 14 || a != null && b != null && c != null && Math.min(a - b, c - b) >= 14) s.temp[h] = null;
  }
  return { s, doubt, part, wet, out, slight, hint };
}

// Snow that is only in the machine's remarks (SNB17E52) is a slip when the hour is 50 F or warmer, or has no temperature on a day that
// never went below 40 F: there are two, in September and November 2000. The codes for those hours say no snow
export function noWarmSnow({ s, hint }, hour0, lows) { // lows: { 'YYYY-MM-DD': the day's lowest temperature, F }
  let did = 0;
  hint.forEach((x, h) => { if (x && (s.temp[h] ?? lows[dateOf(hour0 + h)] + 10) >= 50) { s.snow[h] = 0; did++ } });
  return did;
}

// ---- NOAA's own daily total has the last word on the hours of its day (midnight to midnight, Eastern Standard Time) --------
// It is the figure people checked. Five things it settles, each only where the hours and the day disagree:
//   kept     a value marked suspect is kept if the day has room for it
//   emptied  rain in an hour when no report saw anything fall is a gauge being cleaned or tested if the day has no room for it: 0
//   parts    an hour with no hourly report takes the last special's running total, or twelve 5-minute depths, if the day has room
//   silent   a nought from a report without a temperature (the station was down), or with rain falling and no P group (the gauge was out),
//            is unknown if the day had more rain than its hours
//   doubted  if the day had 0.10 in or more and the hours do not have half of it, their noughts are not to be believed: unknown
// Last, the noughts that are left where something was seen falling become traces.
export function settle({ s, doubt, part, wet, out, slight = [] }, hour0, daily) { // daily: { 'YYYY-MM-DD': hundredths of an inch }
  const n = s.rain.length, did = { kept: [], emptied: [], doubted: [], silent: [], parts: 0, traces: 0 }, amount = (v) => Math.max(0, v || 0);
  for (const [date, p] of Object.entries(daily)) {
    const a = Date.parse(date + 'T05:00Z') / HOUR - hour0, day = Array.from({ length: 24 }, (_, k) => a + k).filter((h) => h >= 0 && h < n);
    if (!day.length) continue;
    let sum = day.reduce((t, h) => t + amount(s.rain[h]), 0);
    for (const h of day.filter((k) => doubt[k] != null).sort((x, y) => doubt[y] - doubt[x])) if (sum + amount(doubt[h]) <= p + 3) { s.rain[h] = doubt[h]; sum += amount(doubt[h]); did.kept.push([h, doubt[h]]) }
    for (const h of day) if (s.rain[h] == null && part[h] != null && sum + amount(part[h]) <= p + 3) { s.rain[h] = part[h]; sum += amount(part[h]); did.parts++ }
    if (day.length < 24) continue;
    for (const h of day.filter((k) => s.rain[k] > 0 && !wet[k]).sort((x, y) => s.rain[y] - s.rain[x])) if (sum > p + 3 && sum - s.rain[h] >= p - 3) { sum -= s.rain[h]; did.emptied.push([h, s.rain[h]]); s.rain[h] = 0 }
    if (sum < p - 1) for (const h of day) if (out[h] && s.rain[h] === 0) { s.rain[h] = null; did.silent.push(h) }
    if (p >= 10 && sum < p / 2) { const dry = day.filter((h) => s.rain[h] === 0); for (const h of dry) s.rain[h] = null; if (dry.length) did.doubted.push([date, p, sum, dry.length]) }
  }
  for (let h = 0; h < n; h++) if (!(dateOf(hour0 + h) in daily)) s.rain[h] ??= part[h]; // days NOAA has not summed up yet
  for (let h = 0; h < n; h++) if (slight[h] && s.rain[h] === 0) { s.rain[h] = -1; did.traces++ }
  return did;
}

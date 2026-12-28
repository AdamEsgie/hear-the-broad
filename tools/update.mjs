// Brings the site's data up to now, so that visitors read files and do not all ask USGS. GitHub runs it twice an hour (.github/workflows/site.yml).
//   node tools/update.mjs [--data dir]             USGS_KEY in the environment is sent as the API key, if there is one
// asks USGS once and the National Weather Service once, and writes
//   data/public/now/river.csv   USGS's answer as it came: 15 days of readings. src/river.js reads it before it asks USGS itself. Git does not keep it
//   data/public/now/sky.json    { at, files, hour0, sky, snow, rain, fog }: the airport's hours since the weather files end (files: that hour), added to
//                               what was there (the service only goes back about four days). src/weather.js reads it
//   data/snapshot.json          the week the page itself carries
//   data/public/archive/        the river's record, carried on to now. The last 15 days are taken again, because USGS corrects and withdraws readings.
//                               If it ends earlier than that, the days between are asked for first
//   node tools/update.mjs --weather [--data dir] [--raw dir]
// brings data/public/weather/ up to date from NOAA's hourly and daily files (some 50 MB, kept in raw). An hour without a report keeps what was known of it
//
// It says fresh=true when there are new readings, and keep=true when what git has is two days old: then run it with --weather and commit data/.
// If USGS does not answer nothing is written. What needs somebody to look is printed as an error, and once a day it ends with one, so that GitHub writes.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { build as buildRiver, hourly } from './archive.mjs';
import { FIRST, encode, pack, readRaw, typeCode } from './noaa/build.mjs';

const HOUR = 36e5, DAY = 24 * HOUR, here = import.meta.dirname, src = path.join(here, '..', 'src');
const read = (f) => fs.readFileSync(f, 'utf8'), json = (f) => JSON.parse(read(f)), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const write = (f, text) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.part', text); fs.renameSync(f + '.part', f) };
const complain = (m) => { console.log('::error::' + m); if (process.env.GITHUB_EVENT_NAME !== 'schedule' || new Date().getUTCHours() === 14) process.exitCode = 1 };
const ask = globalThis.fetch; // (the page's scripts get another one below: their files lie on this disk)
globalThis.window ||= globalThis;
for (const f of ['normals.js', 'live.js', 'archive.js', 'weather.js']) vm.runInThisContext(read(path.join(src, f)), f);

// ---- USGS ---------------------------------------------------------------------------------------------------------
async function usgs(from, to) { // the last 15 days, or from .. to -> [the CSV, the week at its end]; null if there is no answer
  const headers = process.env.USGS_KEY ? { 'X-Api-Key': process.env.USGS_KEY } : {}, z = (t) => new Date(t).toISOString().slice(0, 19) + 'Z';
  const url = from ? HTB_LIVE.urls.ogc.replace('time=P15D', `time=${z(from)}/${z(to)}`) : HTB_LIVE.urls.ogc;
  for (let k = 0; ; k++) {
    try {
      const r = await ask(url, { headers, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const csv = await r.text(); return [csv, HTB_LIVE.fromIV(csv, { source: 'usgs-ogc-api' })];
    } catch (e) { console.log(`USGS, try ${k + 1}: ${e.message}`); if (k >= 3) return null; await sleep(5000 * 3 ** k) }
  }
}

// ---- the river's record --------------------------------------------------------------------------------------------
export function carryOn(dir, csv, now, before = []) { // the files in dir and the readings in csv -> the same files up to the newest hour, as archive.mjs builds them
  const o = json(path.join(dir, 'overview.json')), s = Object.fromEntries(Object.keys(o.series).map((k) => [k, Array(o.hours).fill(null)])), decode = HTB_ARCHIVE._test.decode;
  for (const f of fs.readdirSync(dir).filter((x) => /^\d{4}\.json$/.test(x))) {
    const y = json(path.join(dir, f)); for (const k in y.s) decode(y.s[k], o.series[k], y.n).forEach((x, i) => { if (x === x) s[k][y.hour0 - o.hour0 + i] = x });
  }
  const est = (d) => new Date((o.day0 + d * 24 - 5) * HOUR).toISOString().slice(0, 10), figures = {}; // the days that only have USGS's own daily figure
  decode(o.flow, { log: o.flowLog }, o.days).forEach((x, d) => { const at = o.day0 - o.hour0 + d * 24; if (x === x && s.A.slice(at, at + 24).filter((y) => y != null).length < 18) figures[est(d)] = x });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'htb-now-')), a15 = Math.ceil((now - 15 * DAY) / HOUR) * HOUR, b = Math.ceil(now / HOUR) * HOUR;
  const jobs = [...before, { a: a15, b, csv }].map((j, i) => { const file = path.join(tmp, i + '.csv.gz'); fs.writeFileSync(file, zlib.gzipSync(j.csv)); return { kind: 'flow', a: j.a, b: j.b, file } }); // before: older answers, [{ a, b, csv }]
  const a = jobs[0].a, from = a / HOUR - o.hour0, got = hourly(jobs, a / HOUR); fs.rmSync(tmp, { recursive: true });
  if (from > o.hours) throw new Error(`the river's record would get a hole of ${from - o.hours} hours`);
  const n = from + got.n; // the answer has the say on its days, also where it has no reading (any more). What it lacks by accident comes back with the next one
  for (const k in s) { // (its very first hour may lack a part; and of a series that is not in it at all the old hours stay)
    const there = got.s[k].some((x) => x != null); s[k] = Array.from({ length: n }, (_, h) => (there && h > from ? got.s[k][h - from] : s[k][h] ?? null));
  }
  const made = buildRiver({ n, s }, o.hour0, figures), ov = made['overview.json'];
  for (const k of ['moments', 'crests']) ov[k] = ov[k].map((m) => (m.h < a / HOUR && o[k].find((x) => x.kind === m.kind && Math.abs(x.h - m.h) < 48)) || m); // (the files round the flow a little: an old peak keeps its figure and its hour)
  return made;
}
async function missing(dir, now) { // the days between the record's end and the last 15 -> [{ a, b, csv }]
  const o = json(path.join(dir, 'overview.json')), to = Math.ceil((now - 15 * DAY) / HOUR) * HOUR, out = [];
  if (to < (o.hour0 + o.hours - 12) * HOUR) return out;
  for (let a = (o.hour0 + o.hours - 24) * HOUR; a < to; a = out.at(-1).b) {
    const b = Math.min(to, a + 45 * DAY), got = await usgs(a, b); if (!got) throw new Error('USGS did not give the days since the record ends');
    out.push({ a, b, csv: got[0] }); await sleep(2000);
  }
  return out;
}

// ---- NOAA's record ------------------------------------------------------------------------------------------------
export function newer(dir, files, sky = null) { // the weather files that may be replaced: only those made wholly from NOAA's newer dataset, and only if they agree with what is there
  const o = json(path.join(dir, 'overview.json')), n = files['overview.json'].hours, out = { 'overview.json': files['overview.json'] }, HOW = { rain: 'sum', wind: 'sum', temp: 'pair' }, NONE = -32768, lost = {}; let same = 0, all = 0, kept = 0;
  if (n < o.hours) throw new Error(`NOAA's files end ${o.hours - n} hours earlier than ours`);
  const later = (h) => { // what the page's own list knows of an hour, as the files write it
    const i = sky ? h - sky.hour0 : -1; if (!(i >= 0 && i < sky.sky.length)) return {};
    return { sky: sky.sky[i], rain: sky.rain[i], type: typeCode(sky.fog[i], sky.snow[i], null) };
  };
  for (const [name, f] of Object.entries(files)) {
    if (!/^\d/.test(name) || name < '2025Q4') continue;
    const had = path.join(dir, name), was = fs.existsSync(had) ? json(had) : null, now = {}, old = {};
    for (const k in f.s) { now[k] = Array.from(HTB_WEATHER._test.decode(f.s[k], f.n, HOW[k])); old[k] = was ? HTB_WEATHER._test.decode(was.s[k], was.n, HOW[k]) : [] }
    for (let i = 0; i < f.n; i++) {
      const silent = now.sky[i] === NONE && now.temp[i] === NONE && now.type[i] === NONE, more = silent ? later(f.hour0 + i) : {}; // no report in that hour
      for (const k in now) {
        const p = old[k][i] ?? NONE; if (now[k][i] !== NONE) { if (p !== NONE) { all++; if (p === now[k][i]) same++ } continue }
        if (k !== 'ground' && !silent) { if (p !== NONE) lost[k] = (lost[k] || 0) + 1; continue } const x = p !== NONE ? p : more[k] ?? NONE; if (x !== NONE) { now[k][i] = x; kept++ }
      }
    }
    out[name] = { ...f, s: Object.fromEntries(Object.entries(now).map(([k, v]) => [k, encode(v.map((x) => (x === NONE ? null : x)), HOW[k] || 'level')])) };
  }
  console.log(`NOAA: ${n - o.hours} more hours; ${all - same} of ${all} known values changed; ${kept} kept that it does not have; lost ${JSON.stringify(lost)}`);
  if (same < 0.98 * all || Object.values(lost).some((x) => x > 72)) throw new Error('too much of it changed');
  return out;
}
function weather(pub, raw) {
  const dir = path.join(pub, 'weather'), skyFile = path.join(pub, 'now', 'sky.json');
  if (!raw) {
    raw = path.join(here, 'noaa', 'raw'); fs.mkdirSync(path.join(raw, 'isd'), { recursive: true }); // (the older dataset ended in 2025: its files are not needed)
    for (const d of ['ghcnh', 'daily']) { fs.rmSync(path.join(raw, d), { recursive: true, force: true }); try { execFileSync(process.execPath, [path.join(here, 'noaa', 'fetch.mjs'), d], { stdio: 'inherit', timeout: 4 * 6e4 }) } catch {} } // (a new year's file may not be there yet)
  }
  const { s, ground } = readRaw(raw), made = newer(dir, pack(s, FIRST, ground), fs.existsSync(skyFile) ? json(skyFile) : null);
  for (const [name, f] of Object.entries(made)) write(path.join(dir, name), JSON.stringify(f));
}

// ---- all of it ----------------------------------------------------------------------------------------------------
async function main() {
  const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(k); return i < 0 ? null : path.resolve(argv[i + 1]) }, data = opt('--data') || path.join(here, '..', 'data'), pub = path.join(data, 'public'), now = Date.now();
  if (argv.includes('--weather')) return weather(pub, opt('--raw'));
  const say = (k, v) => { console.log(`${k}=${v}`); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`) };
  const skyFile = path.join(pub, 'now', 'sky.json'), had = fs.existsSync(skyFile) ? json(skyFile) : null, age = had ? now - had.at : Infinity;
  const got = await usgs();
  if (!got) { say('fresh', false); say('keep', false); if (!had || age > 5 * DAY) complain('USGS has not answered ' + (had ? 'for days' : 'yet')); return }
  const [csv, w] = got; let keep = age > 2 * DAY;
  if (now - Date.parse(w.latest) > DAY) complain(`the newest reading is from ${w.latest}`);

  const o = json(path.join(pub, 'weather', 'overview.json')), files = o.hour0 + o.hours, t0 = Math.floor(Date.parse(w.start) / HOUR) * HOUR, n = w.g.A.q.length;
  if (!keep && now - files * HOUR > 20 * DAY) complain(`the weather files end on ${new Date(files * HOUR).toISOString().slice(0, 10)}: NOAA's newer ones were not there, or were not taken`);
  globalThis.fetch = (u, x) => (/^https:/.test(u) ? ask(u, x) : Promise.resolve({ ok: true, json: async () => json(path.join(pub, u.replace(/^data\//, ''))) }));
  if (had) HTB_WEATHER.addRecent(had);
  await HTB_WEATHER.load(t0, n); await HTB_WEATHER.live(); if (HTB_WEATHER.lastError) console.log('the weather service: ' + HTB_WEATHER.lastError);
  const x = HTB_WEATHER.recent() || { hour0: 0, sky: [], snow: [], rain: [], fog: [] };
  const h = Array.from({ length: n }, (_, i) => HTB_WEATHER.at(t0 + i * HOUR) || {});
  w.weather = { hour0: t0 / HOUR, sky: h.map((a) => a.sky ?? null), snow: h.map((a) => a.snow ?? null), fog: h.map((a) => a.fog ?? null), rain: h.map((a) => (a.trace ? -1 : a.rain == null ? null : Math.round(a.rain * 100))) }; // as addRecent takes it
  w.key = 'snapshot'; delete w.live; delete w.bytes; // (its gaps stay: they say whether the rain gauge is out)
  try { for (const [name, f] of Object.entries(carryOn(path.join(pub, 'archive'), csv, now, await missing(path.join(pub, 'archive'), now)))) write(path.join(pub, 'archive', name), JSON.stringify(f)) }
  catch (e) { keep = false; complain('the river archive was left as it was: ' + e.message) } // (the page fills in the days since then by itself)
  write(skyFile, JSON.stringify({ at: keep || !had ? now : had.at, files, ...x })); write(path.join(data, 'snapshot.json'), JSON.stringify(w)); write(path.join(pub, 'now', 'river.csv'), csv);
  console.log(`river to ${w.latest}, ${w.g.A.q.at(-1)} cfs at Asheville; sky to ${x.sky.length ? new Date((x.hour0 + x.sky.length) * HOUR).toISOString() : 'the end of the files'}`);
  say('fresh', true); say('keep', keep);
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) await main();

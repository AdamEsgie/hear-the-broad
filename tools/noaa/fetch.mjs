// Fetches the raw NOAA files into raw/, gzipped. A file already there is never asked for again (delete it to refresh it).
//   node tools/noaa/fetch.mjs [isd|ghcnh|daily|all]     25 MB in all; three requests at a time at most, polite retries, no key and no personal details
// To bring the record up to date: delete this year's file in raw/ghcnh and raw/daily/USW00003812.csv.gz, run this, then build.mjs.
// Git does not keep raw/
// (Local Climatological Data was looked at and is not used: it is made from GHCNh, in local time)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const raw = path.join(import.meta.dirname, 'raw'), what = process.argv[2] || 'all';
const API = 'https://www.ncei.noaa.gov/access/services/data/v1', jobs = [];
const isdTypes = ['TMP', 'WND', 'VIS', 'CIG', 'AA1', 'AA2', 'AA3', 'AA4', 'AJ1', 'AU1', 'AU2', 'AU3', 'AU4', 'AW1', 'AW2', 'AW3', 'AW4', 'GA1', 'GA2', 'GA3', 'GA4', 'GA5', 'GA6', 'GD1', 'GD2', 'GD3', 'GD4', 'GF1', 'MW1', 'MW2', 'MW3', 'MW4', 'MW5', 'AT1', 'AT2', 'AT3', 'AT4', 'REM'];
for (let y = 1985; y <= 2025; y++) jobs.push({ kind: 'isd', file: `isd/${y}.csv.gz`, url: `${API}?dataset=global-hourly&stations=72315003812&startDate=${y}-01-01&endDate=${y}-12-31&format=csv&dataTypes=${isdTypes}` });
const now = new Date().getUTCFullYear();
for (let y = 2024; y <= now; y++) jobs.push({ kind: 'ghcnh', file: `ghcnh/${y}.psv.gz`, url: `https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/${y}/psv/GHCNh_USW00003812_${y}.psv` });
jobs.push({ kind: 'daily', file: 'daily/USW00003812.csv.gz', url: `${API}?dataset=daily-summaries&stations=USW00003812&startDate=1985-01-01&endDate=${now}-12-31&format=csv&includeAttributes=true&units=standard` });
jobs.push({ kind: 'daily', file: 'daily/USW00013872-downtown.csv.gz', url: `${API}?dataset=daily-summaries&stations=USW00013872&startDate=2010-01-01&endDate=2025-12-31&dataTypes=PRCP&format=csv&units=standard&includeStationName=true` }); // NOAA's gauge downtown, to compare: the site does not use it
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const todo = jobs.filter((j) => (what === 'all' || j.kind === what) && !fs.existsSync(path.join(raw, j.file)));
let failed = 0;
await Promise.all([0, 1, 2].map(async () => {
  for (let j; (j = todo.shift());) {
    for (let k = 0; ; k++) {
      const t = Date.now();
      try {
        const r = await fetch(j.url, { signal: AbortSignal.timeout(300000) });
        if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status });
        const text = await r.text();
        if (!/^"?STATION/.test(text)) throw new Error('not the CSV we asked for: ' + text.slice(0, 80));
        const f = path.join(raw, j.file); fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f + '.part', zlib.gzipSync(text)); fs.renameSync(f + '.part', f);
        console.log(`${j.file}  ${(text.length / 1e6).toFixed(2)} MB  ${text.split('\n').length - 1} lines  ${((Date.now() - t) / 1000).toFixed(0)} s`);
        break;
      } catch (e) {
        if (k >= 4 || (e.status && e.status !== 429 && e.status < 500)) { console.log(`FAILED ${j.file}: ${e.message}`); failed++; break }
        await sleep(3000 * 2 ** k * (0.75 + Math.random() / 2));
      }
    }
    await sleep(400);
  }
}));
process.exit(failed ? 1 : 0);

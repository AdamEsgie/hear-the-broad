// Builds both pages of the site into dist/. No dependencies: node build.mjs [srcDir] [distDir] [--test]
//   dist/index.html          the page (a complete document; everything inline except Strudel, which adapter.js fetches from jsDelivr)
//   dist/saved.html          the same page for a host that lets no page ask USGS: it plays the saved readings, under the saved sky, and never asks
//   dist/how.html            How the music is made, the page that explains it (how/build.mjs)
//   dist/icon.png, dist/icon-180.png   the icon in a tab and on a phone's home screen (icon.mjs)
//   dist/data/...            the river's archive and the weather's (data/public/), which the page fetches by relative path
// and with --test, the same pages where something is missing (a build without it takes them away again):
//   dist/_csp.html           under a content security policy that lets it ask nobody
//   dist/_strict.html        that policy, and jsDelivr may give the library but not the filter worklet
//   dist/_rm.html            prefers-reduced-motion emulated for scripts
//   dist/_core.html          the river, the player and the sound with bare buttons, no picture (where there is a tools/core.html)
//   dist/_how_csp.html, dist/_nolib.html     how.html under that policy, and without the synth library
// The two pages link to each other as how.html and index.html. For a copy hosted elsewhere, in the environment:
//   HTB_HOW=<address>  where the page's link to how.html leads     HTB_HOME=<address>  where how.html leads back to
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { icon, LINKS } from './icon.mjs';
const here = import.meta.dirname, args = process.argv.slice(2).filter((a) => a !== '--test'), test = process.argv.includes('--test');
const src = path.resolve(args[0] || path.join(here, 'src')), dist = path.resolve(args[1] || path.join(here, 'dist'));
const read = (f) => fs.readFileSync(path.join(src, f), 'utf8'), json = (f) => JSON.parse(fs.readFileSync(path.join(here, 'data', f), 'utf8'));
const files = {
  RIVER: ['normals.js', 'live.js', 'archive.js', 'weather.js', 'river.js'], MUSIC: ['engine.js', 'adapter.js', 'player.js'],
  PAGE: ['pixel.js', 'eggs.js', 'state.js', 'trees.js', 'city.js', 'boat.js', 'vista.js', 'critters.js', 'calls.js', 'map.js', 'ui.js', 'hud.js', 'game.js'],
};
const now = fs.existsSync(path.join(here, 'data', 'public', 'now', 'river.csv')); // does the site keep the newest readings beside the page (tools/update.mjs)?
const data = 'window.HTB_DATA = ' + JSON.stringify({ weeks: { snapshot: json('snapshot.json') }, eggs: json('eggs.json'), now }) + ';';
const fill = (template) => template.replace(/\/\*@@(\w+)@@\*\//g, (_, k) => { // /*@@RIVER@@*/ and so on in a template: the files above
  if (k !== 'DATA' && !files[k]) throw new Error('unknown slot ' + k);
  const x = k === 'DATA' ? data : files[k].map(read).join('\n'); if (/<\/script/i.test(x)) throw new Error('literal closing script tag inside ' + k); return x;
});
const page = fill(read('page.tpl.html')), at = page.indexOf('</style>') + '</style>'.length, head = page.slice(0, at), body = page.slice(at); // the template opens with the head
const how = process.env.HTB_HOW ? `<script>window.HTB_HOW = ${JSON.stringify(process.env.HTB_HOW)}</script>\n` : '';
const doc = (meta = '', pre = '') => `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${meta}${LINKS}${head}\n</head>\n<body>\n${how}${pre}${body}\n</body>\n</html>\n`;
const csp = "default-src 'none'; script-src 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src blob: 'self'";
const policy = (p) => `<meta http-equiv="Content-Security-Policy" content="${p}">\n`;
const rm = "<script>(()=>{const mm=matchMedia.bind(window);window.matchMedia=(q)=>/prefers-reduced-motion:\\s*reduce/.test(q)?{matches:true,media:q,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}}:mm(q)})()</script>\n";
fs.mkdirSync(dist, { recursive: true });
const out = (f, s) => fs.writeFileSync(path.join(dist, f), s);
for (const f of ['_csp', '_strict', '_rm', '_core']) fs.rmSync(path.join(dist, f + '.html'), { force: true }); // never published by accident
out('icon.png', icon(96, true)); out('icon-180.png', icon(180)); out('index.html', doc()); out('saved.html', doc('', '<script>window.HTB_SAVED = true</script>\n'));
if (test) {
  out('_csp.html', doc(policy(csp))); out('_strict.html', doc(policy(csp.replace('https://cdn.jsdelivr.net', 'https://cdn.jsdelivr.net/npm/@strudel/')))); out('_rm.html', doc('', rm));
  const core = path.join(here, 'tools', 'core.html'); if (fs.existsSync(core)) out('_core.html', fill(fs.readFileSync(core, 'utf8')));
}
for (const d of fs.readdirSync(path.join(here, 'data', 'public'))) fs.rmSync(path.join(dist, 'data', d), { recursive: true, force: true }); // a file that has gone from there goes from here
fs.cpSync(path.join(here, 'data', 'public'), path.join(dist, 'data'), { recursive: true });
console.log(`dist/index.html ${Buffer.byteLength(doc())} bytes; snapshot ${json('snapshot.json').start} .. ${json('snapshot.json').end}`);
execFileSync(process.execPath, [path.join(here, 'how', 'build.mjs'), '--main', src, '--out', dist, ...(test ? ['--test'] : [])], { stdio: 'inherit' });

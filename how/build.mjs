// Builds How the music is made, the page that explains the main one. No dependencies. build.mjs runs this; alone, to work on the page:
//   node how/build.mjs [--home <address of the main page>] [--source <address of the public code>] [--copy <text.md instead of copy/FINAL.md>] [--out <folder>] [--main <the main page's src>] [--test]
//   dist/how.html          the page, a complete document. Everything is inline except Strudel, which adapter.js fetches from jsDelivr
// and with --test, taken away again by a build without it:
//   dist/_how_csp.html     the same under the content security policy that build.mjs has
//   dist/_nolib.html       that policy without jsDelivr, so the synth library cannot load
// The words are copy/FINAL.md and src/copy.js, the scripts how/src/ and the main page's (tools/source.mjs), the numbers in the figures the engine's own (tools/bake.mjs)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { bake } from './tools/bake.mjs';
import { png } from './tools/png.mjs';
import { MAIN, source } from './tools/source.mjs';
import { LINKS } from '../icon.mjs';
const here = import.meta.dirname, arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] };
const HOME = arg('home', process.env.HTB_HOME || 'index.html'), SOURCE = arg('source', process.env.HTB_SOURCE || ''), dist = path.resolve(arg('out', path.join(here, '..', 'dist')));
const read = source(path.resolve(arg('main', MAIN))), data = (f) => fs.readFileSync(path.join(here, 'data', f)), stop = (m) => { console.error('build stopped: ' + m); process.exit(1) };

// ---- the words, the week, and what the engine makes of it ---------------------------------------------------------------------------------
const box = vm.createContext({}); vm.runInContext(read('copy.js') + ';globalThis.COPY=HOW_COPY;' + read('pixel.js') + ';globalThis.PX=PX;', box); const { COPY, PX } = box;
const week = JSON.parse(data('day.json')), D = bake(read, week), sky = JSON.parse(data('sky.json'));
let text = fs.readFileSync(arg('copy') ? path.resolve(arg('copy')) : path.join(here, 'copy', 'FINAL.md'), 'utf8');
if (!SOURCE) { text = text.replace(/ ?[^.\n]*\]\(\{source\}\)[^.\n]*\./g, ''); console.log('no HTB_SOURCE: the page does not link to its code. A public page has to (LICENSE)') } // the sentence with the link is left out until there is an address
text = text.replace(/<!--[\s\S]*?-->/g, '').replace(/\{\{([\w.]+)\}\}/g, (_, p) => { const v = p.split('.').reduce((o, k) => (o == null ? o : o[k]), D); if (v == null || typeof v === 'object') stop(`no such number: {{${p}}}`); return typeof v === 'number' && v >= 1000 ? Math.round(v).toLocaleString('en-US') : v });

// ---- Markdown, the little that copy.js describes ---------------------------------------------------------------------------------------------------
const esc = (s) => s.replace(/&(?!\w+;|#\d+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const curl = (s) => s.replace(/(^|[\s(\[/])"/g, '$1\u201c').replace(/"/g, '\u201d').replace(/(^|[\s(\[])'/g, '$1\u2018').replace(/'/g, '\u2019');
const MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December', tied = (s) => s.replace(/© (?=\d)/g, '©\u00a0').replace(/(\d) (am|pm|cfs|bars|notes|times|inches|FNU)\b/g, '$1\u00a0$2').replace(new RegExp(`\\b(${MONTH}) (\\d{1,2})\\b`, 'g'), '$1\u00a0$2'); // a number stays on the line of its unit
const inline = (s) => curl(tied(s.trim())).replace(/&(?!\w+;|#\d+;)/g, '&amp;').replace(/</g, '&lt;').replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, a, u) => `<a href="${esc(u.replace('{home}', HOME).replace('{source}', SOURCE))}">${a}</a>`).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
const ending = (s, n) => { const w = s.trim().split(' '); let k = w.length - 1; while (k > 0 && w.length - k < 4 && w.slice(k).join(' ').length < n) k--; return w.length - k < w.length ? w.slice(0, k).join(' ') + ' ' + w.slice(k).join('\u00a0') : s }; // no last line of one short word
const plain = (s) => esc(curl(s.trim())), first = (s) => s[0].toUpperCase() + s.slice(1);
const FIGS = ['tune', 'band', 'chords', 'scales', 'tone', 'clock'], used = {}; let warned = 0; const warn = (m) => { warned++; console.warn('! ' + m) };
const split = (s) => s.split(s.includes('|') ? '|' : ' / ').map((x) => x.trim()).filter(Boolean); // "a | b | c", or "a / b / c"
const KINDS = { button: 'buttons', buttons: 'buttons', columns: 'columns', rows: 'parts', switches: 'switches' };
const NEED = { tune: { buttons: [4] }, chords: { buttons: [2] }, scales: { buttons: [4] }, band: { columns: [4], parts: [7, 8] }, tone: { switches: [3] }, clock: { rows: [6] } };
function parse(name, lines) { // the lines under a [figure]
  const w = { rows: [], extra: [] };
  for (const l of lines) {
    const m = l.match(/^([^:]+):\s*(.*)$/); if (!m) { w.extra.push(l); continue } const k = m[1].toLowerCase(), to = KINDS[k];
    if (k === 'caption') w.caption = m[2]; else if (k === 'labels' && !m[2]) continue; else if (to) w[to] = [...(w[to] || []), ...split(m[2])]; else if (name === 'clock') w.rows.push([m[1], m[2]]); else w.extra.push(l);
  }
  if (w.switches) w.switches = w.switches.map((s) => { const m = s.match(/^(.+?):\s*(.+?)\s\/\s(.+)$/) || s.match(/^(.+?),\s*(.+?)\sor\s(.+)$/); return m && m.slice(1) }).filter(Boolean);
  return w;
}
const STAND_IN = {}; for (const b of fs.readFileSync(path.join(here, 'copy', 'LONG.md'), 'utf8').replace(/<!--[\s\S]*?-->/g, '').trim().split(/\n\s*\n/)) { const l = b.trim().split('\n'), m = l[0].match(/^\[(\w+)\]$/); if (m && FIGS.includes(m[1])) STAND_IN[m[1]] = parse(m[1], l.slice(1).map((x) => x.trim())) }
function words(name, lines) { // what a text leaves out, or has the wrong number of, comes from copy/LONG.md, and the build says so
  const w = parse(name, lines); for (const l of w.extra) warn(`[${name}]: no place in the figure for "${l}"`);
  for (const [k, n] of Object.entries(NEED[name])) { const got = (w[k] || []).length; if (!n.includes(got)) { if (!STAND_IN[name] || !n.includes((STAND_IN[name][k] || []).length)) stop(`[${name}] needs ${n.join(' or ')} ${k === 'parts' ? 'rows' : k}, the text has ${got}`); warn(`[${name}] needs ${n.join(' or ')} ${k === 'parts' ? 'rows' : k}, the text has ${got}: taken from copy/LONG.md`); w[k] = STAND_IN[name][k] } }
  if (name === 'band') w.columns = w.columns.map((c) => c.replace(/^\d[\d.]*\s*×?/, '').replace(/\(?\s*times normal\)?/, '').replace(/^[\s(]+|[\s)]+$/g, '')); // the picture prints the numbers itself: only a name is kept
  if (name === 'clock' && !w.buttons) warn('[clock] has no "Button: ..." line, so nothing plays the whole day');
  return (used[name] = w);
}

// ---- the figures' markup: real buttons, with the pictures inside or beside them -----------------------------------------------------------------------
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], names = (notes) => notes.map((n) => NOTE[n[2] % 12]).join(' '), list = (a) => a.map((x) => x.toLocaleString('en-US')).join(', ');
const key = (id, label, cls = '') => `<button type="button" class="key${cls}" data-play="${id}"><i aria-hidden="true"></i><span>${plain(label)}</span></button>`, tag = (label) => `<span class="tag"><i aria-hidden="true"></i><span>${plain(label)}</span></span>`;
const board = (id) => `<span class="board" data-board="${id}"></span>`, sr = (s) => `<span class="sr">${esc(s)}</span>`;
const FIGURE = {
  tune: (w) => `<div class="board" data-board="tune" role="img" aria-label="${esc(`Flow at ${D.names[D.gauge]} by the hour, from midnight: ${list(D.flow[D.gauge])} cubic feet per second. The tune over it: ${names(D.morning.parts[D.gauge])}. The chords under it: ${D.morning.chord.join(', ')}.`)}"></div>
<div class="keys" role="group" aria-label="${plain(COPY.tuneGroup)}">${['raw', 'tune', 'chords', 'band'].map((v, i) => key('tune.' + v, w.buttons[i], v === 'tune' ? ' shown' : '')).join('')}</div>`,
  band: (w) => `<div class="board" data-board="band">
<div class="columns">${D.heights.map((h, i) => { const P = h.parts, drums = P.drums || [], any = (a) => a.length && a, kit = w.parts.length === 8 ? [any(drums.filter((n) => n[2] < 2)), any(drums.filter((n) => n[2] > 1))] : [any(drums)], parts = [P[D.gauge], P.M, P.chords, P.bass, P.arp, ...kit, P.pedal].map((x, i) => [x, i]).filter((x) => x[0]).map((x) => w.parts[x[1]]); return `<button type="button" class="column" data-play="band.${h.n}">${sr(`${w.columns[i] ? w.columns[i] + ', ' : ''}${h.n === 'rise' ? `up ${h.rate}% an hour` : `${h.times.toFixed(1)} times normal`}. Plays: ${parts.join(', ')}`)}<span class="tag" aria-hidden="true"><i></i></span></button>` }).join('')}</div></div>`,
  chords: (w) => `<div class="pair">${['rise', 'fall'].map((v, i) => `<button type="button" class="card" data-play="chords.${v}">${board('chords.' + v)}${tag(w.buttons[i])}${sr(`. Chords: ${D.days[v].chord.join(', ')}`)}</button>`).join('')}</div>`,
  scales: (w) => `<div class="scales"><div class="board" data-board="thermo" role="img" aria-label="${esc(`A thermometer. The scale changes at ${D.edges.scaleF.join(', ')} degrees Fahrenheit. ${COPY.twoWeeks} averaged ${D.twoWeeksF}.`)}"></div>
<div class="rows">${D.scales.map((s, i) => `<button type="button" class="card" data-play="scales.${s.mode}">${tag(w.buttons[i])}${board('scales.' + s.mode)}${sr(`. The tune: ${names(s.tune)}`)}</button>`).reverse().join('')}</div></div>`,
  tone: (w) => `<div class="tone">${['rain', 'mud', 'oxygen'].map((k, i) => `<h3>${plain(w.switches[i][0])}</h3><div class="pair" role="group" aria-label="${plain(w.switches[i][0])}">${[0, 1].map((j) => `<button type="button" class="card" data-play="tone.${k}.${j}">${board(`tone.${k}.${j}`)}${tag(first(w.switches[i][j + 1]))}</button>`).join('')}</div>`).join('')}</div>`,
  clock: (w) => `${w.buttons ? `<div>${key('clock.day', w.buttons[0])}</div>` : ''}
<div class="hours">${D.clock.map((c, i) => `<button type="button" class="card" data-play="clock.${c.hour}"><span class="words">${tag(w.rows[i][0])} <span class="what">${inline(w.rows[i][1])}</span></span>${board('clock.' + c.hour)}</button>`).join('')}</div>`,
};
function figure(name, lines) {
  const w = words(name, lines); return `<figure class="fig" id="fig-${name}">\n${FIGURE[name](w)}\n<p class="say" role="status" hidden></p>${w.caption ? `\n<figcaption>${inline(ending(w.caption, 10))}</figcaption>` : ''}\n</figure>`;
}
function table(lines) {
  const rows = lines.map((l) => l.replace(/^\||\|$/g, '').split('|').map((x) => x.trim())).filter((r) => !r.every((c) => /^:?-+:?$/.test(c))), [top, ...rest] = rows;
  return `<table class="numbers" role="table"><thead role="rowgroup"><tr role="row">${top.map((h) => `<th scope="col" role="columnheader">${inline(h)}</th>`).join('')}</tr></thead><tbody role="rowgroup">${rest.map((r) => `<tr role="row">${r.map((c, i) => (i ? `<td role="cell" data-h="${plain(top[i])}">${inline(ending(c, i === r.length - 1 ? 10 : 6))}</td>` : `<th scope="row" role="rowheader">${inline(c)}</th>`)).join('')}</tr>`).join('\n')}</tbody></table>`;
}
const heads = [];
const body = text.trim().split(/\n\s*\n/).map((block) => {
  const lines = block.trim().split('\n').map((l) => l.trim()), m = lines[0].match(/^\[(\w+)\]$/);
  if (m && m[1] === 'numbers') return lines.length > 1 ? table(lines.slice(1)) : ''; if (m) { if (!FIGS.includes(m[1])) stop('no figure called ' + m[1]); return figure(m[1], lines.slice(1)) }
  if (lines[0].startsWith('|')) return table(lines);
  const h = lines[0].match(/^(#{1,2})\s+(.*)$/); if (h) { heads.push(h[2]); const t = `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; return (h[1].length === 1 ? t + '\n<p class="say note" id="say-top" role="status" hidden></p>\n<noscript><p class="note">' + plain(COPY.noscript) + '</p></noscript>' : t) + (lines.length > 1 ? `\n<p>${inline(lines.slice(1).join(' '))}</p>` : '') }
  if (/^[-*] /.test(lines[0])) return '<ul>' + lines.map((l) => { const m = l.replace(/^[-*] /, '').match(/^(\*\*[^*]+\*\*)\s+(.*)$/); return m ? `<li>${inline(m[1])} <span>${inline(m[2])}</span></li>` : `<li>${inline(l.replace(/^[-*] /, ''))}</li>` }).join('') + '</ul>';
  return `<p>${inline(ending(lines.join(' '), 10))}</p>`;
}).join('\n');
if (!used.tune) stop('the text has no [tune]'); // the other figures may be left out: the page then does without them
const put = (f) => used[f] || STAND_IN[f];
const W = { ...COPY.figures, columns: put('band').columns, rows: put('band').parts, errors: Object.fromEntries(Object.entries(COPY.errors).map(([k, v]) => [k, curl(v)])) };

// letters the two bitmap alphabets do not have would come out in another typeface, or as a question mark in a picture
const has = (table) => new Set([...read('pixel.js').match(new RegExp(`const ${table} = \\{([\\s\\S]*?)\\n  \\};`))[1].matchAll(/(?:'((?:[^'\\]|\\.)+)'|"([^"]+)"|(\w))\s*:\s*'/g)].map((m) => m[1] || m[2] || m[3]));
const BIG = has('BIG'), SMALL = has('SML'), miss = (s, set) => [...s].filter((c) => !set.has(c) && !'\u2019\u2018\u201c\u201d\u2013&;'.includes(c));
for (const s of [...heads, ...put('tune').buttons, ...put('chords').buttons, ...put('scales').buttons, ...(put('clock').buttons || []), ...put('clock').rows.map((r) => r[0]), ...put('tone').switches.flat()]) { const m = miss(s, BIG); if (m.length) warn(`no pixel letter for ${m.join(' ')} in "${s}"`) }
for (const s of [...put('band').columns, ...put('band').parts, W.bar, W.usual, ...Object.values(W.parts)]) { const m = miss(s.toUpperCase(), SMALL); if (m.length) warn(`no small pixel letter for ${m.join(' ')} in "${s}"`) }

for (const s of put('band').columns) if (PX.smallW(s) > 32) warn(`"${s}" is too long for its column on a small phone`);

// ---- the small pictures the style sheet asks for -------------------------------------------------------------------------------------------------------------
const C = PX.color, uri = (type, buf) => `data:${type};base64,${buf.toString('base64')}`;
function waves(face) { // the foot of the blue key: two low ridges, as hud.js draws them, made to repeat every 132 pixels
  const w = 132, h = 6, px = new Uint32Array(w * h).fill(face), far = C(0.43, 0.13, 259), near = C(0.36, 0.12, 263), a = (i, n, k = 0) => Math.sin((2 * Math.PI * (i + k)) / (w / n));
  for (let i = 0; i < w; i++) { const f = Math.round(2.6 + 1.7 * a(i, 3) + a(i, 7)), n = Math.round(1.2 + 1.5 * a(i, 4, 14)); for (let j = 0; j < h; j++) { if (h - j <= f) px[j * w + i] = far; if (h - j <= n) px[j * w + i] = near } }
  return uri('image/png', png(w, h, px));
}
const icon = (rows) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7 9" shape-rendering="crispEdges"><path fill="#fbf3e7" d="${rows.flatMap((r, j) => [...r].map((c, i) => (c === 'w' ? `M${i} ${j}h1v1h-1z` : ''))).join('')}"/></svg>`).replace(/'/g, '%27');
const LIT = C(0.54, 0.15, 252), hex = (c) => '#' + [0, 8, 16].map((k) => ((c >> k) & 255).toString(16).padStart(2, '0')).join('');
const ASSET = { strip: uri('image/png', data('strip.png')), 'strip-wide': uri('image/png', data('strip-wide.png')), waves: waves(C(0.51, 0.145, 255)), 'waves-lit': waves(LIT),
  'icon-play': icon(['.w.....', '.ww....', '.www...', '.wwww..', '.wwwww.', '.wwww..', '.www...', '.ww....', '.w.....']), 'icon-stop': icon(['.......', 'wwwwwww', 'wwwwwww', 'wwwwwww', 'wwwwwww', 'wwwwwww', 'wwwwwww', 'wwwwwww', '.......']), 'icon-wait': icon(['.......', '.......', '.......', '.......', 'w..w..w', '.......', '.......', '.......', '.......']) };
const css = read('page.css').replace(/\/\*[\s\S]*?\*\//g, '').replace('@@lit@@', hex(LIT)).replace(/@@font:([\w.-]+)@@/g, (_, f) => uri('font/woff', data(f))).replace(/@@([\w-]+)@@/g, (_, k) => `"${ASSET[k] || stop('no asset ' + k)}"`);

// ---- the document -----------------------------------------------------------------------------------------------------------------------------------------------
const js = (f) => { const s = f.map(read).join('\n'); if (/<\/script/i.test(s)) stop('literal closing script tag in ' + f); return s }, json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
// The engine is the main page's, byte for byte. In this page the names of a synth maker's products, which stand in its comments and in one voice's name, are left out
const unbranded = (s) => { s = s.replace(/Moog-style /g, '').replace(/custom Moog /g, 'custom ').replace(/ \(Minimoog topology\)/g, '').replace(/Taurus pedal/g, 'low pedal').replace(/taurus/g, 'lowpedal'); if (/moog|taurus/i.test(s)) stop('a product name is still in the music code'); return s };
const page = read('page.html').replace(/<!--@@(\w+)@@-->|\/\*@@(\w+)@@\*\/|@@(\w+)@@/g, (_, a, b, c) => {
  const k = a || b || c, x = { title: () => plain(COPY.title), description: () => plain(COPY.description), home: () => esc(HOME), homeWords: () => plain(COPY.home), top: () => sky.top, css: () => css, body: () => body,
    data: () => `const HOW_WEEK = ${json(week)};\nconst HOW_DATA = ${json(D)};\nconst HOW_SKY = ${json(sky.hours)};\nconst HOW_WORDS = ${json(W)};`,
    music: () => unbranded(js(['engine.js', 'adapter.js', 'examples.js'])), page: () => js(['pixel.js', 'sound.js', 'figures.js', 'page.js']) }[k]; if (!x) stop('page.html asks for ' + k); return x();
}).replace('<title>', () => LINKS + '<title>');
const policy = (p) => page.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${p}">`);
const csp = "default-src 'none'; script-src 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src blob: 'self'";
fs.mkdirSync(dist, { recursive: true }); const out = (f, s) => fs.writeFileSync(path.join(dist, f), s);
out('how.html', page); for (const f of ['_how_csp.html', '_nolib.html']) fs.rmSync(path.join(dist, f), { force: true });
if (process.argv.includes('--test')) { out('_how_csp.html', policy(csp)); out('_nolib.html', policy(csp.replace(' https://cdn.jsdelivr.net', ''))) }
console.log(`dist/how.html ${Buffer.byteLength(page)} bytes; home ${HOME}; ${arg('copy') ? 'text ' + arg('copy') : 'text from copy/FINAL.md'}; ${heads.length} headings${warned ? `; ${warned} warnings` : ''}`);

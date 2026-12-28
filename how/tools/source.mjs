// Where the page's scripts come from: its own in how/src, all others from the main page's folder, so that it runs what the site ships.
//   source(mainDir) -> read(name) -> text.   node how/tools/source.mjs pixel.js prints one
// how/src/adapter.js is the one file both have. The main page's is newer, by comments and by one line that keeps a failed load out of the
// console, which sound.js does here. The page is as it was published until how/src/adapter.js is deleted; then it takes the main page's
import fs from 'node:fs';
import path from 'node:path';
export const HOW = path.join(import.meta.dirname, '..'), MAIN = path.join(HOW, '..', 'src');
const PIXEL = [ // the alphabets of pixel.js have no '#', and chords do. In the small one 0 and 8 were hard to tell apart on an ordinary screen (5.8 looked like 5.0)
  ["    '/': '..o/..o/..o/.o./.o./o../o..', '%'", "    '#': '.o.o./ooooo/.o.o./ooooo/.o.o./.....', '/': '..o/..o/..o/.o./.o./o../o..', '%'"],
  ["':': 'o/./o/.', \"'\": 'o/o/././.', '-': 'oo/../..'", "'#': '.o.o./ooooo/.o.o./ooooo/.o.o.', ':': 'o/./o/.', \"'\": 'o/o/././.', '-': 'oo/../..'"],
  ["0: 'ooo/o.o/o.o/o.o/ooo'", "0: '.o./o.o/o.o/o.o/.o.'"],
];
export const source = (main = MAIN) => (f) => {
  const own = path.join(HOW, 'src', f); let s = fs.readFileSync(fs.existsSync(own) ? own : path.join(main, f), 'utf8');
  if (f === 'pixel.js') for (const [a, b] of PIXEL) { if (s.split(a).length !== 2) throw new Error('pixel.js: expected exactly once: ' + a); s = s.replace(a, () => b) }
  return s;
};
if (process.argv[1] === import.meta.filename) process.stdout.write(source()(process.argv[2]));

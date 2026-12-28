/* THE WORDS OF THE PAGE. Its text is copy/FINAL.md; the few that stand outside it are below. Nothing readable lives anywhere else.
 *
 * copy/FINAL.md: Markdown, in the order it is read.
 *   # title   ## heading   paragraphs   *italic*  **bold**  [words](address)   {home} in an address is the main page
 *   a table, for [numbers]                      <!-- not printed -->
 *   {{path.in.the.data}}  a number out of the engine's own run (tools/bake.mjs), for instance {{edges.scaleF.0}} or {{twoWeeksF}}
 *   [figure] on a line of its own puts a figure there. The lines right below it are its words, up to the next empty line:
 *     [tune]    Buttons: four, | between them     Caption: ...
 *     [band]    Columns: four names: low water, the real day, a fast rise, a flood (the picture prints 0.5x to 6.7x itself; a number written here is dropped; 9 letters at most)
 *               Rows: tune | second voice | chords | bass | arpeggio | drums | low pedal, or eight with the kick and the other drums apart     Caption: ...
 *     [chords]  Buttons: rising | falling         Caption: ...
 *     [scales]  Buttons: four, COLDEST first      Caption: ...
 *     [tone]    Switches: Rain: low / high | Mud: low / high | Oxygen: low / high     Caption: ...
 *     [clock]   Button: the whole day             then six lines 'Midnight to 4: what plays'     Caption: ...
 *   ' / ' between the names works as well as '|'. The page needs [tune]; the other figures may be left out. Names that a text leaves out, or has the wrong number of,
 *   are taken from copy/LONG.md, the long version of the page with all six figures, and the build prints a line for each, and for every line it has no place for. A right build prints no '!' line.
 * To try another text without touching that file: node how/build.mjs --copy <text.md>
 * After a change, see that the numbers in the text are still the engine's. */
const HOW_COPY = {
  title: 'How the music is made',
  description: 'How the music on Hear the Broad is made from four USGS river gauges on the French Broad.',
  twoWeeks: 'May 29 to June 11', // for screen readers, on the thermometer: 'May 29 to June 11 averaged 69.1.'
  home: 'Hear the river', // the way back, in the corner and at the foot
  // the few words inside the pictures. The small alphabet has capitals only, and room is short
  figures: { bar: 'Bar', usual: 'Usual range', parts: { second: 'Second voice', chords: 'Chords', bass: 'Bass', arp: 'Arpeggio', drums: 'Drums' } },
  tuneGroup: 'Hear it built up',
  errors: {
    library: "The synth library didn't load, so there's no sound right now. You can still read the page. Press a button to try again.",
    blocked: "Your browser held the sound back. Press the button again.",
  },
  noscript: "The pictures and sounds on this page need JavaScript. The text doesn't.",
};

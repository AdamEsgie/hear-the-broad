# Hear the Broad

[hearthebroad.com](https://hearthebroad.com) plays the French Broad River in western North Carolina. Four USGS stream gauges, at Rosman, Fletcher, Asheville and Marshall, set the music. NOAA's weather for Asheville sets the sky, and the rain when the river's own rain gauge has no reading. You can hear the river now, or go back as far as 1985.

[How the music is made](https://hearthebroad.com/how.html)

## Run it

It takes Node 22. There is nothing to install.

```
node tools/update.mjs
node build.mjs
python3 -m http.server 8000 -d dist
```

The first line gets the latest readings. Without it the page asks USGS and the National Weather Service itself.

## What is where

```
src/       the river page: the readings, the music (engine.js), the pictures
how/       the page about the music. Its text is how/copy/FINAL.md
data/      the river since 1985 and the weather, by the hour
tools/     the scripts that make and update data/
```

Each script says more in its first lines. GitHub runs `tools/update.mjs` twice an hour, builds the site and publishes it (`.github/workflows/site.yml`).

## Data

River: [USGS Water Data](https://waterdata.usgs.gov/), sites 03439000, 03447687, 03451500 and 03453500. The newest readings are provisional, and USGS may correct them.

Weather: [NOAA NCEI](https://www.ncei.noaa.gov/), Asheville Regional Airport. The [National Weather Service](https://www.weather.gov/) has the last few days.

## License

Copyright (C) 2026 Adam Salvitti Gucwa. The code, the pixel font and the pictures are under the [GNU Affero General Public License](LICENSE), version 3 or later, the license of [Strudel](https://strudel.cc/), which plays the notes. The data comes from the US government and is in the public domain. PT Serif has its own license, in `how/data/PT-Serif-OFL.txt`.

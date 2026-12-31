# Rules of this project

Read this before every task. Step 1 copies this file into the project as `CLAUDE.md`.

## What it is

A browser game in Blood with the engine Bones. The player walks and drives through the real Earth. Only the squares of land around the player exist. The first version plays in Palakkad, Kerala: a small farm and a jeep, with the real weather.

The owner is not a programmer. Answer in short, simple English. Say what works, what does not, and what was not tested.

## You do not know Blood by heart

Blood became public on 22 December 2026 and changes every few days. What you remember of it, or guess from Rust, is often wrong. So:

- Before you write Blood, run `blood guide language`, `blood guide ownership` and `blood guide effects`. Other topics: `blood guide`.
- Before you use a part of Bones, look it up: `bones api PACKAGE`, `bones api --find "what it should do"`, `bones docs WORDS`, `bones guide TOPIC`. Then read the README of that package in `../bones/engine/`.
- Never invent a function. If it is not in `bones api`, it does not exist.
- Check after every small change (`bones check`), not after 300 lines.
- When the compiler refuses something twice, make the smallest example that shows it, and read the guide again.

## Fixed versions

| What | Version |
| --- | --- |
| Blood | 0.0.28 |
| Bones | 0.11.0, commit `06a04713f02b0c316eb19b5cebb0fe0314963ed3` |

Never run `blood update` or `git pull` in Bones without a yes from the owner. Do not change files of Bones. If Bones has a mistake, work around it in our code and write it down in `docs/bones-problems.txt`. Read that file before you draw anything.

## The world improves itself

This is the main idea of the game. It starts with free public data, which is coarse. People give better data of their own region: heights, pictures, maps, weather. Then their region gets more real, for everybody.

- A square of land is made once, on the server, and stored with a **version** and a **quality** from 0 to 100. Whoever comes next gets the stored one at once.
- It is made again only when its data got better, never just because somebody came back. Worse data never replaces better data.
- Every piece of data keeps its origin: who gave it, when, under which licence. Nothing is mixed without a trace, so a bad gift can be taken out again.
- What a user gives is checked by the program first (form, size, place, does it fit what we know), then by a person. Until then only the giver sees it.
- The way of the data and all forms are in `docs/contract.txt`. Change that file first, then the code on both sides.

## Free data now, Google later

- We build with free public services. Each source of data is a small part with the same face, so another one can take its place.
- Google is a switch in the server's `.env`, off until the owner gives a key. Google's content may not be stored, and nothing may be derived from it. So it is only a **way of looking**, shown by itself, live, with Google's credit. It never enters stored squares, and it is never mixed with what users gave.
- Read Google's newest terms again before the switch is used for the first time.

## Folders

```
/Users/anonymous/development/real_earth_blood/     one git for all of our code
  bones/              the engine, untouched, not in our git
  env.sh              the fixed tools and settings. Load it before every command
  docs/contract.txt   what the parts promise each other
  docs/plan/          this plan
  baker/              Blood: raw data in, one finished square of land out. No network
  server/             Node: fetches, stores, serves, takes gifts from users
  tools/              scripts to build, to look, to measure
  real_earth/         Blood: the game. Each folder in it is a package of its own
    earth/            places, squares, reading a land package
    ground/           loading and drawing land, moving the zero point
    walker/ jeep/     moving about
    built/            roads, buildings, water
    plants/ air/      what grows, and the sky
    farm/             the rules of the farm, without pictures
  store/              finished squares, raw data, gifts. Not in git
  work/               copies of the project for agents. Not in git
```

No spaces in folder names: build scripts can break on them.

No package of the world (`earth`, `ground`, `built`, `plants`, `air`) uses `farm`. So another game can be put on the same world.

`bones` in this plan means `/Users/anonymous/development/real_earth_blood/bones/tools/bones`, called from the folder `real_earth`.

## Places and units

- Metres, seconds, degrees. x = east, y = up, z = south. This is also how Bones does it.
- A square is a map tile of zoom 15. In Kerala it is about 1.2 km wide.
- Keep places as `f64`. Only give the graphics card and physics positions near zero, as `f32`.
- When the player is more than 8 km from zero, move everything back by whole squares, and tell the picture with `Frame.rebase`. Physics has no such function, so our code moves the bodies itself.
- The scale (cosine of the latitude) is fixed at the start place and changes only when the player jumps to a new place. After 50 km to the north the error is about 0.15%, which nobody sees.

## Where the data comes from

All of these were tested on 31 December 2026. They allow requests from any web page and answer without sending us to another address.

| What | Address | Good to know |
| --- | --- | --- |
| Heights | `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` | Up to zoom 15. Metres = red × 256 + green + blue ÷ 256 − 32768. In India the real detail is about 30 m, and treetops and roofs count as ground, so it has to be smoothed on flat land. Under the sea it has the sea floor |
| Satellite picture | `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg` | **y comes before x.** Use zoom 14, about 10 m for one point. It is from 2016. It is dark, so brighten it. The server refuses a request now and then, so try once more |
| Roads, buildings, water, land use | Ask `https://tiles.openfreemap.org/planet` once for each visit. Its `tiles[0]` has the address, which changes every week | Zoom 14 is the finest, so one tile covers 4 squares. Layers: `transportation`, `building`, `water`, `waterway`, `landcover`, `landuse`, `place`, `transportation_name`. Many buildings are packed into **one** feature, so split it into its outlines. `render_height` is often only a standard value |
| Weather now | `https://api.open-meteo.com/v1/forecast` | Rain is the sum of the last `interval` seconds (900 now), so read `interval` from the answer |
| Weather of the past | `https://archive-api.open-meteo.com/v1/archive` | Hourly, back for many years |

Load only what the player needs, a few requests at a time, and keep what was loaded. These services are free gifts.

## Who asks for data

The **server** asks the public services, once, and keeps the answers. The game asks only our server.

## How Bones asks for data

`plat.Ask` in `engine/plat/ask.blood`. Its rules:

- At most 16 requests at the same time. Use at most 8, so that the weather always gets through.
- An answer over 1 MB is refused unless `most` says more. Map tiles of towns need more.
- Only `https`, and `http` to localhost. No answer that sends us to another address.
- **The browser does not keep these answers.** So the game keeps the squares it needs again soon, in memory, with a limit in megabytes.

## Not allowed

- **Nothing of Google in stored land**, and nothing derived from it: see "Free data now, Google later".
- No newer satellite pictures from EOX than 2016. They need a paid licence for business.
- No real farmers, no real device readings, no names or exact places of customers.
- No secret keys in the browser code or in git.
- No Blood code for passwords, keys or encrypted connections of our server. Blood's makers say theirs is not checked yet.
- Do not change anything in `/Users/anonymous/development/Revin Portal`. You may read it.
- Do not publish, buy, sign up for or delete anything without a clear yes from the owner.
- MD files: only `CLAUDE.md` and the files in `docs/plan/`. A `README.md` or `AGENTS.md` that Bones makes by itself may stay. Ask before you make any other. Notes go into `.txt` files in `docs/`.

## The older project

`Revin Portal` has a 3D simulation in three.js. Its code cannot be copied, since it is TypeScript. Read it for the numbers, colours and ideas that already looked good, and write them new in Blood.

## Credits that must always be visible in the game

- Heights: Terrain Tiles (USGS, NASA, NOAA)
- Map: OpenFreeMap © OpenMapTiles, data from OpenStreetMap
- Picture: EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0, changed
- Weather: Weather data by Open-Meteo.com, with a link

We found no function in Bones that opens a link. So the credits are a small line of normal HTML in the web page, over the lower edge of the game.

## Speed

The goal is 60 pictures a second in Chrome on this Mac (Apple M2), and no stop while land loads. Starting limits at 1920 × 1080, to be corrected by measuring:

- at most 6 ms of our own calculation in one frame
- at most 11 ms on the graphics card in one frame
- at most 2 ms of loading work in one frame. Cut the work into small pieces, as `worlds.Endless` does
- at most 1 GB of memory
- everything that is removed is also freed: shapes, pictures, physics, waiting requests

F3 shows: frames per second, milliseconds of calculation and graphics card, squares loaded, waiting requests, and memory.

Measure with a build for players, never with a quick build. Start nothing else while you measure.

## Disk

The compiler keeps a large store in `~/.cache/blood`. Bones lets it grow to 40 GB or more, and this Mac had only 25 GB free on 31 December 2026. So always set `BLOOD_CACHE_MAX_GB=10`. Look at the free space at the start of each step, and tell the owner when it is under 8 GB. If a package is suddenly missing, run `tools/blood pkg fetch` in Bones.

## How to work

1. Read `docs/plan/00-START-HERE.md` and the files you will change.
2. Build only what the step asks for. Small files, clear names, short comments that say *why*.
3. Rules and calculations go into files without pictures, so that they can be tested in a second.
4. Test: `bones check`, `bones test`, `bones playtest`, and pictures with `bones screenshot … --web`. **Look at the pictures.** The browser counts, not the Mac window.
5. Tell the owner what to try, and what you could not test.
6. When the checks pass, tick the step in `docs/plan/00-START-HERE.md` and make one git commit. Never push.

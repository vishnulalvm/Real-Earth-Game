# Rules of this project

Read this before every task.

## What it is

The real Earth in the browser, made with three.js. It opens with the Earth in space. The visitor taps the location button, flies down to their own place, sees how the land there is made, and walks on a real road. Only the land around the person exists. A jeep is there for those who ask for it, and visitors can put their own things into the world. The weather is the real weather.

It feels like Google Earth that one can walk in. It does not feel like a game.

The owner is not a programmer. Answer in short, simple English. Say what works, what does not, and what was not tested.

## The world improves itself

This is the main idea. It starts with free public data, which is coarse. People give better data of their own region: heights, pictures, maps, weather. Then their region gets more real, for everybody.

- A square of land is made once, on the server, and stored with a **version** and a **quality** from 0 to 100. Whoever comes next gets the stored one at once.
- It is made again only when its data got better, never just because somebody came back. Worse data never replaces better data.
- Every piece of data keeps its origin: who gave it, when, under which licence. Nothing is mixed without a trace, so a bad gift can be taken out again.
- What a user gives is checked by the program. When it passes, it is in the world at once; nobody has to accept it. What is clearly wrong is sent back with the reason. The owner can take a gift out again.
- The way of the data and all forms are in `contract.txt`, beside this file. Change that file first, then the code on both sides.

All of this works in the server already. Do not write it again in the browser.

## Tools

- TypeScript, Vite, three.js with `WebGLRenderer`. React only for buttons and panels. The loop that draws never runs inside React.
- Rapier (`@dimforge/rapier3d-compat`) for walking, bumping and driving.
- `ws` for the live connection between people, on the server only.
- Vitest for logic. Playwright for the browser, with the Chrome that is installed (`channel: 'chrome'`), so no browser has to be downloaded.
- Small movements of buttons and panels: plain CSS. No package for animation.
- Ask before you add any other package. We need none for reading maps, for the server does that.
- **No Blender, and no other heavy 3D program.** This computer is too small for them. Every shape (person, jeep, houses, plants, clouds) is made in code with three.js.

These were the newest on 31 December 2026: three 0.188.0, Rapier 0.21.0, React 19.3.1, Vite 8.4.6, TypeScript 7.1.2, Vitest 5.1.2, Playwright 1.66.1, oxlint 1.100.0. Write exact versions into `package.json`, without `^`. Do not update without a yes from the owner. Before you use a part of three.js or Rapier that you are not sure of, look at its types in `node_modules`. Never invent a function.

## Folders

```
/Users/anonymous/development/Real Earth Game/     one git for all of it
  Real Earth Game Plan/    the documentation, separate from the code
    plan-threejs/    this plan, these rules, and contract.txt: what server and browser promise each other
    docs/            the plan of the Blood version. Do not change it
  src/earth/       the home page: Earth, stars, clouds, flight
  src/world/       squares of land: which ones are needed, building, removing, the making
  src/data/        reading a land package, far land, weather
  src/sky/         sun, sky, clouds, rain, mist, wind
  src/person/      walking, jeep, camera, controls
  src/assets/      the visitor's own things: photos that were cut out, and 3D files. See ASSETS in the contract. Riding them is in src/person/bike*.ts
  src/together/    everybody nearby: bodies, names and words over the head
  src/speech/      the microphone: the speech program of the phone writes down what is said
  src/ui/          buttons and panels (React). phone.tsx and phone.css are only for fingers
  server/mcp/      the MCP server: the visitor's own AI makes things for "My assets"
  server/together/ the live connections between people who are near each other
  server/          Node: fetches, stores, serves, takes gifts. Copied from the Blood project
  tests/           Vitest and Playwright
  tools/           scripts to start, check and look
  store/           finished squares, raw data, gifts. Not in git
```

The name of the folder has spaces in it. So put every path in quotes, and use `fileURLToPath`, never `.pathname`.

`earth`, `world`, `data` and `sky` never import from `assets`, nor from a game that is put on the world later. The rice farm of step 8 was taken out on 31 December 2026; it is in git, in commit 284421a.

`server/baker.wasm` makes the squares. It is a finished program, written in Blood, and it draws nothing. Put it into git, and do not change it. Its source is in `/Users/anonymous/development/real_earth_blood/baker`. If it has a mistake, tell the owner.

## Places and units

- Metres, seconds, degrees. x = east, y = up, z = south.
- A square is a map tile of zoom 15. In Kerala it is about 1.2 km wide.
- Keep places as normal JavaScript numbers (double precision). Only give the graphics card and Rapier positions near zero: when the person is more than 2 km from zero, move everything back by whole squares.
- The scale (cosine of the latitude) is fixed at the place of landing and changes only when the visitor flies to a new place. After 50 km to the north the error is about 0.15%, which nobody sees.
- The Earth of the home page is a scene of its own, with its own units. Only one of the two scenes is in memory, except during the flight.

## Only what is needed

This rule is as important as the look.

- Land exists only around the person: full detail near them, less further away, nothing beyond the haze.
- What the camera does not see is not drawn. So near squares are cut into blocks of about 300 m.
- Physics exists only within about 150 m of the person and of the jeep.
- Nothing is loaded "just in case". The home page loads no land and no Rapier. They load only when a place is chosen.
- Requests that are no longer needed are stopped. Everything that is removed is also freed: geometry, material, texture, physics.
- When nothing on the screen moves, or the page is not in front, draw less or not at all.

## Where the data comes from

The **server** asks the public services, once, and keeps the answers. The browser asks **only our server**.

| What | From our server | Good to know |
| --- | --- | --- |
| Finished land near the person | `/api/square/15/X/Y?have=V` | 100 to 200 KB each. Heights, picture, roads, houses, water, ground cover, names. Format: "LAND PACKAGE" in the contract |
| Land far away, and the flight | `/api/far/heights/Z/X/Y` and `/api/far/picture/Z/X/Y` | **New, step 3 builds it.** Zoom 2 to 12, passed on as they are, 10 to 100 KB each |
| What got better | `/api/changes?since=N` | Ask every 30 seconds |
| Weather, past seasons | `/api/weather`, `/api/season` | In the contract |
| Credits, start place | `/api/world` | Show every text it gives |

The services behind it, all tested on 31 December 2026:

| What | Address | Good to know |
| --- | --- | --- |
| Heights | `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` | Metres = red × 256 + green + blue ÷ 256 − 32768. In the browser read it with `colorSpaceConversion: 'none'` and `premultiplyAlpha: 'none'`. In India the real detail is about 30 m. Under the sea it has the sea floor |
| Satellite picture | `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg` | **y comes before x.** About 10 m for one point. From 2016. It is dark, so brighten it. From very far away it shows stripes and white blocks at the poles, so do not use it for the whole Earth, only from zoom 5 on |
| Roads, buildings, water, land use | `https://tiles.openfreemap.org/planet` | Only the server reads it |
| Weather now and in the past | Open-Meteo | Only the server reads it. More than ten values in one question count as more than one call |
| The clouds on the Earth, now | `https://data.ecmwf.int/forecasts` | The open forecast of ECMWF, every third hour, CC BY 4.0. Only the server reads it: 1.3 MB each time, `server/sources/ecmwf.mjs`. Most of the weather on the ground follows the same forecast, so both fit together (checked at 20 places on 1 January 2027) |
| The Earth of the home page | `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/april/world.topo.bathy.200404.3x5400x2700.jpg` | 5400 × 2700 points, 2.5 MB. There is one for each month: `/january/`…`200401` to `/december/`…`200412`. |
| The Earth at night | `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg` | 3600 × 1800 points, 0.8 MB |

NASA's older addresses at `eoimages.gsfc.nasa.gov`, which many guides name, did not answer. We found no cloud picture of NASA any more. So the clouds of the Earth come from ECMWF, and ones that are drawn in code stand in when those do not come. Load the NASA pictures **once**, make them smaller, and keep them in the project.

These services are free gifts. Load only what is needed, a few requests at a time, and keep what was loaded.

## Google

- Google Earth is our example for how calm and clear it should feel. Nothing of it is copied: no pictures, no symbols, no names.
- Google's content may not be stored, and nothing may be derived from it. So the server has a switch in its `.env` that is off until the owner gives a key. Then it is only a **way of looking**, shown by itself, live, with Google's credit. It never enters stored squares, and it is never mixed with other maps or with what users gave.
- Read Google's newest terms again before the switch is used for the first time.

## Mapbox

- Decided by the owner on 1 January 2027: a setting "Sharp ground" lays live satellite pictures of Mapbox over the ground near the person. It is off until the visitor switches it on.
- It is the one exception to "the browser asks only our server". Mapbox forbids to pass its pictures on, so the browser asks Mapbox itself. Mapbox then learns which area somebody looks at, and the setting says so.
- Its pictures are never stored on the server, never mixed into a square, and nothing is made from them. Its sign and its words are on the screen as long as they are.
- The key is public and stands in the `.env` of the project, which is not in git. Before the page goes online: a key of its own, limited to the address of the page, and a written answer from Mapbox that its pictures may lie under data of OpenStreetMap.
- Tests use made-up pictures, never the real key.

## The place of the visitor

- The browser asks for permission. We ask only after a tap on the location button, never when the page opens.
- The exact place stays in the browser. The server hears only which squares are needed, and for the weather the middle of the square. It writes neither into a file with a name or an address.
- **Everyone nearby sees everyone** (decided by the owner on 1 January 2027; before that only friends in a room did). From the moment somebody lands, their place, name and written-down speech go through our server to the people near them, also when they came down at their own location. The page says so in one line before the first flight. The server passes it on and never saves it or writes it into a log. A friend's link still brings friends together at one place. See TOGETHER in `contract.txt`.
- **Speech** (decided on 1 January 2027): the speech program of the phone itself (Web Speech) writes down what is said. So the voice goes to the maker of the browser, never to our server. Only the words come to us. The microphone is off until the visitor taps its button, and the button always shows when it is on.
- **Things in the world** (decided by the owner on 1 January 2027): what somebody puts at a place stands there for good, and everybody sees it. The server keeps the thing and its place, but no name and no address, and only who put it there can move it or take it away. The page says so when something is put down. See THINGS IN THE WORLD in `contract.txt`.
- **The own AI** (1 January 2027): only while a link for an AI exists, the page tells our server where one stands, so that "put it in front of me" works. In memory for 15 minutes, never written down.
- It is not kept after the visit, unless the visitor saves the place.
- The browser gives the location only on `https` or on `localhost`. On a laptop it can be wrong by some hundred metres or more. So the visitor can correct the place by tapping.

## How it looks and moves

**Quiet.** The world fills the whole screen. Nothing blinks, nothing shouts, nothing counts points. One exception, decided by the owner on 2 January 2027: who hunts sees what was hit and how they feel, and "My profile" counts the animals, see `step-12-hunting.md`. Who only walks sees nothing of it. No logo on the home page larger than a line of text, no frames, no wooden signs, no "START GAME".

**Few things on the screen.** They are always at the same place:

- lower right: small round buttons, dark and a little see-through, with thin white symbols: location, compass, view, minus and plus
- lower left: a round map, only on the ground
- on a phone or tablet: only sideways. Held upright, the page asks to turn it. A joystick is at the lower left, so the round map goes to the top left. A button for the microphone is with the other buttons
- top: one line for a hint, only when there is something to say. It goes away by itself
- lower edge: the credits, one small line, for 7 seconds on the Earth and after each landing. Then they stand in Menu, Credits. The line of Mapbox stays while sharp ground is on
- everything else is behind one menu button

After 4 seconds without touching anything, all of it fades to a third. Only the credits do not: they have their own 7 seconds. It comes back with the first movement of the mouse, a key or a touch.

**One typeface, two sizes, white on dark.** Colour belongs to the world. The only colour of our own is the blue of "you are here". Use the words that people use: "Your location", "Fly here", "Back to the Earth".

**Small movements.** Everything that appears, changes or goes away does so softly. Nothing ever just pops up. These are the ones we want. Build each in the step where its thing is built:

| Where | What moves | How long |
| --- | --- | --- |
| Earth | It turns slowly, and stops gently under your hand. When you let go, it runs on and slows down | one turn in 3 minutes |
| Earth | Clouds drift a little faster than the ground. The thin blue air at the edge glows on the side of the sun | always |
| Earth | On opening, stars come first, then the Earth comes out of the dark | 1.2 s |
| Location button | It sinks a little under the finger. While it searches, a thin ring runs around it | 0.12 s, then until found |
| Location button | Not found or not allowed: it shakes its head once, and the hint line says what to do | 0.4 s |
| Your place | A blue dot drops onto the Earth, and one ring spreads out from it | 0.6 s |
| Compass | The needle swings a bit too far and settles | 0.5 s |
| Zoom | Goes on softly after the wheel stops | 0.4 s |
| Buttons on arrival | They come in one after another, from below | 0.06 s apart |
| Panels | They grow out of the button that opened them, and go back into it | 0.22 s |
| Numbers | Temperature and km/h roll to the new value | 0.3 s |
| Name of a place or road | Comes in letter by letter when you enter it, and fades after 4 seconds | 0.5 s |
| Round map | Turns softly with you. The part that is just loading shimmers | always |
| Person | Breathes, shifts their weight and looks around when standing. Little dust under the feet on earth, rings in water | always |
| New land | Comes out of the haze. Houses and trees grow in, far away, where one hardly notices | 0.8 s |
| Better land | When a square got better while you are there, it melts from the old to the new | 1.5 s |
| Sound | Every sound fades in and out | 0.3 s |

Rules for all of them:

- One file has all times and curves. They start quickly and end softly. Nothing bounces more than once.
- They answer the finger at once, and they never make anybody wait. Every long one can be skipped with a tap or Esc.
- On buttons and panels only place, size and visibility move (`transform`, `opacity`). In the world they are done on the graphics card with one changing number, never by building shapes again.
- Who has "less movement" set in their system gets short fades instead: no flight, no turning Earth, no shaking.

## Not allowed

- **Nothing of Google or Mapbox in stored land**, and nothing derived from it: see "Google" and "Mapbox".
- No newer satellite pictures from EOX than 2016. They need a paid licence for business.
- No real farmers, no real device readings, no names or exact places of customers.
- No secret keys in the browser code or in git.
- Nothing copied from other games, also not from kochigame.com: no models, pictures, sounds or names. A picture of it showed us only the distance of the camera and the round map.
- Do not change anything in `/Users/anonymous/development/Revin Portal` or `/Users/anonymous/development/real_earth_blood`. You may read them and copy from them.
- Do not publish, buy, sign up for or delete anything without a clear yes from the owner.
- No new MD file without a yes from the owner. Documentation belongs into `Real Earth Game Plan`, never between the code. Notes go into `.txt` files there.

## Credits

Decided by the owner on 1 January 2027: the credits leave the lower edge, because they are in the menu already. They are shown for 7 seconds on the Earth and after each landing, and always in Menu, Credits. They were not removed completely, because some licences want to be seen with the picture or the map. Read on that day: OpenStreetMap lets them go after 5 seconds when a menu has them. EOxCloudless wants to be "clearly visible wherever the imagery is displayed", OpenMapTiles in the corner of the map, Open-Meteo beside its numbers (it has a link in the weather panel). **Check this again, and ask EOX, before the page goes online.** The line of Mapbox, with links that work, stays as long as its pictures are seen.

Take the texts and links from `/api/world` and show every one of them. Today they are:

- Heights: Terrain Tiles (USGS, NASA, NOAA)
- Map: OpenFreeMap © OpenMapTiles, data from OpenStreetMap
- Picture: EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0, changed
- Weather: Weather data by Open-Meteo.com, with a link
- Clouds from space: © (year) ECMWF, CC BY 4.0, changed. Only on the Earth, and in the menu

On the home page also: Earth: NASA Earth Observatory. The names of people who gave data come with the squares, in the section `SRC `.

## Speed

The goal is 60 pictures a second in Chrome on this Mac (Apple M2), and no stop while land loads. Starting limits at 1920 × 1080, to be corrected by measuring:

- at most 6 ms of our own calculation in one frame
- at most 11 ms on the graphics card in one frame
- at most 300 draw calls and 1.5 million triangles **drawn** in one frame
- at most 2 ms of putting new land into the scene in one frame, the rest in Web Workers
- at most 1 GB of memory
- home page: at most 1.5 MB until the Earth is there. Sharper pictures come after that
- from the chosen place until one can walk: at most 5 MB

F3 shows: frames per second, milliseconds of calculation and graphics card, draw calls, triangles, squares loaded, waiting requests, and memory.

Measure with a finished build (`npm run build`), never with the development server. Start nothing else while you measure.

## How to work

1. Read `00-START-HERE.md` and the files you will change.
2. Build only what the step asks for. Small files, clear names, short comments that say *why*.
3. Rules and calculations go into files without pictures, so that they can be tested in a second.
4. Test: types, lint, Vitest, Playwright. Take screenshots and **look at them**. For a movement take a row of pictures, and look at the whole row.
5. Ask yourself after every step: does this feel like a game? Then take something away.
6. Tell the owner what to try, and what you could not test.
7. When the checks pass, tick the step in `00-START-HERE.md` and make one git commit. Never push.

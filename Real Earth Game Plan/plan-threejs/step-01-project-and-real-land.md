# Step 1: the project, the first real land, and the Earth

This step has two prompts. Use a new chat for each.

**You get from A:** a web page with real hills, fields and rivers around Palakkad in 3D. You can turn the view with the mouse.

**You get from B:** the home page. The Earth turns slowly in space, with clouds, day and night, and you can turn it with your hand.

## Prompt A: the project and the first land

````text
Set up a new project in this folder, and show the first piece of real land.

FIRST
1. Read PROJECT-RULES.md, 00-START-HERE.md and contract.txt in the folder "Real Earth Game Plan/plan-threejs", and follow them. The documentation stays there. Do not copy it into the project.
2. Copy from /Users/anonymous/development/real_earth_blood, and change nothing there:
   server/              all of it with baker.wasm, but not a file .env
   Do not copy its folder store/. Start with an empty one: the land is made again in seconds.
3. Read contract.txt, above all "LAND PACKAGE" and "THE SERVER". It says how a finished square is read.
4. Run the tests of the server (node --test in server/). All 105 passed in a copy on 31 December 2026. If one fails now, find out why before you go on.
5. Read these files of our older project. They already draw land like this, for one fixed place. Copy what fits:
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/scene.ts    (the ground material, light and haze)
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/land.ts     (how the land is put together)

BUILD
- Vite + TypeScript + three.js, with Vitest, Playwright and a linter. Scripts: dev, build, start, test, check (types + lint + all tests, also those of the server, side by side where they do not disturb each other).
- "npm run dev" starts our server and Vite together, and Vite passes /api and /give on to the server. "npm run build" and "npm run start" serve the finished page from our server alone. The server still looks for the page of the Blood version and writes a line for Bones into it ("bones-set"). Change both for our page.
- git init, with a .gitignore for node_modules, builds, store, test pictures and .env. server/baker.wasm goes into git.
- src/world/geo.ts: from latitude and longitude to map tiles, to metres, and back. Pure functions with tests.
- src/data/pack.ts: reads a land package. It skips sections it does not know. A broken package gives an error with a sentence and never a crash. It runs in a Web Worker.
- src/data/squares.ts: asks our server for a square, can be cancelled, and tries once more after an error.
- src/world/square.ts: draws ONE square with its heights (HGT) and its picture (PIC). The outer ring of heights belongs to the neighbours and is for the light on the edges. Part each cell into two triangles exactly as the contract says, since the roads will lie on them.
- The scene: 5 x 5 squares around the start place, simple daylight, haze that hides the edge of the land, a camera that turns around the middle.
- The start place comes from /api/world (Palakkad: latitude 10.77, longitude 76.74). An address like /#at=10.089,77.06 opens another place. We need that for every test later. It is # and not ?, because what stands after # never leaves the browser.
- F3 shows the numbers named in PROJECT-RULES.md. The credits from /api/world are visible at the lower edge, with their links.

IF SOMETHING DOES NOT LOAD
- No square: flat land and a short message. No picture in it: a plain green-brown ground. The server is not running: a sentence that says so. The browser has no WebGL2: a clear message that says which browser to use. The page never stays white.

NOT NOW
No walking, no loading of more land, no roads, no buildings, no weather, no Earth.

DONE WHEN
- Tests show: a place turned into metres and back is right to 1 cm. Two neighbouring real squares have the same heights on their edge.
- Tests feed pack.ts with a package that is cut off, one with wrong numbers, and an empty one.
- In a screenshot from above you see rivers and fields, and no cracks or lines between the squares.
- Munnar (10.089, 77.06) shows real mountains, and one place on another continent works too.
- "npm run check" passes.

At the end tell me how to start it, how long the land took the first and the second time, and what you could not test.
````

## Prompt B: the Earth

````text
Read PROJECT-RULES.md, above all "How it looks and moves", and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 1B: the home page with the Earth.

THE PICTURE WE WANT
Black space with fine stars. In the middle the Earth, about 85% as high as the window, as sharp as a photo from space: blue sea, real land, white clouds with soft shadows, a thin line of blue air around the edge, and one side going softly into the night. Lower right a few small round buttons. Nothing else. It is drawn live in 3D, not a picture or a film, so it stays sharp in every size.

FIRST
Load the two NASA pictures named in PROJECT-RULES.md once: the Earth of each month, and the Earth at night. Make a small one (2048 wide) and a sharp one (4096 wide) of each with a good packing for the web (WebP), and keep them in the project. No visitor ever loads from NASA.

BUILD
- src/earth/globe.ts: the Earth. The picture of the month it is now. The sun stands where it really stands at this moment, so day and night are true. On the night side the lights of the towns glow. The sea shines a little where the sun is mirrored. The air at the edge is thin and blue, brighter on the side of the sun.
- src/earth/clouds.ts: clouds drawn in code, a little above the ground, with a soft shadow. Our older project has a start for this (/Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/air.ts, "NOISE" and "clouds"). They must look like weather seen from space, with bands and swirls and large clear parts, not like cotton wool. This is the hardest part of the picture. Make three versions, look at them side by side, and keep the best.
- src/earth/stars.ts: about 3,000 fine stars with slightly different size and colour, and a hint of the Milky Way. Always the same ones.
- Turning: drag with the mouse or a finger, and the point under your finger stays under it. Letting go lets it run on and slow down. The wheel, two fingers, plus and minus bring it nearer. Arrow keys, + and - do the same. After 5 seconds without a touch it turns by itself again, slowly.
- The buttons at the lower right: location, compass (a tap puts north up), plus and minus. The location button does nothing yet except its small movement and the hint "Soon". Step 4 gives it life. One menu button for the rest, with "Credits" in it.
- Drawing is only as fine as the screen needs. The small picture comes first, and the sharp one replaces it softly.
- A tap on the Earth puts the blue dot there and shows latitude and longitude in the hint line. That is the start for "fly to any place".
- /#at=… still opens the land directly. In the hint line after a tap there is, for now, a small link that opens the land there.
- The Earth is a scene of its own. When the land opens, everything of the Earth is freed, and the other way round.
- "Less movement" in the system: the Earth stands still until it is turned by hand.

NOT NOW
No location, no flight, no land on the Earth when you come near. Coming near ends where the picture gets blurred.

DONE WHEN
- A test: the sun stands over the right place on 21 June at 12:00 and 31 December at 06:00 universal time.
- A test: a tap on Kerala, on New Zealand and near the North Pole gives the right place to 0.5 degree, also after turning.
- Screenshots: Africa and Europe by day, India at the edge of the night, America at night, a wide and a narrow window. Look at them next to a real photo of the Earth, and correct at least the three weakest things.
- At most 1.5 MB are loaded until the Earth is there. 60 frames a second. Tell me the numbers.
- Going from the Earth to the land and back ten times: the memory does not grow.
- "npm run check" passes.
````

## Check it yourself

- [ ] Start it as Claude tells you. The Earth comes softly out of the dark.
- [ ] Turn it, let it go, and come nearer. It feels heavy and smooth.
- [ ] Find your country. Is it day or night there, as it is now?
- [ ] Tap Palakkad and open the land. There are no cracks between the squares, and the rivers are in the right place.
- [ ] Does it look like a game menu anywhere? Then say so.

The land looks blurred from close by. That is normal. Step 5 makes it better.

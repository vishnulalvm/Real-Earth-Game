# Step 1: the tools, and the first piece of real land

**You get:** a web page with real hills, fields and rivers around Palakkad in 3D, drawn by a program in Blood. You can turn the view with the mouse.

This step also answers the big question: does Blood work for this game? Nobody has tried it with real map data yet. If it fails here, you have lost only one step.

## The prompt

````text
Set up a new game in Blood with the engine Bones, and show the first piece of real land.

PART 1: THE TOOLS
1. Read "/Users/anonymous/development/Real Earth Game/Real Earth Game Plan/plan-blood/PROJECT-RULES.md" and follow it from now on.
2. Look at the free space on the disk. Tell me if it is under 15 GB, and stop.
3. You may install these, and nothing else:
   - with brew: cmake, llvm and lld (lld must be 23.1.8 or newer)
   - Blood 0.0.28 with its official installer from github.com/anomalyco/blood. Read the installer first.
4. Make the folder /Users/anonymous/development/real_earth_blood. Get Bones into its folder "bones", at exactly the commit in PROJECT-RULES.md. Follow "Quick start" in its README: fetch-native, npm ci, the browser for tests, pkg fetch, check.
5. Set BLOOD_CACHE_MAX_GB=10 for everything you run, and keep it in one small script of our project, so that later chats use it too.
6. Prove that the engine works BEFORE you write any game code: build its game "starter" for the browser, open it in the installed Chrome, take a picture, and show me the frames per second. If this fails, find out why, tell me, and stop.

PART 2: THE PROJECT
1. In real_earth_blood make the game "real_earth" in a folder of its own (bones guide says how), from the emptiest kind that fits a 3D world with a player seen from behind. git init, with a .gitignore for builds, test pictures and .env.
2. Copy all files of "/Users/anonymous/development/Real Earth Game/Real Earth Game Plan/plan-blood/" to docs/plan/. Copy PROJECT-RULES.md also to CLAUDE.md in the main folder of the game. You may create these MD files.
3. Read these files of our older project for its numbers and ideas. It is TypeScript, so write it new:
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/lib/ground.ts          (reads heights and water)
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/land.ts     (heights, picture and water for one place, smoothing)
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/scene.ts    (the ground material, light and haze)
4. Read in Bones: engine/plat/ask.blood, engine/globe (place.blood and data.blood), engine/geo/ground.blood, engine/gfx/README.md.

BUILD
- world/geo.blood: from latitude and longitude to map tiles, to metres, and back. Pure functions in f64, with tests. Use engine/globe where it fits.
- data/heights.blood and data/picture.blood: one reader each. They ask with plat.Ask, read the PNG or JPEG with Blood's image package, keep what they loaded, can be stopped, and try once more after an error.
- world/square.blood: builds ONE square of land (a tile of zoom 15) as geo.Heights with its part of the satellite picture.
- Neighbouring squares must have exactly the same heights along their shared edge, or you will see cracks. A square needs one row of points from its neighbours for this.
- The scene: 5 x 5 squares around the start place, simple daylight, haze that hides the edge of the land, a camera that turns around the middle.
- Start place: latitude 10.77, longitude 76.74. Keep it in one settings file.
- F3 shows the numbers named in CLAUDE.md. The credits are visible at the bottom, as HTML with links.

IF SOMETHING DOES NOT LOAD
- No heights: flat land and a short message. No picture: a plain green-brown ground. No WebGPU: a clear message that says which browser to use. The page never stays white.

NOT NOW
No walking, no loading of more land, no roads, no buildings, no weather.

DONE WHEN
- Tests show: a place turned into metres and back is right to 1 cm. Two neighbouring squares have the same heights on their edge.
- In Chrome, in a picture from above, you see rivers and fields, and no cracks or lines between the squares.
- A second start place in Munnar (10.089, 77.06) shows real mountains. Test it, then set it back.
- "bones check" and "bones test" pass.

AT THE END, TELL ME HONESTLY
- How to start it.
- A table: seconds until the land is there, frames per second, size of the download, free disk space before and after.
- What in Blood or Bones cost you the most time, and whether you think the next steps will work.
- What you could not test.
````

## Check it yourself

- [ ] Start it as Claude tells you, in Chrome. The land appears within a few seconds.
- [ ] Turn the view and go close. There are no cracks between the squares.
- [ ] Compare it with a normal map of Palakkad. The rivers are in the right place.

The land looks blurred from close by. That is normal. Step 5 makes it better.

## Stop and look

- It works and runs smoothly: go on.
- The engine did not start, or the land did not load after two chats of trying: go back to the three.js plan. Everything about places, map tiles and data is the same there.

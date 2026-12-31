# Step 3: endless land

**You get:** the heart of the project. New land appears in front of you, and old land goes away behind you. You can walk as far as you want, and only the land around you is ever there.

This is the hardest step. Take time to check it well, because everything later stands on it.

## The prompt

````text
Read PROJECT-RULES.md, above all "Only what is needed", and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 3: endless land. It is the heart of the project, so think about the design first and tell me in a few sentences before you write code.

The Blood version has a first try at this. Read it for its ideas, for it is written well, but it is not finished:
   git -C /Users/anonymous/development/real_earth_blood show land:real_earth/ground/stream.blood

BUILD ON THE SERVER
- Two new addresses, first in contract.txt, then in the code: /api/far/heights/Z/X/Y and /api/far/picture/Z/X/Y, for zoom 2 to 12. They pass on the tiles of the same two services, through the same waiting lines, and keep them on the disk like all raw data (see server/raw.mjs, fetching.mjs and sources/public.mjs). Wrong numbers are refused. Unlike the squares, the browser may keep them for 30 days.
- Why: land far away needs little detail. As whole squares it would be 441 squares, about 40 MB in Kochi and 90 MB in Paris. As far tiles it is about 20 tiles and 2 MB. And the flight from the Earth in step 4 needs the same tiles.

BUILD IN THE BROWSER
- src/world/stream.ts decides which land is needed. It is pure logic without three.js, so it can be tested alone. It gets the place, direction and speed of the person, and gives back: load, keep, change detail, remove.
- Starting values, all in one settings file:
    near: the square of the person and its 8 neighbours, with every point of the heights (256 cells on each side)
    middle: up to 4 squares away, every 8th point (32 cells)
    far: from there to about 15 km, from far tiles of zoom 11 or 12
- Near squares are cut into blocks of about 300 m (64 x 64 cells). A block that the camera does not see is not drawn. Everything that comes in later steps (roads, houses, plants) belongs to a block too.
- Load in this order: under the person, then ahead in the direction they move, then the rest. When the person turns, requests that are no longer needed are cancelled. Never more than 8 requests at the same time.
- Keep land a little longer than it is needed. Else walking to and fro on an edge loads it again and again.
- Loaded packages stay in the browser (Cache Storage), up to a limit in the settings file (start with 150 MB), and the ones used longest ago are dropped. Before a kept one is used, ask with ?have=VERSION. The answer 204 means it is still the newest. Without internet, the kept one is used.
- Reading packages and pictures and building shapes happens in Web Workers. The main thread only puts finished blocks in the scene, at most 2 ms in each frame.
- Between land of different detail there are small gaps. Hide them with a skirt that hangs down from the edges. Far land lies a little lower, so that it never sticks through near land.
- The picture of a square has other colours than that of a far tile. Bring them together, so that nobody sees squares from above.
- New land replaces the old one only when it is ready, so there is never a hole. It comes softly out of the haze.
- Every 30 seconds ask /api/changes. When a square near the person got better, load it and let it melt from old to new. Under the feet of the person the ground must not jump: lift them gently with it.
- Moving the zero point: when the person is more than 2 km from zero, shift everything by whole squares in one frame: land, person, camera, physics, light. Nobody may see it.
- Everything removed is freed: geometry, textures, physics, waiting requests.
- If the internet is gone: the world goes on with the land that is there. At its end the person stops, and the hint line says why. It loads again by itself when the internet is back.
- F3 also shows: land for each detail, blocks drawn and not drawn, waiting requests, megabytes kept, and the distance from zero.

DONE WHEN
- A Vitest test sends a person 50 km over a pretend world. The amount of land stays the same, the square under the person is always there, and nothing is loaded twice in a row.
- A Playwright test moves 6 km at 100 m/s in about one minute, over a pretend server. There is always ground under the person. At the end the numbers of geometries and textures are at most 10% higher than after the first kilometre.
- A test compares a picture just before and just after the zero point moves. They look the same.
- A test puts a better version of a square on the server while somebody stands on it.
- A test with a slow connection and one with no connection behave as described.
- Tests of the server for the two new addresses: two requests for one tile make one call, wrong numbers are refused, a failure gives a clear answer.
- 60 frames a second while walking on this computer. Tell me the longest frame, how many blocks are drawn of how many, and how many megabytes a new place needs until one can walk, and until all of it is there.
- "npm run check" passes.
````

## Check it yourself

- [ ] Run in one direction for five minutes. The land never ends, and nothing ever stops for a moment.
- [ ] Look far. Mountains and plains go on to the haze, and no edge is seen.
- [ ] Press F3. The memory goes up and down, but it does not climb all the time.
- [ ] Switch off the Wi-Fi, walk on, and switch it on again. It goes on.

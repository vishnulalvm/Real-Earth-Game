# Step 3: endless land

**You get:** the heart of the game. New land appears in front of you, and old land goes away behind you. You can walk as far as you want.

This is the hardest step. Bones has endless land too, but only invented land, not the real Earth. So we write our own loader. Take time to check it well, because everything later stands on it.

## The prompt

````text
Read CLAUDE.md and docs/plan/00-START-HERE.md. This is step 3: endless land. It is the heart of the game, so think about the design first and tell me in a few sentences before you write code.

FIRST
Read engine/worlds/ENDLESS.md and the code beside it. It cannot take real heights ("Rules have no functions of your own"), so we cannot use it. But it shows how to do this well in Bones: work cut into steps of 0.1 to 0.4 ms, a fixed time for each frame, and land that is made before it is seen. Read also docs/WEB_THREADS.md and engine/par, and find out what can run beside the main thread in the browser.

BUILD
- world/stream.blood decides which squares are needed. It is pure logic without pictures, so it can be tested alone. It gets the place, direction and speed of the player, and gives back: load, keep, change detail, remove.
- Starting values, all in one settings file:
    detail 0 (near): the square of the player and its 8 neighbours, 128 cells on each side, with physics
    detail 1: up to 4 squares away, 32 cells
    detail 2: up to 10 squares away (about 12 km), 8 cells
- Load in this order: under the player, then ahead in the direction they move, then the rest. When the player turns, requests that are no longer needed are stopped (Ask.stop).
- Never more than 8 requests at the same time. Bones allows 16 for everything together.
- The browser does not keep our tiles. So keep the loaded bytes in memory, up to a limit in the settings file (start with 150 MB), and drop the ones used longest ago.
- Keep a square a little longer than it is needed. Else walking to and fro on an edge loads it again and again.
- Reading pictures and building squares is cut into small steps, at most 2 ms in each frame. Reading one PNG or JPEG may take longer than that in one go. Measure it. If it does, let it run on Bones' helper threads, and say what happens in a browser that has none.
- Between squares of different detail there are small gaps. Hide them with a skirt that hangs down from the edges.
- A changed square replaces the old one only when it is ready, so there is never a hole.
- Moving the zero point: when the player is more than 8 km from zero, shift everything by whole squares in one frame: land, person, camera, physics, light. Use Frame.rebase for the picture, and move the physics bodies in our own code. Nobody may see it.
- Everything removed is freed: shapes, pictures, physics, waiting requests.
- If the internet is gone: the game goes on with the land that is there. At its end the player stops, and a small message says why. It loads again by itself when the internet is back.
- F3 also shows: squares for each detail, waiting requests, megabytes of tiles kept, and the distance from zero.

DONE WHEN
- A test sends a player 50 km over a pretend world. The number of squares stays the same, the square under the player is always there, and nothing is loaded twice in a row.
- A test in Chrome moves 20 km at 200 m/s, so the zero point moves at least twice. There is always ground under the player. At the end the memory is at most 10% higher than after the first 4 km.
- A test compares a picture just before and just after the zero point moves. They look the same.
- A test with a slow connection and one with no connection behave as described.
- 60 frames a second while walking in Chrome on this computer. Tell me the longest frame.
- "bones check", "bones test" and "bones playtest" pass.
````

## Check it yourself

- [ ] Run in one direction for five minutes. The land never ends, and the game never stops for a moment.
- [ ] Press F3. The memory goes up and down, but it does not climb all the time.
- [ ] Switch off the Wi-Fi, walk on, and switch it on again. The game goes on.

## Stop and look

This was the test for Blood. If the land loads without a stop, the rest will work too. If it still hangs or crashes after several chats, go back to the three.js plan now. Later it hurts more.

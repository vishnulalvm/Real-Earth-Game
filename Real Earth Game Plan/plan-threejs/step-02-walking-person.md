# Step 2: a person who walks

**You get:** a person you can move with the keyboard and mouse. They walk up and down the real hills.

## The prompt

````text
Read PROJECT-RULES.md and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 2: a person who walks on the land.

BUILD
- src/person/walker.ts: uses Rapier. The land near the person is a heightfield from the same heights that are drawn, with all 257 points. The person is a capsule with Rapier's character controller. We need Rapier later for walls and the jeep, so start with it now.
- Rapier parts the cells of a heightfield into triangles in its own way. Prove with a test that they are the same triangles as in the picture. If not, turn the rows, or use a triangle mesh.
- Only the land within about 150 m of the person is in physics.
- Controls: W A S D or the arrow keys to walk, Shift to run, Space to jump, mouse to look. A click catches the mouse, Esc frees it. Without catching it, dragging turns the view too, as in Google Earth.
- Speeds: walking 1.5 m/s, running 5 m/s. Slower uphill. Slopes above 45 degrees cannot be climbed, and the person slides down slowly.
- A camera about 4 m behind the person and a bit above, so that one sees their whole figure and much of the place. It never goes under the ground. It follows softly, and a little late.
- The view button, and V, change between three views: behind the person, through their eyes, and from above (about 150 m up, turning around the person). The camera flies between them, it does not jump.
- The person: a figure made in code, with the measures of a real adult, soft round shapes, plain clothes, light shoes and a small backpack, so that they look good from behind. No downloaded models. Arms, legs and hips move with the speed. When standing they breathe, shift their weight, and look around now and then. They cast a soft shadow.
- Small things: a little dust under the feet on dry earth, and the feet stand flat on a slope.
- Physics runs with a fixed step of 1/60 s, and the picture is smoothed between the steps. So the speed is the same on a fast and a slow computer.
- If the person ever falls below the land, put them back on top.
- When the page is not in front, the world waits. After it comes back, there is no jump.

NOT NOW
No new land while walking. At the edge of the 5 x 5 squares the person just stops.

DONE WHEN
- A Playwright test holds W for 20 seconds. The person moved about 30 m, and their feet were never more than 10 cm above or below the ground.
- A test runs 1 km in Munnar at high test speed and never falls through the ground, also across the edges between squares.
- Walking looks smooth at 30 and at 120 frames a second.
- You looked at screenshots from all three views, and at a row of 12 pictures of one step. The feet do not slide over the ground.
- "npm run check" passes.
````

## Check it yourself

- [ ] Walk, run and jump for two minutes. Nothing shakes.
- [ ] Stand still for ten seconds. The person looks alive.
- [ ] Walk up a slope. You get slower.
- [ ] Press V three times. The camera flies from one view to the next.

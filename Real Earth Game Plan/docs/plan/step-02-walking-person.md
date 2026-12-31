# Step 2: a person who walks

**You get:** a person you can move with the keyboard and mouse. They walk up and down the real hills.

Bones already has walking, climbing and jumping, so this step is mostly about putting it on the real land.

## The prompt

````text
Read CLAUDE.md and docs/plan/00-START-HERE.md. This is step 2: a person who walks on the land.

FIRST
Look at what Bones has: engine/phys/README.md (World.heights, World.character), engine/kit (its hero and its camera), engine/figure and engine/cast (people). Use its parts wherever they fit. Tell me in three sentences what you take and what you write.

BUILD
- player/walker.blood: the land of each square near the player is a height field in physics, and the person is Bones' character. Physics and picture must use the very same heights.
- Controls: W A S D or the arrow keys to walk, Shift to run, Space to jump, mouse to look. A click catches the mouse, Esc frees it.
- Speeds: walking 1.5 m/s, running 5 m/s. Slower uphill. Slopes above 45 degrees cannot be climbed, and the person slides down slowly.
- A camera behind the person that never goes under the ground. V changes to the view through their eyes.
- The person: a simple figure made by Bones from a recipe, with a walk that fits the speed. No downloaded models. They cast a shadow.
- Physics runs 60 times a second, and the picture is smoothed between the steps. So the speed is the same on a fast and a slow computer.
- If the person ever falls below the land, put them back on top.
- When the page is not in front, the game waits. After it comes back, there is no jump.

NOT NOW
No new land while walking. At the edge of the 5 x 5 squares the person just stops.

DONE WHEN
- A test without pictures holds W for 20 seconds. The person moved about 30 m, and their feet were never more than 10 cm above or below the ground.
- A test runs 1 km in Munnar at high test speed and never falls through the ground, also across the edges between squares.
- Walking looks smooth at 30 and at 120 frames a second.
- "bones check", "bones test" and "bones playtest" pass. You looked at pictures from Chrome, from behind and through the eyes.
````

## Check it yourself

- [ ] Walk, run and jump for two minutes. Nothing shakes.
- [ ] Walk up a slope. You get slower.
- [ ] Press V. Now you see through the eyes of the person.

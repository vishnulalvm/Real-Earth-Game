# Step 4: roads, buildings, water, and the way from the Earth to your road

This step has two prompts. Use a new chat for each.

**You get from A:** the real roads, houses, rivers and ponds. People from there can recognise their village.

**You get from B:** the moment that everybody will remember. You tap the location button, the Earth turns to you, you fly down, the land is made in front of your eyes, and you stand on your own road.

## Prompt A: roads, buildings and water

````text
Read PROJECT-RULES.md and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 4A: roads, buildings and water.

The server has done the hard part already. Every land package has clean roads, houses, water, ground cover and names, and its heights are already formed to fit the roads. So here we only draw. Do not read map tiles in the browser.

FIRST
1. Read ROAD, BLDG, WATR, AREA and NAME in contract.txt, word by word. They say what is already right (edges between squares, bridges, the slope of roads) and what we have to do.
2. Load the squares of a village east of Palakkad and of Palakkad town, and print what is in them. The server's reader found about 1,486 and 7,025 houses there.
3. The Blood version has houses, roads and water as triangles in its branch "built". Read it for its ideas: git -C /Users/anonymous/development/real_earth_blood ls-tree -r --name-only built real_earth

BUILD
All shapes are made in the workers and belong to the blocks of 300 m from step 3.
- Roads:
    A flat band at the height the package gives, about 6 cm above it, with sides that hang down 0.5 m. Tar, concrete, earth or paving by "surface". Quiet markings on large roads, soft worn edges on small ones.
    Bridges go straight from side to side, with simple rails and their own ground in physics.
    Crossings join without flicker.
- Buildings:
    Walls from the outline, with the floors, height, roof and colour that the package gives.
    Kerala look for Kerala: small houses with sloped red tile roofs, larger ones with flat roofs, painted walls in soft colours. Elsewhere the same shapes in quieter colours. One table for each region. Simple windows and doors drawn in the material. A few draw calls for each block, not one for each house.
    The floor stands on the lowest corner, and the hill covers the back.
    The person cannot walk through walls.
- Water: rivers, canals, ponds and the sea as flat water with gentle movement and a soft shore. The person can wade slowly up to 1.2 m, and not deeper. Rings around the legs.
- Middle land shows roads as thin strips and buildings as plain boxes with the right roof colour. Far land shows neither.
- Things grow in softly: a new block does not pop up, its houses rise in 0.8 s. Do it on the graphics card: each point knows the height of the ground of its house, and one number for the block goes from 0 to 1. Prompt B uses the same way for the making of the land, so build it once and well.
- Names: when you come into another village or onto a named road, its name appears for a moment, small, at the top.
- The round map at the lower left: roads, houses and water around the person, drawn from the same packages, turning with them. A tap makes it large. M does the same.
- In detail "near" nothing may stick through a road. In detail "middle" it may, if nobody can see it.

DONE WHEN
- Tests: buildings with holes, a road that ends at the edge of a square and goes on in the next, an empty square, a broken package.
- A test finds no spot where the ground sticks through a road, on 5 km of road in Munnar.
- The limits for speed in PROJECT-RULES.md still hold in the middle of Palakkad town, and in the middle of Paris, which has more than eight times as many roads as Kochi. Tell me the numbers.
- Screenshots: a village street, the town, a bridge, a road on a hill, a river bank, from the eyes of the person and from above. Look at them and correct what looks wrong.
- "npm run check" passes.
````

## Prompt B: from the Earth to your road

````text
Read PROJECT-RULES.md, above all "How it looks and moves" and "The place of the visitor", and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 4B: the way from the Earth down to one's own road. This is what people will tell others about. Think about the whole way first, tell me in a few sentences how you will do it, and then build it.

THE WAY, about 12 seconds the first time
1. FINDING. A tap on the location button. Only now the browser asks for permission. A thin ring runs around the button while it searches.
   As soon as the place is known, the 9 squares there are requested at once. So most of the waiting happens during the flight.
2. TURNING, 1.5 to 3 s. The Earth turns on the shortest way to the place, starting softly and ending softly. The blue dot drops there, and one ring spreads out.
3. FALLING, about 3 s. The camera goes down through the clouds. The picture of the Earth goes over into the far tiles (zoom 5 to 12), which get sharper as we come near. Between about 60 and 30 km up, behind a thin veil of cloud, the scene of the Earth is exchanged for the scene of the land. Light, direction and colours are the same on both sides, so nobody sees it.
4. MAKING, 4 to 8 s. The camera turns slowly around the place, about 600 m up, looking down at an angle. The land is made, from the place outwards in a growing circle:
     a. thin lines of light run out over a flat plain, like a grid that measures the ground
     b. the heights rise out of the grid, and hills and valleys appear
     c. the picture of the land spreads over them like water
     d. rivers and ponds fill, with a glint of light
     e. the roads draw themselves, starting at the place
     f. the houses grow out of the ground, the nearest first, in a wave
     g. (step 5 adds: trees, palms and fields grow. Step 7 adds: the real weather and light come in)
     h. the lines of light fade
   One small line of text says what is happening, with the true numbers of this place: "Reading the heights", "Drawing 919 roads", "Building 7,502 houses".
5. LANDING, about 1.5 s. The camera comes down behind the person, who stands on the road. The buttons come in one after another. A hint for the first time only: "W A S D to walk, drag to look around".

IT IS TRUE, NOT A FILM
- No part of the making starts before its data are there. If something is late, the part before it goes on gently (the grid shimmers), and the text says what we wait for. If all is there at once, the making takes 4 seconds. If the land comes from the store, it is just as beautiful and a bit shorter.
- If something is missing in this place (no houses, no roads), that part is left out. The text never says "Building 0 houses".
- After 20 seconds of waiting: "This takes longer than usual", with "Keep waiting" and "Back to the Earth". If only a part failed, land with what is there, and the rest comes later.
- A tap, a key or Esc skips to the landing as soon as there is ground to stand on.

HOW TO BUILD IT
- src/earth/flight.ts: the path of the camera, as pure calculation from start, end and time. It never goes through a mountain.
- src/world/making.ts: which part runs when, as pure logic: it gets what has arrived and the time, and gives back a number from 0 to 1 for each part. It can be tested without pictures.
- The growing itself happens on the graphics card, with these few numbers and the distance from the place. No shape is built twice. It is the same way in which new blocks grow in while walking.
- Only the 9 near squares take part. Middle and far land come afterwards, out of the haze.
- All times are in one settings file, so that I can make it slower or faster.

WHERE THE PERSON STANDS
- On the nearest road that one can walk on, not on rails, not on a bridge, at the side on which people drive there, looking along the road to where one sees more.
- No road within the 9 squares: on the nearest dry, not too steep ground. In the sea: at the nearest coast within the 9 squares. Else stay up at the Earth and say: "Only water here. Tap a place on land."
- If the browser's place is less exact than 100 m, land anyway and show for a moment: "About here. Tap the map to correct it." A tap on the large map moves the person there.

WITHOUT A LOCATION
- Not allowed, not found, or no answer in 10 seconds: the button shakes its head once, and the hint line says: "Tap your place on the Earth, or start in Palakkad."
- A tap on any place of the Earth puts the dot there and shows "Fly here". Then the same way begins. This is also how one travels to other countries.
- When one comes near to the Earth by hand, it gets sharper with the far tiles, so that one can find one's own town. Names of large places come in at the right height, from a small list in the project. Say where you take the list from and under which licence.

BACK
- "Back to the Earth" in the menu, or minus until the end: the same way up, in 3 seconds, and the land is freed.

LESS MOVEMENT
- With this setting in the system: no turning, no falling. The Earth fades out, the parts of the land fade in one after another, and the person stands there.

DONE WHEN
- Vitest: the flight ends exactly over the place, also across the date line and near the poles. The making is right when data come in any order, late, or never.
- Playwright with a pretend location (Palakkad 10.77, 76.74, Vallivattom in Kerala 10.28, 76.20, the middle of Paris, the Sahara 23.5, 10.0, the middle of the Atlantic): the person stands on a road, on sand, or stays at the Earth, as described.
- Playwright: permission refused, no answer, a slow connection, no connection, a tap to skip in every part.
- A test proves that the exact place is in no request that leaves the browser. Only numbers of squares and tiles.
- A row of 24 pictures of the whole way for Kochi. Look at it as a whole. Where does it jump, where is it empty, where does it look like a loading bar? Correct it, and take the row again.
- 60 frames a second during the whole way. Tell me the longest frame, the seconds from the tap to the first step for a new and a stored place, and the megabytes.
- Going down and up ten times: the memory does not grow.
- "npm run check" passes.
````

## Check it yourself

- [ ] Tap the location button and say nothing. Watch your own face: do you smile?
- [ ] Are you on the right road? Look at the large map.
- [ ] Do it again. It is quicker, and still beautiful.
- [ ] Refuse the permission in the browser. You still find your way.
- [ ] Tap a place in another country and fly there.
- [ ] Walk along a road to the next village. The road is smooth. Try to walk through a house. You can't.
- [ ] Go to a place you know. Is it the right shape? Houses can be missing, because nobody has drawn them in the open map yet.

This step is worth more time than others. If the way down does not feel right, say what bothers you, and repeat prompt B until it does.

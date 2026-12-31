# Step 4: real roads, buildings and water

**You get:** the real roads, houses, rivers and ponds. People from there can recognise their village.

Bones can build towns from map files. Our map comes in another format, piece by piece, while you play. So we write our own reader, and use Bones for the looks where it fits.

## The prompt

````text
Read CLAUDE.md and docs/plan/00-START-HERE.md. This is step 4: roads, buildings and water from the open map.

FIRST
1. Write the reader for map tiles: data/tile.blood. The format is "Mapbox Vector Tile" version 2, which is Protocol Buffers inside. Blood has a package for those, "proto" (you may add it). Read its README and the format's official description before you write. The tile may still be packed with gzip outside the browser, so check the first two bytes.
2. Load the map tile 14/11684/7698 (a village east of Palakkad) and 14/11680/7698 (Palakkad town). Print what is in the layers transportation, building, water, waterway and landcover. Build for what is really there. We counted about 1,559 and 3,296 building outlines in them, so your reader should find about as many.
3. Look at engine/city, engine/town and engine/water in Bones, and at "Missing" in their READMEs. Tell me what we can use for single tiles that come and go, and what we must write.

BUILD
- data/map.blood: gives back clean shapes in metres. One tile covers 4 squares, so load it once and share it. Cut shapes at the edge of a square, and do not draw a building twice when it touches two tiles. The work is cut into small steps, like the land.
- Roads:
    Widths in one table, by class, from a path (1.5 m) to a trunk road (10 m). Tar, concrete or earth by class and by "surface" when it is there.
    The land is formed to fit the road: the road is flat from left to right and even along its length, and the ground beside it blends in over about 6 m. Do this in the land heights, so that physics and picture always agree.
    Bridges ("brunnel" = bridge) go straight from side to side with simple rails. Leave tunnels out.
    Crossings join without flicker.
- Buildings:
    Walls from the outline. The height is render_height, but this is often only a standard value. So small houses in villages get one or two floors, chosen by their size and a fixed random number from their place.
    Kerala look: small houses with sloped red tile roofs, larger ones with flat roofs. Painted walls in soft colours, simple windows and doors drawn in the material. All houses of a square are drawn together, not one by one.
    The floor stands on the lowest corner, and a base fills the gap on slopes.
    The person cannot walk through walls.
- Water: rivers, canals and ponds as flat water with gentle movement. Rivers follow the land downhill. Streams that are only lines get a width of 1 to 3 m. The sea is at height 0. The person can wade slowly up to 1.2 m, and not deeper.
- Detail 1 shows roads as thin strips and buildings as plain boxes. Detail 2 shows neither.
- The start place moves to the nearest road.
- Press M for a small map with the player, the roads and the name of the place.

DONE WHEN
- Tests: buildings with holes, shapes over the edge of a tile, an empty tile, a broken tile, a tile that is cut off in the middle. A bad tile never stops the game.
- A test finds no spot where the ground sticks through a road, on 5 km of road in Munnar.
- The limits for speed in CLAUDE.md still hold in the middle of Palakkad town, in Chrome. Tell me the numbers.
- Pictures from Chrome: a village street, the town, a bridge, a road on a hill, from the eyes of the person and from above. Look at them and correct what looks wrong.
- "bones check", "bones test" and "bones playtest" pass.
````

## Check it yourself

- [ ] Walk along a road to the next village. The road is smooth.
- [ ] Try to walk through a house. You can't.
- [ ] Go to a place you know. Is it the right shape? Houses can be missing, because nobody has drawn them in the open map yet.

# Step 5: plants, trees and good ground

**You get:** the world looks alive from close by: rice fields, coconut palms, grass, trees and red earth.

Bones can already grow trees and grass on endless land. It has oaks and birches, but we saw no rice and no coconut palms. Those we make.

## The prompt

````text
Read CLAUDE.md and docs/plan/00-START-HERE.md. This is step 5: plants, and ground that looks good from close by.

FIRST
1. Read engine/foliage/README.md in Bones, above all "A land without an end": foliage.Woods, Forest.follow, Turf.rolling and Grass. They take our own functions for height and cover, so they fit our land.
2. Read these files of our older project for what already looked good, and write it new in Blood:
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/surroundings.ts   (rice plots, palms, tea, trees and grass that move in the wind)
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/lib/models3d.ts              (the palm, seeded random numbers)
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/scene.ts          (how the ground changes from the drawn ground to the satellite picture)

BUILD
- What grows where is decided by the map (landcover, landuse), the height, the slope, the distance to water, and the colour of the satellite picture. One table for each region. Start with Kerala: rice on flat farmland, coconut palms around houses and along canals, tea on steep farmland above 1,000 m, forest where the map says wood. For any other place there is a plain table with grass, bushes and trees.
- New plants as recipes: coconut palm, banana, rice in four ages (seedling, green, golden, cut), tea bush. Show me one picture with all of them side by side before you plant them.
- The same place always gets the same plants, also when you come back. Random numbers are made from the place in f64, never from the position near zero, since that one moves.
- Nothing grows on roads, in houses or in water.
- Rice fields: plots of about 20 x 40 m with low earth walls between them, turned to fit the nearest road or canal. Some green, some with water, some just harvested.
- Around the player up to 60 m: real blades of grass and rice. Up to 400 m: plants as simple shapes. Further away: only colour and tree shapes. Plants appear softly and never pop up.
- The ground close to the player is drawn: earth, grass, mud, sand, rock. From about 200 m on it goes over into the satellite picture, with matching colours, so nobody sees a line.
- Everything moves gently in the wind. One wind for the whole scene, since step 7 will steer it.
- Trunks stop the person. Grass and rice do not.

DONE WHEN
- The limits for speed in CLAUDE.md hold in the densest village and in a forest near Munnar, in Chrome. Tell me the numbers.
- A test walks away 20 km and comes back, so the zero point has moved. The same trees stand at the same places.
- A test finds no plant on a road or in a house in 9 squares.
- Pictures from Chrome, from the eyes of the person: rice field, village lane, town, tea hill, river bank. Look at them, and correct at least the three weakest things.
- "bones check", "bones test" and "bones playtest" pass.

At the end tell me honestly: what looks good, and what still looks empty or false?
````

## Check it yourself

- [ ] Walk through a rice field to a village, and look around.
- [ ] Run. Do plants pop up in front of you?

## Stop and look

Now you have a real world you can walk in. This is the best moment to decide. Show it to three people and watch them without helping.

- They want to look at more places: go on.
- They say "nice" and stop after a minute: that is normal, there is no goal yet. Go on, but take step 8 very seriously.
- You do not enjoy it yourself: change the idea before you spend more time.

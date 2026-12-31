# Step 5: plants, trees and good ground

**You get:** the world looks alive from close by: rice fields, coconut palms, grass, trees and red earth.

## The prompt

````text
Read PROJECT-RULES.md and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 5: plants, and ground that looks good from close by.

FIRST
Read these files of our older project and copy what fits:
/Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/surroundings.ts   (rice plots, palms, tea, trees and grass that move in the wind)
/Users/anonymous/development/Revin Portal/Revin Dashboard/src/lib/models3d.ts              (the palm, seeded random numbers)
/Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/scene.ts          (how the ground changes from the drawn ground to the satellite picture)

BUILD
- What grows where is decided by the ground cover in the land package (AREA), the height, the slope, the distance to water, and the colour of the satellite picture. One table for each region. Start with Kerala: rice on flat farmland, coconut palms around houses and along canals, tea on steep farmland above 1,000 m, forest where the map says wood.
- The visitor can land anywhere on Earth. So make four more plain tables, chosen by latitude, height and colour of the picture: warm and green, dry and sandy, mild (leaf trees, meadows), cold (firs, moss, bare rock). None of them has to be perfect, but no place may have palms in the snow.
- New plants beside the ones we have: banana, rice in four ages (seedling, green, golden, cut), and one tree for each table. Show me one picture with all of them side by side before you plant them.
- The same place always gets the same plants, also when you come back. Use random numbers made from the place on Earth, never Math.random, and never from the position near zero, since that one moves.
- Nothing grows on roads, in houses or in water. Use their own lines for this, since a cell of AREA is 19 m wide.
- Rice fields: plots of about 20 x 40 m with low earth walls between them, turned to fit the nearest road or canal. Some green, some with water, some just harvested.
- Around the person up to 60 m: real blades of grass and rice. Up to 400 m: plants as simple shapes. Further away: only colour and tree shapes. Plants appear softly and never pop up.
- Draw many plants with a few draw calls (InstancedMesh), and take them from a pool, so that nothing new is made while walking. They belong to the blocks of step 3, so those behind the camera are not drawn.
- The ground close to the person is drawn: earth, grass, mud, sand, rock. From about 200 m on it goes over into the satellite picture, with matching colours, so nobody sees a line.
- Everything moves gently in the wind. One wind for the whole scene, since step 7 will steer it.
- Trunks stop the person. Grass and rice do not.
- Small things: grass bends away from the feet and stands up again. Now and then a leaf falls. A few birds rise from a field when somebody comes near, and small fish make rings in ponds.
- The making of the land from step 4 gets its part g: after the houses, trees and palms grow in a wave from the place outwards, then fields and grass. The text: "Planting 3,400 trees", with the true number.

DONE WHEN
- The limits for speed in PROJECT-RULES.md hold in the densest village and in a forest near Munnar. Tell me the numbers.
- A test walks away 3 km and comes back, so the zero point has moved. The same trees stand at the same places.
- A test finds no plant on a road or in a house in 9 squares.
- Screenshots from the eyes of the person: rice field, village lane, town, tea hill, river bank, and one place for each of the four other tables. Look at them, and correct at least the three weakest things.
- A row of pictures of the whole way from the Earth to the road, now with plants. 60 frames a second during it.
- "npm run check" passes.

At the end tell me honestly: what looks good, and what still looks empty or false?
````

## Check it yourself

- [ ] Walk through a rice field to a village, and look around.
- [ ] Run. Do plants pop up in front of you?
- [ ] Fly to a cold and to a dry country. Does it fit?

## Stop and look

Now you have a real world that you can fly to and walk in. This is the best moment to decide. Show it to three people, on their own location, and watch them without helping.

- They want to look at more places: go on.
- They say "nice" and stop after a minute: find out which moment they liked best, and make more of that one before you build more things.
- They ask "is this a game?": something is too loud. Take it away.
- You do not enjoy it yourself: change the idea before you spend more time.

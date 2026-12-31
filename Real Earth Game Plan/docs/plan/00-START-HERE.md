# Real Earth Game in Blood: the plan

A game in the browser, written in the language Blood with the game engine Bones. The player walks and drives through the real Earth. Only the land around the player is built, and it is removed again behind them. The weather is the real weather of that place.

The first version plays in Palakkad: you run a small farm, and you bring the harvest to the market with a jeep.

This is the Blood version of the plan. The three.js version is in `/Users/anonymous/development/Real Earth Game/Real Earth Game Plan/plan-threejs` and stays as it is. If Blood does not work out, go back to it.

## The main idea: a world that improves itself

1. You land somewhere. The server makes the land there from free public data, and **stores** it. It looks simple at first.
2. Next time, you or anybody else gets the stored land at once.
3. Somebody from that region gives better data: heights, a drone picture, houses and fields, or the readings of a weather station.
4. The gift is checked. Then the quality of those squares goes up, and only those squares are made again.
5. The more people give, from the more regions, the more real the world gets.

## How it is built

Agents build it, each with its own part and its own copy of the project. The parts fit together because they all keep to `docs/contract.txt`. After each wave the parts are joined, tested together, and looked at in Chrome.

The files `step-….md` say what each part has to do. Where they and `PROJECT-RULES.md` differ, the rules are right: the steps were written before the world could improve itself.

## The steps

- [x] **Step 1.** The tools, and the first piece of real land
- [x] **Wave 1a.** Weather, past seasons, sources of data, and the Google switch (off)
- [x] **Wave 1b.** Gifts from users: the page `/give`, the checks, quality, and making squares again
- [x] **Wave 1c.** Roads, houses, water and ground cover in the land data, mixed with what users give
- [ ] **Wave 1.** Endless land and a person who walks (steps 2 and 3)
- [ ] **Wave 2.** Drawing roads, houses and water (step 4) · plants and good ground (step 5) · the jeep (step 6) · sun, sky and weather (step 7)
- [ ] **Stop and look.** Is it fun to be in this world? Go on, change the idea, or stop
- [ ] **Wave 3.** The farm (step 8) · menus, map, sound, saving, and giving data from inside the game (step 9)
- [ ] **Wave 4.** Phones, speed and getting ready to publish (step 10) · a last check by agents who did not build it

**Paused on 31 December 2026.** Everything is saved. What is done, what is half done and how to start again: `docs/where-we-stopped.txt` in the project folder.

## What Bones gives us, and what we write

| Part | From Bones | We write |
| --- | --- | --- |
| Drawing, light, shadows | Yes | |
| Walking, bumping, falling | Yes | |
| Jeep | The driving | Its looks and its feeling |
| Sun, sky, clouds, rain | Yes | The link to the real weather |
| Grass and trees | Yes, also for endless land | Rice, coconut palms, tea, and what grows where |
| Endless land | Only invented land | Making, storing and loading the **real** land |
| Getting better with time | | All of it: gifts, checks, quality, versions |
| Real roads and houses | Only from files | Reading the open map while you play |
| Menus, sound | Yes | Our own screens and sounds |
| The farm | | All of it |

## When something is not right

Copy one of these into the same chat:

- *"This is not right: [what you see]. Here is a screenshot. Find the cause first, tell me what it is, then fix it."*
- *"It is slow on my computer. When I press F3, I see: [write the numbers here]. Measure what takes the time, then fix the biggest cause."*
- *"Is this our mistake, or a mistake in Blood or Bones? Prove it with the smallest example you can make."*
- *"Go back to the last version that worked, and tell me what was lost."*

## What is decided, and what you can change

| Question | In this plan | To change it |
| --- | --- | --- |
| What is the game about? | A farm, with a jeep | Only step 8 is about the farm. Write another goal there, and the rest stays |
| Where does it start? | Between Palakkad town and the villages in the east | Change the start place in step 1. The world works anywhere |
| Which engine? | Bones, one fixed version | Better not. It is the one with the most parts we need |
| New versions of Blood and Bones? | No, only when we need one | Ask for it in a chat of its own, never in the middle of a step |
| Computer or phone first? | Computer. Phones come in step 10 | Better not, phones make every step harder |
| Free or paid data? | Free public services. Google can be switched on later, only for looking, never stored | Give a Google key in the server's `.env` |
| Under which licence do users give data? | Maps: ODbL, like OpenStreetMap. Heights, pictures, weather: CC BY 4.0 | Decide before the first stranger gives data |
| Will it be sold? | Not decided | Decide before step 10. It changes which weather plan and satellite picture are allowed |

## What we know about Blood

Checked on 31 December 2026:

- Blood is nine days old in public. Its makers call it "early pre-alpha" and say it will change a lot.
- Measured on this Mac, calculation only: one square of land is built 2 times as fast as in JavaScript, 10,000 things are moved about 1.5 times as fast, and 20,000 plants are placed equally fast. Drawing was not measured.
- Bones measured itself against three.js on an M4 Mac: 7 of 8 scenes were 1.2 to 2.9 times as fast, one was slower. On a slow connection its first picture came 1 to 2 seconds later.
- The heights, the satellite picture, the map and the weather can all be asked straight from the browser in the way Bones asks. This was tested from the command line. The game now gets its land from our own server.
- Real land of Palakkad runs in Chrome on this Mac with 60 pictures a second. 25 squares took 6.9 seconds the first time, and 0.06 seconds once they were stored.

## What we know about the map there

Counted on 31 December 2026, for squares of 2.4 × 2.4 km. The finished reader found more houses than our first count: about 7,025 in the town and 1,486 in the village.

| Place | Buildings | Roads and paths |
| --- | --- | --- |
| Palakkad town | 3,296 | 107 km |
| Village east of Palakkad | 1,559 | 35 km |
| Munnar town | 245 | 60 km |
| Rice fields near Alathur | 43 | 31 km |

So the start place has a good map. In other places many houses are missing, and the game has to live with that.

## For later, not in this plan

Playing together with friends. Traffic and people. The same game as a real Mac or phone app, which Bones can build from the same code. More crops and more regions.

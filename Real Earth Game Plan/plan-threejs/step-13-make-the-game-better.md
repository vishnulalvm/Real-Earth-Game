# Step 13: Make the game better, together

Everybody can improve the trees, houses and animals of the game with their own AI, and add what grows or stands in their own region. What they change is in the game for everybody, a few seconds later.

**State on 2 January 2027:** part 1 (plants and house styles) is built and tested. Parts 2 to 5 are open.

## Is it possible?

Yes. The game already has an address for the AI of a player (MCP). Until now this AI could only make **new things of its own** (a bicycle, a shop). Now it can also change **the things of the game itself**.

It works because nearly everything in the game is made from numbers, not from 3D files. A coconut palm is a list: 12.5 m high, 23 leaves, each 5.3 m long, 9 nuts. An AI is good at such lists. Nobody needs Blender, and nobody uploads a file.

## How it works for a player

1. In the menu: **Make the game better**.
2. The page shows the things of the game: palms, trees, bushes, house styles.
3. The player chooses one, for example "Coconut palm", and turns it round to look at it.
4. The player connects their AI once: copy the link, paste it into Claude, ChatGPT or another AI.
5. The player says in their own words: "The coconut palm needs more nuts and some brown hanging leaves."
6. The AI reads the numbers, changes them, looks at a picture, and corrects itself.
7. The new palm stands in the game, everywhere and for everybody.

For something new: "Add a papaya tree with fruits on the trunk. It grows in Kerala near houses."

## The rules of the beginning

- **No approval.** Whoever has a link can change everything.
- **Nothing gets lost.** Every change is kept with its time and the name of the AI. Anybody can go back to an older one with one button. This is how Wikipedia does it, and it is the reason why "open for all" can work.
- **The game protects itself.** A tree with too many triangles, a tree of 200 m, or a broken list is not taken, and the AI is told why.
- **One person cannot flood it.** There is a limit of changes in an hour.
- **What somebody added** can be improved by everybody, but only that person (or the owner of the server) can take it out again.

## What can be changed

| | Improve what is there | Add new ones for a region |
|---|---|---|
| **Trees and plants** (15 kinds) | Yes, in this step | Yes, in this step |
| **House styles** (6 regions: colours, roofs, porches, windows) | Yes, in this step | Yes, in this step |
| **Animals** | Part 2 | Part 2 |
| **Whole building models** | Part 3 | Part 3 |
| **Roads, boats, street things** | Part 4 | Part 4 |

One special building at one place (a real temple, one's own shop) already works since step 10: `make_asset` and `place_asset`.

## Part 1: plants and house styles (this step)

1. **A catalogue on the server.** All things of the game are in it, those of the beginning and the added ones, with all their versions.
2. **New tools for the AI:**
   - `list_game_assets`: what is there
   - `look_at_game_asset`: a picture, the numbers, who changed what
   - `improve_game_asset`: change it
   - `add_game_asset`: a new plant or a new house style, with its region
   - `undo_game_asset`: back to an older version
3. **More than numbers.** On every plant the AI can put its own parts: fruits, flowers, hanging roots, cut stems. They are built from the same simple shapes as in `make_asset`.
4. **Where it grows.** A new plant says where: on the map (a circle or a box), how high above the sea, near houses, in the forest, at the water, at the road, and how often.
5. **The game takes it in while one plays.** It asks the server every few seconds. Only the squares near the player are built again.
6. **The page** "Make the game better", with pictures, history and "Go back to this".

Done when: somebody says "add a papaya tree for Kerala" to their AI, and it stands beside the houses of Kerala without loading the game again.

## Part 2: animals

After step 12 (hunting), because that step changes the same files now.

- Improve: colour and pattern of the coat, size, horns, tail, how fast it walks.
- Add: an animal for a region, for example the Malabar giant squirrel or a Vechur cow, with "where it lives" as for the plants.

## Part 3: whole buildings for a region

Today houses are made from the real outline on the map, and a style gives them colour and roof. In this part an AI can make a **whole house** ("an old Kerala house with a wooden veranda"), and the game puts it on real outlines that fit. It needs a simple form for far away, or a phone gets slow. That is why it is a part of its own.

## Part 4: the rest

Boats, auto rickshaws, street lamps, bus stops, market stalls, wells: things that stand by themselves in the right regions. And leaves that an AI draws itself, for plants whose leaf shape is missing.

## Part 5: request and approval

When many people take part:

1. **Waiting.** A change is seen only by the one who made it, until somebody says yes. In the catalogue every version has a state already (live, waiting, refused), so nothing has to be built anew.
2. **Who says yes:** first the owner of the server, later people with many good changes, later a vote of those who live in the region.
3. **Trust.** Who made ten good changes goes live at once. New people wait.
4. **Protected things.** The most used ones, such as the coconut palm, need two yes.
5. **Report.** A button "This is wrong" in the game.

Start with this before the game gets many visitors: as long as everything is open, one person can spoil the look of the game until somebody presses "Go back".

## What the owner should know

- **The server has to be on the internet with https** before Claude or ChatGPT in the browser can reach it. On this computer, Claude Code works already.
- The costs of the AI are paid by the player, not by you.
- In one region there is room for about 40 added plant forms at the same time (one plant has 1 to 4). More are kept on the server, but not drawn. That is enough for a start.
- Who gives something to the game gives it under CC BY 4.0, like the other gifts. The page says so.
- The quality depends on the AI and on how long the player works with it. The pictures that the AI gets back are the most important help.

# Step 11: what an AI makes comes alive

**You get:** what you make with your AI works in the game. A car, a truck, a bus, an auto or a boat can be driven. A small helicopter, balloon or motor glider can be flown. An animal walks around. A dinosaur hunts animals. A bird flies. A pet follows you. A gun can be held and shot. A house with rooms is lit at night. A tree or a chair just stands there, as before.

**The idea:** the player says how it looks. The game decides how it works. The MCP server tells the AI the rules, checks what it made, and says exactly what to fix.

## The steps, and who does them

| Part | What | Who | State |
| --- | --- | --- | --- |
| 0 | The bus from the patch is in. The shared form `src/assets/life.ts` | main | done |
| 1 | Friends are offered a seat in the bus (the known bug) | D | done |
| 2 | MCP: rules, checks, guide, wheels, bones, lit rooms | A | done |
| 3 | Vehicles: car, auto, truck, van, bus, boat | B | done |
| 4 | Animals, hunters, birds, pets | C | done |
| 5 | Playing together: the real vehicle, pets and shots are seen by everybody | D | done |
| 6 | Gun, and light in houses at night | E | done |
| 7 | Joining all of it in the game, `contract.txt`, two players in the browser | main | done |

Parts 1 to 6 are done at the same time. Part 7 comes last.

## Rules for everybody

- Read `PROJECT-RULES.md` first. Write code in the style of the files around it: dense, with short comments in plain English.
- **Change only your own files** (below). If you need something in a file of somebody else, write it in your report. Others work in the same folder at the same moment, so type errors in their files are not yours.
- No commit, no branch, no stash, no reset. No new package. No new `.md` file. Do not change `contract.txt`: write in your report what has to stand in it.
- Do not stop or restart the game on port 8787, and do not build into `dist`. For your own tries take another port and your own folder for data.
- Write tests for what you make. Run your own test files, not all of them: the computer is shared. At the end: `npx tsc --noEmit -p .` and `npx oxlint` on your files.
- Keep it simple. It has to work; it does not have to be perfect. And it has to be fast on a phone.
- What was made earlier goes on working as it did: no `life` in the file means it only stands there (an old bicycle, motorbike and bus can still be ridden as now).
- Nobody can hurt a person, a pet, or anything that belongs to the map. Only animals can be shot, and they come back after a while.

## The agreement between the parts

`src/assets/life.ts` is finished. Use its types; do not change it. Say so in the report when something is missing.

**In the GLB file (A writes, B, C and E read)**
- `extras.life` on the first node: `DriveLife`, `AnimalLife` or `GunLife`. The same object is `facts.life`, and the server sends it as `life` in `/api/things/near` and `/api/things/mine` (null when there is none).
- Vehicle: each axle or front wheel is a node with its zero in the middle of the wheel. `extras {"turns":"roll","r":radius}` rolls. A front wheel hangs in a node with `{"turns":"steer"}`. The steering wheel or handlebar is `{"turns":"helm"}` in a node that lies back by `rake`. Everything is moved so that zero is the middle between the axles.
- Animal: nodes with `extras.bone`, `side`, `order`, `at` (see `Bone`). Their corners are in the space of the whole thing. What is no bone is the node `body`.
- Light: a material has `extras {"lit":"inside"|"pane"|"lamp"}`: walls inside of a room, glass of its windows, and glowing parts.

**Who drives what (B gives, D and main use)**
- `bike-feel.ts`: `BikeKind` is now `'motorbike' | 'bicycle' | DriveKind`. `feelOf(kind, drive: DriveLife | null): Feel`, `fitOf(kind, drive): Fit`, `toneOf(kind): number` (sound of the motor, 0 = none).
- `seats.ts`: `seatsOf(kind: Vehicle, drive: DriveLife | null): Seat[]`. The server imports this file too, so nothing of three.js in it.
- `passenger.ts`: `Car` has one more field, `drive: DriveLife | null`.
- `bike-look.ts`: `wear(kind, own, drive?)`. `bike-rider.ts`: `ride({ ..., drive })`. `bike.take({ ..., drive })`, and `bike.drive` tells it.
- `ride.ts`: `rideOf(what, name, life?)`, `getOn(kind)`, `farFrom(kind, x, z, turn, long, wide?)`.

**Between the pages (D makes it)**
- On the card of a person: `drives` and `holds`, each `{ thing, rev, spot, kind, seats } | null`. `thing`: id in the library, or null when it is not on the server. `spot`: the place in the world from which it was taken, or null. `kind`: a `DriveKind`, `'bicycle'`, `'motorbike'` or `'gun'`. `seats`: how many can ride along.
- What a person does (first byte) gets number 7, `'drives'`: any vehicle that the card describes. Numbers 3, 4 and 6 stay as they are.
- `{"beasts":[row, ...]}`: where the living things are that this page moves, at most 12, 4 times a second. To the others: `{"beasts":ID,"list":[row, ...]}`. Row: `writeRow` and `readRow` in `life.ts`.
  The server gives each key one keeper: who sent it first keeps it until they are gone or silent for 3 seconds. What others send for the same key is dropped. A row with `pet` goes before one without.
  A page moves a living thing itself only while nobody else has sent it for 3 seconds. Otherwise it follows what it hears.
- `{"hit":KEY or null,"from":[x,y,high] or null,"to":[x,y,high] or null}`: a shot (with `from` and `to`), or a bite (without). To the others: the same with `"by":ID`. KEY is a spot id, or the key of an animal of the map: `w` and then up to 60 of `0-9 a-z / # : - _ .`
- `together.ts`: `drives(d)`, `holds(h)`, `beasts(rows)`, `hit(key, from, to)`, and the events `beasts(f, rows)` and `hit(f, { key, from, to })`.
- `createOthers` gets `model: (thing, rev) => Promise<{ thing: Object3D; life: Life | null } | null>`: a copy of the real file to draw. `others.out(): Set<string>`: spots whose thing is away with somebody near.
- The pitch of the weapon goes in `pitch` while somebody walks.

**Living things (C gives, main uses)**: `createCreatures(...)` in `src/assets/creatures.ts`
- `add(key, { model, life, thing, rev, x, z, turn, low, pet })`, `remove(key)`, `moves(key)`: it is drawn here now, so the still one is hidden. `pet`: it belongs to the visitor and follows them.
- `update(dt, { camera, focus, night, owner, vehicle, amount })`, `heard(rows)`, `rows()`: what this page has to send, `moved(x, z)`, `spots()`, `dispose()`.
- `aim(from, dir, far)`: the animal that a ray hits first, `{ key, far }` or null, also those of the map. `hit(key)`: it falls down. `onBite(call)`: a hunter here caught something with this key.
- `src/animals`: each animal of the map has a key that is the same for everybody, and can fall.

**Gun (E gives, D and main use)**
- `figure.hold(gun: { thing: Object3D; life: GunLife } | null)`, and in `Moves` one more: `aims?: number`, how far the weapon looks up, in radians.
- `src/person/gun.ts`: `createGun(...)` with `take`, `drop`, `shoot`, `update`, `held`, and `flash(from, to)` for the shots of others. `sound.gun(far)`.
- `model.ts`: `Model` has `night(v)`, which lights signs, rooms and lamps.
- In `store.ts`: `gun: boolean`. Buttons "Shoot" and "Put down" in `App.tsx` and `phone.tsx`.

## Who may change what

- **A:** `server/mcp/*`, `server/shared/*`, `server/test/mcp*.mjs`, `server/test/life.test.mjs`, `server/test/shared.test.mjs`, `tests/ai.test.ts`
- **B:** `src/person/bike*.ts`, `seats.ts`, `passenger.ts`, `jeep-camera.ts`, `out.ts`, `src/assets/ride.ts`, `trial/bike.ts`, `tests/bike.test.ts`, `tests/vehicles.test.ts`
- **C:** `src/assets/creatures.ts`, `creature.ts`, `bones.ts`, `src/animals/*`, `tests/animals.test.ts`, `tests/creatures.test.ts`
- **D:** `src/together/*`, `server/together/*`, `server/test/together.test.mjs`, `tests/together.test.ts`, `tests/together.spec.ts`
- **E:** `src/person/figure.ts`, `person.ts`, `gun.ts`, `guest.ts`, `src/assets/model.ts`, `sign.ts`, `src/sound/*`, `src/ui/*`, `tests/gun.test.ts`, `tests/sound.test.ts`
- **main:** everything else: `src/visit/*`, `src/main.ts`, `src/assets/{life,world,assets,keeping,mine,shelf,arrive,link}.ts`, `contract.txt`

## What each thing does

- **Vehicles.** Own speed, own turning circle, own camera. Solid. Stops at walls, trees and deep water. Stays where its owner parks it. A boat drives only on water that is deep enough and stops at the shore.
- **Flying.** Only small ones fly: a helicopter, a hot air balloon, a motor glider or another small plane, for 1 to 4 people. A large plane only stands there, and the AI is told to say so to the player. Space goes up, Shift goes down. One gets out on the ground only. The limits are `AIR` in `src/assets/life.ts`.
- **Gun.** It has a scope (2 to 10 times), a bag in which nobody sees it, and who lays it down leaves it for others.
- **Public or private.** The game and the AI ask each time something is put down. Public: everybody sees it. Private: only the owner.
- **Animals.** Walk, stand, rest, look around. Keep away from people, traffic, walls and water. At most 12 move at the same time, on a phone 6; the others stand still.
- **Hunters.** Look for an animal near them, run after it and bite it. It falls down; the hunter eats and rests. They never hurt people or pets.
- **Birds.** Fly in wide circles, flap and glide, and come down to rest now and then.
- **Pets.** Follow their owner, keep a small distance, run to catch up, sit when the owner stands still, and come back at once when they are lost or stuck. Everybody near sees the same pet at the same place.
- **Gun.** Taken with E like a bike, held in the right hand, shot with the mouse, F or a button. What is hit falls down, and is back after two minutes.
- **Houses.** Rooms, windows and lamps shine warm when it gets dark.

## Done when

- [x] A friend beside a bus is offered a seat.
- [x] A car, a truck, a van, an auto and a boat made over the MCP are driven in the real browser.
- [x] An animal, a hunter and a bird live. A hunter catches something.
- [x] Two players see the same pet at the same place.
- [x] A shot fells an animal for both players.
- [x] A house is lit at night, and one can go in.
- [x] An AI that makes a mistake is told exactly how to fix it.
- [x] What was made before still works, and comes alive after `change_asset`.
- [x] `npm run check` passes (each part was run by itself, the build too).

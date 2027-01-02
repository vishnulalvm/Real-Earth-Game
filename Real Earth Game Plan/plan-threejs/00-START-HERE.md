# Real Earth in three.js: the plan

A quiet, real world in the browser, made with three.js. It opens with the Earth, turning slowly in space. You tap the location button, the Earth turns to where you are, and you fly down. The land of that place is made in front of your eyes. Then you stand on a real road there, and you can walk.

It should feel like Google Earth that you can walk in, not like a game: few buttons, no noise, and small, soft movements everywhere. Only the land around the person exists, and it is removed again behind them. The weather is the real weather of that place.

There is a jeep, only when you ask for it. And you can put your own things into the world, such as a photo of your bike.

This is the plan we build. The version in Blood is paused. Its plan is in `docs/plan` beside this folder. Both plans describe the same world. What differs, and why, is at the end of this page.

## The visit, from start to end

1. **The Earth.** Stars, a turning Earth with clouds, day and night where they really are. One round location button, and little else.
2. **Your place.** You tap the button, and the browser asks if it may know your location. If you say no, tap any place on the Earth instead.
3. **The flight.** The Earth turns to your place, a blue dot appears there, and you go down through the clouds.
4. **The making.** Lines of light measure the ground. Hills rise, the picture of the land spreads over them, water fills, roads draw themselves, houses grow, and then trees. It shows what is really being loaded, so it is a true picture of the work and not a film.
5. **The road.** The camera comes down behind a person on the nearest road. You walk.
6. **The way.** New land comes softly out of the haze ahead, and old land goes away behind you.

## The main idea: a world that improves itself

1. You land somewhere. The server makes the land there from free public data, and **stores** it. It looks simple at first.
2. Next time, you or anybody else gets the stored land at once.
3. Somebody from that region gives better data: heights, a drone picture, houses and fields, or the readings of a weather station.
4. The gift is checked. Then the quality of those squares goes up, and only those squares are made again.
5. The more people give, from the more regions, the more real the world gets.

The server for all of this is **already built and works**. It comes from the Blood version, and step 1 copies it. So the three.js version only has to draw.

## How to use this folder

1. The project lives in the folder `/Users/anonymous/development/Real Earth Game`. The documentation stays by itself in `Real Earth Game Plan` inside of it.
2. Open `Real Earth Game` in VS Code and start a new Claude Code chat.
3. Open `step-01-…md`, copy the whole prompt from the grey box, and paste it in the chat.
4. When Claude says it is done, do the short list under "Check it yourself".
5. If all is good, tick the step below. Start a **new chat** for the next step.

Steps 1 and 4 have two prompts, A and B. Use a new chat for each.

Do the steps in this order. Each one needs the one before it.

`PROJECT-RULES.md` is not a step. Every prompt tells Claude to read it first. `contract.txt` says what the server and the browser promise each other.

## The steps

- [x] **Step 1A.** The project, the server, and the first piece of real land
- [x] **Step 1B.** The home page: the Earth
- [x] **Step 2.** A person who walks on the land
- [x] **Step 3.** Endless land that loads while you move
- [x] **Step 4A.** Real roads, buildings and water
- [x] **Step 4B.** From the Earth down to your own road: location, flight, and the making of the land
- [x] **Step 5.** Plants, trees and good ground close to the person. A few animals and birds that belong to the region
- [ ] **Stop and look.** Is it good to be in this world? Go on, change the idea, or stop
- [x] **Step 6.** A jeep to drive
- [x] **Step 7.** Real sun, sky and weather. Snow lies and falls where the real weather says so
- [x] **Step 8.** For those who want a goal: the farm. Built, and taken out again on 31 December 2026 by the wish of the owner. It is still in git, in commit 284421a
- [x] **Step 9.** Places, settings, sound, saving, and giving data
- [ ] **Step 10.** Phones, speed and getting ready to publish
- [x] **Step 11.** What an AI makes comes alive: it can be driven, flown, held, or walks around by itself
- [x] **Step 12.** Real hunting: where the shot hits counts, animals run and fight back, slow motion, and a collection in "My profile"
- [x] **Step 13.** Make the game better, together: everybody improves the plants and houses of the game with their own AI, and adds those of their region. Part 1 of 5 is built: plants and house styles

Steps 1 to 9 were built on 31 December 2026. Of step 10, parts 1 and 2 (phones and speed) were built on 1 January 2027 and tried on one real Android phone, a moto g85: only sideways, a joystick, a name before the first flight, 30 steady pictures a second. An iPhone, a phone with little memory and a real voice were not tried. Part 3, getting ready to publish, is open, and nothing is published.

Besides the steps, built on 1 January 2027 by the wish of the owner: a better body with clothes, signs and a natural walk; avatars; things, shops with an inside and billboards that stand at a real place for good and that everybody sees; and 15 tools with which one's own AI makes all of that and improves the land. The forms are in `contract.txt` under AI, THINGS IN THE WORLD, SHOPS AND BILLBOARDS and AVATARS. Ordering and paying in the game is only an idea so far: `../FUTURE-SHOPS-AND-ORDERS.md`.

Built on 2 January 2027 by the wish of the owner: steps 11 and 12. Hunting was tried in the browser of a computer and in a window as small as a phone, not yet on a real phone. Two people see the same wound and the same fall, but an animal of the map can stand at another spot for each of them. Part 1 of step 13 was built on the same day. It was tried with a test program in place of an AI, not yet with a real one.

To open the page, double-click `Start Real Earth.command` in the project folder. Your own check lists at the end of each step are still open: only you can tick them.

## What is there already, and what we write

| Part | There already | We write |
| --- | --- | --- |
| Making, storing and serving the land | The server and its baker | One more address, for land far away |
| Roads, houses, water as clean shapes | In every stored square | Drawing them |
| Gifts from users, checks, quality | The server and its page `/give` | The way to it from inside the world |
| Weather now, and past seasons | The server | The sky, rain and wind |
| Drawing, light, shadows | three.js | Our look |
| Walking, bumping, driving | Rapier | How it feels |
| Sky, rice, palms, tea | Our older 3D simulation, in three.js too | Copy it and fit it in |
| The Earth, the flight, the making | | All of it |
| Small movements, sounds | | All of it |

## When something is not right

Copy one of these into the same chat:

- *"This is not right: [what you see]. Here is a screenshot. Find the cause first, tell me what it is, then fix it."*
- *"It is slow on my computer. When I press F3, I see: [write the numbers here]. Measure what takes the time, then fix the biggest cause."*
- *"This feels like a game, not like Google Earth: [what you see]. Read 'How it looks and moves' in PROJECT-RULES.md, and make it quieter."*
- *"Go back to how it was before this step."* (Every step is saved in git, so this is possible.)

## What is decided, and what you can change

| Question | In this plan | To change it |
| --- | --- | --- |
| Where does it start? | At your own location, or at any place you tap on the Earth | Without a location it offers Palakkad. That place is in one settings file |
| Game or quiet world? | A quiet world, without a farm | Only step 8 is about a goal. Bring the farm back from git, or write another goal there, and the rest stays |
| How does the Earth look? | Real pictures from NASA, drawn live in 3D | Change it in step 1B |
| How long is the way down? | About 12 seconds the first time, shorter when the land is stored. A tap skips it | One settings file, step 4B |
| Computer or phone first? | Computer. Phones come in step 10 | Better not, phones make every step harder |
| Free or paid data? | Free public services. Google can be switched on later, only for looking, never stored | Give a Google key in the server's `.env` |
| A sharper picture on the ground? | A setting, off at first: live pictures of Mapbox, never stored. 750,000 pictures a month are free | Take `MAPBOX_TOKEN` out of the `.env`, and the setting is gone |
| Under which licence do users give data? | Maps: ODbL, like OpenStreetMap. Heights, pictures, weather: CC BY 4.0 | Decide before the first stranger gives data |
| Will it be sold? | Not decided | Decide before step 10. It changes which weather plan and satellite picture are allowed |

## What we measured

On this Mac, 31 December 2026, with a copy of the server and an empty store. "Ready" is the time until the 9 squares around a new place are made, which is all one needs to land and walk. Once they are stored, the same 9 squares come in 0.02 to 0.17 seconds.

| Place | Ready | To load | Roads | Houses |
| --- | --- | --- | --- | --- |
| Kochi | 3.8 s | 0.8 MB | 919 | 7,502 |
| Paris | 3.1 s | 1.8 MB | 7,781 | 9,665 |
| Nairobi | 2.3 s | 1.7 MB | 3,438 | 7,705 |
| Tromsø, Norway | 1.8 s | 0.7 MB | 1,256 | 1,174 |
| Sahara | 2.5 s | 0.6 MB | 3 | 0 |
| Middle of the Atlantic | 1.7 s | 0.02 MB | 0 | 0 |

So landing at your own location works almost anywhere, and most of the waiting is over before the flight ends. In places where nobody has drawn the open map, houses are missing. The world has to look good without them too.

The 101 tests of the server from the Blood project pass here too, and 3 new ones for the land far away.

## What we know about the map around Palakkad

Counted on 31 December 2026, for squares of 2.4 × 2.4 km. The finished reader in the server found more houses than this first count: about 7,025 in the town and 1,486 in the village.

| Place | Buildings | Roads and paths |
| --- | --- | --- |
| Palakkad town | 3,296 | 107 km |
| Village east of Palakkad | 1,559 | 35 km |
| Munnar town | 245 | 60 km |
| Rice fields near Alathur | 43 | 31 km |

## Where this plan differs from the Blood plan

The world, the data, the server, the rules and the steps are the same. These are not:

| What | Blood | three.js | Why |
| --- | --- | --- | --- |
| Home page | The live world behind a menu | The Earth, your location, the flight, the making | Decided on 31 December 2026, after the Blood version was paused |
| Feeling | A game with a farm | A quiet world | The same |
| Choosing a place | A flat map | The Earth itself | It is there already, so a second map is not needed |
| Land far away | Whole squares, drawn coarser | Small tiles made for it | 441 whole squares would be about 40 MB in Kochi and 90 MB in Paris |
| Near land | Drawn square by square | Cut into blocks of 300 m | What is behind the camera is not drawn at all |
| Zero point moves after | 8 km | 2 km | Rapier is more exact near zero, and moving costs little |
| Browser | Needs WebGPU for its best | WebGL2, which nearly every browser and phone has | three.js runs well on it |

## For later, not in this plan

Playing together is there since 1 January 2027: whoever lands sees everybody who is near, and with the microphone button on, what one says stands in a small chat bubble over the head, with the name in it. Who stands beside somebody in a jeep or on a bike can ride along: four people in the jeep, two on a motorbike or a bicycle. Only the driver drives. A link brings friends to the same place, up to eight (menu, "People near you"). For people on other computers the page has to be online first, see step 10. Not there yet: seeing each other's own photos, and a way to hide or report somebody.

Traffic and people. The Google look, for which the server has a switch that is off (Google does not offer its 3D cities for India). More crops and more regions.

# Step 8: for those who want a goal, the farm

**Taken out on 31 December 2026 by the wish of the owner.** It was built and is in git, in commit 284421a. This file stays as the design, in case a goal is wanted again.

**You get:** a goal for those who want one. You grow rice for one season in the real weather, and bring the harvest to the market.

Everybody else never sees it: it is one line in the menu, "Grow rice in Palakkad". The world stays the quiet world that it is. If you want no farm, leave this step out and go on with step 9. If you want another goal, change this file and keep the rest.

## The idea

- You get a small rice field near Palakkad, and little money.
- A season has 120 days. One day takes about one minute, so a season takes about two hours. You can skip the nights.
- The rain, wind and heat are the **real ones of a past year** at this place. You do not know what comes. A board shows a forecast for two days, and it can be wrong, as in real life.
- You decide: when to sow, when to open the water gate, when to weed, when to harvest. If you harvest wet rice, you lose money. If you wait, a storm can flatten it.
- At the end you load the sacks on the jeep and drive to the market in town. Rain on open sacks costs money too, so the weather also matters on the road.
- Then you see how you did, and you want to do better next time.

## The prompt

````text
Read PROJECT-RULES.md, 00-START-HERE.md and step-08-farm-game.md in the folder "Real Earth Game Plan/plan-threejs". This is step 8: the farm. Read "The idea" in that file, it is the design.

FIRST
Write the rules as a short list and show me: what the visitor does, what makes the harvest better or worse, and how they earn or lose money. Wait for my yes before you build. This is the only question you should stop for.

BUILD
- src/farm/season.ts: the rules as pure logic, without pictures. The same choices with the same weather always give the same result.
    The field: growth 0 to 1, water in mm, health, weeds, dry or wet at harvest.
    Each hour: rain and the water gate add water, heat and the ground take it away. Too much or too little water for days costs health. Strong wind flattens ripe rice.
    All numbers are in one file, with a note: "Values for a game, not advice for farmers. Ask a farming expert to look at them."
- Weather of a season: /api/season?lat=&lon=&year= of our server, which is there already: 2,880 hours from 1 June to 28 September, kept in a file. For 2025 it is 120 days without gaps, about 1,110 mm of rain.
- The forecast board mixes the real next two days with a fixed random error. It is right most of the time.
- It starts from the menu, with the flight to Palakkad from step 4. "Leave the farm" brings back the quiet world with the live weather and the real time.
- The field: find a flat piece of farmland near the start, about 40 x 50 m, not on a road, house or water. The plants on it show the real state: bare earth, water, seedlings, green, golden, flat after a storm.
- Work with E at the right place: prepare, sow, water gate, weed, harvest, dry on the yard, load, sell. Each takes a few seconds and has a simple movement. No long menus.
- The market is at a real road in Palakkad town. The way there is a thin blue line on the map.
- One small panel in the same quiet look as everything else: day, money, water in the field, health, and the forecast. Everything else is seen in the world itself. No points, no stars, no trumpets.
- The first season explains itself in short hints in the hint line, one at a time. No long text to read.
- At the end: sacks, money, the best day, the worst day, and what would have helped most.
- It saves by itself at the start of each day. A closed page costs at most one day.

DONE WHEN
- Tests play whole seasons without pictures: a careful player earns well, a player who does nothing earns little but can start again, and no choice gives endless money.
- Tests with many random kinds of weather and choices: water, health and growth stay in their limits, and money never appears from nothing. Use a fixed seed, so that a failure can be repeated.
- A test plays five different years. Good play is good in all of them, and the years feel different. Tell me the results in a table.
- A Playwright test plays a short season of 5 days from sowing to selling.
- Closing and opening the page goes on at the same day.
- A test: somebody who never opens the farm loads nothing of it. It is a file of its own.
- "npm run check" passes.
````

## Check it yourself

- [ ] Play one whole season without asking Claude anything. Was there a moment you did not know what to do? Write it down.
- [ ] Let five people from outside play. Do they start a second season on their own? That is the real test.
- [ ] Ask somebody who grows rice whether it feels right.

If people do not want to play again, repeat this step before you go on, or leave the farm out. Phones, sound and menus will not save it.

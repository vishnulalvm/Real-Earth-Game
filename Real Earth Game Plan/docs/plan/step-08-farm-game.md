# Step 8: the game, your farm

**You get:** a goal. You grow rice for one season in the real weather, and bring the harvest to the market.

This step makes it a game. If you want another game than a farm, change this file and keep the rest.

## The idea

- You get a small rice field near the start, and little money.
- A season has 120 days. One day in the game takes about one minute, so a season takes about two hours. You can skip the nights.
- The rain, wind and heat are the **real ones of a past year** at this place. You do not know what comes. A board shows a forecast for two days, and it can be wrong, as in real life.
- You decide: when to sow, when to open the water gate, when to weed, when to harvest. If you harvest wet rice, you lose money. If you wait, a storm can flatten it.
- At the end you load the sacks on the jeep and drive to the market in town. Rain on open sacks costs money too, so the weather also matters on the road.
- Then you see how you did, and you want to do better next time.

## The prompt

````text
Read CLAUDE.md, docs/plan/00-START-HERE.md and docs/plan/step-08-farm-game.md. This is step 8: the game itself. Read "The idea" in that file, it is the design.

FIRST
Write the rules as a short list and show me: what the player does, what makes the harvest better or worse, and how they earn or lose money. Wait for my yes before you build. This is the only question you should stop for.

BUILD
- farm/season.blood: the rules as pure logic, without pictures. The same choices with the same weather always give the same result.
    The field: growth 0 to 1, water in mm, health, weeds, dry or wet at harvest.
    Each hour: rain and the water gate add water, heat and the ground take it away. Too much or too little water for days costs health. Strong wind flattens ripe rice.
    All numbers are in one file, with a note: "Values for a game, not advice for farmers. Ask a farming expert to look at them."
- Weather of a season: the server gets a new address, /api/season?lat=&lon=&year=, with hourly values from the archive of Open-Meteo for 1 June to 28 September. The server keeps the answer in a file, because the past does not change. We tried it for 2025: 120 days without gaps, about 1,110 mm of rain.
- The forecast board mixes the real next two days with a fixed random error. It is right most of the time.
- Two ways to play, chosen at the start: "Season" with the weather of a past year and quick days, and "Free" with the live weather of now and real time, without a goal.
- The field: find a flat piece of farmland near the start, about 40 x 50 m, not on a road, house or water. The plants on it show the real state: bare earth, water, seedlings, green, golden, flat after a storm.
- Work with E at the right place: prepare, sow, water gate, weed, harvest, dry on the yard, load, sell. Each takes a few seconds and has a simple movement. No long menus.
- The market is at a real road in Palakkad town. The way there is shown on the map.
- A small panel: day, money, water in the field, health, and the forecast. Everything else is seen in the world itself.
- The first season explains itself in short hints, one at a time. No long text to read.
- At the end: sacks, money, the best day, the worst day, and what would have helped most.
- It saves by itself at the start of each day. A closed page costs at most one day.
- Tell Bones' playtester where the goals are, so that it can play the season by itself.

DONE WHEN
- Tests play whole seasons without pictures: a careful player earns well, a player who does nothing earns little but can start again, and no choice gives endless money.
- Use Blood's random tests ("blood guide testing") for the rules: with any weather and any choices, water, health and growth stay in their limits, and money never appears from nothing.
- A test plays five different years. Good play is good in all of them, and the years feel different. Tell me the results in a table.
- A test in Chrome plays a short season of 5 days from sowing to selling.
- Closing and opening the page goes on at the same day.
- "bones check", "bones test" and "bones playtest" pass.
````

## Check it yourself

- [ ] Play one whole season without asking Claude anything. Was there a moment you did not know what to do? Write it down.
- [ ] Let five people from outside play. Do they start a second season on their own? That is the real test.
- [ ] Ask somebody who grows rice whether it feels right.

If people do not want to play again, repeat this step before you go on. Phones, sound and menus will not save a game that is not fun.

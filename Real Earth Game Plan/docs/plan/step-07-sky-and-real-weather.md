# Step 7: real sun, sky and weather

**You get:** when it rains in Palakkad, it rains in the game. The sun stands where it really stands.

Bones already has the sun for any date and place, clouds, rain, mist and lightning. This step connects them with the real weather.

## The prompt

````text
Read CLAUDE.md and docs/plan/00-START-HERE.md. This is step 7: sun, sky and the real weather.

FIRST
1. Read engine/sky/README.md in Bones: sky.Heavens.at, sky.Weather, draw_rain, the boxes where no rain falls (dry), and engine/water for wet weather. Note that Heavens.at takes universal time, not Indian time.
2. Read these files of our older project for the numbers that already looked right:
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/air.ts          (sky, clouds, stars, streaks for rain and wind)
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/conditions.ts   (where the sun stands, words for the weather)
   /Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/scene.ts        (the function "weather": light, mist, wet ground, cloud shadows)

BUILD
- air/: sun, moon light, stars, clouds, rain, mist, wind, wet and dry ground, all with Bones' sky. Everything comes from ONE value with the weather: temperature, humidity, rain (mm in an hour), wind (km/h), direction the wind comes from, clouds (0 to 1). One function turns it into sky.Weather, and it has tests. Changes go slowly, never in one jump.
- Rain does not fall inside houses and not through the roof of the jeep. In rain the road shines, puddles grow, and the jeep has less grip. Drops make rings on water.
- Wind moves the plants, the rain and the clouds in the same direction.
- At night: windows are lit, the jeep has working lights, and it is never so dark that you cannot play.
- data/weather.blood reads the weather from our own small server, never straight from Open-Meteo.
- server/: a small Node server without a framework, with one address: /api/weather?lat=&lon=
    It is in Node and not in Blood on purpose: it talks to the internet, and Blood's makers say that their encrypted connections are not checked yet.
    It rounds the place to 0.1 degree and keeps an answer for 15 minutes, so that many players at one place cost one call.
    It uses the free address of Open-Meteo. If a key is set in the server's .env file, it uses customer-api.open-meteo.com. The key never reaches the browser.
    It checks its input, and it refuses more than 60 requests a minute from one visitor.
    It also serves the game itself, so that the page and the weather have the same address. One command starts it all.
- The free Open-Meteo is only for non-commercial use. Write this in the server's settings file, and show the credit with a link in the game.
- If there is no weather: a friendly sunny day, and a small note "Weather not available". Try again every 5 minutes.
- When the player drives far, the weather of the next place comes in slowly.
- Press T for a test panel (only while developing): set the hour and every value of the weather by hand, with buttons for clear, rain, storm, mist and night.

DONE WHEN
- Tests: the sun in Palakkad on 31 December 2026 rises at about 06:42 and stands highest at about 12:27, Indian time.
- Tests of the server: two requests for one place make one call, wrong input is refused, a failure of Open-Meteo gives a clear answer.
- "interval" from the weather answer is used to turn the rain into mm in an hour. There is a test for it.
- Pictures from Chrome of clear day, storm, mist, sunset and night, on foot and in the jeep. Look at them.
- 60 frames a second in the strongest rain. If not, draw fewer drops and coarser clouds.
- "bones check", "bones test" and "bones playtest" pass, and the tests of the server.
````

## Check it yourself

- [ ] Look out of a window or ask somebody in Palakkad: is it the same weather?
- [ ] Press T and try the storm at night in the jeep.
- [ ] Does it still run well in heavy rain?

# Step 7: real sun, sky and weather

**You get:** when it rains at the place, it rains around you. The sun stands where it really stands.

## The prompt

````text
Read PROJECT-RULES.md and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 7: sun, sky and the real weather.

The server gives the weather already: /api/weather?lat=&lon= in contract.txt. It keeps answers, blends in the weather stations of users nearby, and has its own tests. So here we only draw. Do not write it again.

FIRST
Our older project has nearly all of the sky. Read and copy what fits:
/Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/air.ts          (sky, clouds, stars, streaks for rain and wind)
/Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/conditions.ts   (where the sun stands, words for the weather)
/Users/anonymous/development/Revin Portal/Revin Dashboard/src/simulation/scene.ts        (the function "weather": light, mist, wet ground, cloud shadows)

BUILD
- src/sky/: sun, moon light, stars, clouds, rain, mist, wind, wet and dry ground. Everything comes from ONE object with the weather: temperature, humidity, rain (mm in an hour), wind (km/h), direction the wind comes from, clouds (0 to 1). Changes go slowly, never in one jump.
- Rain does not fall inside houses and not through the roof of the jeep. In rain the road shines, puddles grow, and the jeep has less grip. Drops make rings on water.
- Wind moves the plants, the rain and the clouds in the same direction.
- At night: windows are lit, some lamps stand along town roads, the jeep has working lights, and it is never so dark that you cannot walk.
- src/data/weather.ts asks our server for the middle of the square, never for the exact place of the person. It asks again every 15 minutes, and when the person is in another region.
- The Earth on the home page has the same sun already. During the flight the light goes over from the one to the other without a jump. The last part of the making (step 4) becomes: clouds draw in, light and rain of this moment come. The text: "28 degrees, light rain".
- The weather shows in the menu button as a tiny symbol with the temperature. Its rain falls, its sun turns slowly. A tap opens a small panel: temperature, wind, rain, humidity, and how old the reading is.
- The free Open-Meteo is only for non-commercial use. This is in the server's settings file already. Show its credit with a link.
- If there is no weather: a friendly sunny day, and in the panel "Weather not available". Try again every 5 minutes.
- When the person drives far, the weather of the next place comes in slowly.
- Press T for a test panel (only while developing): set the hour and every value of the weather by hand, with buttons for clear, rain, storm, mist and night.

DONE WHEN
- Tests: the sun in Palakkad on 31 December 2026 rises at about 06:42 and stands highest at about 12:27, Indian time. The Earth on the home page and the sky on the ground use the same calculation.
- The tests of the server for the weather still pass.
- Screenshots of clear day, storm, mist, sunset and night, on foot and in the jeep, and of the landing at night in rain. Look at them.
- 60 frames a second in the strongest rain. If not, draw fewer drops.
- "npm run check" passes.
````

## Check it yourself

- [ ] Look out of a window, then tap your location: is it the same weather?
- [ ] Fly to a country where it is night now.
- [ ] Press T and try the storm at night in the jeep.
- [ ] Does it still run well in heavy rain?

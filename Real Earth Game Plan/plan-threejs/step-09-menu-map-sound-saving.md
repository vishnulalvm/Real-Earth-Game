# Step 9: places, settings, sound, saving, and giving data

**You get:** it feels finished: your own places, sounds, settings, and a way for people to make their region better.

The home page with the Earth is there since steps 1 and 4. This step adds what stands around it, and keeps it quiet.

## The prompt

````text
Read PROJECT-RULES.md, above all "How it looks and moves", and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 9: everything around the world.

BUILD
- The home page stays the Earth with its few round buttons. No list of large buttons, no title page. If somebody was here before, a small line at the top says "Go on in Kochi?" and fades after 8 seconds.
- The menu: one small panel that grows out of its button. Places, Back to the Earth, Take the jeep, Get off the bike (only while riding), My assets, Make this place better, Settings, Credits. Nothing else.
- Places: the ones the visitor saved, each with a small picture, and ten good places in the world that you have tried yourself: Palakkad, Munnar, Varkala, and seven others. They are also small dots on the Earth. Coming near one shows its name. Latitude and longitude can be typed in too. No address search, because we have not checked the terms of such a service.
- Esc closes what is open, and then opens the menu. While the menu is open, the world goes on softly behind it. Only the farm stands still.
- Make this place better: shows how real the land here is, as a short sentence and four thin bars (heights, picture, map, weather), who gave data here, and what would help most. All of this comes from /api/quality. A button opens our page /give at the middle of this square. On the Earth, regions that people made better glow very softly (/api/quality/area).
- When somebody's gift was accepted while they are here, their squares melt to the better ones (step 3), and the hint line says: "This place just got better."
- Sound: steps on different ground, jeep, rain, wind in the trees, thunder, birds in the morning, insects at night, work on the farm. At the Earth only a deep, very quiet tone, and a soft rush of air while falling. During the making small quiet sounds: a tick for the lines, a low rise for the hills. Make them in code with Web Audio. Sound starts only after the first tap, since browsers demand it. You cannot hear them, so give me a page where I can play each one and say what is wrong. If you think a recorded sound is much better, ask me first, and only with a CC0 licence.
- Settings: picture quality (low, medium, high, automatic), how far one can see, sound, mouse speed, keys, larger text, less movement. They are kept.
- Saving, in the browser only (IndexedDB): places, settings, and three farms with day, money and a small picture. The saved data has a version number, so that later versions can still read it. A broken save gives a clear message and never a white page. "Forget everything" deletes it all.
- All words are in one file for each language. English now, Malayalam prepared. Show me a picture with ten Malayalam words, so that I can check the letters.
- Credits: everything from /api/world, the names of those who gave data here (section SRC of the squares), NASA for the Earth, and the licences of the packages we use, with links that work.
- Menus work with keyboard and mouse, can be read by a screen reader, and follow the system setting for less movement.

SMALL MOVEMENTS
Go through the table "How it looks and moves" in PROJECT-RULES.md line by line. Which are there, which are missing, which are too much? Build what is missing. Then take a row of pictures of each, and correct what is hard or jumps.

DONE WHEN
- A Playwright test does the whole way: Earth, location, walk, save the place, close, open, go on.
- A test opens a save from an older version, and a broken one.
- A test: a gift is given on /give, accepted, and the land changes while somebody stands there.
- You tried the ten places, among them a coast, a desert, a city and high mountains. Tell me which ones look poor and why.
- Nothing is cut off at 1280 x 720 and at 1920 x 1080.
- "npm run check" passes.
````

## Check it yourself

- [ ] Give the laptop to somebody and say nothing. Do they find their way to their own home?
- [ ] Listen to every sound. Claude can't hear them.
- [ ] Count the things you see on the screen while you walk. Can one of them go?
- [ ] Save a place, close the page, and open it again.

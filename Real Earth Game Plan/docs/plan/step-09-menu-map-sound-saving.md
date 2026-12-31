# Step 9: start menu, map, sound and saving

**You get:** it feels like a finished game: a start page, a map to choose a place, sounds, settings and saved games.

## The prompt

````text
Read CLAUDE.md and docs/plan/00-START-HERE.md. This is step 9: everything around the game.

FIRST
Read engine/ui/README.md, engine/mixer/README.md and "bones guide" about saving. Bones has ready screens for pause and settings. Use them, and change their looks to fit our game.

BUILD
- Start page: the live world moves slowly in the background. Buttons: Go on, New season, Explore, Settings, Credits. "Go on" is only there when a game is saved.
- Explore: choose any place on Earth. A flat map, drawn by our own game from the satellite picture tiles we already use, with moving and zooming, and names of large places from the open map. A click on it, or typed latitude and longitude, or a short list of good places: Palakkad, Munnar, Varkala, and seven others in the world that you have tried yourself and that look good. No address search, because we have not checked the terms of such a service.
- Jumping to a place: a short flight down from above while the land loads, so that nobody waits at an empty screen.
- Esc opens a pause menu. Time stands still there.
- Sound: steps on different ground, jeep, rain, wind, thunder, birds in the morning, insects at night, work on the farm. Make them with Bones' mixer, from recipes. You cannot hear them, so look at them with its tools, and give me a page where I can play each one and say what is wrong. If you think a recorded sound is much better, ask me first, and only with a CC0 licence.
- Settings: picture quality (low, medium, high, automatic), how far one can see, sound, mouse speed, keys, larger text, less movement. They are kept.
- Saving: three places to save, with day, money and the name of the place. Find out how much Bones can keep in the browser and stay far below it, so no pictures in the saves. The saved data has a version number, so that later versions of the game can still read it. A broken save gives a clear message and never a white page.
- All words of the game are in one file for each language. English now, Malayalam prepared. Bones can draw Malayalam only after "speak" (see "Every language" in its ui README). Show me a picture with ten Malayalam words, so that I can check the letters.
- Credits: everything from CLAUDE.md, with links that work, and the licences of Blood, Bones and all packages we use.
- Menus work with keyboard and mouse, can be read by a screen reader, and follow the system setting for less movement.

DONE WHEN
- A test in Chrome does the whole way: start page, new season, save, close, open, go on.
- A test opens a save from an older version, and a broken one.
- You tried ten places in different countries, among them a coast, a desert, a city and high mountains. Tell me which ones look poor and why.
- Nothing on the start page or in the menus is cut off at 1280 x 720 and at 1920 x 1080.
- "bones check", "bones test" and "bones playtest" pass.
````

## Check it yourself

- [ ] Give the laptop to somebody and say nothing. Do they find their way?
- [ ] Listen to every sound. Claude can't hear them.
- [ ] Jump to your own home. How does it look?
- [ ] Close the page in the middle of a season and open it again.

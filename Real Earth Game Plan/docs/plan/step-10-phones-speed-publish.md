# Step 10: phones, speed and getting ready to publish

**You get:** it runs on phones, and you have a clear list of what is missing before others may play it. This step does **not** put it online.

## Before you start

Decide this first: will the game be sold, show adverts, or promote your business? Write your answer into the prompt where it says [MY ANSWER].

## The prompt

````text
Read CLAUDE.md and docs/plan/00-START-HERE.md. This is step 10: phones, speed, and getting ready to publish.
Will the game be sold, show adverts or promote a business? [MY ANSWER]

PART 1: PHONES AND OTHER BROWSERS
- Read "bones guide phones" first. The graphics card of a phone is the first limit, not the processor.
- Touch: a stick on the left to walk and steer, the right side to look, large buttons for jump, get in, work and brake. They are at least 48 px large and keep away from the edges of the screen.
- It works upright and sideways. The panels do not cover the player.
- Low quality for phones: fewer squares, fewer plants, simple shadows, smaller pictures, 30 frames a second if 60 are too many. The game measures itself in the first seconds and chooses. A phone with little memory never shows a white page. It goes to a lower quality instead.
- When the browser takes the graphics away, the game saves, and comes back by itself.
- When the page is in the background, it uses almost no battery.
- Try Safari and Firefox on this Mac too. Bones says their first start is slow, because they prepare the graphics programs one by one. Measure it, and show a loading picture that moves.
- A browser without WebGPU gets a clear message. Tell me whether Bones' older way (WebGL2) is good enough for our game.
- Tell me how to open it on my phone in the same Wi-Fi. Phones may refuse WebGPU without https, so check this first.

PART 2: SPEED
- Measure first, with a fixed drive of 60 seconds through Palakkad town in rain, in Chrome. Write down: frames a second, longest frame, memory, megabytes loaded, seconds until one can walk.
- Fix the three largest causes. Measure again and show me both in a table.
- The first load is at most 8 MB before one can walk. If this is not possible, tell me why.

PART 3: NEW VERSIONS
- Which versions of Blood and Bones are there now? List what they fixed that matters for us, above all mistakes in memory safety, and what we would have to change. Do not update. Recommend yes or no.

PART 4: READY TO PUBLISH
Check and report, but do not publish, buy or sign up for anything:
- Licences: read the terms of every data source and package again on their pages, for my answer above, also those of Blood and Bones. The question with EOX: its page about the 2016 picture says CC BY 4.0, but its general licence page does not mention 2016. Write me a short email to EOX that asks this. I will send it myself.
- Open-Meteo: which plan do we need, by our number of calls?
- OpenStreetMap data is under the ODbL. List what we show and what we pass on, so that a lawyer can answer quickly.
- What happens with 100, 1,000 and 10,000 players a day: how many requests go to each free service? The browser does not keep our tiles, so every visit asks again. Would it help if our own server kept them, and do the terms allow it? From when on should we run our own copy of the map, and what would we need for it?
- Security: input of the server, limits, keys, packages with known problems. Broken map tiles are the main way that strange data reaches our Blood code, so test the readers with thousands of random and damaged files.
- Privacy: which data about a player do we store or send? The goal is none. Check that Bones sends nothing.
- Three ways to put it online, with what each costs and needs. Bones runs faster when the web server sends two special headers for shared memory, so check which of them allow this. Recommend one.

DONE WHEN
- Tests in Chrome with the size of a small phone and a tablet, with touch, upright and sideways.
- A test for lost graphics, and one with a slow phone connection.
- I have one list: what is ready, what I have to do myself, what is open.
- "bones check", "bones test", "bones playtest" and "bones preflight" pass.

You cannot test on a real phone. Say so, and give me a list of ten things to try on mine.
````

## Check it yourself

- [ ] Play for ten minutes on your own phone. Does it get hot? Is it still smooth?
- [ ] Try an older or cheaper phone too.
- [ ] Go through the list from part 4. Nothing goes online before every point is clear.

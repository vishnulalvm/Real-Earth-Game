# Step 10: phones, speed and getting ready to publish

**You get:** it runs on phones, and you have a clear list of what is missing before others may use it. This step does **not** put it online.

## Before you start

Decide this first: will it be sold, show adverts, or promote your business? Write your answer into the prompt where it says [MY ANSWER].

## The prompt

````text
Read PROJECT-RULES.md and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 10: phones, speed, and getting ready to publish.
Will it be sold, show adverts or promote a business? [MY ANSWER]

PART 1: PHONES AND OTHER BROWSERS
- The graphics card of a phone is the first limit, not the processor. Measure that one first.
- The Earth: turn with one finger, come near with two. The location button is where the right thumb is.
- On the ground: a stick on the left to walk and steer, which appears where the thumb lands, the right side to look, large buttons for jump, get in, work and brake, only when they are of use. They are at least 48 px large and keep away from the edges of the screen.
- It works upright and sideways. The panels do not cover the person.
- Low quality for phones: less land, fewer plants, simple shadows, smaller pictures, 30 frames a second if 60 are too many. It measures itself in the first seconds, while the Earth turns, and chooses. A phone with little memory never shows a white page. It goes to a lower quality instead.
- The way from the Earth to the road works on a phone too, with fewer lines and the same feeling.
- When the browser takes the graphics away (context lost), it saves, and comes back by itself at the same place.
- When the page is in the background, it uses almost no battery.
- Try Safari and Firefox on this Mac too. Measure how long the first start takes there. If it is slow, something on the screen moves until the Earth is there. A browser without WebGL2 gets a clear message.
- Tell me how to open it on my phone in the same Wi-Fi. A phone gives its location, and keeps loaded land, only on a page with https. So find the simplest safe way for that at home, and tell me what I have to tap on the phone.

PART 2: SPEED
- Measure first, with two fixed runs: (1) from the tap on the location button to the first step, for a new and for a stored place, (2) a drive of 60 seconds through Palakkad town in rain. Write down: frames a second, longest frame, memory, megabytes loaded, seconds until one can walk.
- Fix the three largest causes. Measure again and show me both in a table.
- The first load is at most 1.5 MB for the Earth and 5 MB more before one can walk. If this is not possible, tell me why.
- Prove "Only what is needed" in PROJECT-RULES.md: how much of what is loaded, built and drawn is really seen? Find what is not, and stop doing it.

PART 3: READY TO PUBLISH
Check and report, but do not publish, buy or sign up for anything:
- Licences: read the terms of every data source and package again on their pages, for my answer above, also NASA's for its pictures of the Earth. The question with EOX: its page about the 2016 picture says CC BY 4.0, but its general licence page does not mention 2016. Write me a short email to EOX that asks this, and also whether our server may keep the tiles. I will send it myself.
- Open-Meteo: which plan do we need, by our number of calls?
- OpenStreetMap data is under the ODbL. List what we show and what we pass on (our stored squares are made from it), so that a lawyer can answer quickly.
- What happens with 100, 1,000 and 10,000 visitors a day, when each of them lands at another place? How many requests go to each free service, how long do they wait when 50 land at once, and how fast does store/ grow? From when on should we run our own copy of the map, and what would we need for it?
- Security: input of the server, limits (also for squares and far tiles, so that nobody can make it bake the whole Earth), keys, packages with known problems, the page /give. Test pack.ts with thousands of random and damaged packages.
- Privacy: which data about a visitor do we store or send? The goal is none. Prove that the exact location never leaves the browser, and that the server does not write down who asked for which square. Write the short text for visitors that says so.
- The word of the owner for accepting gifts (EARTH_OWNER_TOKEN) has to be set before the server gets a public address.
- Three ways to put it online, with what each costs and needs. It needs Node, a disk that stays, and https. Recommend one.

DONE WHEN
- Playwright tests with the size of a small phone and a tablet, with touch, upright and sideways.
- A test for lost graphics, and one with a slow phone connection.
- I have one list: what is ready, what I have to do myself, what is open.
- "npm run check" and "npm run build" pass.

You cannot test on a real phone. Say so, and give me a list of ten things to try on mine.
````

## Check it yourself

- [ ] Stand in front of your own house with your phone and tap the location button.
- [ ] Walk around for ten minutes. Does the phone get hot? Is it still smooth?
- [ ] Try an older or cheaper phone too.
- [ ] Go through the list from part 3. Nothing goes online before every point is clear.

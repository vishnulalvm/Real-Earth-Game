# Step 12: real hunting

**You get:** hunting that feels real. A large animal does not fall from one careless shot. Where you hit it counts. The sound of the gun makes animals run. Who shoots a bear and does not kill it has an angry bear coming. A perfect shot is shown in slow motion. And your profile keeps every animal you got.

**Decided by the owner on 2 January 2027.** The rest of the world stays quiet. Only who holds a gun gets a game: who just walks sees no points and no bars.

## How it is today

| Today | After this step |
| --- | --- |
| One hit anywhere, and every animal falls | It depends on the animal and on where it was hit |
| Animals do not hear the gun | All of them run from the sound |
| Nobody ever fights back | Dangerous animals attack who wounded them |
| Nothing is kept | A collection in "My profile" |
| A hit looks the same everywhere | A perfect shot is shown in slow motion |
| 18 kinds, none of them dangerous | 7 more: tiger, lion, lioness, leopard, bear, wolf, wild boar |

## 1. Where the shot hits

| Part | What happens |
| --- | --- |
| Head | It falls at once, whatever it is |
| Heart (the chest, just behind the front legs) | It falls at once |
| Body | It is wounded: 1 point |
| Leg | It is wounded a little: half a point. It limps |

How many points an animal has:

| Points | Animals |
| --- | --- |
| 1 | cat, dog, goat, sheep, springbok, capybara |
| 2 | deer, spotted deer, ibex, wolf, leopard, llama |
| 3 | wild boar, reindeer, zebra, horse, zebu, lioness |
| 4 | cow, buffalo, camel, lion, tiger |
| 5 | bear |
| 8 | elephant |

- A wounded animal runs, and it is slower the more it is wounded. After some minutes it is well again.
- Animals that somebody made with an AI get their points from their size.
- The small help for the thumb on a phone finds the body, never the head or the heart. A perfect shot has to be aimed. The scope is for that.
- After a hit one sees for a moment what was hit, and how much is left.

## 2. The sound of the gun

- Each shot is heard by all animals around. Wild ones run far (about 50 m), tame ones a shorter way. Who lies or sleeps gets up first.
- They do not all start in the same moment.
- Also the shots of other players are heard.

## 3. Animals that fight back

| Animal | Attacks when | One bite takes |
| --- | --- | --- |
| Bear, tiger, lion, lioness | It is wounded, or one comes closer than 7 m | 45, 40, 40, 34 |
| Leopard | It is wounded | 28 |
| Wolf | It, or one of its pack, is wounded | 16 |
| Wild boar | It is wounded | 20 |
| Buffalo, elephant | It is wounded | 35, 60 |

- You have 100. The edge of the picture gets red, and after some seconds without a bite it comes back by itself.
- At 0 you faint. It gets dark, and you wake up at the road where you came down, or at the nearest road when that is far away. You lose nothing, and the animal is gone.
- What an AI made never attacks people, as before.
- It gives up when you are far away, when you sit in a vehicle, or after half a minute. Houses keep it out.
- Before it attacks somebody who only comes too near, it growls and looks at them.
- A switch in the settings: "Wild animals attack". It is on.
- Only animals of the map attack. Nobody can shoot a person or a pet. That stays.

## 4. The slow motion

- After a hit in the head or the heart from more than 12 m: the camera flies along with the bullet, goes around the animal while it falls slowly, and comes back. About 4 seconds.
- A tap, a click or Esc ends it at once.
- Who has "less movement" set does not get it.
- It is only on your own screen. For the others time goes on.

## 5. The profile

A new row in the menu: **My profile**.

- Your name, and your title. It grows with the animals: Beginner (1), Hunter (10), Good shot (25), Sharpshooter (50), **Best shooter (100)**, Master hunter (250), Legend (500).
- How many animals, how many perfect shots, the longest shot, and how many of your shots hit.
- The collection: a picture of every kind, how many you got, and your longest shot at it. What you do not have yet is dark, and it says where it lives.
- It is kept in this browser only. "Forget my places and settings" deletes it too.

## 6. New animals, and where they live

| Animal | Where |
| --- | --- |
| Tiger | Lonely land and forests of India, the hills of Kerala, south-east Asia |
| Lion, lioness | Africa south of the Sahara, and Gir in India |
| Leopard | India, Sri Lanka, Africa |
| Bear | Forests of north and middle India, Sri Lanka, high Himalaya, Tibet, Japan, China, Europe, North America |
| Wolf | Europe, Turkey and Iran, the steppe, high Himalaya, North America |
| Wild boar | India, Sri Lanka, Europe, Japan, China, south-east Asia |
| Spotted deer | Now also in the forests of India |

They live away from houses and roads, and never nearer than 70 m to the spot where one comes down. In a village or a town there are none. Good places to try: 22.28, 80.62 (middle India) and -2.33, 34.83 (Serengeti).

## How it is built

| File | What |
| --- | --- |
| `src/animals/hunt.ts` | New. All rules: points, parts, who attacks, titles of the parts. Pure numbers, tested |
| `src/animals/beast.ts` | Runs from a shot, limps, attacks |
| `src/animals/animals.ts` | Where a ray hits an animal, its wounds, who is angry |
| `src/animals/kinds.ts`, `looks.ts`, `coat.ts`, `where.ts` | The new animals, their coats, and where they live |
| `src/assets/creatures.ts`, `src/person/gun.ts` | A shot knows which part it hit. Made animals have wounds too |
| `src/visit/hunting.ts` | New. Puts it together: shot, wound, kill, attack, fainting |
| `src/visit/killcam.ts` | New. The camera of the slow motion |
| `src/saving/trophies.ts` | New. What is kept |
| `src/ui/hunting.tsx`, `hunting.css` | New. The profile, and what one sees while hunting |
| `public/animals-1.webp` | The pictures of the collection. `tools/animal-pictures.mjs` makes them |
| `src/together/wire.ts` | A wound is told to the others, so friends can hunt a large animal together |

**Between the pages:** `{"hit":KEY}` stays what it was: this animal falls. New beside it: `"hurt":[KEY, points]`, a wound. An older page does not know it and leaves it out. Who fires the last shot gets the animal.

## Done when

- [ ] A body shot wounds a bear, a shot in the head fells it.
- [ ] Animals run when they hear a shot.
- [ ] A wounded bear comes and bites, and one can faint and wake up.
- [ ] The slow motion is good to look at, and can be skipped.
- [ ] The profile shows the collection, also after the page was closed.
- [ ] The new animals look right and stand in the right regions.
- [ ] A friend sees the wounds and the falls too.
- [ ] `npm run check` passes.

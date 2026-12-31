# Step 6: a jeep to drive

**You get:** a jeep. You get in, drive on the real roads, and get out again.

## The prompt

````text
Read PROJECT-RULES.md and 00-START-HERE.md in the folder "Real Earth Game Plan/plan-threejs". This is step 6: a jeep.

BUILD
- src/person/jeep.ts with Rapier's vehicle controller (wheels on rays, with springs). An open jeep made in code, about 3.8 m long, with turning wheels, a steering wheel, lights and an open back for loads.
- The jeep is not simply there. "Take the jeep" is in the menu, and then it stands at the edge of the nearest road, a few steps away, with its lights blinking once. When it is not used and far away, it is gone.
- E gets in and out. The person stands beside the jeep after getting out, and never inside a wall.
- W and S for faster and slower, A and D to steer, Space for the hand brake, H for the horn, L for the lights. Above 40 km/h it steers less sharply.
- How it drives depends on the ground: tar is quick, earth is slower, a wet field is very slow. The top speed is 90 km/h. It should feel friendly and heavy, not like a race car.
- It can stand on hill roads without rolling away. If it lies on its roof, R puts it back on its wheels.
- The camera follows softly, looks a bit further ahead when it is fast, and never goes through a house or the ground. V changes to the driver's view.
- In India people drive on the left. The jeep starts on the side of the road on which people drive in that country. Keep a small table for it.
- The land must load faster than the jeep drives. Look further ahead when it is fast. If the ground ahead is not ready yet, the jeep slows down softly, so it never drives into nothing.
- Physics is needed around the person AND around the jeep, also when the person walks away from it. If they are far apart, the jeep sleeps where it stands and wakes up when they come back.
- When the zero point moves, the jeep keeps its speed, its spin and the state of its wheels.
- A small quiet display with km/h, rolling softly, and the name of the road. It is there only while driving.
- Small things: the jeep leans in curves and dips when braking, wheels leave dust on earth and a light track in mud, and the person looks where the jeep turns.

DONE WHEN
- A test lets the jeep follow a real road for 10 km at 80 km/h on its own. It never falls through the ground, and there is always land ahead.
- A test drives a hill road near Munnar up and down. The jeep stays on its wheels.
- A test parks on a steep road for 60 seconds. It moves less than 20 cm.
- The zero point moves while driving at 90 km/h, and nobody sees or feels it.
- 60 frames a second while driving through Palakkad town. Tell me the longest frame.
- "npm run check" passes.

Driving has to feel good. Drive it with different values for springs, grip and steering, keep the values in one file, and tell me which three values change the feeling most, so I can try them.
````

## Check it yourself

- [ ] Drive for ten minutes. Do you want to go on?
- [ ] Drive a hill road in Munnar.
- [ ] Leave the jeep, walk away, and come back. It is still there.

// What an AI reads before it builds. Written for a model that sees nothing else: numbers first, then how to make it look good.
import { PARTS, TRIANGLES } from './limits.mjs'
import { PLAN } from './build.mjs'
import { EXAMPLES } from './examples.mjs'
import { ON } from './worn.mjs'
import { most } from './life.mjs'
import { GUIDE, HELLO } from '../commons/tools.mjs'

const BASICS = `HOW THINGS ARE BUILT HERE
All numbers are metres, real size. x = right, y = up, z = back. THE FRONT LOOKS TO -z: a headlight is at negative z, a tail light at positive z. The ground is y = 0. Build around x = 0, z = 0.
You send a list of parts. Each part is one shape with a place ("at" = its middle), a colour and a finish. At most ${PARTS} parts and ${TRIANGLES / 1000} thousand triangles; 25 to 90 parts are normal. A phone draws it.

HOW TO WORK
1. Write down the real size and the few big volumes. 2. make_asset. It answers with four pictures and with notes about mistakes. 3. Look at the pictures as a critic: is the outline right from the side and from the front? Do parts float or stick through? 4. change_asset (edit, add, remove), two or three rounds. Each version goes to the player at once and replaces the one before. 5. When the player wants it in the world: ask "Public or private?" (everybody sees it, or only they), then place_asset with "public".
From a photo: name the big volumes first, estimate their sizes from things of known size (a door 2.1 m, a floor 3 m, a person 1.7 m, a car 4 m, a brick 0.2 m), take the colours from the photo as they are in the shade between sun and shadow, then the five details by which one knows this very thing.

WHAT WORKS IN THE GAME
You decide how it looks, the game makes it work. "what" says what it is, and the names of its parts say what moves:
driven: car, truck, van, auto, bus, boat. ridden: bicycle, motorbike. flown: helicopter, balloon, glider (a motor glider or another small plane). They need wheels (not the boat and what flies), a "driver seat" and something with "moves":"steer"; other seats take friends along.
ONLY SMALL ONES FLY, for 1 to 4 people: a helicopter up to ${most('helicopter')}, a balloon up to ${most('balloon')}, a glider up to ${most('glider')}. Airliners, jets, airships, rockets and large helicopters do not fly here. When the player asks for one, tell them so and offer a small one; or make it with "what":"other", then it only stands there.
alive: dog, cow, animal, bird. They need parts named leg, head, tail, wing. "hunts":true lets it hunt other animals, "pet":true lets it follow the player.
held in the hand: gun, with the parts "grip" and "muzzle".
entered: house and shop with a "room"; rooms, windows and lamps ("finish":"glow") shine at night.
Everything else (tree, furniture, statue, large plane, train) just stands there. Before you make one of the first kinds, call read_guide with "about": it has a whole example that works. The answer of make_asset says what the thing can do, and what is missing.

SHAPES (every length in metres)
box       {"shape":"box","size":[0.6,0.4,1.2],"at":[0,0.5,0]}   size = [x,y,z]; "round":0.05 for soft edges
sphere    {"shape":"sphere","radius":0.1,"at":[0,1,0]}   or "size":[0.2,0.1,0.3] for an egg
cylinder  {"shape":"cylinder","radius":0.02,"from":[0,0.3,0],"to":[0,0.9,0.2]}   best for bars: give the two ends. Or "height", "axis" ("x","y","z") and "at". "radius2" is the radius at the "to" end or the top
cone      the same, "radius2" is 0          capsule   the same with round ends
tube      {"shape":"tube","points":[[0,0,0],[0,0.3,0.1],[0,0.5,0.4]],"radius":0.02}   a soft curve through the points. "smooth":false gives straight pieces with corners. "radii":[0.05,0.09,0.03] instead, one for each point, makes bodies, legs, necks, tails, trunks
torus     {"shape":"torus","radius":0.3,"tube_radius":0.02,"axis":"x","at":[0,0.3,0]}   "arc":[20,160] only a part of the ring. For axis x: 0 = front, 90 = up, 180 = back. So a mudguard is axis x, arc [50,170], "scale":[3,1,1] to make it broad
lathe     {"shape":"lathe","profile":[[0,0],[0.1,0],[0.12,0.2],[0.05,0.3]],"at":[0,0,0]}   [radius, height] from the bottom up, turned around y: pots, bottles, lamps, domes, pillars
extrude   {"shape":"extrude","axis":"x","outline":[[-1,0.3],[1,0.3],[0.8,0.9],[-0.5,0.9]],"depth":1.4}   a flat outline made thick along the axis. Axis x: points are [z,y], the thing from its side (front = smaller z). Axis z: [x,y], from the front. Axis y: [x,z], from above. Best for car bodies, roofs, panels. "smooth":true rounds all corners
wheel     {"shape":"wheel","radius":0.335,"width":0.04,"at":[0,0.335,-0.53],"style":"spokes"}   a finished wheel with tyre, rim and hub, its axle from left to right. style: spokes (bicycle), alloy (car, motorbike), disc (scooter, auto rickshaw, cart)

sign      {"shape":"sign","name":"name board","size":[3.2,0.6],"at":[0,2.7,-2.05],"color":"#9c1f1f","border":"#f2c318","lines":[{"text":"RAVI TEA STALL","size":2,"color":"#fff4d6"},{"text":"രവി ടീ സ്റ്റാൾ","size":1,"color":"#f2c318"}],"lit":true}   a board with writing in any language. size = [width, height]; its front looks to -z ("turn":[0,90,0] makes it look to the left, -x). Lines fill the board by themselves. "double" writes on the back too. "art" is a logo that you draw with SVG paths, "picture":"full"|"left"|"top" keeps a place for a real picture, see add_picture
room      {"shape":"room","size":[5,3,4],"color":"#d8c27a","inside_color":"#efe7d6","floor_color":"#9a5a44","openings":[{"side":"front","at":0,"width":3,"height":2.4,"fill":"shutter"},{"side":"right","at":0,"width":1.4,"height":1.1,"bottom":1,"fill":"glass"}]}   walls, floor and ceiling in one part: people can walk in. "at" is the middle of its floor. Put a roof on it, and furniture inside: the top of the floor is at y = 0.06

FOR ALL SHAPES
"turn":[x,y,z] degrees around the middle of the part. [90,0,0] lays something upright down along z; [0,90,0] swaps x and z; positive x tips its top to the back (+z), positive z tips its top to the left.
"scale":[x,y,z] stretches it. "mirror":"x" makes the other side too (one leg becomes left and right; "xz" makes all four). "repeat":{"count":5,"step":[0,0,0.2]} a row; {"count":8,"around":"y","center":[0,0,0]} a circle.
"color":"#c81e1e". "finish": matte (cloth, rubber, wood, fur, leaves), satin (plastic, old paint), shiny (car paint), metal (chrome, steel), glass (see-through), glow (lamps, always bright).
"name": give every important part a name, for change_asset finds parts by it. Several parts can share one name.

WHAT MAKES IT LOOK GOOD
- The outline from the side decides. Get lengths and angles right first, then details.
- Let parts reach 1 to 2 cm into each other. Gaps look broken.
- Use three or four shades of a colour, not one: a darker one below, a lighter one above. Real things are less bright than pure colours: #b3261e, not #ff0000.
- Put in the two or three small things by which people know it: bell and carrier of a bicycle, number plate, ears and nose, the kettle on a stall. Thin parts at least 8 mm, else one cannot see them on a phone.
- Living things: no boxes. One tube with radii for the body from chest to hips, legs as tubes with radii that are thick at the top and thin at the foot, spheres for the head, eyes as small shiny black spheres that stand out of the head a little. Let each leg begin 5 cm deep inside of the body, with a radius nearly as large as the flesh there: then it grows out of it and does not look stuck on.
- Writing only with "sign", see above.
- Do not build a ground, a base or a shadow.

REAL SIZES (length x width x height): bicycle 1.75 x 0.6 x 1.05, motorbike 2.0 x 0.8 x 1.1, scooter 1.9 x 0.7 x 1.15, auto rickshaw 2.65 x 1.3 x 1.75, small car 3.7 x 1.65 x 1.5, street dog 0.95 x 0.25 x 0.6 (shoulder 0.5), goat 1.0 x 0.3 x 0.95 (shoulder 0.65), cow 2.2 x 0.6 x 1.4, chair 0.5 x 0.5 x 0.9 (seat 0.45), table 1.2 x 0.7 x 0.75, tea stall 2.0 x 1.4 x 2.3, door 2.1 high, coconut palm 12 high, a person 1.7 high.

Call read_guide again with "about" for an exact plan: bicycle, motorbike, car, truck, van, auto, bus, boat, helicopter, balloon, glider, animal, bird, hunter, pet, gun, house, shop, stall, tree, billboard, avatar, outfit, place. And for the trees and houses of the game itself: game_plant, game_houses.`

const B = PLAN.bicycle, M = PLAN.motorbike, [bx, by, bz] = B.hands, [mx, my, mz] = M.hands, [fx, fy, fz] = M.feet
const RIDE = `The player sits on it, so some places are fixed. Keep to them and the body fits:`
const TURNS = `The wheels turn by themselves when they have "shape":"wheel". Give "moves":"steer" to everything that turns with the handlebar (fork, stem, handlebar, grips, bell, front lamp, front mudguard, basket).`
/// A whole recipe as an AI would send it, one part in a line.
const example = key => { const { parts, ...head } = EXAMPLES[key]; return `A whole one that works, to start from (${Object.entries(head).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(', ')}). Change its look as the player wants, and keep the names:\n[${parts.map(p => JSON.stringify(p)).join(',\n')}]` }
const WHEELS = '- Wheels: "shape":"wheel", standing on y = 0, "mirror":"x". Two axles or more. The one in front steers, all of them roll by themselves. Parts named hub, rim or nut on a wheel turn with it; anything else there needs "moves":"front_wheel" or "back_wheel".', RIGHT = ' In India it is at the right, x > 0.'
const HELM = turn => `- Steering wheel: torus with "axis":"y" and "turn":[${turn},0,0], "moves":"steer". Its middle is 0.33 in front of the middle of the driver's cushion and 0.38 over its top. Its spokes get "moves":"steer" too, the column does not.`
const BARS = '- In the place of a steering wheel a handlebar: a tube with "moves":"steer", and two parts named "grip" with "moves":"steer", 0.36 in front of the middle of the cushion and 0.3 over its top. Mudguard and fork of the front wheel: "moves":"steer".'
const CABIN = '- Room for people: 0.9 from the cushion up to the roof, 0.3 to 0.45 from the floor up to the cushion. Build it hollow, from thin sides, a floor and a roof, with "finish":"glass" for the windows: one sees the people, and they look out.'
/// What a vehicle needs to be driven. `wheels`, `helm`, `cabin`: the lines that are not the same for all of them.
const drive = ({ wheels = WHEELS, side = RIGHT, helm = HELM(60), cabin = CABIN } = {}) => ['WHAT THE GAME NEEDS OF IT (the look is free)', wheels, `- "driver seat": only the cushion, about [0.5,0.14,0.5].${side} Its back is a part of its own, "seat back".`, helm, '- Who rides along: each other cushion named "passenger seat", "seat", "back seat" or "bench" takes one person for 0.45 m of its width. At most 7.', cabin, `- ${wheels ? 'Headlamps and tail lamps' : 'Lamps'} with "finish":"glow".`, `Speed, sound and turning circle come from the game.${wheels ? ' Mirrors do not count as width.' : ''}`].filter(Boolean).join('\n')
const STICK = '- Control stick: a cylinder between the knees with "moves":"steer", its upper end 0.2 over the cushion and 0.45 in front of its middle.'
/// The rule of the owner of the game, for each of the three.
const SMALL = what => `ONLY SMALL ONES FLY: at most ${most(what)}, all in all. A larger one only stands there, and the answer says so. Then tell the player that large aircraft do not fly in this game, and offer a small one. Do not make a large one smaller without a word.`
const fly = (lines, helm = STICK, people = 3) => drive({ wheels: '', side: '', helm, cabin: `- Room for people: 0.25 to 0.45 from the floor up to the cushion, 0.9 from there up to a roof. The glass over them gets "finish":"glass".\n${lines}` }).replace('At most 7.', `At most ${people}.`) + ' It flies up to 260 m over the land, and lands on roads, fields and flat roofs. The player gets in where it stands, goes up with Space and down with Shift, or with the two buttons on a phone.'
const LIVE = `WHAT THE GAME NEEDS OF IT (the look is free)
- Head to -z. The NAMES say what moves. "leg": also thigh, shin, paw, hoof, foot, toe. "head": also neck, eye, ear, horn, muzzle, beak, teeth. "jaw", "tail", "arm" (also hand), "wing". Everything else is the body and keeps still. With another name: "moves":"leg" (or head, jaw, arm, tail, wing); "moves":"still" keeps a part with the body.
- A leg goes from inside of the body down to y = 0. It stands on one side, and "mirror":"x" makes the other one: never one part for both. All parts of one leg touch each other.
- Legs, neck, tail and wings begin 3 to 5 cm deep inside of the body, for they turn there.
- The game moves it: it walks, stands, rests, looks around, and keeps away from people, cars, walls and water. "hunts":true: it runs after other animals and bites them, never people or pets. "pet":true: it follows the player. It does so once it stands in the world: place_asset.
- "what": "dog", "cow", "animal" (all else that walks or creeps, also a dinosaur or a snake without legs) or "bird" (all that flies). Fish do not swim.
No boxes. Tubes with radii become smooth flesh.`
const ABOUT = {
  bicycle: `A BICYCLE THAT CAN BE RIDDEN
${RIDE}
- wheels: radius ${B.wheel}, width 0.04, at [0, ${B.wheel}, -${B.axle}] and [0, ${B.wheel}, ${B.axle}]
- pedals go around [0, ${B.pedals.join(', ')}], arms 0.165 long
- "seat": its top at y = ${B.seat} to 0.95, from z = 0.13 to 0.38
- "grip": the right one with its middle at [${bx}, ${by}, ${bz}], "mirror":"x"
- the head of the fork goes from [0, 0.73, -0.412] up to [0, 0.86, -0.373]
${TURNS} Give "moves":"pedals" to the chain wheel, the arms and the pedals: right arm down, left arm up.
A whole one, to start from. Change frame, colours and extras as the player wants:
[{"name":"front wheel","shape":"wheel","radius":0.335,"width":0.04,"at":[0,0.335,-0.53]},
{"name":"back wheel","shape":"wheel","radius":0.335,"width":0.04,"at":[0,0.335,0.53]},
{"name":"frame","shape":"cylinder","radius":0.016,"from":[0,0.29,0.03],"to":[0,0.82,0.207],"color":"#b3261e","finish":"shiny"},
{"name":"frame","shape":"cylinder","radius":0.016,"from":[0,0.83,-0.382],"to":[0,0.77,0.19],"color":"#b3261e","finish":"shiny"},
{"name":"frame","shape":"cylinder","radius":0.019,"from":[0,0.75,-0.405],"to":[0,0.29,0.03],"color":"#b3261e","finish":"shiny"},
{"name":"frame","shape":"cylinder","radius":0.023,"from":[0,0.72,-0.415],"to":[0,0.87,-0.37],"color":"#b3261e","finish":"shiny"},
{"name":"frame","shape":"cylinder","radius":0.01,"from":[0.035,0.29,0.05],"to":[0.055,0.335,0.53],"mirror":"x","color":"#b3261e","finish":"shiny"},
{"name":"frame","shape":"cylinder","radius":0.009,"from":[0.02,0.76,0.19],"to":[0.055,0.335,0.53],"mirror":"x","color":"#b3261e","finish":"shiny"},
{"name":"fork","shape":"tube","points":[[0.022,0.72,-0.415],[0.05,0.62,-0.447],[0.055,0.335,-0.53]],"radius":0.012,"mirror":"x","moves":"steer","color":"#b3261e","finish":"shiny"},
{"name":"stem","shape":"cylinder","radius":0.013,"from":[0,0.86,-0.373],"to":[0,0.97,-0.345],"moves":"steer","color":"#c9ccd0","finish":"metal"},
{"name":"handlebar","shape":"tube","points":[[-0.3,1.02,-0.2],[-0.21,1.03,-0.3],[-0.07,0.965,-0.35],[0.07,0.965,-0.35],[0.21,1.03,-0.3],[0.3,1.02,-0.2]],"radius":0.011,"moves":"steer","color":"#c9ccd0","finish":"metal"},
{"name":"grip","shape":"capsule","radius":0.018,"from":[0.215,1.031,-0.3],"to":[0.3,1.02,-0.2],"mirror":"x","moves":"steer","color":"#1b1b1d","finish":"matte"},
{"name":"seat post","shape":"cylinder","radius":0.013,"from":[0,0.8,0.2],"to":[0,0.91,0.235],"color":"#c9ccd0","finish":"metal"},
{"name":"seat","shape":"tube","points":[[0,0.922,0.12],[0,0.92,0.22],[0,0.925,0.36]],"radii":[0.02,0.035,0.075],"scale":[1,0.45,1],"color":"#3a2416","finish":"satin"},
{"name":"chain wheel","shape":"cylinder","radius":0.09,"height":0.008,"axis":"x","at":[0.05,0.29,0.03],"moves":"pedals","color":"#c9ccd0","finish":"metal"},
{"name":"pedal arm","shape":"cylinder","radius":0.01,"from":[0.07,0.29,0.03],"to":[0.075,0.125,0.03],"moves":"pedals","color":"#c9ccd0","finish":"metal"},
{"name":"pedal arm","shape":"cylinder","radius":0.01,"from":[-0.07,0.29,0.03],"to":[-0.075,0.455,0.03],"moves":"pedals","color":"#c9ccd0","finish":"metal"},
{"name":"pedal","shape":"box","size":[0.085,0.022,0.065],"at":[0.12,0.125,0.03],"moves":"pedals","color":"#1b1b1d","finish":"matte"},
{"name":"pedal","shape":"box","size":[0.085,0.022,0.065],"at":[-0.12,0.455,0.03],"moves":"pedals","color":"#1b1b1d","finish":"matte"},
{"name":"pedal axle","shape":"cylinder","radius":0.016,"height":0.15,"axis":"x","at":[0,0.29,0.03],"moves":"pedals","color":"#8d9094","finish":"metal"},
{"name":"chain","shape":"tube","points":[[0.052,0.38,0.03],[0.052,0.365,0.53],[0.052,0.305,0.53],[0.052,0.2,0.03]],"closed":true,"smooth":false,"radius":0.005,"color":"#3c3d40","finish":"metal"},
{"name":"front mudguard","shape":"torus","radius":0.36,"tube_radius":0.008,"axis":"x","arc":[50,150],"scale":[3.4,1,1],"at":[0,0.335,-0.53],"moves":"steer","color":"#1b1b1d","finish":"shiny"},
{"name":"back mudguard","shape":"torus","radius":0.36,"tube_radius":0.008,"axis":"x","arc":[40,185],"scale":[3.4,1,1],"at":[0,0.335,0.53],"color":"#1b1b1d","finish":"shiny"}]
Often added: carrier behind the seat (two bars at y 0.74 and a row of cross bars), basket in front (moves steer), bell on the handlebar, lamp at [0,0.87,-0.45] with finish glow, red reflector at [0,0.62,0.9].`,
  motorbike: `A MOTORBIKE OR SCOOTER THAT CAN BE RIDDEN
${RIDE}
- wheels: radius 0.28 to ${M.wheel}, width 0.09 to 0.12, at z = -${M.axle} and z = ${M.axle}, y = the radius. style alloy or spokes; a scooter has disc and radius 0.22 to 0.25
- "seat": its top at y = 0.76 to 0.86, from z = 0.02 to 0.55 (a second person: to 0.8)
- "grip": the right one with its middle at [${mx}, ${my}, ${mz}], "mirror":"x"
- "footrest": the right one at [${fx}, ${fy}, ${fz}], "mirror":"x". On a scooter give the name "footboard" to the flat floor at y = 0.3
- the head of the fork goes from [0, 0.77, -0.478] up to [0, 0.95, -0.397]; fork legs from there to the front axle at x = 0.1 and -0.1
${TURNS}
Big volumes of a motorbike, from the front: round headlamp at [0,0.87,-0.55] radius 0.09 (moves steer); tank as a tube [[0,0.86,-0.36],[0,0.9,-0.18],[0,0.84,0.08]] radii [0.07,0.14,0.08]; engine block box [0.24,0.28,0.4] at [0,0.4,0] in dark grey with a cylinder of stacked thin plates (repeat) leaning a little to the front above it; side covers under the seat; seat as a tube or a soft box 0.26 broad; exhaust as a tube from [0.1,0.5,-0.2] down to [0.16,0.27,0] and back to [0.18,0.3,0.85], metal; swing arm from [0.1,0.34,0.2] to the back axle; two shock absorbers from [0.12,0.4,0.6] to [0.12,0.72,0.5]; mudguards as a part of a torus over both wheels; tail lamp at [0,0.77,0.9] red; number plate.
Big volumes of a scooter: wheels disc, radius 0.24, width 0.1. Front shield as a tube that is scaled broad, never as an extrude (that looks like a board from the front): [[0,0.32,-0.36],[0,0.55,-0.47],[0,0.78,-0.46],[0,0.95,-0.4]] radii [0.1,0.13,0.11,0.06], "scale":[1.6,1,0.6]; a dark plate behind it for the knees. Head with the lamp: egg [0.3,0.16,0.2] at [0,1.0,-0.42], moves steer, lamp in its front. Footboard: soft box [0.42,0.06,0.5] at [0,0.29,-0.15], black on top; with the name "footboard" it needs no footrest. Body under the seat as a tube [[0,0.5,0.1],[0,0.56,0.4],[0,0.62,0.75],[0,0.66,0.92]] radii [0.17,0.2,0.16,0.07], "scale":[1.05,1,1], and a soft box below its front end down to the floor. Seat on it, mudguard over the front wheel (moves steer), a part of a torus over the back one, silencer low on the right, mirrors on the handlebar (moves steer), orange turn lamps on the shield, red lamp and number plate behind.`,
  car: `A CAR THAT CAN BE DRIVEN. "what":"car"
Length 3.7 to 4.3, width 1.65 to 1.8, height 1.45 to 1.55 (SUV or jeep 1.7). Wheels radius 0.3 (SUV 0.36), style alloy, axles 2.4 to 2.7 apart.
${drive()}
The outline from the side decides: cut the wheel arches into the sides with 5 points each, lean the windscreen by 50 to 60 degrees. Then door lines, handles, mirrors, grille, plates.
${example('car')}`,
  truck: `A TRUCK THAT CAN BE DRIVEN. "what":"truck"
Length 5 to 10, width 2.2 to 2.5, height 2.8 to 3.5. Wheels radius 0.45 to 0.5, style disc. Back wheels in pairs: "repeat":{"count":2,"step":[-0.3,0,0]} with "mirror":"x"; a heavy one has two or three axles at the back, each a part of its own. The cushion at y = 1.5 to 1.6, the floor of the cab at 1.1. A pick-up is a "truck" with the sizes of a car. An Indian one has a painted wooden load body, bright colours, "HORN OK PLEASE" as a sign on the back ("turn":[0,180,0]).
${drive({ helm: HELM(34) })}
${example('truck')}`,
  van: `A VAN OR MINIBUS THAT CAN BE DRIVEN. "what":"van"
Length 4 to 6, width 1.7 to 2, height 1.9 to 2.5. The driver sits high and near the front: cushion at y = 0.85 to 0.95. Ambulance, school van, delivery van: the same with other colours and a "sign" on each side ("turn":[0,90,0] looks to the left, [0,-90,0] to the right).
${drive({ helm: HELM(46) })}
${example('van')}`,
  auto: `AN AUTO RICKSHAW THAT CAN BE DRIVEN. "what":"auto"
Length 2.65, width 1.3, height 1.75. One wheel in front at x = 0, two at the back; radius 0.2, style disc. The side decides: a rounded nose that leans back, an open side without doors, a soft roof that goes down at the back. In Kerala it is black with a yellow roof, in other places green and yellow.
${drive({ wheels: WHEELS.replace('"mirror":"x". Two axles or more.', 'the two at the back with "mirror":"x".'), side: ' Here in the middle, x = 0.', helm: BARS })}
${example('auto')}`,
  bus: `A BUS THAT CAN BE DRIVEN. "what":"bus"
Length 8 to 12, width 2.5, height 3.1. Wheels radius 0.5, width 0.27, style disc. The driver sits in front of the front axle: cushion top at y = 1.6, floor at 1.1.
Front door at the left behind or before the front wheel, with steps; rows of seats every 0.75 to 0.8 m; the name and the place as signs, stripes along the sides. KSRTC in Kerala: cream and dark red.
${drive({ helm: HELM(28.6) })}
${example('bus')}`,
  boat: `A BOAT THAT CAN BE DRIVEN. "what":"boat"
It needs no wheels, but a "driver seat", "moves":"steer" and, for friends, parts named "bench". Name the hull "hull": a third of its height lies in the water. If it should be another depth, paint a thin stripe named "waterline" at that height. Rowing boat 3.5 m, ferry 5 to 8, house boat up to 20 with "room" on it. It drives only on water that is deep enough and stops at the shore: place_asset on a river, a lake or the sea; look_at_place shows the water.
Front (bow) to -z. Hollow: curved sides from a thin tube that "scale" makes high, a flat bottom, benches across.
${drive({ wheels: '', side: '', cabin: '- Room for people: 0.25 to 0.45 from the floor up to the cushion, 0.9 from there up to a roof.' })}
${example('boat')}`,
  helicopter: `A SMALL HELICOPTER THAT CAN BE FLOWN. "what":"helicopter"
${SMALL('helicopter')}
Two seats: cabin 1.3 to 1.5 wide, 7 to 9 long with the tail, rotor 7 to 9 across at y = 2.6 to 2.9. Four seats: cabin 1.6, rotor 10. Also an open one with a frame of pipes, or a gyrocopter.
${fly('- "rotor blade": the blades over it, one blade with "repeat" around y and "center" on the mast, or one long bar over the mast. "rotor hub" turns with them, "rotor mast" stands still. They turn by themselves, level, 0.5 m or more over the roof.\n- "tail rotor blade": an upright bar beside the end of the tail. It turns too.\n- It stands on two skids or on wheels that reach down to y = 0.')}
${example('helicopter')}`,
  balloon: `A HOT AIR BALLOON THAT CAN BE FLOWN. "what":"balloon"
${SMALL('balloon')}
Basket 1.2 to 1.6 square and 1.1 high, hollow, on y = 0. Envelope 10 to 15 wide, its lower edge at y = 3.5 to 4.5, its top at 14 to 20.
${fly('- "envelope": the balloon itself, as "lathe" from its mouth up to its top, in two to six bands of different colours, each with the name "envelope". Other forms are fine too, such as a heart or a fish from spheres, as long as they have that name.\n- Ropes and posts go from the basket up to the envelope, and a "burner" in between.', '')}
${example('balloon')}`,
  glider: `A MOTOR GLIDER OR ANOTHER SMALL PLANE THAT CAN BE FLOWN. "what":"glider"
${SMALL('glider')}
5 to 8 long, 9 to 14 from wing tip to wing tip, for one or two. Also an ultralight, a trike with a cloth wing, a paramotor (the cloth over it gets the name "wing"), a small old double-decker.
${fly('- "wing": from the middle out to the right, x > 0, with "mirror":"x". All that belongs to it has the word wing in its name.\n- "propeller": a bar across, or blades with "repeat" around z. "propeller hub" turns with it, "motor" stands still. In front or behind, 5 cm away from everything else.\n- "tailplane" and "fin" at the back. It stands on small wheels, which need no "moves".')}
It needs speed to fly: the player drives forward on a road or a field, and it takes off by itself.
${example('glider')}`,
  animal: `AN ANIMAL THAT LIVES. "what":"dog", "cow" or "animal"
${LIVE}
HOW IT LOOKS GOOD: one body tube from chest to hips, deep chest in front, thin belly. Front legs nearly straight; hind legs bend: thigh to the front, shin back. Radii thick at the top and thin at the foot. Eyes as small shiny black spheres that stand out of the head a little. Lighter fur on belly, muzzle and paws. A spot that looks like a plate: push it in until only a few millimetres stand out.
Sizes (shoulder): dog 0.5, goat 0.65 with ears that hang and horns that bend back, sheep 0.7, deer 0.9, cow 1.3, horse 1.5, elephant 2.8 with legs like pillars and a trunk from 8 points, cat 0.25 with a round head. A dog as a whole: about "pet". A dinosaur: about "hunter".
${example('animal')}`,
  bird: `A BIRD THAT FLIES. "what":"bird"
It flies in wide circles, flaps, glides, and comes down to rest. Also a flying dinosaur, a dragon, a bat.
${LIVE}
Build it with the wings spread out to the sides, flat, as it looks from above: the game moves them. Each wing is a thin extrude with "axis":"y", beginning inside of the body, "mirror":"x"; feathers named "wing feather" go with it. Two legs named "leg" under the middle. Spread from tip to tip: sparrow 0.24, crow 0.9, kite 1.2, eagle 2, a flying dinosaur 6. With "hunts":true it hunts.
${example('bird')}`,
  hunter: `A DINOSAUR, TIGER OR OTHER HUNTER. "what":"animal","hunts":true
It looks for animals near it, runs after one and bites it; that one falls down, and the hunter eats and rests. It never hurts people or pets. Name its lower jaw "jaw": it opens when it bites.
${LIVE}
On two legs: each leg of thigh, shin and foot under the middle of the body, so that the tail balances the head; small arms named "arm". A tiger: the plan of "animal" with a longer body, shoulder 0.95, stripes as thin dark tubes that lie on the fur (on a leg name them "leg stripe"). A long neck or a plant eater: the same without "hunts".
${example('hunter')}`,
  pet: `A PET. "pet":true, with "what":"dog", "cow", "animal" or "bird"
It belongs to the player: it follows, runs to catch up, sits when the player stands still, and everybody near sees it when it is public. It needs the same as every animal, and one thing more: place_asset puts it into the world near the player, and from then on it follows. Any animal that was made before becomes one: change_asset with "pet":true.
${LIVE}
From a photo of a real pet: take over the colour of the fur, where the spots are, ears that stand or fold, the length of the muzzle and the tail; a collar named "collar" goes with the head.
${example('pet')}`,
  gun: `SOMETHING TO HOLD AND SHOOT IN THE GAME. "what":"gun"
Also a bow, a toy gun, a water gun or a magic staff. In the game it only makes animals fall down for a while. Only its look is built here:
- The front end looks to -z: the whole thing lies along z, x = 0 is its middle. Length 0.12 to 1.4: a small one 0.25, a long one 0.9 to 1.1, a bow 1.3 high.
- "grip": where the right hand holds it, 0.03 to 0.05 thick. "muzzle": the front end, where the shot comes out. For the left hand on a long one: "fore grip".
- A bow stands upright: limbs as one tube bent to the front, string, "grip" in its middle, an arrow along z with its tip named "muzzle".
Make it beautiful: dark metal with "finish":"metal", warm wood, one bright detail; a toy in bright colours.
${example('gun')}`,
  stall: `A TEA STALL OR CART. "what":"stall"
For a shop that one walks into read "shop".
Width (x) 2.0 to 2.6, depth (z) 1.2 to 1.6, height 2.3. The open side with the counter looks to -z.
1. Four posts radius 0.03 to 0.04, 2.0 high, "mirror":"xz". 2. Counter: box body 0.9 high in painted wood with planks (repeat of thin boxes), a top plate that reaches 5 cm out. 3. Roof: a sheet that leans to the front, 20 to 30 cm wider than the stall on each side; corrugated metal = repeat of half-hidden cylinders along x, or striped cloth = repeat of boxes in two colours. 4. Back wall and a shelf with glass jars (lathe, glass, with biscuits inside), stacked tea glasses (repeat). 5. On the counter: stove (black box or drum), a big kettle (lathe with "smooth":true, metal, spout as a tube with radii, handle as a part of a torus). 6. In front: a bench 0.45 high, a stool, a bin. 7. One bulb with finish glow, a name board (sign) above, bananas or packets hanging from the front edge.
Use worn colours: blue-green "#3f7f7a", faded red "#a5483a", wood "#7a5636", rusty metal "#8a6a55".`,
  tree: `A TREE OR PLANT. "what":"tree"
Trunk: one tube with radii, thick at the ground, with two or three soft bends; let it spread a little at the foot. Mango, rain tree, banyan: the trunk parts at 2 to 4 m into 4 to 6 branches (tubes with radii that begin inside the trunk), each ends inside a cloud of leaves. Leaves: 12 to 25 spheres with "size", flat and broad, in three greens ("#3f6b2e", "#56853a", "#2f5223"), dark ones below and inside, light ones on top; let them overlap by a third so that the outline is uneven and no single ball can be seen. matte.
Coconut palm, as in Kerala: take these parts as they are, for the leaves are hard to get right. Change the bend and the height of the trunk, and with it the height of all others. Another palm (areca: thin straight trunk, 7 short leaves; banana: broad whole leaves) in the same way:
[{"name":"trunk","shape":"tube","points":[[1.02,-0.3,0.31],[0.92,0.5,0.27],[0.45,4,0.1],[0.1,8,0],[0,11.1,0]],"radii":[0.24,0.18,0.16,0.13,0.11],"color":"#8f8271"},{"name":"heart","shape":"sphere","size":[0.42,0.7,0.42],"at":[0,11.15,0],"color":"#7d8a4a"},{"name":"high leaf 1","shape":"extrude","axis":"y","outline":[[0.03,0.75],[0.45,0.25],[0.03,0.52],[0.03,0.45],[0.54,-0.05],[0.03,0.22],[0.03,0.15],[0.63,-0.35],[0.03,-0.08],[0.03,-0.15],[0.72,-0.65],[0.03,-0.38],[0.03,-0.45],[0.81,-0.95],[0.03,-0.68],[-0.03,-0.68],[-0.8,-0.95],[-0.03,-0.45],[-0.03,-0.38],[-0.71,-0.65],[-0.03,-0.15],[-0.03,-0.08],[-0.62,-0.35],[-0.03,0.15],[-0.03,0.22],[-0.53,-0.05],[-0.03,0.45],[-0.03,0.52],[-0.44,0.25],[-0.03,0.75]],"depth":0.02,"at":[0,11.55,-0.66],"turn":[42,0,0],"color":"#5f8a3a","repeat":{"count":7,"around":"y","center":[0,0,0]}},{"name":"high leaf 2","shape":"extrude","axis":"y","outline":[[0.03,0.8],[0.85,0.3],[0.03,0.59],[0.03,0.53],[0.84,0.03],[0.03,0.33],[0.03,0.27],[0.83,-0.23],[0.03,0.06],[0.03,0],[0.82,-0.5],[0.03,-0.21],[0.03,-0.27],[0.81,-0.77],[0.03,-0.47],[0.03,-0.53],[0.8,-1.03],[0.03,-0.74],[-0.03,-0.74],[-0.8,-1.03],[-0.03,-0.53],[-0.03,-0.47],[-0.81,-0.77],[-0.03,-0.27],[-0.03,-0.21],[-0.82,-0.5],[-0.03,0],[-0.03,0.06],[-0.83,-0.23],[-0.03,0.27],[-0.03,0.33],[-0.84,0.03],[-0.03,0.53],[-0.03,0.59],[-0.85,0.3],[-0.03,0.8]],"depth":0.02,"at":[0,12.08,-2.01],"turn":[2,0,0],"color":"#5f8a3a","repeat":{"count":7,"around":"y","center":[0,0,0]}},{"name":"high leaf 3","shape":"extrude","axis":"y","outline":[[0.03,0.7],[0.75,0.2],[0.03,0.48],[0.03,0.42],[0.64,-0.08],[0.03,0.2],[0.03,0.14],[0.53,-0.36],[0.03,-0.08],[0.03,-0.14],[0.42,-0.64],[0.03,-0.36],[0.03,-0.42],[0.31,-0.92],[0.03,-0.64],[-0.03,-0.64],[-0.31,-0.92],[-0.03,-0.42],[-0.03,-0.36],[-0.41,-0.64],[-0.03,-0.14],[-0.03,-0.08],[-0.52,-0.36],[-0.03,0.14],[-0.03,0.2],[-0.63,-0.08],[-0.03,0.42],[-0.03,0.48],[-0.74,0.2],[-0.03,0.7]],"depth":0.02,"at":[0,11.64,-3.33],"turn":[-42,0,0],"color":"#5f8a3a","repeat":{"count":7,"around":"y","center":[0,0,0]}},{"name":"low leaf 1","shape":"extrude","axis":"y","outline":[[0.03,0.75],[0.45,0.25],[0.03,0.52],[0.03,0.45],[0.54,-0.05],[0.03,0.22],[0.03,0.15],[0.63,-0.35],[0.03,-0.08],[0.03,-0.15],[0.72,-0.65],[0.03,-0.38],[0.03,-0.45],[0.81,-0.95],[0.03,-0.68],[-0.03,-0.68],[-0.8,-0.95],[-0.03,-0.45],[-0.03,-0.38],[-0.71,-0.65],[-0.03,-0.15],[-0.03,-0.08],[-0.62,-0.35],[-0.03,0.15],[-0.03,0.22],[-0.53,-0.05],[-0.03,0.45],[-0.03,0.52],[-0.44,0.25],[-0.03,0.75]],"depth":0.02,"at":[0,11.15,-0.84],"turn":[8,0,0],"color":"#4c7531","repeat":{"count":7,"around":"y","center":[0,0,0]}},{"name":"low leaf 2","shape":"extrude","axis":"y","outline":[[0.03,0.8],[0.85,0.3],[0.03,0.59],[0.03,0.53],[0.84,0.03],[0.03,0.33],[0.03,0.27],[0.83,-0.23],[0.03,0.06],[0.03,0],[0.82,-0.5],[0.03,-0.21],[0.03,-0.27],[0.81,-0.77],[0.03,-0.47],[0.03,-0.53],[0.8,-1.03],[0.03,-0.74],[-0.03,-0.74],[-0.8,-1.03],[-0.03,-0.53],[-0.03,-0.47],[-0.81,-0.77],[-0.03,-0.27],[-0.03,-0.21],[-0.82,-0.5],[-0.03,0],[-0.03,0.06],[-0.83,-0.23],[-0.03,0.27],[-0.03,0.33],[-0.84,0.03],[-0.03,0.53],[-0.03,0.59],[-0.85,0.3],[-0.03,0.8]],"depth":0.02,"at":[0,10.83,-2.26],"turn":[-32,0,0],"color":"#4c7531","repeat":{"count":7,"around":"y","center":[0,0,0]}},{"name":"low leaf 3","shape":"extrude","axis":"y","outline":[[0.03,0.7],[0.75,0.2],[0.03,0.48],[0.03,0.42],[0.64,-0.08],[0.03,0.2],[0.03,0.14],[0.53,-0.36],[0.03,-0.08],[0.03,-0.14],[0.42,-0.64],[0.03,-0.36],[0.03,-0.42],[0.31,-0.92],[0.03,-0.64],[-0.03,-0.64],[-0.31,-0.92],[-0.03,-0.42],[-0.03,-0.36],[-0.41,-0.64],[-0.03,-0.14],[-0.03,-0.08],[-0.52,-0.36],[-0.03,0.14],[-0.03,0.2],[-0.63,-0.08],[-0.03,0.42],[-0.03,0.48],[-0.74,0.2],[-0.03,0.7]],"depth":0.02,"at":[0,9.77,-3.23],"turn":[-66,0,0],"color":"#4c7531","repeat":{"count":7,"around":"y","center":[0,0,0]}},{"name":"coconut","shape":"sphere","size":[0.24,0.28,0.24],"at":[0,10.72,-0.25],"color":"#7f9440","repeat":{"count":7,"around":"y","center":[0,0,0]}}]
Banana: 2.5 to 4 high, 7 broad leaves from thin extrudes that bend outward, a bunch on a bent stem. Flowers, hedge, bush: many small spheres in repeat.
Many trees of one kind: make one, then place_asset with "more" and different "turn". A trunk may begin up to 1 m under the ground (so may the posts of a billboard), so that no gap shows on a slope. Keep a tree under 9000 triangles, for it stands there many times.`,
  house: `A HOUSE, SHOP, TEMPLE OR ANY BUILDING, FREE OR FROM PHOTOS. "what":"house"
1. look_at_place first when it takes the place of a real one: it gives length, width, floors, corners and direction of that house. Build it in this size, its front to -z. 2. A floor is 3 m high, a door 0.9 to 1.0 x 2.1, a window 1.2 x 1.2 with its lower edge at 0.9, a step 0.16 high.
Order: plinth (box 0.45 high, a little larger than the walls); one "room" for each floor, with its doors and windows as "openings", so that people can walk in; or plain boxes for a house that stays closed; roof; then doors, windows, veranda, details.
Roofs: flat concrete: slab 0.12 thick that reaches out 0.4, and a low wall 0.9 around it. Sloped tiles: two extrudes, axis z or x, as a thin bent sheet with an angle of 25 to 35 degrees, red-brown "#8f3f2a", with "repeat" of half-hidden thin cylinders as rows of tiles, and a ridge. Kerala style: several roofs above each other, gable with wooden slats, veranda with round pillars (lathe).
Windows: a frame that stands out 3 cm, glass behind it ("glass" over a dark box, or dark blue-grey shiny), bars, a sunshade slab above. Doors: wood with two or three panels. Never draw windows only as flat dark boxes that lie in the wall: let them stand out or lie back by 3 cm.
What makes it that very house: its colours (wall, a second colour for the bands), railings of the balcony (repeat), water tank on the roof, stairs outside, name board (sign), gate and wall, plants in pots, bulbs with glow, an electric meter, dish antenna.
INSIDE, when it has rooms: people look around there, so furnish it. Living room 4 x 4 m: sofa, low table, lamp with glow, rug as a box 1 cm thick, shelf, pictures (signs with "art"), curtains beside the windows. Kitchen: counter 0.9 high along a wall, sink, stove, pots. Bedroom: bed 2.0 x 1.6 x 0.5, wardrobe. Inner walls are boxes 0.1 thick with a gap of 1 m, 2.1 high, for the way through. Leave free ways of 0.9 m. Each floor is a room of its own on top of the one below ("at" y = height of the lower one), without "ceiling" in the lower one where the stairs go up. Stairs: boxes in "repeat", each 0.17 higher and 0.28 farther, 0.95 wide. look_at_asset with "view":"inside" and "floor" shows each floor.
On a slope the game itself puts a foundation under a house and a short ramp to its door. At most ${TRIANGLES / 1000} thousand triangles; 60 to 200 parts are normal.
At night the walls inside of each "room", its glass and everything with "finish":"glow" shine warm: hang a lamp into every room. Windows that are no opening of a room need the name "window" to shine.
Then place_asset with "house": its number from look_at_place. That puts it on the middle of the real house, with its front to the road, and the plain one goes away. Look at it with look_at_place: the blue outline has to cover the old one.
${example('house')}`,
  shop: `A SHOP LIKE THE REAL ONE, TO FIND AND TO WALK INTO. "what":"shop"
The roads here are the real roads, so a shop stands in the game where it stands in life, and people who find it here can go to the real one.
1. Ask: Is it your own shop (or does its owner agree)? Where is it: are you standing there in the game now, or do you have its coordinates? Photos of the front, the sign, and the inside. What may everybody read: name, what you sell, hours, phone, website.
2. look_at_place there with radius 40. Is the shop a house with a number on the map? Then build it in the size of that house. Else 3 to 5 m wide and 3 to 6 m deep, 3 m high.
3. make_asset:
- one "room", front with an opening: "shutter" for shops of an Indian street (nearly the whole front open), "glass" beside a "door" for a dress shop, a phone shop or a cafe
- a flat roof with a low edge, or a sheet of metal that reaches 1 m over the front; a step; an awning with stripes
- the name board as a "sign" over the front, as wide as the front: the true name in the true colours, in the language of the sign on the photo, "lit":true. A second one that stands out from the wall, across to the street, "turn":[0,90,0] and "double":true
- logo: draw it with "art", or "picture":"full" for the real file
- a shop window or a counter: what is in front decides whether people come in
4. Inside, for people walk in: shelves along the walls with goods in "repeat" and three or four colours, a counter with a till, lamps with glow (the room shines at night), a mirror, a price board as a "sign" ("Tea 12 · Coffee 20"), a poster, two chairs. What the shop is known for stands in the middle. Dress shop: rails as thin cylinders with clothes as flat soft boxes in "repeat", two dolls without faces. Restaurant: tables 0.75 high with chairs around, menu board, kitchen counter at the back. Phone shop: glass counter with small dark boxes. Leave ways of 1 m.
5. Look at it: "view":"front", then "inside". Can one read the sign? Can one walk in and around?
6. place_asset with "public": true (a shop is for everybody): with "house": its number when it takes the place of a real house, else "roadside":"facing_road". 7. write_card with what people may read. 8. Offer a billboard at the main road that leads to it.
Keep a shop under 25 thousand triangles. Never make a shop of somebody else look like the real one without their yes, and no false offers.
A start for a small tea shop, 4 x 3.5 m:
[{"name":"room","shape":"room","size":[4,2.9,3.5],"color":"#cfa75a","inside_color":"#dfe8dc","floor_color":"#8f4f3c","openings":[{"side":"front","at":0,"width":3.2,"height":2.3,"fill":"shutter","color":"#3f6f8f"},{"side":"back","at":1.2,"fill":"door"}]},
{"name":"roof","shape":"box","size":[4.5,0.12,4.6],"at":[0,2.95,-0.45],"color":"#8d8a84","finish":"matte"},
{"name":"name board","shape":"sign","size":[3.9,0.55],"at":[0,2.6,-2.08],"color":"#9c1f1f","border":"#f2c318","lit":true,"lines":[{"text":"RAVI TEA STALL","size":2,"color":"#fff4d6"},{"text":"Tea · Coffee · Snacks","size":1,"color":"#f2c318"}]},
{"name":"counter","shape":"box","size":[1.9,0.95,0.5],"at":[-0.8,0.53,-1.0],"color":"#7a5636","finish":"matte"},
{"name":"counter top","shape":"box","size":[2.0,0.04,0.6],"at":[-0.8,1.02,-1.0],"color":"#b9bcc0","finish":"metal"},
{"name":"shelf","shape":"box","size":[2.2,0.03,0.3],"at":[-0.7,1.0,1.42],"color":"#7a5636","finish":"matte","repeat":{"count":4,"step":[0,0.4,0]}},
{"name":"jar","shape":"cylinder","radius":0.07,"height":0.2,"at":[-1.6,1.12,1.42],"color":"#c98b3a","finish":"satin","repeat":{"count":7,"step":[0.3,0,0]}},
{"name":"price board","shape":"sign","size":[0.9,0.7],"at":[1.35,1.7,1.57],"color":"#20302a","lines":[{"text":"Tea 12"},{"text":"Coffee 20"},{"text":"Banana fry 15"}]},
{"name":"bulb","shape":"sphere","radius":0.05,"at":[0,2.6,0],"color":"#fff0c0","finish":"glow"},
{"name":"bench","shape":"box","size":[1.3,0.05,0.3],"at":[0.9,0.5,-0.1],"color":"#6e4526","finish":"matte"},
{"name":"bench leg","shape":"box","size":[0.05,0.45,0.28],"at":[0.35,0.27,-0.1],"color":"#6e4526","finish":"matte","repeat":{"count":2,"step":[1.1,0,0]}}]`,
  billboard: `A BILLBOARD OR SIGN AT THE ROAD. "what":"billboard"
Who drives by has three seconds: one thing to say, at most seven words, letters as large as the board allows, strong contrast (light on dark or dark on light), one picture.
Sizes: large board 6 x 3 m on two posts, its lower edge 2.6 m over the ground; small board 2.4 x 1.6, lower edge 1.8; board on one leg beside a shop 1.2 x 0.8; banner over the door 3 x 0.6.
One "sign" with a "name", "double":true so that both directions see it, and posts behind or beside it. "picture":"left" or "full" keeps the place for a photo or a logo (add_picture), or draw with "art". "lit":true for the night, with two small lamps above.
A start:
[{"name":"post","shape":"cylinder","radius":0.09,"from":[2.2,0,0],"to":[2.2,5.7,0],"mirror":"x","color":"#6f7478","finish":"metal"},
{"name":"poster","shape":"sign","size":[6,3],"at":[0,4.15,-0.16],"color":"#123a5a","picture":"left","double":true,"lit":true,"lines":[{"text":"RAVI TEA STALL","size":1.6},{"text":"200 m on the left","size":1,"color":"#f2c318"}]},
{"name":"edge","shape":"box","size":[6.16,0.08,0.1],"at":[0,2.62,-0.16],"color":"#c9ccd0","finish":"metal","repeat":{"count":2,"step":[0,3.06,0]}}]
With "double" let the posts end beside or below the writing, or they stand in front of it on the back.
Then place_asset near the road with "roadside":"facing_traffic", best 100 to 300 m before the shop, where the road is straight. write_card with "leads_to": the place of the shop, so that people can go there. Say the true distance and side on the board: look_at_place shows both.
One or two boards for a shop are enough. Not in front of a temple, mosque, church, school or somebody's house. Only for what the player may advertise; nothing for children's harm, no false promises.`,
  avatar: `AN AVATAR: THE BODY OF THE PLAYER
First the words, they do most of the work: body {"shape":"man"|"woman"|"neutral","height":1.2 to 2.1,"build":-1 to 1}, skin, face {"eyes","beard","glasses"}, hair {"style","color"}, top {"kind","color","second","pattern","sleeves"}, bottom, shoes, bag, hat. Real clothes are never pure black, white or red: "#26282d", "#ece7da", "#a5342c".
From a photo of the player: take over build, skin (the tone between light and shadow), hair, beard, glasses, and the clothes with their true colours. Say kindly what you chose. Only for the player or with the consent of the person; no faces of famous people.
THE BODY FOR "wear", in metres, standing, arms down, 1.74 high. x = its right, front = -z, feet on 0:
top of the head 1.76, with short hair 1.78; middle of the head [0,1.65,0.005], the head is 0.18 broad, 0.24 deep and 0.24 high; around the forehead at y 1.71 it reaches from z -0.08 to 0.12; ears [0.09,1.64,0.01]; chin 1.53; neck [0,1.49,0.02] radius 0.062; shoulders [0.163,1.39,0.012]; chest: 0.36 broad, 0.26 deep at y 1.3, its front at z -0.125, its back at 0.136 (with the backpack 0.285: set "bag":{"kind":"none"} for wings or a cape); belly y 1.06, 0.35 broad; hips y 0.95, 0.38 broad, 0.27 deep; elbow [0.231,1.11,0.012]; wrist [0.29,0.87,0.012]; hand [0.305,0.8,0.01]; knee [0.09,0.495,0]; ankle [0.09,0.09,0]; the shoe reaches from z 0.1 to -0.21.
Each worn part has "on": ${ON.join(', ')}. It moves with that place, so one thing over two places is cut in two: a long coat = a part on hips and parts on each thigh. Build 1 to 2 cm outside of the body. "mirror":"x" gives the other arm or leg its own, which moves with that one.
Look at the pictures: nothing may float, and the face must stay free.`,
  outfit: `CLOTHES AND THINGS TO WEAR
Ready words first (top, bottom, shoes, hat with colours and patterns), see "avatar" for them and for the exact places of the body. Then "wear" for what is special. To design another outfit for an avatar that exists: change_avatar with "as_new":"Name of the outfit".
Ideas with their shapes: crown: torus axis y, radius 0.1, at [0,1.715,0.02], with cones in repeat around y. Cape: an extrude or tubes on chest from y 1.42 down to 0.5 behind z 0.155, "scale" thin. Armour: lathe or soft boxes on chest, capsules on right_upper_arm and right_thigh with "mirror":"x". Sari: ready as it is: "top":{"kind":"sari","color" (blouse),"second" (its hems)}, "bottom":{"kind":"long_skirt","color" (the cloth),"second" (its edge),"pattern":"border"}, hair braid or bun, sandals, "bag":{"kind":"none"}; never build its fold yourself, only jewellery. Garland: torus on chest, leaning to the front. Belt: torus axis y on hips, radius 0.155, tube_radius 0.015, at [0,0.97,0.01], "scale" [1.23,0.9,0.93]. Wings on chest, each of 6 to 9 long flat eggs; mirror x. Watch on left_forearm, bag over the shoulder on hips with its strap on chest, headphones on head, tool belt on hips, instrument on the back on chest.
Writing on clothes, such as a name and a number: a "sign" on chest in the colour of the shirt, size [0.2,0.24], on the back at [0,1.26,0.15] with "turn":[0,180,0] ("bag":{"kind":"none"}), in front at [0,1.28,-0.14]. Team or school clothes: pattern stripes, bands, checks or border with two colours, and a badge as a thin cylinder (axis z) at [0.09,1.32,-0.135] on chest.`,
  place: `MAKE A REAL PLACE BETTER FROM PHOTOS, VIDEOS OR WORDS
The game draws the real Earth out of public data. Houses are plain there, and many are missing. What you send corrects the map for everybody.
1. Ask where the photos were taken: "here" (the player stands there), coordinates, or the place that the photo file says (its GPS data, if you can read them). Ask once whether the photos are the player's own: you need that for "rights": true. From a video take one sharp picture for each side of the place.
2. look_at_place at that spot with radius 60 to 120. Every house has a number, and its corners, floors and roof are listed.
3. Compare. In which direction does the photo look? Find two things that are on both (a road bend, a pond, the order of the houses). Say what you are sure of, and ask when you are not.
4. improve_place with what is wrong or missing: floors, height and roof of the houses that one sees; houses that are missing (with their size, next to known ones); small roads and paths with their surface; ponds; fields with their crop: that changes the plants that grow there. Count floors by rows of windows, 3 m each.
5. What people know the place by deserves its own model: temple, school, shop, statue, big tree, gate, well, bus stop. read_guide "house", "shop", "tree" or "stall", make_asset from the photos, then place_asset at its true place, with "instead_of_house": true when it is a house.
6. look_at_place again. Tell the player in two sentences what is better now, and what photo would help next (for example the back side of the school).
Never put in names of private people, number plates, or persons who were on the photos. Never copy from Google Maps, Street View or another company's map.
Files, for an AI that can run commands: drone pictures north up as "file":"picture", heights as "file":"height" (GeoTIFF, .asc, .hgt, a GPX track), a map as "file":"map" (GeoJSON).`,
}
Object.assign(ABOUT, GUIDE)
export const TOPICS = Object.keys(ABOUT)
export const guide = about => about ? ABOUT[about] : BASICS
/// The first thing that an AI gets to know about this server. The first 500 letters have to be enough.
export const INSTRUCTIONS = `You make 3D things for the game Real Earth. You decide the look, the game makes them work. Driven: car, truck, van, auto, bus, boat. Ridden: bicycle, motorbike. Flown: helicopter, balloon, glider, ONLY SMALL ONES; large aircraft just stand there: tell the player. Alive: animals, birds; they hunt ("hunts") or follow ("pet"). Held: gun. Houses have rooms to enter, lit at night. Trees and statues just stand there. They work only with the right part names: ALWAYS call read_guide with "about" (car, pet, hunter...) before make_asset.
It is a walk on the real Earth. Besides things you make shops and billboards at real roads, an avatar with its clothes, and better real places from photos.
- "Make me a bus": read_guide "bus", make_asset, look at the picture, read what it can do, change_asset two or three times. It appears in "My assets" in the game by itself.
- "A dinosaur that hunts", "a dog that follows me": read_guide "hunter" or "pet", make_asset with "hunts" or "pet", then place_asset: things come alive in the world. A boat must be placed on water.
- "Make me a helicopter": read_guide "helicopter", "balloon" or "glider". "Make me an airliner I can fly": say that only small ones fly in this game (helicopter, hot air balloon, motor glider), and offer one.
- An older car or animal that only stands there: change_asset with only its "id" makes it work.
- "Put it here", "plant ten palms along this road": first ask "Public or private?", then place_asset with "public": true (everybody who comes there sees it) or false (only the player). It stands there for good. take_away removes it.
- "My friends do not see it", "make it public", "only for me": list_assets says which place is public or private; place_asset with "move" and "public" changes it.
- "Put my shop into the game", "advertise my shop": read_guide "shop" or "billboard", make_asset, place_asset "house" or "roadside", write_card (phone, offer, website), add_picture for a logo or poster.
- "Make me an avatar", "design an outfit": read_guide "avatar" or "outfit", make_avatar, change_avatar. The player has it on at once.
- "Here are photos of my village", "this house has two floors": read_guide "place", look_at_place, improve_place, and models of special buildings with make_asset and place_asset "instead_of_house".
- "What did I make?": list_assets.
Call read_guide first. Metres, y up, front = -z. Places are degrees, turn 0 = north, 90 = east. Without coordinates a place means where the player stands now.
Put things into the world or change the map only when the player wants that. Tell the player in one or two sentences what you made and where it is. Do not paste recipes into the chat. When something would make it better, offer one next step.${HELLO}`

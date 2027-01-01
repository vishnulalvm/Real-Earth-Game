// What an AI reads before it builds. Written for a model that sees nothing else: numbers first, then how to make it look good.
import { PARTS, TRIANGLES } from './limits.mjs'
import { PLAN } from './build.mjs'

const BASICS = `HOW THINGS ARE BUILT HERE
All numbers are metres, real size. x = right, y = up, z = back. THE FRONT LOOKS TO -z: a headlight is at negative z, a tail light at positive z. The ground is y = 0. Build around x = 0, z = 0.
You send a list of parts. Each part is one shape with a place ("at" = its middle), a colour and a finish. At most ${PARTS} parts and ${TRIANGLES / 1000} thousand triangles; 25 to 90 parts are normal. A phone draws it.

HOW TO WORK
1. Write down the real size and the few big volumes. 2. make_asset. It answers with four pictures and with notes about mistakes. 3. Look at the pictures as a critic: is the outline right from the side and from the front? Do parts float or stick through? 4. change_asset (edit, add, remove), two or three rounds. Each version goes to the player at once and replaces the one before.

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
- No letters: there is no shape for text.
- Do not build a ground, a base or a shadow.

REAL SIZES (length x width x height): bicycle 1.75 x 0.6 x 1.05, motorbike 2.0 x 0.8 x 1.1, scooter 1.9 x 0.7 x 1.15, auto rickshaw 2.65 x 1.3 x 1.75, small car 3.7 x 1.65 x 1.5, street dog 0.95 x 0.25 x 0.6 (shoulder 0.5), goat 1.0 x 0.3 x 0.95 (shoulder 0.65), cow 2.2 x 0.6 x 1.4, chair 0.5 x 0.5 x 0.9 (seat 0.45), table 1.2 x 0.7 x 0.75, tea stall 2.0 x 1.4 x 2.3, door 2.1 high, coconut palm 12 high, a person 1.7 high.

Call read_guide again with "about" for an exact plan: bicycle, motorbike, car, auto, animal, stall.`

const B = PLAN.bicycle, M = PLAN.motorbike, [bx, by, bz] = B.hands, [mx, my, mz] = M.hands, [fx, fy, fz] = M.feet
const RIDE = `Only "what":"bicycle" and "what":"motorbike" can be ridden. The player then sits on it, so some places are fixed. Keep to them and the body fits:`
const TURNS = `The wheels turn by themselves when they have "shape":"wheel". Give "moves":"steer" to everything that turns with the handlebar (fork, stem, handlebar, grips, bell, front lamp, front mudguard, basket).`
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
  car: `A CAR (cannot be driven, it stands there). "what":"car"
Length 3.7 to 4.3, width 1.65 to 1.8, height 1.45 to 1.55 (SUV 1.7). Axles at z = -1.25 and z = 1.25, wheels radius 0.3, width 0.19, style alloy, at x = 0.74, "mirror":"x".
1. Lower body: extrude, axis x, depth = width, outline in [z,y] from the side with the nose at negative z: [-1.85,0.28],[-1.88,0.55],[-1.75,0.72],[-0.85,0.86],[1.75,0.9],[1.85,0.75],[1.85,0.3]. Cut the wheel arches into the outline: go up around each wheel with 5 to 7 points at a radius of 0.36.
2. Cabin: a second extrude, narrower (1.4), outline [-0.85,0.84],[-0.25,1.38],[1.0,1.42],[1.6,0.9]. Body colour for the roof only (a thin extrude on top); the cabin itself dark glass colour "#1d2429", finish shiny. Then pillars as thin tubes in body colour.
3. Dark strip along the bottom, bumpers as soft boxes, headlamps (finish glow, "#fff4d6") and a dark grille in front, red lamps at the back, mirrors at [0.88,0.95,-0.6] with "mirror":"x", door lines as boxes 6 mm thin and dark, door handles, number plates "#e9e9e4".`,
  auto: `AN AUTO RICKSHAW (cannot be driven, it stands there). "what":"auto"
Length 2.65, width 1.3, height 1.75. One small wheel in front at [0,0.2,-0.95], two at the back at x = 0.52, z = 0.75, "mirror":"x"; radius 0.2, width 0.1, style disc.
The side decides: a rounded nose that leans back, an open side without doors, a soft black roof that goes down at the back.
1. Floor: box [1.15,0.06,1.9] at [0,0.36,-0.05]. 2. Nose: extrude, axis x, depth 0.95, outline [z,y] [-1.18,0.42],[-1.24,0.62],[-1.12,0.95],[-0.92,1.0],[-0.82,0.36], and a half round mudguard over the front wheel. 3. Windscreen: glass in a dark frame from [y 0.98, z -1.0] to [y 1.55, z -0.72], width 1.05. 4. Back body: from z 0.3 to 1.3, y 0.36 to 0.95, width 1.25, upper edge a little in. 5. Roof, black, matte: extrude along x, width 1.22, a bent sheet: outline [-0.85,1.56],[-0.6,1.68],[0.6,1.72],[1.15,1.6],[1.3,1.0],[1.24,1.0],[1.08,1.54],[0.6,1.66],[-0.6,1.62],[-0.84,1.51]; close its sides at the back with a thin panel (extrude, axis x, depth 0.02) at x 0.6, "mirror":"x". 6. Two roof pillars at each side, dark. 7. Seats: driver's at z -0.35, y 0.62; bench behind at z 0.55, y 0.62 with a back rest. 8. Handlebar at [0,0.98,-0.62], one or two headlamps in front at y 0.75 (glow), orange turn lamps, red lamps behind, mirrors, number plate, a yellow or white stripe along the side.
In Kerala it is black below with a yellow roof or body, in other places green and yellow.`,
  animal: `AN ANIMAL THAT STANDS (it does not move). "what":"dog", "cow" or "other"
Head to -z. No boxes. Build with tubes that have radii: they become smooth flesh.
Street dog, shoulder 0.5 high: body tube [[0,0.425,-0.24],[0,0.415,-0.12],[0,0.44,0.1],[0,0.45,0.25]] radii [0.095,0.118,0.09,0.082], "scale":[0.85,1,1] (deep chest in front, thin belly). Neck tube [[0,0.43,-0.17],[0,0.5,-0.3],[0,0.585,-0.375]] radii [0.1,0.085,0.062]. Head sphere size [0.14,0.13,0.17] at [0,0.61,-0.4]; muzzle capsule from [0,0.595,-0.42] to [0,0.58,-0.545], radius 0.05, radius2 0.036; nose a black shiny sphere size [0.042,0.03,0.028] at [0,0.598,-0.548]; ears as thin triangles (extrude, axis z, depth 0.02) at [0.05,0.66,-0.375], they stand or fold; eyes radius 0.012 at [0.045,0.632,-0.462]; ears and eyes with "mirror":"x".
Front leg tube [[0.06,0.42,-0.19],[0.07,0.25,-0.185],[0.07,0.04,-0.2]] radii [0.06,0.03,0.022], "mirror":"x", paw as an egg at [0.07,0.02,-0.215]. Hind leg bends: [[0.06,0.42,0.22],[0.075,0.28,0.17],[0.07,0.17,0.28],[0.07,0.04,0.26]] radii [0.082,0.05,0.025,0.021]. Tail tube that curls up.
Lighter fur on belly, muzzle and paws; one or two spots as spheres of nearly the roundness of the body, pushed in until only a few millimetres stand out. When a spot looks like a plate or like a hole in the picture, push it in or out a little.
A goat: shoulder 0.65, the same plan 1.3 times as large with a straight back and a deeper belly, neck more upright, long ears that hang down (tubes with radii, flat by "scale"), horns as tubes that bend back, a beard, a short tail that stands up, dark hooves.
A cow: the same plan, shoulder 1.3, body 1.5 long with radius up to 0.33 and a straight back, hump and dewlap for an Indian one, horns as bent tubes with radii, ears to the side, udder, hooves dark.`,
  stall: `A TEA STALL, SHOP OR SMALL BUILDING. "what":"other"
Width (x) 2.0 to 2.6, depth (z) 1.2 to 1.6, height 2.3. The open side with the counter looks to -z.
1. Four posts radius 0.03 to 0.04, 2.0 high, "mirror":"xz". 2. Counter: box body 0.9 high in painted wood with planks (repeat of thin boxes), a top plate that reaches 5 cm out. 3. Roof: a sheet that leans to the front, 20 to 30 cm wider than the stall on each side; corrugated metal = repeat of half-hidden cylinders along x, or striped cloth = repeat of boxes in two colours. 4. Back wall and a shelf with glass jars (lathe, glass, with biscuits inside), stacked tea glasses (repeat). 5. On the counter: stove (black box or drum), a big kettle (lathe with "smooth":true, metal, spout as a tube with radii, handle as a part of a torus). 6. In front: a bench 0.45 high, a stool, a bin. 7. One bulb with finish glow, a board above without letters, bananas or packets hanging from the front edge.
Use worn colours: blue-green "#3f7f7a", faded red "#a5483a", wood "#7a5636", rusty metal "#8a6a55".`,
}
export const TOPICS = Object.keys(ABOUT)
export const guide = about => about ? ABOUT[about] : BASICS
/// The first thing that an AI gets to know about this server. The first 500 letters have to be enough.
export const INSTRUCTIONS = `Makes 3D things for the game Real Earth, a walk on the real Earth. When the player asks for a thing ("make me a red bicycle"), build it from simple parts with make_asset. It appears in "My assets" on the player's phone by itself, and a bicycle or motorbike can be ridden. Call read_guide first (and again with "about" for bicycle, motorbike, car, auto, animal, stall), then make_asset, look at the picture it gives back, and improve the thing with change_asset two or three times. Metres, y up, front = -z.
Tell the player in one or two sentences what you made and where it is: menu, My assets, then tap it to put it on the ground. Do not paste the recipe into the chat.`

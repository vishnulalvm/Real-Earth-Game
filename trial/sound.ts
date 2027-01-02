/** A page to hear every sound by itself. With #check it calculates them all without a loudspeaker, draws them, and measures them. Not part of the page. */
import { createSound, hasHorn, type Air, type Animal, type Deed, type Ground, type Part, type Passing, type Scene, type Sound, type Vehicle, type Voice, type Work } from '../src/sound/sound'
import { voiceOf, WHO, type Who } from '../src/sound/voices'
import { VEHICLES } from '../src/sound/motors'

const sound = createSound(), all = document.querySelector<HTMLElement>('#all')!; let number = 0, ground = false, before: Scene = 'earth'
addEventListener('pointerdown', sound.wake); addEventListener('keydown', sound.wake)
const wait = (ms: number) => new Promise((f) => setTimeout(f, ms))
const group = (title: string, text = '') => { const h = document.createElement('h2'), p = document.createElement('p'), d = document.createElement('div'); h.textContent = title; p.textContent = text; d.className = 'row'; all.append(h, ...(text ? [p] : []), d); return d }
function button(to: HTMLElement, name: string, what: string, run: (b: HTMLButtonElement) => void) { const b = document.createElement('button'), n = document.createElement('b'), t = document.createElement('div'), s = document.createElement('span'); b.type = 'button'; n.textContent = String(++number); s.textContent = what; t.append(name, s); b.append(n, t); b.onclick = () => run(b); to.append(b); return b }
function slider(to: HTMLElement, name: string, value: number, change: (v: number) => void) { const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('output'); Object.assign(i, { type: 'range', min: 0, max: 1, step: 0.01, value }); const go = () => { o.textContent = `${Math.round(+i.value * 100)}%`; change(+i.value) }; i.oninput = go; l.append(name, i, o); to.append(l); go(); return (v: number) => { i.value = String(v); go() } }
const volume = document.querySelector<HTMLInputElement>('#volume')!, percent = volume.nextElementSibling as HTMLOutputElement; volume.oninput = () => { sound.volume(+volume.value); percent.textContent = `${Math.round(+volume.value * 100)}%` }; percent.textContent = '100%'

// What goes on until it is stopped: only one of them at a time.
const going: HTMLButtonElement[] = [], air: Required<Air> = { wind: 0.3, rain: 0, night: 0, trees: 0.7, warm: 0.9, water: 0, morning: 0.6, homes: 0 }, jeep = { on: false, speed: 0, gas: 0, ground: 'tar' as 'tar' | 'earth', kind: 'jeep' as Vehicle, brakes: false, slip: 0 }
const press = (b: HTMLButtonElement | null) => { for (const o of going) o.setAttribute('aria-pressed', String(o === b)) }
const quiet = () => { jeep.on = false; ground = false; press(null); sound.jeep(jeep); sound.scene('ground') }
function lasting(to: HTMLElement, name: string, what: string, start: () => void) { const b = button(to, name, what, () => { if (b.getAttribute('aria-pressed') === 'true') { quiet(); return } press(b); jeep.on = false; ground = false; start() }); b.setAttribute('aria-pressed', 'false'); going.push(b); return b }
const nothing: Air = { wind: 0, rain: 0, night: 1, trees: 0, warm: 0, water: 0 }
function go() { if (ground) sound.air(air); else if (before === 'ground') sound.air(nothing); sound.jeep(jeep); requestAnimationFrame(go) }
const scene = (s: Scene) => { before = s; sound.scene(s) }

const g1 = group('Earth and flight', 'These go on until you tap them again.')
lasting(g1, 'Earth', 'a deep, very quiet tone that breathes', () => scene('earth')); lasting(g1, 'Falling', 'a soft rush of air, a little brighter with time', () => scene('falling')); lasting(g1, 'While the land is made', 'almost nothing, only the deep tone', () => scene('making'))
const g2 = group('The land is made', 'Each one is heard once, when that part begins.')
const PARTS: [Part, string, string][] = [['grid', 'Lines', 'small ticks'], ['heights', 'Hills', 'a low tone that rises'], ['picture', 'Picture', 'a soft wash'], ['water', 'Water', 'a trickle'], ['roads', 'Roads', 'a brush that draws a line'], ['houses', 'Houses', 'soft taps on wood'], ['plants', 'Plants', 'a rustle']]
for (const [p, name, what] of PARTS) button(g2, name, what, () => sound.part(p))
button(g2, 'All of them, one after another', 'do they belong together?', async () => { quiet(); scene('making'); for (const [p] of PARTS) { sound.part(p); await wait(1500) } sound.landed(); scene('ground') }); button(g2, 'Arrival', 'the feet touch the ground', () => sound.landed())
const g3 = group('Steps', 'Eight steps each time.')
for (const [on, name, what] of [['tar', 'On a road', 'dry and firm'], ['earth', 'On earth', 'a little gritty'], ['grass', 'In grass', 'soft, it brushes'], ['water', 'In water', 'it splashes a little'], ['wood', 'On wood', 'hollow']] as [Ground, string, string][]) button(g3, name, what, async () => { for (let i = 0; i < 8; i++) { sound.step(on, 0.6); await wait(540) } })
button(g3, 'Running on a road', 'the same, faster and stronger', async () => { for (let i = 0; i < 12; i++) { sound.step('tar', 1); await wait(330) } })
const g4 = group('Outdoors', 'Choose one, or move the sliders below. Birds need some seconds until they call.'), move: Partial<Record<keyof Air, (v: number) => void>> = {}
const SETS: [string, string, Partial<Air>][] = [['Morning in Kerala', 'many birds, a light wind', { morning: 1 }], ['Noon', 'few birds, wind in the trees', { morning: 0, wind: 0.45 }], ['Night', 'crickets and other insects', { night: 1, wind: 0.12 }], ['Light rain', 'single drops', { rain: 0.15 }], ['Heavy rain and wind', 'it roars', { rain: 1, wind: 0.8 }], ['Beside a river', 'water nearby', { water: 1, wind: 0.1 }], ['Cold morning in the mountains', 'few, high birds', { warm: 0.05, morning: 1, wind: 0.25 }], ['Open land in the wind', 'no trees', { trees: 0, wind: 0.8, morning: 0 }], ['A village in the morning', 'a cock, dogs and crows, far away', { homes: 1, morning: 1, wind: 0.1 }], ['A village at night', 'dogs, far away', { homes: 1, night: 1, morning: 0, wind: 0.1 }]]
let outdoors: HTMLButtonElement | null = null
for (const [name, what, s] of SETS) { const b = lasting(g4, name, what, () => { scene('ground'); ground = true; for (const [k, v] of Object.entries({ wind: 0.25, rain: 0, night: 0, trees: 0.7, warm: 0.9, water: 0, morning: 0.4, homes: 0, ...s })) move[k as keyof Air]?.(v) }); outdoors ??= b }
const g5 = document.createElement('div'); all.append(g5)
for (const [k, name] of [['wind', 'Wind'], ['rain', 'Rain'], ['trees', 'Trees around'], ['water', 'Water nearby'], ['night', 'Day to night'], ['morning', 'Early morning'], ['homes', 'Houses around'], ['warm', 'Cold to warm']] as const) move[k] = slider(g5, name, air[k], (v) => { air[k] = v })
g5.addEventListener('input', () => { if (!ground) { press(outdoors); scene('ground'); ground = true } })
const g6 = group('Thunder'); button(g6, 'Near', '400 metres', () => sound.thunder(400)); button(g6, 'In between', '3 kilometres', () => sound.thunder(3000)); button(g6, 'Far', '9 kilometres', () => sound.thunder(9000))
const g7 = group('Vehicles', 'Start one, then move the two sliders. Let it stand still first and you hear it start.')
const ABOUT: Record<Vehicle, [string, string]> = { jeep: ['Jeep', 'an old, warm diesel'], motorbike: ['Motorbike', 'one large cylinder, single thumps'], bicycle: ['Bicycle', 'it ticks when nobody pedals: gas at 0'], car: ['Car', 'a hum'], auto: ['Auto', 'thin, and it rattles'], van: ['Van', 'like the jeep, a little higher'], truck: ['Truck', 'deep, with a hard knock'], bus: ['Bus', 'deep; its brakes let out air when it stops'], boat: ['Boat', 'it breathes out under the water'], helicopter: ['Helicopter', 'the blades beat the air, a turbine sings'], balloon: ['Balloon', 'silent; with gas its flame roars'], glider: ['Motor glider', 'it drones; faster and without gas only the wind'] }
for (const v of VEHICLES) lasting(g7, ...ABOUT[v], () => { scene('ground'); jeep.on = true; jeep.kind = v })
const tap = (name: string, what: string, run: () => void) => button(g7, name, what, run)
tap('On earth or on a road', 'changes the wheels', () => { jeep.ground = jeep.ground === 'tar' ? 'earth' : 'tar' }); tap('The wheels slide', 'for one second, while it goes fast', async () => { jeep.slip = 1; jeep.brakes = true; await wait(1000); jeep.slip = 0; jeep.brakes = false })
const g8 = document.createElement('div'); all.append(g8); const faster = slider(g8, 'Speed', 0, (v) => { jeep.speed = v }); slider(g8, 'Gas', 0, (v) => { jeep.gas = v }); tap('It hits something', 'from the speed it has to nothing', () => faster(0))
const g10 = group('Horns'); for (const v of VEHICLES) if (hasHorn(v)) button(g10, ABOUT[v][0], v === 'bicycle' ? 'a bell' : 'its horn', () => sound.horn(v))
const g11 = group('Others drive by', 'From the left to the right, eight metres away.'), pass = (v: Vehicle, speed = 14) => { quiet(); scene('ground'); sound.ear({ x: 0, y: 1.6, z: 0 }, 0); const from = performance.now(), car: Passing = { key: from, kind: v, x: 0, y: 0, z: -8, speed }; const go = () => { car.x = -60 + speed * (performance.now() - from) / 1000; sound.traffic(car.x < 70 ? [car] : []); if (car.x < 110) requestAnimationFrame(go) }; go() }
for (const v of VEHICLES) button(g11, ABOUT[v][0], 'it comes, and goes', () => pass(v, v === 'bicycle' ? 6 : 14))
const near = (who: Who, metres: number, more: Partial<Animal> = {}): Animal => ({ key: who, voice: voiceOf(who), x: metres * 0.3, y: 0, z: -metres, speed: 0, high: voiceOf(who).tall, pitch: 1, legs: 4, runs: true, ...more })
/** Chance decides who calls. Here it always says yes, until one has called. */
let say: Animal | null = null; const forced = { key: '', until: 0 }
const g12 = group('Animals', 'Five metres away. Tap again: no call is like the one before.'), zoo = createSound({ random: () => (say ? Math.random() * 0.02 : Math.random()) }); addEventListener('pointerdown', zoo.wake); zoo.scene('ground'); volume.addEventListener('input', () => zoo.volume(+volume.value))
const LOOK = () => { zoo.ear({ x: 0, y: 1.6, z: 0 }, 0); if (say && performance.now() > forced.until) { if (zoo.animals([say])) say = null } requestAnimationFrame(LOOK) }; LOOK()
for (const who of WHO) button(g12, who[0]!.toUpperCase() + who.slice(1), voiceOf(who).or ? 'two different voices' : `heard up to ${Math.round(voiceOf(who).reach * 5)} metres`, () => { say = near(who, 5) })
let runner: Animal | null = null; const RUN = () => { if (runner) { runner.z += runner.speed / 60; sound.ear({ x: 0, y: 1.6, z: 0 }, 0); sound.animals([runner], runner.key === 'hard'); if (runner.z > 14) runner = null } requestAnimationFrame(RUN) }; RUN()
const runs = (key: string, high: number, speed: number) => () => { quiet(); scene('ground'); runner = near('horse', 14, { key, high, speed, runs: false, voice: null }) }
button(g12, 'A cow walks by', 'its feet on earth', runs('soft', 1.35, 1.1)); button(g12, 'A horse gallops by', 'on earth', runs('soft', 1.5, 6.5)); button(g12, 'A horse gallops by', 'on a road', runs('hard', 1.5, 6.5)); button(g12, 'An elephant walks by', 'heavy', runs('soft', 2.9, 1.5))
const g13 = group('What one does'); for (const [d, name, what] of [['jump', 'Jump', 'the clothes, and the foot'], ['land', 'Land', 'after a jump'], ['splash', 'Into the water', 'a splash'], ['lie', 'Lie down', 'in the grass'], ['lamp', 'Lamps', 'a small switch'], ['take', 'Take the gun', 'metal, twice'], ['put', 'Put it down', 'quietly'], ['bag', 'The gun into the bag', 'cloth, then the zip']] as [Deed, string, string][]) button(g13, name, what, () => sound.does(d, 0.4, 'grass'))
button(g13, 'A shot', 'one\'s own', () => sound.gun(0)); button(g13, 'A shot', '90 metres away, on the left', () => { sound.ear({ x: 0, y: 1.6, z: 0 }, 0); sound.gun(90, { x: -90, y: 0, z: 0 }) })
const g9 = group('Work on the farm')
for (const [w, name, what] of [['dig', 'Dig', 'the hoe goes into the earth'], ['sow', 'Sow', 'seeds fall'], ['water', 'Water', 'water runs into the field'], ['cut', 'Cut', 'two strokes with a sickle'], ['load', 'Load', 'a full sack is put down'], ['coins', 'Coins', 'a few, quietly']] as [Work, string, string][]) button(g9, name, what, () => sound.work(w))
button(group('Buttons'), 'A button', 'hardly to be heard', () => sound.click())
go()

// ---- The check: nobody has to listen for it.
type Case = [name: string, seconds: number, tick: (s: Sound, t: number, first: boolean) => void, steady?: boolean]
const out = (a: Partial<Air>, j?: Partial<typeof jeep>) => (s: Sound, _t: number, first: boolean) => { if (first) s.scene('ground'); s.air({ wind: 0, rain: 0, night: 0.5, trees: 0, warm: 0, water: 0, morning: 0, ...a }); if (j) s.jeep({ on: true, speed: 0, gas: 0, ground: 'tar', ...j }) }
const once = (f: (s: Sound) => void) => (s: Sound, _t: number, first: boolean) => { if (first) f(s) }
const drive = (kind: Vehicle, how: (t: number) => Partial<typeof jeep>) => (s: Sound, t: number, first: boolean) => { if (first) s.scene('ground'); s.jeep({ on: true, speed: 0, gas: 0, ground: 'tar', kind, ...how(t) }) }
/** Chance says yes to who shall be heard, until it has called once. */
let lucky = false
const call = (w: Who, voice: Voice = { ...voiceOf(w), or: undefined }) => { let done = false; return (s: Sound, _t: number, first: boolean) => { if (first) { s.scene('ground'); done = false } s.ear({ x: 0, y: 1.6, z: 0 }, 0); if (done) return; lucky = true; done = !!s.animals([near(w, 5, { voice })]); lucky = false } }
const hooves = (high: number, speed: number, hard = false) => (s: Sound, t: number, first: boolean) => { if (first) s.scene('ground'); s.ear({ x: 0, y: 1.6, z: 0 }, 0); s.animals([near('horse', 4, { voice: null, high, speed, x: -3 + t })], hard) }
const CASES: Case[] = [
  ['earth', 16, once((s) => s.scene('earth'))], ['falling', 9, once((s) => s.scene('falling')), true], ['making', 12, once((s) => s.scene('making'))],
  ...PARTS.map(([p]): Case => [`part ${p}`, 4, once((s) => s.part(p))]), ['landed', 4, once((s) => s.landed())],
  ...(['tar', 'earth', 'grass', 'water', 'wood'] as Ground[]).map((g): Case => [`step ${g}`, 4, (s, t) => { if (Math.round(t * 10) % 5 === 0 && t < 3.2) s.step(g, 0.6) }]), ['step tar strong', 4, (s, t) => { if (Math.round(t * 10) % 3 === 0 && t < 3.2) s.step('tar', 1) }],
  ['wind light', 12, out({ wind: 0.25, trees: 0.7 }), true], ['wind strong, trees', 14, out({ wind: 1, trees: 1 }), true], ['wind strong, open', 14, out({ wind: 1 }), true], ['rain light', 10, out({ rain: 0.12 }), true], ['rain middle', 10, out({ rain: 0.45 }), true], ['rain heavy', 10, out({ rain: 1 }), true], ['water', 10, out({ water: 1 }), true], ['night warm', 10, out({ night: 1, warm: 1, trees: 1 }), true],
  ['birds warm morning', 24, out({ night: 0, warm: 1, trees: 1, morning: 1 })], ['birds cold', 24, out({ night: 0, warm: 0, trees: 1, morning: 1 })],
  ['thunder 400', 12, once((s) => s.thunder(400))], ['thunder 3000', 12, once((s) => s.thunder(3000))], ['thunder 9000', 13, once((s) => s.thunder(9000))],
  ['jeep idle', 8, out({}, {}), true], ['jeep half', 8, out({}, { speed: 0.5, gas: 0.4 }), true], ['jeep full', 8, out({}, { speed: 1, gas: 1 }), true], ['jeep full, earth', 8, out({}, { speed: 1, gas: 1, ground: 'earth' }), true], ['jeep drives off', 16, (s, t, first) => out({}, { speed: Math.min(1, t / 13), gas: 0.7 })(s, t, first)],
  ...VEHICLES.flatMap((v): Case[] => [[`${v} starts`, 6, drive(v, () => ({}))], [`${v} half`, 8, drive(v, () => ({ speed: 0.25, gas: 0.3 })), true], [`${v} full`, 8, drive(v, () => ({ speed: 0.55, gas: 0.8 })), true], ...(hasHorn(v) ? [[`${v} horn`, 2, once((s) => s.horn(v))] as Case] : [])]), ['glider glides', 8, drive('glider', () => ({ speed: 0.55, gas: 0 })), true],
  ['car slides', 5, drive('car', (t) => ({ speed: Math.max(0, 0.7 - t / 6), brakes: t > 1, slip: t > 1 ? 0.9 : 0 }))], ['car hits a wall', 5, drive('car', (t) => ({ speed: t < 2 ? 0.5 : 0, gas: 0.5 }))], ['bus stops', 7, drive('bus', (t) => ({ speed: Math.max(0, 0.3 - t / 12), brakes: true }))],
  ...VEHICLES.map((v): Case => [`${v} passes`, 9, (s, t, first) => { if (first) s.scene('ground'); s.ear({ x: 0, y: 1.6, z: 0 }, 0); s.traffic([{ key: 1, kind: v, x: -60 + 14 * t, y: 0, z: -8, speed: 14 }]) }]),
  ...WHO.flatMap((w): Case[] => { const or = voiceOf(w).or; return [[`voice ${w}`, 5, call(w)], ...(or ? [[`voice ${w}, other`, 5, call(w, or)] as Case] : [])] }), ['cow walks', 6, hooves(1.35, 1.1)], ['horse gallops', 6, hooves(1.5, 6.5)], ['horse gallops, road', 6, hooves(1.5, 6.5, true)], ['elephant walks', 6, hooves(2.9, 1.5)],
  ...(['jump', 'land', 'splash', 'lie', 'lamp', 'take', 'put', 'bag'] as Deed[]).map((d): Case => [`does ${d}`, 3, once((s) => s.does(d, 0.5, 'grass'))]), ['gun', 2, once((s) => s.gun(0))],
  ['village morning', 40, out({ night: 0, warm: 1, morning: 1, homes: 1 })], ['village night', 40, out({ night: 1, homes: 1 })],
  ['click', 1, once((s) => s.click())], ...(['dig', 'sow', 'water', 'cut', 'load', 'coins'] as Work[]).map((w): Case => [`work ${w}`, 3, once((s) => s.work(w))]),
  ['everything at once', 12, (s, t, first) => { out({ wind: 1, rain: 1, trees: 1, water: 1 }, { speed: 1, gas: 1, ground: 'earth' })(s, t, first); if (first || Math.abs(t - 5) < 0.05) { s.thunder(200); s.horn(); s.landed() } s.step('water', 1) }],
  ['on and off', 12, (s, t, first) => { if (first) s.scene('earth'); if (Math.abs(t - 4) < 0.05) s.scene('ground'); if (t > 4 && t < 7) out({ wind: 0.6, trees: 1, rain: 0.6 }, {})(s, t, false); if (Math.abs(t - 7) < 0.05) s.scene('earth'); if (Math.abs(t - 9) < 0.05) s.volume(0) }],
]
const db = (x: number) => +(20 * Math.log10(Math.max(1e-6, x))).toFixed(1), RATE = 48000, SIZE = 2048
function seeded(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
/** Power at each frequency, the usual quick way. */
function power(x: Float32Array, at: number): Float32Array {
  const re = new Float32Array(SIZE), im = new Float32Array(SIZE), out = new Float32Array(SIZE / 2)
  for (let i = 0, j = 0; i < SIZE; i++) { re[j] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / SIZE)); let m = SIZE >> 1; while (m >= 1 && j & m) { j ^= m; m >>= 1 } j |= m }
  for (let n = 2; n <= SIZE; n <<= 1) for (let k = 0; k < n / 2; k++) { const c = Math.cos(-2 * Math.PI * k / n), s = Math.sin(-2 * Math.PI * k / n); for (let i = k; i < SIZE; i += n) { const j = i + n / 2, r = re[j]! * c - im[j]! * s, q = re[j]! * s + im[j]! * c; re[j] = re[i]! - r; im[j] = im[i]! - q; re[i]! += r; im[i]! += q } }
  for (let i = 0; i < SIZE / 2; i++) out[i] = (re[i]! ** 2 + im[i]! ** 2) / (SIZE * SIZE * 0.375) * 2; return out
}
/** How the ear weighs low and high tones when they are quiet (curve A). */
const ear = (f: number) => { const q = f * f, a = (12194 ** 2 * q * q) / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2)); return (a * 1.259) ** 2 }
const EARS = Float32Array.from({ length: SIZE / 2 }, (_, i) => ear(i * RATE / SIZE)), BANDS = [120, 500, 2000, 5000, 24000]
async function check([name, seconds, tick, steady]: Case) {
  const ctx = new OfflineAudioContext(2, RATE * seconds, RATE), chance = seeded(7), s = createSound({ context: ctx, random: () => { if (!lucky) return chance(); lucky = false; return 0 } }); s.wake(); tick(s, 0, true)
  for (let i = 1; i < seconds * 10; i++) void ctx.suspend(i / 10).then(() => { tick(s, i / 10, false); void ctx.resume() })
  const from = performance.now(), b = await ctx.startRendering(), cost = (performance.now() - from) / seconds / 10, l = b.getChannelData(0), r = b.getChannelData(1), n = l.length
  let peak = 0, sum = 0, bad = 0, dc = 0, jump = 0; const mono = new Float32Array(n)
  for (let i = 0; i < n; i++) { const a = l[i]!, c = r[i]!; if (!Number.isFinite(a + c)) bad++; peak = Math.max(peak, Math.abs(a), Math.abs(c)); sum += a * a + c * c; dc += a; mono[i] = (a + c) / 2; if (i > 1) jump = Math.max(jump, Math.abs(l[i]! - 2 * l[i - 1]! + l[i - 2]!)) }
  const pic = document.createElement('canvas'), W = 230, H = 96, g = pic.getContext('2d')!, img = g.createImageData(W, H), bands = BANDS.map(() => 0); pic.width = W; pic.height = H; let loudest = 0, heard = 0, frames = 0; const windows: number[] = []
  // Steps of a quarter, or a sound that beats as fast as the windows go would seem to swing.
  for (let at = 0; at + SIZE <= n; at += SIZE / 4) { const p = power(mono, at); let a = 0; for (let i = 1; i < p.length; i++) { a += p[i]! * EARS[i]!; bands[BANDS.findIndex((f) => i * RATE / SIZE < f)]! += p[i]! } loudest = Math.max(loudest, a); heard += a; frames++; windows.push(a) }
  for (let x = 0; x < W; x++) { const p = power(mono, Math.floor(x / W * (n - SIZE))); for (let y = 0; y < H; y++) { const f = 40 * 300 ** (1 - y / H), i = Math.max(1, Math.round(f * SIZE / RATE)), v = Math.max(0, Math.min(1, (10 * Math.log10(p[i]! + 1e-12) + 100) / 60)), o = (y * W + x) * 4; img.data[o] = 255 * v ** 1.5; img.data[o + 1] = 255 * v ** 2.5; img.data[o + 2] = 90 * Math.sin(Math.PI * v) + 160 * v ** 4; img.data[o + 3] = 255 } }
  g.putImageData(img, 0, 0); const box = document.createElement('div'); box.append(name, pic); document.querySelector('#pictures')!.append(box)
  const whole = bands.reduce((a, b) => a + b, 0) || 1, half = windows.slice(Math.floor(windows.length * 0.5)).map((_, i, a) => a.slice(i, i + 48)).filter((a) => a.length === 48).map((a) => a.reduce((x, y) => x + y) / 48), edge = (x: number, y: number) => { let m = 0; for (let i = x; i < y; i++) m = Math.max(m, Math.abs(l[i]!), Math.abs(r[i]!)); return db(m) }
  s.dispose()
  return { name, peak: db(peak), rms: db(Math.sqrt(sum / 2 / n)), ear: +(10 * Math.log10(heard / frames + 1e-12)).toFixed(1), earMost: +(10 * Math.log10(loudest + 1e-12)).toFixed(1), swing: steady ? +(10 * Math.log10(Math.max(...half) / Math.min(...half))).toFixed(1) : null, first: edge(0, 240), last: edge(n - 240, n), jump: db(jump), dc: db(Math.abs(dc / n)), bands: bands.map((b) => Math.round(100 * b / whole)).join(' '), cpu: +cost.toFixed(2), bad }
}
/** `#check` is all of them, `#check/1/4` every fourth one from the second on, so that four pages share the work, and `#check/1/4/glider|horn` only those whose name fits. */
if (location.hash.startsWith('#check')) { const [, n = 0, of = 1] = location.hash.split('/').map(Number), only = new RegExp(decodeURIComponent(location.hash.split('/')[3] ?? '')), rows: Record<string, unknown>[] = []; all.hidden = true; for (const c of CASES.filter(([name]) => only.test(name)).filter((_, i) => i % of === n)) rows.push(await check(c)); Object.assign(window, { numbers: () => ({ rows }) }) }
document.documentElement.dataset.ready = '1'

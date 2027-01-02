/** A gun in the hand: where its shot goes, what stands in the way, both hands at it, and the light of houses at night. */
import { BoxGeometry, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera, Quaternion, Scene, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'
import { expect, test } from 'vitest'
import { lifeOf, type GunLife } from '../src/assets/life'
import { readModel } from '../src/assets/model'
import { lampsOf, lightAt, lightRooms, litOf, roomsOf } from '../src/assets/rooms'
import { createCamera, SCOPE } from '../src/person/camera'
import { READY, type Look } from '../src/person/avatar'
import { fill, type Body } from '../src/person/body'
import { createFigure, type Moves } from '../src/person/figure'
import { createGun, FAR, LOAD, LONG, toLand, type Aim } from '../src/person/gun'
import { personShape } from '../src/person/shape'

type P = { x: number; y: number; z: number }
const RIFLE: GunLife = { is: 'gun', grip: [0, 0.03, 0.03], hand2: [0, 0.085, -0.25], muzzle: [0, 0.13, -0.75] }, PISTOL: GunLife = { is: 'gun', grip: [0, 0.04, 0.015], hand2: null, muzzle: [0, 0.1, -0.205] }
const thing = (life: GunLife) => { const g = new Group(), far = life.grip[2] - life.muzzle[2]; const m = new Mesh(new BoxGeometry(0.04, 0.08, far + 0.1), new MeshStandardMaterial()); m.position.set(0, 0.1, life.muzzle[2] + far / 2); return g.add(m) }

// ---- Where a shot goes
/** A flat land, one wall that stands across the way to the north, and balls for animals. */
function range({ wall = null as number | null, balls = [] as { key: string; at: P; r: number }[], height = (() => 0) as (x: number, z: number) => number, help = 0.012, view = 'behind' as 'behind' | 'eyes' | 'above' } = {}) {
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 500), scene = new Scene(), shifts: ((x: number, z: number) => void)[] = [], did = { aimed: 0, jolts: 0, held: [] as unknown[], looked: 0, scope: [] as (P | null)[] }; camera.position.set(0, 1.6, 4)
  const person = { place: { x: 0, y: 0, z: 0 }, view, heading: 0, enabled: true, visible: true, power: 0, share: 1, eyes: (out: Vector3) => out.set(0, 1.6, 0), scope: (dir: P | null) => { did.scope.push(dir && { ...dir }); person.power = dir ? 4 : 0; person.share = dir ? 0.25 : 1 }, input: { look: (_x: number, y: number) => { did.looked += y } }, hold: (g: unknown) => { did.held.push(g) }, aim: () => { did.aimed++ }, jolt: () => { did.jolts++ }, muzzle: (out: Vector3) => out.set(0.1, 1.45, -0.7) }
  const free = (from: P, dir: P, far: number) => { if (wall === null || dir.z >= 0) return far; const d = (wall - from.z) / dir.z; return d > 0 && d < far ? d : far }
  const aim: Aim = (from, dir, far) => { let best: { key: string; far: number } | null = null; for (const b of balls) { const x = b.at.x - from.x, y = b.at.y - from.y, z = b.at.z - from.z, along = x * dir.x + y * dir.y + z * dir.z, beside = x * x + y * y + z * z - along * along; if (along <= 0 || beside > b.r * b.r) continue; const d = along - Math.sqrt(b.r * b.r - beside); if (d <= far && (!best || d < best.far)) best = { key: b.key, far: d } } return best }
  const gun = createGun({ scene, camera, ground: { height, onShift: (call) => { shifts.push(call); return () => {} } }, physics: { free } as never, person: person as never, aim, help })
  const look = (x: number, y: number, z: number) => { camera.lookAt(x, y, z); camera.updateMatrixWorld() }; look(0, 1.6, -50); return { gun, look, person, did, scene, camera, shifts, take: () => { gun.take({ thing: new Object3D(), life: RIFLE, name: 'Rifle' }); gun.update(1) } }
}
const dog = { key: 'dog', at: { x: 0, y: 1.6, z: -20 }, r: 0.4 }

test('an animal before the wall is hit, and one behind it is not', () => {
  const open = range({ wall: -30, balls: [dog] }); open.take(); const s = open.gun.shoot()!; expect(s.key).toBe('dog'); expect(s.to.z).toBeCloseTo(-19.6, 1); expect(s.from.toArray()).toEqual([0.1, 1.45, -0.7])
  const shut = range({ wall: -10, balls: [dog] }); shut.take(); const t = shut.gun.shoot()!; expect(t.key).toBeNull(); expect(t.to.z).toBeCloseTo(-10, 1)
  const two = range({ balls: [dog, { ...dog, key: 'cat', at: { x: 0, y: 1.6, z: -12 } }] }); two.take(); expect(two.gun.shoot()!.key).toBe('cat')
})
test('it goes 120 m, not through a hill, and not to what stands between the eye and the person', () => {
  const far = range({ balls: [{ ...dog, at: { x: 0, y: 1.6, z: -130 } }] }); far.take(); const s = far.gun.shoot()!; expect(s.key).toBeNull(); expect(s.to.distanceTo(new Vector3(0, 1.6, 0))).toBeCloseTo(FAR, 0)
  const hill = range({ balls: [dog], height: (_x, z) => (z < -12 && z > -16 ? 5 : 0) }); hill.take(); const t = hill.gun.shoot()!; expect(t.key).toBeNull(); expect(t.to.z).toBeCloseTo(-12, 0)
  const near = range({ balls: [{ ...dog, at: { x: 0, y: 1.6, z: 2 } }] }); near.take(); expect(near.gun.shoot()!.key).toBeNull()
  expect(toLand({ height: () => 0 }, { x: 0, y: 2, z: 0 }, { x: 0, y: -Math.SQRT1_2, z: Math.SQRT1_2 }, 50)).toBeCloseTo(2 * Math.SQRT2, 1); expect(toLand({ height: () => null }, { x: 0, y: 2, z: 0 }, { x: 0, y: -1, z: 0 }, 50)).toBe(50)
})
test('a little beside it still hits, and more so for a thumb', () => {
  const beside = { ...dog, at: { x: 0.9, y: 1.6, z: -20 } }; for (const [help, key] of [[0, null], [0.012, null], [0.045, 'dog']] as const) { const r = range({ balls: [beside], help }); r.take(); expect(r.gun.shoot()!.key, String(help)).toBe(key) }
})
test('the scope goes to what was in the middle, reaches farther, and one has to aim better', () => {
  const r = range({ balls: [{ ...dog, at: { x: 0, y: 1.6, z: -200 }, r: 1 }, { key: 'cat', at: { x: 30, y: 1.6, z: -30 }, r: 0.4 }], help: 0.045 }); r.gun.scope(); expect(r.did.scope).toEqual([]); r.take(); expect(r.gun.shoot()!.key).toBeNull(); r.gun.update(1)
  // The eye of the camera is 1 m to the right of the person: the same point is a little to the left of where that one looks.
  r.camera.position.set(1, 1.6, 4); r.look(1, 1.6, -50); r.gun.scope(); const d = r.did.scope[0]!; expect(Math.atan2(d.x, -d.z)).toBeCloseTo(Math.atan2(1, FAR), 3); r.camera.position.set(0, 1.6, 0); r.look(0, 1.6, -50)
  expect(r.gun.shoot()!.key).toBe('dog'); expect(LONG).toBeGreaterThan(FAR); r.gun.update(1); r.look(31.6, 1.6, -30); expect(r.gun.shoot()!.key).toBeNull(); r.gun.scope(); expect(r.did.scope.at(-1)).toBeNull(); r.gun.update(1); expect(r.gun.shoot()!.key).toBe('cat')
})
test('in the bag it is not in the hand, cannot shoot, and comes out again', () => {
  const r = range({ balls: [dog] }); r.gun.pack(); expect(r.gun.packed).toBe(false); r.take(); r.gun.pack(); expect(r.gun.packed).toBe(true); expect(r.gun.held!.name).toBe('Rifle'); expect(r.did.held.at(-1)).toBeNull(); expect(r.gun.shoot()).toBeNull(); r.gun.scope(); expect(r.did.scope).toEqual([])
  r.gun.pack(); r.gun.update(1); expect(r.did.held.at(-1)).toBe(r.gun.held); expect(r.gun.shoot()!.key).toBe('dog'); r.gun.pack(); expect(r.gun.drop()!.name).toBe('Rifle'); expect(r.gun.packed).toBe(false)
})
test('the camera: through the scope it is larger, one turns slowly, and after it the view is the one from before', () => {
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 500), eye = createCamera(camera, { height: () => 0 } as never, { free: (_a: P, _b: P, far: number) => far } as never, false), place = new Vector3(), run = (s: number) => { for (let t = 0; t < s; t += 1 / 60) eye.update(place, 1.6, 1 / 60) }, wide = Math.tan((25 * Math.PI) / 180), large = () => wide / Math.tan((camera.fov * Math.PI) / 360)
  run(1); expect(eye.view).toBe('behind'); expect(eye.share).toBe(1); eye.scope({ x: 1, y: -0.2, z: -1 }); run(1); expect([eye.view, eye.power]).toEqual(['eyes', SCOPE.first]); expect(large()).toBeCloseTo(SCOPE.first, 2); expect(eye.share).toBeCloseTo(1 / SCOPE.first, 3)
  const d = camera.getWorldDirection(new Vector3()); expect(d.x).toBeCloseTo(-d.z, 3); expect(d.y / d.x).toBeCloseTo(-0.2, 3); expect(camera.position.toArray()).toEqual([0, 1.6, 0])
  for (let i = 0; i < 20; i++) eye.zoom(1); run(1); expect(large()).toBeCloseTo(SCOPE.most, 2); for (let i = 0; i < 20; i++) eye.zoom(-1); run(1); expect(large()).toBeCloseTo(SCOPE.least, 2)
  eye.scope(null); run(1); expect([eye.view, eye.power, camera.fov]).toEqual(['behind', 0, 50]); const back = camera.getWorldDirection(new Vector3()); expect(back.y).toBeCloseTo(d.y, 2); expect(camera.position.y).toBeGreaterThan(1.42)
  eye.scope({ x: 0, y: 0, z: -1 }); run(1); eye.plain(); expect([eye.view, eye.power, camera.fov]).toEqual(['behind', 0, 50])
})
test('a corner that only the hands see stops it', () => {
  // The eye looks over the wall, and the barrel is behind it.
  const c = range(); c.gun.dispose(); let asks = 0
  const gun = createGun({ scene: c.scene, camera: c.camera, ground: { height: () => 0, onShift: () => () => {} }, physics: { free: (_f: P, _d: P, far: number) => (++asks === 1 ? far : 0.8) } as never, person: c.person as never, aim: () => ({ key: 'dog', far: 19 }) }); gun.take({ thing: new Object3D(), life: RIFLE, name: '' }); gun.update(1)
  const s = gun.shoot()!; expect(s.key).toBeNull(); expect(s.to.distanceTo(s.from)).toBeCloseTo(0.8, 2)
})
test('from high above it goes straight ahead', () => { const r = range({ view: 'above', balls: [{ ...dog, at: { x: 20, y: 1.35, z: 0 } }] }); r.look(0, 0, 0); r.person.heading = Math.PI / 2; r.take(); expect(r.gun.shoot()!.key).toBe('dog') })
test('it loads between two shots, and without anything in the hand nothing happens', () => {
  const r = range({ balls: [dog] }); expect(r.gun.shoot()).toBeNull(); r.take(); let shots = 0; for (let t = 0; t < 3; t += 1 / 60) { if (r.gun.shoot()) shots++; r.gun.update(1 / 60) } expect(shots).toBeGreaterThanOrEqual(8); expect(shots).toBeLessThanOrEqual(Math.ceil(3 / LOAD)); expect(r.did.jolts).toBe(shots)
  r.gun.update(1); r.person.enabled = false; expect(r.gun.shoot()).toBeNull(); r.person.enabled = true; expect(r.gun.shoot()).not.toBeNull()
  r.gun.update(1); const was = r.gun.drop()!; expect(was.name).toBe('Rifle'); expect(r.gun.held).toBeNull(); expect(r.did.held.at(-1)).toBeNull(); expect(r.gun.shoot()).toBeNull(); expect(r.gun.drop()).toBeNull()
})
test('the view comes back after the kick, and nothing new is made for a shot', () => {
  const r = range({ wall: -9 }); r.take(); const all = r.scene.children[0], count = all.children.length; r.gun.shoot(); r.gun.update(1 / 60); expect(r.did.looked).toBeLessThan(0); expect(all.children.some((o) => o.visible)).toBe(true); expect(all.children.some((o) => (o as { isLight?: boolean }).isLight)).toBe(false)
  for (let i = 0; i < 40; i++) { r.gun.flash({ x: 1, y: 1, z: 1 }, { x: 9, y: 1, z: i }); r.gun.update(1 / 60) } for (let i = 0; i < 120; i++) r.gun.update(1 / 60)
  expect(r.did.looked).toBeCloseTo(0, 3); expect(all.children.length).toBe(count); expect(all.children.some((o) => o.visible)).toBe(false); r.gun.dispose(); expect(r.scene.children.length).toBe(0)
})
test('when the land moves, a shot moves with it', () => { const r = range({ wall: -9 }); r.take(); r.gun.flash({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -40 }); for (const s of r.shifts) s(100, 0); r.gun.update(0.02); r.gun.update(0.02); const line = r.scene.children[0].children.find((o) => o.visible && (o as Mesh).isMesh)!; expect(line.position.x).toBeCloseTo(100, 3) })

// ---- In the hands
const bodyFor = (look: Look): Body => ({ look, colour: null, geometry: fill(new BufferGeometry(), personShape(3, look)), worn: [], ready: Promise.resolve(), dispose() {} })
const sized = (code: string, height: number): Look => { const l = READY.find((r) => r.code === code)?.look ?? READY[0].look; return { ...l, body: { ...l.body, height } } }
const still: Moves = { place: new Vector3(3, 2, -4), heading: 0.7, vx: 0, vz: 0, grounded: true, up: 0, look: 0.7, deep: 0, lies: false, does: 0, leaps: false, floor: () => 2 }
/** Runs it, and says where things are then, in metres of a body of 1.74 m. */
function held(look: Look, life: GunLife, more: Partial<Moves>, seconds = 2) {
  const figure = createFigure(bodyFor(look)), g = thing(life), moves = { ...still, ...more }; figure.show(true); figure.hold({ thing: g, life }); for (let t = 0; t < seconds; t += 1 / 60) figure.update(moves, 1 / 60); figure.group.updateMatrixWorld(true)
  const bone = (n: string) => figure.group.getObjectByName(n)!, palm = (n: 'L' | 'R') => bone(`hand${n}`).localToWorld(new Vector3(n === 'R' ? -0.03 : 0.034, -0.072, 0)), at = (p: readonly number[]) => g.localToWorld(new Vector3(...p)), way = at(life.muzzle).sub(at([life.muzzle[0], life.muzzle[1], life.grip[2]])).normalize(); return { figure, g, palm, at, way, size: figure.size }
}
test('both hands are at it, with every size, standing, walking and aiming', () => {
  const ways: [string, Partial<Moves>][] = [['stands', {}], ['aims', { aims: 0 }], ['aims up', { aims: 0.6 }], ['aims down', { aims: -0.6 }], ['walks', { vx: 1, vz: -1.2 }], ['runs', { vx: 3.4, vz: -4 }], ['walks and aims', { vx: 1, vz: -1.2, aims: 0.1 }]]
  for (const [code, height] of [['r-plain', 1.74], ['r-sari', 1.25], ['r-kurta', 2.05]] as const) for (const [name, more] of ways) { const h = held(sized(code, height), RIFLE, more), what = `${code} ${height} ${name}`; expect(h.palm('R').distanceTo(h.at(RIFLE.grip)) / h.size, `${what}: right`).toBeLessThan(0.03); const l = h.palm('L'), a = h.at(RIFLE.hand2!), b = h.at(RIFLE.grip), on = b.clone().lerp(a, Math.min(Math.max(l.clone().sub(b).dot(a.clone().sub(b)) / a.distanceToSquared(b), 0), 1)); expect(l.distanceTo(on) / h.size, `${what}: left`).toBeLessThan(0.045) }
}, 60_000)
test('aimed, the barrel looks where one looks. Carried, it looks to the side and a little down', () => {
  for (const life of [RIFLE, PISTOL]) for (const up of [-0.7, 0, 0.5]) { const { way } = held(sized('r-plain', 1.74), life, { aims: up }), want = new Vector3(Math.sin(0.7) * Math.cos(up), Math.sin(up), -Math.cos(0.7) * Math.cos(up)); expect(way.angleTo(want), `${life.hand2 ? 'rifle' : 'pistol'} ${up}`).toBeLessThan(0.06) }
  const low = held(sized('r-plain', 1.74), RIFLE, {}); expect(low.way.y).toBeLessThan(0); expect(low.way.dot(new Vector3(Math.sin(0.7), 0, -Math.cos(0.7)))).toBeLessThan(0.75)
  const high = held(sized('r-plain', 1.74), RIFLE, { aims: 0 }).at(RIFLE.muzzle).y; expect(high - low.at(RIFLE.muzzle).y).toBeGreaterThan(0.3)
})
test('in water and on the belly it is only kept in the right hand', () => { for (const more of [{ deep: 1.3 }, { lies: true }]) { const h = held(sized('r-plain', 1.74), RIFLE, { ...more, aims: 0 }); expect(h.palm('R').distanceTo(h.at(RIFLE.grip))).toBeLessThan(0.03); const out = new Vector3(); expect(h.figure.muzzle(out, 0).distanceTo(h.at(RIFLE.muzzle))).toBeLessThan(0.02) } })
test('who waves puts it away for so long, and who lets go has free hands', () => {
  const h = held(sized('r-plain', 1.74), RIFLE, { does: 1 }, 1.2), slot = h.g.parent!; expect(slot.visible).toBe(false); for (let i = 0; i < 90; i++) h.figure.update(still, 1 / 60); expect(slot.visible).toBe(true); expect(slot.scale.x).toBeCloseTo(1, 1)
  h.figure.hold(null); expect(h.g.parent).toBeNull(); const free = createFigure(bodyFor(sized('r-plain', 1.74))); for (let i = 0; i < 200; i++) { h.figure.update(still, 1 / 60); free.update(still, 1 / 60) } const q = (f: typeof free) => f.group.getObjectByName('gripR')!.quaternion; expect(q(h.figure).angleTo(q(free))).toBeLessThan(0.05); h.figure.dispose(); free.dispose()
})

// ---- Houses at night
const marked = <T extends MeshStandardMaterial | MeshBasicMaterial>(m: T, name: string, lit?: string): T => { m.color.set('#c0b090'); m.name = name; if (lit) m.userData.lit = lit; return m }, k = (name: string, lit?: string) => marked(new MeshStandardMaterial(), name, lit), glow = (lit?: string) => marked(new MeshBasicMaterial(), 'glow', lit)
function house(marks = true) {
  const g = new Group(), inn = k('matte', marks ? 'inside' : undefined), put = (m: MeshStandardMaterial | MeshBasicMaterial, x: number, y: number, z: number, w: number, h: number, d: number) => { const b = new Mesh(new BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b }
  for (const s of [-1, 1]) { put(inn, s * 2, 1.4, 0, 0.06, 2.8, 4); put(inn, 0, 1.4, s * 2, 4, 2.8, 0.06) } put(inn, 0, 2.8, 0, 4, 0.06, 4)
  return { g, inn, pane: put(k('glass', marks ? 'pane' : undefined), 0.5, 1.5, -2.05, 1, 1, 0.02).material as MeshStandardMaterial, lamp: put(glow(marks ? 'lamp' : undefined), 0.4, 2.3, 0, 0.1, 0.1, 0.1).material as MeshBasicMaterial, out: put(k('satin'), 0, 0.3, 0.5, 1, 0.5, 1).material as MeshStandardMaterial }
}
/** As three.js calls it before it makes a program. */
function compiled(m: MeshStandardMaterial) { const s = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <emissivemap_fragment>' }; m.onBeforeCompile(s as unknown as WebGLProgramParametersWithUniforms, null as unknown as WebGLRenderer); return s }

test('the light goes on while it gets dark, smoothly', () => { expect(lightAt(0)).toBe(0); expect(lightAt(1)).toBe(1); let last = 0; for (let v = 0; v <= 1; v += 0.01) { const l = lightAt(v); expect(l).toBeGreaterThanOrEqual(last); expect(l - last).toBeLessThan(0.05); last = l } })
test('a marked house: one room with its lamp, and everything in it gets the light', () => {
  const h = house(), r = lightRooms(h.g, true); expect(r.rooms.length).toBe(1); expect(r.lamps.length).toBe(1); expect(r.lamps[0].at.y).toBeCloseTo(2.3, 2)
  const wall = compiled(h.inn), pane = compiled(h.pane), bed = compiled(h.out); expect(wall.fragmentShader).toContain('roomLight(to_)'); expect(bed.fragmentShader).toContain('roomLight(to_)'); expect(pane.fragmentShader).toContain('paneLight(to_)'); expect(h.pane.customProgramCacheKey()).not.toBe(h.inn.customProgramCacheKey()); expect(h.out.customProgramCacheKey()).toBe(h.inn.customProgramCacheKey())
  const was = h.lamp.color.r, lit = wall.uniforms.uLit as { value: number }; r.night(0); expect(lit.value).toBe(0); r.night(0.4); expect(lit.value).toBeGreaterThan(0.2); expect(lit.value).toBeLessThan(0.8); r.night(1); expect(lit.value).toBe(1); expect(h.lamp.color.r).toBeGreaterThan(was); r.night(0); expect(lit.value).toBe(0); expect(h.lamp.color.r).toBeCloseTo(was, 5)
})
test('without marks the names say it, and only in a house one can walk into', () => {
  expect(litOf(glow(), false)).toBe('lamp'); expect(litOf(k('glass'), false)).toBeNull(); expect(litOf(k('glass_2'), true)).toBe('pane'); expect(litOf(k('matte'), true)).toBeNull(); expect(litOf(k('matte', 'nonsense'), true)).toBeNull()
  const h = house(false), r = lightRooms(h.g, true); expect(r.rooms).toEqual([]); r.night(1); expect(h.pane.emissiveIntensity).toBeGreaterThan(0.5); expect(h.pane.emissive.r).toBeGreaterThan(h.pane.emissive.b); expect(h.inn.emissive.getHex()).toBe(0); const shop = house(false); lightRooms(shop.g, false).night(1); expect(shop.pane.emissive.getHex()).toBe(0)
})
test('two rooms beside each other are two, two floors too, and a room without a lamp has a hidden one', () => {
  const box = (x: number, y: number) => { const g = house(); g.g.position.set(x, y, 0); g.g.updateMatrixWorld(true); return lightRooms(g.g).rooms[0] }, rooms = roomsOf([box(0, 0), box(4.3, 0), box(0, 2.95)]); expect(rooms.length).toBe(3); const lamps = lampsOf(rooms, []); expect(lamps.length).toBe(3); for (const l of lamps) expect(rooms[l.room].containsPoint(l.at)).toBe(true)
})
test('files as the server builds them: a gun that lies in both hands, and a house that shines', async () => {
  const from = (p: string) => import(/* @vite-ignore */ new URL(`../server/mcp/${p}`, import.meta.url).href) as Promise<Record<string, unknown>>, build = (await from('build.mjs')).build as (r: unknown) => { glb: Uint8Array }, read = (await from('recipe.mjs')).readRecipe as (r: unknown) => unknown, all = (await from('examples.mjs')).EXAMPLES as Record<string, unknown>, file = (n: string) => Uint8Array.from(build(read(all[n])).glb).buffer
  const gun = await readModel(file('gun'), { wide: null }), life = lifeOf(gun.thing) as GunLife; expect(life.is).toBe('gun'); gun.night(1); const figure = createFigure(bodyFor(sized('r-plain', 1.74))); figure.hold({ thing: gun.thing, life }); for (let i = 0; i < 90; i++) figure.update({ ...still, aims: 0 }, 1 / 60); figure.group.updateMatrixWorld(true)
  const palm = figure.group.getObjectByName('handR')!.localToWorld(new Vector3(-0.03, -0.072, 0)); expect(palm.distanceTo(gun.thing.localToWorld(new Vector3(...life.grip)))).toBeLessThan(0.03); figure.hold(null); gun.free(); figure.dispose()
  const home = await readModel(file('house'), { wide: null, inside: true }), lit = new Set<string>(), values: { value: number }[] = []; home.thing.traverse((o) => { const m = (o as Mesh).material as MeshStandardMaterial | undefined; if (!m) return; if (m.userData.lit) lit.add(m.userData.lit as string); if (m.isMeshStandardMaterial) values.push(compiled(m).uniforms.uLit as { value: number }) })
  expect([...lit].sort()).toEqual(['inside', 'lamp', 'pane']); expect(values.length).toBeGreaterThan(3); home.night(1); for (const v of values) expect(v.value).toBe(1); home.night(0); for (const v of values) expect(v.value).toBe(0); home.free()
}, 30_000)
test('a turned part has a light of its own place', () => { const h = house(), m = h.out, b = new Mesh(new BoxGeometry(0.3, 0.3, 0.3), m); b.position.set(1, 1, 1); b.quaternion.copy(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.5)); h.g.add(b); lightRooms(h.g); expect(b.material).not.toBe(m); const at = compiled(b.material as MeshStandardMaterial).uniforms.uRoomAt.value as { elements: number[] }; expect(at.elements[12]).toBeCloseTo(1, 5) })

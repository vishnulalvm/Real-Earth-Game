/** The person who walks: puts together the rules of walking, the figure, the camera and the controls. */
import { Mesh, MeshBasicMaterial, RingGeometry, Vector3, type PerspectiveCamera, type Scene } from 'three'
import type { Ground, Look } from '../world/parts'
import { AMOUNTS } from '../visit/device'
import { PLAIN } from './avatar'
import { createBody, type Body } from './body'
import { createCamera, VIEWS, type View } from './camera'
import { createControls, type Input } from './controls'
import { createFigure, type Held } from './figure'
import { LASTS, numberOf, type Gesture } from './gestures'
import type { Physics } from './physics'
import { createTraces } from './traces'
import { createWalker, type Walker } from './walker'

export type { View, Input }
export interface Person {
  /** The feet, in metres near zero, smoothed between the steps of the physics. */
  readonly place: Vector3
  /** Where the body faces: radians, 0 = north, clockwise. And where the visitor looks. */
  readonly heading: number
  readonly look: number
  /** Metres a second over the ground. */
  readonly speed: number
  readonly view: View
  /** Touch controls write into this. */
  readonly input: Input
  readonly walker: Walker
  /** `hit` is true in the one frame in which a foot comes down. For the sound of the steps. */
  readonly feet: readonly { hit: boolean }[]
  /** One lies on the belly. It ends by itself in water, in the air, with a jump, and when one goes somewhere else. */
  lies: boolean
  /** What others shall see just now: see gestures.ts. It ends by itself, or when one walks, jumps, lies down or wades. */
  does: Gesture | null
  /** Something for the right hand, see gun.ts. With it one looks past the right shoulder, so that the middle of the picture is free. */
  hold: (gun: Held | null) => void
  /** Brings it up for so many seconds: then the body looks where the visitor looks. Through the eyes it is always up. */
  aim: (seconds: number) => void
  /** How far it looks up while one aims, in radians. Undefined: it is carried low, or there is none. */
  readonly aims: number | undefined
  /** Where its shot comes out, in the world. `up`: as if it were up already, looking so far up. */
  muzzle: (out: Vector3, up?: number) => Vector3
  /** The scope to the eye, or away from it. `dir`: where to look, see camera.ts. One walks slowly with it. */
  scope: (dir: { x: number; y: number; z: number } | null) => void
  /** So many times larger it shows everything, 0 without it. And the part of the usual picture that one sees: 1, and less through it. */
  readonly power: number
  readonly share: number
  /** Where the eyes are, in the world. */
  eyes: (out: Vector3) => Vector3
  /** It was shot: the hands feel it. */
  jolt: () => void
  /** Another body and other clothes: see body.ts. The old ones stay until the new ones are there. Who made the body also ends it. */
  wear: (b: Body) => Promise<void>
  /** False while menus or the jeep have the controls. The person then only breathes. */
  enabled: boolean
  /** One can do nothing for a moment: one watches something, or lies there and sleeps. The mouse stays where it is. */
  still: boolean
  /** False: the figure is not there, does not move, and leaves the camera to somebody else. When it comes back, the camera flies to it from where it is. */
  visible: boolean
  /** Puts the person on the road or the ground there, or right beside it when there is a wall or deep water. `near`: a height, to say if it is over or under a bridge. False when there is no land yet. */
  stand: (x: number, z: number, heading?: number, near?: number) => boolean
  /** Runs the physics too (nobody else calls physics.step), then moves the figure and the camera. Call it in every frame, also when not visible. */
  update: (dt: number) => void
  nextView: () => void
  /** The phone was turned: radians to the right and down, in `dt` seconds. */ tilt: (x: number, y: number, dt: number) => void
  /** Turns the view softly to a direction, in degrees, 0 = north. */
  face: (degrees: number) => void
  /** +1 nearer, -1 farther. */
  zoom: (by: number) => void
  /** The camera comes from there softly down behind the person. Esc, or any call of `skip`, ends it at once. */
  land: (from: Vector3, seconds: number) => Promise<void>
  skip: () => void
  dispose: () => void
}

export function createPerson({ scene, camera, ground, look, dom, calm, physics, body }: { scene: Scene; camera: PerspectiveCamera; ground: Ground; look: Look; dom: HTMLElement; calm: boolean; physics: Physics; /** What one wears at first. Without it one looks plain. */ body?: Body }): Person {
  const walker = createWalker(ground, physics), own = body ? null : createBody({ look: PLAIN, worn: null }, AMOUNTS.net), figure = createFigure(body ?? own!), traces = createTraces(scene, look), eye = createCamera(camera, ground, physics, calm), place = new Vector3(), where = new Vector3()
  let heading = 0, enabled = true, still = false, visible = true, landing = false, speed = 0, last = 0, does: Gesture | null = null, doing = 0, holds = false, aiming = 0, beside = 0
  scene.add(figure.group)
  // From high above a person is smaller than a point of the screen: a blue ring says "you are here", always equally large on the screen.
  const here = new Mesh(new RingGeometry(0.62, 1, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#4c9bf5', transparent: true, depthTest: false, depthWrite: false, fog: false })); here.renderOrder = 9; here.visible = false; scene.add(here)
  const active = () => enabled && visible && !landing && !still
  /** Metres of water in which nobody lies down. */
  const SENSE = 0.0024, WET = 0.25
  const controls = createControls(dom, { active, look: (dx, dy) => eye.turn(dx * SENSE * eye.share, dy * SENSE * eye.share), zoom: (by) => eye.zoom(by), view: () => person.nextView(), skip: () => { if (landing) eye.skip() }, gesture: (g) => { person.does = person.does === g ? null : g } })
  let want = { x: 0, y: 0, run: false, jump: false }
  /** One step of the physics. */
  const tick = () => {
    if (!visible) return
    const s = Math.sin(eye.yaw), c = Math.cos(eye.yaw), wish = { x: c * want.x + s * want.y, z: s * want.x - c * want.y, run: want.run, jump: want.jump }
    walker.tick(wish); want.jump = false
  }
  const off = physics.every(tick), offShift = ground.onShift((x, z) => { for (const p of [walker.at, walker.before]) { p.x += x; p.z += z } place.x += x; place.z += z; figure.shift(x, z); traces.shift(x, z); eye.shift(x, z) })
  const floor = (x: number, z: number) => physics.under(x, walker.at.y + 0.5, z)?.y ?? walker.at.y
  const moves = { place, heading: 0, vx: 0, vz: 0, grounded: true, up: 0, look: 0, deep: 0, lies: false, does: 0, leaps: false, aims: undefined as number | undefined, floor }
  const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

  /** How far the visitor looks up. From high above one looks at oneself, so there it is straight ahead. */
  let gaze = 0; const pitch = () => (eye.view === 'above' ? 0 : gaze)
  const aims = () => holds && visible && (aiming > 0 || eye.view === 'eyes')
  /** Who holds something stands a little to the left in the picture. Never through a wall, and never into the ground. */
  function aside(dt: number, d: number): void {
    beside += ((holds && eye.view === 'behind' && !landing ? 1 : 0) - beside) * (1 - Math.exp(-dt * 6)); if (beside < 0.004) return
    const way = Math.min(d / 3, 1) * 0.62 * beside, side = { x: Math.cos(eye.yaw), y: 0, z: Math.sin(eye.yaw) }, c = camera.position, by = Math.max(Math.min(way, physics.free(c, side, way + 0.25) - 0.25), 0); c.x += side.x * by; c.z += side.z * by; c.y = Math.max(c.y + by * 0.2, (ground.height(c.x, c.z) ?? -1e9) + 0.35)
  }

  const person: Person = {
    place, get heading() { return heading }, get look() { return eye.yaw }, get speed() { return speed }, get view() { return eye.view }, input: controls.input, walker, feet: figure.feet,
    get enabled() { return enabled }, set enabled(on) { enabled = on; if (!on) controls.free() },
    get still() { return still }, set still(on) { still = on; if (on) { does = null; Object.assign(controls.input, { x: 0, y: 0, run: false, jump: false }) } },
    get lies() { return walker.lies }, set lies(on) { walker.lies = on && active() && walker.grounded && walker.deep < WET },
    get does() { return does }, set does(g) { does = g && active() && walker.grounded && !walker.lies && walker.deep < (g === 'sit' ? 0.12 : 0.8) ? g : null; doing = 0 }, wear: (b) => figure.wear(b),
    scope(dir) { if (!dir || (holds && active())) eye.scope(dir) }, get power() { return eye.power }, get share() { return eye.share }, eyes: (out) => { out.copy(place); out.y += figure.eyes(); return out },
    hold(gun) { if (!gun) eye.scope(null); holds = !!gun; aiming = 0; moves.aims = undefined; figure.hold(gun) }, aim(seconds) { aiming = Math.max(aiming, seconds); does = null }, get aims() { return aims() ? pitch() : undefined }, muzzle: (out, up) => figure.muzzle(out, up), jolt: () => figure.jolt(),
    get visible() { return visible }, set visible(on) { if (on === visible) return; visible = on; walker.lies = moves.lies = false; does = null; figure.group.visible = on; here.visible = false; if (!on) { eye.plain(); controls.free() } else { figure.reset(moves); if (!landing) eye.land(place, camera.position.clone(), 1.2, heading, () => {}) } },
    stand(x, z, to = heading, near) {
      if (!walker.stand(x, z, near)) return false
      heading = to; walker.lies = false; does = null; place.copy(walker.at as Vector3); Object.assign(moves, { heading, lies: false, vx: 0, vz: 0, grounded: true, deep: walker.deep }); speed = 0; figure.reset(moves); eye.jump(heading, place); return true
    },
    update(dt) {
      dt = Math.min(Math.max(dt, 0), 0.1); want = { ...(active() ? controls.read() : { x: 0, y: 0, run: false, jump: false }) }; controls.zoom(); if (eye.power) want.run = false
      // Who lies gets up first, and jumps with the next one.
      if (walker.lies && (want.jump || !walker.grounded || walker.deep > WET)) walker.lies = want.jump = false
      // Waving and pointing go on while one walks, clapping, dancing and sitting do not. Who sits stands up with a jump.
      const goes = Math.hypot(want.x, want.y) > 0.05; if (does) { doing += dt; if (doing > (LASTS[does] ?? Infinity) || want.jump || walker.lies || !walker.grounded || (goes && (want.run || (does !== 'wave' && does !== 'point')))) { if (does === 'sit') want.jump = false; does = null } }
      physics.step(dt); traces.update(dt); if (!visible) return
      const k = physics.between, a = walker.before, b = walker.at; place.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k)
      // The steps of the walker follow walls and slopes, so take what was really walked.
      speed = Math.hypot(walker.vx, walker.vz)
      if (Math.hypot(want.x, want.y) > 0.05 && speed > 0.05) {
        // Beside a wall one goes along it, and not where one wanted to go: the body faces where it really goes.
        const wish = Math.atan2(Math.sin(eye.yaw) * want.y + Math.cos(eye.yaw) * want.x, Math.cos(eye.yaw) * want.y - Math.sin(eye.yaw) * want.x), to = speed > 0.6 ? Math.atan2(walker.vx, -walker.vz) : wish, d = turn(to - heading), most = (walker.lies ? 2 : want.run ? 9 : 7) * dt
        if (!aims()) heading = turn(heading + Math.min(Math.max(d * (1 - Math.exp(-dt * 11)), -most), most)); if (want.x) eye.follow(wish, dt)
      }
      // Who aims looks there with the whole body.
      aiming = Math.max(aiming - dt, 0); if (aims() && eye.view !== 'above') { const d = turn(eye.yaw - heading), most = 11 * dt; heading = turn(heading + Math.min(Math.max(d * (1 - Math.exp(-dt * 14)), -most), most)) }
      Object.assign(moves, { heading, vx: walker.vx, vz: walker.vz, grounded: walker.grounded, up: walker.up, look: eye.view === 'above' && aims() ? heading : eye.yaw, deep: walker.deep, lies: walker.lies, does: numberOf(does), leaps: walker.leaps, aims: aims() ? pitch() : undefined }); figure.update(moves, dt)
      for (const f of figure.feet) if (f.hit) {
        const wx = f.x + Math.sin(f.yaw) * 0.05, wz = f.z - Math.cos(f.yaw) * 0.05
        if (walker.deep > 0.03) traces.ring(wx, walker.level, wz, 0.35 + Math.min(walker.deep, 1) * 0.4); else if (walker.on === 'earth' && speed > 0.6) { const dusty = physics.dusty(wx, wz); if (dusty) traces.dust(wx, f.y, wz, Math.min(speed / 5, 1) * dusty) }
      }
      last += dt; if (walker.deep > 0.25 && last > 0.55 && speed > 0.2) { last = 0; traces.ring(place.x, walker.level, place.z, 0.9) }
      const d = eye.update(place, figure.eyes(), dt, figure.low()); figure.show(d > 0.75); /* The hands and the gun would fill the scope. */ figure.group.visible = !eye.power; gaze = Math.asin(Math.min(Math.max(camera.getWorldDirection(where).y, -1), 1)); aside(dt, d)
      const seen = Math.min(Math.max((eye.far - 30) / 50, 0), 1); here.visible = seen > 0; if (seen) { here.position.copy(place); here.position.y += 0.3; here.scale.setScalar(eye.far * 0.017); here.material.opacity = seen * 0.9 }
    },
    nextView() { if (eye.power) eye.scope(null); else eye.set(VIEWS[(VIEWS.indexOf(eye.view) + 1) % VIEWS.length]) },
    face(degrees) { eye.face((degrees * Math.PI) / 180) }, zoom(by) { eye.zoom(by) }, /* Through the scope everything is larger, so a small turn of the hand goes less far. */ tilt(x, y, dt) { if (active()) eye.tilt(x * eye.share, y * eye.share, dt) },
    land(from, seconds) { return new Promise((done) => { eye.land(place, from, seconds, heading, () => { landing = false; done() }); landing = true }) },
    skip() { eye.skip() },
    dispose() { off(); offShift(); eye.end(); eye.plain(); controls.dispose(); figure.dispose(); own?.dispose(); here.removeFromParent(); here.geometry.dispose(); here.material.dispose(); traces.dispose(); walker.dispose() },
  }
  return Object.assign(person, { figure, controls })
}

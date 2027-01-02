/** The camera of the person. All three views are one thing: a distance, an angle and a height over the feet. So it can fly from any view to any other, also in the middle of a flight. */
import { Quaternion, Vector3, type PerspectiveCamera } from 'three'
import type { Ground } from '../world/parts'
import type { Physics } from './physics'

export type View = 'behind' | 'eyes' | 'above'
export const VIEWS: View[] = ['behind', 'eyes', 'above']
interface Rig { yaw: number; pitch: number; far: number; high: number }
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t, turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const glide = (t: number) => { const k = clamp(t, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10) }
/** Radians a second of the circle from above, and seconds without a touch before it begins. */
const CIRCLE = 0.045, REST = 3
/** Through the scope: so many times larger at first, at least, and at most. */
export const SCOPE = { first: 4, least: 2, most: 10 }

export function createCamera(camera: PerspectiveCamera, ground: Ground, physics: Physics, calm: boolean) {
  const pitch = { behind: 0.12, eyes: 0.02, above: 1.06 }, far = { behind: 4, eyes: 0, above: 172 }, wantFar = { ...far }
  const pivot = new Vector3(), at = new Vector3(), first = new Quaternion(), aim = new Quaternion(), look = { x: 0, y: 0, z: 0 }
  let view: View = 'behind', yaw = 0, wantYaw = 0, wantPitch = { ...pitch }, face: number | null = null, rest = 0, from: Rig | null = null, t = 1, long = 1, turned = false, room = 1e9, now: Rig = { yaw: 0, pitch: 0.12, far: 4, high: 1.42 }, done: (() => void) | null = null
  const limits = (v: View): [number, number] => (v === 'behind' ? [-0.45, 1.25] : v === 'eyes' ? [-1.35, 1.35] : [0.5, 1.5])
  // The scope. 0: none. `wide`: how much one sees without it, `large`: so many times larger it is just now, for it comes softly.
  let power = 0, large = 1, before: View = 'behind'; const wide = camera.fov
  const lens = (to: number) => { if (to === large) return; large = to; camera.fov = (Math.atan(Math.tan((wide * Math.PI) / 360) / to) * 360) / Math.PI; camera.updateProjectionMatrix() }
  const fly = (seconds: number) => { from = { ...now }; t = 0; long = calm ? 0 : seconds; turned = false }
  const end = () => { done?.(); done = null }
  return {
    get view() { return view },
    /** Where the visitor looks, radians, 0 = north. */
    get yaw() { return yaw },
    /** So many times larger through the scope, 0 without it. */
    get power() { return power },
    /** The part of the usual picture that one sees: 1, and less through the scope. */
    get share() { return 1 / large },
    /** The scope to the eye. `dir`: where to look, so that what was in the middle of the picture stays there. null: away from it, and the view is the one from before. */
    scope(dir: { x: number; y: number; z: number } | null): void {
      if (!dir === !power) return; rest = 0; face = null; const [a, b] = limits(dir ? 'eyes' : before)
      if (dir) { before = view; view = 'eyes'; power = SCOPE.first; from = null; t = 1; end(); yaw = wantYaw = yaw + turn(Math.atan2(dir.x, -dir.z) - yaw); pitch.eyes = wantPitch.eyes = clamp(-Math.asin(clamp(dir.y / (Math.hypot(dir.x, dir.y, dir.z) || 1), -1, 1)), a, b); return }
      power = 0; if (before === 'eyes') return; if (before === 'behind') pitch.behind = wantPitch.behind = clamp(pitch.eyes, a, b); view = before; fly(before === 'above' ? 1.2 : 0.35)
    },
    /** Without the scope at once: somebody else has the camera now. */
    plain(): void { if (power) { power = 0; view = before } lens(1) },
    set(v: View) { if (v === view) return; const high = v === 'above' || view === 'above'; view = v; fly(high ? 2.2 : 1.1) },
    turn(dx: number, dy: number) { rest = 0; face = null; wantYaw += dx; const [a, b] = limits(view); wantPitch[view] = clamp(wantPitch[view] + dy, a, b) },
    /** The phone itself was turned, in `dt` seconds. A hand is never quite still, so only a real turn counts as looking around. */
    tilt(dx: number, dy: number, dt: number) { if (face !== null) return; if (Math.hypot(dx, dy) > 0.5 * dt) rest = 0; wantYaw += dx; const [a, b] = limits(view); wantPitch[view] = clamp(wantPitch[view] + dy, a, b) },
    /** Turns softly to a direction. */
    face(rad: number) { rest = 0; face = rad },
    zoom(by: number) { rest = 0; if (power) power = clamp(power * 1.25 ** by, SCOPE.least, SCOPE.most); else if (view === 'behind') wantFar.behind = clamp(wantFar.behind * 0.8 ** by, 2, 12); else if (view === 'above') wantFar.above = clamp(wantFar.above * 0.8 ** by, 68, 453) },
    /** Behind the person at once, without a flight. */
    jump(rad: number, place: Vector3) { yaw = wantYaw = rad; face = null; pivot.copy(place); t = 1; from = null; end() },
    /** From where a camera is now down to the person. */
    land(place: Vector3, start: Vector3, seconds: number, rad: number, then: () => void): void {
      end(); view = 'behind'; yaw = wantYaw = rad; face = null; pivot.copy(place); const high = 1.42, x = start.x - place.x, y = start.y - place.y - high, z = start.z - place.z, d = Math.hypot(x, y, z), flat = Math.hypot(x, z)
      now = { yaw: flat > d * 0.02 ? Math.atan2(-x, z) : rad, pitch: Math.asin(clamp(y / (d || 1), -1, 1)), far: d, high }; fly(seconds); first.copy(camera.quaternion); turned = true
      done = then
    },
    /** Whatever flies is there at once. */
    skip() { t = 1 },
    /** The way to go: walking to the side turns the view slowly along, so that keys alone are enough. */
    follow(rad: number, dt: number) { if (rest > 1.2 && view === 'behind' && face === null) { const d = turn(rad - wantYaw); if (Math.abs(d) < 2.4) wantYaw += d * (1 - Math.exp(-dt * 0.55)) } },
    shift(x: number, z: number) { pivot.x += x; pivot.z += z },
    /** `low`: 0 standing .. 1 lying on the ground. */
    update(place: Vector3, eyes: number, dt: number, low = 0) {
      const ease = (k: number) => 1 - Math.exp(-dt * k); rest += dt; const goes = power || 1; lens(calm || Math.abs(goes - large) < 0.005 ? goes : large + (goes - large) * ease(16))
      if (face !== null) { const d = turn(face - wantYaw); wantYaw += d * ease(5); if (Math.abs(d) < 0.003) face = null }
      if (view === 'above' && rest > REST && !calm) wantYaw += CIRCLE * dt * Math.min((rest - REST) / 2, 1)
      yaw += (wantYaw - yaw) * ease(28); pitch[view] += (wantPitch[view] - pitch[view]) * ease(28); far[view] += (wantFar[view] - far[view]) * ease(7)
      const goal: Rig = { yaw, pitch: pitch[view], far: far[view], high: view === 'behind' ? mix(1.42, 0.62, low) : view === 'eyes' ? eyes : 1 }
      if (from && t < 1) {
        t = long > 0 ? Math.min(t + dt / long, 1) : 1; const k = glide(t), d0 = from.far + 1, d1 = goal.far + 1
        // The distance shrinks by the same share in each moment, so that coming down from high feels even.
        now = { yaw: goal.yaw - turn(goal.yaw - from.yaw) * (1 - k), pitch: mix(from.pitch, goal.pitch, k), far: d0 * (d1 / d0) ** k - 1, high: mix(from.high, goal.high, k) }
      } else now = goal
      // It comes a little late, but not when one looks through the eyes.
      const near = clamp(now.far / 3, 0, 1), late = pivot.distanceToSquared(place) > 400 ? 1 : ease(9); pivot.lerp(place, late); at.copy(place).lerp(pivot, near); at.y += now.high
      const cp = Math.cos(now.pitch), sp = Math.sin(now.pitch); look.x = -Math.sin(now.yaw) * cp; look.y = sp; look.z = Math.cos(now.yaw) * cp
      // Never inside of walls: near them it comes closer quickly, and goes back slowly.
      const free = now.far > 0.05 && now.far < 30 ? Math.max(physics.free(at, look, now.far + 0.3) - 0.3, 0.05) : 1e9; room = free < room ? free : Math.min(room + Math.max(dt * 3, (free - room) * ease(3)), free)
      const d = Math.min(now.far, room); camera.position.set(at.x + look.x * d, at.y + look.y * d, at.z + look.z * d)
      if (d > 0.3) { const land = ground.height(camera.position.x, camera.position.z); if (land !== null) camera.position.y = Math.max(camera.position.y, land + Math.min(0.35, d * 0.5)) }
      camera.rotation.set(-now.pitch, -now.yaw, 0, 'YXZ')
      if (turned && t < 1) { aim.copy(camera.quaternion); camera.quaternion.copy(first).slerp(aim, glide(t / 0.45)) }
      if (t >= 1) { from = null; end() }
      return d
    },
    /** Metres from the person. */
    get far() { return now.far },
    end,
  }
}

/**
 * The slow motion after a shot in the head or in the heart: one flies behind the bullet, and then around the animal while it falls. Only the visitor sees it, and a tap ends it.
 * It borrows the camera: `before` gives it back before the person moves it, `after` takes it again.
 */
import { AdditiveBlending, BufferAttribute, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, RingGeometry, Vector2, Vector3, type Object3D, type PerspectiveCamera, type Scene } from 'three'
import type { Ground } from '../world/parts'

export interface Seen { x: number; y: number; z: number; /** Its height when it stands. */ tall: number; /** The point that the bullet flies to. */ goal: { x: number; y: number; z: number } }
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), soft = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
/** Metres from which one sees all of it. */
const wideOf = (s: Seen) => Math.max(2.2, s.tall * 3.5)
/** Seconds: the fall, and after which a tap ends it. */
const FALLS = 3, TAP = 0.35, RINGS = 3

export function createKillcam({ scene, camera, ground, free }: { scene: Scene; camera: PerspectiveCamera; ground: Pick<Ground, 'height' | 'trunks' | 'onShift'>; /** Metres that are free in a direction. */ free: (from: Vector3, dir: Vector3, far: number) => number }) {
  let on: { from: Vector3; where: () => Seen | null; falls: () => void; ends: () => void; t: number; fly: number; fell: boolean; side: number; last: Seen } | null = null, fov = camera.fov
  const all = new Group(), dir = new Vector3(), side = new Vector3(), up = new Vector3(0, 1, 0), at = new Vector3(), look = new Vector3(), mid = new Vector3(), v = new Vector3(); all.name = 'bullet'; all.visible = false; scene.add(all)
  // The bullet: brass, brighter above, so that it looks round without a lamp.
  const shape = new LatheGeometry([[0, 0.05], [0.006, 0.043], [0.011, 0.028], [0.0135, 0.008], [0.014, -0.04], [0.0115, -0.05], [0, -0.05]].map(([r, y]) => new Vector2(r, y)), 14).rotateX(Math.PI / 2), n = shape.getAttribute('normal'), colour = new Float32Array(n.count * 3)
  for (let i = 0; i < n.count; i++) { const k = 0.28 + 0.62 * Math.max(0, n.getY(i) * 0.8 + n.getX(i) * 0.35) ** 1.5 + 0.25 * Math.max(0, n.getY(i) * 0.6 + 0.2); colour.set([0.95 * k, 0.66 * k, 0.33 * k], i * 3) } shape.setAttribute('color', new BufferAttribute(colour, 3))
  const bullet = new Mesh(shape, new MeshBasicMaterial({ vertexColors: true, fog: false })), ring = new RingGeometry(0.9, 1, 32), rings = Array.from({ length: RINGS }, () => new Mesh(ring, new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.2, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }))); bullet.scale.setScalar(1.7); all.add(bullet, ...rings)
  const off = ground.onShift((x, z) => { if (on) { on.from.x += x; on.from.z += z; on.last.x += x; on.last.z += z; on.last.goal.x += x; on.last.goal.z += z } at.x += x; at.z += z; mid.x += x; mid.z += z })
  const copy = (s: Seen): Seen => ({ ...s, goal: { x: s.goal.x, y: s.goal.y, z: s.goal.z } })

  /** The side from which one sees it best: no tree, no wall and no hill between. Radians. */
  function best(s: Seen, from: number, far: number): number {
    let most = -1e9, found = from + 1.2; for (const a of [1.2, -1.2, 1.9, -1.9, 0.7, -0.7, 2.6, 0]) {
      const w = from + a; v.set(Math.sin(w), 0.16, -Math.cos(w)).normalize(); let good = -Math.abs(Math.abs(a) - 1.2); at.set(s.x, s.y + s.tall * 0.6, s.z); good -= Math.max(0, far - free(at, v, far)) * 3
      for (let d = s.tall * 0.8; d <= far + 0.4; d += 0.8) { const x = s.x + v.x * d, z = s.z + v.z * d; if (ground.trunks?.(x, z, 0.45).length) good -= 2; const h = ground.height(x, z); if (h !== null && h > s.y + s.tall * 0.6 + v.y * d - 0.1) good -= 1.5 }
      if (good > most) { most = good; found = w }
    } return found
  }
  function end(): void { const o = on; if (!o) return; on = null; all.visible = false; if (!o.fell) o.falls(); camera.fov = fov; camera.updateProjectionMatrix(); o.ends() }

  return {
    get on() { return on !== null },
    /** Where one is with the eyes: there the shadows and the grass have to be. null: where one stands. */
    get at(): Vector3 | null { return on?.fell ? mid : null },
    /** So fast time goes for everything that moves: 1 is as usual. */
    get pace() { return !on ? 1 : !on.fell ? 0.12 : on.t < on.fly + 2.1 ? 0.27 : 0.75 },
    /** `where`: the animal now, null: it is gone. `falls`: the bullet is there. */
    begin(from: Vector3, where: () => Seen | null, falls: () => void, ends: () => void): boolean { const s = where(); if (on || !s) return false; on = { from: from.clone(), where, falls, ends, t: 0, fly: clamp(0.5 + from.distanceTo(v.set(s.x, s.y, s.z)) / 260, 0.55, 1), fell: false, side: 0, last: copy(s) }; fov = camera.fov; return true },
    /** Before the person moves the camera: it gets back what was changed. */
    before(): void { if (on && camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() } },
    /** After it: where one looks from now. */
    after(dt: number): void {
      const o = on; if (!o) return; fov = camera.fov; o.t += dt; const now = o.where(); if (now) o.last = copy(now); const s = o.last
      if (!o.fell) {
        const k = Math.min(o.t / o.fly, 1), g = s.goal; dir.set(g.x - o.from.x, g.y - o.from.y, g.z - o.from.z); const far = dir.length() || 1; dir.divideScalar(far); side.crossVectors(dir, up).normalize(); const d = far * (0.06 + 0.94 * k ** 1.15); all.visible = true
        bullet.position.copy(o.from).addScaledVector(dir, d); bullet.lookAt(v.copy(bullet.position).add(dir)); rings.forEach((r, i) => { const b = 0.12 + i * 0.17 + 0.05 * Math.sin(o.t * 31 + i); r.position.copy(bullet.position).addScaledVector(dir, -b); r.quaternion.copy(bullet.quaternion); r.scale.setScalar(0.03 + b * 0.085); (r.material as MeshBasicMaterial).opacity = 0.17 * (1 - b / 0.62) })
        const back = 0.52 + 0.7 * soft(0.5, 1, k); at.copy(bullet.position).addScaledVector(dir, -back).addScaledVector(side, 0.2 + 0.12 * k).addScaledVector(up, 0.09 + 0.1 * k); look.copy(bullet.position).addScaledVector(dir, 2.5).lerp(v.set(g.x, g.y, g.z), soft(0.3, 0.9, k)); camera.fov = 46 - 8 * k
        if (k >= 1) { o.fell = true; all.visible = false; const wide = wideOf(s); o.side = best(s, Math.atan2(-dir.x, dir.z), wide); mid.set(s.x, s.y + s.tall * 0.58, s.z); o.falls() }
      }
      if (o.fell) {
        const t = o.t - o.fly; if (t > FALLS) return end(); const wide = wideOf(s) * (1 - 0.16 * soft(0, FALLS, t)), a = o.side + 0.34 * (t / FALLS) - 0.1; mid.lerp(v.set(s.x, s.y + s.tall * (0.58 - 0.26 * soft(0.5, 2, t)), s.z), 1 - Math.exp(-dt * 6))
        dir.set(Math.sin(a), 0.2 + 0.05 * t, -Math.cos(a)).normalize(); const d = Math.max(Math.min(wide, free(mid, dir, wide + 0.3) - 0.3), 1.1); at.copy(mid).addScaledVector(dir, d); look.copy(mid); camera.fov = 38 - 4 * soft(0, 2.4, t)
      }
      const h = ground.height(at.x, at.z); if (h !== null) at.y = Math.max(at.y, h + 0.3); camera.position.copy(at); camera.lookAt(look); camera.updateProjectionMatrix()
    },
    /** A tap. */
    skip(): void { if (on && on.t > TAP) end() }, end,
    /** For renderer.compileAsync, so that the first one does not stop the picture. `hush` after it. */
    ready(): Object3D { all.visible = true; return all }, hush(): void { if (!on) all.visible = false },
    dispose(): void { on = null; off(); all.removeFromParent(); shape.dispose(); ring.dispose(); for (const m of [bullet, ...rings]) (m.material as MeshBasicMaterial).dispose() },
  }
}

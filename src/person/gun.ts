/**
 * A gun, a bow or a toy in the hand of the visitor: it is taken, aimed with the eyes and shot. What it hits is somebody else's work: shoot() only says where the shot went, and which animal was in its way. People, pets and houses are never in it as something that can be hit.
 * Everything that one sees of a shot is made once: a flash, a thin quick line of light and a small puff. No lamp: a new one would make three.js prepare every material of the land again.
 */
import { AdditiveBlending, CylinderGeometry, DataTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, Quaternion, Sprite, SpriteMaterial, Vector3, type Camera, type Object3D, type Scene } from 'three'
import type { Part } from '../animals/hunt'
import type { GunLife } from '../assets/life'
import { HANDHELD } from '../visit/device'
import type { Ground } from '../world/parts'
import type { Person } from './person'
import type { Physics } from './physics'

type Point = { x: number; y: number; z: number }
export interface Gun { thing: Object3D; life: GunLife; name: string }
/** The three are used again with the next shot, so copy what you keep. `key`: the animal that was hit, and `part`: where. */
export interface Shot { from: Vector3; to: Vector3; key: string | null; part: Part | null }
/** The animal that a ray hits first. */
export type Aim = (from: Point, dir: Point, far: number) => { key: string; far: number; part?: Part } | null

/** Metres that a shot goes. Seconds until the next one, and for how long the weapon stays up after one. */
export const FAR = 120, /** Through the scope: as far as the largest animals are seen. */ LONG = 400, LOAD = 0.33, UP = 2.1
/** Help, in radians beside the middle of the picture: a thumb cannot aim as well as a mouse. */
const HELP = HANDHELD ? 0.045 : 0.012
/** What one sees of a shot: how many at the same time, metres a second of the line, how many seconds its end comes behind it, and seconds of the flash and of the puff. */
const MANY = 8, QUICK = 420, TAIL = 0.05, FLASH = 0.1, PUFF = 0.6
const UPRIGHT = new Vector3(0, 1, 0)

/** Metres to the land along a ray, at most `far`. The physics knows the land only near the person, so it is asked step by step. */
export function toLand(ground: Pick<Ground, 'height'>, from: Point, dir: Point, far: number): number {
  const over = (d: number) => { const h = ground.height(from.x + dir.x * d, from.z + dir.z * d); return h === null ? 1 : from.y + dir.y * d - h }; if (over(0) < 0) return far
  for (let d = 0, step = 1; d < far; step = Math.min(step * 1.12, 4)) { const next = Math.min(d + step, far); if (over(next) < 0) { let a = d, b = next; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (over(m) < 0) b = m; else a = m } return b } d = next } return far
}
/** A soft round spot, or a small star: made of numbers, so that it needs no picture. */
function spot(star: boolean): DataTexture {
  const n = 48, data = new Uint8Array(n * n * 4).fill(255); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, r = Math.hypot(u, v), rays = star ? 0.55 + 0.45 * Math.cos(Math.atan2(v, u) * 5) : 1, k = Math.max(0, 1 - r / (star ? 0.3 + 0.7 * rays : 1)); data[(y * n + x) * 4 + 3] = 255 * (star ? k : k * k * (3 - 2 * k)) }
  const t = new DataTexture(data, n, n); t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true; return t
}
interface Trace { on: boolean; t: number; from: Vector3; to: Vector3; dir: Vector3; far: number; /** Of the visitor: how far up it was aimed. */ up: number | null; hits: boolean; line: Mesh; flash: Sprite; puff: Sprite }

export function createGun({ scene, camera, ground, physics, person, dom, aim, asks = () => {}, scopes = () => {}, packs = () => {}, calm = false, help = HELP }: {
  scene: Scene; camera: Camera; ground: Pick<Ground, 'height' | 'onShift'>; physics: Pick<Physics, 'free'>; person: Pick<Person, 'hold' | 'aim' | 'scope' | 'power' | 'share' | 'eyes' | 'muzzle' | 'jolt' | 'place' | 'view' | 'heading' | 'enabled' | 'visible' | 'input'>; dom?: HTMLElement
  aim: Aim; /** The visitor wants to shoot: a click, or the key F. Then call `shoot`, as the button does. */ asks?: () => void; /** They want the scope: the right button, or Z. And the bag: B. */ scopes?: () => void; packs?: () => void; calm?: boolean; help?: number
}) {
  let held: Gun | null = null, packed = false, wait = 0, kick = 0, up = 0; const shot: Shot = { from: new Vector3(), to: new Vector3(), key: null, part: null }, ends: (() => void)[] = []

  // ---- What one sees of it
  const all = new Group(), stick = new CylinderGeometry(1, 1, 1, 5, 1, true), star = spot(true), soft = spot(false), v = new Vector3(), q = new Quaternion(); all.name = 'shots'; scene.add(all)
  const traces: Trace[] = Array.from({ length: MANY }, () => {
    const line = new Mesh(stick, new MeshBasicMaterial({ color: '#ffe2a0', transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false })), flash = new Sprite(new SpriteMaterial({ map: star, color: '#ffd27a', transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false })), puff = new Sprite(new SpriteMaterial({ map: soft, color: '#cfc4b0', transparent: true, depthWrite: false }))
    for (const o of [line, flash, puff]) { o.visible = false; o.frustumCulled = false; all.add(o) } return { on: false, t: 0, from: new Vector3(), to: new Vector3(), dir: new Vector3(), far: 0, up: null, hits: false, line, flash, puff }
  }); let next = 0
  function draw(from: Point, to: Point, up: number | null, hits: boolean): void { const s = traces[next]; next = (next + 1) % MANY; s.on = true; s.t = 0; s.from.copy(from as Vector3); s.to.copy(to as Vector3); s.dir.copy(s.to).sub(s.from); s.far = s.dir.length() || 0.01; s.dir.divideScalar(s.far); s.up = up; s.hits = hits; (s.flash.material as SpriteMaterial).rotation = Math.random() * 6.28 }
  function show(s: Trace, dt: number): void {
    const arrives = s.far / QUICK, after = s.t - arrives, ends_ = arrives + PUFF; if (s.t > ends_ && s.t > FLASH) { s.on = s.line.visible = s.flash.visible = s.puff.visible = false; return }
    const bright = 1 - s.t / FLASH, eye = camera.position; s.flash.visible = bright > 0; if (bright > 0) { /* With the first shot the arms are still on their way up. */ if (s.up !== null) person.muzzle(s.flash.position, s.up); else s.flash.position.copy(s.from); s.flash.scale.setScalar((0.16 + 0.16 * (1 - bright)) * (s.up !== null ? 1 : 1.5)); (s.flash.material as SpriteMaterial).opacity = bright }
    // The line runs ahead and pulls its end behind it. Far away it must not be thinner than a point of the picture.
    const head = Math.min(s.t * QUICK, s.far), tail = Math.min(Math.max((s.t - TAIL) * QUICK, /* close to the eye it would be a beam in the scope */ s.up !== null && person.power ? 9 : 0), s.far), long = head - tail; s.line.visible = long > 0.02; if (long > 0.02) { s.line.position.copy(s.from).addScaledVector(s.dir, (head + tail) / 2); const thin = Math.max(0.005, s.line.position.distanceTo(eye) * 0.0011 * person.share); s.line.scale.set(thin, long, thin); s.line.quaternion.copy(q.setFromUnitVectors(UPRIGHT, s.dir)); (s.line.material as MeshBasicMaterial).opacity = 0.75 }
    const k = after / PUFF; s.puff.visible = s.hits && k >= 0 && k < 1; if (s.puff.visible) { s.puff.position.copy(s.to).addScaledVector(s.dir, -0.08); s.puff.position.y += 0.22 * k; s.puff.scale.setScalar((0.2 + 0.6 * k ** 0.6) * (calm ? 0.7 : 1)); (s.puff.material as SpriteMaterial).opacity = 0.8 * (1 - k) ** 1.5 } s.t += dt
  }
  ends.push(ground.onShift((x, z) => { for (const s of traces) for (const p of [s.from, s.to]) { p.x += x; p.z += z } }))

  // ---- Where it goes
  const from = new Vector3(), dir = new Vector3(), side = new Vector3(), over = new Vector3(), ray = new Vector3(), best = new Vector3()
  /** From the eye through the middle of the picture, but only what lies before the person counts. */
  function look(): void {
    if (person.view === 'above') { dir.set(Math.sin(person.heading), 0, -Math.cos(person.heading)); from.copy(person.place); from.y += 1.35; return }
    camera.getWorldDirection(dir); camera.getWorldPosition(from); v.copy(person.place); v.y = from.y; const d = v.sub(from).dot(dir); if (d > 0) from.addScaledVector(dir, d)
  }
  const reach = () => (person.power ? LONG : FAR)
  /** The first animal in this direction that no wall and no hill hides. `only`: nothing else is asked for, so without an animal the walls do not matter. */
  function along(d: Vector3, only = false): { key: string | null; far: number; part?: Part } { const most = reach(), hit = aim(from, d, most); if (only && !hit) return { key: null, far: most }; const stop = Math.min(physics.free(from, d, most), toLand(ground, from, d, most)); return hit && hit.far <= stop ? hit : { key: null, far: stop } }

  const active = () => held !== null && !packed && person.enabled && person.visible
  const gun = {
    get held() { return held },
    /** Takes it into the hand. What was there before is gone: drop it first. */
    take(g: Gun): void { held = g; packed = false; wait = 0.25; person.hold(g) },
    /** Out of the hand. Gives back what it was, so that it can be put somewhere. */
    drop(): Gun | null { const was = held; held = null; packed = false; person.hold(null); return was },
    /** It is in the bag: not in the hand, but still with the visitor. */
    get packed() { return packed },
    /** Into the bag, or out of it into the hand. */
    pack(on = !packed): void { if (!held || on === packed) return; packed = on; wait = 0.25; person.hold(on ? null : held) },
    /** The scope to the eye, or away. What was in the middle of the picture stays there, also when one looked from behind. */
    scope(on = !person.power): void {
      if (!on) return person.scope(null); if (!active() || person.power) return; look(); const far = along(dir).far; v.copy(from).addScaledVector(dir, far); person.eyes(ray); person.scope(v.sub(ray))
    },
    /** One shot. null: nothing is in the hand, or it still loads. `key`: the animal that it hit; say so to whoever moves it. */
    shoot(): Shot | null {
      if (!active() || wait > 0) return null; wait = LOAD; look(); let hit = along(dir), far = hit.far; best.copy(dir)
      // A little beside it is good enough: two rings of looks around the middle, the inner one first.
      const wide = help * person.share; if (!hit.key && wide > 0) { side.crossVectors(dir, UPRIGHT); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize(); over.crossVectors(side, dir); for (let i = 0; i < 16 && !hit.key; i++) { const a = (i / 8) * Math.PI * 2 + (i > 7 ? 0.39 : 0), r = i < 8 ? wide * 0.5 : wide; ray.copy(dir).addScaledVector(side, Math.cos(a) * r).addScaledVector(over, Math.sin(a) * r).normalize(); const h = along(ray, true); if (h.key) { hit = h; far = h.far; best.copy(ray) } } }
      // Help finds the animal, and never more than its body: a good shot has to be aimed.
      shot.to.copy(from).addScaledVector(best, far); shot.key = hit.key; shot.part = hit.key ? (best.equals(dir) && hit.part) || 'body' : null; person.aim(UP); const up = person.view === 'above' ? 0 : Math.asin(Math.min(Math.max(dir.y, -1), 1)); person.muzzle(shot.from, up)
      // The hands are not where the eyes are: a corner can be between them and the goal.
      v.copy(shot.to).sub(shot.from); const way = v.length(), free = way > 0.3 ? physics.free(shot.from, v.divideScalar(way), way) : way; if (free < way - 0.4) { shot.to.copy(shot.from).addScaledVector(v, free); shot.key = shot.part = null }
      person.jolt(); if (!calm && person.view !== 'above') kick = 0.022; draw(shot.from, shot.to, up, far < reach() - 0.5 || !!shot.key); return shot
    },
    /** The shot of somebody else. */
    flash(a: Point, b: Point): void { draw(a, b, null, true) },
    /** In each picture, after the person. */
    update(dt: number): void {
      wait = Math.max(wait - dt, 0)
      // The view jumps up a little and comes back by itself. `look` counts points of the screen, each of 0.0024 radians.
      if (kick > 0 || up !== 0) { const was = up; up += (kick - up) * (1 - Math.exp(-dt * 30)); kick *= Math.exp(-dt * 11); if (kick < 1e-4) kick = up = 0; person.input.look(0, (was - up) / 0.0024) }
      for (const s of traces) if (s.on) show(s, dt)
    },
    /** Nothing of the last shots is seen any more. */
    clear(): void { for (const s of traces) s.on = s.line.visible = s.flash.visible = s.puff.visible = false },
    /** All that will ever be drawn here, for renderer.compileAsync: then the first shot does not stop the picture. Call `hush` after it. */
    ready(): Object3D { for (const o of all.children) o.visible = true; return all }, hush(): void { for (const o of all.children) o.visible = false },
    dispose(): void { if (held) gun.drop(); for (const end of ends) end(); all.removeFromParent(); stick.dispose(); star.dispose(); soft.dispose(); for (const s of traces) for (const o of [s.line, s.flash, s.puff]) (o.material as MeshBasicMaterial).dispose() },
  }

  // ---- The mouse and the keys F, Z and B
  if (dom) {
    const listen = <K extends keyof WindowEventMap>(to: EventTarget, name: K, call: (e: WindowEventMap[K]) => void) => { to.addEventListener(name, call as EventListener); ends.push(() => to.removeEventListener(name, call as EventListener)) }, caught = () => document.pointerLockElement === dom; let down = false, moved = 0
    listen(window, 'keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)))) return
      if (e.code === 'KeyB') { if (held) packs() } else if (active()) { if (e.code === 'KeyF') asks(); else if (e.code === 'KeyZ') scopes() }
    })
    // The right button is the one of the scope. 'mousedown' and not 'pointerdown': that one is silent while the left button is held.
    listen(dom, 'mousedown', (e) => { if (e.button === 2 && active()) scopes() }); listen(dom, 'contextmenu', (e) => { if (active()) e.preventDefault() })
    // With a mouse that is caught each click is a shot. One that is free turns the view by dragging, so only a click without a way is one. That click catches it too, see controls.ts.
    listen(dom, 'pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button !== 0 || !active()) return; if (caught()) asks(); else { down = true; moved = 0 } })
    listen(dom, 'pointermove', (e) => { if (down) moved += Math.abs(e.movementX) + Math.abs(e.movementY) })
    listen(dom, 'pointerup', () => { if (down && moved < 5 && active()) asks(); down = false }); listen(dom, 'pointercancel', () => { down = false })
  }
  return gun
}
export type GunInHand = ReturnType<typeof createGun>

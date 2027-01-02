/** The hunt: what a shot of the visitor does to an animal, and what an angry one does to the visitor. The rules are in animals/hunt.ts, the slow motion in killcam.ts. */
import { Vector3, type PerspectiveCamera, type Scene } from 'three'
import type { Animals } from '../animals/animals'
import { nextTitle, perfect, PART_WORDS, PREY, TAKES, titleFor, type Part } from '../animals/hunt'
import type { Name } from '../animals/kinds'
import type { Shot } from '../person/gun'
import type { Person } from '../person/person'
import type { Physics } from '../person/physics'
import type { Deed, Trophies } from '../saving/trophies'
import type { Sound } from '../sound/sound'
import { voiceOf } from '../sound/voices'
import type { Together } from '../together/together'
import type { Point } from '../together/wire'
import { say, ui } from '../ui/store'
import type { Ground } from '../world/parts'
import type { Alive } from './alive'
import { createKillcam, type Seen } from './killcam'

/** Of hundred: so much comes back in a second, so many seconds after the last bite. */
const HEALS = 9, AFTER = 5
/** Seconds: how long a mark at the sight is seen; when one lies in the dark and is brought away; when one sees again. */
const MARK = 1.5, AWAY = 2.3, WAKES = 3.1
/** Metres: a shot from nearer needs no slow motion. */
const NEAR = 12

export function createHunting({ scene, camera, ground, animals, alive, together, sound, physics, person, calm, tile, tally, wake }: {
  scene: Scene; camera: PerspectiveCamera; ground: Ground; animals: Animals; alive: Alive; together: Pick<Together, 'hit'>; sound: Sound; physics: () => Physics | null; person: () => Person | null; /** "Less movement" is set. */ calm: boolean
  tile: (v: Vector3) => Point; /** Keeps what happened. Gives back all of it. */ tally: (d: Deed) => Trophies; /** One wakes up at the road. */ wake: () => void
}) {
  const film = createKillcam({ scene, camera, ground, free: (from, dir, far) => physics()?.free(from, dir, far) ?? far }), v = new Vector3(), w = new Vector3()
  let life = 100, bitten = 99, down = -1, by: Name | null = null, mark = 0, shake = 0
  const busy = () => film.on || down >= 0
  function cries(kind: Name | null, x: number, y: number, z: number, key?: string): void { if (!kind) return; const long = sound.cry(voiceOf(kind), { x, y, z }); if (long && key) animals.calls(key, long) }
  /** Where an animal is now, for the camera. */
  const where = (key: string, part: Part) => (): Seen | null => {
    const t = animals.targets().find((o) => o.key === key); if (t) return { /* The middle of all of it, with its head. */ x: t.x + (t.head.x - t.x) * 0.36, y: t.y, z: t.z + (t.head.z - t.z) * 0.36, tall: t.tall, goal: part === 'heart' ? t.heart : t.head }
    const c = alive.callers().find((o) => o.key === key); return c ? { x: c.x, y: c.y, z: c.z, tall: Math.max(c.life.high, 0.3), goal: { x: c.x, y: c.y + c.life.high * 0.7, z: c.z } } : null
  }
  function got(kind: Name | null, name: string, part: Part, far: number): void {
    const t = tally({ kill: { kind: kind ?? 'made', name, part, far }, at: Date.now() }), title = t.kills > 0 && titleFor(t.kills) !== titleFor(t.kills - 1) ? titleFor(t.kills) : null, next = nextTitle(t.kills), first = kind && t.kinds[kind]?.n === 1
    say(`${name}${perfect(part) ? `, ${PART_WORDS[part].toLowerCase()}` : ''}, ${Math.round(far)} m. ${title ? `You are a ${title} now!` : `${t.kills} ${t.kills === 1 ? 'animal' : 'animals'} so far${next && next[0] - t.kills <= 5 ? `, ${next[0] - t.kills} more to "${next[1]}"` : ''}.`}${first ? ' New in your collection.' : ''}`, { stays: title ? 7 : 4.5 })
  }
  /** Said once for those that run, and once for those that come. */
  function teach(comes: boolean): void { const name = comes ? 'fought' : 'hunted'; try { if (localStorage.getItem(name)) return; localStorage.setItem(name, '1') } catch { return } say(comes ? 'It comes for you! Hit the head or the heart, or get into the jeep.' : 'Large animals need more than one shot. In the head or the heart one is enough.', { stays: 6 }) }
  const skips = (e: Event) => { if (!film.on) return; if (e instanceof KeyboardEvent && !/^(Escape|Space|Enter|KeyF)$/.test(e.code)) return; film.skip() }
  addEventListener('pointerdown', skips); addEventListener('keydown', skips)

  return {
    /** One watches, or lies in the dark: no hand moves now. */ get busy() { return busy() },
    /** So fast time goes for the animals. */ get pace() { return film.pace }, /** What one looks at from near. */ get at() { return film.at },
    /** Something happens, so every picture counts. */ get lively() { return busy() || life < 100 || animals.targets().some((t) => t.angry) },
    /** An animal may attack now. */ get prey() { return down < 0 && ui.get().attacks },
    /** The visitor has shot. */
    shot(s: Shot): void {
      const from = tile(s.from), to = tile(s.to), far = s.from.distanceTo(s.to), { key } = s; alive.bang(s.from.x, s.from.z, key); tally({ shot: !!key }); if (!key) return together.hit(null, from, to)
      const part = s.part ?? 'body', at = where(key, part)(), is = alive.wound(key, TAKES[part], s.from, true, part === 'leg'); if (!is) return together.hit(null, from, to); mark = MARK; ui.set({ mark: { part, name: is.name, left: is.left } })
      if (is.left > 0) { together.hit(null, from, to, [key, TAKES[part]]); if (at) cries(is.kind, at.x, at.y + at.tall, at.z, key); teach(!!is.kind && !!PREY[is.kind].fights && ui.get().attacks); return }
      together.hit(key, from, to); const falls = () => { alive.hit(key) }, ends = () => got(is.kind, is.name, part, far)
      if (perfect(part) && far > NEAR && !calm && film.begin(s.from, where(key, part), falls, () => { const p = person(); if (p && down < 0) p.still = false; ui.set({ film: null }); ends() })) { const p = person(); if (p) p.still = true; ui.set({ film: { title: PART_WORDS[part], line: `${is.name}, ${Math.round(far)} m` }, mark: null }) } else { falls(); ends() }
    },
    /** One of the map bites. Not through a wall. */
    bite(t: { kind: Name; x: number; y: number; z: number; tall: number }): void {
      const p = person(), f = PREY[t.kind].fights; if (!p || !f || busy()) return; v.set(t.x, t.y + Math.min(t.tall * 0.7, 1.2), t.z); w.copy(p.place); w.y += 1; w.sub(v); const far = w.length() || 1; if ((physics()?.free(v, w.divideScalar(far), far) ?? far) < far - 0.45) return
      life = Math.max(0, life - f.bite); bitten = 0; shake = calm ? 0 : 1; if (p.power) p.scope(null); cries(t.kind, t.x, t.y + t.tall, t.z); sound.does('land', 1); ui.set({ life: Math.round(life), bites: ui.get().bites + 1 })
      if (life <= 0) { down = 0; by = t.kind; p.lies = true; p.still = true; animals.calm(); tally({ faint: true }); ui.set({ faint: true, mark: null }) }
    },
    /** Before the person moves. */ before: film.before,
    /** After them. `walks`: on foot. */
    update(dt: number, walks: boolean): void {
      film.after(dt); if (mark > 0 && (mark -= dt) <= 0) ui.set({ mark: null }); const p = person()
      if (shake > 0 && p) { shake = Math.max(0, shake - dt * 2.6); p.input.look(Math.sin(shake * 31) * 9 * shake, Math.cos(shake * 23) * 6 * shake) }
      if (down >= 0) {
        const was = down; down += dt; if (was < AWAY && down >= AWAY) { wake(); if (p) animals.away(p.place.x, p.place.z); life = 100; ui.set({ life: null }) } if (down >= WAKES) { down = -1; if (p) p.still = false; ui.set({ faint: false }); say(`The ${PREY[by ?? 'bear'].name.toLowerCase()} was stronger. You wake up at the road, and nothing is lost.`, { stays: 7 }) } return
      }
      bitten += dt; if (life < 100 && (bitten > AFTER || !walks)) { life = Math.min(100, life + HEALS * dt); const shown = life >= 100 ? null : Math.round(life); if (shown !== ui.get().life) ui.set({ life: shown }) }
    },
    /** Growls of those that begin to attack: looked at in each picture. */
    growls: (() => { const known = new Set<string>(); return () => { for (const t of animals.targets()) if (t.angry && !t.down) { if (!known.has(t.key)) { known.add(t.key); cries(t.kind, t.x, t.y + t.tall, t.z, t.key) } } else known.delete(t.key) } })(),
    skip: film.skip, ready: film.ready, hush: film.hush,
    dispose(): void { removeEventListener('pointerdown', skips); removeEventListener('keydown', skips); film.dispose(); ui.set({ mark: null, film: null, life: null, faint: false }) },
  }
}

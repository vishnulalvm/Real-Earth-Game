/** The real 3D files of what others drive or have in their hands. Each file is read once: all who have the same thing share it, and some time after the last one it goes. */
import { Group, type Object3D } from 'three'
import { lifeOf, type Life } from '../assets/life'
import { readModel, type Model } from '../assets/model'
import { seatOf } from '../assets/ride'
import type { Rider } from '../assets/shelf'

/** One copy, to be drawn by who asked for it. `rider`: how one sits on it when it has no measures of its own, like a bicycle. `free`: it is not drawn any more. */
export interface Real { thing: Object3D; life: Life | null; rider?: Rider | null; /** 0 day .. 1 night: its lamps shine. */ night?: (v: number) => void; free?: () => void }
/** Seconds that a file stays when nobody has it any more. */
const KEPT = 30
interface Made { model: Model | null; life: Life | null; front: number; rider: Rider | null; ready: Promise<void>; users: number; timer?: ReturnType<typeof setTimeout> }

/** `file`: gets it from the server. `rider`: what the server says about sitting on it, when this page knows. */
export function createReals({ file, rider = () => null, read = readModel }: { file: (thing: string, rev: number) => Promise<ArrayBuffer>; rider?: (thing: string) => Rider | null | undefined; read?: typeof readModel }) {
  const made = new Map<string, Made>(); let gone = false
  const end = (key: string, m: Made) => { clearTimeout(m.timer); m.model?.free(); m.model = null; if (made.get(key) === m) made.delete(key) }
  return {
    /** null: it cannot be had. Then one sees something like it. */
    async of(thing: string, rev: number): Promise<Real | null> {
      const key = `${thing} ${rev}`; let m = made.get(key)
      if (!m) {
        const n: Made = (m = { model: null, life: null, front: 0, rider: null, users: 0, ready: Promise.resolve() }); made.set(key, n)
        n.ready = file(thing, rev).then((b) => read(b, { wide: null })).then((model) => {
          if (gone || made.get(key) !== n) return model.free(); n.model = model; n.life = lifeOf(model.thing); n.rider = rider(thing) ?? null
          // Which way an unknown bicycle looks and how high one sits there is a guess, as for the one who rides it. What turns on it says that it was made here: then its front is where it should be.
          if (!n.life && !n.rider) { let turns = false; model.thing.traverse((o) => { turns ||= !!o.userData.turns }); const g = seatOf(model.thing); n.front = turns ? 0 : g.front; n.rider = { seat: g.seat, hands: null, feet: null } }
        })
      }
      const mine = m; clearTimeout(mine.timer); mine.users++; let back = false
      const free = () => { if (back) return; back = true; if (--mine.users <= 0) { clearTimeout(mine.timer); if (gone || !mine.model) end(key, mine); else mine.timer = setTimeout(() => end(key, mine), KEPT * 1000) } }
      try { await mine.ready } catch (e) { console.warn('What somebody has cannot be shown.', thing, e) }
      if (!mine.model) { free(); return null }
      const copy = mine.model.thing.clone(true); copy.rotation.y = mine.front
      return { thing: new Group().add(copy), life: mine.life, rider: mine.rider, night: mine.model.night, free }
    },
    dispose() { gone = true; for (const [key, m] of made) end(key, m) },
  }
}

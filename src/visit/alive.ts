/** Puts together what makes the made animals live: who of them is here (world.ts, assets.ts), who comes along (wander.ts), how they move (creatures.ts), and what the others near tell of them (together.ts). */
import type { PerspectiveCamera, Scene } from 'three'
import type { Animals } from '../animals/animals'
import { PREY } from '../animals/hunt'
import type { Name } from '../animals/kinds'
import { createCreatures, type Ask } from '../assets/creatures'
import { createWander, type Pet } from '../assets/wander'
import type { Living } from '../assets/world'
import type { Physics } from '../person/physics'
import type { Together } from '../together/together'
import type { Ground, Look } from '../world/parts'

export function createAlive({ scene, camera, look, ground, animals, physics, calm, file, prepare, together, here, known, shots }: {
  scene: Scene; camera: PerspectiveCamera; look: Look; ground: Ground; animals: Pick<Animals, 'targets' | 'fall' | 'fear' | 'bang' | 'wound'>; physics: () => Physics | null; calm: boolean
  file: (thing: string, rev: number) => Promise<ArrayBuffer>; prepare: (thing: import('three').Object3D) => Promise<unknown>; together: Pick<Together, 'beasts' | 'hit' | 'listen'>
  /** Where the visitor is. */ here: () => { x: number; z: number }; /** It stands at its own place here, so its file is there already. */ known: (key: string) => boolean
  /** Somebody else has shot. In metres. */ shots: (who: number, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => void
}) {
  const { frame } = ground, metres = (x: number, y: number) => ({ x: (x - frame.zero.x) * frame.side, z: (y - frame.zero.y) * frame.side })
  const creatures = createCreatures({ scene, look, ground, animals, physics, calm, prepare }), wander = createWander({ living: creatures, file, prepare, here, at: (r) => metres(r.x, r.y) })
  /** A shot sounded there: all that hear it run, but not the one that it hit. */
  const bang = (x: number, z: number, but?: string | null): void => { animals.bang(x, z, but); creatures.bang(x, z, but) }
  /** A shot took something from one. `mine`: of this visitor. `left` 0: it has to fall, say so with `hit`. `kind`: null for a made one. */
  function wound(key: string, points: number, from: { x: number; z: number }, mine: boolean, leg = false): { kind: Name | null; name: string; left: number; tall: number } | null {
    const made = creatures.wound(key, points, from); if (made) return { kind: null, ...made }
    const w = animals.wound(key, points, from, mine, leg); return w && { kind: w.kind, name: PREY[w.kind].name, left: w.left, tall: w.tall }
  }
  const ends = [
    together.listen({
      beasts(_f, rows) { wander.heard(rows, known); creatures.heard(rows) },
      hit(f, h) {
        if (h.key) creatures.hit(h.key); const from = h.from && metres(h.from[0], h.from[1]); if (from) { bang(from.x, from.z, h.key ?? h.hurt?.[0]); /* It falls only when the one who shot says so: so it is the same for everybody. */ if (h.hurt) wound(h.hurt[0], h.hurt[1], from, false) }
        if (h.from && h.to) shots(f.id, { ...metres(h.from[0], h.from[1]), y: h.from[2] }, { ...metres(h.to[0], h.to[1]), y: h.to[2] })
      },
    }),
    creatures.onBite((key) => together.hit(key, null, null)), ground.onShift((x, z) => creatures.moved(x, z)),
  ]
  /** For who stands here: what came along with somebody until now goes on from where it is. */
  const living: Living = { add(key, c) { wander.leave(key); creatures.add(key, c) }, remove: creatures.remove, moves: creatures.moves }
  return {
    living, aim: creatures.aim, spots: creatures.spots, callers: creatures.callers, calls: creatures.calls, pets: (list: Pet[]) => wander.mine(list), numbers: creatures.numbers,
    /** The visitor has hit it. */
    hit: creatures.hit, bang, wound,
    /** In each picture. `tell`: one is on the ground, so the others hear of it. */
    update(dt: number, ask: Omit<Ask, 'camera'>, tell: boolean): void { wander.update(dt); creatures.update(dt, { ...ask, camera }); if (tell) together.beasts(creatures.rows) },
    dispose(): void { for (const end of ends) end(); wander.dispose(); creatures.dispose() },
  }
}
export type Alive = ReturnType<typeof createAlive>

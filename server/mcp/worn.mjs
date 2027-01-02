// What an avatar wears that no shop has: parts in the shapes of a thing, each on a place of the body. They become one GLB with a node for each joint, so that they move with the body.
import { REACH, WORN_PARTS, WORN_TRIANGLES } from '../shared/limits.mjs'
import { WORN } from '../../src/person/avatar.ts'
import { edges, join, linear, place, places, shapesOf, surface } from './build.mjs'
import { no } from './limits.mjs'
import { part, tidy } from './recipe.mjs'
import { writeGlb } from './glb.mjs'

export const ON = Object.keys(WORN)
/// The same place on the other side of the body, for a part with "mirror".
const other = joint => /[RL]$/.test(joint) ? joint.slice(0, -1) + (joint.endsWith('R') ? 'L' : 'R') : joint
/// Where each place of the standing body is, in metres from the ground: [lowest, highest].
export const ABOUT = { head: [1.5, 1.74], neck: [1.42, 1.54], chest: [1.14, 1.46], belly: [0.98, 1.18], hips: [0.82, 1.02] }

/// {parts, notes}: clean, or an error with a sentence.
export function readWorn(raw) {
  let list = raw; if (list === undefined || list === null) return { parts: [], notes: [] }; if (typeof list === 'string') try { list = JSON.parse(list) } catch { /* said below */ }
  if (!Array.isArray(list)) throw no('"wear" must be a list of parts, for example [{"on":"head","shape":"cone","radius":0.16,"height":0.3,"at":[0,1.86,0],"color":"#b3261e"}].'); if (list.length > WORN_PARTS) throw no(`There are ${list.length} worn parts. At most ${WORN_PARTS} are possible. Use "repeat" and "mirror".`)
  const notes = [], parts = list.map((p, i) => {
    const on = p && typeof p === 'object' ? p.on : undefined; if (typeof on !== 'string' || !Object.hasOwn(WORN, on)) throw no(`parts[${i}]${p?.name ? ` ("${tidy(p.name, 40)}")` : ''}: "on" says on which place of the body it sits, and must be one of ${ON.join(', ')}.`)
    const { on: _, ...rest } = p, q = part(rest, i, notes); if (q.shape === 'room') throw no(`parts[${i}]: a room cannot be worn.`); if (q.picture) q.picture = null; if (q.moves) { q.moves = null; notes.push(`parts[${i}]: "moves" is only for things and was not used: what is worn moves with the body.`) } return { q, joint: WORN[on] }
  }); return { parts, notes }
}
/// {glb, facts}, or null when nothing is worn.
export function buildWorn({ parts, notes }, name) {
  if (!parts.length) return null; const joints = new Map(), said = [...notes]; let count = 0
  for (const [n, { q, joint }] of parts.entries()) {
    const who = `parts[${n}]${q.name ? ` ("${q.name}")` : ''}`, shapes = shapesOf(q, who), mid = ['tube', 'lathe', 'extrude'].includes(q.shape) ? edges(...shapes.map(s => s.m)).mid : [0, 0, 0], sides = q.mirror === 'xz' ? 4 : q.mirror ? 2 : 1
    for (const [k, by] of places(q, mid).entries()) {
      // The second of each pair is the one on the other side: see places().
      const to = q.mirror?.includes('x') && k % sides % 2 === 1 ? other(joint) : joint, looks = joints.get(to) ?? joints.set(to, new Map()).get(to)
      for (const s of shapes) {
        const m = place(s.m, by), box = edges(m); if (box.min[0] < -REACH || box.max[0] > REACH || box.min[2] < -REACH || box.max[2] > REACH || box.min[1] < -0.3 || box.max[1] > 1.74 + REACH) throw no(`${who} reaches from [${box.min.map(v => v.toFixed(2)).join(', ')}] to [${box.max.map(v => v.toFixed(2)).join(', ')}]. Nothing may be farther than ${REACH} m from the body. Metres; the feet are at y = 0, the top of the head at y = 1.74.`)
        const [key, more] = surface(s, {}, 1), g = looks.get(key) ?? looks.set(key, { ...more, p: [], n: [], c: [], i: [] }).get(key), at = g.p.length / 3, c = [...linear(s.color), s.finish === 'glass' ? 0.38 : 1]
        for (const v of m.p) g.p.push(v); for (const v of m.n) g.n.push(v); if (m.t) for (const v of m.t) g.t.push(v); for (let j = 0; j < m.p.length / 3; j++) g.c.push(...c); count += join(g, m, at); if (count > WORN_TRIANGLES) throw no(`Up to ${who} there are already more than ${WORN_TRIANGLES / 1000} thousand triangles. That is the most for what somebody wears, for many people can stand together. Lower "repeat.count", or leave out round parts that are very small.`)
      }
    }
  }
  const nodes = [{ name: 'worn', children: [] }]; for (const [name, looks] of joints) { nodes.push({ name, meshes: [...looks.values()].filter(m => m.i.length) }); nodes[0].children.push(nodes.length - 1) }
  return { glb: writeGlb(nodes, name), facts: { triangles: count, parts: parts.length, notes: said } }
}

/** What is built on squares further away: one cheap mesh with houses as plain boxes with the right roof colour, and larger roads as strips. `build` is for the worker, `draw` for the main thread. */
import { DoubleSide, MeshLambertMaterial } from 'three'
import { HOUSE, ROOF, type Pack } from '../data/pack'
import type { Drawn, Look } from '../world/parts'
import { isTower, REGIONS, regionOf } from './regions'
import { blockOf, colours, dress, shapeOf } from './shade'
import { chance, EMPTY, room, Sheet, transfer, type Part } from './shape'

const WIDE = 4, THIN = 4
/** Houses smaller than this many square metres are not seen from there, and the land there is coarse: things reach so far into it, or stand over it. */
const LEAST = 30, DEEP = 3, OVER = 1.2
export interface MiddleData { parts: (Part | null)[]; region: number }

function build(pack: Pack, side: number): { data: MiddleData; transfer: Transferable[] } {
  const parts = EMPTY(), region = regionOf(pack), houses = pack.houses(), roads = pack.roads().filter((r) => r.kind < 4), low: [number, number, number] = [0, 1e9, 0], high: [number, number, number] = [side, -1e9, side]
  for (const h of houses) { low[1] = Math.min(low[1], h.floor - DEEP); high[1] = Math.max(high[1], h.floor + h.height + 3); for (let i = 0; i < h.rings[0].length; i += 2) for (const [k, v] of [[0, h.rings[0][i] * side], [2, h.rings[0][i + 1] * side]]) { low[k] = Math.min(low[k], v - 5); high[k] = Math.max(high[k], v + 5) } }
  for (const r of roads) for (let i = 1; i < r.points.length; i += 3) { low[1] = Math.min(low[1], r.points[i] - 1); high[1] = Math.max(high[1], r.points[i] + 4) }
  if (low[1] > high[1]) return { data: { parts, region }, transfer: [] }
  const { at, scale } = room(low, high), s = new Sheet(at, scale, WIDE, THIN)
  let glass = 0; const put = (x: number, y: number, z: number, wall: number, top: number) => { const c = s.corner(x, y, z); s.b[c * THIN] = wall; s.b[c * THIN + 1] = top; s.b[c * THIN + 2] = glass; return c }
  for (const r of roads) {
    const p = r.points, w = r.width / 2 + 0.4
    let last = -1
    for (let i = 0; i < p.length; i += 3) {
      const a = Math.max(0, i - 3), b = Math.min(p.length - 3, i + 3), dx = (p[b] - p[a]) * side, dz = (p[b + 2] - p[a + 2]) * side, l = Math.hypot(dx, dz) || 1, x = p[i] * side, z = p[i + 2] * side, c = put(x + (dz / l) * w, p[i + 1] + OVER, z - (dx / l) * w, 0, 100 + r.surface); put(x - (dz / l) * w, p[i + 1] + OVER, z + (dx / l) * w, 0, 100 + r.surface)
      if (last >= 0) { s.tri(last + 1, c + 1, c); s.tri(last + 1, c, last) } last = c
    }
  }
  for (const h of houses) {
    const r = h.rings[0], n = r.length; if (n < 6) continue
    // The box along the longest side.
    let dx = 1, dz = 0, best = 0; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, x = r[j] - r[i], z = r[j + 1] - r[i + 1], l = Math.hypot(x, z); if (l > best) { best = l; dx = x / l; dz = z / l } }
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < n; i += 2) { const a = (r[i] * dx + r[i + 1] * dz) * side, b = (r[i + 1] * dx - r[i] * dz) * side; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b) }
    if ((a1 - a0) * (b1 - b0) < LEAST) continue
    glass = isTower(h, region) ? 1 : 0
    const sloped = h.roof !== ROOF.flat && h.rings.length === 1 && h.kind !== HOUSE.industry && !glass, wall = h.colour & 15, top = (h.roof === ROOF.tiles ? 16 : h.roof === ROOF.metal ? 32 : 48) + Math.floor(chance(h.seed, 0) * 4), y0 = h.floor - DEEP, y1 = h.floor + h.height, half = (b1 - b0) / 2, over = sloped ? 0.4 : 0
    const c = (a: number, b: number, y: number) => put(a * dx - b * dz, y, a * dz + b * dx, wall, top), k = c(a0 - over, b0 - over, y0); c(a1 + over, b0 - over, y0); c(a1 + over, b1 + over, y0); c(a0 - over, b1 + over, y0); c(a0 - over, b0 - over, y1); c(a1 + over, b0 - over, y1); c(a1 + over, b1 + over, y1); c(a0 - over, b1 + over, y1)
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; s.tri(k + f, k + e, k + 4 + e); s.tri(k + f, k + 4 + e, k + 4 + f) }
    if (sloped) {
      const long = a1 - a0 > b1 - b0, deep = Math.min(half, (a1 - a0) / 2), up = y1 + Math.min(deep * (h.roof === ROOF.metal ? 0.2 : REGIONS[region].steep), 5), m = (b0 + b1) / 2, e = (a0 + a1) / 2, p = long ? c(a0 + deep, m, up) : c(e, b0 + deep, up), q = long ? c(a1 - deep, m, up) : c(e, b1 - deep, up), [c0, c1, c2, c3] = [k + 4, k + 5, k + 6, k + 7]
      if (long) { s.tri(c1, c0, p); s.tri(c1, p, q); s.tri(c2, c1, q); s.tri(c3, c2, q); s.tri(c3, q, p); s.tri(c0, c3, p) } else { s.tri(c1, c0, p); s.tri(c2, c1, p); s.tri(c2, p, q); s.tri(c3, c2, q); s.tri(c0, c3, q); s.tri(c0, q, p) }
    } else { s.tri(k + 7, k + 6, k + 5); s.tri(k + 7, k + 5, k + 4) }
  }
  parts[0] = s.done(); return { data: { parts, region }, transfer: transfer(parts) }
}

function draw(data: MiddleData, look: Look): Drawn {
  const born = { value: 1 }, r = REGIONS[data.region], material = new MeshLambertMaterial({ flatShading: true, side: DoubleSide }), free: (() => void)[] = [() => material.dispose()]
  const all = [...r.walls, ...r.tiles, ...r.tiles, ...r.tiles, ...r.tiles].slice(0, 32); r.metal.forEach((c) => all.push(c)); while (all.length < 48) all.push(r.metal[0]); for (let i = 0; i < 4; i++) all.push(r.flat)
  dress(material, 'middle', look, 'houses', born, { uAll: { value: colours(all) } }, {
    head: `attribute vec4 aLook; flat varying vec2 vLook; varying float vTall;`,
    place: `vLook = aLook.xy; vTall = aLook.z; { vec2 at = (modelMatrix * vec4(position, 1.)).xz; float k = min(uBorn, front(at)); transformed.y -= (1. - k) * (1. - k) * 1200.; }`,
    after: `mvPosition.xyz *= .998; gl_Position = projectionMatrix * mvPosition;`,
    inside: `flat varying vec2 vLook; varying float vTall; uniform vec3 uAll[52];`,
    // Which way a face looks is known from the screen alone: level ones are roofs.
    colour: `vec3 across_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); float up_ = abs(dot(across_, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)));
if (vLook.y > 99.) diffuseColor.rgb = vLook.y > 101.5 && vLook.y < 102.5 ? vec3(.26, .17, .11) : vec3(.15, .148, .145); else diffuseColor.rgb = up_ > .3 ? uAll[int(vLook.y + .5)] * .85 : mix(uAll[int(vLook.x + .5)] * .72, vec3(.20, .23, .25), vTall * .6);`,
    glow: `if (vLook.y < 99. && up_ < .3) totalEmissiveRadiance += smoothstep(.3, .9, uNight) * vec3(1., .62, .28) * .10;`,
  })
  const blocks = data.parts.map((p) => { if (!p) return null; const shape = shapeOf(p, WIDE, THIN, [['position', 'shorts', 0, 3], ['aLook', 'bytes', 0, 4]]); free.push(() => shape.main.dispose()); return blockOf(p, shape, material, () => {}).block })
  return { blocks, born, dispose: () => { for (const f of free) f() } }
}
export const middle = { build, draw }
export { build as buildMiddle, draw as drawMiddle }

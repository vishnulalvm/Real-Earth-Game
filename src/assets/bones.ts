/**
 * From an animal that an AI made (stiff pieces with extras.bone) to one soft skin over joints: a leg gets a knee and an ankle, a long neck or tail two or three joints in a row. All copies of an animal share it.
 * One SkinnedMesh for each kind of surface. How the joints move: gait.ts.
 */
import { Bone as Joint3, BufferAttribute, BufferGeometry, DetachedBindMode, Group, Matrix3, Matrix4, Skeleton, SkinnedMesh, Sphere, Vector3, type Material, type Mesh, type MeshStandardMaterial, type Object3D, type WebGLProgramParametersWithUniforms } from 'three'
import type { Look } from '../world/parts'
import { readBone, type AnimalLife, type Bone, type BoneName, type Three } from './life'

/** Points with their direction, colour (four numbers) and place in a picture, and three numbers of points for each triangle. */
export interface Soup { p: number[]; n: number[]; c: number[]; t: number[]; i: number[] }
/** `up`: the joint it hangs on, -1 for the first. `at`: where it is when nothing moves. */
export interface Joint { kind: BoneName | 'body'; side: -1 | 0 | 1; up: number; at: Three }
/** Joints one behind the other, and the far end. */
export interface Row { side: -1 | 0 | 1; order: number; joints: number[]; end: Three }
/** `sole`: where it stands; `toe`: about what it rolls off. `a`, `b`: thigh and shin. `pole`: to where the knee looks. */
export interface Leg extends Row { sole: Three; toe: Three; a: number; b: number; pole: Three }
/** `open`, `shut`: how far it has to be turned to be spread, and to lie at the body. `flat`: turned about its own length first; `hug`: at last. */
export interface Wing extends Row { open: number; shut: number; flat: number; hug: number }
export interface Frame {
  life: AnimalLife; joints: Joint[]; /** The hips first, then to the front. A snake has five. */ body: number[]
  heads: Row[]; jaws: number[]; tails: Row[]; arms: Row[]; legs: Leg[]; wings: Wing[]
  /** From the hip to the ground, and how far a foot can reach. */ leg: number; reach: number
  /** The underside of the body, its middle, its top, and half of its width. */ belly: number; mid: number; top: number; half: number
  /** How the mouth comes to the ground: the neck, and the whole body, radians. */ graze: number; bow: number
}
export interface Part { geometry: BufferGeometry; material: Material; source: Material; casts: boolean }
export interface Shape { frame: Frame; parts: Part[]; triangles: number; /** How many wear it, and since when nobody does. */ users: number; idle: number; free: () => void }

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }, clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
const far = (a: Three, b: Three) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** More legs than this stay stiff. */
const LEGS = 12

/** Cuts long edges in the middle until none is longer than `long`: what has no points between its ends cannot bend. Both sides of an edge are cut at the same place, so nothing opens. */
export function finer(s: Soup, long: number, most = 6000): void {
  for (let round = 0; round < 6; round++) {
    const out: number[] = [], cut = new Map<number, number>(), many = s.p.length / 3; let any = false
    const middle = (a: number, b: number): number => {
      if (Math.hypot(s.p[a * 3] - s.p[b * 3], s.p[a * 3 + 1] - s.p[b * 3 + 1], s.p[a * 3 + 2] - s.p[b * 3 + 2]) <= long) return -1
      const key = Math.min(a, b) * many + Math.max(a, b); let k = cut.get(key); if (k !== undefined) return k
      k = s.p.length / 3; cut.set(key, k); for (const [list, each] of [[s.p, 3], [s.n, 3], [s.c, 4], [s.t, 2]] as const) for (let i = 0; i < each; i++) list.push((list[a * each + i] + list[b * each + i]) / 2)
      const l = Math.hypot(s.n[k * 3], s.n[k * 3 + 1], s.n[k * 3 + 2]) || 1; for (let i = 0; i < 3; i++) s.n[k * 3 + i] /= l; return k
    }
    for (let i = 0; i < s.i.length; i += 3) {
      const a = s.i[i], b = s.i[i + 1], c = s.i[i + 2], x = middle(a, b), y = middle(b, c), z = middle(c, a), n = +(x >= 0) + +(y >= 0) + +(z >= 0); if (!n) { out.push(a, b, c); continue } any = true
      if (n === 3) out.push(a, x, z, x, b, y, z, y, c, x, y, z)
      else if (n === 1) { if (x >= 0) out.push(a, x, c, x, b, c); else if (y >= 0) out.push(a, b, y, a, y, c); else out.push(a, b, z, z, b, c) }
      else if (x < 0) out.push(a, b, y, a, y, z, z, y, c); else if (y < 0) out.push(a, x, z, x, b, c, x, c, z); else out.push(a, x, y, a, y, c, x, b, y)
    }
    s.i = out; if (!any || out.length > most * 3) return
  }
}

/** The middles of the triangles and how large they are: x, y, z, area. So a round end with many small ones counts no more than it is. Of very many only some: that is enough to find the middle of a leg. */
export function marks(list: Soup[]): number[] {
  const out: number[] = [], each = 3 * Math.ceil(list.reduce((s, o) => s + o.i.length / 3, 0) / 700)
  for (const { p, i } of list) for (let k = 0; k < i.length; k += each) { const a = i[k] * 3, b = i[k + 1] * 3, c = i[k + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; out.push((p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3, Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 + 1e-9) }
  return out
}
/** The middle of those for which `which` holds. */
function middleOf(m: number[], which: (x: number, y: number, z: number) => boolean): Three | null { let x = 0, y = 0, z = 0, w = 0; for (let i = 0; i < m.length; i += 4) if (which(m[i], m[i + 1], m[i + 2])) { x += m[i] * m[i + 3]; y += m[i + 1] * m[i + 3]; z += m[i + 2] * m[i + 3]; w += m[i + 3] } return w ? [x / w, y / w, z / w] : null }
/** Where the middle of something long is, at these shares of the way from its joint to its end. It may be bent. */
export function along(at: Three, m: number[], shares: number[], end?: Three): { points: Three[]; end: Three; long: number; thick: number } {
  let most = 0; for (let i = 0; i < m.length; i += 4) most = Math.max(most, Math.hypot(m[i] - at[0], m[i + 1] - at[1], m[i + 2] - at[2])); const tip = end ?? middleOf(m, (x, y, z) => Math.hypot(x - at[0], y - at[1], z - at[2]) > most * 0.88) ?? at, long = Math.max(end ? far(at, end) : most, 1e-3)
  const points = shares.map((s): Three => middleOf(m, (x, y, z) => Math.abs(Math.hypot(x - at[0], y - at[1], z - at[2]) / long - s) < 0.1) ?? [at[0] + (tip[0] - at[0]) * s, at[1] + (tip[1] - at[1]) * s, at[2] + (tip[2] - at[2]) * s])
  let wide = 0, sum = 0; const all = [at, ...points, tip]; for (let i = 0; i < m.length; i += 4) { let d = 1e9; for (let k = 0; k + 1 < all.length; k++) d = Math.min(d, toLine(m[i], m[i + 1], m[i + 2], all[k], all[k + 1], true, true).d); wide += d * m[i + 3]; sum += m[i + 3] }
  return { points, end: tip, long, thick: (2 * wide) / (sum || 1) }
}
const near = { t: 0, d: 0 }
/** Metres along a line, and from it. `first`, `last`: it ends there. */
function toLine(x: number, y: number, z: number, a: Three, b: Three, first: boolean, last: boolean): { t: number; d: number } {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1e-6; let t = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l; if (first && t < 0) t = 0; if (last && t > l) t = l
  near.t = t; near.d = Math.hypot(x - a[0] - (dx * t) / l, y - a[1] - (dy * t) / l, z - a[2] - (dz * t) / l); return near
}

/** To which two joints a point belongs, and how much to the second one. */
export type Weigh = (x: number, y: number, z: number, out: { a: number; b: number; w: number }) => void
/** Along a row: soft at each joint. Before the first one it belongs to what the row hangs on, so that it never comes off. */
function weighRow(points: Three[], joints: number[], up: number, soft: number): Weigh {
  const at: number[] = [0], n = joints.length; for (let k = 1; k < points.length; k++) at.push(at[k - 1] + far(points[k - 1], points[k]))
  const half = joints.map((_, k) => Math.max(1e-4, Math.min(soft, 0.42 * (at[k + 1] - at[k]), k ? 0.42 * (at[k] - at[k - 1]) : Infinity)))
  return (x, y, z, out) => {
    let s = 0, best = Infinity; for (let k = 0; k < n; k++) { const { t, d } = toLine(x, y, z, points[k], points[k + 1], k > 0, k < n - 1); if (d < best - 1e-9) { best = d; s = at[k] + t } }
    let k = 0; while (k + 1 < n && s > (at[k] + at[k + 1]) / 2) k++
    out.a = k ? joints[k - 1] : up; out.b = joints[k]; out.w = smooth(at[k] - half[k], at[k] + half[k], s)
  }
}

interface Group_ { bone: Bone | null; soups: Soup[]; marks: number[] }
/** Joints for all pieces, and which point belongs to which. Pure: the pieces are changed only where they have to get finer. */
export function frameFrom(groups: Map<string, { bone: Bone | null; soups: Soup[] }>, life: AnimalLife): { frame: Frame; weigh: Map<string, Weigh> } {
  const joints: Joint[] = [], weigh = new Map<string, Weigh>(), all: [string, Group_][] = [...groups].map(([key, g]) => [key, { ...g, marks: marks(g.soups) }]), add = (kind: Joint['kind'], side: Joint['side'], up: number, at: Three) => joints.push({ kind, side, up, at }) - 1
  const of = (name: BoneName) => all.filter(([, g]) => g.bone?.bone === name).sort((a, b) => a[1].bone!.order - b[1].bone!.order || a[1].bone!.side - b[1].bone!.side), body = all.find(([, g]) => !g.bone)?.[1], m = body?.marks.length ? body.marks : all.flatMap(([, g]) => g.marks)
  let low = Infinity, top = -Infinity, z0 = Infinity, z1 = -Infinity, half = 0; for (let i = 0; i < m.length; i += 4) { low = Math.min(low, m[i + 1]); top = Math.max(top, m[i + 1]); z0 = Math.min(z0, m[i + 2]); z1 = Math.max(z1, m[i + 2]); half = Math.max(half, Math.abs(m[i])) } let highest = top; for (const [, g] of all) for (let i = 1; i < g.marks.length; i += 4) highest = Math.max(highest, g.marks[i])
  const legs_ = of('leg').slice(0, LEGS), legZ = legs_.map(([, g]) => g.bone!.at[2]), front = Math.min(...legZ), back = Math.max(...legZ), mid = (low + top) / 2, long = Math.max(z1 - z0, 0.01), hipY = legs_.length ? legs_.reduce((s, [, g]) => s + g.bone!.at[1], 0) / legs_.length : mid

  // ---- The body: hips and chest, or a row of five for what has no legs and is long.
  const spine: number[] = []; let onBody: Weigh, upFor: (z: number) => number
  if (!legs_.length && life.way === 'walks' && life.legs === 0 && long > 2.4 * Math.max(half * 2, top - low)) {
    const n = 5, at = (k: number) => z1 - ((k + 0.5) / n) * long; for (let k = 0; k < n; k++) spine.push(add('body', 0, k - 1, [0, mid, at(k)]))
    onBody = (_x, _y, z, o) => { const s = clamp((z1 - z) / long * n - 0.5, 0, n - 1), k = Math.min(Math.floor(s), n - 2); o.a = spine[k]; o.b = spine[k + 1]; o.w = smooth(0, 1, s - k) }; upFor = (z) => spine[clamp(Math.round(((z1 - z) / long) * n - 0.5), 0, n - 1)]
  } else if (legs_.length) {
    const four = back - front > 0.16 * long, from = four ? back - 0.22 * (back - front) : back - 0.06 * long, to = four ? front + 0.22 * (back - front) : back - 0.3 * long; spine.push(add('body', 0, -1, [0, hipY, back])); spine.push(add('body', 0, 0, [0, (hipY + mid) / 2, (from + to) / 2]))
    const share = (z: number) => smooth(from, to, z); onBody = (_x, _y, z, o) => { o.a = spine[0]; o.b = spine[1]; o.w = share(z) }; upFor = (z) => spine[share(z) > 0.5 ? 1 : 0]
  } else { spine.push(add('body', 0, -1, [0, mid, (z0 + z1) / 2])); onBody = (_x, _y, _z, o) => { o.a = o.b = spine[0]; o.w = 1 }; upFor = () => spine[0] }
  for (const [key, g] of all) if (!g.bone) weigh.set(key, onBody)

  /** A neck or a tail: as many joints as it is long for its thickness. */
  function row(key: string, g: Group_, most: number): Row & { long: number } {
    const at = g.bone!.at, first = along(at, g.marks, []), many = Math.min(most, first.long > 3.6 * first.thick ? 3 : first.long > 1.9 * first.thick ? 2 : 1); if (many > 1) { for (const s of g.soups) finer(s, (first.long / many) * 0.34); g.marks = marks(g.soups) }
    const { points, end, thick } = along(at, g.marks, many === 3 ? [0.35, 0.68] : many === 2 ? [0.54] : []), up = upFor(at[2]), list: number[] = []; for (const p of [at, ...points]) list.push(add(g.bone!.bone, g.bone!.side, list.at(-1) ?? up, p))
    weigh.set(key, weighRow([at, ...points, end], list, up, Math.max(thick * 0.55, first.long * 0.06))); return { side: g.bone!.side, order: g.bone!.order, joints: list, end, long: first.long }
  }
  const heads = of('head').map(([key, g]) => row(key, g, 3)), tails = of('tail').map(([key, g]) => row(key, g, 3)), arms = of('arm').map(([key, g]) => row(key, g, 1))
  const jaws = of('jaw').map(([key, g]) => { const at = g.bone!.at, h = heads.toSorted((a, b) => far(a.end, at) - far(b.end, at))[0], up = h?.joints.at(-1) ?? upFor(at[2]), j = add('jaw', 0, up, at); weigh.set(key, (_x, _y, _z, o) => { o.a = o.b = j; o.w = 1 }); return j })

  // ---- Legs: thigh, shin, foot.
  const legs = legs_.map(([key, g]): Leg => {
    const at = g.bone!.at; let least = Infinity; for (const s of g.soups) for (let i = 1; i < s.p.length; i += 3) least = Math.min(least, s.p[i]); const high = Math.max(at[1] - least, 1e-3); for (const s of g.soups) finer(s, Math.max(high, along(at, g.marks, []).long) * 0.16); g.marks = marks(g.soups)
    const sole = middleOf(g.marks, (_x, y) => y < least + high * 0.07) ?? [at[0], least, at[2]], { points: [knee, ankle], thick } = along(at, g.marks, [0.5, 0.84], sole); sole[1] = least; let toeZ = sole[2]; for (let i = 0; i < g.marks.length; i += 4) if (g.marks[i + 1] < least + high * 0.12) toeZ = Math.min(toeZ, g.marks[i + 2])
    // The middle of a leg is where it is in the file. Is it straight, then the knee of a front leg looks to the front and the one of a hind leg to the back; who has two looks to the front; and the knees of an insect look up.
    const d: Three = [ankle[0] - at[0], ankle[1] - at[1], ankle[2] - at[2]], l = Math.hypot(...d) || 1, t = ((knee[0] - at[0]) * d[0] + (knee[1] - at[1]) * d[1] + (knee[2] - at[2]) * d[2]) / l / l, off: Three = [knee[0] - at[0] - d[0] * t, knee[1] - at[1] - d[1] * t, knee[2] - at[2] - d[2] * t], bent = Math.hypot(...off), many = legs_.length > 4, hind = legs_.length > 2 && at[2] > (front + back) / 2
    const pole: Three = bent > 0.06 * l ? [off[0] / bent, off[1] / bent, off[2] / bent] : many ? [g.bone!.side * 0.5, 0.86, 0] : [0, 0, hind ? 1 : -1]; if (bent <= 0.06 * l) for (let i = 0; i < 3; i++) knee[i] = at[i] + d[i] * t
    const up = upFor(at[2]), thigh = add('leg', g.bone!.side, up, at), shin = add('leg', g.bone!.side, thigh, knee), foot = add('leg', g.bone!.side, shin, ankle); weigh.set(key, weighRow([at, knee, ankle, sole], [thigh, shin, foot], up, Math.max(thick * 0.5, high * 0.05)))
    return { side: g.bone!.side, order: g.bone!.order, joints: [thigh, shin, foot], end: sole, sole, toe: [sole[0], least, toeZ], a: far(at, knee), b: far(knee, ankle), pole }
  })
  for (const [key] of of('leg').slice(LEGS)) weigh.set(key, onBody)

  // ---- Wings: some are made spread, some lie at the body already.
  const wings = of('wing').map(([key, g]): Wing => {
    const at = g.bone!.at, first = along(at, g.marks, []); for (const s of g.soups) finer(s, first.long * 0.3); g.marks = marks(g.soups); const side = g.bone!.side || (first.end[0] >= at[0] ? 1 : -1), { points, end } = along(at, g.marks, [0.5]), up = upFor(at[2]), a = add('wing', side, up, at), b = add('wing', side, a, points[0])
    weigh.set(key, weighRow([at, points[0], end], [a, b], up, first.long * 0.1)); const dx = end[0] - at[0], dz = end[2] - at[2], lies = Math.abs(dz) > Math.abs(dx) * 1.2, now = Math.atan2(-dz, dx), wide = side > 0 ? 0 : Math.PI
    return { side, order: g.bone!.order, joints: [a, b], end, open: wrap(wide - now), shut: lies ? 0 : wrap(wide - side * 1.42 - now), flat: lies ? side * 1.2 : 0, hug: lies ? 0 : -side * 1.25 }
  })

  const leg = legs.length ? legs.reduce((s, l) => s + joints[l.joints[0]].at[1] - l.sole[1], 0) / legs.length : Math.max(life.high, 0.02), reach = Math.max(leg, ...legs.map((l) => 0.7 * Math.hypot(l.sole[0] - joints[l.joints[0]].at[0], l.sole[2] - joints[l.joints[0]].at[2])))
  const frame: Frame = { life, joints, body: spine, heads, jaws, tails, arms, legs, wings, leg: Math.max(leg, 0.01), reach: Math.max(reach, 0.01), belly: Math.max(low, 0), mid, top: highest, half, graze: 0, bow: 0 }; Object.assign(frame, mouthDown(frame)); return { frame, weigh }
}
/** How far the neck, and with a short one the body too, has to go down so that the mouth is at the ground. */
function mouthDown(f: Frame): { graze: number; bow: number } {
  const h = f.heads[0]; if (!h) return { graze: 0, bow: f.legs.length ? 0.3 : 0 }; const hips = f.joints[f.body[0]].at, row = [...h.joints.map((j) => f.joints[j].at), h.end]; let best = { graze: 1.2, bow: 0.5 }, least = Infinity
  for (let bow = 0; bow <= 0.62; bow += 0.1) for (let g = 0; g <= 1.5; g += 0.1) {
    const by = (a: number, y: number, z: number) => y * Math.cos(a) - z * Math.sin(a); let y = hips[1] + by(-bow, row[0][1] - hips[1], row[0][2] - hips[2]); for (let k = 0; k + 1 < row.length; k++) y += by(-bow - (g * (k + 1)) / h.joints.length, row[k + 1][1] - row[k][1], row[k + 1][2] - row[k][2])
    const miss = Math.abs(y - f.top * 0.04) + bow * (f.legs.length > 2 ? 0.55 : 0.25) * f.top + g * 0.02 * f.top; if (miss < least) { least = miss; best = { graze: g, bow } }
  }
  return best
}

// ---------- three.js ----------

const HEAD = /* glsl */`varying float vShown; varying vec3 vFromEye; uniform float uLast;`, INSIDE = /* glsl */`varying float vShown; varying vec3 vFromEye; uniform vec3 uHaze; uniform float uHazeFrom, uHazeTo, uNight;`
/** In the haze like everything else, and it comes and goes in fine dots: how much of it is there stands in a joint of its own behind the others, so that all copies can have the same material.
 * How far it is from the eye is written here and not taken from three.js: what shines by itself (the points of light in the eyes) has no light to calculate, so three.js does not know it there, and the program would be broken. */
function dressed(source: Material, look: Look, last: number): Material {
  const m = source.clone(); m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, { uLast: { value: last }, uHaze: look.haze, uHazeFrom: look.hazeFrom, uHazeTo: look.hazeTo, uNight: look.night })
    s.vertexShader = s.vertexShader.replace('#include <skinning_pars_vertex>', `#include <skinning_pars_vertex>\n${HEAD}`).replace('#include <skinning_vertex>', '#include <skinning_vertex>\n  vShown = getBoneMatrix(uLast)[0][0];').replace('#include <project_vertex>', '#include <project_vertex>\n  vFromEye = mvPosition.xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${INSIDE}`).replace('#include <color_fragment>', '#include <color_fragment>\n  if (vShown < .999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= vShown) discard;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - .25 * uNight), uHaze, smoothstep(uHazeFrom, uHazeTo, length(vFromEye)));')
  }
  m.customProgramCacheKey = () => 'creature'; return m
}

/** Reads the pieces of a loaded model, each in the space of the whole thing. */
export function piecesOf(thing: Object3D): { groups: Map<string, { bone: Bone | null; soups: Soup[] }>; of: { soup: Soup; key: string; material: Material; casts: boolean }[] } {
  const groups = new Map<string, { bone: Bone | null; soups: Soup[] }>(), of: { soup: Soup; key: string; material: Material; casts: boolean }[] = [], m = new Matrix4(), turn = new Matrix3(), v = new Vector3(); thing.updateMatrixWorld(true); const back = thing.matrixWorld.clone().invert()
  thing.traverse((o) => {
    const mesh = o as Mesh; if (!mesh.isMesh) return; const g = mesh.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color'), t = g.getAttribute('uv'); if (!p) return
    let bone: Bone | null = null; for (let q: Object3D | null = o; q && !bone; q = q.parent) bone = q.userData.bone ? readBone(q.userData) : null
    m.multiplyMatrices(back, mesh.matrixWorld); turn.getNormalMatrix(m); const s: Soup = { p: [], n: [], c: [], t: [], i: [] }, flip = m.determinant() < 0
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); s.p.push(v.x, v.y, v.z); if (n) v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize(); else v.set(0, 1, 0); s.n.push(v.x, v.y, v.z); s.c.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1, c && c.itemSize > 3 ? c.getW(i) : 1); s.t.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0) }
    const many = g.index ? g.index.count : p.count; for (let i = 0; i + 2 < many; i += 3) { const a = g.index ? g.index.getX(i) : i, b = g.index ? g.index.getX(i + 1) : i + 1, e = g.index ? g.index.getX(i + 2) : i + 2; s.i.push(a, flip ? e : b, flip ? b : e) }
    const key = bone ? `${bone.bone} ${bone.side} ${bone.order}` : 'body'; let list = groups.get(key); if (!list) groups.set(key, (list = { bone, soups: [] })); list.soups.push(s); of.push({ soup: s, key, material: Array.isArray(mesh.material) ? mesh.material[0] : mesh.material, casts: mesh.castShadow })
  })
  return { groups, of }
}

export function shapeOf(thing: Object3D, life: AnimalLife, look: Look): Shape {
  const { groups, of } = piecesOf(thing), { frame, weigh } = frameFrom(groups, life), by = new Map<Material, typeof of>(); for (const o of of) { const list = by.get(o.material); if (list) list.push(o); else by.set(o.material, [o]) }
  const parts: Part[] = [], out = { a: 0, b: 0, w: 0 }, round = new Sphere(new Vector3(0, frame.top * 0.5, 0), Math.max(life.long, life.wide * 2, frame.top) * 0.95); let triangles = 0
  for (const [source, list] of by) {
    const count = list.reduce((s, o) => s + o.soup.p.length / 3, 0), many = list.reduce((s, o) => s + o.soup.i.length, 0), clear = (source as MeshStandardMaterial).vertexColors && list.some((o) => o.soup.c.some((v, i) => i % 4 === 3 && v < 1)), each = clear ? 4 : 3
    const p = new Float32Array(count * 3), n = new Float32Array(count * 3), c = new Float32Array(count * each), t = new Float32Array(count * 2), j = new Uint8Array(count * 4), w = new Uint8Array(count * 4), index = count > 65535 ? new Uint32Array(many) : new Uint16Array(many); let at = 0, to = 0
    for (const { soup: s, key } of list) {
      const how = weigh.get(key)!; p.set(s.p, at * 3); n.set(s.n, at * 3); t.set(s.t, at * 2)
      for (let i = 0; i < s.p.length / 3; i++) { for (let k = 0; k < each; k++) c[(at + i) * each + k] = s.c[i * 4 + k]; how(s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2], out); const o = (at + i) * 4; j[o] = out.a; j[o + 1] = out.b; w[o + 1] = Math.round(out.w * 255); w[o] = 255 - w[o + 1] }
      for (let i = 0; i < s.i.length; i++) index[to++] = at + s.i[i]; at += s.p.length / 3
    }
    const g = new BufferGeometry(); for (const [name, data, size, whole] of [['position', p, 3, false], ['normal', n, 3, false], ['uv', t, 2, false], ['skinIndex', j, 4, false], ['skinWeight', w, 4, true]] as const) g.setAttribute(name, new BufferAttribute(data, size, whole)); if ((source as MeshStandardMaterial).vertexColors) g.setAttribute('color', new BufferAttribute(c, each)); g.setIndex(new BufferAttribute(index, 1)); g.boundingSphere = round
    parts.push({ geometry: g, material: dressed(source, look, frame.joints.length), source, casts: list.some((o) => o.casts) }); triangles += many / 3
  }
  return { frame, parts, triangles, users: 0, idle: 0, free() { for (const q of parts) { q.geometry.dispose(); q.material.dispose() } } }
}

/** The joints are calculated by gait.ts, right into the table of the graphics card: nothing of three.js turns them. */
class Table extends Skeleton { fresh = true; override update(): void { if (this.fresh && this.boneTexture) this.boneTexture.needsUpdate = true; this.fresh = false } }
export interface Worn { group: Group; /** 16 numbers for each joint, for `hold` in gait.ts. */ table: Float32Array; changed: () => void; /** 0 .. 1 of it is there. */ show: (v: number) => void; shadow: (on: boolean) => void; free: () => void }
/** One animal that is drawn. */
export function wearShape(s: Shape): Worn {
  const many = s.frame.joints.length + 1, one = new Joint3(), bones = new Table(Array<Joint3>(many).fill(one), Array.from({ length: many }, () => new Matrix4())); bones.computeBoneTexture(); const table = bones.boneMatrices as Float32Array, group = new Group(), last = (many - 1) * 16, still = new Matrix4(); for (let i = 0; i < many; i++) still.toArray(table, i * 16)
  const meshes = s.parts.map((q) => { const m = new SkinnedMesh(q.geometry, q.material); m.bindMode = DetachedBindMode; m.bind(bones, still); m.boundingSphere = q.geometry.boundingSphere!.clone(); m.castShadow = q.casts; m.receiveShadow = true; m.name = 'creature'; group.add(m); return m }); s.users++
  return {
    group, table, changed() { bones.fresh = true }, show(v) { group.visible = v > 0.002; table[last] = v; bones.fresh = true }, shadow(on) { meshes.forEach((m, i) => { m.castShadow = on && s.parts[i].casts }) },
    free() { group.removeFromParent(); bones.dispose(); s.users--; s.idle = 0 },
  }
}

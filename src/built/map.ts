/** The round map: dark and calm, drawn from the same packages. What is around the person is kept as one picture that is only turned and moved, so a frame costs next to nothing. */
import { ROAD, WATER, type Pack } from '../data/pack'
import type { Frame } from '../world/geo'
import type { Piece } from '../world/parts'

const GROUND = '#1a1f22', HOUSE = '#30373b', WATERS = '#183c5a', FIELD = '#1b3338', BLUE = '#4aa3ff', GOLD = '#ffd44a'
/** Colour of a road, and its least width in points of the screen. By class. */
const ROADS: [string, number][] = [['#c9a468', 3], ['#c3a573', 2.6], ['#b6a686', 2.2], ['#a5a298', 1.8], ['#8b9094', 1.4], ['#6d7377', 1], ['#6b6558', 0.9], ['#5b6061', 0.7], ['#565c66', 1]]
interface Lines { water: Path2D; field: Path2D; lines: [Path2D, number][]; houses: Path2D; roads: [Path2D, number, number][] }
/** Shapes of a square in shares of its side. Made once for each package, and gone with it. */
const known = new WeakMap<Pack, Lines>()
function linesOf(pack: Pack): Lines {
  const old = known.get(pack); if (old) return old
  const water = new Path2D(), field = new Path2D(), houses = new Path2D(), lines = new Map<number, Path2D>(), roads = new Map<number, [Path2D, number, number]>()
  const trace = (p: Path2D, r: Float32Array, each: number, close: boolean) => { for (let i = 0; i < r.length; i += each) if (i) p.lineTo(r[i], r[i + each - 1]); else p.moveTo(r[0], r[each - 1]); if (close) p.closePath() }
  for (const w of pack.waters()) if (w.line) { const k = Math.max(1, Math.round(w.width)); let p = lines.get(k); if (!p) lines.set(k, (p = new Path2D())); if (w.rings[0]) trace(p, w.rings[0], 3, false) } else for (const r of w.rings) trace(w.kind === WATER.wetField ? field : water, r, 3, true)
  for (const h of pack.houses()) for (const r of h.rings) trace(houses, r, 2, true)
  for (const r of pack.roads()) { const wide = Math.round(r.width * 2) / 2, k = r.kind * 100 + wide; let p = roads.get(k); if (!p) roads.set(k, (p = [new Path2D(), r.kind, wide])); trace(p[0], r.points, 3, false) }
  const order = (k: number) => k === ROAD.rail ? 6.5 : k, made = { water, field, houses, lines: [...lines].map(([k, p]) => [p, k] as [Path2D, number]), roads: [...roads.values()].sort((a, b) => order(b[1]) - order(a[1])) }
  known.set(pack, made); return made
}

interface Kept { picture: HTMLCanvasElement; /** Middle, width in metres, points a metre, and what was on it. */ x: number; z: number; wide: number; fine: number; what: string; last: string; w: number; h: number; again: number }
const kept = new WeakMap<HTMLCanvasElement, Kept>()

/**
 * Draws the map into a round canvas around x, z. `heading` in radians, 0 north, clockwise. `metres`: width of the map. It turns with the person and the arrow points up;
 * with `northUp` north is up and the arrow turns. May be called in every frame.
 */
export function drawMap(canvas: HTMLCanvasElement, pieces: Piece[], frame: Frame, x: number, z: number, heading: number, metres: number, northUp = false, way: { x: number; z: number }[] | null = null, spots: { x: number; z: number; /** Written beside it on the large map. */ name?: string }[] = [], friends: { x: number; z: number; colour: string }[] = []): void {
  let k = kept.get(canvas); if (!k) kept.set(canvas, (k = { picture: document.createElement('canvas'), x: NaN, z: NaN, wide: 0, fine: 0, what: '', last: '', w: 0, h: 0, again: 0 }))
  // Asking for the size makes the browser lay out the page, so not in every frame.
  if (k.again-- <= 0) { k.again = 20; const dpr = Math.min(devicePixelRatio || 1, 2); k.w = Math.max(1, Math.round(canvas.clientWidth * dpr)); k.h = Math.max(1, Math.round(canvas.clientHeight * dpr)); if (canvas.width !== k.w || canvas.height !== k.h) { canvas.width = k.w; canvas.height = k.h; k.last = '' } }
  const size = Math.min(k.w, k.h); if (size < 8) return
  const fine = size / metres, dot = size / Math.max(canvas.clientWidth, 1)
  let what = `${fine.toFixed(4)}`; for (const p of pieces) what += `,${p.tile.x}/${p.tile.y}/${p.version}`
  const side = frame.side, moved = Math.max(Math.abs(x - k.x), Math.abs(z - k.z))
  if (k.what !== what || !(moved * 2 + metres * 1.0 < k.wide)) { paint(k, pieces, side, x, z, metres * 1.5, fine, dot); k.what = what; k.last = '' }
  const now = `${(x * fine).toFixed(1)},${(z * fine).toFixed(1)},${heading.toFixed(3)},${northUp},${way?.length ?? 0},${spots.map((s) => (s.x + s.z).toFixed(0) + (northUp ? s.name ?? '' : '')).join()},${friends.map((s) => `${(s.x * fine).toFixed(0)}/${(s.z * fine).toFixed(0)}`).join()}`; if (now === k.last) return
  k.last = now
  const c = canvas.getContext('2d')!, half = size / 2, turn = northUp ? 0 : -heading
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, k.w, k.h); c.save(); c.translate(k.w / 2, k.h / 2)
  c.beginPath(); c.arc(0, 0, half - dot, 0, Math.PI * 2); c.clip(); c.fillStyle = GROUND; c.fillRect(-half, -half, size, size)
  c.save(); c.rotate(turn); c.drawImage(k.picture, (k.x - k.wide / 2 - x) * fine, (k.z - k.wide / 2 - z) * fine, k.wide * fine, k.wide * fine)
  // The way to the market, and where there is something to do now.
  if (way) { c.beginPath(); way.forEach((p, i) => (i ? c.lineTo((p.x - x) * fine, (p.z - z) * fine) : c.moveTo((p.x - x) * fine, (p.z - z) * fine))); c.strokeStyle = BLUE; c.lineWidth = 2 * dot; c.lineJoin = c.lineCap = 'round'; c.stroke() }
  for (const s of spots) { c.beginPath(); c.arc((s.x - x) * fine, (s.z - z) * fine, 3.4 * dot, 0, Math.PI * 2); c.fillStyle = s.name ? GOLD : '#fff'; c.fill() }
  if (northUp) names(c, spots.flatMap((s) => (s.name ? [{ x: (s.x - x) * fine, z: (s.z - z) * fine, name: s.name }] : [])), half, dot)
  // Friends, in their colours. Who is farther away than the map stands at its edge, so that one knows where to go.
  for (const s of friends) { const dx = (s.x - x) * fine, dz = (s.z - z) * fine, d = Math.hypot(dx, dz), k = Math.min(1, (half - 7 * dot) / (d || 1)); c.beginPath(); c.arc(dx * k, dz * k, (k < 1 ? 3 : 4.2) * dot, 0, Math.PI * 2); c.fillStyle = s.colour; c.strokeStyle = '#fff'; c.lineWidth = 1.2 * dot; c.fill(); c.stroke() }
  c.restore()
  // One's own arrow, blue, with a thin white edge.
  c.save(); c.rotate(northUp ? heading : 0); const a = 7 * dot; c.beginPath(); c.moveTo(0, -a * 1.25); c.lineTo(a * 0.85, a * 0.9); c.lineTo(0, a * 0.45); c.lineTo(-a * 0.85, a * 0.9); c.closePath(); c.fillStyle = BLUE; c.strokeStyle = '#ffffff'; c.lineWidth = 1.3 * dot; c.lineJoin = 'round'; c.fill(); c.stroke(); c.restore()
  c.restore(); c.save(); c.translate(k.w / 2, k.h / 2)
  c.beginPath(); c.arc(0, 0, half - dot, 0, Math.PI * 2); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = dot; c.stroke()
  c.fillStyle = 'rgba(255,255,255,.75)'; c.font = `${Math.round(10 * dot)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const n = half - 10 * dot; c.fillText('N', Math.sin(turn) * n, -Math.cos(turn) * n); c.restore()
}

/** The names of shops, the nearest first. One that would lie over another one is left out. */
function names(c: CanvasRenderingContext2D, list: { x: number; z: number; name: string }[], half: number, dot: number): void {
  const taken: [number, number, number, number][] = []; c.font = `500 ${Math.round(11.5 * dot)}px system-ui, sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round'
  for (const s of list.filter((o) => Math.hypot(o.x, o.z) < half * 0.94).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 40)) {
    const say = s.name.length > 22 ? `${s.name.slice(0, 21)}…` : s.name, w = c.measureText(say).width, left = s.x + w + 8 * dot > Math.sqrt(Math.max(half * half - s.z * s.z, 0)), x0 = left ? s.x - w - 7 * dot : s.x + 7 * dot, b: [number, number, number, number] = [x0 - 3 * dot, s.z - 8 * dot, x0 + w + 3 * dot, s.z + 8 * dot]
    if (taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) continue; taken.push(b); c.strokeStyle = 'rgba(12,16,20,.85)'; c.lineWidth = 3 * dot; c.strokeText(say, x0, s.z); c.fillStyle = '#fff'; c.fillText(say, x0, s.z)
  }
}

function paint(k: Kept, pieces: Piece[], side: number, x: number, z: number, wide: number, fine: number, dot: number) {
  const n = Math.ceil(wide * fine); if (k.picture.width !== n) k.picture.width = k.picture.height = n
  Object.assign(k, { x, z, wide: n / fine, fine }); const c = k.picture.getContext('2d')!, x0 = x - k.wide / 2, z0 = z - k.wide / 2
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = GROUND; c.fillRect(0, 0, n, n)
  const seen = pieces.filter((p) => p.x < x0 + k.wide && p.z < z0 + k.wide && p.x + side > x0 && p.z + side > z0), s = side * fine, each = (work: (l: Lines) => void) => { for (const p of seen) { c.setTransform(s, 0, 0, s, (p.x - x0) * fine, (p.z - z0) * fine); work(linesOf(p.pack)) } }
  c.lineJoin = 'round'; c.lineCap = 'round'
  each((l) => { c.fillStyle = FIELD; c.fill(l.field, 'evenodd'); c.fillStyle = WATERS; c.fill(l.water, 'evenodd'); c.strokeStyle = WATERS; for (const [p, w] of l.lines) { c.lineWidth = Math.max(w * fine, dot) / s; c.stroke(p) } })
  each((l) => { c.fillStyle = HOUSE; c.fill(l.houses, 'evenodd') })
  for (let kind = 8; kind >= 0; kind--) each((l) => { for (const [p, of, w] of l.roads) { if (of !== kind) continue; const [colour, least] = ROADS[kind]; c.strokeStyle = colour; c.lineWidth = Math.max(w * fine * 0.8, least * dot) / s; c.stroke(p) } })
}

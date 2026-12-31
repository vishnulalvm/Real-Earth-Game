// Cleans a map that somebody gave: only houses, roads, water and fields, only known words, only possible numbers. Nothing of the file is passed on: everything is written new.
import { CORNERS, SIDE, THINGS, clamp, no } from './limits.mjs'
import { METRE } from './heights.mjs'

const words = o => { const m = new Map(); for (const [k, list] of Object.entries(o)) for (const w of list.split(' ')) m.set(w, +k); return m }
// The numbers are those of BLDG, ROAD, WATR and AREA in contract.txt. The words are those of OpenStreetMap, and simple ones.
const HOUSE = words({ 0: 'house home yes residential detached apartments bungalow hut terrace dormitory', 1: 'shop retail commercial supermarket kiosk hotel restaurant office', 2: 'public school hospital college university government civic train_station clinic library', 3: 'religious temple mosque church chapel shrine cathedral', 4: 'industry industrial warehouse factory mill', 5: 'shed barn garage garages farm_auxiliary greenhouse cowshed stable roof carport' })
const ROOF = words({ 0: 'flat concrete', 1: 'sloped tiles tile roof_tiles gabled hipped pyramidal red_tiles clay thatch', 2: 'metal sheet sheets metal_sheet tin zinc asbestos skillion' })
const ROAD = words({ 0: 'trunk motorway highway motorway_link trunk_link', 1: 'primary primary_link', 2: 'secondary secondary_link', 3: 'tertiary tertiary_link', 4: 'small residential unclassified living_street street yes road', 5: 'service driveway alley', 6: 'track farm_track', 7: 'path footway footpath pedestrian steps cycleway bridleway', 8: 'rail railway' })
const SURFACE = words({ 0: 'tar asphalt paved bitumen', 1: 'concrete cement concrete:plates concrete:lanes', 2: 'earth unpaved dirt gravel ground mud sand compacted fine_gravel grass soil', 3: 'paving paving_stones sett cobblestone bricks brick interlock' })
const WATER = words({ 0: 'river riverbank', 1: 'lake pond reservoir basin yes water tank', 2: 'sea ocean bay lagoon', 3: 'stream ditch drain brook', 4: 'canal', 5: 'wet wetland wet_field marsh' })
const CROP = words({ 1: 'farmland farm yes field vegetables banana bananas sugarcane wheat maize corn cotton millet pulses groundnut groundnuts tapioca cassava pineapple ginger turmeric pepper flowers', 2: 'rice paddy paddy_field', 3: 'wood forest rubber teak orchard mango cashew', 4: 'grass meadow pasture fodder grassland', 6: 'sand beach', 7: 'rock bare_rock', 9: 'tea', 10: 'palms palm coconut coconuts areca arecanut oil_palm', 11: 'bare bare_earth fallow', 12: 'scrub coffee cardamom bushes' })
const IS = { building: 'building', buildings: 'building', house: 'building', road: 'road', roads: 'road', water: 'water', field: 'field', fields: 'field', farmland: 'field' }
const said = v => typeof v === 'string' ? v.slice(0, 40).trim().toLowerCase().replaceAll(' ', '_') : typeof v === 'number' || typeof v === 'boolean' ? String(v) : ''
const none = v => v === '' || v === 'no' || v === 'false' || v === '0'
const number = (v, lo, hi) => { const n = typeof v === 'number' ? v : typeof v === 'string' && v.length < 20 ? parseFloat(v) : NaN; return n >= lo && n <= hi ? Math.round(n * 100) / 100 : undefined }

/// What a thing is, by its own words, or by what the giver said about the whole file.
function what(p, all) {
  const get = k => Object.hasOwn(p, k) ? said(p[k]) : '', has = k => !none(get(k)), of = IS[get('is')] ?? IS[get('type')] ?? IS[get('kind')] ?? (has('building') ? 'building' : has('highway') || has('railway') || has('road') ? 'road' : has('waterway') || get('natural') === 'water' || has('water') ? 'water' : has('crop') || ['farmland', 'orchard', 'meadow', 'forest'].includes(get('landuse')) || ['wood', 'scrub', 'grassland'].includes(get('natural')) ? 'field' : IS[all])
  const word = (map, ...keys) => { for (const k of keys) { const v = map.get(get(k)); if (v !== undefined) return v } }, raw = (...keys) => keys.map(k => Object.hasOwn(p, k) ? p[k] : undefined).find(v => v !== undefined && v !== null && v !== '')
  if (of === 'building') { const floors = number(raw('floors', 'levels', 'building:levels'), 1, 60); return { is: of, kind: word(HOUSE, 'kind', 'use', 'building', 'type', 'amenity') ?? 0, floors: floors && Math.round(floors), height: number(raw('height', 'building:height'), 2, 300), roof: word(ROOF, 'roof', 'roof:shape', 'roof:material') } }
  if (of === 'road') return { is: of, class: word(ROAD, 'class', 'highway', 'road', 'railway', 'kind') ?? (has('railway') ? 8 : 4), width: number(raw('width'), 0.5, 60), surface: word(SURFACE, 'surface'), bridge: has('bridge') ? 1 : undefined }
  if (of === 'water') return { is: of, kind: word(WATER, 'kind', 'waterway', 'water', 'natural') ?? 1, width: number(raw('width'), 0.3, 2000) }
  if (of === 'field') return { is: of, area: word(CROP, 'crop', 'kind', 'trees', 'produce', 'natural', 'landuse') ?? 1 }
}

const COS = lat => Math.max(0.05, Math.cos(lat * Math.PI / 180))
/// Square metres of a ring, positive when it runs against the clock.
export const areaOf = r => { let a = 0; const k = COS(r[0][1]) / METRE / METRE; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[0][0]) * (r[i][1] - r[0][1]) - (r[i][0] - r[0][0]) * (r[j][1] - r[0][1]); return a / 2 * k }
export const boxOf = line => { let w = 180, s = 90, e = -180, n = -90; for (const [x, y] of line) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y) } return { west: w, south: s, east: e, north: n } }
export const inside = ([x, y], ring) => { let yes = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) yes = !yes } return yes }
const lengthOf = l => { let m = 0; for (let i = 1; i < l.length; i++) m += Math.hypot((l[i][0] - l[i - 1][0]) * COS(l[i][1]), l[i][1] - l[i - 1][1]) / METRE; return m }
const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
/// A shape whose edge runs through itself has no inside. Long rings are not looked at, for that would take too long.
const crossed = r => { const n = r.length - 1; if (n > 300) return false; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const [a, b, c, d] = [r[i], r[i + 1], r[j], r[j + 1]]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true } return false }

/// {things, counts, lost}: `things` are cleaned GeoJSON features, `lost` says how many were left out, and why.
export function readMap(b, { is } = {}) {
  let json; try { json = JSON.parse(b.toString('utf8').replace(/^\ufeff/, '')) } catch { throw no(b.subarray(0, 300).includes('<') ? 'Maps can only be read as GeoJSON here. In QGIS or geojson.io: Export, GeoJSON.' : 'This is not a whole GeoJSON file.') }
  if (json?.type === 'Topology') throw no('This is TopoJSON. Save it as GeoJSON.')
  const list = json?.type === 'FeatureCollection' && Array.isArray(json.features) ? json.features : json?.type === 'Feature' ? [json] : null; if (!list) throw no('This is no GeoJSON with a list of things ("FeatureCollection").')
  if (list.length > THINGS) throw no(`At most ${THINGS} things are possible in one file. Cut it into parts.`)
  const things = [], lost = { unknown: 0, form: 0, size: 0, twice: 0 }, counts = { building: 0, road: 0, water: 0, field: 0 }, there = new Set(); let corners = 0, metres = 0
  // Seven places after the point are a centimetre. Points on top of each other are left out.
  const line = l => { if (!Array.isArray(l)) return null; corners += l.length; if (corners > CORNERS) throw no(`At most ${CORNERS / 1000} thousand corners are possible in one file. Make the lines simpler or cut the file into parts.`); const out = []
    for (const q of l) { if (!Array.isArray(q)) return null; const [x, y] = q; if (typeof x !== 'number' || typeof y !== 'number') return null; if (Math.abs(x) > 180 || Math.abs(y) > 85) { metres++; return null } const p = [Math.round(x * 1e7) / 1e7, Math.round(y * 1e7) / 1e7], o = out.at(-1); if (!o || o[0] !== p[0] || o[1] !== p[1]) out.push(p) } return out }
  const ring = r => { const l = line(r); if (!l) return null; const a = l[0], z = l.at(-1); if (a && (a[0] !== z[0] || a[1] !== z[1])) l.push([...a]); return l.length >= 4 && !crossed(l) ? l : null }
  const add = (props, type, coordinates) => { if (things.length >= THINGS) throw no(`At most ${THINGS} things are possible in one file. Cut it into parts.`); const key = `${props.is} ${coordinates.flat(3).slice(0, 12).join()}`; if (there.has(key)) return void lost.twice++; there.add(key); counts[props.is]++; things.push({ type: 'Feature', properties: Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)), geometry: { type, coordinates } }) }
  for (const f of list) {
    const g = f?.geometry, p = f?.properties && typeof f.properties === 'object' && !Array.isArray(f.properties) ? f.properties : {}, props = what(p, is); if (!props) { lost.unknown++; continue }
    const many = g?.type?.startsWith?.('Multi') ? g.coordinates : g ? [g.coordinates] : null, type = g?.type?.replace?.('Multi', ''); if (!Array.isArray(many) || type !== 'Polygon' && type !== 'LineString') { lost.form++; continue }
    if (type === 'Polygon' ? props.is === 'road' : props.is === 'building' || props.is === 'field') { lost.form++; continue }
    for (const one of many) {
      if (type === 'LineString') { const l = line(one); if (!l || l.length < 2) { lost.form++; continue } const m = lengthOf(l); if (m < 1 || m > 60e3) { lost.size++; continue } add(props, type, l); continue }
      if (!Array.isArray(one) || !one.length || one.length > 200) { lost.form++; continue }
      const rings = []; for (const r of one) { const c = ring(r); if (c) rings.push(c); else if (!rings.length) break } if (!rings.length) { lost.form++; continue }
      const size = Math.abs(areaOf(rings[0])), [lo, hi] = props.is === 'building' ? [3, 60e3] : props.is === 'field' ? [20, 25e6] : [1, 2e9]; if (size < lo || size > hi) { lost.size++; continue }
      // The outside runs against the clock and holes with it, as GeoJSON wants it.
      rings.forEach((r, i) => { if (areaOf(r) > 0 === i > 0) r.reverse() }); add(props, type, rings)
    }
  }
  if (!things.length) throw no(metres ? 'The corners are not in degrees. Save the map again in degrees (EPSG:4326).' : lost.unknown ? 'The file does not say what its things are. Give each one a property "is" with building, road, water or field, or choose on the page what all of them are.' : 'There is nothing in this file that can be used: houses, water and fields must be closed shapes, roads must be lines, and their sizes must be possible.')
  const box = boxOf(things.map(corner).flatMap(b => [[b.west, b.south], [b.east, b.north]])); if (Math.max(box.north - box.south, (box.east - box.west) * COS(box.north)) / METRE > SIDE.map * 1000) throw no(`These things lie more than ${SIDE.map} km apart. Give each region by itself.`)
  return { ...box, things, counts, lost }
}
export const corner = f => boxOf(f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates)

const N = 32768, yOf = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * N, xOf = lon => (lon + 180) / 360 * N
/// A road or water outside of a square still forms the ground at its edge, for its height is a mean over 100 m: see CMAP in contract.txt.
export const NEAR = 0.4
/// The squares that a thing belongs to, as "x/y". A house has only one, so that it is not drawn twice. With `near` 0 only those in which it really lies.
export function squaresOf(f, near = NEAR) {
  const { is } = f.properties, b = corner(f), out = new Set(); if (is === 'building') return out.add(`${Math.floor(xOf((b.west + b.east) / 2))}/${Math.floor(yOf((b.south + b.north) / 2))}`)
  const m = is === 'field' ? 0 : near, [x0, x1, y0, y1] = [Math.floor(xOf(b.west) - m), Math.floor(xOf(b.east) + m), Math.floor(yOf(b.north) - m), Math.floor(yOf(b.south) + m)]; if (x0 === x1 && y0 === y1) return out.add(`${x0}/${y0}`)
  const area = f.geometry.type === 'Polygon', outer = area ? f.geometry.coordinates[0] : f.geometry.coordinates
  for (let i = 1; i < outer.length; i++) { const [ax, ay, bx, by] = [xOf(outer[i - 1][0]), yOf(outer[i - 1][1]), xOf(outer[i][0]), yOf(outer[i][1])], steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.04)); for (let k = 0; k <= steps; k++) { const x = ax + (bx - ax) * k / steps, y = ay + (by - ay) * k / steps; for (const u of m ? [-m, 0, m] : [0]) for (const v of m ? [-m, 0, m] : [0]) out.add(`${Math.floor(x + u)}/${Math.floor(y + v)}`) } }
  if (area) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!out.has(`${x}/${y}`)) { const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / N))) * 180 / Math.PI, lon = (x + 0.5) / N * 360 - 180; if (inside([lon, lat], outer)) out.add(`${x}/${y}`) }
  return out
}

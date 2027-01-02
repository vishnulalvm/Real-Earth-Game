// What an AI wrote about a plant or a style of houses, checked word by word. Every mistake is one sentence that says how to do it right. The words themselves are in src/plants/recipe.ts and src/built/style.ts.
import { GROWS, GROWTH, LEAF, recipeOf } from '../../src/plants/recipe.ts'
import { STYLE, styleOf } from '../../src/built/style.ts'
import { no } from '../giving/limits.mjs'
import { changed, hexOf, readRecipe, tidy } from '../mcp/recipe.mjs'

export const ON = ['near houses', 'roads', 'water', 'village', 'palm gardens', 'forest', 'fields', 'meadow', 'scrub', 'sand', 'tea'], OFTEN = ['few', 'some', 'many']
/// Parts on one plant, bunches of leaves, other forms, and places.
export const PARTS = 60, CLUSTERS = 30, VARIANTS = 3, PLACES = 8
const isNumber = v => typeof v === 'number' && Number.isFinite(v), show = v => { const t = JSON.stringify(v) ?? 'nothing'; return t.length > 60 ? `${t.slice(0, 57)}...` : t }, isObject = v => !!v && typeof v === 'object' && !Array.isArray(v), three = v => Math.round(v * 1000) / 1000
/// Some programs send lists and objects as text.
export const open = (v, k) => { if (typeof v !== 'string') return v; try { return JSON.parse(v) } catch { throw no(`"${k}" is not valid JSON.`) } }
const number = (v, k, lo, hi) => { if (typeof v === 'string' && v.trim() && Number.isFinite(+v)) v = +v; if (!isNumber(v) || v < lo || v > hi) throw no(`"${k}" must be a number from ${lo} to ${hi}. It is ${show(v)}.`); return three(v) }
const colour = (v, k) => { const t = typeof v === 'string' ? v.trim().toLowerCase() : '', hex = /^#[0-9a-f]{6}$/.test(t) ? t : /^#[0-9a-f]{3}$/.test(t) ? `#${[...t.slice(1)].map(c => c + c).join('')}` : hexOf(t); if (!hex) throw no(`"${k}" must be a colour like "#4a6b2a". It is ${show(v)}.`); return hex }
const yes = (v, k) => { if (v === true || v === 'true') return true; if (v === false || v === 'false') return false; throw no(`"${k}" must be true or false. It is ${show(v)}.`) }
function value(w, v, k) {
  if (Array.isArray(w.is)) { if (!w.is.includes(v)) throw no(`"${k}" must be one of ${w.is.join(', ')}. It is ${show(v)}.`); return v }
  if (w.is === 'c') return colour(v, k); if (w.is === 'b') return yes(v, k)
  if (w.is === 'l') { const l = typeof v === 'string' && v.startsWith('#') ? [v] : open(v, k); if (!Array.isArray(l) || !l.length || l.length > w.to) throw no(`"${k}" must be a list of 1 to ${w.to} colours.`); return l.map(c => colour(c, k)) }
  const n = number(v, k, w.from, w.to); return w.is === 'i' ? Math.round(n) : n
}
const point = (v, k, lo, hi) => { v = open(v, k); if (!Array.isArray(v) || v.length !== 3) throw no(`"${k}" must be three numbers [x, y, z] in metres. It is ${show(v)}.`); return v.map(n => number(n, k, lo, hi)) }

/// The words of GROWTH into a recipe. null takes a word away.
function growth(to, set, grows, who = 'set') {
  if (!isObject(set)) throw no(`"${who}" must be an object such as {"height":12,"leaves":26}.`); const may = Object.keys(GROWTH).filter(k => GROWTH[k].of.includes(grows))
  for (const [k, v] of Object.entries(set)) { if (k === 'grows') continue; if (!may.includes(k)) throw no(`A plant that grows as "${grows}" has no "${tidy(k, 30)}". Its words are ${may.join(', ')}.`); if (v === null) delete to[k]; else to[k] = value(GROWTH[k], v, k) }
  return to
}
function clusters(raw) {
  const l = open(raw, 'clusters'); if (!Array.isArray(l)) throw no('"clusters" must be a list such as [{"at":[0,3,0],"size":[2,1.5,2],"leaf":"narrow","color":"#6f8a4a","cards":30,"card_size":0.7}].'); if (l.length > CLUSTERS) throw no(`There are ${l.length} clusters. At most ${CLUSTERS} are possible.`)
  return l.map((c, i) => { const k = `clusters[${i}]`; if (!isObject(c)) throw no(`${k} must be an object.`); if (!Object.hasOwn(LEAF, c.leaf ?? 'oval')) throw no(`${k}: "leaf" must be one of ${Object.keys(LEAF).join(', ')}.`); return { at: point(c.at, `${k}.at`, -30, 50), size: point(c.size, `${k}.size`, 0.05, 30), leaf: c.leaf ?? 'oval', color: colour(c.color ?? '#55702c', `${k}.color`), cards: Math.round(number(c.cards ?? 30, `${k}.cards`, 2, 300)), card_size: number(c.card_size ?? 0.8, `${k}.card_size`, 0.05, 9), ...(c.flutter !== undefined && { flutter: number(c.flutter, `${k}.flutter`, 0, 1) }) } })
}
function variants(raw, grows) { const l = open(raw, 'variants'); if (!Array.isArray(l)) throw no('"variants" must be a list such as [{"seed":7,"height":9}]: what is different in each of them.'); if (l.length > VARIANTS) throw no(`There are ${l.length} variants. At most ${VARIANTS} are possible.`); return l.map((v, i) => growth({}, v, grows, `variants[${i}]`)) }
/// Parts as in make_asset. Only what a plant can have: it is drawn with the leaves, in one go.
export function readParts(list) {
  if (!list.length) return { parts: [], notes: [] }; if (list.length > PARTS) throw no(`There are ${list.length} parts on this plant. At most ${PARTS} are possible. Use "repeat" and "mirror".`)
  const r = readRecipe({ name: 'plant', what: 'tree', parts: list }); for (const [i, p] of r.parts.entries()) { if (['wheel', 'sign', 'room'].includes(p.shape)) throw no(`parts[${i}]: a plant has no "${p.shape}".`); if (['glass', 'glow'].includes(p.finish)) throw no(`parts[${i}]: "finish" ${p.finish} is not possible on a plant. Use matte.`) } return r
}

const LIKE = { palm: 'coconut-palm', banana: 'banana', tree: 'mango-tree', fir: 'fir' }
/// A plant: `old` is the recipe from which it begins, or null for one from nothing.
export function readPlant(old, q) {
  const set = open(q.set ?? {}, 'set'); if (!isObject(set)) throw no('"set" must be an object such as {"height":12,"leaves":26}.'); const grows = set.grows ?? old?.grows; if (!GROWS.includes(grows)) throw no(`"grows" must be one of ${GROWS.join(', ')}. Write it into "set".`)
  // Another way of growing has other words: it begins with the usual plant of that kind.
  const same = old?.grows === grows, base = same ? structuredClone(old) : { ...(LIKE[grows] ? { ...recipeOf(LIKE[grows]), variants: undefined } : { grows, seed: 1, height: 2, trunk_radius: 0.01, crown_width: 1 }), clusters: old?.clusters, parts: old?.parts }, r = growth({ ...base, grows }, set, grows)
  // The others of its kind go along: a palm with more leaves has them in all its variants. They stay as different as they were.
  if (same && r.variants) r.variants = r.variants.map(v => Object.fromEntries(Object.entries(v).flatMap(([k, o]) => { if (k === 'seed' || !(k in set) || r[k] === undefined) return [[k, o]]; const w = GROWTH[k], from = old[k]; return isNumber(o) && isNumber(from) && from && isNumber(r[k]) ? [[k, value(w, Math.min(w.to, Math.max(w.from, o / from * r[k])), k)]] : [] })))
  if (q.clusters !== undefined && q.clusters !== null) r.clusters = clusters(q.clusters); if (q.variants !== undefined && q.variants !== null) r.variants = variants(q.variants, grows)
  const ops = Object.fromEntries(['edit', 'remove', 'add', 'parts', 'recolor'].filter(k => q[k] !== undefined && q[k] !== null).map(k => [k, open(q[k], k)])); if (Object.keys(ops).length) r.parts = changed({ name: 'plant', what: 'tree', parts: r.parts ?? [] }, ops).parts
  for (const k of ['clusters', 'variants', 'parts']) if (!r[k]?.length) delete r[k]; readParts(r.parts ?? [])
  if (grows === 'free' && !r.clusters && !r.parts) throw no('A plant that grows "free" is made only of "clusters" (leaves) and "parts" (stems, fruits). Give at least one of them.')
  for (const w of [r, ...(r.variants ?? []).map(v => ({ ...r, ...v }))]) if (grows === 'tree' && w.fork > w.height * 0.95) throw no(`"fork" (${w.fork}) must be lower than "height" (${w.height}).`)
  return r
}
export function readStyle(old, q) {
  const set = open(q.set ?? {}, 'set'); if (!isObject(set)) throw no('"set" must be an object such as {"walls":["#4f7fb8","#6b94c4"],"porches":0.4}.'); const r = { ...(old ?? styleOf('houses-elsewhere')) }
  for (const [k, v] of Object.entries(set)) { if (!Object.hasOwn(STYLE, k)) throw no(`A style of houses has no "${tidy(k, 30)}". Its words are ${Object.keys(STYLE).join(', ')}.`); if (v === null) throw no(`"${k}" cannot be taken away, only changed.`); r[k] = value(STYLE[k], v, k) }
  for (const k of ['clusters', 'variants', 'parts', 'add', 'edit', 'remove']) if (q[k] !== undefined && q[k] !== null) throw no(`"${k}" is only for plants. Houses of a region have a style, in "set". For one special building use make_asset and place_asset.`); return r
}

const AREA = 'A place is {"lat":10.5,"lon":76.3,"km":120} (a circle) or {"south":8.2,"north":12.8,"west":74.8,"east":77.4} (a box).'
/// Where something new belongs.
export function readWhere(raw, kind) {
  const v = open(raw, 'where'); if (!isObject(v)) throw no(`"where" is missing. It says where it ${kind === 'plant' ? 'grows' : 'counts'}, for example {"places":[{"lat":10.3,"lon":76.4,"km":130}]${kind === 'plant' ? ',"on":["near houses"],"how_often":"some"' : ''}}. ${AREA}`)
  const list = open(v.places, 'places'); if (!Array.isArray(list) || !list.length || list.length > PLACES) throw no(`"where" needs "places", a list of 1 to ${PLACES}. ${AREA}`)
  const places = list.map((p, i) => { const k = `places[${i}]`; if (!isObject(p)) throw no(`${k}: ${AREA}`); if ('km' in p || 'lat' in p) return { lat: number(p.lat, `${k}.lat`, -85, 85), lon: number(p.lon, `${k}.lon`, -180, 180), km: number(p.km, `${k}.km`, 1, 4000) }; const b = { south: number(p.south, `${k}.south`, -85, 85), north: number(p.north, `${k}.north`, -85, 85), west: number(p.west, `${k}.west`, -180, 180), east: number(p.east, `${k}.east`, -180, 180) }; if (b.south >= b.north) throw no(`${k}: "south" must be less than "north".`); if (b.west === b.east) throw no(`${k}: "west" and "east" are the same.`); return b })
  if (kind !== 'plant') return { places }; const on = v.on === undefined || v.on === null ? ['near houses', 'village'] : open(v.on, 'on'); if (!Array.isArray(on) || !on.length || on.some(o => !ON.includes(o))) throw no(`"on" must be a list of these: ${ON.join(', ')}.`)
  const often = v.how_often ?? 'some'; if (!OFTEN.includes(often)) throw no('"how_often" must be few, some or many.'); const size = v.size === undefined || v.size === null ? [0.8, 1.15] : open(v.size, 'size'); if (!Array.isArray(size) || size.length !== 2) throw no('"size" must be two numbers, from and to, for example [0.8,1.2]: 1 is the plant as it is written.')
  const s = size.map(n => number(n, 'size', 0.3, 2)).sort((a, b) => a - b), low = v.low === undefined || v.low === null ? null : number(v.low, 'low', -500, 9000), high = v.high === undefined || v.high === null ? null : number(v.high, 'high', -500, 9000); if (low !== null && high !== null && low >= high) throw no('"low" must be less than "high". Both are metres above the sea.')
  return { places, on: [...new Set(on)], how_often: often, size: s, ...(low !== null && { low }), ...(high !== null && { high }), ...(v.apart !== undefined && v.apart !== null && { apart: number(v.apart, 'apart', 1, 40) }) }
}
/// In words, for lists and for the page.
export function whereWords(w, kind) {
  if (!w) return null; const a = p => 'km' in p ? `${p.km} km around ${p.lat}, ${p.lon}` : `${p.south} to ${p.north} north, ${p.west} to ${p.east} east`, out = [w.places.map(a).join('; ')]
  if (kind === 'plant') out.push(`${w.how_often}, ${w.on.join(', ')}`, ...(w.low !== undefined || w.high !== undefined ? [`${w.low ?? 'from the sea'} to ${w.high ?? 'any height'} m above the sea`] : [])); return out.join('. ')
}

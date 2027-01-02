// The tools for the world itself: putting things at places for good, looking at a place from above, and making the land better from what an AI sees on the player's photos.
import { HIGH, LOW } from '../shared/limits.mjs'
import { apart, around, heightsIn, moved, onMap, pictureIn, qualityIn, sideAt } from '../shared/land.mjs'
import { plan } from '../shared/plan.mjs'
import { HERE, no } from './limits.mjs'
import { tidy } from './recipe.mjs'

const METRE = 111319.49
/// Roughly where one drives on the left: [south, north, west, east].
const LEFT = [[5, 36, 66, 92.5], [49.8, 61, -11, 2], [30, 46, 129.5, 146], [-48, -10, 112, 180], [-11, 7.5, 95, 141], [7, 20.5, 97.5, 104], [-35, 4.5, 29, 42], [-35, -17, 11.7, 42]], keepsLeft = p => LEFT.some(([s, n, w, e]) => p.lat > s && p.lat < n && p.lon > w && p.lon < e)

const deg = description => ({ type: 'number', description }), m = deg
const WHERE = { lat: deg('Degrees north. Leave lat and lon out to mean the place where the player stands now.'), lon: deg('Degrees east.'), east: m('Metres to the east of that place (negative: west).'), north: m('Metres to the north of it (negative: south).') }
const see = { readOnlyHint: true, openWorldHint: false }, make = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
const CORNERS = { type: 'array', items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 }, description: 'Corners as [lat, lon], in order around the edge.' }
export const TOOLS = [
  { name: 'look_at_place', title: 'Look at a place from above', annotations: see, description: `Shows a real place on the Earth as the game knows it: a picture from above with north up, every house with a number, roads, water, and the things that people put there; then a list with coordinates, sizes, floors and roofs, the height of the ground, and how good the data are. The red arrow is the player. Use it before you place something large, before improve_place, and when the player says "here" or "this house". Without lat and lon it shows where the player stands now.`, inputSchema: { type: 'object', properties: { ...WHERE, radius: { type: 'number', description: 'Metres from the middle to the edge, 20 to 400. 80 if left out.' } }, additionalProperties: false } },
  { name: 'place_asset', title: 'Put a thing into the world', annotations: make, description: `Puts a thing at a real place on the Earth, where it stays for good. Only when the player wants it in the world. The player can take it away at any time, and so can you with take_away.

Who sees it: ask the player first, every time something new is put there: "Public or private?" Then say "public": true (it is a part of the game, and everybody who comes there sees it) or false (only this player sees it). Never decide it yourself. With "move" it stays as it was; "move" with only "public" changes who sees it, and nothing else.

Where: "lat" and "lon"; or nothing, then it stands in front of the player; or "ahead" and "right" in metres, as the player looks. "east" and "north" move it from there in metres. "turn" is the direction to which its front looks: 0 north, 90 east, 180 south. If left out it looks at the player.
At a road: "roadside":"facing_road" puts it beside the nearest real road, on that side of it where the place is, with its front to the road: for shops and stalls. "facing_traffic" turns it across to the road, so that those who drive by see it: for billboards and signs.
In the place of a house: "house": its number from look_at_place. Then the thing stands on the middle of that house, along its walls, with its front to the road, and the plain house goes away. So a real shop or home gets its own model at exactly its real place.
On water: a boat drives only where it floats. Call look_at_place for a river, a lake or the sea and give "lat" and "lon" of a place well inside of the water.
What lives begins to live where it is put: an animal walks around there, a pet follows the player from there.
Several at once, such as a row of trees: "more":[{"east":6,"north":0},{"east":12,"north":0,"turn":40}], each in metres from the first.
A house built from photos in the place of a real one: give the middle of that house from look_at_place and "instead_of_house": true; then the plain house of the map goes away, and it comes back when yours is taken away. "move": the id of a place, to move what stands there already; then "east" and "north" count from where it stands.`, inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'The id of the thing, from make_asset or list_assets.' }, public: { type: 'boolean', description: 'What the player answered to "Public or private?". true: everybody sees it. false: only this player.' }, ...WHERE, ahead: m('Metres in front of the player.'), right: m('Metres to the right of the player (negative: left).'), turn: deg('Degrees: where its front looks. 0 north, 90 east.'), lift: m(`Metres over the ground, ${LOW} to ${HIGH}. Negative sinks it into the ground, for walls that begin under a slope.`), roadside: { type: 'string', enum: ['facing_road', 'facing_traffic'], description: 'Beside the nearest road. "turn" is not needed then.' }, house: { type: 'integer', description: 'Number of a house in the last look_at_place: the thing takes its place.' }, instead_of_house: { type: 'boolean', description: 'true: the plain houses of the map that stand there go away.' }, more: { type: 'array', items: { type: 'object', properties: { east: m('Metres from the first one.'), north: m('Metres from the first one.'), turn: deg('Its own direction.') } }, description: 'Up to 29 more copies of the same thing.' }, move: { type: 'string', description: 'Id of a place: moves what stands there, instead of putting a new one.' } } } },
  { name: 'take_away', title: 'Take a thing out of the world', annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }, description: 'Takes things that the player put into the world away again. "place": the id of one place, from place_asset, list_assets or look_at_place. "id": the id of a thing, then it goes from all its places. The thing itself stays in "My assets"; remove_asset deletes it.', inputSchema: { type: 'object', properties: { place: { type: 'string' }, id: { type: 'string' } }, additionalProperties: false } },
  { name: 'improve_place', title: 'Make the land itself better', annotations: make, description: `Corrects and completes the map of the real place for all players, from what you see on photos or videos that the player gives you: houses with their true floors, height and roof, missing houses, roads and paths, ponds, fields with their crop. First look_at_place, then compare it with the photos, then send what is different or missing. At most some dozens of things at once.

"things" is a list. A house that is on the map already: {"is":"building","house":12,"floors":2,"roof":"tiles"} with its number from look_at_place; its outline stays. A new one: {"is":"building","corners":[[lat,lon],...]} or {"is":"building","lat":..,"lon":..,"width":9,"length":12,"turn":30}. More words: "kind": house, shop, school, temple, mosque, church, factory, shed; "floors"; "height" in metres to the top of the walls; "roof": flat, tiles, metal.
{"is":"road","line":[[lat,lon],...],"class":"street"|"service"|"track"|"path"|"primary"..., "width":4,"surface":"tar"|"concrete"|"earth"|"paving"}. {"is":"water","corners":[...],"kind":"pond"|"lake"|"river"} or "line" with "width" for a stream or canal. {"is":"field","corners":[...],"crop":"rice"|"coconut"|"banana"|"rubber"|"tea"|"vegetables"|"grass"|...}.

Only what you really see or what the player says; never guess, and never copy from Google Maps or another company's map: the real map of the world gets this. "rights": true only after the player said that the photos are their own or may be used. A special building deserves its own model: make_asset and place_asset with "instead_of_house".
For a player who has files and a you that can run commands: "file":"picture" (drone or aerial picture, north up, with west, south, east, north), "height" (GeoTIFF, .asc, .hgt, GPX track) or "map" (GeoJSON) gives an address for curl.
"take_back": the number of an earlier improvement, to undo it.`, inputSchema: { type: 'object', properties: { things: { type: 'array', items: { type: 'object', properties: { is: { type: 'string', enum: ['building', 'road', 'water', 'field'] }, house: { type: 'integer', description: 'Number of a house in the last look_at_place.' }, corners: CORNERS, line: { ...CORNERS, description: 'Points of a line as [lat, lon].' }, lat: { type: 'number' }, lon: { type: 'number' }, width: { type: 'number' }, length: { type: 'number' }, turn: { type: 'number' }, kind: { type: 'string' }, floors: { type: 'integer' }, height: { type: 'number' }, roof: { type: 'string' }, class: { type: 'string' }, surface: { type: 'string' }, crop: { type: 'string' }, bridge: { type: 'boolean' } } } }, rights: { type: 'boolean', description: 'true: the player said that the photos are their own, or may be used.' }, credit: { type: 'string', description: 'The name to be shown for it, only if the player wants one.' }, made: { type: 'string', description: 'The day of the photos, as 2026-12-31, if known.' }, file: { type: 'string', enum: ['picture', 'height', 'map'] }, west: { type: 'number' }, south: { type: 'number' }, east: { type: 'number' }, north: { type: 'number' }, take_back: { type: 'integer' } } } },
]

const text = t => ({ type: 'text', text: t }), image = b => ({ type: 'image', data: Buffer.from(b).toString('base64'), mimeType: 'image/png' })
const isNumber = v => typeof v === 'number' && Number.isFinite(v), at6 = p => `${p.lat.toFixed(6)}, ${p.lon.toFixed(6)}`, SIDES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], side = d => SIDES[Math.round((((d % 360) + 360) % 360) / 45) % 8]
/// The rectangle around an outline that lies along its longest wall: {wide, long, turn}, metres and degrees of the long side.
function shape(ring) {
  let best = 0, a = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; a = Math.atan2(q[0] - p[0], -(q[1] - p[1])) } }); const s = Math.sin(a), c = Math.cos(a), along = ring.map(p => p[0] * s - p[1] * c), over = ring.map(p => p[0] * c + p[1] * s)
  const long = Math.max(...along) - Math.min(...along), wide = Math.max(...over) - Math.min(...over), turn = a * 180 / Math.PI + (wide > long ? 90 : 0); return { wide: Math.min(wide, long), long: Math.max(wide, long), turn: Math.round(((turn % 180) + 180) % 180) }
}

/// `may(b)`: false when this link asked for too much land that nobody had before.
export function openPlace({ boxes, shared, squares, giving, library, owner, now, may }) {
  const here = b => { const h = b.here; return h && now() - h.at < HERE ? h : null }
  const place = (q, b) => {
    for (const k of ['lat', 'lon', 'east', 'north', 'ahead', 'right', 'turn', 'lift', 'radius']) if (q[k] !== undefined && q[k] !== null && !isNumber(q[k])) throw no(`"${k}" must be a number.`)
    if (isNumber(q.lat) !== isNumber(q.lon)) throw no('"lat" and "lon" belong together: give both, or none.')
    let p = null, h = here(b); if (isNumber(q.lat)) { if (Math.abs(q.lat) > 84.9 || Math.abs(q.lon) > 180) throw no('"lat" goes from -84.9 to 84.9, "lon" from -180 to 180. Perhaps they are the wrong way round.'); p = { lat: q.lat, lon: q.lon } }
    else { if (!h) throw no('It is not known where the player is. The game has to be open, with the player on the ground and not in the sky. Or give "lat" and "lon".', 409); p = { lat: h.lat, lon: h.lon } }
    return { ...moved(p.lat, p.lon, q.east ?? 0, q.north ?? 0), h }
  }
  const from = (h, p) => { if (!h) return ''; const d = apart(h, p), dir = Math.atan2((p.lon - h.lon) * Math.cos(h.lat * Math.PI / 180), p.lat - h.lat) * 180 / Math.PI; return d > 20e3 ? '' : d < 1 ? ', where the player stands' : `, ${d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`} ${side(dir)} of the player` }
  const spotLine = (s, h) => `place ${s.id}: ${at6(s)}, front to ${Math.round(s.turn)}° (${side(s.turn)})${s.lift ? `, ${s.lift} m ${s.lift > 0 ? 'over' : 'in'} the ground` : ''}${s.hides ? ', instead of the plain house' : ''}${s.private ? ', private' : ', public'}${from(h, s)}`
  const mySpot = (b, id) => { const s = typeof id === 'string' && shared.store.spot(id); if (!s || s.owner !== owner(b)) throw no('There is no such place of this player. list_assets shows all of them.', 404); return s }

  /// The finished squares around a place. What was never there before is made now.
  async function land(b, p, metres) {
    const [x, y] = onMap(p.lat, p.lon), r = metres / sideAt(p.lat), list = []; for (let j = Math.floor(y - r); j <= Math.floor(y + r); j++) for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++) if (j >= 0 && j < 32768) list.push([(i + 32768) % 32768, j])
    const out = []; for (const [i, j] of list.sort((a, c) => Math.hypot(a[0] + 0.5 - x, a[1] + 0.5 - y) - Math.hypot(c[0] + 0.5 - x, c[1] + 0.5 - y))) { if (!squares.has(i, j) && !may(b)) throw no('This link has asked for very much new land. Wait some minutes.', 429); const s = await squares.get(i, j).catch(e => { if (!out.length) throw e; return null }); if (s) out.push({ x: i, y: j, b: await squares.bytes(s) }) } return out
  }
  async function look(b, q) {
    const p = place(q, b), metres = Math.min(Math.max(q.radius ?? 80, 20), 400), squaresHere = await land(b, p, metres), side1 = sideAt(p.lat), [mx, my] = onMap(p.lat, p.lon), east = o => (onMap(o.lat, o.lon)[0] - mx) * side1, south = o => (onMap(o.lat, o.lon)[1] - my) * side1, flat = o => [east(o), south(o)]
    const all = { houses: [], roads: [], water: [] }; for (const s of squaresHere) { const a = around(s.b, s.x, s.y, p, metres); for (const k of ['houses', 'roads', 'water']) all[k].push(...a[k]) }
    const houses = all.houses.map(h => ({ ...h, at: flat(h.middle), flat: h.ring.map(flat) })).sort((a, c) => Math.hypot(...a.at) - Math.hypot(...c.at)).slice(0, 200); houses.forEach((h, i) => { h.n = i + 1 })
    const grounds = squaresHere.map(s => ({ ...s, pic: pictureIn(s.b), high: heightsIn(s.b) })), on = (e, s) => { const x = mx + e / side1, y = my + s / side1, g = grounds.find(o => o.x === Math.floor(x) && o.y === Math.floor(y)); return g && [g, x - g.x, y - g.y] }, ground = (e, s) => { const o = on(e, s); return o ? o[0].pic(o[1], o[2]) : null }, high = (e, s) => { const o = on(e, s); return o ? o[0].high(o[1], o[2]) : null }
    const me = owner(b), seen = new Map(), things = [...new Set(squaresHere.map(s => `${s.x}/${s.y}`))].flatMap(k => { const [x, y] = k.split('/').map(Number); return shared.store.sql('select * from spots where x = ? and y = ? and (private = 0 or owner = ?)').all(x, y, me ?? '') }).filter(s => apart(s, p) < metres).slice(0, 40).map((s, i) => { const t = seen.get(s.thing) ?? shared.store.get(s.thing); seen.set(s.thing, t); return { ...s, t, size: t.facts.size, east: east(s), south: south(s), say: `T${i + 1}` } })
    // The numbers mean something for improve_place, until the next look.
    b.plan = { at: now(), houses: new Map(houses.map(h => [h.n, h.ring])) }
    const h = p.h && apart(p.h, p) < metres ? p.h : null, step = [5, 10, 20, 50, 100].find(s => metres / s <= 6) ?? 100
    const picture = plan({ metres, ground, step, houses: houses.map(o => ({ ring: o.flat, at: o.at, say: o.n <= 60 ? String(o.n) : '' })), roads: all.roads.map(r => ({ ...r, line: r.line.map(flat) })), water: all.water.map(w => ({ ...w, ring: w.ring.map(flat) })), things, player: h && { east: east(h), south: south(h), heading: h.heading } })
    const mid = high(0, 0), ends = [[0, -20], [20, 0], [0, 20], [-20, 0]].map(([e, s]) => high(e, s)), rises = ends.map(v => v !== null && mid !== null ? v - mid : 0), most = rises.indexOf(Math.max(...rises)), q2 = qualityIn(squaresHere[0].b), help = (() => { try { return giving.quality(squaresHere[0].x, squaresHere[0].y, b.id).help } catch { return [] } })()
    const house = (o, i) => { const s = shape(o.flat); return `${o.n}: ${o.is}, ${o.floors} floor${o.floors === 1 ? '' : 's'}, walls ${o.height} m high, roof ${o.roof}, ${s.long.toFixed(1)} x ${s.wide.toFixed(1)} m, long side along ${s.turn}°, middle ${at6(o.middle)}${i < 12 && o.ring.length <= 12 ? `, corners ${o.ring.map(c => `[${c.lat.toFixed(6)},${c.lon.toFixed(6)}]`).join('')}` : ''}` }
    const better = me ? shared.store.better.list(me).slice(0, 8) : [], road = all.roads.length ? null : await roadAt(b, p).catch(() => null)
    return [text([`The middle is ${at6(p)}${from(p.h, p)}. The picture is ${metres * 2} m wide, north is up, the lines are ${step} m apart.`,
      mid === null ? '' : `Ground: ${mid.toFixed(1)} m over the sea there${Math.max(...rises) - Math.min(...rises) < 0.5 ? ', nearly flat' : `, 20 m to the ${['north', 'east', 'south', 'west'][most]} it is ${rises[most].toFixed(1)} m higher, 20 m to the ${['south', 'west', 'north', 'east'][most]} it is ${Math.abs(rises[(most + 2) % 4]) < 0.05 ? 'as high' : `${Math.abs(rises[(most + 2) % 4]).toFixed(1)} m ${rises[(most + 2) % 4] > 0 ? 'higher' : 'lower'}`}`}.`,
      houses.length ? `\nHouses, the nearest first:\n${houses.slice(0, 40).map(house).join('\n')}${houses.length > 40 ? `\n... and ${houses.length - 40} more` : ''}` : '\nNo houses are known here.',
      all.roads.length ? `\nRoads:\n${all.roads.slice(0, 15).map(r => `${r.is}${r.name ? ` "${tidy(r.name, 40)}"` : ''}, ${r.width} m, ${r.surface}: ${r.line.filter((_, i, l) => i % Math.ceil(l.length / 6) === 0 || i === l.length - 1).map(c => `[${c.lat.toFixed(6)},${c.lon.toFixed(6)}]`).join('')}`).join('\n')}` : road ? `\nNo road is in this picture. The nearest one is ${Math.round(road.far)} m to the ${side(bearing(road.at))}: "${tidy(road.name, 40)}", ${road.width} m wide. place_asset with "roadside" puts a thing beside it.` : '\nNo roads are known here.', all.water.length ? `\nWater: ${all.water.length} piece${all.water.length > 1 ? 's' : ''}.` : '',
      things.length ? `\nThings that people put here:\n${things.map(t => `${t.say}: "${t.t.name}"${t.owner === me ? ` (this player's, ${spotLine(t, null)})` : ' (somebody else\'s)'}`).join('\n')}` : '', `\nThe data here are ${q2.all} of 100 good (heights ${q2.height}, picture ${q2.picture}, map ${q2.map}).${help.length ? ` ${help.join(' ')}` : ''} improve_place makes them better.`, better.length ? `\nImprovements of this player (take_back takes the number): ${better.map(g => `${g.gift} ${g.name}`).join('; ')}.` : ''].filter(Boolean).join('\n')), image(picture)]
  }

  const flatFrom = p => o => [(o.lon - p.lon) * METRE * Math.cos(p.lat * Math.PI / 180), (o.lat - p.lat) * METRE], bearing = ([e, n]) => Math.atan2(e, n) * 180 / Math.PI
  /// The road that is nearest to a place: {at: [east, north] of its middle line from there, along: degrees, width, name}, or null. A path counts only when there is no real road.
  async function roadAt(b, p) {
    const flat = flatFrom(p); let best = null; for (const s of await land(b, p, 120)) for (const r of around(s.b, s.x, s.y, p, 120).roads) { if (r.is === 'railway') continue; const l = r.line.map(flat); for (let i = 1; i < l.length; i++) { const [a, c] = [l[i - 1], l[i]], d = [c[0] - a[0], c[1] - a[1]], t = Math.min(Math.max(-(a[0] * d[0] + a[1] * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1), 0), 1), at = [a[0] + d[0] * t, a[1] + d[1] * t], far = Math.hypot(...at), cost = far + (['path', 'track'].includes(r.is) ? 25 : 0); if (!best || cost < best.cost) best = { cost, far, at, along: bearing(d), width: r.width, name: r.name || r.is } } } return best
  }
  /// Beside the road, on the side where the place is. The front looks to the road, or to those who come on the near lane.
  async function beside(b, p, size, how) {
    const r = await roadAt(b, p); if (!r) throw no('No road is known within 120 metres of this place. Give "lat" and "lon" nearer to a road, or "turn" without "roadside".', 404)
    // From the road to the place, at a right angle. Exactly on the road: to the side on which one drives there.
    const left = keepsLeft(p), side = [-90, 90].map(d => r.along + d).sort((u, v) => { const on = d => -(r.at[0] * Math.sin(d * Math.PI / 180) + r.at[1] * Math.cos(d * Math.PI / 180)); return on(v) - on(u) })[0], out = r.far < 0.5 ? r.along + (left ? -90 : 90) : side, across = how === 'facing_traffic', far = r.width / 2 + 1 + size[across ? 0 : 2] / 2, a = out * Math.PI / 180
    return { ...moved(p.lat, p.lon, r.at[0] + Math.sin(a) * far, r.at[1] + Math.cos(a) * far), turn: !across ? out + 180 : left ? out - 102 : out + 102, say: ` It stands beside "${tidy(r.name, 40)}", ${r.width} m wide.` }
  }
  /// On the middle of a house, along its walls, with the front to the nearest road.
  async function onHouse(b, n, size) {
    const ring = b.plan && now() - b.plan.at < 30 * 60e3 && b.plan.houses.get(n); if (!ring) throw no('"house" is the number of a house in the last look_at_place. Call look_at_place again.')
    const o = ring[0], flat = flatFrom(o), l = ring.map(flat), s = shape(l.map(([e, n]) => [e, -n])), a = s.turn * Math.PI / 180, [u, v] = [[Math.sin(a), Math.cos(a)], [Math.cos(a), -Math.sin(a)]], mid = [u, v].map(d => { const k = l.map(c => c[0] * d[0] + c[1] * d[1]); return (Math.min(...k) + Math.max(...k)) / 2 }), p = moved(o.lat, o.lon, mid[0] * u[0] + mid[1] * v[0], mid[0] * u[1] + mid[1] * v[1])
    const r = await roadAt(b, p).catch(() => null), to = r ? bearing(r.at) : s.turn + 90, off = d => Math.abs(((d - to) % 360 + 540) % 360 - 180), turn = [0, 90, 180, 270].map(d => s.turn + d).sort((c, d) => off(c) - off(d))[0], deep = Math.abs(Math.cos((turn - s.turn) * Math.PI / 180)) > 0.5, [w, d] = deep ? [s.wide, s.long] : [s.long, s.wide]
    return { ...p, turn, say: ` House ${n} is ${w.toFixed(1)} m wide at the front and ${d.toFixed(1)} m deep; this thing is ${size[0]} and ${size[2]}.${Math.abs(size[0] - w) > w * 0.25 || Math.abs(size[2] - d) > d * 0.25 ? ' Change its size, so that it fits between its neighbours.' : ''}` }
  }
  /// Plain houses that stand in the same place, for a warning.
  async function inHouses(b, p, size, turn) {
    if (Math.max(size[0], size[2]) < 1) return ''; const flat = flatFrom(p), a = turn * Math.PI / 180, all = (await land(b, p, 40)).flatMap(s => around(s.b, s.x, s.y, p, 40).houses)
    const bad = all.filter(h => { const l = h.ring.map(flat), in1 = l.some(([e, n]) => Math.abs(e * Math.cos(a) - n * Math.sin(a)) < size[0] / 2 && Math.abs(e * Math.sin(a) + n * Math.cos(a)) < size[2] / 2); let in2 = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > 0 !== l[j][1] > 0 && 0 < (l[j][0] - l[i][0]) * -l[i][1] / (l[j][1] - l[i][1]) + l[i][0]) in2 = !in2; return in1 || in2 }).length
    return bad ? `\nIt touches ${bad} plain house${bad > 1 ? 's' : ''} of the map. Move it with "move", or say "instead_of_house": true when it takes the place of that house.` : ''
  }

  /// The same for a road: nobody could drive there any more.
  async function onRoad(b, p, size) { const r = await roadAt(b, p); return r && r.far < (r.width + Math.min(size[0], size[2])) / 2 ? `\nIt stands on a road ("${tidy(r.name, 40)}"). Use "move" with "roadside":"facing_road" to put it beside the road, unless the player wants it there.` : '' }

  /// A boat on dry land does not move. Says so, and gives a point on the nearest water where it has room: an AI cannot see where the water begins.
  async function dry(b, p, size) {
    const flat = flatFrom(p), need = Math.max(size[0], size[2]) / 2 + 1; let best = null
    const edge = (l, e, n, line) => l.slice(line ? 1 : 0).reduce((m, c, i) => { const a = line ? l[i] : l[(i + l.length - 1) % l.length], d = [c[0] - a[0], c[1] - a[1]], t = Math.min(Math.max(((e - a[0]) * d[0] + (n - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1), 0), 1), at = [a[0] + d[0] * t, a[1] + d[1] * t], f = Math.hypot(at[0] - e, at[1] - n); return f < m.far ? { far: f, at, along: bearing(d) } : m }, { far: Infinity })
    const inside = (l, x, y) => l.reduce((odd, [e, n], i) => { const [e0, n0] = l[(i + l.length - 1) % l.length]; return n > y !== n0 > y && x < (e0 - e) * (y - n) / (n0 - n) + e ? !odd : odd }, false)
    for (const s of await land(b, p, 60)) for (const w of around(s.b, s.x, s.y, p, 4000).water) {
      const l = w.ring.map(flat), { far, at, along } = edge(l, 0, 0, w.line); if (w.line ? far < w.width / 2 : inside(l, 0, 0)) return ''; if (best && best.far <= (w.line ? far - w.width / 2 : far)) continue
      if (w.line) { best = { far: far - w.width / 2, at, good: w.width > size[0] + 1 ? at : null, turn: along }; continue }
      // From the shore into it, until there is room on all sides.
      let good = null, most = need; for (let r = 2; r <= 80 && !good; r += r < 20 ? 2 : 5) for (let i = 0; i < 24; i++) { const a = i / 12 * Math.PI, e = at[0] + Math.sin(a) * r, n = at[1] + Math.cos(a) * r; if (!inside(l, e, n)) continue; const room = edge(l, e, n, false).far; if (room >= most) { most = room; good = [e, n] } }
      best = { far, at, good, /* away from the shore */ turn: good && bearing([good[0] - at[0], good[1] - at[1]]) } }
    const to = best?.good && moved(p.lat, p.lon, ...best.good)
    return `\nThis place is not on water, so the boat cannot drive here. ${!best ? 'No water is known near it: look_at_place shows where there is some.' : `The nearest shore is ${Math.max(Math.round(best.far), 1)} m to the ${side(bearing(best.at))}.${to ? ` There it has room at "lat": ${to.lat.toFixed(6)}, "lon": ${to.lon.toFixed(6)}, "turn": ${Math.round((best.turn + 360) % 360)}: use "move" with these.` : ' That water is too narrow for it: look_at_place shows other water.'}`}`
  }

  async function put(b, q) {
    const me = owner(b, true), given = isNumber(q.lat), aside = isNumber(q.ahead) || isNumber(q.right), old = q.move ? mySpot(b, q.move) : null,
      // What stands already is moved from where it stands.
      p = place(old && !given && !aside ? { ...q, lat: old.lat, lon: old.lon } : q, b), h = p.h, t = old ? shared.store.get(old.thing) : library(b, q.id), size = t.facts.size
    if (q.public !== undefined && q.public !== null && typeof q.public !== 'boolean') throw no('"public" must be true or false.')
    if (!old && typeof q.public !== 'boolean') throw no(`Ask the player first: "Public or private?" Public: "${t.name}" is a part of the game, and everybody who comes there sees it. Private: only the player sees it. Then call place_asset again with "public": true or "public": false.`)
    let where = { lat: p.lat, lon: p.lon }; const only = typeof q.public === 'boolean' ? !q.public : !!old?.private, stays = !!old && !given && !aside && !q.roadside && !Number.isInteger(q.house) && !q.east && !q.north
    if (!given && (aside || !old) && (aside || (!isNumber(q.east) && !isNumber(q.north)))) { const a = h.heading * Math.PI / 180, f = q.ahead ?? (aside ? 0 : Math.hypot(size[0], size[2]) / 2 + 2.5), r = q.right ?? 0; where = moved(p.lat, p.lon, Math.sin(a) * f + Math.cos(a) * r, Math.cos(a) * f - Math.sin(a) * r) }
    if (q.roadside !== undefined && q.roadside !== null && !['facing_road', 'facing_traffic'].includes(q.roadside)) throw no('"roadside" must be facing_road or facing_traffic.')
    const fits = Number.isInteger(q.house) ? await onHouse(b, q.house, size) : q.roadside ? await beside(b, where, size, q.roadside) : null; if (fits) where = { lat: fits.lat, lon: fits.lon }
    // It looks at the player, when nobody said anything else.
    const turn = q.turn ?? fits?.turn ?? old?.turn ?? (!h || given && apart(h, where) > 200 ? 0 : Math.atan2((h.lon - where.lon) * Math.cos(h.lat * Math.PI / 180), h.lat - where.lat) * 180 / Math.PI), hides = typeof q.instead_of_house === 'boolean' ? q.instead_of_house : Number.isInteger(q.house) || !!old?.hides, v = { lift: q.lift ?? old?.lift ?? 0, hides, low: stays && !!old.low, private: only }
    let more = q.more ?? []; if (typeof more === 'string') try { more = JSON.parse(more) } catch { /* said below */ } if (!Array.isArray(more) || more.length > 29 || more.some(o => !o || typeof o !== 'object' || ['east', 'north', 'turn'].some(k => o[k] !== undefined && !isNumber(o[k])) || Math.abs(o.east ?? 0) > 2000 || Math.abs(o.north ?? 0) > 2000)) throw no('"more" is a list of up to 29 places such as [{"east":6,"north":0,"turn":40}], in metres from the first one.')
    const spots = [shared.put(me, { ...v, ...where, turn, ...(old ? { spot: old.id } : { thing: t.id }) })]; let why = ''; for (const o of more) try { spots.push(shared.put(me, { ...v, ...moved(where.lat, where.lon, o.east ?? 0, o.north ?? 0), turn: o.turn ?? turn, thing: t.id })) } catch (e) { if (!e.status) throw e; why = ` ${more.length + 1 - spots.length} could not be placed: ${e.message}`; break }
    const warn = (hides && !only ? '' : await inHouses(b, where, size, turn).catch(() => '')) + (q.roadside || Math.max(size[0], size[2]) < 1 ? '' : await onRoad(b, where, size).catch(() => ''))
    const shore = t.what === 'boat' ? await dry(b, where, t.facts.size).catch(() => '') : '', life = t.facts.life, alive = life?.is === 'animal' ? (life.pet ? '\nIt is a pet: it follows the player from now on.' : '\nIt lives there from now on.') : ''
    b.world++; return [text(`"${t.name}" ${old ? (stays ? 'stands where it was' : 'stands at its new place') : spots.length > 1 ? `stands at ${spots.length} places` : 'stands there'} now. ${only ? 'It is private: only this player sees it.' : 'It is public: everybody who comes there sees it.'} It stays until the player takes it away, and "move" with "public" changes who sees it.${fits?.say ?? ''}${why}\n${spots.map(s => spotLine(s, h)).join('\n')}${!hides ? '' : only ? '\nThe plain house of the map stays there as long as this is private, for the land is the same for everybody.' : '\nThe plain house there goes away within a minute.'}${warn}${shore}${alive}\nlook_at_place shows it from above.`)]
  }
  function take(b, q) {
    const me = owner(b, true); if (q.place) { const s = mySpot(b, q.place), t = shared.store.get(s.thing); shared.away(me, s.id); b.world++; return [text(`"${t.name}" is taken away from ${at6(s)}.${s.hides ? ' The plain house comes back within a minute.' : ''} The thing itself is still in "My assets".`)] }
    if (!q.id) throw no('Say "place" (the id of one place) or "id" (the id of a thing, for all its places).'); const t = library(b, q.id), spots = shared.store.spotsOf(t.id); for (const s of spots) shared.away(me, s.id); b.world++; return [text(spots.length ? `"${t.name}" is taken away from ${spots.length} place${spots.length > 1 ? 's' : ''}. The thing itself is still in "My assets".` : `"${t.name}" stands nowhere in the world.`)]
  }

  /// What an AI says about a place, as GeoJSON for the checks of GIFTS.
  function feature(b, t, i) {
    const bad = s => no(`things[${i}]: ${s}`); if (!t || typeof t !== 'object' || Array.isArray(t)) throw bad('must be an object such as {"is":"building","house":12,"floors":2}.'); const { is } = t; if (!['building', 'road', 'water', 'field'].includes(is)) throw bad('"is" must be building, road, water or field.')
    const pair = (l, k) => { if (!Array.isArray(l) || l.length > 2000 || !l.every(c => Array.isArray(c) && c.length === 2 && c.every(isNumber) && Math.abs(c[0]) <= 85 && Math.abs(c[1]) <= 180)) throw bad(`"${k}" must be a list of corners [lat, lon].`); return l.map(([lat, lon]) => [lon, lat]) }, props = { is }; for (const k of ['kind', 'floors', 'height', 'roof', 'class', 'surface', 'crop', 'bridge', ...is === 'building' ? [] : ['width']]) if (t[k] !== undefined && t[k] !== null) props[k] = t[k]
    // The baker counts the floors anew when it gets a height. What one sees on a photo are the rows of windows, so those count when the height is a usual one.
    if (is === 'building' && props.floors >= 1 && props.height / props.floors >= 2.6 && props.height / props.floors <= 4.2) delete props.height
    const line = is === 'road' || is === 'water' && t.line; if (line) { const l = pair(t.line, 'line'); if (l.length < 2) throw bad('a "line" needs at least two points [lat, lon].'); return { type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: l } } }
    let ring; if (t.house !== undefined) { const r = is === 'building' && b.plan && now() - b.plan.at < 30 * 60e3 && b.plan.houses.get(t.house); if (!r) throw bad('"house" is the number of a house in the last look_at_place. Call look_at_place again.'); ring = r.map(c => [c.lon, c.lat]) }
    else if (t.corners) ring = pair(t.corners, 'corners')
    else if ([t.lat, t.lon, t.width, t.length].every(isNumber)) { const a = (isNumber(t.turn) ? t.turn : 0) * Math.PI / 180; ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const x = u * t.width / 2, y = v * t.length / 2, p = moved(t.lat, t.lon, x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)); return [p.lon, p.lat] }) }
    else throw bad(is === 'building' ? 'say which house it is: "house" (its number), "corners", or "lat", "lon", "width", "length" and "turn".' : '"corners" are missing: [[lat, lon], ...].')
    if (ring.length < 3) throw bad('at least three corners are needed.'); return { type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } }
  }
  /// What became of it, for the AI.
  const outcome = (me, r, name) => { shared.store.better.add(me, r.id, name); return `It is in the world now, as improvement ${r.id} ("take_back": ${r.id} undoes it). ${r.findings.map(f => f.say).join(' ')} ${r.again ? `${r.again} square${r.again > 1 ? 's are' : ' is'} made again just now: who is there sees it within a minute.` : 'It shows when somebody comes there.'}` }
  const kindOf = { picture: 'picture from above', height: 'heights', map: 'map' }, params = (q, kind) => { const u = new URLSearchParams({ kind, rights: 'yes', ...(typeof q.credit === 'string' && q.credit.trim() && { credit: q.credit }), ...(typeof q.made === 'string' && { made: q.made }), ...(kind === 'height' && { fit: 'auto' }) }); for (const k of ['west', 'south', 'east', 'north']) if (isNumber(q[k])) u.set(k, q[k]); return u }
  const rights = q => { if (q.rights !== true) throw no('Ask the player first whether the photos or files are their own or may be used for this free map, then call this again with "rights": true.') }
  async function improve(b, q, where) {
    const me = owner(b, true)
    if (q.take_back !== undefined && q.take_back !== null) { if (!shared.store.better.has(me, q.take_back)) throw no('There is no such improvement of this player.', 404); giving.takeBack(q.take_back); shared.store.better.drop(q.take_back); b.world++; return [text(`Improvement ${q.take_back} is undone. The land is made again without it.`)] }
    if (q.file) {
      rights(q); if (!kindOf[q.file]) throw no('"file" must be picture, height or map.'); if (q.file === 'picture' && !['west', 'south', 'east', 'north'].every(k => isNumber(q[k]))) throw no('A picture from above needs "west", "south", "east" and "north": the degrees of its outer edges, with north up.')
      return [text(`Send the file with this command, within half an hour:\n\ncurl -sS -T FILE "${where}/mcp/file/${boxes.ticket(b, { gift: params(q, q.file).toString(), kind: q.file, name: kindOf[q.file], file: null })}"\n\n${{ picture: 'PNG or JPEG, at most 16 MB and 4096 x 4096 points.', height: '.tif, .asc, .hgt, .csv or .gpx, at most 32 MB.', map: 'GeoJSON, at most 8 MB.' }[q.file]} The answer says whether it was taken.`)]
    }
    let list = q.things; if (typeof list === 'string') try { list = JSON.parse(list) } catch { /* said below */ } if (!Array.isArray(list) || !list.length) throw no('"things" is missing: a list such as [{"is":"building","house":12,"floors":2,"roof":"tiles"}]. Call look_at_place first.'); if (list.length > 500) throw no('At most 500 things at once.'); rights(q)
    const features = list.map((t, i) => feature(b, t, i)), n = {}; for (const f of features) n[f.properties.is] = (n[f.properties.is] ?? 0) + 1; const name = Object.entries(n).map(([k, v]) => `${v} ${k}${v > 1 && k !== 'water' ? 's' : ''}`).join(', ')
    const r = await giving.give(params(q, 'map'), Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })), b.id); b.world++; return [text(`${outcome(me, r, name)} look_at_place shows the new state.`)]
  }
  return {
    DO: { look_at_place: look, place_asset: put, take_away: take, improve_place: improve }, spotLine, here,
    /// A file for the land that came with a ticket.
    async file({ box, how, done }, bytes) { const me = owner(box, true), r = await giving.give(new URLSearchParams(how.gift), bytes, box.id); done(); box.world++; return { said: outcome(me, r, how.name) } },
  }
}

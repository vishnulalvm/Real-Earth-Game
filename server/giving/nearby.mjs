// What is known around a place, for the page on which a giver lays a picture on the map: the satellite picture, and the lines of houses, roads and water. See THE SERVER in contract.txt.
import { isTile } from '../places.mjs'
import { no } from './limits.mjs'
import { readTile } from './mvt.mjs'

const Z = 14, DAY = 86400, SIZE = 4096
const tile = m => { const [x, y] = [+m[1], +m[2]]; if (!isTile(x, y, Z)) throw no('There is no such tile.'); return [x, y] }
/// Corners as one flat list of whole numbers, 0 to 4096 from the north-west of the tile: x, y, x, y ...
const flat = (list, kind) => (list ?? []).filter(s => s.kind === kind && s.points.length > 1).map(s => s.points.flatMap(p => p.map(v => Math.round(v * SIZE))))

export const nearby = (root, sources, count) => [
  ['GET', /^\/api\/known\/picture\/14\/(\d{1,5})\/(\d{1,5})$/, async (m, q, req) => {
    count(req); const got = await sources.picture.read(root, Z, ...tile(m)); if (!got) throw no('There is nothing for this place.', 404)
    // A copy, for others may wait for the same bytes.
    return Object.assign(Buffer.from(got), { type: got[0] === 0x89 ? 'image/png' : 'image/jpeg', keep: 30 * DAY })
  }],
  ['GET', /^\/api\/known\/map\/14\/(\d{1,5})\/(\d{1,5})$/, async (m, q, req) => {
    count(req); const got = await sources.map.read(root, Z, ...tile(m)), t = got ? readTile(Buffer.from(got)) : {}
    return Object.assign(Buffer.from(JSON.stringify({ size: SIZE, houses: flat(t.building, 3), roads: flat(t.transportation, 2), water: flat(t.water, 3) })), { type: 'application/json', keep: DAY })
  }],
]

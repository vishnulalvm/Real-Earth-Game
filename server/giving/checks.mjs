// Does a gift fit what we know already? Gives a trust from 0 to 1, plain sentences that say what was found, and a small drawing of the gift beside what we have.
import { cut, heightBlock, mapBlock, pictureBlock } from './blocks.mjs'
import { METRE } from './heights.mjs'
import { areaOf, boxOf, corner, inside, squaresOf } from './maps.mjs'
import { full, reach } from './quality.mjs'
import { latOf, lonOf, xOf, yOf } from './known.mjs'
import { no } from './limits.mjs'

const Z = 15, middle = l => { const s = Float64Array.from(l).sort(); return s.length ? s[s.length >> 1] : NaN }, r1 = v => Math.round(v * 10) / 10
const metres = v => `${Math.abs(v) < 10 ? r1(Math.abs(v)) : Math.round(Math.abs(v))} m`, percent = v => `${Math.max(1, Math.round(v * 100))} %`
/// Sentences and the trust that is left. Each doubt takes a share of it.
const report = foreign => { const r = { trust: 1, findings: [], say(mark, say, times = 1) { r.trust *= times; r.findings.push({ mark, say }) } }; if (foreign) r.say('bad', foreign, 0.05); return r }
const some = (list, n) => list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i + 0.5) * list.length / n)])
/// The size of a small drawing with the shape of the land, at most `n` points a side.
const shape = (g, n) => { const W = (g.east - g.west) * Math.cos((g.north + g.south) / 2 * Math.PI / 180), H = g.north - g.south; return W > H ? [n, Math.max(4, Math.round(n * H / W))] : [Math.max(4, Math.round(n * W / H)), n] }

export async function checkHeights(g, known, { fit, foreign }) {
  const r = report(foreign), { w, h, data } = g, dx = (g.east - g.west) / w, dy = (g.north - g.south) / h, cx = Array.from({ length: w }, (_, i) => Math.floor(xOf(g.west + (i + 0.5) * dx, Z))), cy = Array.from({ length: h }, (_, i) => Math.floor(yOf(g.north - (i + 0.5) * dy, Z)))
  // How many cells lie in each square, out of those that would fill it.
  const count = new Map(); let lo = Infinity, hi = -Infinity
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = data[y * w + x]; if (v !== v) continue; if (v < lo) lo = v; if (v > hi) hi = v; const k = cx[x] * 65536 + cy[y]; count.set(k, (count.get(k) ?? 0) + 1) }
  const squares = [...count].map(([k, n]) => { const x = Math.floor(k / 65536), y = k % 65536, all = (lonOf(x + 1, Z) - lonOf(x, Z)) / dx * (latOf(y, Z) - latOf(y + 1, Z)) / dy; return { x, y, share: Math.max(0.001, Math.round(Math.min(1, n / all) * 1000) / 1000) } })
  if (g.wrong) r.say(g.wrong > g.known / 20 ? 'bad' : 'care', `${g.wrong} heights are not possible on this Earth and were left out.`, g.wrong > g.known / 20 ? 0.5 : 0.95)

  const pairs = [], sample = some(squares, 9), tiles = await Promise.all(sample.map(s => known.get('height', Z, s.x, s.y)))
  sample.forEach((s, i) => {
    const t = tiles[i]; if (!t) return; const rows = [cy.indexOf(s.y), cy.lastIndexOf(s.y)], cols = [cx.indexOf(s.x), cx.lastIndexOf(s.x)], jump = Math.max(1, Math.floor(Math.sqrt((rows[1] - rows[0] + 1) * (cols[1] - cols[0] + 1) * s.share / 700)))
    for (let y = rows[0]; y <= rows[1]; y += jump) for (let x = cols[0]; x <= cols[1]; x += jump) { const v = data[y * w + x]; if (v !== v) continue; const u = xOf(g.west + (x + 0.5) * dx, Z) - s.x, q = yOf(g.north - (y + 0.5) * dy, Z) - s.y; pairs.push([v, t[Math.min(255, Math.max(0, Math.floor(q * 256))) * 256 + Math.min(255, Math.max(0, Math.floor(u * 256)))]]) }
  })
  if (pairs.length < 4) r.say('care', 'The heights could not be compared with the public ones just now, so they count less.', 0.5)
  else {
    const offset = middle(pairs.map(p => p[0] - p[1])), base = middle(pairs.map(p => p[1])), mean = middle(pairs.map(p => p[0])), off = pairs.map(p => Math.abs(p[0] - p[1] - offset)), usual = middle(off), wild = off.filter(d => d > Math.max(25, usual * 5)).length / off.length, way = offset < 0 ? 'low' : 'high'
    // "auto" moves only what clearly has another zero, or a track, whose receiver is always some metres wrong. A good survey stays as it is, for the public heights count treetops.
    const feet = base > 30 && Math.abs(mean / base - 3.28) < 0.2, move = fit === 'auto' ? !feet && Math.abs(offset) > (g.form === 'GPX' ? 6 : 15) : fit && Math.abs(offset) >= 0.5
    if (move) { const far = Math.abs(offset) >= 130; for (let i = 0; i < data.length; i++) data[i] -= offset; r.say(far ? 'bad' : 'good', `All heights were moved ${offset > 0 ? 'down' : 'up'} by ${metres(offset)}, so that they fit the land around.${far ? ' That is more than any receiver is wrong.' : ''}`, far ? 0.2 : 0.95) }
    else if (Math.abs(offset) <= 6) r.say('good', `The heights fit the public ones. They are usually ${metres(offset)} ${offset < 0 ? 'lower' : 'higher'}. The public ones count treetops and roofs, so a small difference is normal.`)
    else if (feet) r.say('bad', 'All heights are about three times too large. They seem to be in feet. Give them in metres.', 0.1)
    else if (Math.abs(offset) <= 15) r.say('care', `All heights are about ${metres(offset)} too ${way}, compared with the public ones.`, 0.7)
    else r.say('bad', `All heights are about ${metres(offset)} too ${way}. This looks like another zero, as GPS receivers use it, and not the height over the sea. Give the file again and let the heights be moved, so that they fit the land around.`, 0.15)
    if (usual <= 8) r.say('good', `Hills and valleys lie where we know them. The usual difference is ${metres(usual)}.`); else r.say(usual <= 15 ? 'care' : 'bad', `The shape of the land differs from what we know, usually by ${metres(usual)}.`, usual <= 15 ? 0.7 : 0.3)
    if (wild > 0.02) r.say(wild > 0.1 ? 'bad' : 'care', `${percent(wild)} of the heights are far away from what is possible here.`, wild > 0.1 ? 0.3 : 0.75)
  }
  if (hi - lo < 0.05) r.say('bad', 'Every height is the same. That is no survey of real land.', 0.1)
  const q = reach('height', g.fine), useful = q > 30; r.say(useful ? 'good' : 'care', g.form === 'GPX' ? 'The heights come from a track, which is some metres wrong. It still helps where only satellites have measured.' : useful ? `There is a height about every ${metres(g.fine)}. We have one every 30 m.` : `There is a height about every ${metres(g.fine)}, which is not finer than what we have. It would not change the land.`)
  // Edges and slopes of the neighbours change too, so they are made again as well.
  const near = new Map(squares.map(s => [`${s.x}/${s.y}`, s])); for (const s of squares) for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const x = s.x + u, y = s.y + v, k = `${x}/${y}`; if (x >= 0 && y >= 0 && x < 32768 && y < 32768 && !near.has(k)) near.set(k, { x, y, share: 0 }) }
  const [sw, sh] = shape(g, 40), old = await known.over('height', g, Z), given = [], before = []; for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const k = old.at(g.north - (y + 0.5) * (g.north - g.south) / sh, g.west + (x + 0.5) * (g.east - g.west) / sw); let sum = 0, n = 0; for (let v = Math.floor(y * h / sh), end = Math.max(v + 1, Math.floor((y + 1) * h / sh)), step = Math.max(1, end - v >> 3); v < end; v += step) for (let u = Math.floor(x * w / sw), stop = Math.max(u + 1, Math.floor((x + 1) * w / sw)), step = Math.max(1, stop - u >> 3); u < stop; u += step) { const c = data[Math.min(h - 1, v) * w + Math.min(w - 1, u)]; if (c === c) { sum += c; n++ } } given.push(n ? r1(sum / n) : null); before.push(k === null ? null : r1(k)) }
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  return { ...r, quality: q, fine: r1(g.fine), squares: [...near.values()], file: bytes, form: 'f32', w, h, sketch: { type: 'height', w: sw, h: sh, given, known: before }, trial: (x, y) => cut(g, x, y) && heightBlock(g, 1, x, y, async (a, b) => bytes.subarray(a * w * 4, b * w * 4)) }
}

export async function checkPicture(p, box, known, { foreign }) {
  const r = report(foreign), lat = (box.north + box.south) / 2, dx = (box.east - box.west) * Math.cos(lat * Math.PI / 180) / METRE / p.w, dy = (box.north - box.south) / METRE / p.h, fine = Math.max(dx, dy), ratio = dx / dy, wrong = Math.max(ratio, 1 / ratio)
  if (wrong > 3) throw no('The four edges do not fit the picture: it would be stretched to more than three times its width or height. Check west, south, east and north.')
  if (fine < 0.01) throw no('The edges are too close together for this picture: one point would be smaller than a centimetre.'); if (fine > 40) throw no(`One point of this picture would be ${Math.round(fine)} metres wide. That is coarser than what we have (10 metres), so it would not help.`)
  if (wrong > 1.15) r.say(wrong > 1.4 ? 'bad' : 'care', `The picture would be stretched by ${percent(wrong - 1)}. Check the four edges.`, wrong > 1.4 ? 0.4 : 0.8); else r.say('good', 'Its size on the ground fits its width and height.')
  // What the picture shows, as a small one, and the same place from the satellite.
  const [sw, sh] = shape(box, 48), { small } = p, given = new Uint8Array(sw * sh * 3), before = new Uint8Array(sw * sh * 3), old = await known.over('picture', box, 14), light = [], b = []; let blank = 0
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const o = (y * sw + x) * 3, y0 = Math.floor(y * small.h / sh), y1 = Math.max(y0 + 1, Math.floor((y + 1) * small.h / sh)), x0 = Math.floor(x * small.w / sw), x1 = Math.max(x0 + 1, Math.floor((x + 1) * small.w / sw)), m = [0, 0, 0]; let n = 0
    for (let v = y0; v < Math.min(y1, small.h); v++) for (let u = x0; u < Math.min(x1, small.w); u++) { const i = v * small.w + u; if (small.alpha && small.alpha[i] < 128) continue; for (let c = 0; c < 3; c++) m[c] += small.rgb[i * 3 + c]; n++ }
    if (n) for (let c = 0; c < 3; c++) given[o + c] = m[c] /= n; const k = old.at(box.north - (y + 0.5) * (box.north - box.south) / sh, box.west + (x + 0.5) * (box.east - box.west) / sw); if (k) before.set(k, o)
    const l = m[0] + m[1] + m[2]; if (!n || l < 9 || l > 756) { blank++; continue } light.push(l / 3); if (k) b.push([l / 3, (k[0] + k[1] + k[2]) / 3])
  }
  const all = sw * sh; if (blank > all * 0.9) throw no('The picture is empty: nearly all of it is black, white or transparent.')
  const mean = light.reduce((n, v) => n + v, 0) / light.length, flat = Math.sqrt(light.reduce((n, v) => n + (v - mean) ** 2, 0) / light.length) < 2.5
  if (flat) r.say('bad', 'The whole picture has one colour. It does not show any land.', 0.05)
  if (blank > all * 0.15) r.say('care', `${percent(blank / all)} of the picture is black, white or transparent.${small.alpha ? ' There the old picture stays.' : ' Save it as PNG with transparent edges, else these parts will be seen on the land.'}`, small.alpha ? 1 : 0.75)
  if (!flat) {
    if (b.length > all / 3 && fine * Math.max(p.w, p.h) > 400) {
      const ma = b.reduce((n, v) => n + v[0], 0) / b.length, mb = b.reduce((n, v) => n + v[1], 0) / b.length; let ab = 0, aa = 0, bb = 0; for (const [u, v] of b) { ab += (u - ma) * (v - mb); aa += (u - ma) ** 2; bb += (v - mb) ** 2 } const same = ab / Math.sqrt(aa * bb || 1)
      if (same > 0.35) r.say('good', 'Light and dark places lie where the satellite picture of 2016 has them.'); else r.say(same < 0.1 ? 'bad' : 'care', 'It does not look like the satellite picture of this place from 2016. Perhaps the edges are wrong, or much has changed.', same < 0.1 ? 0.45 : 0.75)
    } else r.say('care', old.any ? 'It shows too little land to be compared with the satellite picture, so it counts less.' : 'It could not be compared with the satellite picture just now, so it counts less.', 0.7)
  }
  const q = reach('picture', fine), size = fine < 1 ? `${Math.round(fine * 100)} cm` : metres(fine); r.say(q > 25 ? 'good' : 'care', q > 25 ? `One point is ${size} on the ground. We have 10 m.` : `One point is ${size} on the ground, which is not finer than what we have. It would not change the land.`)
  const squares = [], X = [xOf(box.west, Z), xOf(box.east, Z)], Y = [yOf(box.north, Z), yOf(box.south, Z)], part = (a, i) => Math.max(0, Math.min(a[1], i + 1) - Math.max(a[0], i)); for (let y = Math.floor(Y[0]); y < Y[1]; y++) for (let x = Math.floor(X[0]); x < X[1]; x++) { const share = part(X, x) * part(Y, y); if (share > 1e-9) squares.push({ x, y, share: Math.max(0.001, Math.round(share * (1 - blank / all) * 1000) / 1000) }) }
  return { ...r, quality: q, fine: Math.round(fine * 1000) / 1000, squares, file: p.clean, form: p.form, w: p.w, h: p.h, sketch: { type: 'picture', w: sw, h: sh, given: Buffer.from(given).toString('base64'), known: old.any ? Buffer.from(before).toString('base64') : null }, trial: () => pictureBlock(box, 1, p.clean) }
}

const NAMES = { building: ['house', 'houses'], road: ['road', 'roads'], water: ['piece of water', 'pieces of water'], field: ['field', 'fields'] }, CODE = { building: 0, road: 1, water: 2, field: 3 }
export async function checkMap(m, known, { foreign }) {
  const r = report(foreign), { things, counts, lost } = m, by = new Map(), real = new Map(); let all = 0
  things.forEach((f, i) => { for (const k of squaresOf(f)) { if (++all > 250e3) throw no('These things are too large for one gift. Give each region by itself.'); const l = by.get(k); if (l) l.push(i); else by.set(k, [i]) } for (const k of squaresOf(f, 0)) real.set(k, (real.get(k) ?? 0) + 1) })
  r.say('good', `The file has ${Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${n} ${NAMES[k][n > 1 ? 1 : 0]}`).join(', ')}.`)
  const n = Object.values(lost).reduce((a, b) => a + b, 0); if (n) r.say(n > things.length ? 'bad' : 'care', `Left out: ${[[lost.unknown, 'did not say what they are'], [lost.form, 'had a broken or wrong form'], [lost.size, 'had a size that is not possible'], [lost.twice, 'were there twice']].filter(l => l[0]).map(l => l.join(' ')).join(', ')}.`, n > things.length ? 0.5 : 0.9)

  // The public map: at most 9 of its tiles, where most of the things are.
  const places = new Map(); for (const [k, l] of by) { const [x, y] = k.split('/').map(Number), t = `${x >> 1}/${y >> 1}`; places.set(t, (places.get(t) ?? 0) + l.length) }
  const chosen = [...places].sort((a, b) => b[1] - a[1]).slice(0, 9).map(p => p[0].split('/').map(Number)), tiles = new Map(); await Promise.all(chosen.map(async ([x, y]) => { const t = await known.get('map', 14, x, y); if (t) tiles.set(`${x}/${y}`, t) }))
  const polygons = l => (l ?? []).filter(s => s.kind === 3 && s.points.length > 3).map(s => ({ ring: s.points, ...boxOf(s.points) })), sheets = new Map([...tiles].map(([k, t]) => [k, { building: polygons(t.building), water: polygons(t.water) }])), over = (l, q) => l.some(p => q[0] >= p.west && q[0] <= p.east && q[1] >= p.south && q[1] <= p.north && inside(q, p.ring))
  /// Whether something of the public map lies at a place; null where it is not known.
  const on = (what, [lon, lat]) => { const x = xOf(lon, 14), y = yOf(lat, 14), s = sheets.get(`${Math.floor(x)}/${Math.floor(y)}`); return s ? over(s[what], [x % 1, y % 1]) : null }
  const center = f => { const b = corner(f); return [(b.west + b.east) / 2, (b.south + b.north) / 2] }, houses = things.filter(f => f.properties.is === 'building'), own = some(things.filter(f => f.properties.is === 'water' && f.geometry.type === 'Polygon'), 200).map(f => ({ ring: f.geometry.coordinates[0], ...corner(f) }))
  if (!tiles.size) r.say('care', 'The map could not be compared with the public one just now, so it counts less.', 0.6)
  if (houses.length) {
    const tried = some(houses, 3000); let wet = 0, there = 0, looked = 0; for (const f of tried) { const at = center(f), w = on('water', at); if (w !== null) looked++; if (w || over(own, at)) wet++; if (on('building', at)) there++ }
    if (wet) r.say(wet > tried.length / 20 ? 'bad' : 'care', `${wet} of ${tried.length} houses stand${wet > 1 ? '' : 's'} in water.`, wet > tried.length / 20 ? 0.3 : 0.85); else if (looked) r.say('good', 'No house stands in water.')
    if (looked) r.say('good', there ? `${there} of ${tried.length} houses ${there > 1 ? 'are' : 'is'} on the public map already. The given ones would take their place.` : 'None of these houses is on the public map yet.')
    const usual = middle(houses.map(f => Math.abs(areaOf(f.geometry.coordinates[0])))); if (houses.length > 4 && (usual < 12 || usual > 3000)) r.say('care', `Half of the houses are ${usual < 12 ? 'smaller' : 'larger'} than ${Math.round(usual)} square metres. That is unusual.`, 0.6)
    const high = houses.filter(({ properties: { floors, height } }) => floors > 25 || height > 90 || floors && height && Math.abs(height / floors - 4) > 3).length; if (high) r.say(high > houses.length / 10 ? 'bad' : 'care', `${high} house${high > 1 ? 's are' : ' is'} very high, or the height does not fit the floors.`, high > houses.length / 10 ? 0.4 : 0.85)
    const cells = new Map(); let twice = 0; for (const f of houses) { const c = center(f), k = c.map(v => Math.floor(v / 5e-4)).join('/'), l = cells.get(k) ?? []; if (l.slice(0, 300).some(o => inside(c, o))) twice++; l.push(f.geometry.coordinates[0]); cells.set(k, l) } if (twice > houses.length / 50) r.say(twice > houses.length / 5 ? 'bad' : 'care', `${twice} houses stand on top of others in this file.`, twice > houses.length / 5 ? 0.4 : 0.8)
  }
  const roads = things.filter(f => f.properties.is === 'road'); if (roads.length && tiles.size) {
    const lines = new Map([...tiles].map(([k, t]) => [k, (t.transportation ?? []).filter(s => s.kind === 2).flatMap(s => s.points.slice(1).map((p, i) => [s.points[i], p]))])); let near = 0, seen = 0
    for (const [lon, lat] of some(roads.flatMap(f => f.geometry.coordinates), 400)) { const x = xOf(lon, 14), y = yOf(lat, 14), l = lines.get(`${Math.floor(x)}/${Math.floor(y)}`); if (!l) continue; seen++; const [u, v] = [x % 1, y % 1], far = 12 / (40075016 * Math.cos(lat * Math.PI / 180) / 16384); if (l.some(([[ax, ay], [bx, by]]) => { const t = Math.max(0, Math.min(1, ((u - ax) * (bx - ax) + (v - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1))); return Math.hypot(ax + (bx - ax) * t - u, ay + (by - ay) * t - v) < far })) near++ }
    if (seen) r.say('good', near > seen / 2 ? 'Most of the roads are on the public map already, in the same places.' : near ? 'Some of the roads are on the public map already, others are new.' : 'These roads are new to us.')
  }
  const [sw, sh] = shape(m, 600), drawn = some([...things].sort((a, b) => CODE[b.properties.is] - CODE[a.properties.is]), 500).map(f => { const area = f.geometry.type === 'Polygon'; return [CODE[f.properties.is], area ? 1 : 0, some(area ? f.geometry.coordinates[0] : f.geometry.coordinates, 40).flatMap(([x, y]) => [Math.round((x - m.west) / (m.east - m.west || 1) * sw), Math.round((m.north - y) / (m.north - m.south || 1) * sh)])] })
  const text = things.map(f => JSON.stringify(f)), squares = [...by].map(([k, l]) => { const [x, y] = k.split('/').map(Number); return { x, y, share: full(real.get(k) ?? 0), things: l.map(i => text[i]).join() } })
  if (squares.reduce((n, s) => n + s.things.length, 0) > 48 << 20) throw no('These things are too large for one gift. Give each region by itself.')
  return { ...r, quality: reach('map'), fine: null, squares, file: null, form: 'geojson', w: things.length, h: null, sketch: { type: 'map', w: sw, h: sh, things: drawn }, trial: (x, y) => mapBlock(1, squares.find(s => s.x === x && s.y === y).things) }
}

const HOUR = 3600e3
export async function checkWeather(g, known, { foreign }) {
  const r = report(foreign), { rows } = g, last = rows.at(-1).time, recent = rows.filter(q => q.time > last - 120 * HOUR), date = t => new Date(t).toISOString().slice(0, 10)
  r.say('good', rows.length > 1 ? `${rows.length} readings, from ${date(rows[0].time)} to ${date(last)}.` : `One reading, from ${date(last)}.`)
  if (g.impossible) r.say(g.impossible > rows.length / 10 ? 'bad' : 'care', `${g.impossible} value${g.impossible > 1 ? 's are' : ' is'} not possible and ${g.impossible > 1 ? 'were' : 'was'} left out.`, g.impossible > rows.length / 10 ? 0.4 : 0.9)
  const p = await known.weather({ lat: g.north, lon: g.west, from: recent[0].time, to: last }), hour = new Map((p?.time ?? []).map((t, i) => [t, i]))
  const compare = (k, ok, bad, say, unit) => { const d = []; for (const q of recent) { const v = p[k]?.[hour.get(Math.round(q.time / HOUR) * HOUR)]; if (q[k] !== undefined && typeof v === 'number') d.push(q[k] - v) } if (!d.length) return false
    const off = middle(d), size = middle(d.map(Math.abs)); if (size <= ok) r.say('good', `The ${say} fits the public weather. The usual difference is ${r1(size)}${unit}.`); else r.say(size <= bad ? 'care' : 'bad', `The ${say} is usually ${r1(Math.abs(off))}${unit} ${off < 0 ? 'lower' : 'higher'} than in the public weather.`, size <= bad ? 0.7 : 0.25); return true }
  if (!p || ![compare('temperature', 3, 7, 'temperature', ' degrees'), compare('humidity', 15, 30, 'humidity', ' %'), compare('wind', 10, 25, 'wind', ' km/h')].some(Boolean)) r.say('care', 'The readings could not be compared with the public weather.', 0.6)
  for (const k of ['temperature', 'humidity']) { const v = recent.map(q => q[k]).filter(q => q !== undefined && !(k === 'humidity' && q >= 99)); if (v.length > 12 && last - recent[0].time > 12 * HOUR && Math.max(...v) - Math.min(...v) < 0.05) r.say('bad', `The ${k} never changes. The sensor seems to be stuck.`, 0.3) }
  const list = some(recent, 80), pub = p?.time ? some(p.time.map((t, i) => [t, p.temperature?.[i] ?? null]).filter(q => q[0] >= recent[0].time - HOUR && q[0] <= last + HOUR), 80) : null
  return { ...r, quality: 80, fine: null, squares: [{ x: Math.floor(xOf(g.west, Z)), y: Math.floor(yOf(g.north, Z)), share: 1 }], file: null, form: 'readings', w: rows.length, h: null, rows, sketch: { type: 'weather', given: list.map(q => [q.time, q.temperature ?? null, q.humidity ?? null, q.wind ?? null, q.rain ?? null]), known: pub } }
}

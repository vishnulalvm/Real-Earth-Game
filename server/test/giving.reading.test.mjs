// Reading files of gifts: every form that is accepted gives the same land, and broken or hostile files give a sentence.
import test from 'node:test'
import assert from 'node:assert/strict'
import { crc32, deflateSync } from 'node:zlib'
import { readHeights, stepOf } from '../giving/heights.mjs'
import { readMap, squaresOf } from '../giving/maps.mjs'
import { readJpeg } from '../giving/jpeg.mjs'
import { readPng } from '../giving/png.mjs'
import { readReadings, timeOf } from '../giving/readings.mjs'
import { B, X, Y, asc, box, csv, drone, file, gpx, grid, house, inSquare, land, readings, spot, thing, tiff, walk } from './makers.mjs'

const part = inSquare(0.2, 0.2, 0.4, 0.4), CELL = 5e-5, says = (f, words) => assert.throws(f, e => { assert.equal(typeof e.status, 'number', String(e.stack)); assert.match(e.message, words); return true })
/// Whether a grid has the heights of the invented land where it says it has them.
function fits(g, most = 0.6) { let n = 0; for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const v = g.data[j * g.w + i]; if (v !== v) continue; n++; const want = land(g.north - (j + 0.5) * (g.north - g.south) / g.h, g.west + (i + 0.5) * (g.east - g.west) / g.w); assert(Math.abs(v - want) < most, `${v} instead of ${want} at ${i},${j}`) } assert(n > 100); return n }

test('ESRI ASCII, CSV and every plain GeoTIFF give the same land', () => {
  const g = grid(part, CELL); fits(readHeights(Buffer.from(asc(part, CELL)), {}), 0.02); fits(readHeights(Buffer.from(csv(part, CELL)), {}), 0.8)
  for (const how of [{}, { deflate: true }, { deflate: true, predictor: 3 }, { big: true }, { tile: 64, deflate: true }, { bits: 16, kind: 2 }, { bits: 16, kind: 2, deflate: true, predictor: 2 }]) { const r = readHeights(tiff(g, how), {}); assert.equal(r.w, g.w); assert.equal(r.h, g.h); assert.equal(fits(r, how.bits === 16 ? 0.51 : 0.001), g.w * g.h, JSON.stringify(how)); assert.equal(r.form, 'GeoTIFF') }
})
test('.hgt lies where its name says, and the name is nothing but two numbers', () => {
  const n = 1201, b = Buffer.alloc(n * n * 2); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) b.writeInt16BE(i === 5 && j === 5 ? -32768 : Math.round(land(11 - j / 1200, 76 + i / 1200)), (j * n + i) * 2)
  const g = readHeights(b, { name: 'N10E076.hgt' }); fits(g, 0.51); assert(Number.isNaN(g.data[5 * n + 5])); assert.equal(readHeights(b, { west: 76, south: 10 }).west, g.west)
  for (const name of ['../../etc/N10E076.hgt', 'N10E076.hgt/../x', '<script>', '', 'N99E076.hgt']) says(() => readHeights(b, { name }), /by its name/)
})
test('a track becomes a stripe of heights, and nothing where nobody walked', () => {
  const g = readHeights(Buffer.from(gpx(walk(part, 800))), {}); const known = fits(g, 2.5); assert(known < g.w * g.h / 2); assert(g.fine >= 15); assert(stepOf(g) <= 10)
  const s = readHeights(Buffer.from('Latitude;Longitude;Height (m)\n' + walk(part, 200).map(p => p.map(v => String(v).replace('.', ',')).join(';')).join('\n')), {}); fits(s, 2.5)
})
test('wrong heights get a sentence that says what to do', () => {
  const g = grid(part, CELL), t = (over, how) => () => readHeights(tiff(g, { ...how, over }), {})
  says(t({ 259: [3, [5]] }), /packed.*QGIS/); says(t({ 34735: [3, [1, 1, 0, 2, 1024, 0, 1, 1, 3072, 0, 1, 32643]] }), /EPSG 32643.*EPSG:4326/s); says(t({ 277: [3, [3]] }), /picture with colours/); says(t({ 33550: null }), /where it lies/)
  says(() => readHeights(Buffer.from('ncols 5\nnrows 5\nxllcorner 640000\nyllcorner 1190000\ncellsize 1\n' + '1 '.repeat(25)), {}), /metres of a map/); says(() => readHeights(Buffer.from('ncols 5\nnrows 5\nxllcorner 76\nyllcorner 10\ncellsize 0.0001\n1 2 3'), {}), /too early/)
  says(() => readHeights(Buffer.from('ncols 100000\nnrows 100000\nxllcorner 76\nyllcorner 10\ncellsize 0.0001\n1'), {}), /million/); says(() => readHeights(Buffer.from('ncols 3\nnrows 3\nxllcorner 76\nyllcorner 10\ncellsize 0.01\n1 2 3 4 5 6 7 8 9'), {}), /coarser/)
  says(() => readHeights(Buffer.from('a,b,c\n1,2,3'), {}), /columns lat, lon/); says(() => readHeights(Buffer.from(gpx([]).replace('<trk>', '<wpt lat="1" lon="2"></wpt><trk>')), {}), /no points with heights/)
  says(() => readHeights(Buffer.from('lat,lon,elevation\n' + '10.77,76.74,30000\n10.7701,76.74,31000\n10.7702,76.74,32000\n10.7703,76.74,31000\n10.7704,76.74,31000'), {}), /not possible on this Earth/); says(() => readHeights(Buffer.from('lat,lon,ele\n10,76,5\n60,5,5\n11,77,5\n12,78,5'), {}), /km apart/)
})
test('a small packed file cannot fill the memory', () => {
  const g = grid(part, CELL), bomb = deflateSync(Buffer.alloc(300 << 20)), before = process.memoryUsage().arrayBuffers; assert(bomb.length < 400e3)
  assert.throws(() => readHeights(tiff(g, { deflate: true, pack: () => bomb }), {}), { code: 'ERR_BUFFER_TOO_LARGE' }); const p = drone(part, 64), at = p.indexOf('IDAT') - 4, part_ = (t, d) => { const h = Buffer.alloc(8); h.writeUInt32BE(d.length); h.write(t, 4); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([h.subarray(4), d]))); return Buffer.concat([h, d, c]) }
  assert.throws(() => readPng(Buffer.concat([p.subarray(0, at), part_('IDAT', bomb), part_('IEND', Buffer.alloc(0))])), { code: 'ERR_BUFFER_TOO_LARGE' }); assert(process.memoryUsage().arrayBuffers - before < 60 << 20)
  // Millions of parts that all point to the same bytes, or parts far larger than the picture.
  assert.throws(() => readHeights(tiff(g, { tile: 16, over: { 322: [4, [4096]], 323: [4, [4096]] } }), {})); assert.throws(() => readHeights(tiff(g, { over: { 256: [4, [3000000000]] } }), {}))
})
test('files that are broken in many ways never do anything but fail or give a grid, and quickly', () => {
  const g = grid(inSquare(0.2, 0.2, 0.25, 0.25), CELL), all = [tiff(g, { deflate: true, predictor: 3 }), tiff(g, { tile: 16 }), Buffer.from(asc(part, 2e-4)), Buffer.from(gpx(walk(part, 60))), drone(part, 40)]; let failed = 0
  for (const b of all) for (let i = 0; i < 150; i++) { const c = Buffer.from(i % 5 ? b : b.subarray(0, i * 7919 % b.length)); for (let k = 0; k < 1 + i % 4 && c.length; k++) c[(i * 7919 + k * 104729) % (i % 2 ? c.length : Math.min(c.length, 200))] = i * 31 + k * 17; const t = performance.now(); try { b === all[4] ? readPng(c) : readHeights(c, {}) } catch { failed++ } assert(performance.now() - t < 1500, `file ${all.indexOf(b)}, way ${i}`) }
  assert(failed > 200)
})
test('a picture loses what a camera wrote into it', () => {
  const p = drone(part, 32), words = Buffer.from('tEXtAuthor\0Nobody Invented'), n = Buffer.alloc(4); n.writeUInt32BE(words.length - 4); const at = p.indexOf('IDAT') - 4, b = Buffer.concat([p.subarray(0, at), n, words, Buffer.alloc(4), p.subarray(at), Buffer.from('<?php evil ?>')]), r = readPng(b); assert(r.clean.equals(p))
  // The smallest whole JPEG: 8 x 8 points of one gray, written by hand, with a place and a comment in it.
  const hex = v => Buffer.from(v.replaceAll(' ', ''), 'hex'), q = Buffer.concat([hex('ffdb0043 00'), Buffer.alloc(64, 1)]), rest = Buffer.concat([q, hex('ffc0000b 08 0008 0008 01 01 11 00'), hex('ffc40014 00 01000000000000000000000000000000 00'), hex('ffc40014 10 01000000000000000000000000000000 00'), hex('ffda0008 01 01 00 00 3f 00'), hex('3f'), hex('ffd9')]), made = Buffer.concat([hex('ffd8'), hex('ffe1 0010'), Buffer.from('Exif\0\0Nobody I'), hex('fffe 0008'), Buffer.from('Secret'), rest, Buffer.from('PK behind the end')])
  const j = readJpeg(made); assert.equal(j.w, 8); assert.equal(j.small.rgb[0], 128); assert(j.clean.equals(Buffer.concat([hex('ffd8'), rest])))
})
test('a map keeps only what is known, with numbers as in the land package', () => {
  const at = spot([2300, 2700]), h = house(at, { building: 'temple', 'building:levels': '2', height: '7 m', 'roof:shape': 'gabled', name: '<img src=x onerror=alert(1)>', owner: 'Nobody Invented', __proto__: { is: 'road' }, constructor: 'x' })
  const line = thing({ highway: 'track', width: '3.5', surface: 'gravel', bridge: 'yes' }, 'MultiLineString', [[at, [at[0] + 0.001, at[1]]], [at, [at[0], at[1] + 0.001]]]), rice = thing({ crop: 'Paddy' }, 'Polygon', [[at, [at[0], at[1] + 0.001], [at[0] + 0.001, at[1] + 0.001], [at[0] + 0.001, at[1]]]]), pond = thing({ natural: 'water', water: 'pond' }, 'Polygon', [[at, [at[0] + 1e-4, at[1]], [at[0] + 1e-4, at[1] + 1e-4], at]])
  const bow = thing({ building: 'yes' }, 'Polygon', [[at, [at[0] + 1e-4, at[1] + 1e-4], [at[0] + 1e-4, at[1]], [at[0], at[1] + 1e-4], at]]), m = readMap(Buffer.from(file(h, line, rice, pond, bow, h, house(at, {}), thing({ building: 'yes' }, 'Point', at), null, 5, thing({ building: 'yes' }, 'Polygon', [[['a', 1], [2, 3], [3, 4], [2, 1]]]))))
  assert.deepEqual(m.things.map(f => f.properties), [{ is: 'building', kind: 3, floors: 2, height: 7, roof: 1 }, { is: 'road', class: 6, width: 3.5, surface: 2, bridge: 1 }, { is: 'road', class: 6, width: 3.5, surface: 2, bridge: 1 }, { is: 'field', area: 2 }, { is: 'water', kind: 1 }]); assert.deepEqual(m.lost, { unknown: 3, form: 3, size: 0, twice: 1 }); assert(!JSON.stringify(m).includes('Nobody') && !JSON.stringify(m).includes('onerror'))
  const ring = m.things[3].geometry.coordinates[0]; assert.deepEqual(ring[0], ring.at(-1)); assert.equal(readMap(Buffer.from(file(house(at, {}))), { is: 'building' }).counts.building, 1)
  says(() => readMap(Buffer.from(file(house(at, {})))), /property "is"/); says(() => readMap(Buffer.from('<kml/>')), /GeoJSON/); says(() => readMap(Buffer.from('['.repeat(2e5))), /not a whole/); says(() => readMap(Buffer.from('{"type":"FeatureCollection","features":[' + '{},'.repeat(20001).slice(0, -1) + ']}')), /At most 20000/)
  says(() => readMap(Buffer.from(file(thing({ highway: 'x' }, 'LineString', Array.from({ length: 200001 }, (_, i) => [76 + i * 1e-7, 10]))))), /thousand corners/); says(() => readMap(Buffer.from(file(house([640000, 1190000])))), /not in degrees/); says(() => readMap(Buffer.from(file(house([76, 10]), house([77, 10])))), /km apart/)
})
test('a thing belongs to exactly the squares it touches', () => {
  const lane = readMap(Buffer.from(file(thing({ highway: 'track' }, 'LineString', [[B.west + 0.003, B.south + 0.005], [B.west + 0.003, B.south + 0.006]])))).things[0]; assert.deepEqual([...squaresOf(lane)].sort(), [`${X - 1}/${Y}`, `${X}/${Y}`]); assert.deepEqual([...squaresOf(lane, 0)], [`${X}/${Y}`])
  const one = squaresOf(house([B.west + 0.001, B.south + 0.001], { is: 'building' })); assert.deepEqual([...one], [`${X}/${Y}`]); const on = house([B.east - 6e-5, B.south + 0.004]); assert.equal(squaresOf({ ...on, properties: { is: 'building' } }).size, 1)
  const m = readMap(Buffer.from(file(thing({ highway: 'primary' }, 'LineString', [[B.west - 0.002, B.north + 0.002], [B.east + 0.002, B.south - 0.002]])))).things[0], s = squaresOf(m); for (const k of [[0, 0], [-1, -1], [1, 1]]) assert(s.has(`${X + k[0]}/${Y + k[1]}`)); assert(!s.has(`${X + 1}/${Y - 1}`) && !s.has(`${X - 1}/${Y + 1}`))
  const big = readMap(Buffer.from(file(thing({ crop: 'tea' }, 'Polygon', [[[B.west - 0.015, B.south - 0.015], [B.east + 0.015, B.south - 0.015], [B.east + 0.015, B.north + 0.015], [B.west - 0.015, B.north + 0.015]]]))), {}).things[0]; assert.equal(squaresOf(big).size, 25)
})
test('weather: columns in any order, times with a zone, only possible values', () => {
  const now = Date.UTC(2026, 11, 31, 12); assert.equal(timeOf('2026-12-31 14:30', 330), Date.UTC(2026, 11, 31, 9)); assert.equal(timeOf('2026-12-31T14:30+05:30'), Date.UTC(2026, 11, 31, 9)); assert.equal(timeOf(1767000000), 1767000000000); assert(Number.isNaN(timeOf('2026-02-31 10:00', 0))); says(() => timeOf('2026-12-31 14:30'), /time zone/)
  const r = readReadings(Buffer.from('wind (m/s);temp;time;humidity\n2,5;31,5;2026-12-31 10:00;140\n1;900;2026-12-31 11:00;60\nx;;2026-12-31 11:10;\n'), { lat: 10.77, lon: 76.74, zone: 0, now }); assert.deepEqual(r.rows, [{ time: Date.UTC(2026, 11, 31, 10), temperature: 31.5, wind: 9 }, { time: Date.UTC(2026, 11, 31, 11), humidity: 60, wind: 3.6 }]); assert.equal(r.impossible, 2)
  const j = readReadings(Buffer.from(JSON.stringify({ lat: 10.77, lon: 76.74, readings: [{ time: now / 1000, temperature: 28, __proto__: { wind: 5 } }] })), { now }); assert.deepEqual(j.rows, [{ time: now, temperature: 28 }])
  says(() => readReadings(Buffer.from('time,temperature\n2027-02-01T00:00Z,5'), { lat: 1, lon: 1, now }), /still to come/); says(() => readReadings(Buffer.from('time,temperature\n2026-02-01T00:00Z,5'), { now }), /where the station is/); says(() => readReadings(Buffer.from('time,lat,lon,temperature\n2026-02-01T00:00Z,1,1,5\n2026-02-01T00:00Z,2,2,5\n2026-02-01T01:00Z,2,2,5'), { now }), /several places/)
  assert.equal(readReadings(Buffer.from(readings(now - 36e5, 6)), { now }).rows.length, 6)
})

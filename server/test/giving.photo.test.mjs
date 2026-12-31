// What a drone wrote into its photo, where the photo lies because of it, and what a file is. All of it runs in the browser of the giver, but needs no page.
import test from 'node:test'
import assert from 'node:assert/strict'
import { across, edgesOf, kindOf, placeOf, readPhoto, round, sizeOf } from '../public/give-photo.js'

/// The start of a JPEG as a DJI drone writes it. Without `up` only the general numbers of a phone are there.
function photo({ lat, lon, up, yaw = 0, pitch = -90, lens = 24, big = false }) {
  const n16 = v => { const b = Buffer.alloc(2); big ? b.writeUInt16BE(v) : b.writeUInt16LE(v); return b }, n32 = v => { const b = Buffer.alloc(4); big ? b.writeUInt32BE(v) : b.writeUInt32LE(v); return b }, pad = b => Buffer.concat([b, Buffer.alloc(4 - b.length)])
  const entry = (tag, type, count, value) => Buffer.concat([n16(tag), n16(type), n32(count), value]), dms = v => { const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60); return Buffer.concat([d, 1, m, 1, Math.round(((a - d) * 60 - m) * 6e5), 10000].map(n32)) }
  const tiff = Buffer.concat([Buffer.from(big ? 'MM' : 'II'), n16(42), n32(8), n16(2), entry(0x8769, 4, 1, n32(38)), entry(0x8825, 4, 1, n32(56)), n32(0), n16(1), entry(0xa405, 3, 1, pad(n16(lens))), n32(0), n16(4), entry(1, 2, 2, pad(Buffer.from(lat < 0 ? 'S\0' : 'N\0'))), entry(2, 5, 3, n32(110)), entry(3, 2, 2, pad(Buffer.from(lon < 0 ? 'W\0' : 'E\0'))), entry(4, 5, 3, n32(134)), n32(0), dms(lat), dms(lon)])
  const part = b => { const h = Buffer.from([0xff, 0xe1, 0, 0]); h.writeUInt16BE(b.length + 2, 2); return Buffer.concat([h, b]) }, xmp = up === undefined ? [] : [part(Buffer.from(`http://ns.adobe.com/xap/1.0/\0<rdf:Description drone-dji:AbsoluteAltitude="+180.10" drone-dji:RelativeAltitude="+${up}" drone-dji:GimbalYawDegree="${yaw}" drone-dji:FlightYawDegree="12.0" drone-dji:GimbalPitchDegree="${pitch}"/>`))]
  return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xd8]), part(Buffer.concat([Buffer.from('Exif\0\0'), tiff])), ...xmp, Buffer.from([0xff, 0xda, 0, 2, 0xff, 0xd9])])).buffer
}
const near = (a, b, d = 1e-6) => assert(Math.abs(a - b) <= d, `${a} is not ${b}`)

test('place, height, direction and tilt of a drone are read, in both orders of bytes and on both halves of the Earth', () => {
  for (const big of [false, true]) for (const [lat, lon] of [[10.7705, 76.7405], [-33.8568, -70.6483]]) { const p = readPhoto(photo({ lat, lon, up: 100.2, yaw: -170.5, pitch: -89.9, big })); near(p.lat, lat); near(p.lon, lon); near(p.up, 100.2); near(p.turn, -170.5); near(p.tilt, 0.1, 1e-9); assert.equal(p.lens, 24) }
  const phone = readPhoto(photo({ lat: 10.5, lon: 76.2 })); near(phone.lat, 10.5); assert.equal(phone.up, undefined); assert.equal(across(phone, 4000, 3000), null); near(readPhoto(photo({ lat: 1, lon: 1, up: 50, pitch: -20 })).tilt, 70)
})
test('a file without these words, a broken one and a hostile one say nothing', () => {
  assert.deepEqual(readPhoto(new ArrayBuffer(0)), {}); assert.deepEqual(readPhoto(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]).buffer), {}); assert.equal(readPhoto(photo({ lat: 0, lon: 0 })).lat, undefined); const whole = new Uint8Array(photo({ lat: 10.7, lon: 76.7, up: 90 }))
  for (let n = 0; n < whole.length; n += 3) readPhoto(whole.slice(0, n).buffer); for (let i = 2; i < whole.length; i++) { const b = whole.slice(); b[i] ^= 0xff; const p = readPhoto(b.buffer); assert(p.lat === undefined || Math.abs(p.lat) <= 85); assert(p.up === undefined || p.up < 10e3) }
})
test('from the height and the lens comes the size on the ground, and from it the four edges', () => {
  const wide = across({ up: 100, lens: 24 }, 4000, 3000); near(wide, 144.23, 0.01); const flat = edgesOf({ lat: 10.77, lon: 76.74, wide, turn: 0 }, 4000, 3000); near((flat.north - flat.south) * 111320, wide * 0.75, 1e-6); near((flat.east - flat.west) * 111320 * Math.cos(10.77 * Math.PI / 180), wide, 1e-6)
  const side = edgesOf({ lat: 10.77, lon: 76.74, wide, turn: 90 }, 4000, 3000); near(side.metres[0], wide * 0.75, 1e-9); near(side.metres[1], wide, 1e-9); const back = placeOf(flat); near(back.lat, 10.77, 1e-9); near(back.wide, wide, 1e-6); assert.equal(round(-190), 170); assert.equal(round(360), 0)
  const [w, h] = sizeOf({ lat: 10.77, lon: 76.74, wide, turn: 0 }, 4000, 3000); assert.deepEqual([w, h], [481, 361]); const [large] = sizeOf({ lat: 10.77, lon: 76.74, wide: 5000, turn: 0 }, 8000, 6000); assert.equal(large, 2200)
})
test('a file is known by its name and its first words, and what does not work says what to do', () => {
  const is = (name, start, type) => kindOf(name, start, type).kind; assert.equal(is('DJI_0001.JPG', '', 'image/jpeg'), 'picture'); assert.equal(is('morning.gpx'), 'height'); assert.equal(is('dem.tif', 'II*\0', 'image/tiff'), 'height'); assert.equal(is('a.csv', '\ufeffLat,Lon,Elevation\n1,2,3'), 'height'); assert.equal(is('a.csv', 'time;temperature;rain'), 'weather')
  assert.equal(is('houses.json', '{"type": "FeatureCollection", "features": []}'), 'map'); assert.equal(is('station.json', '{"lat":10,"readings":[]}'), 'weather'); assert.equal(is('dem.txt', 'ncols 5\nnrows 5'), 'height'); assert.equal(is('bike.GLB'), 'model')
  for (const [name, why] of [['film.MP4', /Videos do not work yet/], ['IMG_1.HEIC', /Save it as JPG/], ['a.zip', /Unpack/], ['a.kml', /GeoJSON/], ['house.obj', /only work as GLB/], ['scan.laz', /Clouds of points/], ['a.exe', /does not work/]]) assert.match(kindOf(name).say, why)
})

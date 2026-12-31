// What a drone wrote into its photo, and where on the ground the photo lies because of it. No page is needed here, so all of it can be tested alone. Nothing of this leaves the browser except the four edges.
const RAD = Math.PI / 180, DEGREE = 111320  // Metres in one degree of latitude, as on the server.

/// {lat, lon, up, turn, tilt, lens}: what is not in the file is missing. `up` is metres over the start of the drone, `turn` degrees clockwise from north, `tilt` degrees away from straight down, `lens` millimetres as on a 35 mm camera.
export function readPhoto(buffer) {
  const d = new DataView(buffer), out = {}, put = (k, v) => { if (Number.isFinite(v) && out[k] === undefined) out[k] = v }
  if (d.byteLength < 4 || d.getUint16(0) !== 0xffd8) return out
  const words = (at, n) => { let s = ''; for (let i = at; i < Math.min(at + n, d.byteLength); i++) s += String.fromCharCode(d.getUint8(i)); return s }, found = []
  for (let at = 2; at + 4 <= d.byteLength && d.getUint8(at) === 0xff;) {
    const mark = d.getUint8(at + 1); if (mark === 0xff) { at++; continue } if (mark === 0xda || mark === 0xd9) break
    const n = d.getUint16(at + 2), end = Math.min(at + 2 + n, d.byteLength); if (n < 2) break
    if (mark === 0xe1 && n > 30) { if (words(at + 4, 4) === 'Exif') found.push(['exif', at + 10, end]); else if (words(at + 4, 28) === 'http://ns.adobe.com/xap/1.0/') found.push(['xmp', at + 33, end]) } at += 2 + n
  }
  // The words of the drone itself come first: they say more than the general ones. A broken part says nothing, and the others still count.
  for (const [, from, end] of found.filter(f => f[0] === 'xmp')) {
    const t = words(from, end - from), of = name => { const m = new RegExp(`[\\w-]+:${name}(?:\\s*=\\s*["']|>)\\s*([+-]?\\d+(?:\\.\\d+)?)`).exec(t); return m ? +m[1] : NaN }
    put('up', of('RelativeAltitude')); put('turn', of('GimbalYawDegree')); put('turn', of('FlightYawDegree')); put('tilt', Math.abs(90 + of('GimbalPitchDegree')))
  }
  for (const [, from, end] of found.filter(f => f[0] === 'exif')) try { readExif(d, from, end, put) } catch { /* see above */ }
  if (!(Math.abs(out.lat) <= 85 && Math.abs(out.lon) <= 180) || !out.lat && !out.lon) { delete out.lat; delete out.lon }
  if (!(out.up > 1 && out.up < 10e3)) delete out.up; if (!(out.lens > 1 && out.lens < 2000)) delete out.lens
  if (out.turn !== undefined) out.turn = round(out.turn); return out
}
/// The lists of numbers of EXIF: a small TIFF inside of the JPEG.
function readExif(d, base, end, put) {
  const little = d.getUint16(base) === 0x4949, u16 = o => d.getUint16(base + o, little), u32 = o => d.getUint32(base + o, little)
  const list = at => { const tags = new Map(), n = u16(at); for (let i = 0; i < n && base + at + 14 + i * 12 <= end; i++) { const o = at + 2 + i * 12; tags.set(u16(o), { type: u16(o + 2), count: u32(o + 4), at: o + 8 }) } return tags }
  const parts = t => { if (!t || t.type !== 5 && t.type !== 10 || t.count > 8) return []; const o = u32(t.at); return Array.from({ length: t.count }, (_, i) => u32(o + i * 8) / u32(o + i * 8 + 4)) }, sign = t => t ? String.fromCharCode(d.getUint8(base + t.at)) : ''
  const first = list(u32(4)), photo = first.get(0x8769) && list(u32(first.get(0x8769).at)), gps = first.get(0x8825) && list(u32(first.get(0x8825).at))
  if (photo?.get(0xa405)) put('lens', photo.get(0xa405).type === 3 ? u16(photo.get(0xa405).at) : u32(photo.get(0xa405).at))
  if (gps) { const degrees = ([a, m = 0, s = 0]) => a + m / 60 + s / 3600; put('lat', degrees(parts(gps.get(2))) * (sign(gps.get(1)) === 'S' ? -1 : 1)); put('lon', degrees(parts(gps.get(4))) * (sign(gps.get(3)) === 'W' ? -1 : 1)); put('turn', parts(gps.get(17))[0]) }
}
/// Degrees from -180 to 180.
export const round = a => { const v = ((a + 180) % 360 + 360) % 360 - 180; return v === -180 ? 180 : v }

/// How many metres of ground a photo shows from its left to its right edge. A 35 mm picture is 43.27 mm from corner to corner, and that is how the makers of drones count.
export const across = ({ up, lens }, w, h) => up && lens ? up * 43.27 / lens * w / Math.hypot(w, h) : null

/// The four edges in degrees around a picture of w x h points that is `wide` metres wide, turned clockwise, with its middle at a place.
export function edgesOf({ lat, lon, wide, turn }, w, h) {
  const high = wide * h / w, c = Math.abs(Math.cos(turn * RAD)), s = Math.abs(Math.sin(turn * RAD)), x = (wide * c + high * s) / 2, y = (wide * s + high * c) / 2, dy = y / DEGREE, dx = x / DEGREE / Math.cos(lat * RAD)
  return { west: lon - dx, south: lat - dy, east: lon + dx, north: lat + dy, metres: [x * 2, y * 2] }
}
/// The other way round: where a picture lies whose four edges are known.
export const placeOf = ({ west, south, east, north }) => { const lat = (south + north) / 2; return { lat, lon: (west + east) / 2, wide: (east - west) * DEGREE * Math.cos(lat * RAD), turn: 0 } }

/// Points of the picture that is sent. The land shows one point for about 1.2 m, so more than 0.3 m is not needed, and a photo of 20 MB becomes a small one.
export function sizeOf(at, w, h, most = 2200) { const [x, y] = edgesOf(at, w, h).metres, one = Math.max(at.wide / w, Math.max(x, y) / most, 0.3); return [Math.max(8, Math.round(x / one)), Math.max(8, Math.round(y / one))] }

/// What a file is, by its name and its first words: a kind of gift, or a sentence that says why it cannot be one.
export function kindOf(name, start = '', type = '') {
  const end = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '', line = start.replace(/^\ufeff/, '').trimStart(), names = line.split(/\r?\n/, 1)[0].toLowerCase().split(/[,;\t]/).map(s => s.trim().replace(/^"|"$/g, ''))
  if (type.startsWith('video/') || /^(mp4|mov|avi|mkv|webm|m4v)$/.test(end)) return { say: 'Videos do not work yet. Stop the video where the camera looks straight down, save that picture, and drop it here.' }
  if (/^(heic|heif)$/.test(end)) return { say: 'This photo is in the form of an iPhone (HEIC), which cannot be read here. Save it as JPG and drop it again.' }
  if (/^(zip|kmz|rar|7z|gz)$/.test(end)) return { say: 'This is a packed file. Unpack it first, then drop the file that is in it.' }
  if (/^(kml|shp|dxf|dwg|gpkg)$/.test(end)) return { say: 'Maps only work as GeoJSON. Open the file in QGIS or on geojson.io, save it as GeoJSON, and drop that.' }
  if (end === 'glb') return { kind: 'model' }
  if (/^(obj|gltf|usdz|ply|fbx|stl|blend)$/.test(end)) return { say: '3D files only work as GLB. Most programs and scanning apps can save that: look for "Export" and "GLB".' }
  if (/^(las|laz)$/.test(end)) return { say: 'Clouds of points do not work. If your program can save heights as GeoTIFF or CSV, drop that file.' }
  if (type.startsWith('image/') && !/tiff?$/.test(type) || /^(jpe?g|png|webp)$/.test(end)) return { kind: 'picture' }
  if (/^(gpx|asc|hgt|tiff?)$/.test(end) || /<gpx[\s>]/i.test(line) || /^ncols\s/i.test(line)) return { kind: 'height' }
  if (end === 'geojson' || /"type"\s*:\s*"Feature/.test(line)) return { kind: 'map' }
  if (/^[[{]/.test(line)) return { kind: 'weather' }
  if (names.some(n => /^(ele|elevation|height|alt|altitude|z|elevation_m|height_m)$/.test(n))) return { kind: 'height' }
  if (names.some(n => /^(time|date|datetime|timestamp|date_time)$/.test(n))) return { kind: 'weather' }
  return { say: 'This kind of file does not work here. Look at the list below for what does.' }
}

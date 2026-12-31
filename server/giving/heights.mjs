// Reads files of heights. All of them become one grid: outer edges in degrees, w x h numbers from the north-west, NaN where nothing is known.
import { CELLS, POINTS, SIDE, clamp, no } from './limits.mjs'
import { readTiff } from './tiff.mjs'
import { columns, pick, text } from './texts.mjs'

export const METRE = 1 / 111320  // degrees of latitude
const wide = lat => METRE / Math.max(0.05, Math.cos(lat * Math.PI / 180))
/// Metres between two neighbours of a grid.
export const stepOf = g => Math.max((g.north - g.south) / g.h / METRE, (g.east - g.west) / g.w / wide((g.north + g.south) / 2))

export function readHeights(b, what) {
  const start = b.toString('latin1', 0, 400)
  let g, form, fine
  if (/^(II\*\0|MM\0\*|II\+\0|MM\0\+)/.test(start)) [g, form] = [readTiff(b), 'GeoTIFF']
  else if (/^\s*ncols\s/i.test(start)) [g, form] = [readAsc(b), 'ESRI ASCII']
  else if (b.length === 1201 ** 2 * 2 || b.length === 3601 ** 2 * 2) [g, form] = [readHgt(b, what), 'HGT']
  else if (/<gpx[\s>]/i.test(b.toString('latin1', 0, 4000))) { [g, form] = [gridOf(readGpx(b)), 'GPX']; fine = Math.max(15, stepOf(g)) }  // A receiver is some metres wrong, however close its points lie.
  else if (/^\s*[<{[]/.test(start)) throw no('These are no heights that can be read here. Give .asc, .hgt, .tif in degrees, a GPX track, or a CSV with the columns lat, lon and elevation.')
  else [g, form] = [gridOf(readPoints(b)), 'CSV']
  const { west, south, east, north } = g
  if (![west, south, east, north].every(Number.isFinite)) throw Error('no place')
  if (Math.abs(west) > 181 || Math.abs(east) > 181 || Math.abs(south) > 91 || Math.abs(north) > 91) throw no('The numbers for the place look like metres of a map, not like degrees. Save the file again in degrees (EPSG:4326).')
  if (!(east > west && north > south) || west < -180 || east > 180.01 || south < -85 || north > 85) throw no('The place of this file is not possible. West must be left of east, south below north, and the poles are not in the game.')
  const step = stepOf(g); if (step > 100) throw no(`There are ${Math.round(step)} metres between two heights. That is coarser than what we have (30 metres), so it would not help.`)
  if ((north - south) / METRE > SIDE.height * 1000) throw no(`The file covers too much land. At most ${SIDE.height} km from north to south are possible. Cut it into parts.`)
  let known = 0, wrong = 0
  for (let i = 0; i < g.data.length; i++) { const v = g.data[i]; if (v === v) if (v >= -430 && v <= 8900) known++; else { g.data[i] = NaN; if (v > -9000 && v < 32000) wrong++ } }
  if (known < 4) throw no(wrong ? 'The heights are not possible on this Earth. They must be metres over the sea.' : 'There are no heights in this file.')
  return { ...g, form, fine: fine ?? step, known, wrong }
}

/// The text form of ESRI: some lines with names, then the numbers from the north-west.
function readAsc(b) {
  let at = 0; const space = c => c === 32 || c === 10 || c === 13 || c === 9, word = () => { while (at < b.length && space(b[at])) at++; const s = at; while (at < b.length && !space(b[at])) at++; if (at - s > 60) throw Error('a word is too long'); return b.toString('latin1', s, at) }
  const head = {}; for (let i = 0; i < 8; i++) { const back = at, k = word(); if (!/^[a-z_]+$/i.test(k) || /^nan$/i.test(k)) { at = back; break } head[k.toLowerCase()] = +word() }
  const { ncols: w, nrows: h } = head, dx = head.dx ?? head.cellsize, dy = head.dy ?? head.cellsize
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 2 || h < 2 || !(dx > 0 && dy > 0)) throw no('The first lines of the .asc file must say ncols, nrows, xllcorner, yllcorner and cellsize.')
  if (w * h > CELLS) throw no(`The file has ${w} x ${h} points. At most ${CELLS / 1e6} million are possible. Cut it into parts.`)
  const west = head.xllcorner ?? head.xllcenter - dx / 2, south = head.yllcorner ?? head.yllcenter - dy / 2, none = head.nodata_value ?? -9999, data = new Float32Array(w * h)
  for (let i = 0; i < data.length; i++) { const t = word(); if (!t) throw no(`The file ends too early: ${w * h} heights are promised, ${i} are there.`); const v = +t; data[i] = v === none ? NaN : v }
  if (word()) throw no('The file has more heights than its first lines say.')
  return { west, south, east: west + w * dx, north: south + h * dy, w, h, data }
}

/// The form of the space shuttle's heights: one degree, whole metres. Only its name says where it lies, so the name is read as two numbers and used for nothing else.
function readHgt(b, { name = '', west, south }) {
  const m = /^([NS])(\d{2})([EW])(\d{3})\.hgt$/i.exec(name); let lat = south, lon = west
  if (m) { lat = (/n/i.test(m[1]) ? 1 : -1) * m[2]; lon = (/e/i.test(m[3]) ? 1 : -1) * m[4] }
  if (!Number.isInteger(lat) || !Number.isInteger(lon) || Math.abs(lat) > 84 || lon < -180 || lon > 179) throw no('A .hgt file only says by its name where it lies, for example N10E076.hgt. Give it such a name, or type its west and south edge as whole degrees.')
  const n = b.length > 6e6 ? 3601 : 1201, half = 0.5 / (n - 1), data = new Float32Array(n * n); for (let i = 0; i < data.length; i++) { const v = b.readInt16BE(i * 2); data[i] = v === -32768 ? NaN : v }
  return { west: lon - half, south: lat - half, east: lon + 1 + half, north: lat + 1 + half, w: n, h: n, data }
}

/// Points [lat, lon, height, ...] of a CSV. Three columns are needed, whatever their order.
function readPoints(b) {
  const { find, rows } = columns(b), la = find('lat', 'latitude', 'y'), lo = find('lon', 'lng', 'long', 'longitude', 'x'), el = find('elevation', 'ele', 'height', 'alt', 'altitude', 'z', 'elevation_m', 'height_m')
  if (la < 0 || lo < 0 || el < 0) throw no('The first line must name the columns lat, lon and elevation, for example: lat,lon,elevation')
  const out = []; for (const r of rows()) { const p = [pick(r[la]), pick(r[lo]), pick(r[el])]; if (!p.every(Number.isFinite)) continue; out.push(p); if (out.length > POINTS) throw no(`At most ${POINTS / 1000} thousand points are possible. Cut the file into parts, or save it as a grid (.asc).`) }
  return out
}

/// Only place and height are taken out of a track: no times, no names, no words about the device. It is not read as XML, so nothing in it can be unfolded or fetched.
function readGpx(b) {
  const t = text(b), out = [], tag = /<(?:trkpt|rtept|wpt)\s([^<>]{1,300})>/g; let m
  while ((m = tag.exec(t))) { const lat = /\blat\s*=\s*["']([-\d.eE+]{1,30})["']/.exec(m[1]), lon = /\blon\s*=\s*["']([-\d.eE+]{1,30})["']/.exec(m[1]); if (!lat || !lon) continue
    const inside = t.slice(tag.lastIndex, tag.lastIndex + 1500), end = inside.search(/<\/?(?:trkpt|rtept|wpt)\b/), e = /<ele>\s*([-\d.eE+]{1,30})\s*<\/ele>/.exec(end < 0 ? inside : inside.slice(0, end)); if (!e) continue
    const p = [+lat[1], +lon[1], +e[1]]; if (p.every(Number.isFinite)) out.push(p); if (out.length > POINTS) throw no(`At most ${POINTS / 1000} thousand points are possible. Cut the track into parts.`) }
  if (!out.length) throw no('There are no points with heights (<ele>) in this GPX file. Record the track with heights switched on.')
  return out
}

/// Points become a grid as fine as the points lie close, with nothing where no point is near.
export function gridOf(points) {
  if (points.length < 4) throw no('At least four points with lat, lon and height are needed.')
  let s = 90, n = -90, w = 180, e = -180; for (const [la, lo] of points) { if (Math.abs(la) > 90 || Math.abs(lo) > 180) throw no('A place is not in degrees. "lat" must be from -90 to 90 and "lon" from -180 to 180.'); s = Math.min(s, la); n = Math.max(n, la); w = Math.min(w, lo); e = Math.max(e, lo) }
  const mx = wide((s + n) / 2), my = METRE, W = (e - w) / mx, H = (n - s) / my, km = SIDE.height / 2; if (Math.max(W, H) > km * 1000) throw no(`These points lie more than ${km} km apart. Give each region by itself.`)
  // The usual way from a point to the nearest other one. Sorted by latitude, few have to be looked at.
  const sorted = Float64Array.from(points.keys()).sort((a, b) => points[a][0] - points[b][0]), near = [], jump = Math.max(1, points.length >> 9)
  for (let i = 0; i < sorted.length; i += jump) { const [la, lo] = points[sorted[i]]; let best = Infinity
    for (const dir of [-1, 1]) for (let j = i + dir, k = 0; j >= 0 && j < sorted.length && k < 1500; j += dir, k++) { const q = points[sorted[j]], dy = (q[0] - la) / my; if (Math.abs(dy) >= best) break; const d = Math.hypot(dy, (q[1] - lo) / mx); if (d > 0.3) best = Math.min(best, d) }
    if (best < Infinity) near.push(best) }
  near.sort((a, b) => a - b); const usual = near[near.length >> 1] ?? 10
  let step = Math.max(clamp(usual, 4, 60), Math.sqrt(W * H / 2e6)); const reach = Math.max(1.5 * step, 10)
  if (usual > 100) throw no(`The points lie about ${Math.round(usual)} metres apart. That is coarser than what we have (30 metres), so it would not help.`)
  if (step > 60) throw no('The points are too few for so much land. Give each region by itself.')
  const west = w - reach * mx, north = n + reach * my, gw = Math.ceil((W + 2 * reach) / step), gh = Math.ceil((H + 2 * reach) / step), sum = new Float32Array(gw * gh), all = new Float32Array(gw * gh), r = Math.ceil(reach / step)
  for (const [la, lo, v] of points) { const px = (lo - west) / mx / step - 0.5, py = (north - la) / my / step - 0.5
    for (let y = Math.max(0, Math.round(py) - r); y <= Math.min(gh - 1, Math.round(py) + r); y++) for (let x = Math.max(0, Math.round(px) - r); x <= Math.min(gw - 1, Math.round(px) + r); x++) { const d = Math.hypot(x - px, y - py) * step; if (d > reach) continue; const g = 1 / (1 + (d / step) ** 2 * 4) * (1 - d / reach + 0.01); sum[y * gw + x] += v * g; all[y * gw + x] += g } }
  const data = new Float32Array(gw * gh); for (let i = 0; i < data.length; i++) data[i] = all[i] > 0 ? sum[i] / all[i] : NaN
  return { west, north, east: west + gw * step * mx, south: north - gh * step * my, w: gw, h: gh, data }
}

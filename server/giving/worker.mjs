// Reads and checks one gift in a thread of its own, with a limit in memory and time. A file that breaks a reader, or never ends, breaks only this thread. It knows no settings of the server, and gets public data only by asking.
import { parentPort, workerData } from 'node:worker_threads'
import { bake, block, square } from '../baker.mjs'
import { checkHeights, checkMap, checkPicture, checkWeather } from './checks.mjs'
import { readHeights, METRE } from './heights.mjs'
import { openKnown } from './known.mjs'
import { SIDE, no } from './limits.mjs'
import { readJpeg } from './jpeg.mjs'
import { readMap } from './maps.mjs'
import { readPng } from './png.mjs'
import { readReadings } from './readings.mjs'

const { kind, what, now, bytes } = workerData, b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), waiting = new Map(); let n = 0
parentPort.on('message', ({ answer, bytes, lost }) => { const [ok, bad] = waiting.get(answer); waiting.delete(answer); lost ? bad(Error('no answer')) : ok(bytes) })
const ask = q => new Promise((ok, bad) => { waiting.set(++n, [ok, bad]); parentPort.postMessage({ ask: n, ...q }) }), known = openKnown(ask)

/// Words of others who keep all their rights. Only the start and the end are looked at, where programs write where something comes from.
function foreign() {
  const t = b.toString('latin1', 0, 8192) + b.toString('latin1', Math.max(0, b.length - 2048)); if (/google ?(earth|maps|satellite|my ?maps)|maps\.google|googleapis/i.test(t)) throw no('This file says that it comes from Google Maps or Google Earth. Data of Google may not be given, not even drawn from its pictures.')
  const m = /bing ?maps|maxar|digitalglobe|mapbox|esri world imagery|here maps/i.exec(t); return m ? `The file names "${m[0]}" as where it comes from. Such companies keep their rights, so it may probably not be given.` : null
}

function picture() {
  const box = { west: what.west, south: what.south, east: what.east, north: what.north }, { west, south, east, north } = box; if (![west, south, east, north].every(Number.isFinite)) throw no('Say where the picture lies: west, south, east and north in degrees.')
  if (Math.abs(west) > 180 || Math.abs(east) > 180 || Math.abs(south) > 85 || Math.abs(north) > 85 || !(west < east && south < north)) throw no('These edges are not possible. West must be smaller than east, and south smaller than north, all in degrees.')
  if (Math.max(north - south, (east - west) * Math.cos(north * Math.PI / 180)) / METRE > SIDE.picture * 1000) throw no(`The picture covers too much land. At most ${SIDE.picture} km a side are possible. Cut it into parts.`)
  if (b[0] === 0xff && b[1] === 0xd8) return [{ ...readJpeg(b), form: 'jpg' }, box]
  if (b.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n') throw no('Pictures can only be PNG or JPEG here.')
  // A smaller copy for the checks: every point of it is the mean of some of the real ones.
  const p = readPng(b), k = Math.max(1, Math.ceil(Math.max(p.w, p.h) / 512)), w = Math.ceil(p.w / k), h = Math.ceil(p.h / k), sum = new Float32Array(w * h * 3), seen = new Float32Array(w * h), all = new Float32Array(w * h); let clear = false
  p.row((y, l) => { const o = Math.floor(y / k) * w; for (let x = 0; x < p.w; x++) { const i = o + Math.floor(x / k); all[i]++; if (l[x * 4 + 3] < 128) { clear = true; continue } seen[i]++; sum[i * 3] += l[x * 4]; sum[i * 3 + 1] += l[x * 4 + 1]; sum[i * 3 + 2] += l[x * 4 + 2] } })
  const rgb = new Uint8Array(w * h * 3), alpha = clear ? new Uint8Array(w * h) : undefined; for (let i = 0; i < all.length; i++) { if (alpha) alpha[i] = seen[i] / all[i] * 255; for (let c = 0; c < 3; c++) rgb[i * 3 + c] = sum[i * 3 + c] / (seen[i] || 1) }
  return [{ w: p.w, h: p.h, clean: p.clean, form: 'png', small: { w, h, rgb, alpha } }, box]
}

try {
  if (b.length < 8) throw no('The file is empty.'); if (b[0] === 0x50 && b[1] === 0x4b && b[2] < 9) throw no('This is a packed file (zip). Unpack it and give the file that is in it.'); if (b[0] === 0x1f && b[1] === 0x8b) throw no('This is a packed file (gz). Unpack it first.')
  const how = { ...what, now, foreign: foreign() }; let g, check
  try {
    if (kind === 'height') { g = readHeights(b, what); check = () => checkHeights(g, known, how) }
    else if (kind === 'picture') { const [p, box] = picture(); g = box; check = () => checkPicture(p, box, known, how) }
    else if (kind === 'map') { g = readMap(b, what); check = () => checkMap(g, known, how) }
    else { g = readReadings(b, how); check = () => checkWeather(g, known, how) }
  } catch (e) { if (e.status) throw e; throw no('This file is broken or not whole, so it cannot be read.') }
  const { say, trial, ...r } = await check()
  // The baker tries it once, so that a gift which it cannot read never gets into the world.
  if (trial) { const s = r.squares.reduce((a, c) => c.share > a.share ? c : a), tile = await ask({ layer: 'height', z: 15, x: s.x, y: s.y }).catch(() => null), mine = await trial(s.x, s.y); if (tile && mine) try { bake([square(15, s.x, s.y, 1), block('H11 ', Buffer.from(tile)), mine]) } catch { throw no('The land could not be made with this file. Please save it again with another program and try once more.') } }
  parentPort.postMessage({ done: { ...r, trust: Math.round(Math.min(0.98, r.trust) * 100) / 100, west: g.west, south: g.south, east: g.east, north: g.north } })
} catch (e) { parentPort.postMessage(e.status ? { bad: e.message, status: e.status } : { broken: String(e.stack) }) }
parentPort.unref()

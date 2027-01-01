// The real ECMWF. The picture is kept in store/, so it is fetched at most every third hour.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'
import { openClouds } from '../clouds.mjs'
test('the clouds of now: the Sahara is open, the seas around the South Pole are not', async () => {
  const b = await openClouds({ root: fileURLToPath(new URL('../../store', import.meta.url)) }).ways[0][2](null, new URLSearchParams()), w = b.readUInt32BE(16), h = b.readUInt32BE(20); assert.deepEqual([w, h], [1440, 721])
  const rows = inflateSync(b.subarray(41, 41 + b.readUInt32BE(33))), grey = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) grey[y * w + x] = rows[y * (w + 1) + 1 + x] + (y ? grey[(y - 1) * w + x] : 0)
  const mean = (south, north, west, east) => { let sum = 0, n = 0; for (let y = (90 - north) * 4; y < (90 - south) * 4; y++) for (let x = (west + 180) * 4; x < (east + 180) * 4; x++) { sum += grey[y * w + x]; n++ } return sum / n }, sand = mean(18, 28, 0, 30), sea = mean(-62, -50, -180, 180), all = mean(-60, 60, -180, 180)
  console.log('Sahara', sand.toFixed(0), 'southern seas', sea.toFixed(0), 'all', all.toFixed(0)); assert(sea > 120 && sea > sand + 30); assert(all > 70 && all < 190)
})

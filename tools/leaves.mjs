// The server has no canvas, so it cannot draw the leaves. This takes the picture of the leaves out of the browser, half as large, for the pictures that an AI gets to see. Run it after a change in src/plants/leaves.ts: node tools/leaves.mjs
// It also says the mean colour of each kind of leaf: that is MEAN in src/plants/recipe.ts.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { writePng } from '../server/giving/png.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), vite = await createServer({ root, server: { port: 5187, strictPort: true }, cacheDir: 'node_modules/.vite-leaves', logLevel: 'error' }); await vite.listen()
const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage()
try {
  await page.goto('http://localhost:5187/trial/plants.html#sheet&leaves'); const { text, cells } = await page.evaluate(async () => { const [{ leafBytes }, { CELL }] = await Promise.all([import('/src/plants/leaves.ts'), import('/src/plants/shapes.ts')]), b = leafBytes(); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return { text: btoa(t), cells: CELL } })
  const big = Buffer.from(text, 'base64'), N = Math.sqrt(big.length / 4), n = N / 2, small = new Uint8Array(n * n * 4), light = v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), dark = v => Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const sum = [0, 0, 0, 0]; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const a = ((y * 2 + j) * N + x * 2 + i) * 4; for (let q = 0; q < 3; q++) sum[q] += light(big[a + q]); sum[3] += big[a + 3] } const o = (y * n + x) * 4; for (let q = 0; q < 3; q++) small[o + q] = dark(sum[q] / 4); small[o + 3] = sum[3] / 4 }
  const png = writePng(n, n, small); writeFileSync(new URL('../server/commons/leaves.png', import.meta.url), png)
  for (const [k, [x, y, w, h]] of Object.entries(cells)) { const sum = [0, 0, 0]; let c = 0; for (let j = Math.round(y * N); j < (y + h) * N; j++) for (let i = Math.round(x * N); i < (x + w) * N; i++) { const a = (j * N + i) * 4; if (big[a + 3] > 108) { c++; for (let q = 0; q < 3; q++) sum[q] += light(big[a + q]) } } console.log(`${k}: [${sum.map(v => (v / c).toFixed(3)).join(', ')}],`) }
  console.log(`${png.length} bytes`)
} finally { await browser.close(); await vite.close() }

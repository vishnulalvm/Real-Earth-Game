// Paints the clouds of the Earth once, with the very shader of the page, and keeps them as one picture: phones and weak computers take it, for painting would cost them many seconds. Needs Chrome on this computer.
// node tools/earth-clouds.mjs [points along a side of the cube] [quality 0..1]      Only needed again when src/earth/clouds.ts changes.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { chromium } from '@playwright/test'

const size = +(process.argv[2] ?? 640), quality = +(process.argv[3] ?? 0.6), root = fileURLToPath(new URL('..', import.meta.url)), out = process.env.OUT ?? fileURLToPath(new URL('../public/earth/clouds.webp', import.meta.url))
const vite = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, host: '127.0.0.1' }, appType: 'custom', plugins: [{ name: 'empty page', configureServer: (s) => { s.middlewares.use('/empty', (_, res) => res.setHeader('Content-Type', 'text/html').end('<!doctype html><title>clouds</title><script type="module" src="/@id/__x00__clouds"></script>')) }, resolveId: (id) => id === '\0clouds' ? id : undefined, load: (id) => id === '\0clouds' ? "import * as THREE from 'three'; import { createClouds } from '/src/earth/clouds.ts'; window.bake = { THREE, createClouds }" : undefined }] })
await vite.listen(); let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] }); const page = await browser.newPage(); page.on('pageerror', (e) => console.error(e.message))
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/empty`); await page.waitForFunction(() => 'bake' in window)
  const text = await page.evaluate(async ({ size, quality }) => {
    const { THREE, createClouds } = window.bake, fine = size * 2, renderer = new THREE.WebGLRenderer(), clouds = createClouds(fine), sheet = Object.assign(document.createElement('canvas'), { width: size, height: size * 6 }), pen = sheet.getContext('2d')
    await new Promise((done) => { const go = () => (clouds.paint(renderer) ? done() : requestAnimationFrame(go)); go() })
    // Painted twice as fine, so that each point is the mean of four. The rows stay as the graphics card has them: the first one is at the lower edge.
    const gl = renderer.getContext(), frame = gl.createFramebuffer(), cube = renderer.properties.get(clouds.texture).__webglTexture, raw = new Uint8Array(fine * fine * 4)
    for (let face = 0; face < 6; face++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, cube, 0); gl.readPixels(0, 0, fine, fine, gl.RGBA, gl.UNSIGNED_BYTE, raw)
      const image = pen.createImageData(size, size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const a = (y * 2 * fine + x * 2) * 4, v = (raw[a] + raw[a + 4] + raw[a + fine * 4] + raw[a + fine * 4 + 4] + 2) >> 2; image.data.set([v, v, v, 255], (y * size + x) * 4) } pen.putImageData(image, 0, face * size)
    }
    const bytes = new Uint8Array(await (await new Promise((f) => sheet.toBlob(f, 'image/webp', quality))).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s)
  }, { size, quality })
  const bytes = Buffer.from(text, 'base64'); writeFileSync(out, bytes); console.log(`${out}: 6 faces of ${size} x ${size}, ${Math.round(bytes.length / 1024)} KB`)
} finally { await browser?.close(); await vite.close() }

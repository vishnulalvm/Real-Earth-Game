/**
 * What a phone may cost: bytes on the way, draw calls and triangles, and that it goes on when the graphics card gives up. The limits are a little over what was measured: 0.9 MB until the Earth is there, 5.4 MB more
 * until one stands at the first place, 114 draw calls and 0.82 million triangles. Whoever goes over one of them makes the game slow on an ordinary phone.
 */
import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test, type Page } from '@playwright/test'
import { ready, skipped } from './page.help'

interface Sizes { where: string; step: number; dots: number; level: number; pace: number }
type Win = typeof window & { page: { visit: () => { here: () => { lat: number; lon: number } } | null; fly: (p: { lat: number; lon: number }) => void; sizes: () => Sizes; ui: { get: () => { mode: string } } }; numbers: () => Record<string, number> }
const PLACE = { lat: 10.7745, lon: 76.6545 }, MB = 1048576
const here = (page: Page) => page.evaluate(() => (window as Win).page.visit()!.here()), sizes = (page: Page) => page.evaluate(() => (window as Win).page.sizes()), numbers = (page: Page) => page.evaluate(() => (window as Win).numbers())
const ground = (page: Page) => page.waitForFunction(() => { const p = (window as Win).page; return p?.ui.get().mode === 'ground' && !!p.visit() }, null, { timeout: 60_000 })
const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lat - b.lat) * 111_000, (a.lon - b.lon) * 111_000 * Math.cos((a.lat * Math.PI) / 180))

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 })
test.setTimeout(150_000)

test('a phone stands on the road after few bytes, and draws little', async ({ page, baseURL }) => {
  // Workers ask for most of it, so the bytes are counted on the way between the page and the server.
  let bytes = 0; const to = new URL(baseURL!), pipe = createServer((q, a) => { const up = request({ host: to.hostname, port: to.port, path: q.url, method: q.method, headers: q.headers }, (r) => { a.writeHead(r.statusCode!, r.headers); r.on('data', (c: Buffer) => { bytes += c.length }); r.pipe(a) }); up.on('error', () => a.destroy()); q.pipe(up) })
  await new Promise<void>((f) => pipe.listen(0, '127.0.0.1', f))
  try {
    await page.goto(`http://localhost:${(pipe.address() as AddressInfo).port}/`); await ready(page); await page.waitForTimeout(1500); const earth = bytes; expect(earth / MB, 'MB until the Earth is there').toBeLessThan(1.2)
    expect((await numbers(page)).calls).toBeLessThan(12); await page.evaluate((p) => { void (window as Win).page.fly(p) }, PLACE); await skipped(page); await page.waitForTimeout(6000); expect((bytes - earth) / MB, 'MB more until one can walk').toBeLessThan(7.5)
    // It begins with 30 steady pictures, not with 60, and with fewer points than the screen has.
    const s = await sizes(page); expect(s.where).toBe('ground'); expect(s.dots).toBeLessThan(1.1); let most = { calls: 0, triangles: 0 }
    for (let i = 0; i < 20; i++) { const n = await numbers(page); most = { calls: Math.max(most.calls, n.calls), triangles: Math.max(most.triangles, n.triangles) }; await page.waitForTimeout(150) }
    expect(most.calls).toBeGreaterThan(20); expect(most.calls).toBeLessThan(170); expect(most.triangles).toBeLessThan(1_100_000)
  } finally { pipe.closeAllConnections(); pipe.close() }
})

/** Takes the card away from the page, as the browser does it. `back`: after so many milliseconds it is given again. */
const lose = (page: Page, back: number | null) => page.evaluate((back) => { const x = document.querySelector<HTMLCanvasElement>('#world')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!; x.loseContext(); if (back !== null) setTimeout(() => x.restoreContext(), back) }, back)
test('when the graphics card gives up, one stands again at the same place, and less is drawn', async ({ page }) => {
  const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); await page.goto('/'); await ready(page); await page.evaluate((p) => { void (window as Win).page.fly(p) }, PLACE); await skipped(page)
  const at = await here(page), before = await sizes(page); await lose(page, 400); await expect(page.getByText('The graphics card took a break.')).toBeVisible()
  await page.waitForFunction(() => (window as Win).page.ui.get().mode !== 'ground', null, { timeout: 20_000 }); await ground(page); expect(metres(at, await here(page))).toBeLessThan(25); expect((await sizes(page)).step).toBeLessThan(before.step)
  // And the whole land is there again, with its houses and roads, not only the bare ground.
  await expect.poll(async () => (await numbers(page)).triangles, { timeout: 30_000 }).toBeGreaterThan(600_000); await page.screenshot({ path: 'shots/speed-after-loss.png' }); expect(wrong).toEqual([])
})
test('when the card is not given back, the page says so and goes on at the same place after loading again', async ({ page }) => {
  await page.goto('/'); await ready(page); await page.evaluate((p) => { void (window as Win).page.fly(p) }, PLACE); await skipped(page); const at = await here(page)
  await lose(page, null); await page.getByRole('button', { name: 'Load again' }).click({ timeout: 20_000 }); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 30_000 }); await ground(page); expect(metres(at, await here(page))).toBeLessThan(25)
})
test('when the browser keeps 3D from the page for a while, there is a sentence, and the Earth comes by itself', async ({ page }) => {
  // So Chrome does it on a phone after a page has hung the card.
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext, from = Date.now(); HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...more: unknown[]) { if (/webgl/.test(kind) && Date.now() - from < 7000) { this.dispatchEvent(new WebGLContextEvent('webglcontextcreationerror', { statusMessage: 'Web page caused context loss and was blocked' })); return null } return (get as (...a: unknown[]) => unknown).call(this, kind, ...more) } as typeof get })
  await page.goto('/'); await expect(page.getByText('The graphics card needs a short break')).toBeVisible({ timeout: 10_000 }); await expect(page.getByRole('button', { name: 'Load again' })).toBeVisible(); await page.screenshot({ path: 'shots/speed-refused.png' })
  await ready(page); await expect(page.getByText('The graphics card needs a short break')).toBeHidden(); await page.getByRole('button', { name: 'Your location' }).waitFor()
})

/** The real clouds on the Earth, and the weather that nobody knows, on the finished page. Clouds and weather are given here, so that nothing depends on the day. */
import { expect, test, type Page } from '@playwright/test'
import { deflateSync } from 'node:zlib'
import { named, ready, skipped } from './page.help'

type Win = typeof window & { page: { earth: () => { clouds: () => string; look: (p: { lat: number; lon: number }, km?: number) => void } | null; ui: { get: () => { weather: { missing: boolean; failed: boolean; words: string } | null } } } }
/** A grey PNG of the world, a point for every degree. */
function world(grey: (lat: number, lon: number) => number): Buffer {
  const w = 360, h = 181, rows = Buffer.alloc((w + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rows[y * (w + 1) + 1 + x] = grey(90 - y, x - 180)
  const sum = (b: Buffer) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
  const part = (name: string, data: Buffer) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(sum(b.subarray(4, 8 + data.length)), 8 + data.length); return b }, head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))])
}
const kind = (page: Page) => page.evaluate(() => (window as Win).page.earth()?.clouds())
/** How white the middle of the window is when the Earth is turned to a place: the darkest of red, green and blue, 0..255. */
async function white(page: Page, lat: number, lon: number): Promise<number> {
  await page.evaluate(([lat, lon]) => (window as Win).page.earth()!.look({ lat: lat!, lon: lon! }), [lat, lon]); await page.waitForTimeout(300)
  return page.evaluate(async () => { const c = document.createElement('canvas'), from = document.querySelector<HTMLCanvasElement>('#world')!; c.width = c.height = 24; const x = c.getContext('2d')!; await new Promise((f) => requestAnimationFrame(f)); x.drawImage(from, from.width / 2 - 12, from.height / 2 - 12, 24, 24, 0, 0, 24, 24); const d = x.getImageData(0, 0, 24, 24).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += Math.min(d[i]!, d[i + 1]!, d[i + 2]!); return n / 576 })
}

test('the clouds of the server lie over their own places', async ({ page }) => {
  const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); await page.clock.setFixedTime(new Date('2027-03-21T12:00:00Z'))
  // One cloud over the sea off Africa, and one across the edge of the map, over the Pacific.
  await page.route('**/api/clouds*', (r) => r.fulfill({ contentType: 'image/png', body: world((lat, lon) => (Math.abs(lat + 20) < 12 && Math.abs(lon + 5) < 14) || (Math.abs(lat) < 12 && Math.abs(lon) > 166) ? 235 : 0) }))
  await page.goto('/'); await ready(page); await expect.poll(() => kind(page), { timeout: 15_000 }).toBe('real'); await page.waitForTimeout(1800)
  const over = await white(page, -20, -5); expect(over).toBeGreaterThan(120); await page.screenshot({ path: 'shots/clouds.png' })
  for (const [lat, lon] of [[20, -40], [-20, -35], [4, -25], [-45, -5]] as const) expect(await white(page, lat, lon), `${lat}, ${lon}`).toBeLessThan(over / 2)
  await page.clock.setFixedTime(new Date('2027-03-21T00:00:00Z')); await page.waitForTimeout(1500); for (const lon of [176, 180, -176]) expect(await white(page, 0, lon), `${lon}`).toBeGreaterThan(120); expect(await white(page, 0, -150)).toBeLessThan(60); expect(wrong).toEqual([])
})
test('without the server made-up clouds stand in, and real ones that come late take their place', async ({ page }) => {
  let give!: () => void; const wrong: string[] = [], late = new Promise<void>((f) => { give = f }); page.on('pageerror', (e) => wrong.push(e.message))
  await page.route('**/api/clouds*', async (r) => { await late; await r.fulfill({ contentType: 'image/png', body: world(() => 0) }) }); await page.goto('/'); await ready(page); await expect.poll(() => kind(page), { timeout: 20_000 }).toBe('made up'); await page.waitForTimeout(1000); give(); await expect.poll(() => kind(page), { timeout: 10_000 }).toBe('real')
  await page.unroute('**/api/clouds*'); await page.route('**/api/clouds*', (r) => r.fulfill({ status: 503, body: '{}' })); await page.goto('/?again'); await ready(page); await expect.poll(() => kind(page), { timeout: 20_000 }).toBe('made up'); expect(wrong).toEqual([])
})
test('where nobody knows the weather the page says so, and the real one comes as soon as it is there', async ({ page }) => {
  test.setTimeout(90_000); let known = false; const wrong: string[] = [], at = Date.UTC(2027, 0, 1, 6); page.on('pageerror', (e) => wrong.push(e.message)); await page.clock.setFixedTime(new Date(at)); await page.addInitScript(() => localStorage.setItem('walked', '1'))
  await page.route('**/api/weather?*', (r) => known ? r.fulfill({ json: { temperature: 24, humidity: 99, rain: 0, wind: 2, gusts: 14, from: 90, clouds: 1, low: 1, middle: 0, high: 0, sight: 260, thunder: false, rained: [0, 0, 0, 0, 0, 4], zone: 330, source: 'a test', age: 0 } }) : r.fulfill({ status: 503, json: { error: 'no' } }))
  await page.goto('/#at=10.7745,76.6545'); await named(page); await skipped(page); const button = page.getByRole('button', { name: 'Weather: not known just now' }); await expect(button).toHaveText('?'); await expect(page.getByText('The real weather is not known just now.')).toBeVisible({ timeout: 15_000 })
  await button.click(); await expect(page.locator('.panel')).toContainText('made-up mild day'); await page.keyboard.press('Escape')
  // A minute later the service answers again.
  known = true; await page.clock.setFixedTime(new Date(at + 70_000)); const real = page.getByRole('button', { name: 'Weather: 24 degrees, fog' }); await expect(real).toBeVisible({ timeout: 10_000 }); await real.click(); await expect(page.locator('.panel dl')).toContainText('Wind2 km/h, gusts 14'); await expect(page.locator('.panel dl')).toContainText('You can see260 m far'); await page.waitForTimeout(6500); await page.screenshot({ path: 'shots/fog.png' }); expect(wrong).toEqual([])
})

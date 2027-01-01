/** The setting "Sharp ground" on the finished page. Mapbox is played by a plain red picture: the true service is never asked. */
import { deflateSync, crc32 } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { named, ready, skipped } from './page.help'

const part = (name: string, data: Buffer) => { const b = Buffer.concat([Buffer.from(name), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]) }
const head = Buffer.alloc(13); head.writeUInt32BE(512); head.writeUInt32BE(512, 4); head.set([8, 2], 8)
const RED = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(Buffer.concat(Array.from({ length: 512 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(512 * 3, Buffer.from([220, 20, 20]))]))))), part('IEND', Buffer.alloc(0))])
type Win = typeof window & { page: { ui: { set: (s: object) => void; get: () => { sharp: boolean } }; visit: () => { nextView: () => void } } }

/** How many of the points in the lower half of the picture are red: from above that is the ground. */
const red = (page: Page) => page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d')!; await new Promise((f) => requestAnimationFrame(f)); x.drawImage(document.querySelector<HTMLCanvasElement>('#world')!, 0, 0, 64, 36)
  const d = x.getImageData(0, 18, 64, 18).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 1] * 1.8 && d[i] > 40) n++; return n / (64 * 18)
})
async function fly(page: Page, status = 200) {
  const asked: string[] = [], wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message))
  await page.route('https://api.mapbox.com/**', (r) => { asked.push(r.request().url()); return r.fulfill({ status, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: status === 200 ? RED : '' }) })
  await page.goto('/#at=10.648,76.545'); await named(page); await skipped(page); await page.evaluate(() => (window as Win).page.ui.set({ day: true })); return { asked, wrong }
}
const settings = async (page: Page) => { await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'Settings' }).click() }

test('sharp ground comes only when it is wanted, with the words of Mapbox, and goes away again', async ({ page }) => {
  const { asked, wrong } = await fly(page), words = page.locator('.credits .mapbox'), turn = page.getByRole('switch', { name: 'Sharp ground' })
  await page.evaluate(() => { const v = (window as Win).page.visit(); v.nextView(); v.nextView() }); await page.waitForTimeout(1500); expect(asked).toEqual([]); await expect(words).toHaveCount(0); expect(await red(page)).toBeLessThan(0.1)
  await settings(page); await expect(turn).not.toBeChecked(); await turn.check(); await expect.poll(() => red(page), { timeout: 15_000 }).toBeGreaterThan(0.4)
  expect(asked.length).toBeGreaterThan(20); expect(asked.length).toBeLessThanOrEqual(36); expect(new Set(asked).size).toBe(asked.length)
  await expect(words.getByAltText('Mapbox')).toBeVisible(); for (const name of ['© Mapbox', '© OpenStreetMap', '© Maxar', 'Improve this map']) await expect(words.getByRole('link', { name, exact: true })).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('settings')!).sharp)).toBe(true)
  await turn.uncheck(); await expect.poll(() => red(page), { timeout: 8000 }).toBeLessThan(0.1); await expect(words).toHaveCount(0); expect(wrong).toEqual([])
})
test('when Mapbox refuses the key, the page says so and the usual ground stays', async ({ page }) => {
  const { asked, wrong } = await fly(page, 403); await settings(page); await page.getByRole('switch', { name: 'Sharp ground' }).click()
  await expect(page.getByText('Mapbox does not accept the key of this page')).toBeVisible({ timeout: 10_000 }); await expect(page.getByRole('switch', { name: 'Sharp ground' })).not.toBeChecked(); expect(asked.length).toBeLessThanOrEqual(6); expect(wrong).toEqual([])
})

/* ---------- the words about the makers ---------- */

/** How many of them are seen, how many there are, and where the lowest button ends. */
const words = (page: Page) => page.evaluate(() => { const all = [...document.querySelectorAll('.credits > span:not(.mapbox)')]; return { seen: all.filter((e) => getComputedStyle(e).visibility === 'visible' && Number(getComputedStyle(e).opacity) > 0.9).length, all: all.length, low: Math.round(Math.max(...[...document.querySelectorAll('.controls button, .thumbs button')].map((b) => b.getBoundingClientRect().bottom))) } })
/** All are seen now and for five seconds more, and then none, and no button has moved. */
async function told(page: Page, where: string): Promise<void> {
  const first = await words(page); expect(first.all, where).toBeGreaterThan(3); expect(first.seen, where).toBe(first.all); await page.waitForTimeout(5000); const late = await words(page); expect(late.seen, `${where}, after 5 s`).toBe(first.all)
  await expect.poll(async () => (await words(page)).seen, { timeout: 6000, message: `${where}, gone` }).toBe(0); expect((await words(page)).low, where).toBe(late.low)
}
test('the makers are named on the Earth and after the landing, and then only in the menu', async ({ page }) => {
  test.setTimeout(90_000); await page.goto('/'); await ready(page); await told(page, 'the Earth')
  // The name box does not eat the seven seconds.
  await page.goto('/#at=10.648,76.545'); await page.reload(); await ready(page); await expect(page.getByRole('textbox', { name: 'Your name', exact: true })).toBeVisible({ timeout: 20_000 }); await page.waitForTimeout(8500); const long = await words(page); expect(long.seen).toBe(long.all)
  await named(page); await skipped(page); await told(page, 'the ground')
  await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'Credits' }).click(); for (const name of ['EOxCloudless', 'OpenMapTiles', 'OpenStreetMap', 'Weather data by Open-Meteo.com']) await expect(page.locator('.panel').getByRole('link', { name, exact: true })).toBeVisible()
  // Beside the numbers of the weather too, when it could be read.
  const weather = page.getByRole('button', { name: /^Weather: / }); if (await weather.count()) { await weather.click(); await expect(page.locator('.panel dl')).toBeVisible(); await expect(page.locator('.panel').getByRole('link', { name: 'Weather data by Open-Meteo.com', exact: true })).toBeVisible() }
})
test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  for (const [width, height] of [[844, 390], [917, 268]]) test(`the makers are named too, and the links of Mapbox can be tapped: ${width} x ${height}`, async ({ page }) => {
    test.setTimeout(90_000); await page.route('https://api.mapbox.com/**', (r) => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } })); await page.goto('/')
    // Held upright the Earth is not even fetched: the seven seconds begin when it is there.
    await expect(page.getByText('Turn your phone sideways')).toBeVisible(); await page.waitForTimeout(8500)
    await page.setViewportSize({ width, height }); await expect(page.getByText('Turn your phone sideways')).toBeHidden(); await ready(page); await told(page, 'the Earth')
    await page.evaluate(() => (window as Win).page.ui.set({ day: true, quality: 'low', sharp: true })); await page.goto('/#at=10.648,76.545'); await page.reload(); await named(page); await skipped(page); await told(page, 'the ground')
    const links = page.locator('.credits .mapbox a'); expect(await links.count()).toBe(5); for (const a of await links.all()) { const b = (await a.boundingBox())!; expect(await a.evaluate((e, [x, y]) => e.contains(document.elementFromPoint(x, y)), [b.x + b.width / 2, b.y + b.height / 2]), (await a.textContent()) || 'the sign').toBe(true) }
  })
})

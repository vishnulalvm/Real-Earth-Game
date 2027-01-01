/** The setting "Sharp ground" on the finished page. Mapbox is played by a plain red picture: the true service is never asked. */
import { deflateSync, crc32 } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { named, skipped } from './page.help'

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

test('sharp ground comes only when it is wanted, with the words of Mapbox in the menu, and goes away again', async ({ page }) => {
  const { asked, wrong } = await fly(page), turn = page.getByRole('switch', { name: 'Sharp ground' })
  await page.evaluate(() => { const v = (window as Win).page.visit(); v.nextView(); v.nextView() }); await page.waitForTimeout(1500); expect(asked).toEqual([]); expect(await red(page)).toBeLessThan(0.1)
  await settings(page); await expect(turn).not.toBeChecked(); await turn.check(); await expect.poll(() => red(page), { timeout: 15_000 }).toBeGreaterThan(0.4)
  expect(asked.length).toBeGreaterThan(20); expect(asked.length).toBeLessThanOrEqual(36); expect(new Set(asked).size).toBe(asked.length)
  await page.getByRole('button', { name: 'Back' }).click(); await page.getByRole('button', { name: 'Credits' }).click(); for (const name of ['© Mapbox', '© OpenStreetMap', '© Maxar', 'Improve this map']) await expect(page.locator('.panel').getByRole('link', { name, exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back' }).click(); await page.getByRole('button', { name: 'Settings' }).click()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('settings')!).sharp)).toBe(true)
  await turn.uncheck(); await expect.poll(() => red(page), { timeout: 8000 }).toBeLessThan(0.1); expect(wrong).toEqual([])
})
test('when Mapbox refuses the key, the page says so and the usual ground stays', async ({ page }) => {
  const { asked, wrong } = await fly(page, 403); await settings(page); await page.getByRole('switch', { name: 'Sharp ground' }).click()
  await expect(page.getByText('Mapbox does not accept the key of this page')).toBeVisible({ timeout: 10_000 }); await expect(page.getByRole('switch', { name: 'Sharp ground' })).not.toBeChecked(); expect(asked.length).toBeLessThanOrEqual(6); expect(wrong).toEqual([])
})

/* ---------- the words about the makers ---------- */

test('no words about the makers lie over the game: they stand in the menu under "Credits"', async ({ page }) => {
  const { wrong } = await fly(page), over = page.getByText(/OpenStreetMap|OpenMapTiles|Earth Observatory|Mapbox/)
  await expect(over).toHaveCount(0)
  await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'Credits' }).click(); for (const name of ['NASA Earth Observatory', 'EOxCloudless', 'OpenMapTiles', 'OpenStreetMap', 'Weather data by Open-Meteo.com']) await expect(page.locator('.panel').getByRole('link', { name, exact: true })).toBeVisible()
  // Beside the numbers of the weather too, when it could be read.
  const weather = page.getByRole('button', { name: /^Weather: / }); if (await weather.count()) { await weather.click(); await expect(page.locator('.panel dl')).toBeVisible(); await expect(page.locator('.panel').getByRole('link', { name: 'Weather data by Open-Meteo.com', exact: true })).toBeVisible() }
  expect(wrong).toEqual([])
})

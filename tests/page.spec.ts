/** The whole way on the finished page: Earth, location, flight, making, road. */
import { expect, test, type Page } from '@playwright/test'
import { landed, named } from './page.help'

const PALAKKAD = { latitude: 10.774512, longitude: 76.654387 }
const opened = async (page: Page) => { const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); await page.goto('/'); await page.waitForFunction(() => 'ready' in document.documentElement.dataset); return wrong }
type Win = typeof window & { page: { visit: () => { numbers: () => Record<string, string> } | null }; numbers: () => Record<string, number> }

test('the location button leads to a road, and the exact place never leaves the browser', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']); await context.setGeolocation(PALAKKAD)
  const asked: string[] = []; page.on('request', (r) => asked.push(r.url()))
  const wrong = await opened(page); expect(asked.some((u) => u.includes('/api/square'))).toBe(false)
  // The name is asked when the place is known, and before any land is.
  await page.getByRole('button', { name: 'Your location' }).click(); await expect(page.getByLabel('Your name', { exact: true })).toBeVisible(); expect(asked.some((u) => u.includes('/api/square'))).toBe(false); await named(page); await landed(page)
  expect(asked.filter((u) => u.includes('/api/square')).length).toBeGreaterThanOrEqual(9)
  for (const u of asked) expect(u).not.toMatch(/10\.7745|76\.6543/)
  const before = await page.evaluate(() => (window as Win).page.visit()!.numbers()['person at']); await page.keyboard.down('w'); await page.waitForTimeout(2500); await page.keyboard.up('w')
  expect(await page.evaluate(() => (window as Win).page.visit()!.numbers()['person at'])).not.toBe(before)
  expect(wrong).toEqual([])
})
test('without a location one still finds the way', async ({ page }) => {
  await opened(page); await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (_, no) => no?.({ code: 1, message: '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) })
  await page.getByRole('button', { name: 'Your location' }).click(); await expect(page.getByText('Your location is not shared. Tap your place on the Earth.')).toBeVisible()
  await page.getByRole('button', { name: 'Start in Palakkad' }).click(); await named(page); await landed(page)
})
test('in the middle of the sea it stays at the Earth and says why', async ({ page }) => {
  await opened(page); await page.evaluate(() => { location.hash = '#at=0.5,-30.5' }); await named(page)
  await expect(page.getByText('Only water here. Tap a place on land.')).toBeVisible({ timeout: 45_000 })
})
/** Waits until for two seconds nothing has come to the graphics card and nothing has gone. On a busy computer the land needs longer, and a number that is taken on the way says nothing. */
async function still(page: Page, most = 45_000): Promise<{ geometries: number; textures: number }> {
  const end = Date.now() + most; let last = '', since = Date.now()
  for (;;) {
    const { n, waits } = await page.evaluate(() => { const w = window as Win, n = w.numbers(), v = w.page.visit()?.numbers(); return { n: { geometries: n.geometries, textures: n.textures }, waits: v ? Number(v['land asked for']) + Number(v['land missing']) : 0 } }), now = `${n.geometries} ${n.textures} ${waits}`
    if (now !== last) { last = now; since = Date.now() } else if (!waits && Date.now() - since > 2000) return n
    expect(Date.now(), `it never stood still: ${last}`).toBeLessThan(end); await page.waitForTimeout(200)
  }
}
test('a tap skips to the landing, and going up and down does not fill the memory', async ({ page }) => {
  test.setTimeout(300_000)
  await opened(page); let first = true; const round = async () => {
    await page.evaluate(() => { location.hash = `#at=10.7745,76.6545&${Math.random()}` }); if (first) await named(page); first = false; await page.getByRole('button', { name: 'Skip' }).click(); await page.waitForTimeout(300); await page.getByRole('button', { name: 'Skip' }).click({ timeout: 2000 }).catch(() => {}); await landed(page)
    // Only what was seen once is on the card, and how much one sees while falling depends on how busy the computer is: 360 or 520 geometries for the same land. So one turns round first, and then all of it is there.
    await still(page); for (let i = 0; i < 8; i++) { await page.mouse.move(1000, 360); await page.mouse.down(); await page.mouse.move(700, 360, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(250) }
    const land = await still(page); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Back to the Earth' }).click(); await expect(page.getByRole('button', { name: 'Your location' })).toBeVisible({ timeout: 15_000 }); return { land, earth: await still(page) }
  }
  const rounds = [await round(), await round(), await round(), await round()], all = JSON.stringify(rounds)
  for (const k of ['geometries', 'textures'] as const) expect(rounds[3].land[k], `${k} on the land: ${all}`).toBeLessThanOrEqual(Math.max(rounds[0].land[k], rounds[1].land[k]) * 1.05 + 5)
  // Each map tile of the Earth has one of both, and how many there are depends on the internet. What is there beyond the tiles is always the same, so nothing of the land can have stayed.
  const beyond = rounds.map((r) => r.earth.geometries - r.earth.textures); expect(Math.max(...beyond) - beyond[0], `at the Earth: ${all}`).toBeLessThanOrEqual(2); for (const r of rounds) expect(r.earth.textures, `at the Earth: ${all}`).toBeLessThan(170)
})

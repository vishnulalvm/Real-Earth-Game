/** The whole way on the finished page: Earth, location, flight, making, road. */
import { expect, test, type Page } from '@playwright/test'

const PALAKKAD = { latitude: 10.774512, longitude: 76.654387 }
const opened = async (page: Page) => { const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); await page.goto('/'); await page.waitForFunction(() => 'ready' in document.documentElement.dataset); return wrong }
const landed = (page: Page) => page.waitForFunction(() => 'landed' in document.documentElement.dataset, null, { timeout: 45_000 })
type Win = typeof window & { page: { visit: () => { numbers: () => Record<string, string> } | null }; numbers: () => Record<string, number> }

test('the location button leads to a road, and the exact place never leaves the browser', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']); await context.setGeolocation(PALAKKAD)
  const asked: string[] = []; page.on('request', (r) => asked.push(r.url()))
  const wrong = await opened(page); expect(asked.some((u) => u.includes('/api/square'))).toBe(false)
  await page.getByRole('button', { name: 'Your location' }).click(); await landed(page)
  expect(asked.filter((u) => u.includes('/api/square')).length).toBeGreaterThanOrEqual(9)
  for (const u of asked) expect(u).not.toMatch(/10\.7745|76\.6543/)
  const before = await page.evaluate(() => (window as Win).page.visit()!.numbers()['person at']); await page.keyboard.down('w'); await page.waitForTimeout(2500); await page.keyboard.up('w')
  expect(await page.evaluate(() => (window as Win).page.visit()!.numbers()['person at'])).not.toBe(before)
  expect(wrong).toEqual([])
})
test('without a location one still finds the way', async ({ page }) => {
  await opened(page); await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (_, no) => no?.({ code: 1, message: '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }) })
  await page.getByRole('button', { name: 'Your location' }).click(); await expect(page.getByText('Your location is not shared. Tap your place on the Earth.')).toBeVisible()
  await page.getByRole('button', { name: 'Start in Palakkad' }).click(); await landed(page)
})
test('in the middle of the sea it stays at the Earth and says why', async ({ page }) => {
  await opened(page); await page.evaluate(() => { location.hash = '#at=0.5,-30.5' })
  await expect(page.getByText('Only water here. Tap a place on land.')).toBeVisible({ timeout: 45_000 })
})
test('a tap skips to the landing, and going up and down does not fill the memory', async ({ page }) => {
  test.setTimeout(100_000)
  await opened(page); const round = async () => {
    await page.evaluate(() => { location.hash = `#at=10.7745,76.6545&${Math.random()}` }); await page.getByRole('button', { name: 'Skip' }).click(); await page.waitForTimeout(300); await page.getByRole('button', { name: 'Skip' }).click({ timeout: 2000 }).catch(() => {}); await landed(page)
    /* Until the land has settled, the numbers depend on what came last. */ await page.waitForTimeout(1800); const n = await page.evaluate(() => (window as Win).numbers()); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Back to the Earth' }).click(); await expect(page.getByRole('button', { name: 'Your location' })).toBeVisible({ timeout: 15_000 }); return n
  }
  const rounds = [await round(), await round(), await round(), await round()], most = (k: 'geometries' | 'textures') => Math.max(rounds[0][k], rounds[1][k])
  for (const k of ['geometries', 'textures'] as const) expect(rounds[3][k], `${k}: ${rounds.map((r) => r[k]).join(', ')}`).toBeLessThan(most(k) * 1.15 + 5)
})

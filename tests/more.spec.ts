/** The jeep, saving, light by day, and fingers, on the finished page. */
import { expect, test, type Page } from '@playwright/test'

type State = { mode: string; kmh: number | null; beside: boolean; day: boolean; kept: { name: string }[] }
type Win = typeof window & { page: { visit: () => { numbers: () => Record<string, string>; here: () => { lat: number; lon: number } } | null; ui: { get: () => State; set: (s: Partial<State>) => void } } }
const state = (page: Page) => page.evaluate(() => { const { mode, kmh, beside, day, kept } = (window as Win).page.ui.get(); return { mode, kmh, beside, day, kept: kept.length } })
const here = (page: Page) => page.evaluate(() => (window as Win).page.visit()!.here())
const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lat - b.lat) * 111_000, (a.lon - b.lon) * 111_000 * Math.cos((a.lat * Math.PI) / 180))
async function down(page: Page, hash: string) {
  const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); await page.goto(`/#at=${hash}`)
  const skip = page.getByRole('button', { name: 'Skip' }); await skip.click({ timeout: 20_000 }); await page.waitForFunction(() => (window as Win).page.ui.get().mode === 'making', null, { timeout: 30_000 }); await skip.click({ timeout: 3000 }).catch(() => {})
  await page.waitForFunction(() => 'landed' in document.documentElement.dataset, null, { timeout: 45_000 }); return wrong
}

test('the jeep comes, drives, and lets one out beside it', async ({ page }) => {
  const wrong = await down(page, '10.0889,77.0595'), from = await here(page)
  await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'Take the jeep' }).click(); await expect(page.getByLabel('Speed')).toBeVisible()
  await page.keyboard.down('w'); await expect.poll(async () => (await state(page)).kmh, { timeout: 8000 }).toBeGreaterThan(18); await page.keyboard.up('w'); expect(metres(from, await here(page))).toBeGreaterThan(8)
  await page.keyboard.down('Space'); await expect.poll(async () => (await state(page)).kmh, { timeout: 8000 }).toBeLessThan(2); await page.keyboard.up('Space')
  await page.keyboard.press('e'); await expect.poll(async () => (await state(page)).beside).toBe(true); const out = await here(page); await page.waitForTimeout(500)
  await page.keyboard.down('w'); await page.waitForTimeout(2000); await page.keyboard.up('w'); expect(metres(out, await here(page))).toBeGreaterThan(0.8); expect(wrong).toEqual([])
})
test('a saved place and the last place are there after a reload, and can be forgotten', async ({ page }) => {
  await down(page, '9.9658,76.2421'); await page.waitForTimeout(3000)
  await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'Save this place' }).click(); await expect(page.getByText('is saved in this browser')).toBeVisible()
  await page.goto('/'); await page.reload(); await expect(page.getByRole('button', { name: 'Go on', exact: true })).toBeVisible({ timeout: 20_000 }); expect((await state(page)).kept).toBe(1)
  await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'Places' }).click(); await expect(page.locator('.kept .row')).toHaveCount(1); await page.locator('.kept .bin').click(); await expect(page.locator('.kept .row')).toHaveCount(0)
  await page.getByRole('button', { name: 'Back' }).click(); await page.getByRole('button', { name: 'Settings' }).click(); await page.getByLabel('Always by day').check(); expect((await state(page)).day).toBe(true)
  await page.getByRole('button', { name: 'Forget my places and settings' }).click(); await page.getByRole('button', { name: 'Tap again to forget it all' }).click(); await expect.poll(async () => (await state(page)).day).toBe(false)
  await page.reload(); await page.waitForFunction(() => 'ready' in document.documentElement.dataset); await page.waitForTimeout(800); await expect(page.getByRole('button', { name: 'Go on', exact: true })).toHaveCount(0)
})
test.describe('with fingers', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  test('the left thumb walks, and nothing hangs over the edge', async ({ page }) => {
    const wrong = await down(page, '10.7745,76.6545'), from = await here(page), touch = await page.context().newCDPSession(page), send = (type: string, x?: number, y?: number) => touch.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: x === undefined ? [] : [{ x, y: y! }] })
    await send('touchStart', 100, 560); await send('touchMove', 100, 530); await send('touchMove', 100, 505); await expect(page.locator('.stick.held')).toHaveCount(1); await page.waitForTimeout(2500); const gone = metres(from, await here(page)); await send('touchEnd')
    expect(gone).toBeGreaterThan(0.8); await expect(page.locator('.stick.held')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); for (const b of await page.locator('.controls button, .corner button').all()) { const r = (await b.boundingBox())!; expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(390); expect(r.height).toBeGreaterThanOrEqual(40) }
    await page.screenshot({ path: 'shots/phone.png' }); expect(wrong).toEqual([])
  })
})

/** Snow, animals and birds on the finished page. The weather is given here, so that the test does not depend on the day. */
import { expect, test, type Page } from '@playwright/test'
import { named } from './page.help'

type Win = typeof window & { page: { visit: () => { numbers: () => Record<string, string | number> } | null; ui: { set: (s: { day: boolean }) => void } } }
const numbers = (page: Page) => page.evaluate(() => (window as Win).page.visit()!.numbers())
async function down(page: Page, at: string, weather: Record<string, number>): Promise<string[]> {
  const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message))
  await page.route('**/api/weather?*', (r) => r.fulfill({ json: { humidity: 60, rain: 0, wind: 8, from: 200, clouds: 0.3, age: 0, source: 'test', ...weather } }))
  await page.goto(`/#at=${at}`); await named(page); const skip = page.getByRole('button', { name: 'Skip' }); await skip.click({ timeout: 20_000 }); await page.evaluate(() => (window as Win).page.ui.set({ day: true })); await skip.click({ timeout: 5000 }).catch(() => {})
  await page.waitForFunction(() => 'landed' in document.documentElement.dataset, null, { timeout: 45_000 }); return wrong
}

test('in the cold snow lies and falls, and the weather says so', async ({ page }) => {
  const wrong = await down(page, '46.0207,7.7491', { temperature: -6, rain: 1.5, snowfall: 1.1, snowDepth: 0.5, elevation: 1620, freezing: 800 })
  // the snow line lies well below the village, which is at 1600 m
  await expect.poll(async () => +(await numbers(page)).snow, { timeout: 15_000 }).toBeLessThan(1450)
  await expect(page.getByText(/snow/i).or(page.getByLabel(/snow/i)).or(page.getByTitle(/snow/i)).first()).toBeAttached(); expect(wrong).toEqual([])
})
test('animals of the region stand where one comes down, and no snow lies in the warm', async ({ page }) => {
  const wrong = await down(page, '34.6851,135.8430', { temperature: 19 })
  await expect.poll(async () => String((await numbers(page)).animals), { timeout: 15_000 }).toContain('sika'); expect(+(await numbers(page)).snow).toBeGreaterThan(1500)
  await page.keyboard.down('w'); await page.waitForTimeout(3000); await page.keyboard.up('w'); expect(wrong).toEqual([])
})

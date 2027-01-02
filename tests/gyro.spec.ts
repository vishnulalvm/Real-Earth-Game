/** Turning the phone turns the view. Chrome plays the sensor here; on a real phone only the hand is different. */
import { expect, test, type Page } from '@playwright/test'
import { ready, skipped } from './page.help'

type State = { mode: string; gyro: string; tilts: boolean; panel: string | null; kmh: number | null }
type Win = typeof window & { page: { visit: () => { heading: () => number; camera: { rotation: { x: number } } } | null; fly: (p: { lat: number; lon: number }) => void; ui: { get: () => State; set: (s: Record<string, unknown>) => void } } }
const state = (page: Page) => page.evaluate(() => { const { mode, gyro, tilts, kmh } = (window as Win).page.ui.get(); return { mode, gyro, tilts, kmh } }), heading = (page: Page) => page.evaluate(() => (window as Win).page.visit()!.heading())
const to = (a: number, b: number) => ((b - a + 540) % 360) - 180
/** Held sideways, its upper edge leaning away by `back`, and turned to the right by `right`. */
async function phone(page: Page) {
  const cdp = await page.context().newCDPSession(page); let right = 0, back = 35
  const says = () => cdp.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: (((-right % 360) + 360) % 360), beta: 0, gamma: -(90 - back) })
  return { says, async turn(r: number, b = 0, steps = 24) { for (let i = 0; i < steps; i++) { right += r / steps; back += b / steps; await says(); await page.waitForTimeout(16) } await page.waitForTimeout(350) } }
}
async function down(page: Page): Promise<string[]> { const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); await page.goto('/'); await ready(page); await page.evaluate(() => { const { page: p } = window as Win; p.ui.set({ day: true, quality: 'low' }); p.fly({ lat: 10.0889, lon: 77.0595 }) }); await skipped(page); return wrong }
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })

test('the phone is turned and the view goes along: on foot, and not while one reads', async ({ page }) => {
  const wrong = await down(page), hand = await phone(page); await page.evaluate(() => Object.defineProperty(screen.orientation, 'angle', { get: () => 90, configurable: true })); await hand.says(); await hand.turn(0.5); await expect.poll(async () => (await state(page)).gyro).toBe('on')
  // Said once, after the first line about the thumbs.
  await expect(page.getByText('Turn the phone to look around')).toBeVisible({ timeout: 15_000 }); expect(await page.evaluate(() => localStorage.getItem('turned'))).toBe('1')
  let was = await heading(page); await hand.turn(25); let now = await heading(page); expect(to(was, now)).toBeGreaterThan(25); expect(to(was, now)).toBeLessThan(75); was = now; await hand.turn(-25); now = await heading(page); expect(to(was, now)).toBeLessThan(-25)
  const pitch = () => page.evaluate(() => (window as Win).page.visit()!.camera.rotation.x), low = await pitch(); await hand.turn(0, -15); expect(await pitch()).toBeGreaterThan(low + 0.12); await hand.turn(0, 15)
  // Not behind an open panel, and the switch is there, without a complaint under it.
  await page.getByRole('button', { name: 'Menu' }).tap(); was = await heading(page); await hand.turn(25); expect(Math.abs(to(was, await heading(page)))).toBeLessThan(2)
  await page.getByRole('button', { name: 'Settings' }).tap(); const box = page.getByRole('switch', { name: 'Turn the phone to look around' }); await expect(box).toBeChecked(); await expect(page.locator('#gyro-note')).toHaveCount(0); await box.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'shots/phone-gyro.png' })
  // Off, and it stays off after the page was opened again.
  await box.tap(); await expect(box).not.toBeChecked(); await page.getByRole('button', { name: 'Close' }).tap(); was = await heading(page); await hand.turn(25); expect(Math.abs(to(was, await heading(page)))).toBeLessThan(2); expect((await state(page)).gyro).toBe('off'); expect(await page.evaluate(() => JSON.parse(localStorage.getItem('settings')!).tilts)).toBe(false)
  expect(wrong).toEqual([])
})
test('in the jeep the phone turns the view too', async ({ page }) => {
  const wrong = await down(page), hand = await phone(page); await page.evaluate(() => Object.defineProperty(screen.orientation, 'angle', { get: () => 90, configurable: true })); await hand.turn(0.5); await expect.poll(async () => (await state(page)).gyro).toBe('on')
  await page.getByRole('button', { name: 'Menu' }).tap(); await page.getByRole('button', { name: 'Take the jeep' }).tap(); await expect.poll(async () => (await state(page)).kmh, { timeout: 15_000 }).not.toBeNull(); await page.waitForTimeout(1500)
  const was = await heading(page); await hand.turn(25); expect(to(was, await heading(page))).toBeGreaterThan(20); expect(wrong).toEqual([])
})
test('where the browser keeps the sensor closed, the settings say why', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'isSecureContext', { get: () => false })); await page.goto('/'); await ready(page); expect((await state(page)).gyro).toBe('closed'); await page.evaluate(() => (window as Win).page.ui.set({ panel: 'settings' })); await expect(page.getByText('begins with https')).toBeVisible(); await page.getByText('begins with https').scrollIntoViewIfNeeded(); await page.screenshot({ path: 'shots/phone-gyro-closed.png' })
})
test('an iPhone is asked with the first tap on the ground, and a no is a no', async ({ page }) => {
  await page.addInitScript(() => { const w = window as unknown as { asked: number; says: string }; w.asked = 0; w.says = 'denied'; Object.assign(DeviceOrientationEvent, { requestPermission: async () => { w.asked++; return w.says } }) }); const asked = () => page.evaluate(() => (window as unknown as { asked: number }).asked)
  const wrong = await down(page); await page.touchscreen.tap(500, 120); await expect.poll(async () => (await state(page)).gyro).toBe('asks'); expect(await asked()).toBe(0)
  await page.touchscreen.tap(500, 120); await expect.poll(async () => (await state(page)).gyro).toBe('refused'); await page.touchscreen.tap(500, 120); await page.waitForTimeout(300); expect(await asked()).toBe(1); expect(wrong).toEqual([])
})

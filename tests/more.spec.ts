/** The jeep, saving, light by day, and fingers, on the finished page. */
import { expect, test, type Page } from '@playwright/test'
import { landed, named, skipped } from './page.help'

type State = { mode: string; kmh: number | null; beside: boolean; day: boolean; dayHere: boolean; kept: { name: string }[] }
type Win = typeof window & { page: { visit: () => { numbers: () => Record<string, string>; here: () => { lat: number; lon: number } } | null; ui: { get: () => State; set: (s: Partial<State>) => void } } }
const state = (page: Page) => page.evaluate(() => { const { mode, kmh, beside, day, kept } = (window as Win).page.ui.get(); return { mode, kmh, beside, day, kept: kept.length } })
const here = (page: Page) => page.evaluate(() => (window as Win).page.visit()!.here())
const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lat - b.lat) * 111_000, (a.lon - b.lon) * 111_000 * Math.cos((a.lat * Math.PI) / 180))
async function down(page: Page, hash: string) {
  const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); await page.goto(`/#at=${hash}`)
  await named(page); await skipped(page); return wrong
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
test('where it is night one lands at night, and the light of day from the button is only for that visit', async ({ page }) => {
  test.setTimeout(100_000); const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message))
  // Eight in the evening in Kerala, whenever this is run. The button of an older page had left "day" behind in the settings.
  await page.clock.setFixedTime(new Date('2027-01-01T14:30:00Z')); await page.route('**/api/weather?*', (r) => r.fulfill({ json: { temperature: 27, humidity: 60, rain: 0, wind: 8, from: 90, clouds: 0.1, time: '2027-01-01T14:30:00.000Z', zone: 330, source: 'a test', age: 0 } }))
  await page.addInitScript(() => { localStorage.setItem('walked', '1'); if (!localStorage.getItem('settings')) localStorage.setItem('settings', JSON.stringify({ day: true })) })
  const light = () => page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d')!; await new Promise((f) => requestAnimationFrame(f)); x.drawImage(document.querySelector<HTMLCanvasElement>('#world')!, 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] * 0.21 + d[i + 1] * 0.72 + d[i + 2] * 0.07; return n / (d.length / 4) })
  const night = page.getByText(/^It is night here now, 8:00\sPM\./)
  await page.goto('/#at=10.7745,76.6545'); await named(page); await skipped(page); await expect(night).toBeVisible({ timeout: 10_000 }); const dark = await light(); expect(dark).toBeLessThan(60); await page.screenshot({ path: 'shots/night.png' })
  await page.getByRole('button', { name: 'Show it by day' }).click(); await expect(page.getByText('By day, only for this visit.')).toBeVisible(); await expect.poll(light, { timeout: 10_000 }).toBeGreaterThan(dark + 40)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('settings')!).always)).not.toBe(true); await page.getByRole('button', { name: /^Weather: / }).click(); await expect(page.locator('.panel dl')).toContainText(/Time here8:00\sPM/); await page.screenshot({ path: 'shots/night-by-day.png' })
  // The next landing: what the clock of the place says.
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Back to the Earth' }).click(); await expect(page.getByRole('button', { name: 'Your location' })).toBeVisible({ timeout: 15_000 })
  await page.evaluate(() => { location.hash = '#at=10.7745,76.6545&again' }); await skipped(page); await expect(night).toBeVisible({ timeout: 10_000 }); expect(await light()).toBeLessThan(60)
  // And back to night at once, for who changes their mind.
  await page.getByRole('button', { name: 'Show it by day' }).click(); await page.getByRole('button', { name: 'Back to night' }).click(); await expect.poll(light, { timeout: 10_000 }).toBeLessThan(60); expect(wrong).toEqual([])
})
test.describe('with fingers', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  test('on a tablet too the left thumb walks, and nothing hangs over the edge', async ({ page }) => {
    const wrong = await down(page, '10.7745,76.6545'), from = await here(page), touch = await page.context().newCDPSession(page), send = (type: string, x?: number, y?: number) => touch.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: x === undefined ? [] : [{ x, y: y! }] })
    await send('touchStart', 100, 690); await send('touchMove', 100, 660); await send('touchMove', 100, 635); await expect(page.locator('.stick.held')).toHaveCount(1); await page.waitForTimeout(2500); const gone = metres(from, await here(page)); await send('touchEnd')
    expect(gone).toBeGreaterThan(0.8); await expect(page.locator('.stick.held')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); for (const b of await page.locator('.thumbs button, .corner button, .map').all()) { const r = (await b.boundingBox())!; expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(1180); expect(r.height).toBeGreaterThanOrEqual(40) }
    await page.screenshot({ path: 'shots/tablet.png' }); expect(wrong).toEqual([])
  })
})
test('when the graphics card takes a break, the page comes back by itself', async ({ page }) => {
  await down(page, '10.7745,76.6545'); await page.evaluate(() => { (window as Win).page.ui.set({ dayHere: true }); delete document.documentElement.dataset.landed; const gl = document.querySelector<HTMLCanvasElement>('#world')!.getContext('webgl2')!, x = gl.getExtension('WEBGL_lose_context')!; x.loseContext(); setTimeout(() => x.restoreContext(), 600) })
  await expect(page.getByText('The graphics card took a break')).toBeVisible(); await page.waitForFunction(() => 'landed' in document.documentElement.dataset, null, { timeout: 45_000 }); expect((await state(page)).mode).toBe('ground')
  // It is still the same visit.
  expect(await page.evaluate(() => (window as Win).page.ui.get().dayHere)).toBe(true)
  const lively = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d')!; await new Promise((f) => requestAnimationFrame(f)); x.drawImage(document.querySelector<HTMLCanvasElement>('#world')!, 0, 0, 64, 36); return new Set(x.getImageData(0, 0, 64, 36).data).size })
  expect(lively).toBeGreaterThan(20)
})
// Windows on a computer. Phones are in phone.spec.ts.
for (const [name, width, height] of [['low window', 844, 390], ['high window', 820, 1180], ['small window', 320, 568], ['large screen', 1920, 1080]] as const) test(`nothing is cut off: ${name}`, async ({ page }) => {
  await page.setViewportSize({ width, height }); await down(page, '10.7745,76.6545'); await page.getByRole('button', { name: 'Menu' }).click(); await page.waitForTimeout(600)
  const inside = async (what: string) => { for (const b of await page.locator(what).all()) { if (!(await b.isVisible())) continue; const r = (await b.boundingBox())!; expect(r.x, what).toBeGreaterThanOrEqual(-0.5); expect(r.y, what).toBeGreaterThanOrEqual(-0.5); expect(r.x + r.width, what).toBeLessThanOrEqual(width + 0.5); expect(r.y + r.height, what).toBeLessThanOrEqual(height + 0.5) } }
  await inside('.panel'); await inside('.corner > button'); await inside('.controls button'); await inside('.map'); await page.screenshot({ path: `shots/size-${width}.png` })
})
test('at every width the map and the buttons stand above the credits', async ({ page }) => {
  test.setTimeout(150_000)
  // Mapbox is never asked here: only its words are shown.
  await page.route('https://api.mapbox.com/**', () => {}); await page.goto('/'); await expect(page.locator('html[data-ready]')).toHaveCount(1, { timeout: 30_000 })
  const look = async (where: string) => { for (const width of [320, 359, 360, 400, 480, 560, 561, 600, 640, 641, 699, 700, 760, 800, 860, 861, 900, 959, 960, 1020, 1021, 1100, 1180, 1280, 1920]) {
    await page.setViewportSize({ width, height: 720 }); await page.waitForTimeout(450)
    const r = await page.evaluate(() => { const box = (q: string) => [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect()).filter((b) => b.width), words = box('.credits > span'); return { over: Math.max(0, ...box('.map, .controls button').flatMap((a) => words.map((b) => (a.left < b.right - 0.5 && a.right > b.left + 0.5 ? a.bottom - b.top : 0)))), low: innerHeight - Math.max(...box('.controls .round').map((b) => b.bottom)), side: Math.max(...words.map((b) => b.right)) - innerWidth } })
    expect(r.side, `${where}, ${width} wide, over the side`).toBeLessThanOrEqual(0)
    expect(r.over, `${where}, ${width} wide`).toBeLessThanOrEqual(0.5); if (width >= 1280 && !where.includes('Mapbox')) expect(r.low, `${where}, ${width} wide`).toBe(34); if ([320, 600, 800, 1280].includes(width)) await page.screenshot({ path: `shots/credits-${where.replaceAll(' ', '-')}-${width}.png` })
  } }
  await look('on the Earth'); await page.setViewportSize({ width: 1280, height: 720 }); await page.goto('/#at=10.7745,76.6545'); await page.reload(); await named(page); await skipped(page); await look('on the ground')
  await page.evaluate(() => (window as unknown as { page: { ui: { set: (s: object) => void } } }).page.ui.set({ sharp: true, mapbox: { token: 'none', credit: { text: '© Mapbox © OpenStreetMap © Maxar Improve this map', links: [] } } })); await expect(page.locator('.credits .mapbox')).toBeVisible(); await look('with Mapbox')
})
test('the button for the view shows the view that is on, and the page fills the screen', async ({ page }) => {
  const wrong = await down(page, '10.0889,77.0595'), view = page.getByRole('button', { name: /^Change the view/ }), picture = () => view.locator('svg').innerHTML(), seen = new Set<string>()
  for (const now of ['behind', 'eyes', 'above']) { await expect.poll(() => page.evaluate(() => (window as unknown as { page: { ui: { get: () => { view: string } } } }).page.ui.get().view)).toBe(now); seen.add(await picture()); await view.click(); await page.waitForTimeout(700) }
  expect(seen.size).toBe(3); await expect.poll(async () => seen.has(await picture())).toBe(true)
  await page.getByRole('button', { name: 'Full screen' }).click(); await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true); await page.getByRole('button', { name: 'Leave full screen' }).click(); await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false); expect(wrong).toEqual([])
})
test('a photo from the page /give is cut out, comes into the menu, stands in the world, and stays', async ({ page }) => {
  test.setTimeout(120_000); await page.goto('/give#assets'); const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); const sent: string[] = []; page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()) })
  const photo = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d')!; g.fillStyle = '#3a9'; g.fillRect(0, 0, 800, 600); g.fillStyle = '#f0f'; g.fillRect(200, 200, 400, 240); return c.toDataURL('image/png').split(',')[1] })
  await page.locator('#own-file').setInputFiles({ name: 'bike.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') }); await page.getByRole('button', { name: 'Add to my assets' }).click(); await expect(page.getByText('Draw a line around it first')).toBeVisible()
  // The page scrolls softly to the photo. A line drawn before it stands still would lie beside it.
  let top = NaN; await expect.poll(async () => { const y = (await page.locator('#own-map').boundingBox())!.y, still = y === top; top = y; return still }, { intervals: [250] }).toBe(true)
  const box = (await page.locator('#own-map').boundingBox())!, at = (x: number, y: number) => [box.x + (box.width * x) / 800, box.y + (box.height * y) / 600] as const
  await page.mouse.move(...at(215, 215)); await page.mouse.down(); for (const [x, y] of [[585, 215], [585, 425], [215, 425], [215, 230]]) await page.mouse.move(...at(x, y), { steps: 12 }); await page.mouse.up()
  await page.getByRole('button', { name: 'Add to my assets' }).click(); await expect(page.locator('#own-list li')).toHaveCount(1); await expect(page.locator('#own-list')).toContainText('My motorbike'); expect(sent).toEqual([])
  await down(page, '10.0889,77.0595'); await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'My assets' }).click(); await page.getByRole('button', { name: /My motorbike/ }).click(); await expect(page.getByText('My motorbike stands here now.')).toBeVisible()
  // The pink of the photo is nowhere else in the world.
  const pink = () => page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d')!; await new Promise((f) => requestAnimationFrame(f)); x.drawImage(document.querySelector<HTMLCanvasElement>('#world')!, 0, 0, 640, 360); const d = x.getImageData(0, 0, 640, 360).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 1] * 2.2 + 12 && d[i + 2] > d[i + 1] * 2.2 + 12) n++; return n })
  await page.evaluate(() => (window as Win).page.ui.set({ day: true })); await expect.poll(pink, { timeout: 15_000 }).toBeGreaterThan(150); await page.screenshot({ path: 'shots/own.png' })
  // It can be ridden, and stands afterwards where one got off.
  const from = await here(page); await page.keyboard.press('e'); await expect(page.getByLabel('Speed')).toBeVisible(); await page.keyboard.down('w'); await expect.poll(async () => (await state(page)).kmh, { timeout: 10_000 }).toBeGreaterThan(20); await page.keyboard.up('w'); await page.keyboard.down('Space'); await expect.poll(async () => (await state(page)).kmh, { timeout: 8000 }).toBe(0); await page.keyboard.up('Space')
  await page.screenshot({ path: 'shots/ride.png' }); const to = await here(page); expect(metres(from, to)).toBeGreaterThan(6); await page.getByRole('button', { name: 'Get off (E)' }).click(); await expect(page.getByLabel('Speed')).toHaveCount(0); await expect(page.getByRole('button', { name: 'Ride (E)' })).toBeVisible()
  const kept = await page.evaluate(() => new Promise<{ lat: number; lon: number }>((done) => { const o = indexedDB.open('real-earth-assets', 1); o.onsuccess = () => { const q = o.result.transaction('assets').objectStore('assets').getAll(); q.onsuccess = () => done(q.result[0].at) } })); expect(metres(kept, to)).toBeLessThan(1.5)
  await page.reload(); await named(page); await landed(page); await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'My assets' }).click(); await page.getByRole('button', { name: 'Take My motorbike away' }).click(); await expect.poll(pink, { timeout: 8000 }).toBeLessThan(20); expect(wrong).toEqual([])
})

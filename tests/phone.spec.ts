/** The page on a phone that is held sideways: turning, the name, both thumbs, and that nothing lies on something else. */
import { expect, test, type Page } from '@playwright/test'
import { fingers, ready, skipped } from './page.help'

interface State { mode: string; kmh: number | null; lies: boolean; lamps: boolean; upright: boolean; called: string; panel: string | null; view: string }
type Win = typeof window & { page: { visit: () => { heading: () => number; camera: { position: { distanceTo: (p: unknown) => number } }; here: () => { lat: number; lon: number } } | null; fly: (p: { lat: number; lon: number }) => void; ui: { get: () => State; set: (s: Record<string, unknown>) => void } } }
const state = (page: Page) => page.evaluate(() => { const { mode, kmh, lies, lamps, upright, called, panel, view } = (window as Win).page.ui.get(); return { mode, kmh, lies, lamps, upright, called, panel, view } })
const set = (page: Page, s: Record<string, unknown>) => page.evaluate((s) => (window as Win).page.ui.set(s), s)
const here = (page: Page) => page.evaluate(() => (window as Win).page.visit()!.here()), heading = (page: Page) => page.evaluate(() => (window as Win).page.visit()!.heading())
const metres = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lat - b.lat) * 111_000, (a.lon - b.lon) * 111_000 * Math.cos((a.lat * Math.PI) / 180))
const turned = (a: number, b: number) => Math.abs(((b - a + 540) % 360) - 180)
const middle = async (page: Page, what: string) => { const r = (await page.locator(what).boundingBox())!; return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 } }
async function open(page: Page, url = '/'): Promise<string[]> { const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); await page.goto(url); await ready(page); return wrong }
async function down(page: Page, lat = 10.0889, lon = 77.0595): Promise<string[]> { const wrong = await open(page); await page.evaluate(([lat, lon]) => { const { page: p } = window as Win; p.ui.set({ day: true, quality: 'low' }); p.fly({ lat, lon }) }, [lat, lon]); await skipped(page); return wrong }

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })

test('held upright it only asks to be turned, and sideways it goes on', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/'); const ask = page.getByText('Turn your phone sideways'); await expect(ask).toBeVisible()
  // Nothing behind it can be reached, and nothing is drawn.
  expect(await page.evaluate(() => [[30, 30], [195, 200], [360, 30], [360, 800]].every(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.turn')))).toBe(true); expect(await page.evaluate(() => document.querySelector('.all')!.hasAttribute('inert'))).toBe(true)
  await page.waitForTimeout(1500); expect(await page.evaluate(() => 'ready' in document.documentElement.dataset)).toBe(false); await page.screenshot({ path: 'shots/phone-upright.png' })
  await page.setViewportSize({ width: 844, height: 390 }); await expect(ask).toBeHidden(); await ready(page); await expect(page.getByRole('button', { name: 'Your location' })).toBeVisible()
  // An open keyboard makes the window low or high, but the phone is still held as before.
  await page.setViewportSize({ width: 390, height: 844 }); await expect(ask).toBeVisible(); await page.setViewportSize({ width: 844, height: 390 }); await expect(ask).toBeHidden()
})

test('a tap on the Earth, "Fly here", a name, and one lands', async ({ page }) => {
  // The Earth shows the side where it is day. In the evening the finger would land in the Atlantic, so here it is always noon in India.
  await page.clock.setFixedTime(new Date('2027-01-01T06:30:00Z'))
  const wrong = await open(page), touch = await fingers(page); await page.waitForTimeout(1500)
  await touch.down(1, 430, 170); await touch.up(1); await page.getByRole('button', { name: 'Fly here' }).tap()
  const field = page.getByRole('textbox', { name: 'Your name', exact: true }), go = page.getByRole('button', { name: 'Fly', exact: true }); await expect(field).toBeFocused(); await expect(go).toBeDisabled(); expect((await state(page)).mode).toBe('earth')
  // The keyboard covers the lower half. All of the question stands above it, and nothing in it makes the phone zoom.
  const box = (await page.locator('.ask').boundingBox())!; expect(box.y + box.height).toBeLessThan(150); expect(await field.evaluate((f) => parseFloat(getComputedStyle(f).fontSize))).toBeGreaterThanOrEqual(16)
  await field.pressSequentially('   '); await expect(go).toBeDisabled(); await field.fill('Anu'); await page.waitForTimeout(400); await page.screenshot({ path: 'shots/phone-name.png' })
  // Closed: no flight, and the offer is still there.
  await page.getByRole('button', { name: 'Close' }).tap(); await expect(field).toHaveCount(0); expect((await state(page)).mode).toBe('earth'); await page.getByRole('button', { name: 'Fly here' }).tap(); await field.fill('Anu'); await field.press('Enter')
  await expect.poll(async () => (await state(page)).mode).toBe('flying'); expect((await state(page)).called).toBe('Anu'); await skipped(page); expect((await state(page)).mode).toBe('ground')
  // Asked once: the next flight of this opening begins at once.
  await page.getByRole('button', { name: 'Menu' }).tap(); await page.getByRole('button', { name: 'Places' }).tap(); await page.getByRole('button', { name: /Varkala/ }).tap(); await expect.poll(async () => (await state(page)).mode).toBe('flying'); await expect(field).toHaveCount(0)
  // A new opening knows the name, and no keyboard comes up for it.
  await page.goto('/#at=10.7745,76.6545'); await page.reload(); await expect(field).toHaveValue('Anu', { timeout: 20_000 }); await expect(field).not.toBeFocused(); expect(wrong).toEqual([])
})

test('the left thumb walks while the right one looks around, and both are free afterwards', async ({ page }) => {
  const wrong = await down(page), touch = await fingers(page), stick = await middle(page, '.stick .base'); expect(stick.x - stick.r).toBeGreaterThanOrEqual(16); await expect(page.locator('.stick .base')).toBeVisible()
  const from = await here(page), was = await heading(page)
  await touch.down(1, stick.x, stick.y); for (let y = 8; y <= 48; y += 8) await touch.move(1, stick.x, stick.y - y)
  await page.waitForTimeout(700); await touch.down(2, 620, 150); for (let x = 1; x <= 12; x++) { await touch.move(2, 620 - x * 14, 150); await page.waitForTimeout(30) }
  await expect(page.locator('.stick.held')).toHaveCount(1); await page.waitForTimeout(700); expect(metres(from, await here(page))).toBeGreaterThan(1); expect(turned(was, await heading(page))).toBeGreaterThan(25)
  // Beyond the ring one runs. The second finger goes, the first one stays.
  await touch.up(2); await touch.move(1, stick.x + stick.r * 1.2, stick.y - stick.r * 0.9); await expect(page.locator('.stick.runs')).toHaveCount(1); await page.screenshot({ path: 'shots/phone-run.png' })
  await touch.up(1); await expect(page.locator('.stick.held')).toHaveCount(0); await page.waitForTimeout(600); const rest = await here(page); await page.waitForTimeout(700); expect(metres(rest, await here(page))).toBeLessThan(0.3)
  // Somewhere else on the left the joystick comes to the thumb, and goes back afterwards.
  await touch.down(3, 290, 190); await page.waitForTimeout(200); const there = await middle(page, '.stick .base'); expect(Math.hypot(there.x - 290, there.y - 190)).toBeLessThan(3); await touch.up(3); await page.waitForTimeout(500); expect(Math.hypot((await middle(page, '.stick .base')).x - stick.x)).toBeLessThan(3)
  // Two fingers on the land bring the camera nearer.
  const far = () => page.evaluate(() => { const v = (window as Win).page.visit()! as unknown as { camera: { position: { x: number; z: number } }; numbers: () => Record<string, string> }, [x, , z] = v.numbers()['person at'].split(',').map(Number); return Math.hypot(v.camera.position.x - x, v.camera.position.z - z) })
  const before = await far(); await touch.down(4, 500, 200); await touch.down(5, 560, 200); for (let x = 1; x <= 10; x++) { await touch.move(4, 500 - x * 6, 200); await touch.move(5, 560 + x * 6, 200) } await touch.up(4); await touch.up(5); await page.waitForTimeout(900); expect(await far()).toBeLessThan(before - 0.8)
  expect(wrong).toEqual([])
})

test('with one thumb on the joystick the other one still has all the buttons', async ({ page }) => {
  const wrong = await down(page), touch = await fingers(page), stick = await middle(page, '.stick .base'), high = () => page.evaluate(() => +(window as unknown as { page: { visit: () => { numbers: () => Record<string, string> } } }).page.visit().numbers()['person at'].split(',')[1])
  const tap = async (what: string) => { const b = await middle(page, what); await touch.down(2, b.x, b.y); await page.waitForTimeout(60); await touch.up(2) }
  await touch.down(1, stick.x, stick.y); await touch.move(1, stick.x + 3, stick.y)
  const ground = await high(); await tap('.thumbs .large'); let most = ground; for (let i = 0; i < 12; i++) { await page.waitForTimeout(40); most = Math.max(most, await high()) } expect(most - ground).toBeGreaterThan(0.25)
  // A browser makes a click only of the first finger. The page does it for the second one.
  await tap('.corner [aria-label^="Change the view"]'); await expect.poll(async () => (await state(page)).view).toBe('eyes'); await page.waitForTimeout(500); expect((await state(page)).view).toBe('eyes')
  await tap('.corner .menu'); await expect.poll(async () => (await state(page)).panel).toBe('menu'); await page.waitForTimeout(400); const jeep = await page.getByRole('button', { name: 'Take the jeep' }).boundingBox(); await touch.down(2, jeep!.x + 40, jeep!.y + 20); await touch.up(2); await expect.poll(async () => (await state(page)).kmh).not.toBeNull()
  // The joystick is gone. The left thumb goes forward and the right one brakes.
  await expect(page.locator('.stick')).toHaveCount(0); await touch.up(1); const ahead = await middle(page, '.arrow.up'); await touch.down(1, ahead.x, ahead.y); await expect.poll(async () => (await state(page)).kmh, { timeout: 10_000 }).toBeGreaterThan(15); await page.screenshot({ path: 'shots/phone-jeep.png' })
  const brake = await middle(page, '.thumbs .brake'); await touch.down(2, brake.x, brake.y); await expect.poll(async () => (await state(page)).kmh, { timeout: 8000 }).toBeLessThan(3); await touch.up(2); await expect.poll(async () => (await state(page)).kmh, { timeout: 8000 }).toBeGreaterThan(8)
  await touch.up(1); await page.getByRole('button', { name: 'Horn' }).tap(); await page.getByRole('button', { name: 'Get out' }).tap(); await expect.poll(async () => (await state(page)).kmh).toBeNull(); await expect(page.getByRole('button', { name: 'Drive' })).toBeVisible(); expect(wrong).toEqual([])
})

test('sprinting stays on over the ring, and one lies down, crawls and gets up', async ({ page }) => {
  const wrong = await down(page); await page.waitForTimeout(700); /* until all has grown to its place */ const touch = await fingers(page), stick = await middle(page, '.stick .base'), sign = await middle(page, '.stick .sprint'), lock = page.locator('.stick[data-locked]'), tap = async (what: string) => { const b = await middle(page, what); await touch.down(2, b.x, b.y); await page.waitForTimeout(60); await touch.up(2) }
  const way = async (ms: number) => { const from = await here(page); await page.waitForTimeout(ms); return metres(from, await here(page)) }
  await touch.down(1, stick.x, stick.y); await touch.move(1, stick.x, stick.y - 40); await touch.move(1, sign.x, sign.y); await expect(page.locator('.stick.over')).toHaveCount(1); await touch.up(1); await expect(lock).toHaveCount(1); await page.waitForTimeout(500); expect(await way(1000)).toBeGreaterThan(2.5); await page.screenshot({ path: 'shots/phone-sprint.png' })
  // The next touch of the joystick ends it. A tap on the sign does both.
  await touch.down(1, stick.x, stick.y); await touch.up(1); await expect(lock).toHaveCount(0); await page.waitForTimeout(700); expect(await way(600)).toBeLessThan(0.3); await tap('.stick .sprint'); await expect(lock).toHaveCount(1); await tap('.stick .sprint'); await expect(lock).toHaveCount(0)
  // Lying down ends it too. One crawls, and the jump button only gets one up.
  await tap('.stick .sprint'); await tap('.thumbs .lie'); await expect.poll(async () => (await state(page)).lies).toBe(true); await expect(lock).toHaveCount(0); await page.waitForTimeout(1200); await page.screenshot({ path: 'shots/phone-lies.png' })
  await touch.down(1, stick.x, stick.y); await touch.move(1, stick.x + 30, stick.y - 50); await page.waitForTimeout(500); const crawled = await way(1500); expect(crawled).toBeGreaterThan(0.4); expect(crawled).toBeLessThan(1.6); await page.screenshot({ path: 'shots/phone-crawls.png' }); await touch.up(1)
  await tap('.thumbs .large'); await expect.poll(async () => (await state(page)).lies).toBe(false); await tap('.thumbs .lie'); await expect.poll(async () => (await state(page)).lies).toBe(true); await tap('.thumbs .lie'); await expect.poll(async () => (await state(page)).lies).toBe(false); expect(wrong).toEqual([])
})

test('a small button opens five signs for the others, and one of them closes the row again', async ({ page }) => {
  const wrong = await down(page); await page.waitForTimeout(700); const row = page.getByRole('group', { name: 'Show the others' }), open_ = page.locator('.thumbs .show'), still = () => page.evaluate(() => (window as unknown as { page: { visit: () => { still: () => boolean } } }).page.visit().still()), stick = await middle(page, '.stick .base')
  await expect.poll(still).toBe(true); await open_.tap(); await expect(row.getByRole('button')).toHaveCount(5); await expect(page.locator('.thumbs .lie')).toHaveCount(0); await page.screenshot({ path: 'shots/phone-signs.png' })
  // Who sits goes on sitting until the first step.
  await row.getByRole('button', { name: 'Sit down' }).tap(); await expect(row).toHaveCount(0); await expect(open_).toBeVisible(); await page.waitForTimeout(4000); expect(await still()).toBe(false); await page.screenshot({ path: 'shots/phone-sits.png' })
  const touch = await fingers(page); await touch.down(1, stick.x, stick.y); await touch.move(1, stick.x, stick.y - 40); await page.waitForTimeout(600); await touch.up(1); await expect.poll(still).toBe(true)
  // A touch beside the row, or a while without one, closes it too.
  await open_.tap(); await expect(row).toBeVisible(); await touch.down(1, 430, 150); await touch.up(1); await expect(row).toHaveCount(0); await open_.tap(); await expect(row).toBeVisible(); await expect(row).toHaveCount(0, { timeout: 7000 }); expect(wrong).toEqual([])
})

test('the arrows drive forward, to both sides and back, and the lights go on', async ({ page }) => {
  const wrong = await down(page), touch = await fingers(page); await page.evaluate(() => (window as unknown as { page: { visit: () => { jeep: () => void } } }).page.visit().jeep()); await expect(page.locator('.arrow')).toHaveCount(4); await page.waitForTimeout(700)
  const at = async (way: string) => middle(page, `.arrow.${way}`), up = await at('up'), back = await at('down'), left = await at('left'), right = await at('right'), bar = () => page.evaluate(() => (window as unknown as { page: { visit: () => { heading: () => number } } }).page.visit().heading()), side = (a: number, b: number) => ((b - a + 540) % 360) - 180
  await touch.down(1, up.x, up.y); await expect.poll(async () => (await state(page)).kmh, { timeout: 10_000 }).toBeGreaterThan(12)
  // Back brakes first, and then it goes back. Not for long: a tree stands 7 m behind.
  const kmh = async () => (await state(page)).kmh, soon = { timeout: 10_000, intervals: [60] }; await touch.up(1); await touch.down(1, back.x, back.y); await expect.poll(kmh, soon).toBeLessThan(4); await expect.poll(kmh, soon).toBeGreaterThan(6); await touch.up(1)
  await touch.down(1, up.x, up.y); await page.waitForTimeout(2500); let was = await bar(); await touch.down(2, right.x, right.y); await page.waitForTimeout(900); await page.screenshot({ path: 'shots/phone-steer.png' }); await touch.up(2); expect(side(was, await bar())).toBeGreaterThan(4); await page.waitForTimeout(700)
  was = await bar(); await touch.down(2, left.x, left.y); await page.waitForTimeout(900); await touch.up(2); expect(side(was, await bar())).toBeLessThan(-4); await touch.up(1)
  const lamps = (await state(page)).lamps; await page.getByRole('button', { name: 'Lights' }).tap(); await expect.poll(async () => (await state(page)).lamps).toBe(!lamps); await page.getByRole('button', { name: 'Get out' }).tap(); await expect(page.locator('.stick')).toHaveCount(1); await expect(page.locator('.arrow')).toHaveCount(0); expect(wrong).toEqual([])
})

/** All that can be touched or has to be read, with its place on the screen. What is scrolled out of its panel, or faded away, is not there. */
const things = (page: Page) => page.evaluate(() => {
  const out: { name: string; group: string; touch: boolean; x: number; y: number; r: number; b: number }[] = []
  const add = (e: Element, group: string, touch: boolean) => {
    const box = e.getBoundingClientRect(), style = getComputedStyle(e); if (box.width < 1 || box.height < 1 || style.visibility === 'hidden' || e.closest('[inert]')) return
    for (let p: Element | null = e; p; p = p.parentElement) if (+getComputedStyle(p).opacity === 0) return
    let [x, y, r, b] = [box.left, box.top, box.right, box.bottom]; const panel = e.parentElement?.closest('.panel')?.getBoundingClientRect(); if (panel) { x = Math.max(x, panel.left); y = Math.max(y, panel.top); r = Math.min(r, panel.right); b = Math.min(b, panel.bottom); if (r - x < 1 || b - y < 1) return }
    out.push({ name: (e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 30) || e.className.toString(), group, touch, x, y, r, b })
  }
  for (const e of document.querySelectorAll('.all button, .all a, .all label, .all input, .ask button, .ask input, .map canvas')) if (!(e.matches('input') && e.closest('label'))) add(e, e.closest('.panel') ? 'panel' : e.closest('.hint') ? 'hint' : e.closest('.map') ? 'map' : 'button', true)
  for (const [q, group] of [['.panel', 'panel'], ['.stick .base', 'stick'], ['.hints > .hint', 'hint'], ['.name p', 'name'], ['.speed', 'speed']]) for (const e of document.querySelectorAll(q)) if (!(group === 'hint' && e.closest('.panel'))) add(e, group, false)
  // Where the person stands, or the jeep.
  const w = innerWidth, h = innerHeight; out.push({ name: 'the person', group: 'person', touch: false, x: w / 2 - h * 0.1, y: h * 0.4, r: w / 2 + h * 0.1, b: h * 0.85 }); return out
})
async function apart(page: Page, what: string): Promise<void> {
  const all = await things(page), { width, height } = page.viewportSize()!, wrong: string[] = []
  for (const a of all) {
    if (a.x < -0.5 || a.y < -0.5 || a.r > width + 0.5 || a.b > height + 0.5) wrong.push(`${a.name} hangs over the edge`)
    for (const b of all) if (a !== b && a.name <= b.name && !(a.group === b.group && a.group !== 'button') && !(a.group === 'map' && b.group === 'map') && !([a, b].some((t) => t.group === 'person') && [a, b].some((t) => ['panel', 'map'].includes(t.group)))) { const x = Math.min(a.r, b.r) - Math.max(a.x, b.x), y = Math.min(a.b, b.b) - Math.max(a.y, b.y); if (x > 0.5 && y > 0.5) wrong.push(`${a.name} (${a.group}) lies on ${b.name} (${b.group}): ${x.toFixed(0)} x ${y.toFixed(0)}`) }
  }
  expect(wrong, what).toEqual([])
}
/** As large as a fingertip. Measured on the whole thing, also where a panel cuts it off. */
const small = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.all button, .all label, .all .panel a, .ask button, .map canvas')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map((e) => ({ name: (e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 30), w: (e as HTMLElement).offsetWidth, h: (e as HTMLElement).offsetHeight })).filter((b) => b.h < 44 || b.w < 44))

/** A finger pushes the panel up until its last line is seen, whatever there is in it. */
async function end(page: Page): Promise<boolean> {
  const box = (await page.locator('.panel').boundingBox())!, touch = await fingers(page), x = box.x + 8, seen = () => page.locator('.panel').evaluate((p) => p.scrollHeight - p.clientHeight - p.scrollTop < 2)
  for (let i = 0; i < 8 && !(await seen()); i++) { await touch.down(1, x, box.y + box.height - 20); for (let y = 1; y <= 8; y++) await touch.move(1, x, box.y + box.height - 20 - (y * (box.height - 90)) / 8); await touch.up(1); await page.waitForTimeout(250) }
  return seen()
}

// The last one: a moto g85 held sideways, with the bars of Chrome still on the screen, as measured on it.
for (const [width, height] of [[844, 390], [740, 360], [667, 375], [917, 268]]) test(`nothing lies on something else at ${width} x ${height}`, async ({ page }) => {
  test.setTimeout(120_000); await page.setViewportSize({ width, height })
  // An iPhone: room for its camera on both sides, and its bar below.
  if (width === 844) await (await page.context().newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { left: 47, right: 47, bottom: 21, top: 0 } } as never)
  const wrong = await open(page), look = async (what: string) => { await page.waitForTimeout(600); await page.screenshot({ path: `shots/phone-${width}-${what}.png` }); await apart(page, what); expect(await small(page), what).toEqual([]) }, panels = async (where: string, list: string[]) => { for (const panel of list) { await set(page, { panel }); await look(`${where}-${panel}`); expect(await end(page), `the end of ${panel}`).toBe(true) } await set(page, { panel: null }) }
  // Also with the row that is only there when the server has a key for Mapbox. Mapbox itself is never asked.
  await page.route('https://api.mapbox.com/**', () => {}); await set(page, { mapbox: { token: 'none', credit: { text: '© Mapbox © OpenStreetMap © Maxar Improve this map', links: [] } } })
  await page.evaluate(() => (window as Win).page.ui.set({ hint: { text: '10.09° north, 77.06° east', action: { label: 'Fly here', run() {} } } })); await look('earth'); await panels('earth', ['menu', 'places', 'settings', 'assets', 'credits'])
  await page.getByRole('button', { name: 'Fly here' }).count(); await page.evaluate(() => { const { page: p } = window as Win; p.ui.set({ asking: { place: { lat: 0, lon: 0 }, home: false }, hint: null }) }); await look('name'); await set(page, { asking: null })
  await page.evaluate(() => { const { page: p } = window as Win; p.ui.set({ day: true, quality: 'low' }); p.fly({ lat: 10.0889, lon: 77.0595 }) }); await skipped(page); await page.evaluate(() => (window as Win).page.ui.set({ name: 'Northern Outlet Road', hint: { text: 'It is night here now, 10:42 PM.', action: { label: 'Show it by day', run() {} } } })); await look('ground')
  await page.locator('.thumbs .show').tap(); await look('signs'); await expect(page.locator('.signs')).toHaveCount(0, { timeout: 7000 })
  await set(page, { sharp: true }); await look('ground-mapbox'); await panels('ground-mapbox', ['menu', 'settings', 'credits']); await set(page, { sharp: false })
  await set(page, { mic: 'on' }); await look('talking'); await page.waitForTimeout(4200); expect(await page.locator('.talk').evaluate((t) => getComputedStyle(t).opacity)).toBe('1'); await set(page, { mic: 'off' })
  await panels('ground', ['menu', 'places', 'settings', 'assets', 'friends', 'credits', 'weather']); await set(page, { bigMap: true }); await look('map'); await set(page, { bigMap: false, hint: null })
  await page.getByRole('button', { name: 'Menu' }).tap(); await page.getByRole('button', { name: 'Take the jeep' }).tap(); await expect(page.getByLabel('Speed')).toBeVisible(); await page.waitForTimeout(1500); await look('jeep'); await set(page, { sharp: true }); await look('jeep-mapbox'); await set(page, { sharp: false }); await panels('jeep', ['menu', 'weather']); await set(page, { bigMap: true }); await look('jeep-map'); expect(wrong).toEqual([])
})

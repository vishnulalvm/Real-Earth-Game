/** What an AI makes over its link works in the finished game, with the real server, for two people at once: a gun is taken and shot, an animal falls for both, a pet comes along, and somebody rides in a car that the other one drives. */
import { expect, test, type Browser, type Page } from '@playwright/test'
import { ready, skipped } from './page.help'
// @ts-expect-error The server has no types.
import { EXAMPLES } from '../server/mcp/examples.mjs'
// @ts-expect-error As above.
import { asking, newKey } from '../server/test/asking.mjs'

interface State { mode: string; kmh: number | null; fly: boolean; high: number | null; beside: boolean; take: boolean; gun: boolean; bag: string | null; scope: number; guest: string | null; offer: { name: string } | null; room: { friends: { id: number }[] } | null }
type Place = { lat: number; lon: number }
interface Point { x: number; y: number; z: number }
type Win = typeof window & { page: { fly: (p: Place) => void; ui: { get: () => State }; visit: () => { here: () => Place; heading: () => number; beside: (id: number) => boolean; numbers: () => Record<string, string>; camera: { position: Point & { clone: () => Point }; getWorldDirection: (to: unknown) => Point }; scene: { getObjectByName: (n: string) => { children: { type: string; visible: boolean; position: Point; rotation: { y: number } }[] } | undefined } } } }
interface Said { said: string; bad: boolean; id: string }
const AT = { lat: 10.77, lon: 76.74 }, metres = (a: Place, b: Place) => Math.hypot((a.lat - b.lat) * 111_320, (a.lon - b.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180))

/** What the players of a test made. It goes away again, also when the test failed: the next one begins at the same place. */
const made: (() => Promise<unknown>)[] = []
test.afterEach(async () => { await Promise.allSettled(made.splice(0).map((f) => f())) })

async function player(browser: Browser, base: string, name: string) {
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 })).newPage(), wrong: string[] = [], key = newKey() as string, link = newKey() as string, ai = asking(base); page.on('pageerror', (e) => wrong.push(e.message))
  await page.addInitScript(([name, key]) => { localStorage.setItem('settings', JSON.stringify({ called: name, always: true, quality: 'low' })); localStorage.setItem('walked', '1'); localStorage.setItem('my-key', key) }, [name, key]); await page.goto('/'); await ready(page); await ai.page(link, '', undefined, { 'My-Key': key })
  const ui = () => page.evaluate(() => (window as Win).page.ui.get()), here = () => page.evaluate(() => (window as Win).page.visit().here())
  const tool = async (n: string, q: object): Promise<Said> => { const m: Said = await ai.tool(link, n, q); if (n === 'make_asset' && !m.bad) made.push(() => ai.tool(link, 'remove_asset', { id: m.id })); return m }
  return {
    page, wrong, ui, here, tool, press: (k: string) => page.keyboard.press(k), async hold(k: string, s: number) { await page.keyboard.down(k); await page.waitForTimeout(s * 1000); await page.keyboard.up(k) },
    async down() { await page.evaluate((p) => { (window as Win).page.fly(p) }, AT); await page.waitForFunction(() => (window as Win).page.ui.get().mode === 'flying'); await skipped(page) },
    /** An AI makes the sample of the guide, and puts it so many metres ahead and to the right of where the visitor looks. */
    async put(kind: string, far: number, right = 0, turn = 0): Promise<string> {
      const m = await tool('make_asset', EXAMPLES[kind]); expect(m.bad, m.said).toBe(false); const at = await page.evaluate(([far, right]) => { const v = (window as Win).page.visit(), p = v.here(), h = v.heading(), a = (h * Math.PI) / 180, e = Math.sin(a) * far + Math.cos(a) * right, n = Math.cos(a) * far - Math.sin(a) * right; return { lat: p.lat + n / 111_320, lon: p.lon + e / (111_320 * Math.cos((p.lat * Math.PI) / 180)), turn: h } }, [far, right]), r = await tool('place_asset', { public: true, id: m.id, lat: at.lat, lon: at.lon, turn: (at.turn + turn) % 360 }); expect(r.bad, r.said).toBe(false); return m.id
    },
    living: () => living(page),
  }
}
/** The animals that live on this page, in metres from the visitor, and where they are on the map. */
const living = (page: Page) => page.evaluate(() => { const v = (window as Win).page.visit(), h = v.here(), [x, y, z] = v.numbers()['person at'].split(', ').map(Number); return (v.scene.getObjectByName('living things')?.children ?? []).filter((o) => o.visible).map((o) => ({ dx: o.position.x - x, dy: o.position.y - y, dz: o.position.z - z, /* where it looks */ fx: -Math.sin(o.rotation.y), fz: -Math.cos(o.rotation.y), lat: h.lat - (o.position.z - z) / 111_320, lon: h.lon + (o.position.x - x) / (111_320 * Math.cos((h.lat * Math.PI) / 180)) })) })
const fallen = (page: Page) => page.evaluate(() => (window as Win).page.visit().numbers()['living things'])
/** Turns the eyes there by dragging, as one does with a mouse. */
async function aim(page: Page, dx: number, dz: number, up: number): Promise<void> {
  for (let i = 0; i < 8; i++) {
    const d = await page.evaluate(([dx, dz, up]) => { const v = (window as Win).page.visit(), [x, y, z] = v.numbers()['person at'].split(', ').map(Number), c = v.camera, p = c.position, t = { x: x + dx - p.x, y: y + up - p.y, z: z + dz - p.z }, w = c.getWorldDirection(p.clone()), turn = Math.atan2(t.x, -t.z) - Math.atan2(w.x, -w.z); return { yaw: Math.atan2(Math.sin(turn), Math.cos(turn)), pitch: Math.asin(t.y / Math.hypot(t.x, t.y, t.z)) - Math.asin(w.y) } }, [dx, dz, up]); if (Math.abs(d.yaw) < 0.008 && Math.abs(d.pitch) < 0.008) return
    const x = Math.max(-400, Math.min(400, d.yaw / 0.0024)), y = Math.max(-200, Math.min(200, -d.pitch / 0.0024)); await page.mouse.move(480, 260); await page.mouse.down(); await page.mouse.move(484 + x / 2, 260 + y / 2, { steps: 3 }); await page.mouse.move(480 + x, 260 + y, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(300)
  }
}

test('what an AI makes is shot, lives, comes along and is driven, for two people at once', async ({ browser, baseURL }) => {
  test.setTimeout(240_000); const a = await player(browser, baseURL!, 'Anu'), b = await player(browser, baseURL!, 'Ravi'); await a.down(); await b.down(); await b.hold('KeyS', 1)

  // A gun is taken into the hand, and the animal that it hits falls on both pages.
  await a.put('gun', 1.6); const cow = await a.put('animal', 13, -1, 90); await expect.poll(async () => (await a.ui()).take, { timeout: 30_000 }).toBe(true); await a.press('KeyE'); await expect.poll(async () => (await a.ui()).gun).toBe(true); for (const p of [a, b]) await expect.poll(async () => (await p.living()).length, { timeout: 30_000 }).toBe(1)
  // One page moves it and the other one follows. Which one that is, is open: the one that had it first.
  await expect.poll(async () => (await Promise.all([a, b].map((p) => fallen(p.page)))).map((s) => s.split(' moved')[0]).sort().join(' | '), { timeout: 15_000 }).toBe('1, 0 | 1, 1'); const [far] = await a.living(), [same] = await b.living(); expect(metres(far, same)).toBeLessThan(3)
  // It walks, so one may miss it: one aims at the heart. What lies stays where it is.
  let lies = false; for (let i = 0; i < 9 && !lies; i++) { const [c] = await a.living(); await aim(a.page, c.dx + c.fx * 0.4, c.dz + c.fz * 0.4, c.dy + 0.86); await a.press('KeyF'); await a.page.waitForTimeout(1500); const [was] = await a.living(); await a.page.waitForTimeout(1500); const [is] = await a.living(); lies = Math.hypot(was.dx - is.dx, was.dz - is.dz) < 0.01 && Math.abs(is.dy - was.dy) < 0.01 }
  await a.page.screenshot({ path: 'shots/living-gun.png' }); await b.page.screenshot({ path: 'shots/living-gun-other.png' }); expect(lies).toBe(true); const [down] = await a.living(), [there] = await b.living(); expect(metres(down, there)).toBeLessThan(1.6)
  // After 20 seconds it fades on both.
  for (const p of [a, b]) await expect.poll(async () => (await p.living()).length, { timeout: 40_000 }).toBe(0)
  await a.press('KeyE'); await expect.poll(async () => (await a.ui()).gun).toBe(false); expect((await a.tool('remove_asset', { id: cow })).bad).toBe(false)

  // A pet goes where its owner goes, and the other one sees it at the same place.
  await a.put('pet', 4, 1); for (const p of [a, b]) await expect.poll(async () => (await p.living()).length, { timeout: 30_000 }).toBe(1); const from = await a.here(); await a.page.keyboard.down('ShiftLeft'); await a.hold('KeyS', 5); await a.page.keyboard.up('ShiftLeft'); expect(metres(from, await a.here())).toBeGreaterThan(12)
  await expect.poll(async () => Math.hypot((await a.living())[0].dx, (await a.living())[0].dz), { timeout: 20_000 }).toBeLessThan(5); await a.page.waitForTimeout(2500); expect(metres((await a.living())[0], (await b.living())[0])).toBeLessThan(2); await a.page.screenshot({ path: 'shots/living-pet.png' })

  // One drives, the other one gets a seat and comes along. Then it stands at the new place for both.
  await a.put('car', 5, 2.4); await expect.poll(async () => { const u = await a.ui(); if (!u.beside || u.take) await a.hold('KeyW', 0.3); return u.beside && !u.take }, { timeout: 40_000 }).toBe(true); await a.press('KeyE'); await expect.poll(async () => (await a.ui()).kmh).toBe(0)
  await b.page.evaluate(() => { const v = (window as Win).page; v.visit().beside(v.ui.get().room!.friends[0].id) }); await expect.poll(async () => (await b.ui()).offer?.name, { timeout: 15_000 }).toBe('Anu'); await b.press('KeyE'); await expect.poll(async () => (await b.ui()).guest).toBe('Anu')
  const start = await a.here(); await a.hold('KeyW', 3); await b.page.screenshot({ path: 'shots/living-car.png' }); await a.hold('Space', 2); expect(metres(start, await a.here())).toBeGreaterThan(8); await b.page.waitForTimeout(800); expect(metres(await a.here(), await b.here())).toBeLessThan(4)
  await a.press('KeyE'); await expect.poll(async () => (await b.ui()).guest).toBeNull(); await expect.poll(async () => (await b.ui()).beside, { timeout: 15_000 }).toBe(true); expect([a.wrong, b.wrong]).toEqual([[], []]); await a.page.context().close(); await b.page.context().close()
})

test('private only its owner sees it, public everybody, and removed nobody', async ({ browser, baseURL }) => {
  test.setTimeout(150_000); const a = await player(browser, baseURL!, 'Anu'), b = await player(browser, baseURL!, 'Ravi'); await Promise.all([a.down(), b.down()]); const things = (p: typeof a) => p.page.evaluate(() => (window as Win).page.visit().numbers()['things here']), button = (name: string | RegExp) => a.page.getByRole('button', { name })
  const at = await a.here(), m = await a.tool('make_asset', { name: 'Red box', what: 'furniture', parts: [{ shape: 'box', size: [0.8, 0.8, 0.8], at: [0, 0.4, 0], color: '#c02020' }] }), asks = await a.tool('place_asset', { id: m.id, lat: at.lat + 0.00006, lon: at.lon }); expect(asks.bad).toBe(true); expect(asks.said).toContain('Public or private?')
  const before = await things(b), put = await a.tool('place_asset', { id: m.id, lat: at.lat + 0.00006, lon: at.lon, public: false }); expect(put.bad, put.said).toBe(false); await expect.poll(() => things(a), { timeout: 20_000 }).toBe('1 of 1'); await b.page.waitForTimeout(13_000); expect(await things(b)).toBe(before)
  // It is made public where it stands: the other one sees it by themselves, without loading the page again.
  await button('Menu').click(); await button('My assets').click(); await a.page.locator('.panel').getByRole('button', { name: /^Red box/ }).click(); await button('Make it public').click(); await expect(a.page.getByText('is public now. Everybody who comes there sees it.')).toBeVisible(); await expect.poll(() => things(b), { timeout: 20_000 }).toBe('1 of 1')
  await button(/^Remove .* from there$/).click(); await expect(a.page.getByText('It is still in "My assets".')).toBeVisible(); await expect.poll(() => things(b), { timeout: 20_000 }).toBe('0 of 0'); await expect(button('Put it here')).toBeVisible(); expect([a.wrong, b.wrong]).toEqual([[], []]); await a.page.context().close(); await b.page.context().close()
})

test('a gun: the scope, the bag, and who drops it leaves it for others', async ({ browser, baseURL }) => {
  test.setTimeout(150_000); const a = await player(browser, baseURL!, 'Anu'), b = await player(browser, baseURL!, 'Ravi'); await a.down(); await b.down(); const is = (p: typeof a, k: keyof State) => expect.poll(async () => (await p.ui())[k], { timeout: 30_000 }), meet = () => b.page.evaluate(() => { const v = (window as Win).page; return v.visit().beside(v.ui.get().room!.friends[0].id) })
  await a.put('gun', 1.6); await is(a, 'take').toBe(true); await a.press('KeyE'); await is(a, 'gun').toBe(true)

  // The scope: the keys, the wheel, the right button, and the large button of the page.
  await a.press('KeyZ'); await is(a, 'scope').toBe(4); await expect(a.page.locator('.scope')).toBeVisible(); await a.page.mouse.move(480, 270); await a.page.mouse.wheel(0, -300); await is(a, 'scope').toBeGreaterThan(6); await a.press('KeyF'); await a.page.screenshot({ path: 'shots/gun-scope.png' }); await a.page.mouse.click(480, 270, { button: 'right' }); await is(a, 'scope').toBe(0); await expect(a.page.locator('.scope')).toHaveCount(0)

  // In the bag nobody sees it, and nobody else can take it. Out of it, and down: now the other one can.
  await a.press('KeyB'); await is(a, 'bag').toBeTruthy(); await is(a, 'gun').toBe(false); expect(await meet()).toBe(true); await b.page.waitForTimeout(4000); expect((await b.ui()).take).toBe(false); await a.page.screenshot({ path: 'shots/gun-bag.png' })
  await a.page.getByRole('button', { name: /out of the bag/ }).click(); await is(a, 'gun').toBe(true); await is(a, 'bag').toBeNull(); await a.press('KeyE'); await is(a, 'gun').toBe(false); await expect(a.page.getByText('Others can take it.')).toBeVisible(); await is(b, 'take').toBe(true); await b.press('KeyE'); await is(b, 'gun').toBe(true); await is(a, 'take').toBe(false); await a.page.waitForTimeout(1500); await a.page.screenshot({ path: 'shots/gun-taken.png' })
  // It is not theirs, so it goes back to where the owner put it.
  await b.press('KeyE'); await is(b, 'gun').toBe(false); await is(a, 'take').toBe(true); expect([a.wrong, b.wrong]).toEqual([[], []]); await a.page.context().close(); await b.page.context().close()
})

test('a small helicopter: one flies it, a friend comes along, and they get out on the ground. A large one only stands there', async ({ browser, baseURL }) => {
  test.setTimeout(240_000); const a = await player(browser, baseURL!, 'Anu'), b = await player(browser, baseURL!, 'Ravi'); await a.down(); await b.down(); const is = (p: typeof a, k: keyof State, s = 30) => expect.poll(async () => (await p.ui())[k], { timeout: s * 1000 })
  // The AI is told in plain words what it has to tell the player.
  const large: Said = await a.tool('make_asset', { ...EXAMPLES.helicopter, name: 'Army helicopter', length: 18 }); expect(large.bad).toBe(false); expect(large.said).toMatch(/only stands there\. It is too large to fly.*TELL THE PLAYER THIS: large aircraft do not fly here/)

  await a.put('helicopter', 4); await expect.poll(async () => { const u = await a.ui(); if (!u.beside) await a.hold('KeyW', 0.3); return u.beside && u.fly }, { timeout: 40_000 }).toBe(true); await expect(a.page.getByRole('button', { name: 'Fly (E)' })).toBeVisible(); await a.press('KeyE'); await is(a, 'high').toBe(0)
  await b.page.evaluate(() => { const v = (window as Win).page; v.visit().beside(v.ui.get().room!.friends[0].id) }); await expect.poll(async () => (await b.ui()).offer?.name, { timeout: 20_000 }).toBe('Anu'); await b.press('KeyE'); await is(b, 'guest').toBe('Anu')

  // Up, on, and nobody gets out in the air.
  const from = await a.here(); await a.page.keyboard.down('Space'); await expect.poll(async () => (await a.ui()).high!, { timeout: 30_000 }).toBeGreaterThan(12); await a.page.keyboard.up('Space'); await a.hold('KeyW', 4); expect(metres(from, await a.here())).toBeGreaterThan(15); await a.page.screenshot({ path: 'shots/fly-helicopter.png' }); await b.page.screenshot({ path: 'shots/fly-helicopter-guest.png' })
  await b.page.waitForTimeout(1000); expect(metres(await a.here(), await b.here())).toBeLessThan(8); await a.press('KeyE'); await b.press('KeyE'); await a.page.waitForTimeout(800); expect((await a.ui()).high).toBeGreaterThan(5); expect((await b.ui()).guest).toBe('Anu')

  // Down, and out. Now it stands there for both.
  await a.page.keyboard.down('ShiftLeft'); await is(a, 'high', 60).toBe(0); await a.page.keyboard.up('ShiftLeft'); await expect.poll(async () => { await a.press('KeyE'); await a.page.waitForTimeout(700); return (await a.ui()).kmh }, { timeout: 20_000 }).toBeNull(); await is(b, 'guest').toBeNull(); await expect.poll(async () => (await b.ui()).beside && (await b.ui()).fly, { timeout: 20_000 }).toBe(true)
  expect([a.wrong, b.wrong]).toEqual([[], []]); await a.page.context().close(); await b.page.context().close()
})

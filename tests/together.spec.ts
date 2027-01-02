/** Two people on the finished page. Without any link they land at the same place, see each other and talk. And friends with a link find each other. */
import { expect, test, type Browser, type Page } from '@playwright/test'
import { ready, skipped } from './page.help'
import { pretend, type Made } from './world.help'
// @ts-expect-error The server has no types.
import { EXAMPLES } from '../server/mcp/examples.mjs'

interface Someone { id: number; name: string; far: number | null; away: boolean; friend: boolean; colour: string }
interface State { room: { line: string; link: string | null; colour: string; friends: Someone[] } | null; mode: string; mic: string; heard: string | null; view: string; kmh: number | null; guest: string | null; offer: { name: string } | null; beside: boolean; bike: boolean }
interface Sprite { isSprite?: boolean; visible: boolean; renderOrder: number; material: { opacity: number } }
type Place = { lat: number; lon: number }
type Win = typeof window & { said: (words: string, final?: boolean) => void; page: { back: () => void; fly: (p: Place) => void; visit: () => { jeep: () => void; ride: () => void; here: () => Place; nextView: () => void; heading: () => number; before: (p: Place & { turn: number }, deep: number) => boolean; beside: (id: number) => boolean; scene: { children: Sprite[]; traverseVisible: (see: (o: { isSkinnedMesh?: boolean }) => void) => void } } | null; ui: { get: () => State; set: (s: Record<string, unknown>) => void } } }
const state = (p: Page) => p.evaluate(() => (window as Win).page.ui.get()), people = async (p: Page) => (await state(p)).room?.friends ?? [], here = (p: Page) => p.evaluate(() => (window as Win).page.visit()!.here())
/** So many speech bubbles one can read just now. Names are drawn in an order below theirs. */
const bubbles = (p: Page) => p.evaluate(() => (window as Win).page.visit()!.scene.children.filter((o) => o.isSprite && o.visible && o.renderOrder > 8 && o.material.opacity > 0.9).length)
/** So many people one sees, oneself too. */
const bodies = (p: Page) => p.evaluate(() => { let n = 0; (window as Win).page.visit()!.scene.traverseVisible((o) => { if (o.isSkinnedMesh) n++ }); return n })
const metres = (a: Place, b: Place) => Math.hypot((a.lat - b.lat) * 111_195, (a.lon - b.lon) * 111_195 * Math.cos((a.lat * Math.PI) / 180))

interface Open { page: Page; wrong: string[]; asked: string[]; lines: () => number }
/** The speech program of the browser is only pretended: the test says what it hears. */
async function open(browser: Browser, url: string, name: string, size = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 }, first?: (page: Page) => Promise<void>): Promise<Open> {
  const page = await (await browser.newContext(size)).newPage(), wrong: string[] = [], asked: string[] = []; let lines = 0
  page.on('pageerror', (e) => wrong.push(e.message)); page.on('request', (r) => asked.push(r.url())); page.on('websocket', (w) => { asked.push(w.url()); lines++; w.on('close', () => { lines-- }) })
  await page.addInitScript((name) => {
    localStorage.setItem('settings', JSON.stringify({ called: name, always: true, quality: 'low', speaks: 'ml-IN' })); localStorage.setItem('walked', '1')
    let now: { onstart?: () => void; onend?: () => void; onresult?: (e: unknown) => void } | null = null, results: unknown[] = []
    class Pretend { start() { now = this as never; results = []; setTimeout(() => now?.onstart?.(), 30) } stop() { setTimeout(() => (this as unknown as { onend?: () => void }).onend?.(), 30) } abort() { this.stop() } }
    Object.assign(window, { SpeechRecognition: Pretend, webkitSpeechRecognition: Pretend, said: (words: string, final = false) => { const all = [...results, Object.assign([{ transcript: words, confidence: final ? 0.9 : 0.4 }], { isFinal: final })]; if (final) results = all; now?.onresult?.({ results: all }) } })
  }, name); await first?.(page); await page.goto(url); await ready(page); return { page, wrong, asked, lines: () => lines }
}
async function down(o: Open, p: Place): Promise<void> { await o.page.evaluate((p) => { void (window as Win).page.fly(p) }, p); await o.page.waitForFunction(() => (window as Win).page.ui.get().mode === 'flying'); expect(o.lines()).toBe(0); await skipped(o.page) }
const say = (p: Page, words: string, final = false) => p.evaluate(([w, f]) => (window as Win).said(w as string, f as boolean), [words, final] as const)

test('two strangers land at the same place, see each other, and read what the other says', async ({ browser }) => {
  test.setTimeout(120_000); const at = { lat: 10.0889, lon: 77.0595 }, a = await open(browser, '/', 'Anu'), b = await open(browser, '/', 'രവി'); expect(a.lines() + b.lines()).toBe(0)
  await down(a, at); await expect.poll(async () => (await state(a.page)).room?.line).toBe('in'); await down(b, at); await expect(b.page.getByText(/Anu is near\. They see you and read what you say\./)).toBeVisible({ timeout: 5000 })
  await expect.poll(async () => (await people(a.page)).map((f) => [f.name, f.friend])).toEqual([['രവി', false]]); await expect.poll(async () => (await people(b.page))[0]?.far).not.toBeNull()
  // Not one inside of the other, and each is seen in the colour that they know of themselves.
  const apart = metres(await here(a.page), await here(b.page)); expect(apart).toBeGreaterThan(1.1); expect(apart).toBeLessThan(12); expect((await people(a.page))[0].colour).toBe((await state(b.page)).room!.colour)
  for (const p of [a.page, b.page]) await expect.poll(() => bodies(p), { timeout: 20_000 }).toBe(2)

  const speak = a.page.getByRole('button', { name: 'Speak', exact: true }), stop = a.page.getByRole('button', { name: 'Stop speaking' }); await expect(speak).toHaveAttribute('aria-pressed', 'false'); await speak.click(); await expect(stop).toHaveAttribute('aria-pressed', 'true'); await expect.poll(async () => (await state(a.page)).mic).toBe('on')
  expect([await bubbles(a.page), await bubbles(b.page)]).toEqual([0, 0]); await say(a.page, 'നമസ്കാരം'); await say(a.page, 'നമസ്കാരം രവി, സുഖമാണോ?'); await expect.poll(() => bubbles(b.page)).toBe(1); await expect.poll(() => bubbles(a.page)).toBe(1)
  await say(a.page, 'നമസ്കാരം രവി, സുഖമാണോ? Shall we go down to the river together and look at the tea gardens 🌿', true); await b.page.waitForTimeout(900); await a.page.screenshot({ path: 'shots/talk-speaker.png' }); await b.page.screenshot({ path: 'shots/talk-reader.png' })
  // Both talk at once: two bubbles, and none lies over the other.
  await b.page.getByRole('button', { name: 'Speak', exact: true }).click(); await expect.poll(async () => (await state(b.page)).mic).toBe('on'); await say(a.page, 'It is not far', true); await say(b.page, 'Yes, let us go', true); await expect.poll(() => bubbles(a.page)).toBe(2); await expect.poll(() => bubbles(b.page)).toBe(2); await a.page.waitForTimeout(600); await a.page.screenshot({ path: 'shots/talk-both.png' })
  // Through the eyes there is no head, so one's own words stand below.
  await a.page.evaluate(() => (window as Win).page.visit()!.nextView()); await a.page.waitForTimeout(3200); await say(a.page, 'Then come with me', true); await expect(a.page.locator('.mine p')).toHaveText('Then come with me'); await a.page.waitForTimeout(700); await a.page.screenshot({ path: 'shots/talk-eyes.png' })
  await stop.click(); await expect(speak).toBeVisible(); await expect.poll(async () => (await bubbles(a.page)) + (await bubbles(b.page)), { timeout: 15_000 }).toBe(0); await expect(a.page.locator('.mine p')).toHaveCount(0)

  // Back to the Earth: the microphone is off, the connection is closed, and the other one sees that somebody has gone.
  await b.page.evaluate(() => (window as Win).page.back()); await expect.poll(async () => (await people(a.page)).length).toBe(0); await expect.poll(() => b.lines()).toBe(0); expect((await state(b.page)).mic).toBe('off'); expect((await state(b.page)).room).toBeNull(); await b.page.waitForTimeout(1200); expect(b.lines()).toBe(0)
  expect([a.wrong, b.wrong]).toEqual([[], []]); await a.page.context().close(); await b.page.context().close()
})

test('friends meet by a link, see each other walk and drive, and leave again', async ({ browser }) => {
  test.setTimeout(120_000); const a = await open(browser, '/', 'Wasde'); await down(a, { lat: 10.7745, lon: 76.6545 })
  await a.page.getByRole('button', { name: 'Menu' }).click(); await a.page.getByRole('button', { name: 'People near you' }).click(); await expect(a.page.getByText('Nobody is near just now.')).toBeVisible(); await a.page.getByRole('button', { name: 'Make a link for friends' }).click(); await expect.poll(async () => (await state(a.page)).room?.link).toBeTruthy()
  const link = (await state(a.page)).room!.link!; await expect(a.page.getByLabel('The link for your friends')).toHaveValue(link); await a.page.screenshot({ path: 'shots/talk-panel.png' })

  // Who opens the link lands beside the friend. The name is known already, so it only wants one tap.
  const b = await open(browser, link, 'Mia'); expect(b.lines()).toBe(0); await b.page.getByRole('button', { name: 'Fly', exact: true }).click({ timeout: 20_000 }); await skipped(b.page)
  await expect.poll(async () => (await people(b.page)).map((f) => [f.name, f.friend])).toEqual([['Wasde', true]]); await expect.poll(async () => (await people(a.page)).map((f) => [f.name, f.friend])).toEqual([['Mia', true]]); await expect.poll(async () => (await people(b.page))[0].far).not.toBeNull(); expect((await state(a.page)).room!.colour).not.toBe((await state(b.page)).room!.colour)
  await a.page.evaluate(() => (window as Win).page.ui.set({ panel: null })); const far = async () => (await people(b.page))[0].far!, before = await far(); await a.page.keyboard.down('Shift'); await a.page.keyboard.down('s'); await a.page.waitForTimeout(3000); await a.page.keyboard.up('s'); await a.page.keyboard.down('w'); await a.page.waitForTimeout(500); await a.page.keyboard.up('w'); await a.page.keyboard.up('Shift')
  await expect.poll(async () => Math.abs((await far()) - before)).toBeGreaterThanOrEqual(5); await a.page.evaluate(() => (window as Win).page.visit()!.jeep()); await a.page.waitForTimeout(1200); await b.page.screenshot({ path: 'shots/talk-jeep.png' }); await a.page.evaluate(() => (window as Win).page.visit()!.ride())
  // To the friend with one tap: afterwards both stand beside each other.
  await b.page.evaluate(() => (window as Win).page.ui.set({ panel: 'friends' })); await b.page.getByRole('button', { name: /Wasde/ }).click(); await expect.poll(far).toBeLessThanOrEqual(5)

  // The place and the room stand behind the # only, so no address that the server sees has them.
  const [, lat, lon, code] = /at=([\d.]+),([\d.]+)&with=(\w+)/.exec(link)!; for (const u of [...a.asked, ...b.asked].map((s) => s.split('#')[0])) for (const secret of [code, lat.slice(0, -1), lon.slice(0, -1)]) expect(u).not.toContain(secret)
  // Without the room they are two people who stand near each other.
  await b.page.evaluate(() => (window as Win).page.ui.set({ panel: 'friends' })); await b.page.getByRole('button', { name: 'Leave your friends' }).click(); await expect.poll(async () => (await people(a.page)).map((f) => f.friend)).toEqual([false]); expect((await state(b.page)).room!.link).toBeNull(); expect(new URL(b.page.url()).hash).toBe('')
  expect([a.wrong, b.wrong]).toEqual([[], []]); await a.page.context().close(); await b.page.context().close()
})

test('one drives the jeep and the other rides along: gets in, sees the way, talks, and gets out', async ({ browser }) => {
  test.setTimeout(150_000); const at = { lat: 10.77392, lon: 76.65531 }, [a, b] = await Promise.all([open(browser, '/', 'Ravi'), open(browser, '/', 'Mia')]); await down(a, at); await down(b, at); await expect.poll(async () => (await people(b.page)).map((f) => f.name)).toEqual(['Ravi'])
  const join = b.page.getByRole('button', { name: 'Ride with Ravi' }), hint = (o: Open, words: string) => expect(o.page.getByText(words)).toBeVisible({ timeout: 5000 }), apart = async () => metres(await here(a.page), await here(b.page)), goTo = (id: number) => b.page.evaluate((id) => (window as Win).page.visit()!.beside(id), id)
  // Nobody can sit with who walks. In the jeep there is a seat.
  await b.page.waitForTimeout(500); await expect(join).toHaveCount(0); await a.page.evaluate(() => (window as Win).page.visit()!.jeep()); await expect.poll(async () => (await state(a.page)).kmh).toBe(0); await b.page.waitForTimeout(1200); await goTo((await people(b.page))[0].id)
  await expect(join).toBeVisible(); await b.page.screenshot({ path: 'shots/ride-offer.png' })
  // A sign without words. It belongs to the seat: when one looks to another side, it goes along with the jeep.
  expect(await join.innerText()).toBe('E'); const sign = async () => { const q = (await join.boundingBox())!; return q.x + q.width / 2 }, old = await sign(); await b.page.mouse.move(420, 200); await b.page.mouse.down(); await b.page.mouse.move(820, 200, { steps: 12 }); await b.page.mouse.up(); await expect.poll(async () => Math.abs((await sign()) - old)).toBeGreaterThan(60)
  await join.click(); await hint(a, 'Mia rides with you.'); await expect.poll(async () => (await state(b.page)).guest).toBe('Ravi'); await expect(join).toHaveCount(0)
  for (const p of [a.page, b.page]) await expect.poll(() => bodies(p), { timeout: 15_000 }).toBe(2)

  // The driver drives, and the other one goes along. Their own keys move nothing.
  const from = await here(a.page); await b.page.keyboard.down('s'); await a.page.keyboard.down('w'); await a.page.waitForTimeout(3500); expect((await state(b.page)).kmh!).toBeGreaterThan(8); expect(await apart()).toBeLessThan(9); await Promise.all([a, b].map((o, i) => o.page.screenshot({ path: `shots/ride-${i ? 'guest' : 'driver'}.png` })))
  await a.page.keyboard.up('w'); await b.page.keyboard.up('s'); await a.page.keyboard.down(' '); await expect.poll(async () => (await state(a.page)).kmh, { timeout: 10_000 }).toBe(0); await a.page.keyboard.up(' '); await expect.poll(apart).toBeLessThan(1.5); expect(metres(from, await here(b.page))).toBeGreaterThan(8)
  for (const o of [a, b]) { await o.page.getByRole('button', { name: 'Speak', exact: true }).click(); await expect.poll(async () => (await state(o.page)).mic).toBe('on') } await say(a.page, 'hi bro what\'s up, where are you going?', true); await say(b.page, 'To the river, let us go', true); await expect.poll(() => bubbles(a.page)).toBe(2); await expect.poll(() => bubbles(b.page)).toBe(2)
  await a.page.waitForTimeout(700); await Promise.all([a, b].map((o, i) => o.page.screenshot({ path: `shots/ride-talk-${i ? 'guest' : 'driver'}.png` }))); await b.page.evaluate(() => (window as Win).page.visit()!.nextView()); await b.page.waitForTimeout(1300); await b.page.screenshot({ path: 'shots/ride-eyes.png' }); await b.page.evaluate(() => (window as Win).page.visit()!.nextView())

  // Out again beside it, and in again. When the driver gets out, the ride is over for both.
  await b.page.keyboard.press('e'); await hint(a, 'Mia has got out.'); await expect.poll(async () => (await state(b.page)).kmh).toBeNull(); const gap = await apart(); expect(gap).toBeGreaterThan(1); expect(gap).toBeLessThan(6)
  await expect(join).toBeVisible(); await b.page.keyboard.press('e'); await expect.poll(async () => (await state(b.page)).guest).toBe('Ravi'); await a.page.keyboard.press('e'); await hint(b, 'The ride with Ravi is over.'); await expect.poll(async () => (await state(b.page)).kmh).toBeNull(); await expect(join).toHaveCount(0); for (const p of [a.page, b.page]) await expect.poll(() => bodies(p)).toBe(2)
  expect([a.wrong, b.wrong]).toEqual([[], []]); await a.page.context().close(); await b.page.context().close()
})

/** Both have the same bus in their world, each on a server of their own that is only pretended. */
const BUS = { lat: 10.7740304, lon: 76.6553237, turn: 352.7 }
async function withBus(page: Page): Promise<void> {
  const world = await pretend(page); world.put(world.make(EXAMPLES.bus, { mine: false }), BUS)
  await page.route(/\/api\/things\/near\//, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ n: 1, owner: false, spots: world.spots, things: Object.fromEntries(world.things.map((t) => { const f = t.facts as Made['facts'] & { rider: unknown; life?: unknown }; return [t.id, { rev: 1, name: t.name, what: t.what, wide: f.size[2], high: f.size[1], size: f.size, triangles: f.triangles, bytes: t.glb.length, rider: f.rider, life: f.life ?? null, inside: false, card: null }] })) }) }))
}
/** Stands so many metres to the right and ahead of the middle of a thing that looks to `turn`. False: there is no room from any side. */
const stand = (p: Page, at: Place & { turn: number }, right: number, ahead: number) => p.evaluate(([at, right, ahead]) => {
  const v = (window as Win).page.visit()!, M = 111_319, k = Math.cos((at.lat * Math.PI) / 180), h = (at.turn * Math.PI) / 180, lat = at.lat + (Math.cos(h) * ahead - Math.sin(h) * right) / M, lon = at.lon + (Math.sin(h) * ahead + Math.cos(h) * right) / M / k
  for (const turn of [0, 90, 180, 270]) for (const far of [3.4, 4.65, 8.8]) { const a = (turn * Math.PI) / 180; v.before({ lat: lat - (Math.cos(a) * far) / M, lon: lon - (Math.sin(a) * far) / M / k, turn }, 0); const p = v.here(); if (Math.hypot((p.lat - lat) * M, (p.lon - lon) * M * k) < 0.4) return true } return false
}, [at, right, ahead] as const)

test('who stands beside a bus that somebody drives is offered a seat, also when it has moved only a little', async ({ browser }) => {
  test.setTimeout(240_000); const at = { lat: 10.77392, lon: 76.65531 }, slow = { timeout: 30_000 }, [a, b] = await Promise.all([open(browser, '/', 'Ravi', undefined, withBus), open(browser, '/', 'Mia', undefined, withBus)]); await down(a, at); await down(b, at); await expect.poll(async () => (await people(b.page)).map((f) => f.name), slow).toEqual(['Ravi'])
  // Ravi gets into the bus and drives it only a few metres, so that it still covers most of the spot where it stood.
  await expect.poll(async () => (await stand(a.page, BUS, 2.6, -1)) && (await a.page.waitForTimeout(700), (await state(a.page)).beside), slow).toBe(true); await a.page.keyboard.press('e'); await expect.poll(async () => (await state(a.page)).kmh, slow).toBe(0); expect((await state(a.page)).offer).toBeNull()
  const from = await here(a.page), gone = async () => metres(from, await here(a.page)); await a.page.keyboard.down('w'); await expect.poll(gone, { ...slow, intervals: [50] }).toBeGreaterThan(1.2); await a.page.keyboard.up('w'); await a.page.keyboard.down(' '); await expect.poll(async () => (await state(a.page)).kmh, slow).toBe(0); await a.page.keyboard.up(' '); expect(await gone()).toBeLessThan(6)
  const bus = { ...(await here(a.page)), turn: await a.page.evaluate(() => (window as Win).page.visit()!.heading()) }; await b.page.waitForTimeout(1500); await b.page.screenshot({ path: 'shots/bus-before.png' })
  // All around it Mia is offered the seat, and never the bus itself: that is with Ravi now. It does not stand at its old spot any more, where it was nearer than the seat behind it and was in the way.
  const found: string[] = []; for (const [right, ahead] of [[2, -4], [2, 0], [2, 4], [-2, -4], [-2, 0], [-2, 4], [0, -7], [0, -8]]) { if (!(await stand(b.page, bus, right, ahead))) { found.push(`${right} ${ahead}: no room`); continue } await b.page.waitForTimeout(800); const s = await state(b.page); found.push(`${right} ${ahead}: ${s.offer ? `with ${s.offer.name}` : s.beside ? 'the bus itself' : 'nothing'}`) }
  await b.page.screenshot({ path: 'shots/bus-offer.png' }); expect(found.filter((f) => !f.endsWith('with Ravi'))).toEqual([])
  // She gets in and rides along.
  await expect.poll(async () => (await stand(b.page, bus, 2, 0)) && (await b.page.waitForTimeout(700), (await state(b.page)).offer?.name), slow).toBe('Ravi'); await b.page.keyboard.press('e'); await expect.poll(async () => (await state(b.page)).guest, slow).toBe('Ravi'); await expect(a.page.getByText('Mia rides with you.')).toBeVisible(slow)
  await a.page.keyboard.down('w'); await expect.poll(async () => (await state(b.page)).kmh, slow).toBeGreaterThan(5); await b.page.screenshot({ path: 'shots/bus-guest.png' }); await a.page.keyboard.up('w'); await a.page.keyboard.down(' '); await expect.poll(async () => (await state(a.page)).kmh, slow).toBe(0); await a.page.keyboard.up(' '); await expect.poll(async () => metres(await here(a.page), await here(b.page)), slow).toBeLessThan(6)
  // Ravi gets out. The ride is over, and after a moment the bus stands in the world of Mia again, free for everybody.
  await a.page.keyboard.press('e'); await expect.poll(async () => (await state(b.page)).kmh, slow).toBeNull(); await expect.poll(async () => (await stand(b.page, BUS, 2.6, -1)) && (await b.page.waitForTimeout(700), (await state(b.page)).beside), slow).toBe(true); expect((await state(b.page)).offer).toBeNull()
  expect([a.wrong, b.wrong]).toEqual([[], []]); await a.page.context().close(); await b.page.context().close()
})

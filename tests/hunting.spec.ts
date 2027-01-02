/** A hunt in the finished game: a shot in the head with its slow motion, what is kept of it, a bear that fights back, and waking up at the road. */
import { expect, test, type Page } from '@playwright/test'
import { ready, skipped } from './page.help'
// @ts-expect-error The server has no types.
import { EXAMPLES } from '../server/mcp/examples.mjs'
// @ts-expect-error As above.
import { asking, newKey } from '../server/test/asking.mjs'

interface Point { x: number; y: number; z: number }
interface State { mode: string; take: boolean; gun: boolean; film: { title: string } | null; life: number | null; faint: boolean; bites: number; hint: { text: string } | null; hunt: { kills: number; shots: number; faints: number } }
interface Target { key: string; kind: string; x: number; y: number; z: number; yaw: number; tall: number; left: number; down: boolean; angry: boolean; head: Point; heart: Point }
type Win = typeof window & { page: { fly: (p: { lat: number; lon: number }) => void; ui: { get: () => State; set: (s: object) => void }; visit: () => { here: () => { lat: number; lon: number }; heading: () => number; show: (kind: string, far: number) => void; targets: () => Target[]; tilt: (x: number, y: number, dt: number) => void; camera: { position: Point & { clone: () => Point }; fov: number; getWorldDirection: (to: unknown) => Point } } } }

const ui = (page: Page) => page.evaluate(() => (window as Win).page.ui.get()), tried = (page: Page) => page.evaluate(() => (window as Win).page.visit().targets().find((t) => t.key.startsWith('wtry')) ?? null)
/** Looks at a part of the animal that was put there, and shoots. */
async function shoot(page: Page, part: 'head' | 'body'): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const off = await page.evaluate((part) => { const v = (window as Win).page.visit(), t = v.targets().find((o) => o.key.startsWith('wtry'))!, p = v.camera.position, g = part === 'head' ? t.head : { x: t.x - Math.sin(t.yaw) * t.tall * 0.3, y: t.y + t.tall * 0.75, z: t.z + Math.cos(t.yaw) * t.tall * 0.3 }, w = v.camera.getWorldDirection(p.clone()), x = g.x - p.x, y = g.y - p.y, z = g.z - p.z, a = Math.atan2(x, -z) - Math.atan2(w.x, -w.z), yaw = Math.atan2(Math.sin(a), Math.cos(a)), pitch = Math.asin(y / Math.hypot(x, y, z)) - Math.asin(w.y); v.tilt(yaw, -pitch, 1 / 60); return Math.hypot(yaw, pitch) * Math.hypot(x, z) }, part); if (off < 0.03) break; await page.waitForTimeout(50)
  }
  await page.keyboard.press('KeyF')
}

test('a shot in the head, what is kept of it, and a bear that is stronger', async ({ page, baseURL }) => {
  test.setTimeout(150_000); const wrong: string[] = [], key = newKey() as string, link = newKey() as string, ai = asking(baseURL); page.on('pageerror', (e) => wrong.push(e.message))
  await page.addInitScript((key) => { if (localStorage.getItem('walked')) return; localStorage.setItem('settings', JSON.stringify({ called: 'Anu', always: true, quality: 'low', calm: false })); localStorage.setItem('walked', '1'); localStorage.setItem('my-key', key) }, key); await page.goto('/'); await ready(page); await ai.page(link, '', undefined, { 'My-Key': key })
  await page.evaluate(() => { (window as Win).page.fly({ lat: 10.77, lon: 76.74 }) }); await page.waitForFunction(() => (window as Win).page.ui.get().mode === 'flying'); await skipped(page)
  const m = await ai.tool(link, 'make_asset', EXAMPLES.gun); expect(m.bad, m.said).toBe(false)
  try {
    const spot = await page.evaluate(() => { const v = (window as Win).page.visit(), p = v.here(), h = v.heading(), a = (h * Math.PI) / 180; return { lat: p.lat + (Math.cos(a) * 1.5) / 111_320, lon: p.lon + (Math.sin(a) * 1.5) / (111_320 * Math.cos((p.lat * Math.PI) / 180)), turn: h } }), r = await ai.tool(link, 'place_asset', { public: true, id: m.id, ...spot }); expect(r.bad, r.said).toBe(false)
    await expect.poll(async () => (await ui(page)).take, { timeout: 30_000 }).toBe(true); await page.keyboard.press('KeyE'); await expect.poll(async () => (await ui(page)).gun).toBe(true); const put = async (kind: string, far: number) => { await page.evaluate(([k, f]) => { (window as Win).page.visit().show(k as string, f as number) }, [kind, far]); await expect.poll(async () => (await tried(page))?.kind, { timeout: 15_000 }).toBe(kind) }

    // The slow motion: the camera is at the animal, every button is away, and then all is as before.
    await put('deer', 26); await page.waitForTimeout(600); const fov = await page.evaluate(() => (window as Win).page.visit().camera.fov); await shoot(page, 'head'); expect((await ui(page)).film?.title).toBe('Head shot'); await expect(page.getByText('Head shot')).toBeVisible(); await page.waitForTimeout(1500)
    const near = await page.evaluate(() => { const v = (window as Win).page.visit(), t = v.targets().find((o) => o.key.startsWith('wtry'))!, p = v.camera.position; return { far: Math.hypot(p.x - t.x, p.z - t.z), down: t.down } }); await page.screenshot({ path: 'shots/hunt-film.png' }); expect(near.far).toBeLessThan(7); expect(near.down).toBe(true)
    await expect.poll(async () => (await ui(page)).film, { timeout: 15_000 }).toBeNull(); await expect(page.getByText(/^Deer, head shot, \d+ m\. You are a Beginner now!/)).toBeVisible(); expect(await page.evaluate(() => (window as Win).page.visit().camera.fov)).toBeCloseTo(fov, 1); expect((await ui(page)).hunt).toMatchObject({ kills: 1, shots: 1 })

    // One shot is not enough for a bear, and it comes. In the end one wakes up, with everything one had.
    await put('bear', 12); await page.waitForTimeout(400); await shoot(page, 'body'); await expect.poll(async () => (await tried(page))?.angry).toBe(true); expect((await tried(page))!.left).toBeCloseTo(0.8, 1); expect((await ui(page)).hunt.kills).toBe(1)
    await expect.poll(async () => (await ui(page)).life, { timeout: 15_000 }).not.toBeNull(); await expect(page.getByRole('meter', { name: 'How you feel' })).toBeVisible(); await page.screenshot({ path: 'shots/hunt-bear.png' }); await expect.poll(async () => (await ui(page)).faint, { timeout: 20_000 }).toBe(true); await expect.poll(async () => (await ui(page)).faint, { timeout: 15_000 }).toBe(false)
    await expect(page.getByText('The bear was stronger.')).toBeVisible(); expect(await ui(page)).toMatchObject({ life: null, gun: true, hunt: { kills: 1, faints: 1 } }); expect(await tried(page)).toBeNull()

    // Who does not want that switches it off: then a bear runs away.
    await page.evaluate(() => { (window as Win).page.ui.set({ attacks: false }) }); await put('bear', 14); await page.waitForTimeout(400); const { bites } = await ui(page); await shoot(page, 'body'); await page.waitForTimeout(4500); expect((await tried(page))?.angry ?? false).toBe(false); expect((await ui(page)).bites).toBe(bites)

    // It is kept in this browser, and the profile shows it also before a flight.
    await page.goto('/'); await ready(page); await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: /^My profile/ }).click(); const panel = page.locator('.panel'); await expect(panel.getByText('Beginner')).toBeVisible(); await expect(panel.getByText('1 of 25')).toBeVisible(); await expect(panel.getByRole('button', { name: 'Deer: 1', exact: true })).toBeVisible()
    await panel.getByRole('button', { name: 'Tiger: not yet' }).click(); await expect(panel.getByText('Forests of India and south-east Asia. It attacks.')).toBeVisible(); await page.screenshot({ path: 'shots/hunt-profile.png' }); expect(wrong).toEqual([])
  } finally { await ai.tool(link, 'remove_asset', { id: m.id }) }
})

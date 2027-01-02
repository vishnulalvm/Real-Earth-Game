/** That one really hears it: the page plays into an instrument that measures, in place of an ear. */
import { expect, test, type Page } from '@playwright/test'
import { ready, skipped } from './page.help'

type Win = typeof window & { loud: () => number; made: () => number; lucky: boolean; page: { visit: () => { numbers: () => Record<string, string | number> } | null; fly: (p: { lat: number; lon: number }) => void; ui: { get: () => { kmh: number | null }; set: (s: Record<string, unknown>) => void } } }
/** The loudest moment within so many milliseconds. */
const loudest = (page: Page, ms: number) => page.evaluate(async (ms) => { let most = 0; for (const end = performance.now() + ms; performance.now() < end; await new Promise((f) => setTimeout(f, 25))) most = Math.max(most, (window as Win).loud()); return most }, ms)
async function down(page: Page, lat: number, lon: number): Promise<string[]> {
  const wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); page.on('console', (m) => { if (m.type() === 'warning' && /^sound|No sound/.test(m.text())) wrong.push(m.text()) })
  await page.addInitScript(() => {
    const w = window as unknown as Win, connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode, chance = Math.random; let ear: AnalyserNode | null = null, n = 0; const x = new Float32Array(2048)
    AudioNode.prototype.connect = function (this: AudioNode, ...to: unknown[]) { n++; if (to[0] instanceof AudioDestinationNode && !ear) { ear = this.context.createAnalyser(); ear.fftSize = 2048; connect.call(this, ear) } return (connect as (...a: unknown[]) => AudioNode).apply(this, to) } as typeof AudioNode.prototype.connect
    w.loud = () => { if (!ear) return 0; ear.getFloatTimeDomainData(x); let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length) }; w.made = () => n; w.lucky = false; Math.random = () => (w.lucky ? 0.001 : chance())
  })
  await page.goto('/'); await ready(page); await page.mouse.click(5, 5); await page.evaluate(([lat, lon]) => { const { page: p } = window as unknown as Win; p.ui.set({ day: true, quality: 'low', sound: 1 }); p.fly({ lat, lon }) }, [lat, lon]); await skipped(page); await page.waitForTimeout(3500); return wrong
}

test('the jeep starts, drives, sounds its horn and is silent again', async ({ page }) => {
  const wrong = await down(page, 10.7745, 76.6545), calm = await loudest(page, 1500); await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'Take the jeep' }).click(); await expect.poll(() => page.evaluate(() => (window as Win).page.ui.get().kmh)).not.toBeNull(); await page.waitForTimeout(1800)
  const idle = await loudest(page, 800); expect(idle).toBeGreaterThan(calm + 0.004); const before = await page.evaluate(() => (window as Win).made()); await page.waitForTimeout(600); expect(await page.evaluate(() => (window as Win).made()) - before).toBeLessThan(200)
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); const drives = await loudest(page, 800); await page.keyboard.up('KeyW'); expect(drives).toBeGreaterThan(idle); const horn = loudest(page, 500); await page.keyboard.press('KeyH'); expect(await horn).toBeGreaterThan(idle * 1.1)
  await page.keyboard.down('Space'); await page.waitForTimeout(1500); await page.keyboard.up('Space'); await page.keyboard.press('KeyE'); await expect.poll(() => page.evaluate(() => (window as Win).page.ui.get().kmh)).toBeNull()
  // An animal or a bird may call just then. A motor that still ran would never be silent for that long.
  await expect.poll(() => loudest(page, 600), { timeout: 12_000 }).toBeLessThan(idle * 0.8); expect(wrong).toEqual([])
})
test('the animals that are there call, and not in every moment', async ({ page }) => {
  const wrong = await down(page, 10.7745, 76.6545); await expect.poll(() => page.evaluate(() => String((window as Win).page.visit()!.numbers().animals)), { timeout: 10_000 }).toMatch(/ \d+ m /)
  const nodes = (ms: number, lucky: boolean) => page.evaluate(async ([ms, lucky]) => { const w = window as Win, from = w.made(); w.lucky = lucky as boolean; await new Promise((f) => setTimeout(f, ms as number)); w.lucky = false; return w.made() - from }, [ms, lucky]), called = () => page.evaluate(() => String((window as Win).page.visit()!.numbers()['called last']))
  // The quietest of three moments: a bird may sing in the others.
  const quiet = Math.min(await loudest(page, 700), await loudest(page, 700), await loudest(page, 700))
  // Chance says yes at once. A call is a throat with some twenty parts.
  const heard = loudest(page, 1600), built = await nodes(1500, true); expect(built).toBeGreaterThan(12); expect(await heard).toBeGreaterThan(quiet); expect(await called()).toMatch(/, \d+ m$/); expect(wrong).toEqual([])
})

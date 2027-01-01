/** What the tests of the finished page have in common. */
import { expect, type Page } from '@playwright/test'

/** Before the first flight of an opening the page asks for a name. */
export async function named(page: Page, name = 'Tester'): Promise<void> {
  const field = page.getByRole('textbox', { name: 'Your name', exact: true }); await expect(field).toBeVisible({ timeout: 20_000 }); await field.fill(name)
  await page.getByRole('button', { name: 'Fly', exact: true }).click(); await expect(field).toHaveCount(0)
}
export const ready = (page: Page) => page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 30_000 })
export const landed = (page: Page) => page.waitForFunction(() => 'landed' in document.documentElement.dataset, null, { timeout: 45_000 })
/** Over the flight and the making, as soon as each of them lets one. */
export async function skipped(page: Page): Promise<void> {
  const skip = page.getByRole('button', { name: 'Skip' }); await skip.click({ timeout: 20_000 }); await page.waitForFunction(() => (window as unknown as { page: { ui: { get: () => { mode: string } } } }).page.ui.get().mode === 'making', null, { timeout: 30_000 }); await skip.click({ timeout: 3000 }).catch(() => {}); await landed(page)
}
/** Fingers of a test. Each has a number, and several can be down at once. */
export async function fingers(page: Page) {
  const to = await page.context().newCDPSession(page), down = new Map<number, { x: number; y: number; id: number }>(), send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints = [...down.values()]) => to.send('Input.dispatchTouchEvent', { type, touchPoints })
  return {
    down: (id: number, x: number, y: number) => { down.set(id, { x, y, id }); return send('touchStart') }, move: (id: number, x: number, y: number) => { down.set(id, { x, y, id }); return send('touchMove') },
    /** At the end Chrome wants to hear of those that were lifted, and not of those that stay. */
    up: (id: number) => { const was = down.get(id)!; down.delete(id); return send('touchEnd', [was]) },
  }
}

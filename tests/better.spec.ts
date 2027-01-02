/** The page "Make the game better", and the game itself, while somebody's AI changes the plants and houses that everybody sees. With the real server. */
import { expect, test, type Page } from '@playwright/test'
import { ready, skipped } from './page.help'
// @ts-expect-error The server has no types.
import { asking, newKey } from '../server/test/asking.mjs'

interface Said { said: string; bad: boolean; id: string }
/** A page of somebody with an AI that is connected already. */
async function person(page: Page, base: string) {
  const key = newKey() as string, link = newKey() as string, ai = asking(base), wrong: string[] = []; page.on('pageerror', (e) => wrong.push(e.message))
  await page.addInitScript(([key, link]) => { localStorage.setItem('settings', JSON.stringify({ called: 'Tester', always: true, quality: 'low' })); localStorage.setItem('walked', '1'); localStorage.setItem('my-key', key); localStorage.setItem('ai-link', link) }, [key, link]); await ai.page(link, '', undefined, { 'My-Key': key })
  return { wrong, tool: (name: string, q: object): Promise<Said> => ai.tool(link, name, q) }
}
const KERALA = { places: [{ lat: 10.5, lon: 76.6, km: 150 }], on: ['near houses', 'palm gardens'], how_often: 'many' }

test('one chooses a plant, sees the change of the AI at once, and goes back', async ({ page, baseURL }) => {
  const a = await person(page, baseURL!); await page.goto('/better'); await expect(page.getByRole('heading', { name: 'Make the game better' })).toBeVisible(); await expect.poll(() => page.locator('canvas[data-drawn]').count(), { timeout: 20_000 }).toBeGreaterThan(5)
  await page.getByPlaceholder('Name or region').fill('coconut'); await expect(page.locator('.cards li')).toHaveCount(2); await page.getByRole('link', { name: /Coconut palm/ }).click(); await expect(page).toHaveURL(/#coconut-palm$/)
  await page.getByPlaceholder(/more fruits/).fill('many more nuts.'); await expect(page.getByLabel('The words for your AI')).toHaveValue('In the game Real Earth, make "Coconut palm" better (id coconut-palm). Many more nuts. Look first, and look at the picture after each change.')
  const r = await a.tool('improve_game_asset', { id: 'coconut-palm', set: { fruits: 20, leaves: 28 }, note: 'More nuts' }); expect(r.bad, r.said).toBe(false); await expect(page.getByRole('status').filter({ hasText: 'Version 1, made with tester' })).toBeVisible({ timeout: 12_000 })
  const old = page.locator('.versions li').filter({ hasText: 'How the game had it in the beginning' }), now = page.locator('.versions li').filter({ hasText: 'More nuts' }); await expect(now).toContainText('In the game'); await old.getByRole('button', { name: 'Look' }).click(); await expect(page.getByText('This is how it was in version 0.')).toBeVisible()
  await old.getByRole('button', { name: 'Go back to it' }).click(); await page.getByRole('button', { name: 'For everybody?' }).click(); await expect(old).toContainText('In the game', { timeout: 10_000 }); expect(((await (await page.request.get('/api/commons/coconut-palm')).json()) as { rev: number }).rev).toBe(0); expect(a.wrong).toEqual([])
})

test('something new appears on the page, and who added it can take it out again', async ({ page, baseURL }) => {
  const a = await person(page, baseURL!); await page.goto('/better#new'); await page.getByLabel('Name of the plant').fill('Mango'); await expect(page.getByText('already. You can make that one better.')).toBeVisible(); await page.getByLabel('Name of the plant').fill('Papaya'); await expect(page.getByLabel('The words for your AI')).toHaveValue(/Add a new plant to the game Real Earth: Papaya, for Kerala, India\./)
  const r = await a.tool('add_game_asset', { kind: 'plant', name: 'Papaya', region: 'Kerala, India', like: 'areca-palm', set: { height: 4, fruits: 12 }, where: KERALA }); expect(r.bad, r.said).toBe(false); await page.getByRole('status').filter({ hasText: 'Papaya is in the game now' }).click({ timeout: 12_000 }); await expect(page.getByRole('heading', { name: 'Papaya' })).toBeVisible()
  await page.getByRole('button', { name: 'Take it out of the game' }).click(); await page.getByRole('button', { name: 'Tap again' }).click(); await expect(page.getByRole('heading', { name: 'Make the game better' })).toBeVisible({ timeout: 10_000 }); await expect(page.getByRole('link', { name: /Papaya/ })).toHaveCount(0); expect(a.wrong).toEqual([])
})

test('on a phone nothing is cut off', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 }); for (const path of ['/better', '/better#houses-kerala', '/better#new']) { await page.goto(path); await expect(page.locator('h1')).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(360) }
})

test('who plays sees it without loading the game again', async ({ page, baseURL }) => {
  test.setTimeout(120_000); const a = await person(page, baseURL!), numbers = () => page.evaluate(() => (window as unknown as { page: { visit: () => { numbers: () => Record<string, string | number> } } }).page.visit().numbers())
  await page.goto('/'); await ready(page); await page.evaluate(() => { const { page: p } = window as unknown as { page: { ui: { set: (s: object) => void }; fly: (p: object) => void } }; p.ui.set({ day: true }); p.fly({ lat: 10.77, lon: 76.74 }) }); await skipped(page); expect((await numbers())['made by people']).toBe('0 plants, 0 styles of houses')
  for (const q of [{ name: 'Flamboyant', kind: 'plant', region: 'Kerala', like: 'rain-tree', set: { height: 8, fork: 2.4, flowers: 0.6, flower_color: '#d8391f' }, where: KERALA }, { name: 'Blue houses', kind: 'houses', region: 'Palakkad', like: 'houses-kerala', set: { walls: ['#4f86c4'] }, where: { places: [{ lat: 10.77, lon: 76.74, km: 10 }] } }]) { const r = await a.tool('add_game_asset', q); expect(r.bad, r.said).toBe(false) }
  await expect.poll(async () => (await numbers())['made by people'], { timeout: 15_000 }).toBe('1 plants, 1 styles of houses'); await expect.poll(async () => (await numbers())['land made anew'], { timeout: 30_000 }).toBe(0)
  for (const id of ['flamboyant', 'blue-houses']) await a.tool('undo_game_asset', { id, take_out: true }); await expect.poll(async () => (await numbers())['made by people'], { timeout: 15_000 }).toBe('0 plants, 0 styles of houses'); expect(a.wrong).toEqual([])
})

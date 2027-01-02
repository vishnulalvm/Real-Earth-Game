/** The whole way from an AI into the game: the link is made in "My assets", the tools are called over HTTP as an AI calls them, the thing arrives by itself, stands on the ground, and the bicycle is ridden. */
import { expect, test, type Page } from '@playwright/test'
import { fingers, ready, skipped } from './page.help'

interface Visit { here: () => { lat: number; lon: number }; rides: () => string | null; numbers: () => Record<string, unknown> }
type Win = typeof window & { page: { visit: () => Visit | null; fly: (p: { lat: number; lon: number }) => void; ui: { get: () => { mode: string; kmh: number | null; bike: boolean; beside: boolean; assets: { id: string; name: string; placed: boolean }[] }; set: (s: Record<string, unknown>) => void } } }
const state = (page: Page) => page.evaluate(() => { const { mode, kmh, bike, beside, assets } = (window as Win).page.ui.get(); return { mode, kmh, bike, beside, assets: assets.map((a) => ({ id: a.id, name: a.name, placed: a.placed })) } })
interface Said { said: string; id: string; bad: boolean }
/** An AI with this link, in the newest revision of the protocol. */
const ai = (link: string) => async (name: string, args: Record<string, unknown> = {}): Promise<Said> => {
  const at = 'io.modelcontextprotocol/', v = '2026-07-28', r = await fetch(link, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': v, 'Mcp-Method': 'tools/call', 'Mcp-Name': name }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args, _meta: { [`${at}protocolVersion`]: v, [`${at}clientInfo`]: { name: 'claude-code', version: '1' }, [`${at}clientCapabilities`]: {} } } }) })
  const { result } = (await r.json()) as { result: { content: { type: string; text: string }[]; isError: boolean } }, said = result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'); return { said, bad: result.isError, id: /^id: (\S+)$/m.exec(said)?.[1] ?? '' }
}
/** What the server still keeps back for the page. Nothing: the page has said that it has everything. */
const waiting = async (link: string): Promise<string[]> => ((await (await fetch(`${new URL(link).origin}/api/ai`, { headers: { 'AI-Key': link.slice(-32) } })).json()) as { things: { name: string }[] }).things.map((t) => t.name)
const shots = process.env.SHOTS ?? 'shots'
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] })
test.setTimeout(150_000)
/** What a test made stands in the world for everybody. So nothing of it stays there, also when the test broke. */
test.afterEach(async ({ page }) => { await page.evaluate(async () => { const key = localStorage.getItem('my-key'); if (!key) return; const ask = (path: string, body?: unknown) => fetch(`/api/things/${path}`, { headers: { 'My-Key': key, 'Content-Type': 'application/json' }, ...(body !== undefined && { method: 'POST', body: JSON.stringify(body) }) }); const { things } = (await (await ask('mine')).json()) as { things: { id: string }[] }; for (const t of things) await ask('delete', { thing: t.id }) }).catch(() => {}) })

test('an AI makes a bicycle with the link, it comes by itself, stands on the ground and is ridden', async ({ page }) => {
  const wrong: string[] = [], asked: string[] = []; page.on('pageerror', (e) => wrong.push(e.message)); page.on('request', (r) => { if (r.url().includes('/api/ai')) asked.push(r.url()) })
  await page.goto('/'); await ready(page); await page.evaluate(() => { const { page: p } = window as Win; p.ui.set({ day: true, quality: 'low' }); p.fly({ lat: 10.0889, lon: 77.0595 }) }); await skipped(page); expect(asked).toEqual([])
  // ---- The link
  const panel = page.locator('.panel'), button = (name: string | RegExp) => page.getByRole('button', { name }); await button('Menu').tap(); await button('My assets').tap(); await expect(panel.getByText('Make things with your AI')).toBeVisible(); await panel.getByRole('button', { name: 'Make and copy the link' }).scrollIntoViewIfNeeded(); await page.waitForTimeout(350); await page.screenshot({ path: `${shots}/ai-before.png` })
  await button('Make and copy the link').tap(); await expect(panel.getByText('Waiting for your AI.')).toBeVisible(); const link = await page.evaluate(() => navigator.clipboard.readText()); expect(link).toMatch(/^http:\/\/localhost:\d+\/mcp\/[\w-]{32}$/); await expect(panel.getByRole('textbox', { name: 'The link for your AI' })).toHaveValue(link)
  await page.waitForTimeout(300); await page.screenshot({ path: `${shots}/ai-link.png` }); await panel.getByText('Make a new link').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/ai-link-2.png` }); expect(page.url()).not.toContain(link.slice(-32))
  // ---- The AI: it reads the plan, and builds by it.
  const tool = ai(link), plan = (await tool('read_guide', { about: 'bicycle' })).said, parts = JSON.parse(plan.slice(plan.indexOf('[{'), plan.lastIndexOf('}]') + 2)) as Record<string, unknown>[], made = await tool('make_asset', { name: 'Red bicycle', what: 'bicycle', parts }); expect(made.bad).toBe(false); expect(made.said).toContain('The game is open')
  const row = panel.getByRole('button', { name: /Red bicycle/ }).first(); await expect(row).toBeVisible({ timeout: 12_000 }); await expect(page.getByText('Red bicycle is here.')).toBeVisible(); await expect(panel.getByText(/Claude Code used it just now/)).toBeVisible(); await panel.evaluate((p) => p.scrollTo(0, 0)); await page.waitForTimeout(350); await page.screenshot({ path: `${shots}/ai-came.png` })
  await expect.poll(() => waiting(link)).toEqual([]); expect((await tool('list_assets')).said).toContain('"Red bicycle"')
  // ---- On the ground
  await button('Put it here').first().tap(); await page.getByRole('dialog', { name: 'Who may see Red bicycle?' }).getByRole('button', { name: /^Public/ }).tap(); await expect(page.getByText('Red bicycle stands here now. It is public: everybody who comes here sees it.')).toBeVisible(); await expect.poll(async () => (await state(page)).assets).toEqual([{ id: `ai-${made.id}`, name: 'Red bicycle', placed: true }]); await expect.poll(async () => (await state(page)).beside, { timeout: 15_000 }).toBe(true); await page.waitForTimeout(1200); await page.screenshot({ path: `${shots}/ai-stands.png` })
  // A changed one takes its place where it stands.
  const blue = await tool('change_asset', { id: made.id, recolor: [{ from: '#b3261e', to: '#1f5fbf' }], name: 'Blue bicycle' }); expect(blue.bad).toBe(false); await expect.poll(async () => (await state(page)).assets, { timeout: 15_000 }).toEqual([{ id: `ai-${made.id}`, name: 'Blue bicycle', placed: true }]); await page.waitForTimeout(1500); await page.screenshot({ path: `${shots}/ai-blue.png` })
  // ---- Riding
  await button('Ride').tap(); await expect.poll(async () => { const { bike, kmh } = await state(page); return bike && kmh !== null }).toBe(true); expect(await page.evaluate(() => (window as Win).page.visit()!.rides())).toMatch(/^[\w-]{16}$/)
  const touch = await fingers(page), mid = async (q: string) => { const b = (await page.locator(q).boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const }; await touch.down(1, ...(await mid('.arrow.up'))); await expect.poll(async () => (await state(page)).kmh, { timeout: 15_000 }).toBeGreaterThan(8); await touch.down(2, ...(await mid('.arrow.right'))); await page.waitForTimeout(700); await page.screenshot({ path: `${shots}/ai-rides.png` }); await touch.up(2); await touch.up(1)
  // ---- A new link: the old one is over, the bicycle stays.
  await button('Get off').tap(); await expect.poll(async () => (await state(page)).kmh).toBeNull(); await page.waitForTimeout(600); await page.screenshot({ path: `${shots}/ai-off.png` }); await button('Menu').tap(); await button('My assets').tap(); await button('Make a new link').tap(); await button('Tap again: the old link ends').tap(); await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).not.toBe(link)
  await expect.poll(async () => (await fetch(link, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"ping"}' })).status).toBe(404); expect((await state(page)).assets).toHaveLength(1); expect(wrong).toEqual([])
})

test('on a smaller phone nothing of it is cut off, and each choice says how', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 }); await page.goto('/'); await ready(page); const panel = page.locator('.panel'), button = (name: string) => page.getByRole('button', { name }); await button('Menu').tap(); await button('My assets').tap(); await button('Make and copy the link').tap()
  for (const [name, words] of [['Claude', 'Add custom connector'], ['ChatGPT', 'Add custom MCP server'], ['Claude Code', 'claude mcp add --transport http --scope user real-earth http'], ['Others', 'MCP server']]) {
    await panel.getByText(name, { exact: true }).tap(); if (name === 'Claude Code') await expect(panel.getByRole('textbox', { name: 'The line for Claude Code' })).toHaveValue(new RegExp(`^${words}`)); else await expect(panel.getByText(words)).toBeVisible()
    expect(await panel.evaluate((p) => [p.scrollWidth - p.clientWidth, ...[...p.querySelectorAll('.choice span')].map((s) => s.scrollWidth - s.clientWidth)].every((v) => v <= 0))).toBe(true); await page.waitForTimeout(600); await expect(panel.getByText('Make me a red bicycle.')).toBeInViewport(); await page.screenshot({ path: `${shots}/ai-${name.toLowerCase().replace(' ', '-')}.png` })
  }
  // Nobody looks at the page: then it asks nothing. And at once when somebody is back.
  let asked = 0; page.on('request', (r) => { if (r.url().endsWith('/api/ai')) asked++ }); const hide = (v: boolean) => page.evaluate((v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')) }, v)
  await hide(true); await page.waitForTimeout(500); asked = 0; await page.waitForTimeout(7000); expect(asked).toBe(0); await hide(false); await expect.poll(() => asked, { timeout: 2000 }).toBeGreaterThan(0)
  // "Forget" ends the link too.
  const link = await page.evaluate(() => navigator.clipboard.readText()); await button('Back').tap(); await button('Settings').tap(); await button('Forget my places and settings').tap(); await button('Tap again to forget it all').tap(); await expect.poll(async () => (await fetch(link, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"ping"}' })).status).toBe(404); expect(await page.evaluate(() => localStorage.getItem('ai-link'))).toBeNull()
})
test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 720 }, hasTouch: false, isMobile: false })
  test('the panel holds it too', async ({ page }) => {
    await page.goto('/'); await ready(page); await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('button', { name: 'My assets' }).click(); await page.getByRole('button', { name: 'Make and copy the link' }).click(); const panel = page.locator('.panel'); await expect(panel.getByText('Waiting for your AI.')).toBeVisible(); await page.waitForTimeout(600); await page.screenshot({ path: `${shots}/ai-computer.png` })
    expect(await panel.evaluate((p) => [p.scrollWidth - p.clientWidth, ...[...p.querySelectorAll('.choice')].map((s) => s.scrollWidth - s.clientWidth)].every((v) => v <= 0))).toBe(true)
  })
})

test('a connection that breaks loses nothing, and brings nothing twice', async ({ page }) => {
  await page.goto('/'); await ready(page); const button = (name: string) => page.getByRole('button', { name }); await button('Menu').tap(); await button('My assets').tap(); await button('Make and copy the link').tap(); const link = await page.evaluate(() => navigator.clipboard.readText()), tool = ai(link), block = (name: string) => ({ name, parts: [{ shape: 'box', size: [1, 0.5, 2], at: [0, 0.25, 0], color: '#3f7f7a' }] })
  // The first try of the second file breaks, and so does the first "it is here".
  let files = 0, had = 0; await page.route(/\/api\/ai\/[a-z\d-]+\?rev=/, (r) => (++files === 2 ? r.abort() : r.continue())); await page.route('**/api/ai/had', (r) => (++had === 1 ? r.abort() : r.continue()))
  await Promise.all([tool('make_asset', block('One')), tool('make_asset', block('Two'))]); await expect.poll(async () => (await state(page)).assets.map((a) => a.name).sort(), { timeout: 40_000 }).toEqual(['One', 'Two']); await expect.poll(() => waiting(link), { timeout: 40_000 }).toEqual([]); expect(had).toBeGreaterThan(1); expect(files).toBeLessThanOrEqual(3)
})

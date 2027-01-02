/** A made-up server for what people put into the world: it keeps everything in memory, and answers in the forms of contract.txt. */
import type { Page } from '@playwright/test'
// @ts-expect-error The server has no types.
import { build } from '../server/mcp/build.mjs'
// @ts-expect-error As above.
import { readRecipe } from '../server/mcp/recipe.mjs'

export const ID = (n: number) => `thing-${String(n).padStart(10, '0')}`, SPOT = (n: number) => `spot--${String(n).padStart(10, '0')}`
const ROOM = { shape: 'room', size: [5, 3, 4], color: '#d8c27a', openings: [{ side: 'front', at: 0, width: 2.4, height: 2.3, fill: 'open' }] }, BOARD = { name: 'board', shape: 'sign', size: [4.6, 0.6], at: [0, 2.65, -2.1], color: '#9c1f1f', lines: [{ text: 'RAVI TEA', size: 2, color: '#ffffff' }, { text: 'രവി ടീ സ്റ്റാൾ', size: 1, color: '#f2c318' }] }
export const SHOP = { name: 'Ravi Tea', what: 'shop', parts: [ROOM, BOARD] }, HOARDING = { name: 'Big board', what: 'billboard', parts: [{ shape: 'sign', name: 'poster', size: [4, 2], at: [0, 2, 0], color: '#123c2c', picture: 'left', lines: [{ text: 'Ravi Tea' }] }] }, BIKE = { name: 'Red box', what: 'furniture', parts: [{ shape: 'box', size: [0.8, 0.8, 0.8], at: [0, 0.4, 0], color: '#c02020' }] }
export interface Made { id: string; name: string; what: string; rev: number; glb: Buffer; facts: { size: number[]; triangles: number; life?: unknown; inside?: boolean; signs?: { name: string; wide: number; high: number }[] }; card: Record<string, unknown> | null; mine: boolean; has: string[] }
export interface Stood { id: string; thing: string; lat: number; lon: number; turn: number; lift: number; low: boolean; hides: boolean; private: boolean; mine: boolean }
export const CARD = { title: 'Ravi Tea Stall', about: 'Tea, coffee and hot snacks beside the temple road since 1998, with a bench in the shade.', offer: 'Today: tea and banana fry 25 rupees', hours: 'Every day 6 to 21', phone: '+91 98765 43210', link: 'https://www.example.com/menu', to: null }

export async function pretend(page: Page) {
  const things: Made[] = [], spots: Stood[] = [], did: { path: string; key: string | undefined; body: string; type: string | undefined }[] = []; let n = 1, next = 1, owner = false
  const make = (recipe: unknown, o: { mine: boolean; card?: object | null }): Made => { const { glb, facts } = build(readRecipe(recipe)) as { glb: Buffer; facts: Made['facts'] }, r = recipe as { name: string; what: string }, t = { id: ID(next++), name: r.name, what: r.what, rev: 1, glb, facts, card: (o.card as Made['card']) ?? null, mine: o.mine, has: [] }; things.push(t); return t }
  const put = (t: Made, at: { lat: number; lon: number; turn: number }, mine = t.mine): Stood => { const s = { id: SPOT(next++), thing: t.id, lift: 0, low: false, hides: false, private: false, mine, ...at }; spots.push(s); n++; return s }
  const wide = (t: Made) => Math.max(t.facts.size[0], t.facts.size[2])
  await page.route(/\/api\/(things|avatar)\b/, async (route) => {
    const q = route.request(), url = new URL(q.url()), path = url.pathname, json = (v: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(v) }); if (q.method() === 'POST') did.push({ path, key: q.headers()['my-key'], type: q.headers()['content-type'], body: q.headers()['content-type'] === 'application/json' ? (q.postData() ?? '') : url.search }); const b = q.headers()['content-type'] === 'application/json' ? (JSON.parse(q.postData() ?? '{}') as Record<string, never>) : {}
    if (path.startsWith('/api/things/near/')) return url.searchParams.get('have') === String(n) ? route.fulfill({ status: 204 }) : json({ n, owner, things: Object.fromEntries(things.map((t) => [t.id, { rev: t.rev, name: t.name, what: t.what, wide: wide(t), high: t.facts.size[1], size: t.facts.size, triangles: t.facts.triangles, bytes: t.glb.length, rider: null, inside: t.facts.inside === true, life: t.facts.life ?? null, card: t.card }])), spots })
    if (path.startsWith('/api/things/file/')) { const t = things.find((o) => path.endsWith(o.id)); return t ? route.fulfill({ contentType: 'model/gltf-binary', body: t.glb }) : json({ error: 'There is a newer one.' }, 404) }
    if (path === '/api/things/mine') return json({ things: things.filter((t) => t.mine).map((t) => ({ id: t.id, short: t.name.toLowerCase().replaceAll(' ', '-'), kind: 'thing', rev: t.rev, name: t.name, what: t.what, wide: wide(t), high: t.facts.size[1], small: null, rider: null, bytes: t.glb.length, changed: 1, life: t.facts.life ?? null, card: t.card, signs: (t.facts.signs ?? []).map((s) => ({ ...s, has: t.has.includes(s.name) })), spots: spots.filter((s) => s.thing === t.id).map((s) => ({ ...s, time: 1, seen: { came: 12, called: 3, link: 0, way: 1 } })) })) })
    n++
    if (path === '/api/things/put') { const old = spots.find((s) => s.id === b.spot); if (old) { Object.assign(old, { lat: b.lat, lon: b.lon, turn: b.turn, ...('private' in b && { private: b.private }) }); return json({ spot: old.id }) } return json({ spot: put(things.find((t) => t.id === b.thing)!, b as never).id }) }
    if (path === '/api/things/away') { spots.splice(spots.findIndex((s) => s.id === b.spot), 1); return json({}) }
    if (path === '/api/things/delete') { for (let i = spots.length - 1; i >= 0; i--) if (spots[i].thing === b.thing) spots.splice(i, 1); things.splice(things.findIndex((t) => t.id === b.thing), 1); return json({}) }
    if (path === '/api/things/card') { const t = things.find((o) => o.id === b.thing)!; t.card = b.card ? { ...(b.card as object), to: null } : null; return json({ rev: t.rev }) }
    if (path === '/api/things/picture') { const t = things.find((o) => o.id === url.searchParams.get('thing'))!; t.has = [url.searchParams.get('sign')!]; return json({ rev: ++t.rev }) }
    if (path === '/api/things/seen') return route.fulfill({ status: 204 }); return json({ error: 'There is no such address.' }, 404)
  })
  return { things, spots, did, make, put, own: () => { owner = true }, /** What was sent to this way. */ sent: (path: string) => did.filter((d) => d.path === `/api/things/${path}`) }
}
/** So many metres ahead and to the right of where the visitor looks. `back`: its front looks at them. */
export const ahead = (page: Page, far: number, right = 0) => page.evaluate(([far, right]) => { const v = (window as unknown as { page: { visit: () => { here: () => { lat: number; lon: number }; heading: () => number } } }).page.visit(), p = v.here(), h = v.heading(), a = (h * Math.PI) / 180, e = Math.sin(a) * far + Math.cos(a) * right, n = Math.cos(a) * far - Math.sin(a) * right; return { lat: p.lat + n / 111_319.5, lon: p.lon + e / (111_319.5 * Math.cos((p.lat * Math.PI) / 180)), turn: (h + 180) % 360 } }, [far, right])

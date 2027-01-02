/** What stands in the world for everybody, as the page reads it from the server, and the signs, the key, the list of one's own things and the clothes. */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { EVERY, createAround } from '../src/assets/around'
import { apart, farWords, isShop, join } from '../src/assets/own'
import { haveKey, isId, mine, readCard, readMine, readNear, safeLink, safePhone, type Near } from '../src/assets/mine'
import { fit, parts, readSign } from '../src/assets/sign'
import type { Asset } from '../src/assets/shelf'
import { dressed, forget } from '../src/assets/wardrobe'

const A = 'AAAAAAAAAAAAAAAA', B = 'BBBBBBBBBBBBBBBB', S = 'spot_spot-spot12', card = { title: 'Ravi Tea', about: 'Tea and snacks', offer: 'Tea 10', hours: '6 to 21', phone: '+91 98765 43210', link: 'https://example.com/menu', to: null }
const thing = { rev: 2, name: 'Ravi Tea', what: 'shop', wide: 4.5, high: 3, size: [4.5, 3, 4.6], triangles: 2700, bytes: 50_000, rider: null, inside: true, life: null, card }, spot = { id: S, thing: A, lat: 10.77, lon: 76.65, turn: 90, lift: 0, low: false, hides: false, private: false, mine: true }
afterEach(() => { vi.unstubAllGlobals(); forget() })

describe('what stands near', () => {
  test('is read whole', () => { const n = readNear({ n: 7, owner: true, things: { [A]: thing }, spots: [spot] })!; expect(n.n).toBe(7); expect(n.owner).toBe(true); expect(n.things.get(A)).toEqual(thing); expect(n.spots).toEqual([spot]) })
  test('with what it can do, and without what is no such thing', () => { const life = { is: 'animal', way: 'walks', hunts: false, pet: true, high: 0.5, long: 0.9, wide: 0.15, legs: 4 }, of = (l: unknown) => readNear({ n: 1, things: { [A]: { ...thing, life: l } }, spots: [spot] })!.things.get(A)!.life; expect(of(life)).toEqual(life); expect(of({ is: 'rocket' })).toBeNull(); expect(of(undefined)).toBeNull() })
  test('without what is damaged, and without a place whose thing is missing', () => {
    for (const bad of [null, 5, [], {}, { n: 'x' }]) expect(readNear(bad)).toBeNull()
    const n = readNear({ n: 1, things: { [A]: thing, '../x': thing, [B]: { ...thing, wide: 900 } }, spots: [spot, { ...spot, thing: B }, { ...spot, id: 'x' }, { ...spot, lat: 99 }, { ...spot, turn: 'north' }, null, 5] })!; expect([...n.things.keys()]).toEqual([A]); expect(n.spots).toEqual([spot]); expect(n.owner).toBe(false)
    expect(readNear({ n: 1, things: { [A]: { ...thing, size: [1, -2, 3], card: 'x', rider: { seat: 99 } } }, spots: [] })!.things.get(A)).toMatchObject({ size: [4.5, 3, 4.5], card: null, rider: null })
  })
  test("one's own library, with how many came", () => {
    const k = { id: A, short: 'ravi-tea-1a2b', kind: 'thing', rev: 1, name: 'Ravi Tea', what: 'shop', wide: 4.5, high: 3, small: 'https://example.org/spy.png', rider: null, bytes: 9, card, signs: [{ name: 'board', wide: 4, high: 1, has: true }, { name: 5 }], spots: [{ ...spot, seen: { came: 12, called: 2, link: -4, way: 'x' } }] }
    const [r] = readMine({ things: [k, { ...k, id: 'x' }, { ...k, kind: 'house' }] }); expect(r.small).toBeNull(); expect(r.signs).toEqual([{ name: 'board', wide: 4, high: 1, has: true }]); expect(r.spots[0].seen).toEqual({ came: 12, called: 2, link: 0, way: 0 }); expect(readMine({ things: [k, { ...k, id: 'x' }, { ...k, kind: 'house' }] })).toHaveLength(1); expect(readMine(null)).toEqual([])
  })
})
describe('a card', () => {
  test('has only links that are safe to open', () => {
    expect(safeLink('https://example.com/a')).toBe('https://example.com/a'); for (const bad of ['http://example.com', 'javascript:alert(1)', 'data:text/html,x', 'https://bank.com@evil.com', 'https://user:pw@example.com', 'https://localhost/', '//example.com', '', 5, null, `https://example.com/${'x'.repeat(400)}`]) expect(safeLink(bad)).toBe('')
    expect(readCard({ ...card, link: 'javascript:alert(1)' })!.link).toBe('')
  })
  test('calls only real numbers', () => { expect(safePhone('+91 98765 43210')).toBe('+919876543210'); expect(safePhone('0491-2501234')).toBe('04912501234'); for (const bad of ['', 'call me', '12', '+91 98765 43210 98765 43210', '*#06#;']) expect(safePhone(bad)).toBe('') })
  test('is none when nothing stands on it, and leads only to a real place', () => {
    expect(readCard({ title: '', about: 7 })).toBeNull(); expect(readCard(null)).toBeNull(); expect(readCard({ title: 'A', to: { spot: S, lat: 10, lon: 76, name: 'Shop' } })!.to).toEqual({ spot: S, lat: 10, lon: 76, name: 'Shop' })
    for (const to of [S, { spot: '../x', lat: 1, lon: 1 }, { spot: S, lat: 'x', lon: 1 }]) expect(readCard({ title: 'A', to })!.to).toBeNull(); expect(readCard({ title: 'x'.repeat(500) })!.title).toHaveLength(80)
  })
})
describe('the key', () => {
  test('goes only into a header, never into an address, and not where nobody has to know who asks', async () => {
    const asked: { url: string; heads: Record<string, string> }[] = []; vi.stubGlobal('fetch', (url: string, o: RequestInit) => { asked.push({ url, heads: o.headers as Record<string, string> }); return Promise.resolve(new Response(JSON.stringify({ n: 1, things: {}, spots: [], spot: S }))) })
    const key = haveKey(); expect(key).toMatch(/^[\w-]{32}$/); expect(haveKey()).toBe(key); await mine.put({ thing: A }, { lat: 1, lon: 2, turn: 3, lift: 0, low: false, hides: false }); await mine.near(1, 2, null); await mine.file(A, 1); mine.seen(S, 'came')
    for (const a of asked) expect(a.url).not.toContain(key); expect(asked.map((a) => a.heads['My-Key'] === key)).toEqual([true, true, false, false]); expect(asked[1].url).toBe('/api/things/near/15/1/2')
  })
  test('what the server says goes to the visitor in its own words', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify({ error: 'There is no room here any more.' }), { status: 409 }))); await expect(mine.away(S)).rejects.toMatchObject({ message: 'There is no room here any more.', status: 409 })
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('x'))); await expect(mine.away(S)).rejects.toMatchObject({ status: 0 }); vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 204 }))); expect(await mine.near(1, 2, 5)).toBeNull()
  })
  test('an id is 16 letters', () => { expect(isId(A)).toBe(true); for (const bad of ['', A + 'A', '../../etc/passwd', 5, null]) expect(isId(bad)).toBe(false) })
})
describe('a sign', () => {
  const whole = { name: 'board', wide: 4, high: 1, color: '#9c1f1f', border: null, align: 'center', lines: [{ text: 'രവി ടീ സ്റ്റാൾ', size: 2, color: '#ffffff', bold: true }], art: [], picture: null, lit: true }
  test('is read as it was written, in any language', () => { const { name, ...rest } = whole; expect(name).toBe('board'); expect(readSign(whole)).toEqual(rest) })
  test('with strange things left out', () => {
    for (const bad of [null, 5, {}, { ...whole, wide: 0 }, { ...whole, high: 1e9 }, { ...whole, wide: '4' }]) expect(readSign(bad)).toBeNull()
    const s = readSign({ ...whole, color: 'url(x)', align: 'up', picture: 'https://example.org/a.png', lines: [...Array<unknown>(9).fill({ text: 'a', size: 1e9 }), { text: '  ' }, 5], art: [{ path: 'M0 0 L10 10 Z', color: '#123456' }, { path: 'url(https://example.org)' }, { path: 'M0 0'.repeat(9999) }] })!
    expect(s).toMatchObject({ color: '#ffffff', align: 'center', picture: null, art: [{ path: 'M0 0 L10 10 Z', color: '#123456' }] }); expect(s.lines).toHaveLength(6); expect(s.lines[0].size).toBe(1)
  })
  test('its lines fill the board and never leave it', () => {
    const lines = [{ text: 'A long name of a shop', size: 2, color: '#000000', bold: true }, { text: 'b', size: 1, color: '#000000', bold: false }], box = { x: 10, y: 20, w: 300, h: 100 }, wide = (l: { text: string }) => l.text.length * 55
    for (const list of [lines, lines.slice(0, 1), lines.slice(1), [...lines, ...lines, ...lines]]) { const f = fit(list, box, wide); f.forEach((l, i) => { expect((wide(l.line) * l.size) / 100).toBeLessThanOrEqual(box.w + 1e-6); expect(l.y - l.size / 2).toBeGreaterThanOrEqual(box.y - 1e-6); expect(l.y + l.size / 2).toBeLessThanOrEqual(box.y + box.h + 1e-6); if (i) expect(l.y - l.size / 2).toBeGreaterThanOrEqual(f[i - 1].y + f[i - 1].size / 2 - 1e-6) }) } expect(fit([], box, wide)).toEqual([])
  })
  test('picture and writing each have their place', () => {
    const s = readSign({ ...whole, picture: 'left' })!, l = parts(s, 400, 100, true); expect(l.picture!.x + l.picture!.w).toBeLessThanOrEqual(l.words.x); expect(l.words.x + l.words.w).toBeLessThanOrEqual(400); const t = parts({ ...s, picture: 'top' }, 200, 300, true); expect(t.picture!.y + t.picture!.h).toBeLessThanOrEqual(t.words.y); expect(parts({ ...s, picture: 'full' }, 400, 100, true).picture).toEqual({ x: 0, y: 0, w: 400, h: 100 }); expect(parts(s, 400, 100, false).picture).toBeNull()
  })
})
describe('asking what is near', () => {
  const near = (n: number): Near => ({ n, owner: false, things: new Map(), spots: [] }), flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve() }
  test('every 12 seconds, at once after a change, and not while nobody looks', async () => {
    let now = 0, place: { lat: number; lon: number } | null = null, seen = true; const asked: (number | null)[] = [], told: (number | null)[] = [], answers: (Near | null)[] = [near(1), null, near(2), near(3)], a = createAround({ here: () => place, now: () => now, seen: () => seen, ask: (_x, _y, have) => { asked.push(have); return Promise.resolve(answers.shift() ?? null) }, tell: (n) => told.push(n?.n ?? null) })
    a.tick(); await flush(); expect(asked).toEqual([]); place = { lat: 10.77, lon: 76.65 }; a.tick(); await flush(); expect(asked).toEqual([null]); expect(told).toEqual([1]); a.tick(); await flush(); expect(asked).toHaveLength(1)
    now += EVERY; a.tick(); await flush(); expect(asked).toEqual([null, 1]); expect(told).toEqual([1]); a.soon(); await flush(); expect(asked).toEqual([null, 1, 1]); expect(told).toEqual([1, 2]); seen = false; now += EVERY * 3; a.tick(); await flush(); expect(asked).toHaveLength(3)
    // In another square the number of the old one says nothing. And on the Earth nothing stands near.
    seen = true; place = { lat: 10.9, lon: 76.9 }; a.tick(); await flush(); expect(asked.at(-1)).toBeNull(); expect(told.at(-1)).toBe(3); place = null; a.tick(); await flush(); expect(told.at(-1)).toBeNull(); expect(a.near).toBeNull()
  })
  test('an old answer never comes over a new one, and a silent server is asked less and less', async () => {
    let now = 0, place = { lat: 10.77, lon: 76.65 }; const told: number[] = [], open: ((n: Near) => void)[] = [], a = createAround({ here: () => place, now: () => now, seen: () => true, ask: () => new Promise((f) => open.push(f)), tell: (n) => { if (n) told.push(n.n) } }); a.tick(); place = { lat: 10.9, lon: 76.9 }; a.tick(); open[0](near(1)); await flush(); expect(told).toEqual([]); expect(open).toHaveLength(2); open[1](near(2)); await flush(); expect(told).toEqual([2])
    let tries = 0; now = 0; const b = createAround({ here: () => place, now: () => now, seen: () => true, ask: () => { tries++; return Promise.reject(Error('no')) }, tell: () => {} }); for (now = 0; now < 600_000; now += 1000) { b.tick(); await flush() } expect(tries).toBeGreaterThan(8); expect(tries).toBeLessThan(16)
  })
})
describe("the list of one's own", () => {
  const local = (over: Partial<Asset>): Asset => ({ id: 'a-1', name: 'Bike', what: 'motorbike', kind: 'model', ride: 'motorbike', file: new Blob(['x']), small: null, wide: 2, high: 1.2, added: 1, at: null, ...over }) as Asset, kept = (over: object) => readMine({ things: [{ id: A, short: 'bike-1', kind: 'thing', rev: 3, name: 'Bike', what: 'motorbike', wide: 2, high: 1.2, small: null, rider: { seat: 0.8 }, signs: [], spots: [{ ...spot, seen: {} }], ...over }] })
  test('what lies in the browser and on the server is one thing', () => { const l = join([local({ lib: A, rev: 3 })], kept({})); expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ id: 'a-1', local: 'a-1', lib: A, alone: null }); expect(l[0].spots).toHaveLength(1) })
  test('a photo stays here, a thing of another browser with the same key is there too, and an avatar is no thing', () => { const l = join([local({ id: 'p', kind: 'photo', at: { lat: 1, lon: 2, turn: 3 } })], [...kept({}), ...kept({ id: B, kind: 'avatar' })]); expect(l.map((o) => [o.id, o.photo, o.local, o.lib])).toEqual([['p', true, 'p', null], [`lib-${A}`, false, null, A]]); expect(l[0].alone).toEqual({ lat: 1, lon: 2, turn: 3 }); expect(l[1].ride).toBe(true) })
  test('a thing that was deleted on the server is only here', () => { expect(join([local({ lib: B })], [])[0].lib).toBeNull() })
  test('distances are said as people say them', () => { expect(farWords(0.2)).toBe('1 m'); expect(farWords(412.3)).toBe('412 m'); expect(farWords(1540)).toBe('1.5 km'); expect(farWords(8_123_456)).toBe('8123 km'); expect(apart({ lat: 10, lon: 76 }, { lat: 10.001, lon: 76 })).toBeGreaterThan(108); expect(apart({ lat: 10, lon: 76 }, { lat: 10.001, lon: 76 })).toBeLessThan(113) })
  test('a shop is what is one, or what has a card', () => { const t = readNear({ n: 1, things: { [A]: thing }, spots: [] })!.things.get(A)!; expect(isShop(t)).toBe(true); expect(isShop({ ...t, what: 'tree' })).toBe(true); expect(isShop({ ...t, what: 'tree', card: null })).toBe(false); expect(isShop({ ...t, what: 'stall', card: null })).toBe(true) })
})
describe('clothes', () => {
  test('a ready look needs no server, and a strange code asks nobody', async () => { const asked = vi.fn(); vi.stubGlobal('fetch', asked); expect((await dressed('r-farmer'))!.look.hat.kind).toBe('straw'); for (const bad of ['r-nobody', '../../x', 'a-x.1', '']) expect(await dressed(bad)).toBeNull(); expect(asked).not.toHaveBeenCalled() })
  test('one that an AI made is asked for once, and its clothes are seen also when what was built for it is broken', async () => {
    const asked: string[] = []; vi.stubGlobal('fetch', (url: string) => { asked.push(url); return Promise.resolve(url.endsWith('/worn') ? new Response('not a model') : new Response(JSON.stringify({ look: { top: { color: '#7a1f2b', kind: 'cape' }, evil: 1 }, name: 'King', worn: true }))) })
    const code = `a-${A}.4`, [a, b] = await Promise.all([dressed(code), dressed(code)]); expect(a).toBe(b); expect(asked).toEqual([`/api/avatar/${code}`, `/api/avatar/${code}/worn`]); expect(a!.look.top).toMatchObject({ color: '#7a1f2b', kind: 'tshirt' }); expect(a!.worn).toBeNull()
  })
  test('a deleted one is null', async () => { vi.stubGlobal('fetch', () => Promise.resolve(new Response('{}', { status: 404 }))); expect(await dressed(`a-${B}.1`)).toBeNull() })
})

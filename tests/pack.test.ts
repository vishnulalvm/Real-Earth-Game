import { afterEach, describe, expect, test, vi } from 'vitest'
import { heightIn, PackError, readPack } from '../src/data/pack'
import { gate, getSquare, Kept, memoryStore, Trouble } from '../src/data/squares'
import { hill, packOf, pretendPack } from './land.pretend'

const good = pretendPack(100, 200, 7), change = (at: number, to: (v: DataView, at: number) => void, from = good) => { const b = from.slice(0); to(new DataView(b), at); return b }
/** Reads everything that is in it. */
const all = (b: ArrayBuffer) => { const p = readPack(b); p.heights(); p.roads(); p.houses(); p.waters(); p.cover(); p.names(); p.sources(); p.picture(); return p }

describe('a package', () => {
  test('is read', () => { const p = all(good); expect([p.x, p.y, p.version, p.n, p.roads().length, p.houses().length]).toEqual([100, 200, 7, 257, 1, 0]); expect(heightIn(p.heights(), 257, 0.5, 0.25)).toBeCloseTo(hill(100.5, 200.25), 4); expect(p.picture()!.width).toBe(128) })
  test('empty, or something else', () => { for (const b of [new ArrayBuffer(0), new ArrayBuffer(31), new ArrayBuffer(4000), new TextEncoder().encode('<!doctype html>'.repeat(20)).buffer as ArrayBuffer]) expect(() => all(b)).toThrow(PackError) })
  test('cut off anywhere', () => { for (let long = 0; long < good.byteLength; long += long < 200 ? 1 : 4999) expect(() => all(good.slice(0, long))).toThrow(PackError) })
  test('with wrong numbers', () => {
    const h = new DataView(good).getUint32(36, true), road = new DataView(good).getUint32(36 + 32, true)
    for (const [at, to] of [[4, 9], [8, 3], [12, 99_999], [h, 1e9], [h, 0], [h, 256], [36, 0xfffffff0], [40, 1e9], [road, 1e9]]) expect(() => all(change(at, (v, a) => v.setUint32(a, to, true))), `${to} at ${at}`).toThrow(PackError)
    for (const [at, to] of [[h + 4, NaN], [h + 8, 0], [h + 8, -1], [h + 8, Infinity], [28, NaN], [road + 8, NaN], [road + 16, NaN]]) expect(() => all(change(at, (v, a) => v.setFloat32(a, to, true))), `${to} at ${at}`).toThrow(PackError)
  })
  test('with random damage never gives anything but a PackError', () => {
    let seed = 1; const dice = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let i = 0; i < 300; i++) { const b = change(0, (v) => { for (let k = 0; k < 4; k++) v.setUint8(dice(i % 2 ? 90 : v.byteLength), dice(256)) }); try { all(b) } catch (e) { expect(e).toBeInstanceOf(PackError) } }
  })
  test('without a section but with heights is fine', () => { const b = packOf(1, 2, 3, { 'HGT ': new Uint8Array(good, new DataView(good).getUint32(36, true), 134_174) }), p = all(b); expect([p.roads(), p.picture(), p.cover()]).toEqual([[], null, null]) })
  test('two real neighbours have the same heights on their edge', async (c) => {
    const get = async (x: number, y: number) => { const r = await fetch(`http://localhost:8787/api/square/15/${x}/${y}`).catch(() => null); return r?.ok ? readPack(await r.arrayBuffer()) : null }
    const [a, b, s] = await Promise.all([get(23369, 15397), get(23370, 15397), get(23369, 15398)]); if (!a || !b || !s) return c.skip()
    const w = 259, at = (p: typeof a, i: number, j: number) => p.heights()[(j + 1) * w + i + 1]
    for (let i = 0; i <= 256; i++) { expect(at(a, 256, i)).toBe(at(b, 0, i)); expect(at(a, i, 256)).toBe(at(s, i, 0)); expect(at(a, 257, i)).toBe(at(b, 1, i)); expect(at(b, -1, i)).toBe(at(a, 255, i)) }
  }, 30_000)
})

describe('getting a package', () => {
  afterEach(() => vi.unstubAllGlobals())
  const server = (answer: (url: string) => Response | Promise<Response>) => { const asked: string[] = []; vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return answer(u) }); return asked }
  const said = (status: number, body = '{"error":"No."}') => new Response(body, { status, headers: { 'content-type': 'application/json' } })
  test('asks with ?have= for a kept one, and not at all when it is sure', async () => {
    const store = memoryStore(), asked = server((u) => (u.includes('have=7') ? new Response(null, { status: 204 }) : new Response(good)))
    expect((await getSquare('', 100, 200, false, store)).asked).toBe(true); expect((await getSquare('', 100, 200, false, store)).pack.version).toBe(7); await getSquare('', 100, 200, true, store)
    expect(asked).toEqual(['/api/square/15/100/200', '/api/square/15/100/200?have=7'])
  })
  test('without internet the kept one is used, else it says so after a second try', async () => {
    const store = memoryStore(); await store.put('100/200', good); const asked = server(() => { throw new TypeError('no net') })
    expect(await getSquare('', 100, 200, false, store)).toMatchObject({ asked: false, silent: true })
    await expect(getSquare('', 1, 2, false, store)).rejects.toMatchObject({ how: 'offline' }); expect(asked.length).toBe(4)
  })
  test('a damaged one is neither kept nor used', async () => {
    const store = memoryStore(); await store.put('100/200', good.slice(0, 5000)); server(() => new Response(good)); expect((await getSquare('', 100, 200, true, store)).pack.version).toBe(7)
    server(() => new Response(good.slice(0, 900))); await expect(getSquare('', 5, 5, false, store)).rejects.toThrow(PackError); expect(store.all.has('5/5')).toBe(false)
    server(() => new Response(good)); await expect(getSquare('', 5, 6, false, store)).rejects.toThrow('another square')
  })
  test('failures are told apart', async () => {
    for (const [r, how] of [[said(404), 'never'], [said(503), 'refused'], [said(429), 'slower'], [new Response('proxy', { status: 500 }), 'offline']] as const) { server(() => r.clone()); await expect(getSquare('', 1, 1, false, memoryStore())).rejects.toMatchObject({ how }) }
  })
  test('can be stopped', async () => { const stop = new AbortController(); server(() => new Promise((_, no) => { stop.signal.addEventListener('abort', () => no(stop.signal.reason)) })); const p = getSquare('', 1, 1, false, memoryStore(), stop.signal); setTimeout(() => stop.abort()); await expect(p).rejects.not.toBeInstanceOf(Trouble) })
  test('no more at once than allowed', async () => { let now = 0, most = 0; const through = gate(4); await Promise.all(Array.from({ length: 30 }, () => through(async () => { most = Math.max(most, ++now); await new Promise((go) => { setTimeout(go, 1) }); now-- }))); expect(most).toBe(4) })
  test('what was used longest ago goes first, and the list lasts', async () => {
    const store = memoryStore(); for (const k of ['a', 'b', 'c']) await store.put(k, new ArrayBuffer(40))
    const kept = new Kept(store, 100); kept.used('a', 40, 1); kept.used('b', 40, 2); kept.used('a', 40, 3); kept.used('c', 40, 4); expect([kept.has('a'), kept.has('b'), kept.has('c')]).toEqual([true, false, true]); expect(store.all.has('b')).toBe(false)
    await kept.save(); const next = new Kept(store, 100); await next.load(); expect([next.has('a'), next.has('b'), next.megabytes()]).toEqual([true, false, 80e-6])
  })
})

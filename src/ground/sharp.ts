/**
 * Sharp ground: live satellite pictures of Mapbox on the land around the person, for who switches it on. One picture point is about 0.6 m wide, that of our own land 10 m.
 * Mapbox's rules (read on 1 January 2027) decide how this is built: the browser asks Mapbox itself, never through our server. Nothing is stored, nothing is passed on,
 * and nothing is made out of it: plants, houses and heights never see these pictures. They are laid over the ground while it is drawn, and that is all.
 *
 * One texture holds the pictures around the person, and it repeats: who walks to the east gets the new column where the oldest one was in the west. So nothing is ever moved.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, SRGBColorSpace, Texture, Vector2, type WebGLRenderer } from 'three'
import { ZOOM, type Frame, type Tile } from '../world/geo'

/** So many pictures lie along one side of a square of land, and so many points along one side of a picture. */
export const SPLIT = 4, DOTS = 512
const FINE = ZOOM + Math.log2(SPLIT), ROUND = 2 ** FINE
/** Requests at the same time, and the most that one opening of the page asks for: about 400 km on foot or by jeep. It costs the owner money when many people do more. */
const ASKS = 6, MOST = 8000
/** Seconds in which a picture comes in, and milliseconds until one that failed is asked for again. */
const GROW = 0.8, AGAIN = 15_000

/** Numbers that the ground near the person shares. Each is a uniform: see FRAGMENT_HEAD in shader.ts. */
export const sharpLook = {
  uSharp: { value: null as Texture | null }, /** 0..1 for each picture: is it there? */ uSharpHere: { value: null as Texture | null },
  /** So many pictures lie along one side of the texture. */
  uSharpMany: { value: 6 }, uSharpOn: { value: 0 },
  /** The person, in metres near zero, and the distances at which the sharp ground begins to fade and ends. */
  uSharpWho: { value: new Vector2() }, uSharpReach: { value: new Vector2(1, 2) },
}
/** The ground has a program of its own for this. `ready`: the graphics card has translated it, so changing to it stops nothing. */
export const sharpProgram = { wanted: false, ready: false }

/** Always 0 or more, also west of zero. */
const mod = (a: number, n: number): number => ((a % n) + n) % n
/** Where the pictures of a square begin in the texture, in pictures. The texture is 4 or 6 pictures wide, and both go into 12. */
export const sharpCorner = (t: Tile): Vector2 => new Vector2(mod(t.x * SPLIT, 12), mod(t.y * SPLIT, 12))
/** The first column and row of the pictures around a point, which is given in pictures. The point is never more than half a picture from their middle. */
export const sharpFrom = (x: number, y: number, many: number): Tile => ({ x: Math.round(x - many / 2), y: Math.round(y - many / 2) })
/** The distance, in pictures, up to which there is a picture on every side, wherever the point is. */
export const sharpReach = (many: number): number => many / 2 - 0.5
/** From a point to the nearest spot of a picture, in pictures. */
export const sharpFar = (x: number, y: number, t: Tile): number => Math.hypot(x - Math.min(Math.max(x, t.x), t.x + 1), y - Math.min(Math.max(y, t.y), t.y + 1))

interface Cell { x: number; y: number; is: 'empty' | 'asked' | 'here' | 'none'; shown: number; tries: number; again: number; stop: AbortController | null }
export interface Sharp {
  /** Called in each frame with the person in metres near zero. `on`: the visitor wants it. */
  update: (x: number, z: number, dt: number, on: boolean) => void
  /** One simple sentence when it cannot go on. Then it stays off until the next visit. */
  trouble: () => string | null
  numbers: () => Record<string, string>
  dispose: () => void
}
let asked = 0

/** `many`: 6 pictures a side reach about 700 m in Kerala and need 50 MB on the graphics card, 4 reach 450 m and need 22 MB. */
export function createSharp({ renderer, frame, token, many = 6, ask = (url, stop) => fetch(url, { signal: stop, credentials: 'omit', referrerPolicy: 'origin' }), clock = () => performance.now() }: { renderer: Pick<WebGLRenderer, 'copyTextureToTexture'>; frame: Frame; token: string | null; many?: 4 | 6; /** Our pages tell nobody where they are. Mapbox needs the name of the page, and only that, to see that the key may be used there. */ ask?: (url: string, stop: AbortSignal) => Promise<Response>; clock?: () => number }): Sharp {
  const cells: Cell[] = Array.from({ length: many * many }, () => ({ x: NaN, y: NaN, is: 'empty', shown: 0, tries: 0, again: 0, stop: null }))
  let target: DataTexture | null = null, here: DataTexture | null = null, trouble: string | null = null, waiting = 0, gone = false, ready: { cell: Cell; x: number; y: number; bitmap: ImageBitmap }[] = []
  const L = sharpLook, step = frame.side / SPLIT, whole = sharpReach(many)

  function begin(): void {
    // No numbers of its own: the graphics card makes the room, and the pictures go in one by one.
    target = new DataTexture(null, many * DOTS, many * DOTS); target.source.dataReady = false
    target.colorSpace = SRGBColorSpace; target.wrapS = target.wrapT = RepeatWrapping; target.magFilter = LinearFilter; target.minFilter = LinearMipmapLinearFilter; target.generateMipmaps = true; target.anisotropy = 8; target.needsUpdate = true
    here = new DataTexture(new Uint8Array(many * many), many, many, RedFormat); here.unpackAlignment = 1; here.needsUpdate = true
    L.uSharp.value = target; L.uSharpHere.value = here; L.uSharpMany.value = many; L.uSharpReach.value.set(whole * step * 0.6, whole * step * 0.98)
  }
  const empty = (c: Cell, x = NaN, y = NaN): void => { c.stop?.abort(); Object.assign(c, { x, y, is: 'empty', shown: 0, tries: 0, again: 0, stop: null }) }
  function end(): void {
    for (const c of cells) empty(c)
    for (const r of ready) r.bitmap.close()
    ready = []; target?.dispose(); here?.dispose(); target = here = null; L.uSharp.value = L.uSharpHere.value = null; L.uSharpOn.value = 0; sharpProgram.wanted = false
  }
  async function load(c: Cell): Promise<void> {
    const { x, y } = c, stop = new AbortController(), same = () => !gone && c.stop === stop; c.is = 'asked'; c.stop = stop; waiting++; asked++
    try {
      const r = await ask(`https://api.mapbox.com/v4/mapbox.satellite/${FINE}/${mod(x, ROUND)}/${y}@2x.jpg90?access_token=${token}`, stop.signal)
      if (r.status === 401 || r.status === 403) { trouble = 'Mapbox does not accept the key of this page, so the sharp ground is off.'; return }
      if (r.status === 404) { if (same()) c.is = 'none'; return }
      if (!r.ok) throw Error(String(r.status))
      const bitmap = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
      if (same() && bitmap.width === DOTS && bitmap.height === DOTS) ready.push({ cell: c, x, y, bitmap }); else { bitmap.close(); if (same()) c.is = 'none' }
    } catch { if (same()) { c.is = 'empty'; c.again = clock() + AGAIN * 2 ** Math.min(c.tries++, 4) } } finally { waiting--; if (c.stop === stop) c.stop = null }
  }
  return {
    update(x, z, dt, on) {
      if (gone) return
      const want = on && !!token && !trouble; if (want && !target) begin()
      if (!target || !here) return
      sharpProgram.wanted = want || L.uSharpOn.value > 0
      L.uSharpOn.value = Math.min(1, Math.max(0, L.uSharpOn.value + (want && sharpProgram.ready ? dt : -dt) / 1.2))
      if (!want && L.uSharpOn.value === 0) return end()
      L.uSharpWho.value.set(x, z); const px = frame.zero.x * SPLIT + x / step, py = frame.zero.y * SPLIT + z / step, from = sharpFrom(px, py, many), now = clock(); let next: Cell | null = null, near = Infinity
      for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) {
        const tx = from.x + i, ty = from.y + j, c = cells[mod(ty, many) * many + mod(tx, many)]; if (c.x !== tx || c.y !== ty) empty(c, tx, ty)
        // What lies in a corner is never seen, for the sharp ground is round.
        const far = sharpFar(px, py, c); if (want && c.is === 'empty' && now >= c.again && ty >= 0 && ty < ROUND && far < whole && far < near) { near = far; next = c }
      }
      if (next && waiting < ASKS && asked < MOST) void load(next)
      // One picture in a frame, for it stops everything else for a moment. And none while the card still translates the program: the page would have to wait for that.
      const r = sharpProgram.ready ? ready.shift() : undefined; if (r) { if (r.cell.x === r.x && r.cell.y === r.y) { const t = new Texture(r.bitmap); renderer.copyTextureToTexture(t, target, null, new Vector2(mod(r.x, many) * DOTS, mod(r.y, many) * DOTS)); t.dispose(); r.cell.is = 'here' } r.bitmap.close() }
      const bytes = here.image.data as Uint8Array; let changed = false
      cells.forEach((c, k) => { if (c.is === 'here' && c.shown < 1) c.shown = Math.min(1, c.shown + dt / GROW); const b = Math.round(c.shown * c.shown * (3 - 2 * c.shown) * 255); if (bytes[k] !== b) { bytes[k] = b; changed = true } })
      if (changed) here.needsUpdate = true
    },
    trouble: () => trouble,
    numbers: (): Record<string, string> => (target ? { 'sharp pictures': `${cells.filter((c) => c.is === 'here').length} here, ${asked} asked for` } : {}),
    dispose() { if (gone) return; gone = true; end() },
  }
}

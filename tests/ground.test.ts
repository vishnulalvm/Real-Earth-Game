import { describe, expect, it } from 'vitest'
import { DataTexture, type Material, type Mesh } from 'three'
import { COVER } from '../src/data/pack'
import { KINDS } from '../src/ground/kinds'
import { groundMaterial, repeats } from '../src/ground/material'
import { meet, type Sheet } from '../src/ground/meet'
import { NOISE_SIZE, noiseBytes } from '../src/ground/noise'
import { makingPlain } from '../src/ground/plain'
import { makeLook } from '../src/world/look'

const sheet = (n: number, each: number, seed: number): Sheet => ({ width: n, height: n, each, data: Uint8Array.from({ length: n * n * each }, (_, i) => (i * 37 + seed * 91) % 251) })
const column = (s: Sheet, data: Uint8Array, x: number) => Array.from({ length: s.height * s.each }, (_, i) => data[(Math.floor(i / s.each) * s.width + x) * s.each + (i % s.each)])

describe('the ground', () => {
  it('has a look for each kind of cover', () => { expect(KINDS.length).toBe(Object.keys(COVER).length) })
  it('repeats its noise a whole number of times in a square, so no seam is seen', () => { for (const side of [400, 1201.7, 19_567]) for (const n of repeats(side)) { expect(Number.isInteger(n)).toBe(true); expect(n).toBeGreaterThan(0) } })
  it('has noise that repeats without a jump and has its middle at one half', () => {
    const n = NOISE_SIZE, a = noiseBytes()
    for (const c of [0, 2, 3]) {
      let inside = 0, over = 0, sum = 0
      for (let y = 0; y < n; y++) { inside += Math.abs(a[(y * n + 200) * 4 + c] - a[(y * n + 201) * 4 + c]); over += Math.abs(a[(y * n + n - 1) * 4 + c] - a[y * n * 4 + c]) }
      for (let i = c; i < a.length; i += 4) sum += a[i]
      expect(over).toBeLessThan(inside * 1.6 + n); expect(Math.abs(sum / (n * n) - 127.5)).toBeLessThan(3)
    }
  })
  it('gives two squares that meet the same edge', () => {
    for (const how of ['mean', 'pick'] as const) {
      const a = sheet(16, how === 'mean' ? 4 : 1, 1), b = sheet(16, how === 'mean' ? 4 : 1, 2)
      const west = meet(a, { east: b }, how), east = meet(b, { west: a }, how)
      expect(column(a, west, 15)).toEqual(column(b, east, 0)); expect(column(a, west, 14)).toEqual(column(a, a.data, 14))
    }
  })
  it('finds its neighbours by itself when drawn, and does not touch the bytes of the package', () => {
    const look = makeLook(), side = 1200, make = (seed: number, x: number) => {
      const s = sheet(8, 4, seed), before = s.data.slice(), picture = new DataTexture(s.data, 8, 8), material = groundMaterial({ picture, cover: null, side, detail: 'near' }, look)
      const plain = makingPlain(look, side), mesh = plain.group.children[4] as Mesh; mesh.position.set(x, 0, 0); mesh.updateMatrixWorld(true)
      return { s, before, picture, material, mesh }
    }
    const a = make(1, 0), b = make(2, side)
    const draw = (o: { material: Material; mesh: Mesh }) => o.material.onBeforeRender(null as never, null as never, null as never, o.mesh.geometry, o.mesh, null as never)
    draw(a); draw(b)
    const pa = a.picture.image.data as Uint8Array, pb = b.picture.image.data as Uint8Array
    expect(column(a.s, pa, 7)).toEqual(column(b.s, pb, 0)); expect(a.s.data).toEqual(a.before)
    a.material.dispose(); b.material.dispose()
  })
})

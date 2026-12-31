import { describe, expect, it, vi } from 'vitest'
import { DataTexture, ShaderLib, Texture, Vector3, Vector4, type Material, type Mesh, type WebGLProgramParametersWithUniforms } from 'three'
import { drawHouses } from '../src/built/houses.draw'
import { THIN as HOUSE_THIN, WIDE as HOUSE_WIDE } from '../src/built/houses.build'
import { drawMiddle } from '../src/built/middle'
import { drawRoads } from '../src/built/roads.draw'
import { THIN as ROAD_THIN, WIDE as ROAD_WIDE } from '../src/built/roads.build'
import type { Part } from '../src/built/shape'
import { groundMaterial } from '../src/ground/material'
import { NONE, SNOW_LIES, SNOW_RANGE } from '../src/ground/snow'
import { farMaterial, fieldMaterial, grassMaterial, plantMaterial, plantShadow } from '../src/plants/materials'
import { FORMS } from '../src/plants/shapes'
import { makeLook } from '../src/world/look'
import { MADE, NO_SNOW } from '../src/world/parts'

// leaves are painted on a canvas, which only a browser has
vi.mock('../src/plants/leaves', async () => { const { DataTexture: T } = await import('three'); return { leafPicture: () => new T(new Uint8Array(4), 1, 1) } })

/* The very words of the shader, as JavaScript: they only calculate with single numbers. */
const words = SNOW_LIES.slice(0, SNOW_LIES.indexOf('vec3 snowFaded')).replace(/\/\*[\s\S]*?\*\//g, '').replace('uniform float uSnow;', '').replace(/float (\w+)\(([^)]*)\) \{/g, (_, name: string, args: string) => `function ${name}(${args.replace(/float /g, '')}) {`).replace(/float /g, 'let ')
const at = (snow: number) => {
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), smoothstep = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
  return new Function('uSnow', 'clamp', 'smoothstep', `${words}; return { deep: snowDeep, on: snowOn }`)(snow, clamp, smoothstep) as { deep: (high: number) => number; on: (deep: number, up: number, lumps: number, holds: number) => number }
}
const chance = Array.from({ length: 401 }, (_, i) => i / 400)
/** Chance as the noise has it: most of it near the middle. */
const mean = (f: (lumps: number) => number) => { let sum = 0, all = 0; for (const c of chance) { const w = Math.exp(-(((c - 0.5) / 0.25) ** 2) / 2); sum += w * f(c); all += w } return sum / all }

describe('how much snow lies', () => {
  const s = at(1600)
  it('is none 150 m below the line and everything 150 m above it, whatever the chance', () => {
    for (const c of [-0.4, ...chance, 1.5]) { expect(s.on(s.deep(1600 - SNOW_RANGE), 1, c, 1)).toBe(0); expect(s.on(s.deep(900), 1, c, 1)).toBe(0); expect(s.on(s.deep(1600 + SNOW_RANGE), 1, c, 1)).toBe(1); expect(s.on(s.deep(4000), 1, c, 1)).toBe(1) }
  })
  it('is half on the line itself', () => { expect(mean((c) => s.on(0, 1, c, 1))).toBeCloseTo(0.5, 1) })
  it('never gets less with the height, and never jumps', () => {
    for (const c of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const up of [0.5, 0.65, 0.8, 1]) { let before = 0; for (let h = 1400; h < 3400; h += 5) { const v = s.on(s.deep(h), up, c, 1); expect(v).toBeGreaterThanOrEqual(before - 1e-9); expect(v - before).toBeLessThan(0.25); before = v } }
  })
  it('lies in patches: at the line some places are white and others bare', () => { const all = chance.map((c) => s.on(0, 1, c, 1)); expect(Math.min(...all)).toBe(0); expect(Math.max(...all)).toBe(1) })
  it('does not stay on walls and rock faces, also when it is very deep', () => { for (const deep of [0, 1, 4, 20]) for (const c of chance) { expect(s.on(deep, 0, c, 1)).toBe(0); expect(s.on(deep, 0.2, c, 1)).toBe(0) } })
  it('lies on a slope of 35 degrees, and on a steep roof it holds better when it is deep', () => { expect(mean((c) => s.on(2, Math.cos(0.61), c, 1))).toBeGreaterThan(0.95); expect(mean((c) => s.on(8, 0.57, c, 1))).toBeGreaterThan(mean((c) => s.on(1, 0.57, c, 1))) })
  it('is right at every line from the highest mountain to far below the sea', () => { for (const line of [6000, 1400, 0, -500, -1000]) { const l = at(line); expect(l.on(l.deep(line + 151), 1, 0.9, 1)).toBe(1); expect(l.on(l.deep(line - 151), 1, 0.1, 1)).toBe(0) } })
  it('counts "no snow at all" as none, also far above the highest mountain', () => { expect(NO_SNOW).toBeGreaterThan(Number(NONE)); expect(Number(NONE)).toBeGreaterThan(9000 + SNOW_RANGE) })
})

type Shader = WebGLProgramParametersWithUniforms
const compile = (m: Material, kind: 'lambert' | 'depth' = 'lambert') => { const lib = ShaderLib[kind], s = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader } as unknown as Shader; m.onBeforeCompile(s, null as never); return s }
const part = (wide: number, thin: number): Part => ({ shorts: new Int16Array(wide * 3), bytes: new Int8Array(thin * 3), index: new Uint16Array([0, 1, 2]), fine: null, at: [0, 0, 0], scale: 1, ball: [0, 0, 0, 1] }) as unknown as Part
const parts = (wide: number, thin: number) => [part(wide, thin), ...Array<null>(15).fill(null)]
const first = (d: { blocks: ({ traverse: (f: (o: unknown) => void) => void } | null)[] }) => { let m: Material | null = null; d.blocks[0]!.traverse((o) => { m ??= ((o as Mesh).material as Material) ?? null }); return m! }
const own = { uEye: { value: new Vector3() }, uBorn: { value: 1 }, uFine: { value: 40 }, uNear: { value: 90 }, uSmall: { value: 0.01 } }
const all = (look = makeLook()): Record<string, [Material, 'lambert' | 'depth']> => {
  const skin = { picture: new DataTexture(new Uint8Array(4), 1, 1), cover: null, side: 1200 }
  return {
    'near ground': [groundMaterial({ ...skin, detail: 'near' }, look), 'lambert'], 'middle ground': [groundMaterial({ ...skin, detail: 'middle' }, look), 'lambert'], 'far ground': [groundMaterial({ ...skin, detail: 'far' }, look), 'lambert'],
    roads: [first(drawRoads({ parts: parts(ROAD_WIDE, ROAD_THIN), region: 0 } as never, look)), 'lambert'], houses: [first(drawHouses({ parts: parts(HOUSE_WIDE, HOUSE_THIN), region: 0, count: 1 } as never, look)), 'lambert'], 'far houses': [first(drawMiddle({ parts: parts(4, 4), region: 0 } as never, look)), 'lambert'],
    plants: [plantMaterial(look, own, 2), 'lambert'], tea: [plantMaterial(look, own, 1, true), 'lambert'], 'shadow of plants': [plantShadow(look, own, 1), 'depth'],
    'far plants': [farMaterial(look, own, new Texture(), 10, FORMS.map(() => new Vector4())), 'lambert'], fields: [fieldMaterial(look, own), 'lambert'], grass: [grassMaterial(look, { uFeet: { value: [0, 0, 0] }, uMoved: { value: [0, 0] } }, { value: [0, 17] }), 'lambert'],
  }
}
const guard = `if (uSnow < ${NONE}`
/** The shader without all that runs only where there is snow. */
const without = (code: string) => {
  for (let i = code.indexOf(guard); i >= 0; i = code.indexOf(guard)) {
    let k = code.indexOf('(', i), open = 0; do { open += code[k] === '(' ? 1 : code[k] === ')' ? -1 : 0; k++ } while (open)
    while (code[k] === ' ') k++
    if (code[k] === '{') { do { open += code[k] === '{' ? 1 : code[k] === '}' ? -1 : 0; k++ } while (open) } else k = code.indexOf(';', k) + 1
    code = code.slice(0, i) + code.slice(k)
  }
  return code
}
const called = (code: string, name: string) => (code.match(new RegExp(`(?<!(?:float|vec3) )\\b${name}\\(`, 'g')) ?? []).length

describe('every material of the land', () => {
  it('reads the one shared number, so that all change together', () => { const look = makeLook(); for (const [name, [m, kind]] of Object.entries(all(look))) expect(compile(m, kind).uniforms.uSnow, name).toBe(look.snow) })
  it('has snow, and does nothing for it when there is none', () => {
    for (const [name, [m, kind]] of Object.entries(all())) {
      const s = compile(m, kind), code = `${s.vertexShader}\n${s.fragmentShader}`, rest = without(code)
      expect(code.includes(guard), name).toBe(true); for (const f of ['snowOn', 'snowFaded', 'snowWhite']) expect(called(rest, f), `${name} ${f}`).toBe(0)
      expect(rest.replace('float gWhite = 0.;', '').match(/gWhite\s*=[^=]/), name).toBeNull()
    }
  })
  it('needs no other program when it begins to snow, also while the land is being made', () => {
    for (const made of [MADE, 100]) {
      const look = makeLook(); look.made.grid.value = look.made.heights.value = look.made.picture.value = made; const m = all(look), keys = () => Object.values(m).map(([x]) => x.customProgramCacheKey()), texts = () => Object.values(m).map(([x, kind]) => compile(x, kind).fragmentShader), k = keys(), t = texts()
      for (const snow of [2000, 1400, -1000]) { look.snow.value = snow; expect(keys()).toEqual(k); expect(texts()).toEqual(t) }
    }
  })
  it('needs no other picture for it', () => { for (const [name, [m, kind]] of Object.entries(all())) for (const key of Object.keys(compile(m, kind).uniforms)) expect(key.startsWith('uSnow') ? key : 'uSnow', name).toBe('uSnow') })
  it('gives the land the height from the eye and not from the corners: that alone cost a millisecond', () => { const [m] = all()['near ground'], s = compile(m); expect(s.fragmentShader.match(/snowDeep\(vWorld/)).toBeNull(); expect(s.fragmentShader).toContain('snowDeep(snowHigh(vViewPosition))') })
})

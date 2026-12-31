import { expect, test, vi } from 'vitest'
import type { WebGLRenderer } from 'three'
test('a slow computer gets fewer points first, then fewer plants, and a good one keeps everything', async () => {
  vi.stubGlobal('devicePixelRatio', 2); vi.stubGlobal('innerWidth', 800); vi.stubGlobal('innerHeight', 600); vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('document', { hidden: false })
  const { createSizes } = await import('../src/visit/sizes'), renderer = { setPixelRatio: () => {}, setSize: () => {} } as unknown as WebGLRenderer
  const good = createSizes(renderer, () => {}); for (let i = 0; i < 6000; i++) good.felt(1 / 60); expect([good.ratio(), good.level()]).toEqual([2, 2])
  // One slow picture now and then is no reason to change anything.
  const nearly = createSizes(renderer, () => {}); for (let i = 0; i < 6000; i++) nearly.felt(i % 40 ? 1 / 60 : 0.1); expect(nearly.level()).toBe(2)
  const bad = createSizes(renderer, () => {}), seen: string[] = []; for (let i = 0; i < 1200; i++) { bad.felt(1 / 25); const s = `${bad.ratio().toFixed(2)} ${bad.level()}`; if (seen.at(-1) !== s) seen.push(s) }
  expect(seen).toEqual(['2.00 2', '1.75 2', '1.50 2', '1.25 2', '1.20 2', '1.20 1', '0.95 1', '0.80 1', '0.80 0'])
  bad.set('high'); expect([bad.ratio(), bad.level()]).toEqual([2, 2]); bad.set('low'); expect([bad.ratio(), bad.level()]).toEqual([1, 0])
})

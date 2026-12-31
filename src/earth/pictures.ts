/** Loads a picture beside the drawing, so that nothing stops while it is unpacked. The first row is the north. */
import * as THREE from 'three'
export async function loadPicture(url: string, signal?: AbortSignal): Promise<THREE.Texture> {
  const r = await fetch(url, { signal }); if (!r.ok) throw new Error(`${url}: ${r.status}`)
  const bits = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none' }); if (signal?.aborted) { bits.close(); throw new DOMException('no longer needed', 'AbortError') }
  const t = new THREE.Texture(bits); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true
  // Once the graphics card has it, the unpacked picture is only a burden.
  t.onUpdate = () => { bits.close(); t.onUpdate = null }
  t.addEventListener('dispose', () => bits.close())
  return t
}

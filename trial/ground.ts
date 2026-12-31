/** A small piece of real land for trying one part by itself: 3 x 3 squares, simple light, everything there at once. Not part of the page. */
import * as THREE from 'three'
import { readPack, heightIn } from '../src/data/pack'
import { cornerOf, frameAt, placeFrom, squareAt, toMetres, type Place } from '../src/world/geo'
import { groundMaterial } from '../src/ground/material'
import { makeLook } from '../src/world/look'
import type { Ground, Look, Piece } from '../src/world/parts'

export interface Trial { scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; look: Look; ground: Ground; pieces: Piece[]; start: THREE.Vector3; place: Place; sun: THREE.DirectionalLight; /** Calls back in each frame with the seconds since the last. */ run: (frame?: (dt: number) => void) => void }

/** `around`: squares to each side. The address may say #at=lat,lon and &cam=x,y,z&to=x,y,z in metres from the place, y above the ground there. */
export async function openTrial({ around = 1, every = 1 } = {}): Promise<Trial> {
  const place = placeFrom(location.hash) ?? { lat: 10.77, lon: 76.74 }, frame = frameAt(place), look = makeLook(), side = frame.side, at = toMetres(frame, place)
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.setSize(innerWidth, innerHeight)
  document.body.style.margin = '0'; document.body.append(renderer.domElement)
  const scene = new THREE.Scene(); scene.background = look.haze.value; const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.2, 30_000)
  const sun = new THREE.DirectionalLight('#fff2dc', 2.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 900 }); sun.shadow.normalBias = 0.06
  scene.add(new THREE.HemisphereLight('#dfeaf5', '#7d8a5e', 1.5), sun, sun.target)
  const pieces: Piece[] = await Promise.all(Array.from({ length: (2 * around + 1) ** 2 }, async (_, i) => {
    const tile = { x: frame.zero.x + (i % (2 * around + 1)) - around, y: frame.zero.y + Math.floor(i / (2 * around + 1)) - around }
    const r = await fetch(`/api/square/15/${tile.x}/${tile.y}`); if (!r.ok) throw Error(`square ${tile.x}/${tile.y}: ${await r.text()}`)
    const pack = readPack(await r.arrayBuffer()); return { tile, version: pack.version, pack, ...cornerOf(frame, tile) }
  }))
  for (const p of pieces) {
    const h = p.pack.heights(), n = (p.pack.n - 1) / every + 1, wide = p.pack.n + 2, cell = side / (p.pack.n - 1), pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), index = new Uint32Array((n - 1) ** 2 * 6), v = new THREE.Vector3()
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, a = (j * every + 1) * wide + i * every + 1; pos.set([i * every * cell, h[a], j * every * cell], k * 3); v.set(h[a - 1] - h[a + 1], 2 * cell, h[a - wide] - h[a + wide]).normalize().toArray(nor, k * 3); uv.set([i / (n - 1), j / (n - 1)], k * 2)
      if (i < n - 1 && j < n - 1) index.set([k, k + n, k + 1, k + 1, k + n, k + n + 1], (j * (n - 1) + i) * 6)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(index, 1))
    const pic = p.pack.picture(), cov = p.pack.cover(); let picture: THREE.DataTexture | null = null, cover: THREE.DataTexture | null = null
    if (pic) { const rgba = new Uint8Array(pic.width * pic.height * 4).fill(255); for (let i = 0; i < pic.width * pic.height; i++) rgba.set(pic.rgb.subarray(i * 3, i * 3 + 3), i * 4); picture = new THREE.DataTexture(rgba, pic.width, pic.height); picture.colorSpace = THREE.SRGBColorSpace; picture.magFilter = THREE.LinearFilter; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.generateMipmaps = true; picture.anisotropy = 8; picture.needsUpdate = true }
    if (cov) { cover = new THREE.DataTexture(cov.cells.slice(), cov.n, cov.n, THREE.RedFormat); cover.needsUpdate = true }
    const m = new THREE.Mesh(g, groundMaterial({ picture, cover, side, detail: 'near' }, look)); m.position.set(p.x, 0, p.z); m.receiveShadow = true; scene.add(m)
  }
  const ground: Ground = { frame, pieces: () => pieces, onPieces: () => () => {}, onShift: () => () => {}, height: (x, z) => { const t = squareAt(frame, x, z), p = pieces.find((q) => q.tile.x === t.x && q.tile.y === t.y); return p ? heightIn(p.pack.heights(), p.pack.n, (x - p.x) / side, (z - p.z) / side) : null } }
  const start = new THREE.Vector3(at.x, ground.height(at.x, at.z) ?? 0, at.z); look.from.value.set(at.x, at.z)
  const three = (key: string, or: number[]) => new THREE.Vector3(...((new RegExp(`${key}=(-?[\\d.]+),(-?[\\d.]+),(-?[\\d.]+)`).exec(location.hash)?.slice(1).map(Number) ?? or) as [number, number, number])).add(start)
  camera.position.copy(three('cam', [0, 60, 160])); camera.lookAt(three('to', [0, 0, 0]))
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() })
  const run = (frameCall?: (dt: number) => void) => {
    let last = performance.now(), shown = 0
    renderer.setAnimationLoop((t) => {
      const dt = Math.min((t - last) / 1000, 0.1); last = t; look.time.value += dt; frameCall?.(dt)
      sun.position.copy(camera.position).setY(start.y).addScaledVector(look.sun.value, 400); sun.target.position.copy(camera.position).setY(start.y)
      renderer.render(scene, camera); if (++shown === 5) document.documentElement.dataset.ready = '1'
    })
  }
  Object.assign(window, { trial: { scene, camera, renderer, look, ground, start }, numbers: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }) })
  return { scene, camera, renderer, look, ground, pieces, start, place, sun, run }
}

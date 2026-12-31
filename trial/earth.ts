/** The Earth by itself. Keys: 1 Palakkad, 2 Paris, 3 Auckland, 0 up again, Esc skip, N north. Address: #time=2026-06-21T12:00Z&at=lat,lon&km=2000&calm */
import * as THREE from 'three'
import { createEarth, type Fly } from '../src/earth/earth'
import { placeFrom } from '../src/world/geo'
const has = (k: string) => new RegExp(`[#&]${k}(?:=([^&]*))?(?:&|$)`).exec(location.hash), time = has('time')?.[1], start = placeFrom(location.hash)
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); document.body.prepend(renderer.domElement)
const make = () => createEarth({ renderer, dom: renderer.domElement, calm: !!has('calm'), now: time ? () => new Date(time) : undefined, start: start ?? undefined })
let earth = make(), way: Fly | null = null, last = performance.now(), told = false
const veil = document.getElementById('veil')!, say = document.getElementById('say')!, places = { 1: { lat: 10.77, lon: 76.74 }, 2: { lat: 48.857, lon: 2.352 }, 3: { lat: -36.85, lon: 174.76 } } as Record<string, { lat: number; lon: number }>
const fit = () => { renderer.setSize(innerWidth, innerHeight); earth.resize(innerWidth, innerHeight) }; addEventListener('resize', fit); fit()
const setUp = () => { earth.onTap((p) => { earth.dot(p); say.textContent = `${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}` }); if (start) earth.look(start, Number(has('km')?.[1]) || undefined) }; setUp()
let to = places[1]
addEventListener('keydown', (e) => { if (places[e.key]) { to = places[e.key]; way = earth.flyTo(to) } else if (e.key === '0') void earth.rise(to); else if (e.key === 'Escape') way?.skip(); else if (e.key === 'n') earth.north() })
const frame = (t: number) => { const dt = (t - last) / 1000; last = t; earth.update(dt); renderer.render(earth.scene, earth.camera); veil.style.opacity = String(earth.veil()); Object.assign(window, { earth }) }
renderer.setAnimationLoop(frame)
/** Megabytes of pictures until the Earth is there, and in how many milliseconds. */
let first = { firstMB: 0, firstMs: 0 }
const settle = async () => { await earth.ready; first = { firstMB: +(performance.getEntriesByType('resource').filter((r) => r.name.includes('/earth/') && /\.(webp|json)/.test(r.name)).reduce((s, r) => s + (r as PerformanceResourceTiming).encodedBodySize, 0) / 1e6).toFixed(3), firstMs: Math.round(performance.now()) }; const t = performance.now(); while (performance.now() - t < 9000) { await new Promise((f) => setTimeout(f, 150)); if (performance.now() - t > 1900 && !earth.waiting()) break } if (!told) { told = true; document.documentElement.dataset.ready = '1' } }
/** Makes and frees the Earth so many times, and says what is left on the graphics card. */
const again = async (n: number) => { const seen: number[][] = []; for (let i = 0; i < n; i++) { earth.dispose(); earth = make(); fit(); setUp(); await earth.ready; await new Promise((f) => setTimeout(f, 250)); seen.push([renderer.info.memory.geometries, renderer.info.memory.textures]) } return seen }
Object.assign(window, { earth, again, numbers: () => ({ ...first, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, say: say.textContent }) })
void settle()

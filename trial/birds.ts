/** Every kind of bird next to each other, in every state: for looking at the shapes. Not part of the page. */
import * as THREE from 'three'
import { makeBirds } from '../src/sky/birds-shape'
import { BIRDS, NAMES, numberOf, type BirdName } from '../src/sky/birds-kinds'
import { makeLook } from '../src/world/look'

const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement); renderer.shadowMap.enabled = true
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.02, 3000), look = makeLook(); scene.background = new THREE.Color('#a9c4dc'); look.haze.value.set('#a9c4dc'); look.hazeFrom.value = 800; look.hazeTo.value = 9000
const sun = new THREE.DirectionalLight('#fff1dc', 2.6); sun.position.set(-3, 5, 4); scene.add(sun, new THREE.HemisphereLight('#bcd3ee', '#6f6a55', 1.5)); look.sun.value.set(-3, 5, 4).normalize()
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() })
const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7f8a62' })); scene.add(floor)
const birds = makeBirds(40, look); scene.add(birds.mesh)
type State = 'stands' | 'pecks' | 'looks' | 'walks' | 'opens' | 'up' | 'down' | 'glides' | 'lands' | 'swims'
interface One { kind: BirdName; x: number; y?: number; z?: number; turn?: number; state?: State; bank?: number }
let n = 0
/** Each bird, where it is and what it does. */
function put(list: One[]) {
  n = list.length; list.forEach((o, i) => {
    const k = i * 4, s = o.state ?? 'stands', a = ((o.turn ?? 90) * Math.PI) / 180, air = s === 'up' || s === 'down' || s === 'glides'
    birds.place.set([o.x, o.y ?? 0, o.z ?? 0, numberOf(o.kind)], k); birds.way.set([Math.sin(a), -Math.cos(a), o.bank ?? 0, s === 'lands' ? 0.7 : s === 'opens' ? 0.5 : 0.06], k)
    birds.wing.set([air || s === 'lands' ? 1 : s === 'opens' ? 0.45 : 0, s === 'up' || s === 'lands' ? 1.3 : s === 'down' ? 4.7 : 0.4, air && s !== 'glides' ? 0.75 : s === 'lands' ? 0.8 : s === 'opens' ? 0.4 : 0, 1], k)
    birds.act.set([s === 'looks' ? 0.9 : 0, s === 'pecks' ? 1 : 0, 0.9, s === 'walks' ? 1 : 0], k); birds.spot.set([0, 0, o.y ?? 0, 1], k); birds.more.set([air ? 0 : 1, s === 'lands' ? 1 : 0, s === 'swims' ? 1 : 0, 1], k)
  }); birds.show(n)
}
const see = (from: number[], to: number[], fov = 30) => { camera.position.set(from[0]!, from[1]!, from[2]!); camera.fov = fov; camera.lookAt(to[0]!, to[1]!, to[2]!); camera.updateProjectionMatrix() }
/** All kinds in one state, each as large as the others in the picture. */
function row(names: BirdName[], states: State[], big: number) { put(names.flatMap((kind, i) => states.map((state, j) => ({ kind, state, x: (i - (names.length - 1) / 2) * big, y: ['up', 'down', 'glides'].includes(state) ? big * 0.45 * j : 0, z: -j * big * 0.9, turn: 65 })))) }
Object.assign(window, { put, see, row, NAMES, BIRDS, look, camera, scene, info: () => renderer.info.render })
renderer.setAnimationLoop(() => { renderer.render(scene, camera); document.documentElement.dataset.ready = '1' })

/** The visitor's own things, standing in the world: a photo as a cut-out that always shows its side, a 3D file as it is. */
import { BufferAttribute, CanvasTexture, CircleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace, PlaneGeometry, Texture, type Camera, type Object3D, type Scene } from 'three'
import type { Ground } from '../world/parts'
import { toMetres, toPlace } from '../world/geo'
import { readModel } from './model'
import { feelOf } from '../person/bike-feel'
import { lifeOf, type Life } from './life'
import { farFrom, getOn, mainColour } from './ride'
import type { Asset, Rider, Spot } from './shelf'
import type { Living, Use } from './world'

/** Metres from the visitor up to which they are drawn, and for how long they grow in. */
const FAR = 450, GROW = 0.8, HAND = 2.6
interface Made { thing: Object3D; free: () => void; /** 0 day .. 1 night. */ night?: (v: number) => void; /** What it can do. */ life?: Life | null; /** Of a photo. */ paint?: string; /** Of a 3D file: which way it looks, and how high one sits on it. */ front?: number; seat?: number }
interface Standing { key: string; asset: Asset; group: Group; born: number; made: Made | null; /** Its file is being read. */ waits: boolean; /** Somebody sits on it, or holds it. */ ridden: boolean; /** It was given to what makes it live. */ lives: boolean }
/** How it is used, and from how near. */
const useOf = (s: Standing): Use | null => { const life = s.made?.life; return life?.is === 'gun' ? 'gun' : life?.is === 'drive' ? life.kind : s.asset.ride }
export type Assets = ReturnType<typeof createAssets>

export function createAssets({ scene, ground, calm, level, say, living = null, floats = () => null }: { scene: Scene; ground: Ground; calm: boolean; /** How high the road or the land is there. `low`: under the bridge. */ level: (x: number, z: number, low?: boolean) => number | null; say: (text: string) => void; living?: Living | null; /** How high a boat lies there on the water. */ floats?: (x: number, z: number, draft: number) => number | null }) {
  const all = new Map<string, Standing>(); let gone = false
  /** A new place alone does not need the file again. */
  const keyOf = (a: Asset) => `${a.kind} ${a.wide} ${a.high} ${a.file.size} ${a.added}`
  /** `old`: a better one came for this. The old one stands there until the new one is ready. */
  function add(asset: Asset, old: Standing | null = null): void {
    const s: Standing = { key: keyOf(asset), asset, group: new Group(), born: old?.born ?? 0, made: old?.made ?? null, waits: true, ridden: false, lives: false }; if (old) still(old); old?.group.removeFromParent(); all.set(asset.id, s); if (s.made) s.group.add(s.made.thing); s.group.visible = false; scene.add(s.group)
    void (asset.kind === 'photo' ? photo(asset) : model(asset)).then((made) => { if (gone || all.get(asset.id) !== s) return made.free(); if (s.made) { s.made.thing.removeFromParent(); s.made.free(); s.born = 0.4 } s.waits = false; s.made = made; s.group.add(made.thing) }, () => { if (!gone && all.get(asset.id) === s) say(`"${asset.name}" cannot be shown. Add it again on the page "Photos and maps of your place".`) })
  }
  /** It is not alive any more: it only stands there again. */
  function still(s: Standing): void { if (s.lives) living?.remove(s.asset.id); s.lives = false }
  function remove(s: Standing): void { still(s); all.delete(s.asset.id); s.group.removeFromParent(); s.made?.thing.removeFromParent(); s.made?.free() }
  return {
    /** All things of the visitor. Those that stand nowhere are not loaded. */
    show(list: Asset[]) {
      const want = new Map(list.filter((a) => a.at).map((a) => [a.id, a]))
      for (const s of all.values()) { const a = want.get(s.asset.id); if (!a) remove(s); else if (keyOf(a) !== s.key && !s.ridden) add(a, s); else { if (a.at!.lat !== s.asset.at!.lat || a.at!.lon !== s.asset.at!.lon || a.at!.low !== s.asset.at!.low) { s.born = 0; still(s) } s.asset = a } }
      for (const a of want.values()) if (!all.has(a.id)) add(a)
    },
    /** `night`: 0 day .. 1 night, for what shines then. */
    update(camera: Camera, focus: { x: number; z: number }, dt: number, night = 0) {
      for (const s of all.values()) {
        s.made?.night?.(night)
        // Asked in each frame: the zero point moves, and the land under it can get better.
        const life = s.made?.life, p = toMetres(ground.frame, s.asset.at!), y = s.made && !s.ridden && Math.hypot(p.x - focus.x, p.z - focus.z) < FAR ? (life?.is === 'drive' && life.draft !== undefined ? floats(p.x, p.z, feelOf('boat', life).draft ?? life.draft) : null) ?? level(p.x, p.z, s.asset.at!.low) : null; s.group.visible = y !== null; /* a pet of the visitor comes along, also far from here */ if (y === null) { if (!(life?.is === 'animal' && life.pet)) still(s); continue }
        if (living && life?.is === 'animal') { if (!s.lives && !s.waits) { s.lives = true; living.add(s.asset.id, { model: s.made!.thing, life, /* only the visitor sees it, so nobody is told of it */ thing: '', rev: s.asset.rev ?? 1, x: p.x, z: p.z, turn: s.asset.at!.turn, low: s.asset.at!.low === true, pet: life.pet }) } if (s.lives && living.moves(s.asset.id)) s.group.visible = false }
        s.born = calm ? 1 : Math.min(1, s.born + dt / GROW); s.group.scale.setScalar(Math.max(0.001, 1 - (1 - s.born) ** 3)); s.group.position.set(p.x, y, p.z)
        s.group.rotation.y = s.asset.kind === 'photo' ? Math.atan2(camera.position.x - p.x, camera.position.z - p.z) : (-s.asset.at!.turn * Math.PI) / 180
      }
    },
    /** The nearest one that can be ridden or held, within some steps. `full`: something is in the hand already. */
    near(x: number, z: number, full = false): { id: string; far: number; kind: Use } | null {
      let best: { id: string; far: number; kind: Use } | null = null; for (const s of all.values()) { const kind = useOf(s); if (!kind || !s.made || s.waits || s.ridden || (full && kind === 'gun')) continue; const p = toMetres(ground.frame, s.asset.at!), box = s.made.life?.is === 'drive' ? s.made.life.box : null, far = kind === 'gun' ? Math.hypot(x - p.x, z - p.z) : farFrom(kind, x - p.x, z - p.z, s.asset.at!.turn, box ? box.front + box.back : s.asset.wide, box ? box.wide * 2 : undefined); if (far < (kind === 'gun' ? HAND : getOn(kind)) && far < (best?.far ?? 1e9)) best = { id: s.asset.id, far, kind } } return best
    },
    /** Somebody gets on, or takes it into the hand: it is not drawn here any more. `thing`: a 3D file with its front to the north. */
    take(id: string) {
      const s = all.get(id), kind = s && useOf(s); if (!s?.made || s.waits || !kind) return null; s.ridden = true; s.group.visible = false; let own: { thing: Object3D; seat: number; hands?: Rider['hands']; feet?: Rider['feet'] } | null = null
      if (s.asset.kind === 'model') { const thing = new Group().add(s.made.thing); thing.rotation.y = s.made.front ?? 0; own = { thing, seat: s.made.seat ?? 0.8, hands: s.asset.rider?.hands, feet: s.asset.rider?.feet } }
      return { kind, name: s.asset.name, turn: s.asset.at!.turn, ...toMetres(ground.frame, s.asset.at!), paint: s.made.paint ?? null, life: s.made.life ?? null, /* what only the visitor sees is a plain one for the others */ thing: null, rev: s.asset.rev ?? 1, spot: null, own }
    },
    /** A place in metres as it is kept. `heading`: radians, where its front looks. */
    at(id: string, x: number, z: number, heading: number, low: boolean): Spot { const d = ((heading - (all.get(id)?.made?.front ?? 0)) * 180) / Math.PI; return { ...toPlace(ground.frame, x, z), turn: Math.round(((d % 360) + 360) % 360), ...(low && { low }) } },
    /** Somebody got off. Gives the place to remember. */
    back(id: string, x: number, z: number, heading: number, low: boolean): Spot {
      const s = all.get(id), at = this.at(id, x, z, heading, low); if (s) { s.ridden = false; s.born = 1; s.asset = { ...s.asset, at }; if (s.made) s.group.add(s.made.thing); /* A better one came while somebody sat on it. */ if (keyOf(s.asset) !== s.key) add(s.asset, s) } return at
    },
    /** Where they stand, for the map. */
    spots: () => [...all.values()].filter((s) => !s.ridden && !(s.lives && living?.moves(s.asset.id))).map((s) => toMetres(ground.frame, s.asset.at!)),
    dispose() { gone = true; for (const s of all.values()) remove(s) },
  }
}

/** A flat picture has no thickness, so its shadow would be a line that turns with the visitor. A soft dark spot under it looks right from all sides. */
function shade(): Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgb(0 0 0 / .62)'); r.addColorStop(0.55, 'rgb(0 0 0 / .3)'); r.addColorStop(1, 'rgb(0 0 0 / 0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new CanvasTexture(c)
}
async function photo(a: Asset): Promise<Made> {
  const image = await createImageBitmap(a.file, { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' }), map = new Texture(image); map.flipY = false; map.colorSpace = NoColorSpace; map.anisotropy = 8; map.needsUpdate = true
  const flat = new PlaneGeometry(a.wide, a.high).translate(0, a.high / 2, 0), up = new Float32Array(flat.attributes.position.count * 3); for (let i = 1; i < up.length; i += 3) up[i] = 1
  // It is lit like the ground on which it stands. With its own direction it would get dark and bright again while one walks around it.
  flat.setAttribute('normal', new BufferAttribute(up, 3)); const paper = new MeshStandardMaterial({ map, alphaTest: 0.4, alphaToCoverage: true, side: DoubleSide, roughness: 0.95, metalness: 0 })
  // The colour is stored times how solid it is, and taken apart only here. Else the clear parts around the cut-out, which are black, would draw a dark line around it.
  // And three.js turns the light around on the back of a face. Here both sides look up.
  paper.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 cut = texture2D(map, vMapUv); diffuseColor *= vec4(pow(cut.rgb / max(cut.a, .004), vec3(2.2)), cut.a);').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);') }
  const dark = shade(), round = new CircleGeometry(0.5, 24).rotateX(-Math.PI / 2), spot = new MeshBasicMaterial({ map: dark, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), under = new Mesh(round, spot); under.scale.set(a.wide * 1.1, 1, Math.max(0.5, a.wide * 0.42)); under.position.y = 0.03
  const c = document.createElement('canvas'), tiny = Math.min(1, 72 / Math.max(image.width, image.height)); c.width = Math.max(1, Math.round(image.width * tiny)); c.height = Math.max(1, Math.round(image.height * tiny)); const g = c.getContext('2d', { willReadFrequently: true })!; g.setTransform(1, 0, 0, -1, 0, c.height); g.drawImage(image, 0, 0, c.width, c.height)
  const thing = new Group().add(under, new Mesh(flat, paper)); return { thing, paint: a.ride ? mainColour(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height) : undefined, free: () => { image.close(); for (const d of [map, dark, flat, round, paper, spot]) d.dispose() } }
}
/** What was made with known parts comes in its real size and with its zero where that belongs, like what comes from the server. */
const model = async (a: Asset): Promise<Made> => { const bytes = await a.file.arrayBuffer(), own = a.rider || knows(bytes), m = await readModel(bytes, { wide: own ? null : a.wide, ride: a.ride, rider: a.rider ?? null }); return { ...m, life: lifeOf(m.thing) } }
/** Does the file say what the thing can do? That stands in its first part, which is text. */
function knows(b: ArrayBuffer): boolean { if (b.byteLength < 20) return false; const long = Math.min(new DataView(b).getUint32(12, true), b.byteLength - 20); return new TextDecoder().decode(new Uint8Array(b, 20, long)).includes('"life"') }

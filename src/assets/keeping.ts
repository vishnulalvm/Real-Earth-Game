/** What the visitor does with their things: into the world for everybody or only for themselves, away again, a card, a picture on a sign, an avatar. It joins what lies in this browser (shelf.ts) with what the server keeps (mine.ts), and knows what other people put there. */
import { useSyncExternalStore } from 'react'
import type { Dressed } from '../person/avatar'
import type { Place } from '../world/geo'
import { say, ui } from '../ui/store'
import { createAround, type Around } from './around'
import { apart, join, type Own } from './own'
import { Refused, mine, saveKey, myKey, type Card, type CardGoal, type Did, type Kept, type Near, type NearSpot, type NearThing, type Stand } from './mine'
import type { Asset, AssetShelf, Spot } from './shelf'
import { PLAINLY, dressed } from './wardrobe'
import type { Pet } from './wander'

/** Something that stands near. `far`: metres. */
export interface Stands { spot: NearSpot; thing: NearThing; far: number; hidden: boolean }
export interface Keeping { own: Own[]; avatars: { code: string; name: string; small: string | null }[]; near: Near | null; hidden: string[]; /** What is being done just now. */ busy: string | null }
interface Visit { here: () => Place; ahead: (wide: number) => Spot | null; before: (p: Place & { turn: number }, deep: number) => boolean; rides: () => string | null; world: (near: Near | null, keep: (s: NearSpot) => boolean) => void; pets: (list: Pet[]) => void; wear: (d: Dressed) => void }

const HIDDEN = 'hidden-things', MANY = 300
/** What the server knows as "what". */
const WHAT = ['bicycle', 'motorbike', 'bus', 'car', 'auto', 'truck', 'van', 'boat', 'helicopter', 'balloon', 'glider', 'dog', 'cow', 'animal', 'bird', 'gun', 'tree', 'house', 'shop', 'billboard', 'stall', 'furniture', 'other']
const readHidden = (): string[] => { try { const l: unknown = JSON.parse(localStorage.getItem(HIDDEN) ?? '[]'); return Array.isArray(l) ? l.filter((v): v is string => typeof v === 'string').slice(-MANY) : [] } catch { return [] } }
let state: Keeping = { own: [], avatars: [], near: null, hidden: readHidden(), busy: null }
const listeners = new Set<() => void>(), set = (change: Partial<Keeping>) => { state = { ...state, ...change }; for (const l of listeners) l() }
export const useKeeping = (): Keeping => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l) } }, () => state)

let shelf: AssetShelf | null = null, visit: () => Visit | null = () => null, go: (p: Place) => void = () => {}, around: Around | null = null, local: Asset[] = [], lib: Kept[] = [], asked = 0
const ground = () => (ui.get().mode === 'ground' ? visit() : null), wanted = (s: NearSpot) => s.mine || (ui.get().others && !state.hidden.includes(s.id))
/** The pets of the visitor that have a place in the world come along everywhere. */
const pets = (): Pet[] => {
  const all = new Map<string, Pet>(lib.flatMap((k) => (k.life?.is === 'animal' && k.life.pet && k.spots.length ? [[k.id, { spot: k.spots[0].id, thing: k.id, rev: k.rev, hidden: k.spots[0].private === true }]] : [])))
  // What one's own AI has just put there is near, and not yet in the list of one's things.
  for (const s of state.near?.spots ?? []) { const t = state.near!.things.get(s.thing), old = all.get(s.thing); if (s.mine && t?.life?.is === 'animal' && t.life.pet && (!old || (old.spot === s.id && old.rev < t.rev))) all.set(s.thing, { spot: s.id, thing: s.thing, rev: t.rev, hidden: s.private === true }) } return [...all.values()]
}
const draw = () => { visit()?.world(state.near, wanted); visit()?.pets(pets()) }, join2 = () => { const own = join(local, lib); set({ own, avatars: lib.filter((k) => k.kind === 'avatar').map((k) => ({ code: `a-${k.id}.${k.rev}`, name: k.name, small: k.small })) }); ui.set({ assets: own.map((o) => ({ id: o.id, name: o.name, small: o.small, placed: !!o.alone || o.spots.length > 0, open: o.spots.some((s) => !s.private) })) }) }
/** Does it, and says what went wrong in the words of the server. */
async function doing<T>(busy: string, work: () => Promise<T>): Promise<T | null> {
  if (state.busy) { say('One moment, the last thing is not finished yet.', { stays: 3 }); return null } set({ busy }); try { return await work() } catch (e) { if (!(e instanceof Refused)) console.warn(e); say(e instanceof Refused ? e.message : 'That did not work. Please try again.', { stays: 7 }); return null } finally { set({ busy: null }) }
}
const find = (id: string) => state.own.find((o) => o.id === id) ?? null
/** So many metres of room a thing needs before the visitor. */
function ahead(o: Own): Spot | null { const at = ground()?.ahead(o.wide) ?? null; if (!at && ground()) say(`There is no room for ${o.name} here. Go a few steps and try again.`, { stays: 5 }); return at }
/** What one can do with it now, in words. */
const getOn = (o: Own): string => {
  const touch = matchMedia('(pointer: coarse)').matches, l = o.life; if (l?.is === 'animal') return l.pet ? ' It follows you now.' : l.hunts ? ' It lives here now, and it hunts.' : ' It lives here now.'
  if (l?.is === 'gun') return touch ? ' Tap the round button to take it.' : ' Press E to take it.'
  if (l?.is === 'drive' || (o.ride && o.what === 'bus')) return touch ? ' Go to its side and tap the round button to drive it.' : ' Go to its side and press E to drive it.'
  return !o.ride ? '' : touch ? ' Tap the bike button to ride it.' : ' Press E to ride it.'
}
const seenBy = (hidden: boolean) => (hidden ? 'It is private: only you see it.' : 'It is public: everybody who comes here sees it.')
const standOf = (at: Spot): Stand => ({ lat: at.lat, lon: at.lon, turn: at.turn, lift: 0, low: at.low === true, hides: false })
/** What came from the page /give, or from before there was a library, goes to the server when it is put into the world for the first time. */
async function library(o: Own): Promise<string> {
  if (o.lib) return o.lib; const a = local.find((l) => l.id === o.local)!; say(`${o.name} goes to the server…`); let front: '-z' | '+z' | '+x' | '-x' = '-z'
  if (a.ride && !a.rider) { const { readModel } = await import('./model'), m = await readModel(await a.file.arrayBuffer(), { wide: a.wide, ride: a.ride }); m.free(); const f = m.front ?? 0; front = Math.abs(f) < 0.1 ? '-z' : Math.abs(f) > 3 ? '+z' : f > 0 ? '+x' : '-x' }
  const { id, rev } = await mine.upload(a.file, { name: o.name, what: WHAT.includes(o.what) ? o.what : 'other', wide: o.wide, front }); await shelf!.note(a.id, id, rev); return id
}

export const keeping = {
  start(o: { shelf: AssetShelf; visit: () => Visit | null; go: (p: Place) => void }): void {
    ({ shelf, visit, go } = o); around = createAround({ here: () => ground()?.here() ?? null, ask: mine.near, tell(near) { set({ near }); draw() } }); setInterval(() => around!.tick(), 1000)
    let others = ui.get().others, look = ui.get().look; ui.on(() => { const s = ui.get(); if (s.others !== others) { others = s.others; draw() } if (s.look !== look) { look = s.look; void keeping.dress() } }); void keeping.refresh()
  },
  /** What lies in this browser has changed. */
  async show(): Promise<Asset[]> { local = await shelf!.all(); join2(); return local },
  /** Asks the server for one's library. Files of which it has a newer one (a card, a picture on a sign, a change through an AI) are fetched. */
  async refresh(): Promise<void> {
    const mark = ++asked; let all: Kept[]; try { all = await mine.all() } catch { return } if (mark !== asked) return; lib = all; join2(); visit()?.pets(pets())
    for (const a of local) {
      const k = a.lib ? lib.find((l) => l.id === a.lib) : undefined; if (!k || a.rev === k.rev) continue; if (!a.rev) { await shelf!.note(a.id, k.id, k.rev); continue }
      try { const b = await mine.file(k.id, k.rev); await shelf!.put({ id: a.id, name: k.name, what: k.what, file: new Blob([b], { type: 'model/gltf-binary' }), small: k.small, wide: k.wide, high: k.high, rider: k.rider, lib: k.id, rev: k.rev }) } catch { /* the next time */ }
    }
    await keeping.show(); await worn()
  },
  /** Something changed in the world, by oneself or by one's AI. */
  async changed(): Promise<void> { around?.soon(); await keeping.refresh() },
  /** Puts it where one stands. First one is asked who may see it; a photo is always only for oneself. Not on the ground: goes to where it is. */
  async put(id: string): Promise<void> {
    const o = find(id); if (!o) return; if (!ground()) { const at = o.spots[0] ?? o.alone; if (at) return go(at); return say('Go to a place first. There you can put it on the ground.', { stays: 5 }) } if (o.photo) return keeping.alone(id)
    if (ahead(o)) ui.set({ who: { id, name: o.name }, panel: null })
  },
  /** For everybody, or `hidden` only for oneself. `move`: one that stands already comes here and stays as it was, else it is one more. */
  async share(id: string, { move, hidden = false }: { move?: string; hidden?: boolean } = {}): Promise<void> {
    const o = find(id), v = ground(); if (!o || !v || o.photo) return; if (v.rides() && (v.rides() === o.local || v.rides() === move)) return say(`You are sitting on ${o.name}.`, { stays: 4 }); const at = ahead(o); if (!at) return
    // What lies only in this browser does not go to the server for that.
    if (hidden && !o.lib) return keeping.alone(id, at); const was = o.spots.find((s) => s.id === move), only = was ? was.private === true : hidden
    const spot = await doing('put', async () => { const s = await mine.put(was ? { spot: was.id } : { thing: await library(o) }, { ...standOf(at), lift: was?.lift ?? 0, ...(!was && { private: only }) }); if (o.local && o.alone) await shelf!.place(o.local, null); return s }); if (!spot) return void keeping.show()
    ui.set({ panel: null }); await keeping.changed(); say(`${o.name} stands here now. ${seenBy(only)}${getOn(o)}`, { stays: 9 })
  },
  /** Who may see what stands there: everybody, or `hidden` only oneself. `spot` null: that which stood only in this browser. */
  async showTo(id: string, spot: string | null, hidden: boolean): Promise<void> {
    const o = find(id), s = o?.spots.find((q) => q.id === spot), alone = spot ? null : o?.alone; if (!o || o.photo || !(s || alone)) return; const rides = ground()?.rides(); if (rides && (rides === spot || (alone && rides === o.local))) return say(`You are sitting on ${o.name}.`, { stays: 4 })
    const ok = await doing('put', async () => { if (s) await mine.put({ spot: s.id }, { ...s, private: hidden }); else { await mine.put({ thing: await library(o) }, { ...standOf(alone!), private: false }); await shelf!.place(o.local!, null) } return true }); if (!ok) return void keeping.show()
    await onShow(); await keeping.changed(); say(`${o.name} is ${hidden ? 'private' : 'public'} now. ${hidden ? 'Only you see it.' : 'Everybody who comes there sees it.'}`, { stays: 6 })
  },
  /** Only in this browser: a photo, or a file that was never sent to the server. */
  async alone(id: string, at: Spot | null = null): Promise<void> {
    const o = find(id); if (!o) return; if (o.local && ground()?.rides() === o.local) return say(`You are sitting on ${o.name}.`, { stays: 4 }); const where = at ?? ahead(o); if (!where) return
    const ok = await doing('put', async () => {
      let own = o.local; if (!own) { const k = lib.find((l) => l.id === o.lib)!, b = await mine.file(k.id, k.rev); own = `ai-${k.short}`; const how = await shelf!.put({ id: own, name: k.name, what: k.what, file: new Blob([b], { type: 'model/gltf-binary' }), small: k.small, wide: k.wide, high: k.high, rider: k.rider, lib: k.id, rev: k.rev }); if (how === 'full' || how === 'no') throw new Refused('There is no room for more own things in this browser.', 0) }
      if (!(await shelf!.place(own, where))) throw new Refused('It could not be saved. Please try again.', 0); return true
    }); if (!ok) return; ui.set({ panel: null }); await keeping.show()
    visit()?.world(state.near, wanted); await onShow(); say(`${o.name} stands here now.${o.photo ? '' : ` ${seenBy(true)}`}${getOn(o)}`, { stays: 6 })
  },
  /** Takes one's own thing out of the world: from one place, from where only this browser shows it (`spot` null), or from everywhere. The thing itself stays. */
  async remove(id: string, spot?: string | null): Promise<void> {
    const o = find(id); if (!o) return; const every = spot === undefined, list = o.spots.filter((s) => every || s.id === spot), alone = !!o.local && !!o.alone && (every || spot === null), rides = ground()?.rides(); if (rides && (list.some((s) => s.id === rides) || (alone && rides === o.local))) return say(`You are sitting on ${o.name}.`, { stays: 4 })
    const ok = await doing('away', async () => { for (const s of list) await mine.away(s.id).catch((e: unknown) => { if (!(e instanceof Refused) || e.status !== 404) throw e }); if (alone) await shelf!.place(o.local!, null); return true }); await onShow(); await keeping.changed(); if (ok) say(`${o.name} is removed${every ? ' from everywhere' : ''}. It is still in "My assets".`, { stays: 5 })
  },
  /** Takes away for everybody what somebody else put there. Only for the owner of the server. */
  async away(spot: string, name: string): Promise<void> { if (await doing('away', async () => { await mine.away(spot); return true })) { await keeping.changed(); say(`${name} is taken away.`, { stays: 3 }) } },
  /** Out of the browser, out of the library, and from all its places. */
  async destroy(id: string): Promise<void> {
    const o = find(id); if (!o) return; const ok = await doing('delete', async () => { if (o.lib) await mine.drop(o.lib).catch((e: unknown) => { if (!(e instanceof Refused) || e.status !== 404) throw e }); if (o.local) await shelf!.drop(o.local); return true }); if (!ok) return; await onShow(); await keeping.changed(); say(`${o.name} is deleted.`, { stays: 3 })
  },
  async dropAvatar(code: string): Promise<void> { const id = code.slice(2, 18); if (!(await doing('delete', async () => { await mine.drop(id); return true }))) return; if (ui.get().look === code) ui.set({ look: 'r-plain' }); await keeping.refresh() },
  async card(id: string, card: (Omit<Card, 'to'> & { to: string | null }) | null): Promise<boolean> { const o = find(id); if (!o || o.photo) return false; const ok = await doing('card', async () => { await mine.card(await library(o), card); return true }); if (!ok) return false; await keeping.changed(); say(card ? 'The card is written. Who stands before it can read it.' : 'The card is taken off.', { stays: 5 }); return true },
  /** null: takes it off again. */
  async picture(id: string, sign: string, file: File | null): Promise<void> { const o = find(id); if (!o?.lib) return; const ok = await doing('picture', async () => { await mine.picture(o.lib!, sign, file && (await small(file))); return true }); if (ok) { await keeping.changed(); say(file ? 'The picture is on the sign. Everybody who comes there sees it.' : 'The picture is taken off.', { stays: 5 }) } },
  /** Goes before something that stands in the world. */
  to(p: Place & { turn: number }, deep = 3): void { ui.set({ panel: null, bigMap: false }); if (!ground()?.before(p, deep)) go({ lat: p.lat, lon: p.lon }) },
  /** From a billboard to its shop: before its door, when it is known here. */
  toGoal(g: CardGoal): void { const s = state.near?.spots.find((o) => o.id === g.spot), t = s && state.near!.things.get(s.thing); keeping.to(s ?? { ...g, turn: 0 }, t?.size[2] ?? 6) },
  here: (): Place | null => ground()?.here() ?? null,
  /** What stands near, the nearest first. */
  around(k: Keeping): Stands[] { const me = ground()?.here(); return me && k.near ? k.near.spots.map((spot) => ({ spot, thing: k.near!.things.get(spot.thing)!, far: apart(me, spot), hidden: k.hidden.includes(spot.id) })).sort((a, b) => a.far - b.far) : [] },
  hide(spot: string, on: boolean): void { const hidden = [...state.hidden.filter((s) => s !== spot), ...(on ? [spot] : [])].slice(-MANY); try { localStorage.setItem(HIDDEN, JSON.stringify(hidden)) } catch { /* for this visit */ } set({ hidden }); draw() },
  /** For the owner of the thing, and never one's own. Once in an opening of the page. */
  seen(spot: string, did: Did, own: boolean): void { const k = `${spot} ${did}`; if (own || counted.has(k)) return; counted.add(k); mine.seen(spot, did) },
  /** A new visit begins: everything is drawn anew. */
  /** Somebody near has put away what they drove: where it stands now is asked for at once. */
  soon(): void { around?.soon() },
  landed(): void { draw(); around?.soon() },
  /** Puts on what the settings say. */
  async dress(): Promise<void> { const code = ui.get().look, d = await dressed(code); if (ui.get().look === code) visit()?.wear(d ?? PLAINLY) },
  /** The AI of the visitor made an avatar, or changed the one that they wear. */
  wear(code: string): void { if (ui.get().look === code) return; ui.set({ look: code }); say('You have new clothes on, made by your AI.', { stays: 6 }); void keeping.refresh() },
  /** Everything else is forgotten, but not the key: without it nobody could take one's things out of the world. Says whether there are any. */
  stays(): boolean { saveKey(); set({ hidden: [] }); draw(); return !!myKey() && lib.some((k) => k.spots.length) },
}
const counted = new Set<string>()
/** The list and the world get what is in the browser now. Filled by main.ts. */
let onShow: () => Promise<unknown> = () => keeping.show()
export const whenShown = (f: () => Promise<unknown>): void => { onShow = f }
/** An avatar that was changed has another code: who wears it gets the new one. */
async function worn(): Promise<void> { const code = ui.get().look; if (!code.startsWith('a-')) return; const now = state.avatars.find((a) => a.code.slice(0, 18) === code.slice(0, 18)); if (now && now.code !== code) ui.set({ look: now.code }) }

/** A picture for a sign: at most so many points a side, as JPEG. Drawn anew, so nothing of what the camera wrote into it (the place, the time) leaves the browser. */
const SIDE = 1024
async function small(file: File): Promise<Blob> {
  let image: ImageBitmap; try { image = await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { throw new Refused('This picture cannot be read. Take a JPEG or PNG.', 0) }
  const k = Math.min(1, SIDE / Math.max(image.width, image.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(image.width * k)); c.height = Math.max(1, Math.round(image.height * k)); const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, c.width, c.height); image.close()
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Refused('This picture cannot be read. Take a JPEG or PNG.', 0))), 'image/jpeg', 0.86))
}

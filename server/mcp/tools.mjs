// The tools as an AI sees them, and what each one does. A model knows nothing but these words, so they say what a thing is made of, and what goes wrong.
import { FILE, FILE_TRIANGLES, no } from './limits.mjs'
import { TOPICS, guide } from './guide.mjs'
import { PART } from './part.mjs'
import { TOOLS as PLACES, openPlace } from './place.mjs'
import { TOOLS as AVATARS, openAvatars } from './avatar.mjs'
import { TOOLS as SHOPS, openShops } from './shop.mjs'
import { WHAT, changed, readLength, readName, readWhat } from './recipe.mjs'
import { VIEWS } from './picture.mjs'
import { TOOLS as GAME, openGameTools } from '../commons/tools.mjs'

const NAME = { type: 'string', description: 'Name in the game, at most 40 letters, for example "Red bicycle".' }, WHAT_IS = { type: 'string', enum: WHAT, description: 'What it is decides what it does in the game. Driven: car, auto (rickshaw), truck, van, bus, boat. Ridden: bicycle, motorbike (also a scooter). Flown: helicopter, balloon, glider (a motor glider or another small plane); only small ones for 1 to 4 people fly, larger ones only stand there. Alive: dog, cow, animal (all others that walk or creep, also a dinosaur), bird (all that flies). Held in the hand: gun (also a bow or a toy gun). house, shop (something that sells), stall, billboard, tree, furniture: stand there. Everything else: other.' }, ID = { type: 'string', description: 'The id that make_asset or list_assets gave.' }, LENGTH = { type: 'number', description: 'Optional. Scales the whole thing so that its longest side on the ground has this many metres. Leave it out when the parts have their real size.' }
const PET = { type: 'boolean', description: 'Only for dog, cow, animal and bird. true: it belongs to the player and follows them, once place_asset has put it into the world.' }, HUNTS = { type: 'boolean', description: 'Only for dog, cow, animal and bird. true: it hunts other animals, like a dinosaur or a tiger. It never hurts people or pets.' }
const LIST = text => ({ type: 'array', items: { type: 'object' }, description: text })
const see = { readOnlyHint: true, openWorldHint: false }, make = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }

const THINGS = [
  { name: 'read_guide', title: 'How to build things', annotations: see, description: 'Read this first, before make_asset, make_avatar or improve_place. Without "about": units, all shapes with an example, what works in the game, and what makes a thing look good. With "about": an exact plan for one kind of thing, for avatar and outfit, or for "place": how to make a real place better from photos. Everything that can be driven, lives, or is held needs its plan: it has the part names that make it work, and a whole example that can be used as it is. A dinosaur or tiger: "hunter".', inputSchema: { type: 'object', properties: { about: { type: 'string', enum: TOPICS, description: 'The plan for one kind of thing.' } }, additionalProperties: false } },
  { name: 'make_asset', title: 'Make a 3D thing', annotations: make, description: `Use this when the player wants a thing in the game: a tree, a house with rooms, a shop with its sign, a billboard, a vehicle to drive, an animal that lives, a pet, furniture, a statue, anything. You build it from simple shapes with real sizes, and it appears on the player's phone in "My assets" by itself, within seconds while the game is open. Gives back an id, four pictures of the thing and notes about mistakes. Look at the pictures, then improve it with change_asset. It is saved for good in the library of the player. place_asset puts it at a real place on the Earth, for everybody to see.

Metres. x right, y up, z back: the FRONT LOOKS TO -z. Ground at y = 0. 25 to 90 parts make a good thing; "mirror" and "repeat" save work. Let parts reach 1 to 2 cm into each other. Use several shades of each colour. Writing: "shape":"sign". Rooms to walk into: "shape":"room".

Example, a stool: {"name":"Wooden stool","what":"other","parts":[{"name":"seat","shape":"cylinder","radius":0.17,"height":0.04,"at":[0,0.45,0],"color":"#8a5a33","finish":"matte"},{"name":"leg","shape":"cylinder","radius":0.018,"from":[0.11,0.44,0.11],"to":[0.16,0,0.16],"mirror":"xz","color":"#6e4526","finish":"matte"},{"name":"bar","shape":"cylinder","radius":0.011,"from":[-0.14,0.17,0.14],"to":[0.14,0.17,0.14],"mirror":"z","color":"#6e4526","finish":"matte"}]}

You decide the look, the game makes it work, by "what" and the names of the parts. Cars, trucks, vans, autos, buses and boats are driven; a small helicopter, balloon or motor glider is flown, but large aircraft do not fly: tell the player that; animals and birds live, hunt ("hunts":true) or follow ("pet":true); a gun is held; rooms are lit at night. Call read_guide with "about" before you make one of these, for the names. The answer says what the thing can do, or why not and the exact part that is missing: then add it with change_asset.`, inputSchema: { type: 'object', required: ['name', 'parts'], properties: { name: NAME, what: WHAT_IS, pet: PET, hunts: HUNTS, parts: { type: 'array', items: PART, description: 'The shapes of which it is made.' }, length: LENGTH } } },
  { name: 'change_asset', title: 'Change a thing', annotations: make, description: `Use this to improve or alter a thing that was made with make_asset, at any time. What you do not name stays as it is. The new version replaces the old one in the game and everywhere in the world where it stands already. Gives back new pictures and notes.

"edit" changes all parts with a name: [{"name":"frame","color":"#1f5fbf"}]; null takes a word away: [{"name":"lamp","mirror":null}]. "recolor" changes a colour wherever it is used. "remove" takes parts out by name. "add" puts new ones in. "parts" replaces all of them. "pet":true makes an animal follow the player, "hunts":true lets it hunt.

A vehicle or an animal from before that only stands there: call this with nothing but its "id", and it works.`, inputSchema: { type: 'object', required: ['id'], properties: { id: ID, name: NAME, what: WHAT_IS, pet: PET, hunts: HUNTS, edit: LIST('For example [{"name":"seat","at":[0,0.05,0],"color":"#222222"}]. "new_name" gives a part another name.'), recolor: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' } } }, description: 'For example [{"from":"#b3261e","to":"#1f5fbf"}].' }, remove: { type: 'array', items: { type: 'string' }, description: 'Names of parts.' }, add: LIST('New parts, in the form that make_asset takes.'), parts: LIST('All parts anew, in the form that make_asset takes.'), length: LENGTH } } },
  { name: 'look_at_asset', title: 'Look at a thing', annotations: see, description: 'Gives a picture of a thing. "all": four small ones from the front left, the right side, the front and the back right. Any other view gives one large picture, good for details. "inside" looks into the rooms from above, without the ceiling; "floor" says which one, 1 is the lowest. Use it before you say that a thing is finished.', inputSchema: { type: 'object', required: ['id'], properties: { id: ID, view: { type: 'string', enum: ['all', ...Object.keys(VIEWS)], description: 'all if left out.' }, floor: { type: 'integer', description: 'For "inside": 1 is the lowest floor.' } }, additionalProperties: false } },
  { name: 'list_assets', title: 'List the things', annotations: see, description: 'Lists all things and avatars that the player saved, with their ids, and the places in the world where they stand. Use it when the player speaks of a thing whose id you do not know.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'remove_asset', title: 'Take a thing away', annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }, description: 'Deletes a thing or an avatar for good: out of the library, out of the game, and from all places in the world where it stands. This cannot be undone. Only when the player asks for it, or for a failed try of your own. To take it only from a place, use take_away.', inputSchema: { type: 'object', required: ['id'], properties: { id: ID }, additionalProperties: false } },
  { name: 'upload_asset', title: 'Upload a finished GLB file', annotations: make, description: `Only for an AI that can run commands on a computer and has a finished 3D file there, for example from Blender. Gives an address to which that file is sent with curl. GLB, at most ${FILE >> 20} MB and ${FILE_TRIANGLES / 1000} thousand triangles, no compression (Draco, Meshopt), everything inside the one file, pictures at most 2048 points a side. It only stands there: what shall be driven, live or be held has to come from make_asset. Without such a file use make_asset.`, inputSchema: { type: 'object', required: ['name', 'length'], properties: { name: NAME, what: WHAT_IS, length: { type: 'number', description: 'Real length in metres of its longest side on the ground. The file is scaled to it.' }, front: { type: 'string', enum: ['+z', '-z', '+x', '-x'], description: 'To which side the front of the thing looks inside the file (y is up). +z if left out, as glTF says.' } }, additionalProperties: false } },
]
export const TOOLS = [...THINGS, ...PLACES, ...SHOPS, ...AVATARS, ...GAME]

const ago = ms => ms < 90e3 ? 'less than two minutes' : ms < 5400e3 ? `${Math.round(ms / 60e3)} minutes` : `${Math.round(ms / 3600e3)} hours`
/// What becomes of it now, honestly: whether a game is there to take it.
const way = (b, now) => !b.seen ? 'It is finished, and waits for the player. Their game is not open now: tell them to open it in the same browser in which they copied your address. Then the thing comes by itself. It waits for a day.' : now - b.seen < 90e3 ? 'The game is open, so it comes into "My assets" there within a minute, mostly in a few seconds.' : `The game was last open ${ago(now - b.seen)} ago. It comes into "My assets" when the player opens the game again, for up to a day.`
const PICTURE = 'The picture: top left from the front left, top right from the right side (of something with a room: into the room from above), bottom left from the front, bottom right from the back right. The red arrow on the ground points to the front. Lines on the ground: every half metre, for large things every metre.'
const PLACE = 'place_asset puts it into the world'
/// What it can do in the game, in plain words, or why it cannot.
function does({ what, facts: f }) {
  const l = f.life, out = []
  if (l?.air) out.push(`It can be flown: ${l.seats.length ? `${l.seats.length} can ride along` : 'nobody can ride along'}. ${l.kind === 'glider' ? 'It needs a free road or field to take off.' : 'It goes straight up from where it stands.'} The grey figure in the picture sits as the player will${l.seats.length ? ', the lighter ones ride along' : ''}.`)
  else if (l?.is === 'drive') out.push(`It can be driven: ${l.seats.length ? `${l.seats.length} can ride along` : 'nobody can ride along'}.${l.kind === 'boat' ? ' It drives only on water: place_asset has to put it on a river, a lake or the sea.' : ''} The grey figure in the picture sits at the ${l.bars ? 'handlebar' : 'steering wheel'} as the player will${l.seats.length ? ', the lighter ones ride along' : ''}.`)
  else if (l?.is === 'animal') out.push(`It lives: it ${l.way === 'flies' ? 'flies in circles, comes down and rests' : l.legs ? 'walks, stands and looks around' : 'creeps, rests and looks around'}${l.hunts ? ', and hunts other animals' : ''}.`, l.pet ? 'It is a pet: it follows the player once it stands in the world (place_asset).' : `It comes alive where it stands in the world: ${PLACE}.`, ...(f.wings ? ['It has wings and walks. With "what":"bird" it flies.'] : []))
  else if (l?.is === 'gun') out.push(`It can be held and shot.${l.hand2 ? ' The left hand holds it too.' : ''} In the game the player goes to it and takes it into the hand.`)
  else if (f.why) out.push(`For now it only stands there. ${f.why}`)
  else if (f.rider) out.push(what === 'bus' ? 'It can be driven.' : 'It can be ridden. The grey figure in the picture sits as the player will.')
  else if (!f.rooms) out.push(`It stands where it is put, and does nothing by itself: ${PLACE}.`)
  if (f.rooms) out.push(`One can walk in: ${f.rooms.length} floor${f.rooms.length > 1 ? 's' : ''}. It is lit at night.`)
  return out.join(' ')
}
const told = (t, first) => `${first}\nid: ${t.id}\n${t.facts.size[2]} m long (z), ${t.facts.size[0]} m wide (x), ${t.facts.size[1]} m high. ${t.facts.parts} parts, ${t.facts.triangles} triangles.\n${does(t)}${(t.facts.signs ?? []).some(s => !s.has && !s.drawn) ? `\nWaiting for a picture, see add_picture: ${t.facts.signs.filter(s => !s.has && !s.drawn).map(s => `"${s.name}"`).join(', ')}.` : ''}`
const notes = t => { const l = t.facts.notes.filter(n => n !== t.facts.why); return l.length ? `\n\nNotes:\n${l.slice(0, 20).map(n => `- ${n}`).join('\n')}` : '' }
const text = t => ({ type: 'text', text: t }), image = b => ({ type: 'image', data: Buffer.from(b).toString('base64'), mimeType: 'image/png' })

/// What the tools do. `where` gives the address of this server as the AI sees it. `shared` is the library and the world (server/shared/index.mjs); without it things only go into the browser.
export function openTools({ boxes, shop, now = Date.now, shared = null, squares = null, giving = null, commons = null, may = () => true }) {
  const names = l => l.slice(0, 40).map(t => `${t.short ?? t.id} (${t.name})`).join(', ')
  /// Whose things these are. A link belongs to somebody from the moment in which the game asks with it for the first time.
  const owner = (b, must) => { if (!b.owner && must) throw no(shared ? 'For this the game has to be open once: tell the player to open it in the same browser in which they copied your address. Then try again.' : 'This server cannot do that.', 409); return b.owner }
  /// A thing or an avatar out of the library, by the id that was said to the AI.
  function library(b, id, kind = 'thing') {
    const me = owner(b, true), t = typeof id === 'string' && shared.store.byShort(me, id), all = () => shared.store.list(me, kind); if (t && t.kind === kind) return t
    if (t) throw no(kind === 'avatar' ? `"${t.name}" is a thing and no avatar. Use change_asset.` : `"${t.name}" is an avatar. It is worn, not put on the ground: use change_avatar.`); throw no(all().length ? `${id ? 'There is nothing with this id' : '"id" is missing'}. There are: ${names(all())}.` : kind === 'avatar' ? 'There is no avatar yet. Make one with make_avatar.' : 'There is no thing yet. Make one with make_asset.', 404)
  }
  function find(b, id) {
    const here = typeof id === 'string' && b.things.get(id); if (here) return here; if (b.owner) return boxes.adopt(b, library(b, id))
    if ((typeof id !== 'string' || !id) && b.things.size) throw no(`"id" is missing. Say which thing you mean: ${names([...b.things.values()])}.`); throw no(b.things.size ? `There is no thing with this id. There are: ${names([...b.things.values()])}.` : 'There is no thing with this id. Nothing was made through this link yet.', 404)
  }
  /// Into the library, for good. When that has no room the thing is still on its way into the browser, and the AI hears why.
  async function keep(b, t) { if (!b.owner || !shared) return ''; try { const s = await shared.save(b.owner, { id: t.lib && shared.store.get(t.lib) ? t.lib : null, short: t.id, raw: t.raw, name: t.name, what: t.what, facts: t.facts, glb: t.glb ?? Buffer.from((await shop.do('make', { raw: t.raw, pictures: posters(t) })).glb), small: t.small }); t.lib = s.id; if (shared.store.spotsOf(s.id).length) b.world++; return '' } catch (e) { if (!e.status) throw e; return `\nIt could not be saved in the library: ${e.message}` } }
  /// What was made before the link belonged to somebody.
  const settle = async b => { if (b.owner) for (const t of [...b.things.values()]) if (!t.lib && (t.glb || t.raw)) await keep(b, t) }
  const taken = b => id => !!b.owner && !!shared.store.byShort(b.owner, id)
  /// The pictures that were put on the signs of a thing.
  const posters = t => (t?.lib && shared ? shared.store.pictures(t.lib) : {})
  const made = async (b, raw, id) => { const r = await shop.do('make', { raw, picture: true, pictures: posters(id && b.things.get(id)) }), t = boxes.put(b, { id, taken: taken(b), raw: { name: r.name, what: r.what, parts: typeof raw.parts === 'string' ? JSON.parse(raw.parts) : raw.parts, length: raw.length, ...(r.pet && { pet: true }), ...(r.hunts && { hunts: true }) }, name: r.name, what: r.what, facts: r.facts, glb: Buffer.from(r.glb), small: Buffer.from(r.small) }); return [t, r.picture, await keep(b, t)] }
  const place = shared && openPlace({ boxes, shared, squares, giving, library, owner, now, may }), avatars = shared && openAvatars({ shop, shared, library, owner, now }), shops = shared && openShops({ boxes, shared, library, owner })
  const stands = t => { const l = t.lib && shared ? shared.store.spotsOf(t.lib) : []; return l.length ? `\nIt stands at ${l.length} place${l.length > 1 ? 's' : ''} in the world, where the new one is seen within seconds.` : '' }
  const DO = {
    read_guide: (b, { about }) => { if (about !== undefined && about !== null && !TOPICS.includes(about)) throw no(`"about" must be one of ${TOPICS.join(', ')}, or left out.`); return [text(guide(about))] },
    async make_asset(b, q) { const [t, p, lost] = await made(b, q); return [text(`${told(t, `"${t.name}" is made.`)}\n\n${way(b, now())}${lost}${notes(t)}\n\n${PICTURE} Look at it as a critic: outline, gaps, proportions, missing details. Then use change_asset.`), image(p)] },
    async change_asset(b, q) { const old = find(b, q.id); if (!old.raw) { if (['edit', 'recolor', 'remove', 'add', 'parts'].some(k => q[k] !== undefined)) throw no('This thing came as a finished file, so it has no parts that can be changed here. Change the file and upload it again.'); throw no('This thing came as a finished file. Upload it again with the new name or length.') } const [t, p, lost] = await made(b, changed(old.raw, q), old.id); return [text(`${told(t, `"${t.name}" is changed (version ${t.lib && shared ? shared.store.get(t.lib)?.rev ?? t.rev : t.rev}).`)}${stands(t)}\n\n${way(b, now())}${lost}${notes(t)}\n\n${PICTURE}`), image(p)] },
    async look_at_asset(b, { id, view = 'all', floor }) {
      const sees = view ?? 'all'; if (sees !== 'all' && !Object.hasOwn(VIEWS, sees)) throw no(`"view" must be one of all, ${Object.keys(VIEWS).join(', ')}.`); const level = Number.isInteger(floor) ? floor : 1; const say = name => sees === 'all' ? PICTURE : `"${name}" from: ${sees.replace('_', ' ')}. The red arrow on the ground points to the front.`
      const worn = b.owner && typeof id === 'string' && shared.store.byShort(b.owner, id); if (worn?.kind === 'avatar') return [text(say(worn.name)), image(await avatars.picture(worn, sees))]
      const t = find(b, id); if (sees === 'inside' && !t.facts.rooms) throw no('This thing has no room inside. A room is a part with "shape":"room".'); if (t.raw) return [text(say(t.name)), image((await shop.do('look', { raw: t.raw, sees, floor: level, pictures: posters(t) })).picture)]; const glb = t.glb ?? (t.lib ? await shared.store.bytes(shared.store.get(t.lib)) : null); if (glb) return [text(say(t.name)), image((await shop.do('see', { glb, what: t.what, rider: t.facts.rider, sees })).picture)]
      if (t.picture) return [text(`The game has the file already, so it is not here any more. This is the picture from when it came. ${PICTURE}`), image(t.picture)]; throw no('The game has this file already, so it is not here any more and cannot be drawn.', 410)
    },
    list_assets(b) {
      const size = f => `${f.size[2]} x ${f.size[0]} x ${f.size[1]} m`; if (!b.owner) return [text(b.things.size ? [...b.things.values()].sort((a, c) => c.at - a.at).map(t => `${t.id}: "${t.name}", ${t.what}, ${size(t.facts)}, ${t.had ? 'the game has it' : 'waits for the game'}${t.raw ? ', can be changed' : ', a finished file'}`).join('\n') : 'Nothing was made through this link yet.')]
      const h = place.here(b), all = shared.store.list(b.owner), things = all.filter(t => t.kind === 'thing'), worn = all.filter(t => t.kind === 'avatar')
      return [text([things.length ? `Things:\n${things.slice(0, 100).map(t => `${t.short}: "${t.name}", ${t.what}, ${size(t.facts)}${t.raw ? '' : ', a finished file'}${b.things.get(t.short)?.had === false ? ', waits for the game' : ''}${shared.store.spotsOf(t.id).slice(0, 12).map(s => `\n  stands at ${place.spotLine(s, h)}${t.card ? shops.came(s.id) : ''}`).join('')}${t.card ? `\n  card: ${shops.cardLine(t.card)}` : ''}${(t.facts.signs ?? []).map(s => `\n  sign "${s.name}": ${s.has ? 'has its picture' : s.drawn ? 'has a drawn one' : 'waits for a picture'}`).join('')}`).join('\n')}` : 'There are no things yet.', worn.length ? `\nAvatars:\n${worn.slice(0, 50).map(t => `${t.short}: "${t.name}"`).join('\n')}` : ''].filter(Boolean).join('\n'))]
    },
    remove_asset(b, { id }) {
      const t = (b.owner && typeof id === 'string' && shared.store.byShort(b.owner, id)) || find(b, id), short = t.short ?? t.id, lib = t.lib ?? (t.short ? t.id : null); boxes.remove(b, short); if (t.kind !== 'avatar') b.gone.set(short, now())
      const n = lib && shared ? shared.drop(b.owner, lib) : 0; b.world++; return [text(`"${t.name}" is deleted${n ? `, also from ${n} place${n > 1 ? 's' : ''} in the world` : ''}. It goes out of the game the next time the game asks.`)]
    },
    upload_asset(b, q, where) {
      const how = { name: readName(q.name), what: readWhat(q.what), length: readLength(q.length), front: q.front ?? '+z' }; if (how.length === null) throw no('"length" is missing. Say how long the real thing is in metres, for example 1.8.'); if (!['+z', '-z', '+x', '-x'].includes(how.front)) throw no('"front" must be one of +z, -z, +x, -x.')
      const to = `${where}/mcp/file/${boxes.ticket(b, how)}`; return [text(`Send the file with this command, within half an hour. The address works for one file.\n\ncurl -sS -T thing.glb "${to}"\n\nThe answer says whether it was taken, or what has to be changed in the file; then the same address can be used again. After that call look_at_asset with the id from the answer.`)]
    },
    ...place?.DO, ...shops?.DO, ...avatars?.DO, ...commons && openGameTools({ commons, owner, now }),
  }
  // Without a library the tools for the world are there, and say that this server cannot do them.
  for (const t of [...PLACES, ...SHOPS, ...AVATARS, ...GAME]) DO[t.name] ??= () => { throw no('This server cannot do that.', 409) }
  return {
    settle, has: name => Object.hasOwn(DO, name),
    async call(b, name, q, where) { if (q === undefined || q === null) q = {}; if (typeof q !== 'object' || Array.isArray(q)) throw no('"arguments" must be an object.'); await settle(b); return DO[name](b, q, where) },
    /// A finished file that came with a ticket.
    async take(t, bytes) {
      if (t.how.gift) return place.file(t, bytes); if (t.how.poster) return shops.file(t, bytes); const { box, how, done } = t, r = await shop.do('take', { bytes, how }), o = boxes.put(box, { taken: taken(box), name: how.name, what: how.what, facts: r.facts, glb: Buffer.from(r.glb), small: Buffer.from(r.small), picture: Buffer.from(r.picture) }); done(); const lost = await keep(box, o)
      return { id: o.id, said: `${told(o, `"${o.name}" was taken.`)}\n${way(box, now())}${lost}${notes(o)}` } },
  }
}

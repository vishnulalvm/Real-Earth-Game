// The tools for the body that the player has in the game: how it looks, and clothes and things on it that an AI builds itself.
import { ON } from './worn.mjs'
import { BAGS, BEARDS, BOTTOMS, GLASSES, HAIR, HATS, PATTERNS, PLAIN, SHAPES, SHOES, SLEEVES, TOPS, readLook, shortLook } from '../../src/person/avatar.ts'
import { WORN_PARTS, WORN_TRIANGLES } from '../shared/limits.mjs'
import { no } from './limits.mjs'
import { changed, hexOf, readName } from './recipe.mjs'
import { PART } from './part.mjs'

const pick = (list, description) => ({ type: 'string', enum: [...list], ...(description && { description }) }), colour = description => ({ type: 'string', description: description ?? 'Like "#8a4b2f".' }), group = (properties, description) => ({ type: 'object', properties, ...(description && { description }) })
const LOOK = {
  body: group({ shape: pick(SHAPES), height: { type: 'number', description: 'Metres, 1.2 to 2.1.' }, build: { type: 'number', description: '-1 thin, 0 usual, 1 heavy.' } }), skin: colour('Colour of the skin.'), face: group({ eyes: colour(), beard: pick(BEARDS), glasses: pick(GLASSES) }), hair: group({ style: pick(HAIR), color: colour('Hair, brows and beard.') }),
  top: group({ kind: pick(TOPS), color: colour(), second: colour('Collar, buttons, hems and the pattern.'), pattern: pick(PATTERNS, 'stripes go up and down, bands go around, border is one band at the edge.'), sleeves: pick(SLEEVES) }), bottom: group({ kind: pick(BOTTOMS, 'mundu is the cloth that men in Kerala wear.'), color: colour(), second: colour(), pattern: pick(PATTERNS) }),
  shoes: group({ kind: pick(SHOES), color: colour(), sole: colour() }), bag: group({ kind: pick(BAGS), color: colour() }), hat: group({ kind: pick(HATS), color: colour() }),
}
/// The words of a part are told once, at make_asset. So the list of tools stays short enough for small models.
const WEAR = { type: 'array', items: { type: 'object', required: ['on', 'shape'], properties: { on: { type: 'string', enum: ON, description: 'The place of the body with which this part moves.' }, shape: PART.properties.shape, name: { type: 'string' }, at: PART.properties.at, color: PART.properties.color, finish: PART.properties.finish, mirror: PART.properties.mirror } }, description: 'Parts that you build yourself: each has "on", and all the words that a part of make_asset has (size, radius, from, to, points, profile, outline, turn, scale, repeat ...).' }, PUT_ON = { type: 'boolean', description: 'true (if left out): the player has it on at once. false: it is only saved.' }, NAME = { type: 'string', description: 'For example "Fisherman". At most 40 letters.' }
const make = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
export const TOOLS = [
  { name: 'make_avatar', title: 'Make an avatar', annotations: make, description: `Makes the body that the player has in the game: figure, face, hair, clothes, and anything special that you build yourself. Use it for "make me an avatar", "make me look like this" (with a photo that the player gives you: take over build, skin, hair and clothes) or "design an outfit". It is saved for good, the player has it on within seconds, and everybody who meets the player sees it. Gives back an id and four pictures; look at them and improve it with change_avatar.

First the ready words: body, skin, face, hair, top, bottom, shoes, bag, hat. What you leave out stays plain. They already give a whole dressed person.
Then, for what the words do not have, "wear": parts that you build in the shapes of make_asset and fasten with "on" to a place of the body: a crown, wings, armour, a school badge, a necklace, a guitar on the back. At most ${WORN_PARTS} parts and ${WORN_TRIANGLES / 1000} thousand triangles.

The body stands upright, arms down, 1.74 m high, in metres: x right (of the person), y up, front to -z, feet at y = 0. read_guide with "about":"avatar" has the exact places; always read it before you use "wear".
Example: {"name":"King","top":{"kind":"kurta","color":"#7a1f2b","second":"#d9a83c","pattern":"border","sleeves":"long"},"bottom":{"kind":"trousers","color":"#efe6d2"},"wear":[{"on":"head","name":"crown","shape":"torus","radius":0.1,"tube_radius":0.012,"axis":"y","at":[0,1.7,0],"color":"#d9a83c","finish":"metal"}]}`, inputSchema: { type: 'object', required: ['name'], properties: { name: NAME, ...LOOK, wear: WEAR, put_on: PUT_ON } } },
  { name: 'change_avatar', title: 'Change an avatar or its clothes', annotations: make, description: 'Changes an avatar that was made with make_avatar, or puts an older one on again ({"id":"..","put_on":true}). Words that you do not name stay as they are: {"id":"king-1a2b","top":{"color":"#1f5fbf"}}. For the built parts: "edit" changes those with a name, "recolor" a colour, "remove" takes them out by name, "add" puts new ones in, "wear" replaces all. "as_new": a name; then the old one stays, and this becomes another outfit. Gives back new pictures.', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string', description: 'The id from make_avatar or list_assets.' }, name: NAME, ...LOOK, wear: { type: 'array', items: { type: 'object' }, description: 'All built parts anew, as in make_avatar.' }, edit: { type: 'array', items: { type: 'object' } }, recolor: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: { from: { type: 'string' }, to: { type: 'string' } } } }, remove: { type: 'array', items: { type: 'string' } }, add: { type: 'array', items: { type: 'object' }, description: 'New parts, as in "wear" of make_avatar.' }, as_new: { type: 'string', description: 'Name of a new outfit that begins as a copy of this one.' }, put_on: PUT_ON } } },
]

const text = t => ({ type: 'text', text: t }), image = b => ({ type: 'image', data: Buffer.from(b).toString('base64'), mimeType: 'image/png' })
const PICTURES = 'The picture: top left from the front left, top right from the right side, bottom left from the front, bottom right from the back right. The red arrow on the ground points to the front.'
export function openAvatars({ shop, shared, library, owner, now }) {
  const look = (q, base) => { const raw = {}; for (const k of Object.keys(LOOK)) if (q[k] !== undefined && q[k] !== null) { raw[k] = q[k]; if (typeof raw[k] === 'string' && k !== 'skin') try { raw[k] = JSON.parse(raw[k]) } catch { /* readLook says what is wrong */ } } const bad = [], l = readLook(raw, { base, wrong: s => bad.push(s), colour: hexOf }); if (bad.length) throw no(bad.slice(0, 5).join(' ')); return l }
  async function save(b, { id = null, name, look: l, wear, put_on }) {
    const me = owner(b, true), r = await shop.do('dress', { look: l, wear, name }), t = await shared.save(me, { id, kind: 'avatar', name, what: 'avatar', raw: { look: l, parts: wear }, facts: r.facts, glb: r.glb && Buffer.from(r.glb), small: Buffer.from(r.small) }), on = put_on !== false; if (on) { b.wear = `a-${t.id}.${t.rev}`; b.worn = now() }
    return [text(`"${t.name}" is ${id ? 'changed' : 'made'}${on ? ', and the player has it on within seconds, when the game is open' : ' and saved. The player can put it on in the game: menu, My avatar'}.\nid: ${t.short}\nDifferent from the plain person: ${JSON.stringify(shortLook(l))}${wear.length ? `\n${r.facts.parts} built parts, ${r.facts.triangles} triangles: ${[...new Set(wear.map(p => p.name).filter(Boolean))].slice(0, 30).join(', ')}` : ''}${r.facts.notes.length ? `\n\nNotes:\n${r.facts.notes.slice(0, 20).map(n => `- ${n}`).join('\n')}` : ''}\n\n${PICTURES} Look at it as a critic: does it fit the wish, does anything float or stick through? Then use change_avatar.`), image(r.picture)]
  }
  const list = v => { if (typeof v === 'string') try { return JSON.parse(v) } catch { /* said later */ } return v ?? [] }
  return {
    DO: {
      make_avatar: (b, q) => save(b, { name: readName(q.name), look: look(q, PLAIN), wear: list(q.wear), put_on: q.put_on }),
      change_avatar(b, q) {
        const old = library(b, q.id, 'avatar'), edits = ['edit', 'recolor', 'remove', 'add', 'wear'].some(k => q[k] !== undefined && q[k] !== null), any = edits || q.as_new || q.name || Object.keys(LOOK).some(k => q[k] !== undefined && q[k] !== null)
        // Only put on again: nothing is made anew.
        if (!any) { if (q.put_on === false) throw no('Say what should change.'); b.wear = `a-${old.id}.${old.rev}`; b.worn = now(); return [text(`The player has "${old.name}" on within seconds, when the game is open.`)] }
        const r = edits ? changed({ name: old.name, what: 'other', parts: old.raw.parts }, { edit: q.edit, recolor: q.recolor, remove: q.remove, add: q.add, parts: q.wear === undefined || q.wear === null ? undefined : list(q.wear) }) : old.raw
        return save(b, { id: q.as_new ? null : old.id, name: readName(q.as_new ?? q.name ?? old.name), look: look(q, old.raw.look), wear: r.parts, put_on: q.put_on })
      },
    },
    picture: async (t, sees) => (await shop.do('dress', { look: t.raw.look, wear: t.raw.parts, name: t.name, sees })).picture,
  }
}

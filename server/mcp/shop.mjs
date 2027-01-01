// The tools for shops and billboards: what people read who stand before them, and the pictures on their signs. Everybody sees both, so the player is asked first.
import { no } from './limits.mjs'

const make = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }, text = t => ({ type: 'text', text: t }), word = description => ({ type: 'string', description })
export const TOOLS = [
  { name: 'write_card', title: 'Write the card of a shop', annotations: make, description: `What people read in the game when they stand before a shop, a billboard or another thing: name, what it is, the offer of today, hours, phone and website, with buttons to call, to open the website, and for the real way there. So a real shop is found in the game, and customers come to the real one. What you do not name stays as it is; "" empties a field; "remove": true takes the card away.

Everybody in the world can read it. Write only what the player told you or what stands on the shop itself, and no private number or name that the player did not want to be public. Only for a shop of the player, or with the yes of its owner: say "yes_from_owner": true after the player said so.
On a billboard "leads_to" is the id of the place where the shop stands (from place_asset or list_assets): then people can go there from the billboard.
list_assets says how many people came, called, opened the website and asked for the way in the last 30 days.`, inputSchema: { type: 'object', required: ['id'], properties: { id: word('The id of the thing, from make_asset or list_assets.'), title: word('Name of the shop or product, at most 60 letters.'), about: word('One to three sentences, at most 400 letters.'), offer: word('For example "Today: tea and banana fry 25 rupees". At most 120 letters.'), hours: word('For example "every day 6 to 21".'), phone: word('With the number of the country, for example "+91 98765 43210".'), link: word('The https address of a website or an order page.'), leads_to: word('Id of a place.'), yes_from_owner: { type: 'boolean', description: 'true: the player said that it is their own shop, or that its owner agrees.' }, remove: { type: 'boolean' } } } },
  { name: 'add_picture', title: 'Put a picture on a sign', annotations: make, description: `Puts a logo, a poster or a photo on a sign that was made with "picture" (full, left or top). Pictures cannot go through this chat, so there are two ways. 1. The player does it in the game: menu, My assets, the thing, "Put a picture on it". Tell them that. 2. When you can run commands and have the file: this gives an address for curl. JPEG or PNG, at most 2 MB and 2048 points a side.
For a simple logo draw it yourself instead: "art" on the sign, with SVG paths. "remove": true takes the picture off.`, inputSchema: { type: 'object', required: ['id'], properties: { id: word('The id of the thing.'), sign: word('The name of the sign. May be left out when there is only one.'), rights: { type: 'boolean', description: 'true: the player said that the picture is theirs, or that they may show it.' }, remove: { type: 'boolean' } } } },
]

export function openShops({ boxes, shared, library, owner }) {
  const FIELDS = ['title', 'about', 'offer', 'hours', 'phone', 'link'], cardLine = c => FIELDS.filter(k => c[k]).map(k => `${k} "${c[k]}"`).join(', ')
  const came = spot => { const s = shared.store.seen(spot), l = [[s.came, 'came'], [s.called, 'called'], [s.link, 'opened the website'], [s.way, 'asked for the way']].filter(([n]) => n); return l.length ? ` (last 30 days: ${l.map(([n, t]) => `${n} ${t}`).join(', ')})` : '' }
  function card(b, q) {
    const me = owner(b, true), t = library(b, q.id); if (q.remove === true) { shared.card(me, t.id, null); b.world++; return [text(`The card of "${t.name}" is taken away.`)] }
    const v = {}; for (const k of FIELDS) if (q[k] !== undefined) v[k] = q[k]; if (q.leads_to !== undefined) v.to = q.leads_to; if (!Object.keys(v).length) throw no(`Say at least one of ${FIELDS.join(', ')}.`)
    if (!t.card && q.yes_from_owner !== true) throw no('Ask the player first whether this is their own shop, or whether its owner agrees, for everybody will read this. Then call it again with "yes_from_owner": true.')
    const now = shared.card(me, t.id, v), spots = shared.store.spotsOf(t.id); b.world++; return [text(`${now.card ? `The card of "${t.name}" says now: ${cardLine(now.card)}.` : `The card of "${t.name}" is empty now.`}${spots.length ? ` It stands at ${spots.length} place${spots.length > 1 ? 's' : ''}, and who is there reads it within seconds.` : ' The thing stands nowhere yet. Use place_asset, for a shop at its real place.'}`)]
  }
  /// The sign that is meant, or a sentence.
  const signOf = (t, name) => { const l = t.facts.signs ?? []; if (!l.length) throw no('This thing has no sign with a place for a picture. Give a sign a "name" and "picture": "full", "left" or "top" with change_asset.'); const s = name ? l.find(s => s.name === name) : l.length === 1 ? l[0] : null; if (!s) throw no(`Say which "sign": ${l.map(s => `"${s.name}"`).join(', ')}.`); return s }
  async function picture(b, q, where) {
    const me = owner(b, true), t = library(b, q.id), s = signOf(t, q.sign); if (q.remove === true) { await shared.poster(me, t.id, s.name, null); boxes.forget(b, t.short); b.world++; return [text(`The picture is off the sign "${s.name}" of "${t.name}".`)] }
    if (q.rights !== true) throw no('Ask the player first whether the picture is theirs or whether they may show it, for everybody will see it. Then call this again with "rights": true.')
    return [text(`The sign "${s.name}" of "${t.name}" is ${s.wide} x ${s.high} m.\nThe player can do it in the game: menu, My assets, ${t.name}, "Put a picture on it".\nOr, when you can run commands, send the file within half an hour:\n\ncurl -sS -T poster.jpg "${where}/mcp/file/${boxes.ticket(b, { poster: true, thing: t.id, sign: s.name })}"\n\nAfter that look_at_asset shows it.`)]
  }
  return { DO: { write_card: card, add_picture: picture }, cardLine, came,
    /// A picture that came with a ticket.
    async file({ box, how, done }, bytes) { const t = await shared.poster(owner(box, true), how.thing, how.sign, bytes); done(); boxes.forget(box, t.short); box.world++; return { said: `The picture is on the sign "${how.sign}" of "${t.name}" now. Look at it with look_at_asset, id ${t.short}.` } } }
}

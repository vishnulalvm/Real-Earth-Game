// How good is what we know about a place, from 0 to 100, and what would help it most.
import { clamp } from './limits.mjs'

/// Without any gift, when the source itself does not say it.
export const PUBLIC = { height: 30, picture: 25, map: 40 }, LAYERS = ['height', 'picture', 'map']
/// The quality that a gift could reach, from the metres between two of its points. 30 m of height and 10 m of a picture are what everybody has already.
export const reach = (kind, fine) => kind === 'map' ? 90 : Math.round(kind === 'height' ? clamp(95 - 12.2 * Math.log2(Math.max(fine, 1)), 0, 95) : clamp(78 - 16 * Math.log2(Math.max(fine, 0.1)), 0, 95))
/// How much of a square a map tells: some houses are a start, some hundred are a village.
export const full = things => Math.round((1 - Math.exp(-things / 40)) * 1000) / 1000
/// The weight for the baker. Age counts from a fixed year, not from today: else a gift would weigh less every day, and neighbours that were baked on different days would not meet.
export const weigh = (quality, trust, year) => Math.round(quality / 95 * trust * (0.7 + 0.3 * clamp((year - 2000) / 50, 0, 1)) * 1000) / 1000

/// The quality of one layer in one square: public data, and over them the shares that gifts cover, the best first.
export function layer(base, gifts) {
  // Sorted by what each adds, so that one more gift never makes the number smaller.
  let left = 1, q = base; for (const [better, share] of gifts.map(g => [(g.quality - base) * g.trust, g.share]).sort((a, b) => b[0] - a[0])) { const s = Math.min(left, share); if (better <= 0 || s <= 0) break; q += better * s; left -= s } return Math.round(q)
}
/// The same sum as in baker/baker.blood.
export const together = q => Math.floor((q.height * 40 + q.picture * 25 + q.map * 35 + 50) / 100)

/// One or two plain sentences: what would help this place most.
export function help(q, gifts, stations) {
  const mine = k => gifts.filter(g => g.kind === k && g.share > 0), part = k => mine(k).reduce((n, g) => n + g.share, 0) < 0.6, say = []
  const heights = !mine('height').length ? 'Nobody has given heights here. A GPX track or a drone survey would help most.' : part('height') ? 'Heights are known well for only a part of this square. Walk or fly over the rest of it.' : 'The heights here come from a gift already. A finer survey, with a height every metre or two, would still help.'
  const pictures = !mine('picture').length ? 'The picture from above comes from a satellite and shows 10 metres as one point. A drone picture of a village or a farm would help a lot.' : part('picture') ? 'Only a part of this square has a good picture from above. A picture of the rest would help.' : 'The picture here comes from a gift already. A newer or sharper one would still help.'
  const maps = !mine('map').length ? 'Houses, roads and fields come only from OpenStreetMap here. A map with the floors and roofs of houses and the crops on the fields would help.' : 'Some houses, roads or fields were given here. More of them would still help, above all fields with their crop.'
  say.push([(90 - q.height) * 0.4, heights], [(90 - q.picture) * 0.25, pictures], [(90 - q.map) * 0.35, maps])
  if (!stations) say.push([14, 'There is no weather station of a player near here. Its readings would bring the real rain and wind of this place.'])
  return say.filter(s => s[0] > 4).sort((a, b) => b[0] - a[0]).slice(0, 2).map(s => s[1])
}

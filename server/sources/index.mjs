// The list of all sources of data: what each gives, how good it is, who made it, and what its licence allows. A new source is added here.
import land from './public.mjs'
import { openmeteo } from './openmeteo.mjs'
import { ecmwf } from './ecmwf.mjs'
import { google, openGoogle } from './google.mjs'
import { mapbox, openMapbox } from './mapbox.mjs'
export { forLand, forDisk } from './rules.mjs'

/// Refuses a source that does not say everything about itself. A forgotten mark must never mean "allowed".
export function listed(sources) {
  const names = new Set()
  for (const s of sources) {
    const bad = why => { throw Error(`the source ${s?.name ?? '?'} ${why}`) }
    for (const k of ['layer', 'name', 'credit']) if (typeof s?.[k] !== 'string' || !s[k]) bad(`has no ${k}`)
    if (!Number.isInteger(s.quality) || s.quality < 0 || s.quality > 100) bad('has no quality from 0 to 100')
    for (const k of ['mayStore', 'mayMix']) if (typeof s[k] !== 'boolean') bad(`does not say ${k}`)
    for (const l of s.links ?? []) if (!s.credit.includes(l.words) || !l.url?.startsWith('https://')) bad('has a link that does not fit its credit')
    if (names.has(s.name)) bad('is there twice'); names.add(s.name)
  }
  return sources
}
export const free = listed([...land, openmeteo, ecmwf])
export const all = listed([...free, google, mapbox])

/// The sources that this server uses, for /api/world, and the ways of the Google look when it is switched on. Mapbox stands apart, for its words are shown only while a visitor has the sharp ground on.
export function openSources({ google: how, mapbox: key } = {}) {
  const look = openGoogle(how), used = look.on ? [...free, google] : free, sharp = openMapbox(key)
  return { used, ways: look.ways, world: { mode: look.on ? 'google' : 'public', credits: used.map(({ layer, name, credit, links = [] }) => ({ layer, name, text: credit, links })), ...(sharp && { sharp }) } }
}

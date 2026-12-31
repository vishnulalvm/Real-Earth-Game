// Google's Map Tiles API: a way of looking at the world, never a part of our land. Off unless EARTH_MODE=google and GOOGLE_MAPS_KEY are in server/.env.
// Google's rules (read on 31 December 2026) forbid to store its content, to load it ahead, and to make anything out of it. So everything here only passes through:
// no file, no cache, no mixing, and nobody gets an answer that was asked for somebody else. Only the key stays here, for the browser must not see it.
import { isTile } from '../places.mjs'
import { gate } from '../visitors.mjs'

export const google = { layer: 'google', name: 'google-map-tiles', credit: 'Google Maps', quality: 90, mayStore: false, mayMix: false,
  links: [{ words: 'Google Maps', url: 'https://maps.google.com/help/terms_maps/' }] }

const no = (status, why, more) => Object.assign(Error(why), { status }, more)
const KINDS = ['image/jpeg', 'image/png', 'image/webp', 'model/gltf-binary', 'application/json'], MOST = 32 << 20, HOUR = 3600e3
/// Every first request of a 3D visit and every picture costs money, so the day has a limit. These two stay inside what is free everywhere (1,000 and 100,000 a month).
const A_DAY = { looks: 30, pictures: 3000 }
const HERE = '/api/google/3d/', THERE = '/v1/3dtiles/'

/// Lets the addresses inside a 3D answer lead to us instead of to Google.
const turned = v => typeof v === 'string' ? v.startsWith(THERE) ? HERE + v.slice(THERE.length) : v : Array.isArray(v) ? v.map(turned) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, w]) => [k, turned(w)])) : v

export function openGoogle({ on = process.env.EARTH_MODE === 'google', key = process.env.GOOGLE_MAPS_KEY, base = 'https://tile.googleapis.com', looks = +(process.env.GOOGLE_3D_A_DAY || A_DAY.looks), pictures = +(process.env.GOOGLE_2D_A_DAY || A_DAY.pictures), now = Date.now } = {}) {
  if (on && !key) console.warn('EARTH_MODE is google, but GOOGLE_MAPS_KEY is missing in server/.env. The game stays with the free data.')
  if (!on || !key) return { on: false, ways: [] }
  const slow = gate(10, { ms: HOUR, now }), pictureGate = gate(600, { now }), pieces = gate(3000, { now }), spent = { day: '', looks: 0, pictures: 0 }
  const pay = (what, most) => { const day = new Date(now()).toISOString().slice(0, 10); if (spent.day !== day) Object.assign(spent, { day, looks: 0, pictures: 0 }); if (spent[what] >= most) throw no(503, 'The Google look has reached its limit for today. The free land still works.'); spent[what]++ }
  const pass = (open, req) => { if (!open(req)) throw no(429, 'That was too much at once. Wait a little.') }

  /// One request to Google with the key. Neither the address nor Google's own words get into a log or to the browser, for the key can be in both.
  async function ask(path, params = {}, how = {}) {
    const url = new URL(path, base); for (const [k, v] of Object.entries(params)) if (k !== 'key') url.searchParams.set(k, v)
    url.searchParams.set('key', key); let r, bytes
    try { r = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error', ...how }); bytes = Buffer.from(await r.arrayBuffer()) }
    catch (e) { console.error('google: no answer,', e.cause?.code ?? e.name); throw no(502, 'Google does not answer just now.') }
    if (r.status === 404) throw no(404, 'Google has nothing here.')
    if (r.status === 429) throw no(503, 'Google allows no more requests just now. Wait a little.')
    if (!r.ok || bytes.length > MOST) { console.error('google: answered with', r.status); throw no(502, 'Google refuses this request. The key, the billing or the country of the account may not fit.', { refused: r.status }) }
    const type = r.headers.get('content-type')?.split(';')[0].trim().toLowerCase(); return { bytes, type: KINDS.includes(type) ? type : 'application/octet-stream' }
  }
  const json = b => { try { return JSON.parse(String(b).replaceAll(key, '')) } catch { throw no(502, 'Google sent something that is no answer.') } }

  // The 2D pictures need a session. Google allows one for all players; it lives about two weeks and is renewed an hour before its end.
  let session = null, under = null, again = 0
  async function entry() {
    if (session && now() < session.until - HOUR) return session
    if (now() < again) throw no(502, 'Google refused a moment ago. Try again in a minute.')
    return under ??= (async () => {
      const s = json((await ask('/v1/createSession', {}, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mapType: 'satellite', language: 'en-US', region: 'IN' }) })).bytes)
      if (!s.session || !(+s.expiry > 0)) throw no(502, 'Google sent something that is no answer.')
      return session = { token: s.session, at: now(), until: s.expiry * 1000 }
    })().catch(e => { again = now() + 60e3; throw e }).finally(() => { under = null })
  }
  /// Asks with the session, and once more with a new one when Google does not take the old one any longer.
  async function within(path, params) {
    const s = await entry(); try { return await ask(path, { ...params, session: s.token }) }
    catch (e) { if (![400, 401, 403].includes(e.refused) || now() - s.at < 60e3) throw e; if (session === s) session = null; return ask(path, { ...params, session: (await entry()).token }) }
  }

  return { on: true, ways: [
    ['GET', /^\/api\/google\/2d\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})$/, async (m, q, req) => {
      const [z, x, y] = m.slice(1).map(Number); if (z > 22 || !isTile(x, y, z)) throw no(400, 'There is no such picture.')
      pass(pictureGate, req); pay('pictures', pictures); const a = await within(`/v1/2dtiles/${z}/${x}/${y}`); return Object.assign(a.bytes, { type: a.type })
    }],
    // Whose pictures are in view. The game has to show this text all the time, and to ask again when the view changes.
    ['GET', /^\/api\/google\/credit$/, async (m, q, req) => {
      const v = Object.fromEntries(Object.entries({ zoom: 22, north: 90, south: 90, east: 180, west: 180 }).map(([k, most]) => { const t = q.get(k), n = t ? +t : NaN; if (!(Math.abs(n) <= most)) throw no(400, `"${k}" must be a number up to ${most}.`); return [k, n] }))
      if (v.zoom < 0 || v.north <= v.south) throw no(400, 'North must be over south, and the zoom not under 0.')
      pass(pictureGate, req); const { copyright } = json((await within('/tile/v1/viewport', v)).bytes); return { text: ['Google Maps', copyright].filter(Boolean).join(', ') }
    }],
    // The start of a 3D visit, good for at least three hours. It is what Google counts, so every player makes a visit of his own: sharing one to save money is not allowed.
    ['GET', /^\/api\/google\/3d\/root\.json$/, async (m, q, req) => { pass(slow, req); pay('looks', looks); return turned(json((await ask(`${THERE}root.json`)).bytes)) }],
    ['GET', /^\/api\/google\/3d\/(datasets\/[\w=-]+\/files\/[\w=-]+\.(?:json|glb))$/, async (m, q, req) => {
      if (!q.get('session')) throw no(400, 'The session from the address in the 3D answer is missing.')
      pass(pieces, req); const a = await ask(THERE + m[1], Object.fromEntries(q)); return m[1].endsWith('.json') ? turned(json(a.bytes)) : Object.assign(a.bytes, { type: a.type })
    }],
  ] }
}

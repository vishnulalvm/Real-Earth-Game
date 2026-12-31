// The free, public sources. Each says who made it, how good it is, and whether it may be kept and mixed: see SOURCES in contract.txt. `links` are words of the credit that a licence wants as a link.
import { kept, get } from '../fetching.mjs'

export const heights = { layer: 'height', name: 'terrain-tiles', credit: 'Heights: Terrain Tiles (USGS, NASA, NOAA)', quality: 30, mayStore: true, mayMix: true,
  links: [{ words: 'Terrain Tiles', url: 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md' }],
  read: (root, z, x, y) => kept(root, `heights/${z}/${x}/${y}.png`, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`) }

export const picture = { layer: 'picture', name: 's2cloudless-2016', credit: 'Picture: EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017), CC BY 4.0, changed', quality: 25, mayStore: true, mayMix: true,
  links: [{ words: 'EOxCloudless', url: 'https://s2maps.eu' }, { words: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }],
  read: (root, z, x, y) => kept(root, `picture/${z}/${x}/${y}.jpg`, `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`) }

// The address of the map changes every week, so it is asked for once a day. Many who need it at the same moment share one request.
let planet = null
const address = () => {
  if (!planet || Date.now() - planet.at > 864e5) { const p = planet = { at: Date.now(), url: get('https://tiles.openfreemap.org/planet').then(b => JSON.parse(b).tiles[0]) }; p.url.catch(() => { if (planet === p) planet = null }) }
  return planet.url
}
export const map = { layer: 'map', name: 'openfreemap', credit: 'Map: OpenFreeMap © OpenMapTiles, data from OpenStreetMap', quality: 40, mayStore: true, mayMix: true,
  links: [{ words: 'OpenFreeMap', url: 'https://openfreemap.org' }, { words: 'OpenMapTiles', url: 'https://www.openmaptiles.org/' }, { words: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' }],
  read: (root, z, x, y) => kept(root, `map/${z}/${x}/${y}.pbf`, async () => (await address()).replace('{z}', z).replace('{x}', x).replace('{y}', y), { days: 30 }) }

export default [heights, picture, map]

// Sharp ground: live satellite pictures of Mapbox, for visitors who switch them on. Off unless MAPBOX_TOKEN is in the .env of the project or of the server.
// Mapbox's rules (Product Terms of 31 December 2026, 1.5, 1.6, 1.9, 1.11 and 2.8.1) forbid to store its pictures on a server, to pass them on, and to make anything out of them.
// So not one picture goes through here. The browser of each visitor asks Mapbox itself, and all that this server gives is the public key and the words that have to be shown.
export const mapbox = { layer: 'sharp', name: 'mapbox-satellite', credit: '© Mapbox © OpenStreetMap © Maxar Improve this map', quality: 80, mayStore: false, mayMix: false,
  links: [{ words: '© Mapbox', url: 'https://www.mapbox.com/about/maps' }, { words: '© OpenStreetMap', url: 'https://www.openstreetmap.org/about/' }, { words: '© Maxar', url: 'https://www.maxar.com/' }, { words: 'Improve this map', url: 'https://apps.mapbox.com/feedback/' }] }

/// What /api/world says about it, or null. A public key begins with "pk." and is made to be seen in a browser. A secret one ("sk.") can change the account, so it never leaves this machine.
export function openMapbox({ token = process.env.MAPBOX_TOKEN } = {}) {
  const key = token?.trim(); if (!key) return null
  if (!/^pk\.[\w-]+\.[\w-]+$/.test(key)) { console.warn(key.startsWith('sk.') ? 'MAPBOX_TOKEN is a secret key. It is not used. Put a public one there: it begins with "pk."' : 'MAPBOX_TOKEN is not a public key of Mapbox. Sharp ground stays off.'); return null }
  return { token: key, credit: { text: mapbox.credit, links: mapbox.links } }
}

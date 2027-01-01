// The locks that keep display-only data out of the store and out of the land. They stand apart so that both the fetching and the baking can use them.

/// Gives the source back, or stops: what may not be stored or mixed must never become a part of a square.
export function forLand(source) {
  if (source?.mayStore === false || source?.mayMix === false) throw Error(`${source.name ?? 'this source'} may only be shown, not stored or mixed`)
  return source
}

// The second lock: even a source with wrong marks cannot write anything of Google or Mapbox to the disk.
const SHOW_ONLY = /(^|\.)(google|googleapis|googleusercontent|gstatic|ggpht|mapbox)\.com$/i
/// Gives the address back, or stops when its content may not be stored.
export function forDisk(url) { if (SHOW_ONLY.test(new URL(url).hostname)) throw Error('nothing of Google or Mapbox may be stored'); return url }

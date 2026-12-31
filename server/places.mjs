// Map tiles and places on the Earth. Degrees, zoom 15 unless a zoom is given.
export const Z = 15
const RAD = Math.PI / 180
export const tileOf = (lat, lon, z = Z) => { const n = 2 ** z; return { x: Math.floor((lon + 180) / 360 * n), y: Math.floor((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2 * n) } }
/// West, south, east and north of a tile.
export const boundsOf = (x, y, z = Z) => { const n = 2 ** z, lat = v => Math.atan(Math.sinh(Math.PI * (1 - 2 * v / n))) / RAD; return { west: x / n * 360 - 180, east: (x + 1) / n * 360 - 180, north: lat(y), south: lat(y + 1) } }
export const isTile = (x, y, z = Z) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z

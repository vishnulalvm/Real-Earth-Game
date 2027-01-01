// The limits of gifts, in one place, and how a gift is refused.
const MB = 1 << 20
export const KINDS = ['height', 'picture', 'map', 'weather']
/// Bytes of one file. The heights of a whole degree at 30 m are 25 MB.
export const MOST = { height: 32 * MB, picture: 16 * MB, map: 8 * MB, weather: 2 * MB }
/// Cells of heights, points in a CSV or GPX, points of a picture, things and corners on a map, readings of a station.
export const CELLS = 14e6, POINTS = 500e3, PIXELS = 4096 * 4096, THINGS = 20e3, CORNERS = 200e3, ROWS = 50e3
/// Longest side of a gift in km. Heights may be a whole degree, since that is how the space shuttle's files are cut.
export const SIDE = { height: 125, picture: 20, map: 50, weather: 1 }
/// All gifts together on the disk, and how many may wait for the owner.
export const STORE = 2048 * MB, WAITING = 300
/// For one visitor, how many in how many milliseconds: gifts, those that come through the visitor's AI (it tries, reads what was wrong and tries again), previews and questions, readings of a station, tries with the token of the owner, and pieces of the map on which a picture is laid.
export const RATE = { gifts: [12, 3600e3], ai: [40, 3600e3], looks: [120, 60e3], readings: [30, 3600e3], tries: [60, 60e3], tiles: [600, 60e3] }
/// Milliseconds for reading and checking one gift, public data to compare with included.
export const TIME = 45e3
/// The trust from which a gift goes into the world by itself. One clear mistake, such as a picture that looks like another place, takes it below; a small doubt does not.
export const ENOUGH = 0.5
/// Days until the file of a refused gift is deleted. Milliseconds that a reading of a weather station counts as fresh, and km up to where it is of use: as in WEATHER STATIONS OF USERS.
export const KEEP = 30, FRESH = 90 * 60e3, FAR = 25
export const LICENCE = kind => kind === 'map' ? 'ODbL 1.0' : 'CC BY 4.0'

/// A refusal with a sentence that the giver can understand. Everything else that is thrown is a mistake of ours, or a broken file.
export const no = (why, status = 400) => Object.assign(Error(why), { status })
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

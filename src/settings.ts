/** Everything one may want to turn, in one place. Metres, seconds, degrees. What a phone gets less of is decided in visit/device.ts. */
import { AMOUNTS } from './visit/device'
export const SETTINGS = {
  /** Where the visit starts when nothing else is known. The server's /api/world says the same. */
  start: { lat: 10.77, lon: 76.74 },
  land: {
    /** So many squares to each side of the person's own have all points of the heights (256 cells a side). */
    near: 1,
    /** ... and so many have every 8th point. */
    middle: AMOUNTS.middle,
    /** Beyond that, tiles made for the distance, up to so many metres. */
    far: 15_000,
    farZoom: AMOUNTS.farZoom,
    /** A near square is cut into so many blocks a side, so that what is behind the camera is not drawn. */
    blocks: 4,
    /** Share of a square that the person must be past an edge before land behind them goes. */
    margin: 0.3,
    /** Requests at the same time. */
    asks: AMOUNTS.asks,
    /** Megabytes of packages that the browser keeps. */
    kept: AMOUNTS.kept,
    /** Milliseconds for putting new land into the scene, in one frame. */
    slice: 2,
    /** Metres from zero after which everything moves back by whole squares. */
    zero: 2000,
    /** Seconds between two questions whether land got better. */
    news: 30,
    /** Seconds in which a new block grows in, and in which better land melts in. */
    grow: 0.8,
    melt: 1.5,
  },
  walk: { crawl: 0.6, slow: 1.5, fast: 5, steepest: 45, physics: 150 },
}

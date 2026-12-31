/** Values for a game, not advice for farmers. Ask a farming expert to look at them. */
export const VALUES = {
  days: 120,
  /** Rupees at the first start, and what a neighbour lends when less is left for the next season. */
  money: 3000, least: 1800,
  cost: { prepare: 600, sow: 800, weed: 250, harvest: 700 },
  /** 40 x 50 m give at most so many kilos of dry rice, and a sack holds so many. */
  best: 1000, sack: 50, price: 26,
  /** Hours of good warmth until it is ripe: about 95 days. */
  ripe: 95 * 24, warm: [22, 33] as const, cold: 12, hot: 41,
  water: {
    /** The gate lets in so many mm an hour, up to this level; open to the drain it lets out so many. */
    in: 5, level: 60, out: 8,
    /** The low walls hold so much. More runs over them. */
    wall: 160,
    /** Leaves in an hour: into the ground, and into the air for each degree above ten. */
    ground: 0.13, air: 0.011,
    dry: 4, deep: 110,
    /** So many hours too dry or too deep are no harm. */
    patience: 60,
  },
  /** Health lost in an hour after that. In flower it counts double. */
  harm: { dry: 0.0032, deep: 0.0024, weeds: 0.0011 }, heal: 0.0007, flower: [0.52, 0.72] as const,
  weeds: { grow: 1 / (50 * 24), underWater: 0.35 },
  /** Ripe rice lies down in wind above this, much faster in rain. */
  storm: { wind: 27, flat: 0.005, rain: 2 }, ripeFrom: 0.86, lost: 0.55,
  /** Share of water in the grain. Below `good` it brings the full price. On the yard a sheet keeps most of the rain off: `sheet` is what still gets in. */
  grain: { field: 0.2, good: 0.14, rain: 0.006, dries: 0.0035, most: 0.26, penalty: 3.5, sheet: 0.06 },
  /** Rice that stays too long falls out of the ear. */
  over: 0.0009,
} as const

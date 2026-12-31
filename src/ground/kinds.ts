/** What each kind of ground cover looks like from close by. The order is that of COVER in pack.ts. */
import { Color, Vector4 } from 'three'

/**
 * a: what grows or lies on top. b: what shows between it. share: how much of the ground a covers. tint: how much the satellite picture decides the colour.
 * grass: 1 blades, 0 grain. rock: b is rock with cracks, not earth with crumbs. crowns: seen from above it is made of tree crowns.
 * field: seen from above it is parted into fields. -1: it is sand.
 */
interface Kind { a: string; b: string; share: number; tint: number; grass: number; rock: number; crowns: number; field: number }
const kind = (a: string, b: string, share: number, tint: number, grass: number, rock = 0, crowns = 0, field = 0): Kind => ({ a, b, share, tint, grass, rock, crowns, field })
export const KINDS: Kind[] = [
  /* 0 unknown   */ kind('#8a9150', '#a77a55', 0.45, 0.85, 1),
  /* 1 farmland  */ kind('#84934a', '#96643f', 0.55, 0.45, 1, 0, 0, 0.9),
  /* 2 rice      */ kind('#7f9a3c', '#7d6042', 0.72, 0.4, 1, 0, 0, 1),
  /* 3 wood      */ kind('#5f6f35', '#6a4b31', 0.38, 0.4, 0.75, 0, 1),
  /* 4 grass     */ kind('#7f9444', '#9a6e48', 0.78, 0.45, 1),
  /* 5 built     */ kind('#8b8d55', '#a9805c', 0.3, 0.5, 0.9),
  /* 6 sand      */ kind('#dcc293', '#d3b380', 0.5, 0.7, 0, 0, 0, -1),
  /* 7 rock      */ kind('#8d9063', '#8b867c', 0.2, 0.5, 0.8, 1),
  /* 8 water     */ kind('#6b6a48', '#6a5a45', 0.3, 0.3, 0.3),
  /* 9 tea       */ kind('#6d8a3b', '#8a5636', 0.5, 0.45, 0.9, 0, 0.3, 0.4),
  /* 10 palms    */ kind('#80904a', '#a06c45', 0.5, 0.4, 1, 0, 0.8),
  /* 11 bare     */ kind('#9a9160', '#ae7850', 0.18, 0.55, 0.9),
  /* 12 scrub    */ kind('#848a4b', '#a0714b', 0.45, 0.55, 0.9, 0, 0.35),
  /* 13 road     */ kind('#928f5c', '#a47d5b', 0.25, 0.45, 0.9),
]
const four = (c: string, w: number) => { const { r, g, b } = new Color(c); return new Vector4(r, g, b, w) }
/** The table as the shader reads it, one row after another. */
export const KIND_ROWS = { a: KINDS.map((k) => four(k.a, k.share)), b: KINDS.map((k) => four(k.b, k.tint)), c: KINDS.map((k) => new Vector4(k.grass, k.rock, k.crowns, k.field)) }

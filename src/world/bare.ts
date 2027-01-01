/** Where no wild plant grows and no animal goes: under the buildings that people put into the world. Rectangles in metres near zero, as one list of numbers, so that the shaders of the plants take it as it is. */

/** So many of them, the nearest ones. The list holds middle and direction of each, and after all of them their half sizes. The first one without a size is the end. */
export const BARE = 8
export interface Rect { x: number; z: number; /** The direction of its first side. */ c: number; s: number; /** Half of each side, metres. */ a: number; b: number }
export const noBare = (): number[] => Array<number>(BARE * 8).fill(0)
export function setBare(out: number[], list: Rect[]): void { out.fill(0); list.slice(0, BARE).forEach((r, i) => { out.splice(i * 4, 4, r.x, r.z, r.c, r.s); out.splice((BARE + i) * 4, 2, r.a, r.b) }) }
/** `more`: metres around them that count too. */
export function inBare(v: number[], x: number, z: number, more: number): boolean {
  for (let i = 0; i < BARE; i++) { const a = v[(BARE + i) * 4], b = v[(BARE + i) * 4 + 1]; if (!(a > 0)) return false; const dx = x - v[i * 4], dz = z - v[i * 4 + 1], c = v[i * 4 + 2], s = v[i * 4 + 3]; if (Math.abs(dx * c + dz * s) < a + more && Math.abs(dz * c - dx * s) < b + more) return true } return false
}
/** The zero of the land moved. */
export function moveBare(v: number[], x: number, z: number): void { for (let i = 0; i < BARE && v[(BARE + i) * 4] > 0; i++) { v[i * 4] += x; v[i * 4 + 1] += z } }
/** The same question in a shader. */
export const BARE_GLSL = /* glsl */`
uniform vec4 uBare[${BARE * 2}];
bool bare(vec2 at, float more) { for (int i = 0; i < ${BARE}; i++) { vec2 half_ = uBare[i + ${BARE}].xy; if (half_.x <= 0.) return false; vec4 r = uBare[i]; vec2 d = at - r.xy; if (abs(dot(d, r.zw)) < half_.x + more && abs(dot(d, vec2(-r.w, r.z))) < half_.y + more) return true; } return false; }
`

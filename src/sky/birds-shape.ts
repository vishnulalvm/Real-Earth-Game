/**
 * How all birds are drawn: one shape for every kind, bent on the graphics card. A kind is a row of numbers and colours in a small texture; what a bird does just now are seven rows of four numbers.
 * So forty birds of ten kinds, standing, walking, taking off and flying, are one draw call.
 * A bird looks along +z here, x is its right side, and y = 0 is the ground under its feet.
 */
import { BufferAttribute, ClampToEdgeWrapping, Color, DataTexture, DoubleSide, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshLambertMaterial, NearestFilter, RGBAFormat } from 'three'
import type { Look } from '../world/parts'
import { birdOf, MARKS, NAMES, type Bird } from './birds-kinds'

/** Birds further away than this are not drawn at all, those in the air. */
export const SEEN = 560
const WIDE = 24
const PART = { shade: 0, body: 1, neck: 2, head: 3, beak: 4, eye: 5, wing: 6, tail: 7, leg: 8, toe: 9, comb: 10, flap: 11 } as const

/** The numbers of a kind, four in a row, then its colours. */
function rowOf(b: Bird): number[] {
  const c = b.colours, col = new Color(), long = b.beak[0]
  // the tips of folded wings reach further back when the wings are long for the body
  const back = Math.min(0.62, Math.max(0.12, (b.wing[0] / b.body[0] - 1.35) * 0.3 + 0.12))
  const rows = [
    [b.body[0], b.body[1], b.body[2], b.body[3]], [b.leg[0], b.leg[1], b.leg[2], b.leg[3]], [b.neck[0], b.neck[1], b.neck[2], b.neck[3]], [b.head[0], b.head[1], long, b.beak[1]],
    [b.wing[0], b.wing[1], b.wing[2], b.wing[3]], [b.tail[0], b.tail[1], b.tail[2], b.tail[3]], [b.comb?.[0] ?? 0, b.comb?.[1] ?? 0, b.wing[4], MARKS[b.marks ?? 'none']],
    [b.beak[2], (b.trails ? 1 : 0) + (b.web ? 2 : 0), b.tucks ? 1 : 0, b.train ? 1 : 0], [b.body[4], back, b.tail[4], 0],
  ].flat()
  const wing = c.wing ?? c.back, flight = c.flight ?? wing, under = c.under ?? c.belly, neck = c.neck ?? c.back, head = c.head ?? neck
  for (const hex of [c.back, c.belly, neck, head, c.face ?? head, c.beak, c.leg, wing, flight, c.tip ?? flight, under, c.underFlight ?? under, c.tail ?? flight, c.comb ?? '#b9241c', c.eye ?? '#0d0b0a']) { col.set(hex); rows.push(col.r, col.g, col.b, 1) }
  return rows
}
export function kindsTable(): Float32Array { const out = new Float32Array(WIDE * 4 * NAMES.length); NAMES.forEach((n, i) => out.set(rowOf(birdOf(n)), i * WIDE * 4)); return out }

/** Points of the one shape: two shares along the part, and which part it is (with the side: below 0 is left). */
function shape(): { points: Float32Array; index: number[] } {
  const points: number[] = [], index: number[] = []
  const sheet = (part: number, side: number, nu: number, nv: number, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => {
    const from = points.length / 4
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) points.push(u0 + ((u1 - u0) * i) / nu, v0 + ((v1 - v0) * j) / nv, part, side)
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = from + i * (nv + 1) + j, b = a + nv + 1; index.push(a, b, a + 1, a + 1, b, b + 1) }
  }
  sheet(PART.shade, 1, 1, 1, -1, 1, -1, 1)
  sheet(PART.body, 1, 11, 12); sheet(PART.neck, 1, 9, 8); sheet(PART.head, 1, 6, 8); sheet(PART.beak, 1, 4, 6)
  for (const s of [-1, 1]) { sheet(PART.wing, s, 12, 4); sheet(PART.leg, s, 5, 5); sheet(PART.eye, s, 3, 5); for (let t = 0; t < 4; t++) sheet(PART.toe, s, 1, 1, t, t + 0.999, 0, 1) }
  sheet(PART.tail, 1, 8, 5, -1, 1); sheet(PART.comb, 1, 9, 1); sheet(PART.flap, 1, 3, 3)
  return { points: new Float32Array(points), index }
}

const VERTEX_HEAD = /* glsl */`
attribute vec4 point, place, way, wing, act, spot, more;
uniform highp sampler2D uKinds;
varying vec2 vUv2; varying vec3 vOwn; varying float vShown, vTone, vOpen; flat varying ivec2 vIs;
vec4 kBody, kLeg, kNeck, kHead, kWing, kTail, kComb, kMore, kLast; float gOpen, gTilt, gPeck, gYaw, gLegs, gSwims; vec3 gMid, gOut, gP0, gP1, gP2, gP3, gFace;
vec4 kind(int i) { return texelFetch(uKinds, ivec2(i, int(place.w + .5)), 0); }
/* 0 at the tail .. 1 at the breast: thickest a little before the middle */
float girth(float u) { return pow(max(sin(3.14159 * pow(clamp(u, 0., 1.), 1.36)), 0.), .7); }
vec3 tilt(vec3 p, float t) { float c = cos(t), s = sin(t); return vec3(p.x, p.y * c + p.z * s, p.z * c - p.y * s); }
vec3 turned(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
vec3 line3(float t) { float a = 1. - t; return a * a * a * gP0 + 3. * a * a * t * gP1 + 3. * a * t * t * gP2 + t * t * t * gP3; }
/* all that does not depend on the part: where the middle of the body, the neck and the head are */
void pose() {
  kBody = kind(0); kLeg = kind(1); kNeck = kind(2); kHead = kind(3); kWing = kind(4); kTail = kind(5); kComb = kind(6); kMore = kind(7); kLast = kind(8);
  gOpen = smoothstep(0., 1., wing.x); gYaw = act.x * (1. - gOpen); gPeck = act.y * (1. - gOpen); gLegs = more.x; gSwims = more.z;
  gTilt = mix(kBody.w - gPeck * kLast.x, way.w, gOpen); gTilt = mix(gTilt, .08 - gPeck * .5, gSwims);
  // while it flies it is held by its wings, and the body goes up and down a little against them
  gMid = vec3(0., mix(kLeg.x + kBody.z * .8, kBody.z * .34, gSwims) - gOpen * wing.z * sin(wing.y) * kWing.x * .09, 0.);
  gP0 = gMid + tilt(vec3(0., kBody.z * .22, kBody.x * .3), gTilt);
  float up = kNeck.w + act.w * .12; vec3 stand = gP0 + vec3(0., sin(up), cos(up)) * kNeck.x, stretch = gP0 + vec3(0., .12, 1.) * kNeck.x * .92, tuck = gP0 + vec3(0., .2, .4) * kNeck.x;
  // the beak just touches the ground, as far in front as the neck reaches
  float low = kHead.x * .75 + kHead.z * .62, drop = min(max(gP0.y - low, 0.), kNeck.x * .97); vec3 down = vec3(0., gP0.y - drop, gP0.z + max(sqrt(max(kNeck.x * kNeck.x * .96 - drop * drop, 0.)), kHead.x * .6));
  gP3 = mix(mix(stand, down, gPeck), mix(stretch, tuck, kMore.z), gOpen); gP3 = gP0 + turned(gP3 - gP0, gYaw * .3);
  gFace = normalize(mix(vec3(0., -.1, 1.), vec3(0., -1.1, .62), gPeck)); gFace = turned(gFace, gYaw);
  float s = kNeck.z, tucked = gOpen * kMore.z;
  gP1 = gP0 + kNeck.x * mix(vec3(0., .2 + .1 * s, .22 + .42 * s), vec3(0., -.5, .55), tucked); gP2 = gP3 - kNeck.x * mix(vec3(0., .34, .05 + .34 * s), vec3(0., .5, .12), tucked) * (1. - .75 * gOpen * (1. - tucked));
}
/* A point of the wing, from the shoulder (0) to the tip (1), and from its front edge (0) to its rear edge (1). */
vec3 wingAt(float s, float c, float side) {
  float one = min(s, .42) / .42, two = max(s - .42, 0.) / .58, half_ = kWing.x, deep = kWing.y;
  float a = .07 + wing.z * sin(wing.y), b = a + wing.z * .85 * sin(wing.y - .95) - .05, still = 1. - smoothstep(.0, .3, wing.z); a += .16 * kWing.w * still; b -= .22 * kWing.w * still; b += .3 * kComb.z * two * two * still;
  vec3 at = vec3(cos(a) * .42 * one + cos(b) * .58 * two, sin(a) * .42 * one + sin(b) * .58 * two, 0.) * half_;
  // on the way up the hand is drawn in a little
  float in_ = max(cos(wing.y), 0.) * smoothstep(.1, .6, wing.z); at.x *= 1. - .12 * in_ * two;
  float lead = kWing.w * half_ * (.2 * smoothstep(0., 1., one) - .62 * pow(two, 1.35)) - in_ * two * deep * .25, long_ = deep * mix(1., .93, one) * mix(1. - .12 * two * two, 1. - .86 * pow(two, 1.15), kWing.z) * sqrt(max(1. - pow(two, mix(5., 9., kWing.z)) * mix(.97, .62, kComb.z), 0.));
  at.z = lead + deep * .34 - long_ * c; at.y += sin(3.14159 * min(c * 1.2, 1.)) * deep * .07 - c * wing.z * cos(wing.y) * deep * .22;
  vec3 open = gMid + tilt(vec3((at.x + kBody.y * .55) * side, at.y + kBody.z * .5, at.z + kBody.x * .16), gTilt);
  // folded: a shell on the flank, with the tips over the tail
  float u = mix(.87, -kLast.y, s), low = mix(1.85, .42, pow(s, 1.7)) * smoothstep(-.12, .16, s), ang = mix(low, .1 + .1 * s, c), r = max(girth(max(u, 0.)) * 1.07, .34 * (1. - .55 * smoothstep(.1, -kLast.y, u))) + .03;
  vec3 shut = gMid + tilt(vec3(sin(ang) * kBody.y * r * side, cos(ang) * kBody.z * r + kBody.z * .1 * smoothstep(.3, -.2, u), (u - .5) * kBody.x), gTilt);
  gOut = mix(tilt(vec3(sin(ang) * side, cos(ang), 0.), gTilt), vec3(0., 1., 0.), gOpen);
  return mix(shut, open, gOpen);
}
vec3 legAt(float side, float v, out float thick) {
  float ph = act.z + (side > 0. ? 3.14159 : 0.), goes = act.w * cos(ph) * kLeg.x * .52, lift = act.w * max(-sin(ph), 0.) * kLeg.x * .3; bool trails = mod(kMore.y, 2.) > .5;
  vec3 hip = gMid + tilt(vec3(kLeg.z * side, -kBody.z * .5, -kBody.x * .06), gTilt), foot = vec3(kLeg.z * side, lift, goes - kBody.x * .03), heel = mix(hip, foot, .46) + vec3(0., 0., -kLeg.x * .2 - lift * .5);
  // in the air: behind the tail, or drawn up into the feathers
  vec3 back = trails ? hip + vec3(-kLeg.z * side * .5, kBody.z * .15, -kLeg.x * 1.25 - kBody.x * .25) : hip + vec3(0., kBody.z * .1, -kBody.x * .1); vec3 fly = hip + (heel - hip) * vec3(1., .9, 1.) + vec3(0., 0., .1) * kLeg.x, dangle = foot + vec3(0., kLeg.x * .12, kLeg.x * .2);
  foot = mix(back, mix(foot, dangle, gOpen), gLegs); heel = mix(mix(hip, back, .5), mix(heel, fly, gOpen), gLegs);
  thick = mix(kBody.y * .36, kLeg.y, smoothstep(0., .4, v)) * (trails ? 1. : max(gLegs, .02)); if (v > .85) thick *= .9;
  return v < .4 ? mix(hip, heel, v / .4) : mix(heel, foot, (v - .4) / .6);
}
vec3 shapeAt(float u, float v, int part, float side) {
  gOut = vec3(0., 1., 0.); float a = v * 6.28318, ca = cos(a), sa = sin(a);
  if (part == ${PART.body}) { float r = girth(u); gOut = tilt(vec3(sa, ca, (u - .55) * 1.3), gTilt); return gMid + tilt(vec3(sa * kBody.y * r, ca * kBody.z * r * (ca < 0. ? 1.06 : .96), (u - .5) * kBody.x), gTilt); }
  if (part == ${PART.neck}) {
    vec3 at = line3(u), to = normalize(line3(min(u + .02, 1.)) - line3(max(u - .02, 0.)) + vec3(0., 1e-6, 1e-6)), x = turned(vec3(1., 0., 0.), gYaw * .3), y = cross(to, x);
    float r = mix(min(kBody.y, kBody.z) * .8, kNeck.y, smoothstep(-.1, .62, u)); r = mix(r, min(r, kHead.x * .8), smoothstep(.7, 1., u)); gOut = x * sa + y * ca; return at + gOut * r; }
  vec3 right = normalize(vec3(gFace.z, 0., -gFace.x)), top = cross(gFace, right), mid = gP3 + gFace * kHead.x * .35;
  if (part == ${PART.head}) { float e = u * 3.14159; gOut = (right * sa + top * ca) * sin(e) + gFace * cos(e); return mid + (right * sa * .92 + top * ca) * sin(e) * kHead.x + gFace * cos(e) * kHead.x * kHead.y; }
  if (part == ${PART.beak}) { float w = kHead.w * (1. - pow(u, kMore.x < 0. ? 5. : 1.7) * .93); gOut = right * sa + top * ca; return mid + gFace * (kHead.x * kHead.y * .82 + kHead.z * 1.1 * u) - top * (kMore.x * kHead.z * .5 * u * u + kHead.x * .12) + (right * sa * (kMore.x < 0. ? 1.5 : .8) + top * ca * (kMore.x < 0. ? .6 : 1.15)) * w; }
  if (part == ${PART.eye}) { float e = u * 1.5708; vec3 out_ = right * side; gOut = out_ * cos(e) + (gFace * sa + top * ca) * sin(e); return mid + out_ * kHead.x * .76 + (gFace * .42 + top * .2) * kHead.x + gOut * kHead.x * .21; }
  if (part == ${PART.wing}) return wingAt(u, v, side);
  if (part == ${PART.tail}) {
    float wide = mix(.42, 1., max(more.y, gOpen * .75)), au = abs(u), long_ = kTail.x * (1. + kTail.z * (kTail.z > 0. ? au * sqrt(au) - .55 : au * au - .2)) * (1. - pow(au, 6.) * .18), rises = kTail.w * (1. - .7 * gOpen), out_ = long_ * v;
    vec3 p = vec3(u * (kBody.y * .3 + kTail.y * wide * pow(v, .75)), 0., 0.); p.y = sin(rises) * out_ - max(rises, 0.) * out_ * v * .55 - au * kLast.z * mix(.35, .1, gOpen) * kTail.y * (.3 + v); p.z = -cos(rises) * out_; gOut = vec3(u * kLast.z, 1., 0.);
    vec3 root = gMid + tilt(vec3(0., kBody.z * .1, -kBody.x * .36), gTilt);
    // a train lies on the back and comes down to the ground behind the bird
    if (kMore.w > .5) { float stands = 1. - gOpen; root = gMid + tilt(vec3(0., kBody.z * .55, -kBody.x * .1), gTilt); p.y = mix(p.y - v * v * .12, mix(0., -(root.y - .05), smoothstep(.0, .75, v)) + (1. - au * au) * .05 * sin(3.14159 * min(v * 1.3, 1.)), stands); return root + p; }
    return root + tilt(p, gTilt * .55); }
  if (part == ${PART.leg}) { float r; vec3 at = legAt(side, u, r); gOut = vec3(sa, 0., ca); return at + vec3(sa * r, 0., ca * r); }
  if (part == ${PART.toe}) { float r, t = floor(u), along = v * kLeg.w * (t > 2.5 ? .7 : 1.), dir = t > 2.5 ? 3.14159 : (t - 1.) * .62, w = (fract(u) * 1.002 - .5) * (kMore.y > 1.5 && t < 2.5 ? mix(.02, .62, v) * kLeg.w : kLeg.y * mix(2., 1., v)); vec3 at = legAt(side, 1., r), fw = vec3(sin(dir), 0., cos(dir)); at.y += .007 + r * .4 * (1. - v); at += (fw * along + vec3(fw.z, 0., -fw.x) * w) * max(gLegs, .02); at.y -= gOpen * along * .5; return at; }
  if (part == ${PART.comb}) {
    float h = kComb.x;
    if (h < 0.) return mid + top * kHead.x * (.85 - h * v) + gFace * kHead.x * ((u - .5) * (.12 + 2.1 * v * v) - .25 * v);
    gOut = right; return mid + gFace * kHead.x * kHead.y * mix(-.85, 1.02, u) + top * kHead.x * (.55 + v * h * (.35 + .65 * sin(3.14159 * min(u * 1.02, 1.))) * (.72 + .28 * abs(cos(u * 14.)))) + right * 0.; }
  // the flaps under the beak
  gOut = right * (u - .5) + gFace * .2; return mid + gFace * kHead.x * (.9 + .22 * sin(a)) + right * (u - .5) * kHead.x * .7 * (.4 + .6 * sin(3.14159 * v)) - top * kHead.x * (.3 + kComb.y * v);
}
vec3 gAt, gNormal;
void bird() {
  int part = int(point.z + .5); pose(); vIs = ivec2(part, int(place.w + .5)); vUv2 = point.xy; vTone = more.w; vOpen = gOpen; vShown = wing.w; float size = spot.w;
  if (part == ${PART.shade}) {
    // the soft dark place under a bird. It gets wider and lighter as the bird goes up
    float up = max(spot.z, 0.); vec2 o = point.xy * vec2(kBody.y * 1.9, kBody.x * .85) * (1. + up * .4) * size; vec2 w = vec2(way.x * o.y - way.y * o.x, way.y * o.y + way.x * o.x); vShown *= .42 * smoothstep(3., 0., up) * (1. - gSwims);
    gAt = vec3(place.x + w.x, place.y - up + dot(spot.xy, w) + .003 + .0005 * distance(cameraPosition, place.xyz), place.z + w.y); gNormal = vec3(0., 1., 0.); vOwn = vec3(0.); return; }
  bool flat_ = part >= ${PART.toe}, none = (part == ${PART.comb} && kComb.x == 0.) || (part == ${PART.flap} && kComb.y == 0.) || (gSwims > .5 && gLegs < .5 && (part == ${PART.leg} || part == ${PART.toe}));
  if (none || vShown < .004) { gAt = place.xyz; gNormal = vec3(0., 1., 0.); vOwn = vec3(0.); return; }
  float e = .012; vec3 p = shapeAt(point.x, point.y, part, point.w), out_ = gOut, n = out_;
  if (!flat_) { vec3 a = shapeAt(point.x + (point.x > .5 ? -e : e), point.y, part, point.w) - p, b = shapeAt(point.x, point.y + e, part, point.w) - p; vec3 c = cross(a, b); float l = length(c); if (l > 1e-11) { n = c / l; if (dot(n, out_) < 0.) n = -n; } }
  vOwn = vec3(p.xy, p.z); vOwn.y = dot(tilt(p - gMid, -gTilt), vec3(0., 1. / kBody.z, 0.));
  // lean into the turn, then turn to where it flies
  float c = cos(way.z), s = sin(way.z); vec3 pivot = vec3(0., gMid.y, 0.); p -= pivot; p.xy = vec2(p.x * c + p.y * s, p.y * c - p.x * s); p += pivot; n.xy = vec2(n.x * c + n.y * s, n.y * c - n.x * s);
  // never smaller than an eye would still know as a bird: far away in the air they are drawn a little larger than they are
  size *= mix(1., max(1., distance(cameraPosition, place.xyz) * .0046 / kWing.x), gOpen);
  gAt = place.xyz + vec3(-way.y * p.x + way.x * p.z, p.y, way.x * p.x + way.y * p.z) * size; gNormal = normalize(vec3(-way.y * n.x + way.x * n.z, n.y, way.x * n.x + way.y * n.z));
}
#include <common>`

const FRAGMENT_HEAD = /* glsl */`
uniform highp sampler2D uKinds; uniform vec3 uHaze; uniform float uHazeFrom, uHazeTo, uNight;
varying vec2 vUv2; varying vec3 vOwn; varying float vShown, vTone, vOpen; flat varying ivec2 vIs;
vec3 of(int i) { return texelFetch(uKinds, ivec2(i + 9, vIs.y), 0).rgb; }
float cells(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
/* The colour of the feathers. under: one looks at a wing or the tail from below. */
vec3 feathers(bool under, float marks, float fingers, out float see) {
  int part = vIs.x; float u = vUv2.x, v = vUv2.y, h = vOwn.y; int m = int(marks + .5); see = 1.;
  if (part == ${PART.body}) {
    vec3 c = mix(of(1), of(0), smoothstep(-.42, .3, h)); c = mix(c, of(2), smoothstep(.8, .97, u) * (m == ${MARKS.magpie} ? 1. : .8));
    if (m == ${MARKS.magpie}) c = mix(c, of(2), smoothstep(.72, .8, u)); if (m == ${MARKS.dots}) { vec2 g = vec2(u * 17., abs(v - .5) * 22.); g.x += .5 * mod(floor(g.y), 2.); c = mix(c, vec3(.75), smoothstep(.32, .2, length(fract(g) - .5))); }
    if (m == ${MARKS.hen} || m == ${MARKS.goose} || m == ${MARKS.duck} || m == ${MARKS.kea}) { vec2 g = vec2(u * 15., v * 18.); g.y += .5 * mod(floor(g.x), 2.); float r = length((fract(g) - vec2(.75, .5)) * vec2(1., .9)); c *= mix(1., m == ${MARKS.hen} ? .62 : .78, smoothstep(.42, .62, r)); }
    if (m == ${MARKS.sparrow}) c *= 1. - .5 * step(.55, fract(v * 9.)) * smoothstep(.1, .5, h);
    return c; }
  if (part == ${PART.neck}) { vec3 c = mix(of(2), of(3), smoothstep(.55, .95, u)); if (m == ${MARKS.pigeon}) c = mix(c, mix(vec3(.03, .2, .11), vec3(.22, .07, .2), .5 + .5 * sin(u * 8. + v * 6.)), .5 * smoothstep(1., .4, u)); if (m == ${MARKS.sparrow} && v > .3 && v < .7) c = mix(c, vec3(.02), smoothstep(.4, .7, u) * .9); if (m == ${MARKS.rooster} || m == ${MARKS.hen}) c *= .78 + .3 * step(.5, fract(v * 13. + u)); return c; }
  if (part == ${PART.head}) { float front = 1. - u; vec3 c = mix(of(3), of(4), smoothstep(.56, .74, front) * smoothstep(.86, .6, abs(v - .5) * 2. * step(.0, 1.))); if (m == ${MARKS.myna}) c = mix(of(3), of(4), smoothstep(.16, .1, length(vec2((front - .62) * 1.4, abs(abs(v - .5) - .27))))); if (m == ${MARKS.sparrow}) c = abs(v - .5) > .32 ? of(3) : abs(v - .5) < .1 ? vec3(.02) : of(4); if (m == ${MARKS.peacock}) c = mix(of(3), of(4), smoothstep(.12, .06, abs(abs(abs(v - .5) - .27) - .06)) * step(.45, front) * step(front, .8)); if (m == ${MARKS.goose} && of(3).r < .02) c = mix(of(3), of(4), smoothstep(.17, .12, length(vec2((front - .4) * 1.1, abs(abs(v - .5) - .16))))); return c; }
  if (part == ${PART.beak}) { vec3 c = of(5); if (m == ${MARKS.duck} && u > .82) c = vec3(.75, .55, .1); return c * (.88 + .24 * step(abs(v - .5), .25)); }
  if (part == ${PART.eye}) return u > .62 ? of(14) * 1.4 + .015 : vec3(.006);
  if (part == ${PART.wing}) {
    // small feathers in front, long ones behind and at the hand. Between the long ones one sees fine lines
    float hand = smoothstep(.4, .52, u), edge = mix(.56, .34, hand), rib = u < .44 ? fract(u * 22.) : fract(v * 5.5 + u * 5.), longs = mix(smoothstep(.56, .7, u + v * .1), smoothstep(edge - .05, edge + .03, v), step(.3, vOpen)), tip = smoothstep(.8, .9, u + (v - .5) * .08) * (1. - step(u, .5)); under = under && vOpen > .35; vec3 c = under ? mix(of(10), of(11), longs) : mix(of(7), of(8), longs);
    if (fingers > .0 && u > .74) { float gap = abs(fract(v * 5.5) - .5) * 2.; float slit = smoothstep(.76, .9, u) * fingers; see = gap > 1.02 - slit * .62 || u > 1. - .1 * fingers * (gap * gap + abs(v - .32)) ? 0. : 1.; }
    if (m == ${MARKS.gull}) { c = mix(c, of(9), smoothstep(.8, .86, u + v * .06)); if (!under) c = mix(c, vec3(.85), smoothstep(.06, .03, abs(u - .965)) * step(.3, v) * .9 + smoothstep(.9, .95, v) * step(u, .72)); } else c = mix(c, of(9), tip);
    if (m == ${MARKS.kite} && under) c = mix(c, vec3(.36, .29, .22), smoothstep(.12, .05, abs(u - .6)) * longs * .8); if (m == ${MARKS.myna}) c = mix(c, vec3(.82), smoothstep(.1, .07, abs(u - .56)) * longs); if (m == ${MARKS.magpie} && u > .5 && !under) c = mix(c, vec3(.85), smoothstep(.0, .1, v - .15) * step(v, .8) * step(u, .93) * step(.25, fract(v * 5.5)));
    if (m == ${MARKS.magpie} && v < .22 && u < .4) c = vec3(.83); if (m == ${MARKS.pigeon} && !under) { float bar = u < .52 ? max(smoothstep(.055, .035, abs(v - .8)), smoothstep(.05, .03, abs(v - .56))) : 0.; c = mix(c, of(9) * .35, bar); }
    if (m == ${MARKS.duck} && !under) { float mirror = step(.62, v) * step(.12, u) * step(u, .42); c = mix(c, abs(v - .8) < .13 ? vec3(.02, .13, .2) : vec3(.8), mirror); } if (m == ${MARKS.sparrow} && !under) { c = mix(c, vec3(.75), smoothstep(.05, .03, abs(v - .38)) * step(u, .5)); c *= 1. - .45 * step(.6, fract(u * 11.)); } if (m == ${MARKS.dots}) { vec2 g = vec2(u * 16., v * 9.); g.x += .5 * mod(floor(g.y), 2.); c = mix(c, vec3(.72), smoothstep(.33, .2, length(fract(g) - .5))); }
    if (m == ${MARKS.peacock} && !under) c *= .72 + .5 * step(.5, fract(u * 26. + sin(v * 21.) * .9)); if (m == ${MARKS.kea} || m == ${MARKS.hen} || m == ${MARKS.goose}) { vec2 g = vec2(u * 15., v * 7.); g.x += .5 * mod(floor(g.y), 2.); c *= mix(1., m == ${MARKS.goose} ? 1.35 : .62, smoothstep(.36, .5, length(fract(g) - vec2(.5, .2)) * .8) * .8 * (1. - longs * .6)); }
    return c * mix(1., .86 + .2 * rib, longs * .8); }
  if (part == ${PART.tail}) {
    vec3 c = under ? mix(of(12), of(11), .5) : of(12); float rib = fract((u * .5 + .5) * 9.); see = 1.;
    if (m == ${MARKS.peacock}) {
      // rows of eyes, bronze around blue, on loose green feathers
      vec2 g = vec2((u * .5 + .5) * 11., v * 13.); g.x += .5 * mod(floor(g.y), 2.); vec2 q = fract(g) - .5; float r = length(q * vec2(1., .85)), eyes = smoothstep(.12, .3, v); c = mix(c * (.65 + .5 * fract(g.x * 4. + v * 9.)), mix(vec3(.3, .16, .035), mix(vec3(.02, .22, .24), vec3(.012, .02, .12), smoothstep(.17, .13, r)), smoothstep(.3, .26, r)), smoothstep(.42, .38, r) * eyes); see = v > .955 ? step(r, .42) : 1.; if (under) c = vec3(.18, .13, .07) * (.7 + .4 * rib); return c; }
    if (m == ${MARKS.myna}) c = mix(c, vec3(.82), smoothstep(.8, .88, v)); if (m == ${MARKS.pigeon}) c = mix(c, vec3(.03), smoothstep(.8, .86, v) * .8); if (m == ${MARKS.goose}) c = mix(c, vec3(.8), smoothstep(.84, .9, v) + step(v, .3) * .8); if (m == ${MARKS.kite}) c *= .86 + .22 * step(.5, fract(v * 9.)); if (m == ${MARKS.kea}) c = mix(c, vec3(.02), smoothstep(.84, .9, v)); if (m == ${MARKS.dots}) { vec2 g = vec2(u * 7., v * 6.); c = mix(c, vec3(.72), smoothstep(.33, .2, length(fract(g) - .5))); }
    return c * (.86 + .2 * rib); }
  if (part == ${PART.leg}) return u < .3 ? of(1) * .92 : of(6);
  if (part == ${PART.toe}) return of(6) * .85;
  return of(13) * (part == ${PART.comb} ? .8 + .3 * v : 1.);
}
#include <common>`

export interface Flight {
  mesh: Mesh
  /** x, y, z of the feet, and the number of the kind. */
  place: Float32Array
  /** Where it looks (x, z), how it leans to the side and up. */
  way: Float32Array
  /** 0 folded .. 1 spread, turn and strength of the strokes, how much of it is there. */
  wing: Float32Array
  /** Head to the side, head down to the ground, turn of the steps, how long they are. */
  act: Float32Array
  /** Slope of the ground to the east and to the south, metres over the ground, size. */
  spot: Float32Array
  /** 1 legs down .. 0 drawn in, spread of the tail, 1 swims, how light its colour is. */
  more: Float32Array
  /** So many of them are drawn. */
  show: (count: number) => void
  dispose: () => void
}
export function makeBirds(most: number, look: Look): Flight {
  const s = shape(), g = new InstancedBufferGeometry(), at = new Float32Array((s.points.length / 4) * 3); const none = new BufferAttribute(at, 3); g.setAttribute('position', none); g.setAttribute('normal', none); /* both come from the shader, but without a normal three.js would light flat faces */ g.setAttribute('point', new BufferAttribute(s.points, 4)); g.setIndex(s.index)
  const names = ['place', 'way', 'wing', 'act', 'spot', 'more'] as const, all = names.map((n) => { const a = new InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute(n, a); return a })
  const kinds = new DataTexture(kindsTable(), WIDE, NAMES.length, RGBAFormat, FloatType); kinds.magFilter = kinds.minFilter = NearestFilter; kinds.wrapS = kinds.wrapT = ClampToEdgeWrapping; kinds.needsUpdate = true
  const material = new MeshLambertMaterial({ transparent: true, side: DoubleSide, forceSinglePass: true, fog: false })
  material.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, { uKinds: { value: kinds }, uHaze: look.haze, uHazeFrom: look.hazeFrom, uHazeTo: look.hazeTo, uNight: look.night })
    p.vertexShader = p.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <beginnormal_vertex>', 'bird(); vec3 objectNormal = gNormal;').replace('#include <begin_vertex>', 'vec3 transformed = gAt;')
    p.fragmentShader = p.fragmentShader.replace('#include <common>', FRAGMENT_HEAD)
      .replace('#include <color_fragment>', /* glsl */`
        bool sheet = vIs.x == ${PART.wing} || vIs.x == ${PART.tail}, under = sheet && dot(vNormal, vViewPosition) < 0.; float see = 1., away = length(vViewPosition);
        if (vIs.x == ${PART.shade}) { float r = length(vUv2); diffuseColor = vec4(vec3(.012, .013, .016), vShown * smoothstep(1., .1, r)); if (diffuseColor.a < .01) discard; }
        else { vec4 k6 = texelFetch(uKinds, ivec2(6, vIs.y), 0); diffuseColor.rgb = feathers(under, k6.w, k6.z, see) * vTone; if (see < .5) discard; diffuseColor.a = vShown * smoothstep(${SEEN.toFixed(1)}, ${(SEEN * 0.7).toFixed(1)}, away); if (diffuseColor.a < .004) discard; }`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal) * (under ? -1. : 1.); vec3 nonPerturbedNormal = normal;')
      // the sun shines a little through the long feathers
      .replace('#include <opaque_fragment>', /* glsl */`
        #if NUM_DIR_LIGHTS > 0
          if (sheet) outgoingLight += diffuseColor.rgb * directionalLights[0].color * max(dot(-normal, directionalLights[0].direction), 0.) * .12;
        #endif
        #include <opaque_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - .25 * uNight), uHaze, .9 * smoothstep(uHazeFrom, uHazeTo, away));`)
  }
  const mesh = new Mesh(g, material); mesh.frustumCulled = false; mesh.visible = false; mesh.receiveShadow = true; mesh.renderOrder = 920; mesh.name = 'birds'
  const [place, way, wing, act, spot, more] = all.map((a) => a.array as Float32Array) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array]
  return { mesh, place, way, wing, act, spot, more,
    show: (count) => { g.instanceCount = count; mesh.visible = count > 0; if (count) for (const a of all) { a.clearUpdateRanges(); a.addUpdateRange(0, count * 4); a.needsUpdate = true } },
    dispose: () => { g.dispose(); material.dispose(); kinds.dispose() } }
}

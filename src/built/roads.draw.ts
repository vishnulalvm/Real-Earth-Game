/** Draws roads. They are laid over the ground as thin see-through bands whose edges wear out; larger ones come later in the mesh and so lie on top. */
import { DoubleSide, MeshLambertMaterial } from 'three'
import type { Drawn, Look } from '../world/parts'
import { REGIONS } from './regions'
import { UNDER } from './lay'
import { STEP, THIN, WIDE, type RoadData } from './roads.build'
import { blockOf, colours, dress, shapeOf, type Fields, type Words } from './shade'

const FIELDS: Fields = [['position', 'shorts', 0, 3], ['aRoad', 'shorts', 3, 3], ['normal', 'bytes', 0, 3], ['aDown', 'bytes', 3, 1], ['aKind', 'bytes', 4, 4]]
const WORDS: Words = {
  head: /* glsl */ `attribute vec3 aRoad; attribute float aDown; attribute vec4 aKind; varying vec3 vRoad; varying vec3 vDown; flat varying vec4 vKind; varying vec2 vAt;`,
  place: /* glsl */ `
float kind_ = mod(floor(aKind.x + .5), 16.), rank = kind_ > 7.5 ? 1. : 7. - kind_; if (aKind.z < .5) transformed.y += rank * .2;
vRoad = vec3(aRoad.x / ${STEP.across}., aRoad.y / ${STEP.along}., aRoad.z / ${STEP.across}.); vDown = vec3(aDown / 100., aKind.y / ${STEP.inn}., aKind.w / 100.); vKind = vec4(kind_, floor(aKind.x / 16. + .01), floor(aKind.z + .5), 0.); vAt = (modelMatrix * vec4(position, 1.)).xz;`,
  // Nearer to the eye by a small share of the distance: nothing changes on the screen, but the ground far away never flickers through.
  after: /* glsl */ `mvPosition.xyz *= 1. - min(.0008 + rank * .00016, .0004 + length(mvPosition.xyz) * .00004); gl_Position = projectionMatrix * mvPosition;`,
  inside: /* glsl */ `
varying vec3 vRoad; varying vec3 vDown; flat varying vec4 vKind; varying vec2 vAt; uniform vec3 uEarth; uniform vec4 uWays; float gPool = 0., gSteel = 0.;
float in1(float x, float half_, float w) { return clamp((half_ - abs(x)) / max(w, 1e-4) + .5, 0., 1.); }
vec4 road() {
  float x = vRoad.x, y = vRoad.y, half_ = vRoad.z, kind = vKind.x, of = vKind.z; vec2 m = vec2(x, y), w = max(fwidth(m), vec2(1e-4)); w.y = min(w.y, 4.); float far = max(w.x, w.y), near = 1. - smoothstep(.02, .14, far), mid_ = 1. - smoothstep(.12, .7, far);
  float big = soft(m * vec2(.35, .16) + kind * 7.), some = soft(m * vec2(1.3, .9) + 5.), fine = mix(.5, dice(floor(m * 55.)), near), grit = mix(.5, soft(m * 21.), mid_);
  vec3 dust = uEarth * (.75 + .35 * some + .25 * (grit - .5));
  if (of > 4.5) return vec4(mix(vec3(.02), vec3(.62, .42, .03), mix(.5, smoothstep(-.1, .1, sin(y * 6.2832 / 1.5)), 1. - smoothstep(.3, 1.2, w.y))) * (.75 + .3 * some), 1.);
  if (of > 3.5) { gSteel = 1.; return vec4(mix(vec3(.13, .085, .06), vec3(.42, .42, .43), smoothstep(.12, .19, x)), 1.); }
  if (of > 2.5) {
    /* posts and bars; between them one looks through */
    float post = in1(fract(y / 2.) - .5, .045, w.y / 2.), bar = max(in1(x - .5, .035, w.x), max(in1(x - .25, .035, w.x), in1(x - .08, .09, w.x))), a = max(post, bar); a = mix(a, .5, smoothstep(.05, .25, far));
    if (a < .35) discard; return vec4(vec3(.40, .385, .35) * (.8 + .3 * some), 1.);
  }
  if (of > 1.5) return vec4(vec3(.34, .325, .30) * (.72 + .4 * soft(vec2(y * .7, vDown.x * 2.))) * mix(1., .7, smoothstep(.1, .7, vDown.x)), 1.);
  /* inside of a road that leads this one, only that one is seen; no side hangs down in it */
  if (vDown.y > (of > .5 ? -.15 : ${UNDER.toFixed(2)})) discard;
  float open_ = vDown.z;
  if (of > .5 && !gl_FrontFacing) discard;
  if (of > .5) { float turf = smoothstep(.34, .6, soft(m * vec2(.9, .6) + 3.) * .6 + soft(m * 3.7) * .4); return vec4(mix(dust, vec3(.125, .14, .042), turf * .85) * (.68 + .5 * grit + .3 * (fine - .5)), smoothstep(.08, .3, vDown.x + .1 * (grit - .5)) * (1. - smoothstep(.2, .5, open_))); }
  float edge = half_ + .22 - abs(x), a = 1.; vec3 c;
  /* where streets open into each other there is no edge */
  float mouth = smoothstep(.45, .9, open_), bare = max(mouth, smoothstep(-.9, -.1, vDown.y)); if (kind < 7.5) edge = mix(edge, max(edge, 1.2), bare * step(0., edge));
  if (kind > 7.5) {
    /* a bed of broken stone, and sleepers of concrete across it */
    float stone = mix(.5, dice(floor(m * 17.)), near); c = vec3(.155, .145, .135) * (.55 + .9 * stone) * (.8 + .4 * some); float s = in1(fract(y / .65) - .5, .19, w.y / .65) * in1(x, 1.35, w.x) * (1. - smoothstep(.2, .6, w.y)); c = mix(c, vec3(.34, .33, .31) * (.8 + .3 * grit), s * .85); c = mix(c, vec3(.17, .09, .05), in1(abs(x) - .84, .22, w.x) * .35);
    edge = max(half_, 1.6) + .4 - abs(x); return vec4(c, smoothstep(0., .45, edge - .35 * some));
  }
  bool path = kind > 6.5, track = kind > 5.5 && !path; float s = vKind.y;
  float rough = (soft(m * vec2(2.1, 1.1) + 31.) - .5) * .30 + (grit - .5) * .16;
  if (s < .5) {
    /* tar: grey, not black; paler where wheels run, patched, with small cracks */
    float wheels = path ? 0. : in1(abs(abs(x) - half_ * .5) , half_ * .16, .5), patch_ = step(.86, soft(floor(m * vec2(.55, .22)) * 1.7 + kind)) * mid_, crack = (1. - smoothstep(.0, .022, abs(.6 * soft(m * vec2(2.3, 1.7) + 60.) + .4 * soft(m * vec2(7., 6.) + 9.) - .5))) * near;
    c = vec3(.118, .116, .114) * (.84 + .28 * big) * (.72 + .56 * fine) * (1. + .16 * wheels); c *= 1. - .05 * patch_; c *= 1. - .30 * crack * smoothstep(.55, .8, big);
    c = mix(c, dust, smoothstep(.75, .0, edge + rough * 1.6) * (kind > 2.5 ? .75 : .4) + smoothstep(.55, .95, big) * (kind > 3.5 ? .16 : .05));
  } else if (s < 1.5) { c = vec3(.36, .345, .315) * (.8 + .25 * big) * (.86 + .28 * fine); c *= 1. - .4 * (1. - smoothstep(.0, .03, abs(fract(y / 4.) - .5) * 4. )) * mid_; c = mix(c, dust, smoothstep(.4, 0., edge + rough) * .6); rough *= .5; }
  else if (s < 2.5) {
    c = dust * mix(1., .72 + .5 * fine, .8) * (.86 + .3 * big); float wheel = in1(abs(x) - .75, .32, .25); if (track || (kind > 3.5 && !path)) { c *= 1. + .14 * wheel; float weed = smoothstep(.35, .75, soft(m * vec2(2.6, 1.3))) * (1. - wheel) * (track ? .85 : .35) * smoothstep(half_ * 1.1, .1, abs(x)); c = mix(c, vec3(.075, .095, .030) * (.6 + .8 * grit), weed); if (track) a = 1. - weed * .5; }
    rough *= 2.2;
  } else { vec2 t = m / vec2(.22, .11); t.x += .5 * mod(floor(t.y), 2.); vec2 f = abs(fract(t) - .5); float gap = max(smoothstep(.40, .5, f.x), smoothstep(.36, .5, f.y)); c = vec3(.30, .285, .26) * (.84 + .24 * big) * mix(1., (.8 + .36 * dice(floor(t))) * (1. - .45 * gap), 1. - smoothstep(.02, .08, far)); c = mix(c, dust, smoothstep(.3, 0., edge + rough) * .4); rough *= .4; }
  /* quiet lines in the middle and at the edges of large roads, worn away here and there */
  if (kind < 3.5 && half_ > 2.4 && s < 1.5) {
    float wear = .35 + .5 * smoothstep(.2, .7, some + .3 * grit), dash = in1(fract(y / 9.) - .5, .1667, w.y / 9.), line = in1(x, .06, w.x) * dash; if (kind < 1.5 && half_ > 5.) line = max(line, 0.);
    if (kind < 2.5) line = max(line, in1(abs(x) - half_ + .32, .055, w.x)); if (half_ > 5.4) line = max(line, in1(abs(x) - half_ * .5, .055, w.x) * dash);
    line *= (1. - smoothstep(.18, .42, open_)) * (1. - smoothstep(-3.4, -2.2, vDown.y)); c = mix(c, vec3(.60, .59, .55), line * wear * (1. - .6 * smoothstep(.3, 1.4, w.x)));
  }
  float worn = path ? .5 : s < .5 ? .26 : s < 1.5 ? .12 : s < 2.5 ? .6 : .14; a *= smoothstep(0., max(worn, w.x), edge + rough - .02); if (path && s > 1.5 && s < 2.5) a *= .55 + .4 * big;
  /* rain: darker, and puddles in the low places */
  gPool = uWet * smoothstep(.60 - .12 * uWet, .72, soft(m * vec2(.62, .3) + 90.) * .75 + .25 * some) * smoothstep(.1, .7, edge) * (path ? .5 : 1.); c *= (1. - .45 * uWet) * (1. - .5 * gPool);
  return vec4(c, a);
}`,
  colour: /* glsl */ `
vec4 own = road(); diffuseColor = own; diffuseColor.a *= uBorn;
/* it draws itself outwards, with a soft bright tip */
float tip = 0.; if (uMade < 5e5) { float t = front(vAt); diffuseColor.a *= smoothstep(0., .5, t); tip = (1. - smoothstep(.3, 1., t)) * step(.001, t); }
if (diffuseColor.a < .02) discard;`,
  glow: `totalEmissiveRadiance += vec3(.55, .8, 1.) * tip * .35;`,
  // Cars and ploughs keep tar free: a thin white rest, two dark tracks in each lane, white edges. Small roads have more of it. On paths and earth it stays, but feet and wheels have pressed it.
  snow: /* glsl */ `if (vKind.z < 1.5) {
  float x = vRoad.x, y = vRoad.y, half_ = vRoad.z, kind = vKind.x, s = vKind.y, side_ = half_ - abs(x), lump = soft(vec2(x * 2.6, y * .22) + kind), fine = soft(vec2(x * 7., y * 1.7));
  float lies = snowOn(deep_, 1., .5 + (soft(vec2(x * .12, y * .045) + 3.) - .5) * 1.1 + (lump - .5) * .5, 1.);
  bool rails = kind > 7.5, soft_ = !rails && (kind > 5.5 || s > 1.5 && s < 2.5);
  float lane = half_ > 2.4 ? abs(x) - half_ * .5 : x, track = clamp((.24 - abs(abs(lane) - .76)) / .3 + .5, 0., 1.), much = clamp(deep_ * .035, 0., .2);
  float rest = rails ? .72 - .25 * smoothstep(.5, .3, abs(abs(x) - .8)) : soft_ ? (kind > 6.5 ? .98 - .5 * smoothstep(.66, .82, lump * .5 + fine * .5 - much) : .97 - .55 * track * smoothstep(.75, .35, lump * .6 + fine * .4 + much)) : smoothstep(.62, .98, lump * .55 + fine * .45 + (kind < 2.5 ? .12 : kind < 3.5 ? .2 : .32) + much - .3 * track);
  gWhite = vKind.z > .5 ? lies : lies * mix(1., rest, soft_ ? 1. : smoothstep(.0, .75, side_ + (lump - .5) * .7));
  /* pressed and a little dirty where one walks and drives, clean at the edges */
  tone_ = mix(1., .78 + .12 * lump + .14 * fine - .06 * track, vKind.z > .5 ? 0. : smoothstep(.05, .9, side_ + (lump - .5) * .8)); gPool *= 1. - gWhite;
}`,
  end: /* glsl */ `{ float s = max(gPool, max(uWet * .28 * step(vKind.z, .5), gSteel * .3)); if (s > .01) { vec3 to = normalize(vViewPosition), up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), sun_ = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float f = pow(1. - clamp(abs(dot(to, up)), 0., 1.), 4.); outgoingLight = mix(outgoingLight, uHaze * .9, s * (.08 + .85 * f)) + s * pow(max(dot(reflect(-to, up), sun_), 0.), mix(60., 500., gPool)) * (1. - uNight) * 1.3; } }`,
}

export function drawRoads(data: RoadData, look: Look): Drawn {
  const born = { value: 1 }, r = REGIONS[data.region], material = new MeshLambertMaterial({ transparent: true, side: DoubleSide }); material.forceSinglePass = true
  dress(material, 'roads', look, 'roads', born, { uEarth: { value: colours([r.earth])[0] }, uWays: { value: [0, 0, 0, 0] } }, WORDS)
  const free: (() => void)[] = [() => material.dispose()]
  const blocks = data.parts.map((p) => { if (!p) return null; const shape = shapeOf(p, WIDE, THIN, FIELDS); free.push(() => shape.main.dispose()); return blockOf(p, shape, material, (m) => { m.receiveShadow = true; m.renderOrder = -2 }).block })
  return { blocks, born, plain: null, dispose: () => { for (const f of free) f() } }
}

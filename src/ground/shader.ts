/**
 * The words of the ground for the graphics card. Three thoughts:
 * - All chance comes from the place inside the square (vPart, 0..1), turned and multiplied by whole numbers only. So it repeats exactly at the edges, no seam is seen, and nothing jumps when zero moves.
 * - What is drawn close by (blades, crumbs) only changes the colour AROUND a mean. The mean itself goes over from the drawn colour to the picture with the distance, so nobody sees a line.
 * - The making has programs of its own. All in one was twice as slow, also when nothing was made any more: too much for the fast memory of the graphics card.
 *   For the same reason each point reads one cell of the cover and not four; noise makes the borders between them soft.
 */
import { NONE, SNOW_LIES, SNOW_LOOK } from './snow'

export const VERTEX_HEAD = /* glsl */ `
varying vec2 vPart; varying vec3 vUp, vWorld;
uniform vec2 uFrom; uniform float uMadeHeights, uBase;`

/** Before the normal: how far this point has risen out of the plain, a little too far first. */
export const VERTEX_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
vec3 gWorld = (modelMatrix * vec4(position, 1.)).xyz; float gUp = 1.;
if (uMadeHeights < 5e5) {
  float t = clamp((uMadeHeights - distance(gWorld.xz, uFrom)) / 300., 0., 1.) - 1.;
  gUp = 1. + 2.1 * t * t * t + 1.1 * t * t;
  objectNormal = normalize(mix(vec3(0., 1., 0.), objectNormal, gUp));
}
vPart = uv; vUp = objectNormal;`
export const VERTEX_PLACE = /* glsl */ `
#include <begin_vertex>
transformed.y += (uBase - gWorld.y) * (1. - gUp);
vWorld = vec3(gWorld.x, mix(uBase, gWorld.y, gUp), gWorld.z);`

export const FRAGMENT_HEAD = /* glsl */ `
varying vec2 vPart; varying vec3 vUp, vWorld;
uniform sampler2D uPicture, uCover, uNoise; uniform vec2 uHas, uFrom; uniform vec4 uMany; uniform vec3 uSun, uHaze, uPlain;
uniform float uSide, uTime, uWet, uNight, uHazeFrom, uHazeTo, uMadeGrid, uMadeHeights, uMadePicture, uBase;
uniform vec4 uKindA[14], uKindB[14], uKindC[14];
float gHigh = 0., gPool = 0., gTone = 1., gDrift = 0.; vec4 gBig, gWide;
#ifdef SHARP_GROUND
uniform sampler2D uSharp, uSharpHere; uniform vec2 uSharpAt, uSharpWho, uSharpReach; uniform float uSharpMany, uSharpOn;
/* The live picture from sharp.ts, and in a how much of it counts here. Its colours stay as they are, only a little lighter, for the sun of our sky falls on it once more. */
vec4 sharpAt() {
  vec2 p = uSharpAt + vPart * 4.; float here = texelFetch(uSharpHere, ivec2(mod(floor(p), uSharpMany)), 0).r;
  return vec4(texture2D(uSharp, p / uSharpMany).rgb * 1.25, uSharpOn * here * (1. - smoothstep(uSharpReach.x, uSharpReach.y, distance(vWorld.xz, uSharpWho))));
}
#endif
${SNOW_LIES}
${SNOW_LOOK}
/* turned by whole numbers: still the same at both edges of the square */
vec4 chance(float many, vec2 k) { return texture2D(uNoise, vec2(vPart.x * k.x + vPart.y * k.y, vPart.y * k.x - vPart.x * k.y) * many); }
/* The picture comes already brightened, pale, and with false colours from being packed small. Give it depth, and pull its colours half way to those of real leaves and earth. */
vec3 sunny(vec3 c) {
  float l = dot(c, vec3(.2126, .7152, .0722)), sum = c.r + c.g + c.b + .001, green = (2. * c.g - c.r - c.b) / sum;
  float leaf = smoothstep(-.01, .13, green), pale = smoothstep(.42, .85, l) * smoothstep(.95, .88, c.b / max(c.r, .001));
  vec3 own = mix(vec3(l), c, 1.25), real = l * mix(vec3(1.36, .95, .56), vec3(.93, 1.08, .38), leaf);
  c = mix(max(own, 0.), real, .52 + .2 * leaf); c.b = min(c.b, .74 * max(c.r, c.g)); c = mix(c, l * vec3(1.32, .96, .56), pale);
  return c * .64 * pow(max(l, .004), -.2);
}
float dice(vec2 p) { p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
/* Fields as one sees them from above: long plots in rows, each with a tone of its own and a thin line between. Counted round, so they too meet at the edges. */
float plots(vec2 k) {
  float n = floor(uSide / 92. / length(k) + .5) * 2.; vec2 p = vec2(vPart.x * k.x + vPart.y * k.y, vPart.y * k.x - vPart.x * k.y) * vec2(n, n * 2.) + (gWide.r - .5) * vec2(.18, .36);
  float row = mod(floor(p.y), n * 2.); p.x += dice(vec2(row, 5.)); vec2 id = vec2(mod(floor(p.x), n), row), f = abs(fract(p) - .5), w = fwidth(vPart) * uSide / 40.;
  float line = max(smoothstep(.47 - w.x, .5, f.x), smoothstep(.44 - w.y * 2., .5, f.y));
  return ((dice(id + 3.) - .5) * .3 - line * .06) * (1. - smoothstep(.25, .8, max(w.x, w.y)));
}
int kindAt(ivec2 p) { return min(int(texelFetch(uCover, clamp(p, ivec2(0), textureSize(uCover, 0) - 1), 0).r * 255. + .5), 13); }`

/** The satellite picture has one point for 10 m: soft between four points, and sharpened a little, so that it shows no blobs. Only where it is enlarged: further away one reading is enough, and much cheaper. */
const SOFT_PICTURE = /* glsl */ `
vec3 pictureAt(vec2 uv) {
  vec3 plain = texture2D(uPicture, uv).rgb; vec2 size = vec2(textureSize(uPicture, 0)), p = uv * size - .5; float big = max(length(dFdx(p)), length(dFdy(p)));
  if (big > .9) return plain;
  vec2 i = floor(p), f = p - i, g = 1. - f, w0 = g * g * g / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3, a0 = w0 + w1, a1 = w2 + w3;
  vec2 a = (i - .5 + w1 / a0) / size, b = (i + 1.5 + w3 / a1) / size;
  vec3 soft = (textureLod(uPicture, a, 0.).rgb * a0.x + textureLod(uPicture, vec2(b.x, a.y), 0.).rgb * a1.x) * a0.y
    + (textureLod(uPicture, vec2(a.x, b.y), 0.).rgb * a0.x + textureLod(uPicture, b, 0.).rgb * a1.x) * a1.y;
  return max(mix(mix(soft, plain, .7), plain, smoothstep(.5, .9, big)), 0.);
}`

/** Blades, crumbs, stones, sand and puddles, for what is nearer than 330 m. */
const CLOSE = /* glsl */ `
if (away < 330. && gWhite < .995) {
  vec4 a = uKindA[is], b = uKindB[is], c = uKindC[is];
  /* where the picture is green, more grows; where it is as pale as a desert, the ground is sand */
  float light = dot(seen, vec3(.2126, .7152, .0722)), green = (2. * seen.g - seen.r - seen.b) / (seen.r + seen.g + seen.b + .01);
  float sand = clamp(-min(c.w, 0.) + smoothstep(.36, .47, light) * smoothstep(1.5, 2., seen.r / max(seen.b, .01)), 0., 1.);
  float steep = smoothstep(.83, .69, vUp.y + (gWide.r - .5) * .16) * (1. - sand), bank = smoothstep(.985, .9, vUp.y);
  a.w = clamp(a.w + green * 1.1 - .05 - bank * .18, .04, .95) * (1. - .85 * steep) * (1. - sand);
  b.rgb = mix(mix(b.rgb, vec3(.24, .225, .2), steep), seen, sand * .8); c.y = max(c.y, steep) * (1. - sand);
  /* both take on the hue of the picture, so the ground of a place looks like that place */
  vec3 hue = seen / max(light, .01); float own = .25 + .55 * b.w;
  a.rgb = mix(a.rgb, hue * dot(a.rgb, vec3(.2126, .7152, .0722)), own * .6); b.rgb = mix(b.rgb, hue * dot(b.rgb, vec3(.2126, .7152, .0722)), own * (1. - steep));
  a.rgb = mix(a.rgb, seen * .9, sand);
  float blade = fine.g, crumb = fine.b, crack = few.a * .7 + fine.a * .3;
  float wave = (gWide.r - .5) * 1.3 + (few.r - .5) * 1.1 + (fine.r - .5) * .9 * (1. - smoothstep(6., 40., away)) + (blade - .5) * .28 * c.x, wide = .2 + .4 * smoothstep(8., 90., away), on = smoothstep(-wide, wide, a.w - .5 + wave);
  grain *= 1. + (few.g - .5) * .4 * (1. - sand);
  vec3 top = a.rgb * mix(.7 + .6 * crumb, .5 + 1. * blade, c.x) * mix(vec3(1.), vec3(1.28, 1.06, .72), clamp((few.r - .42) * 1.8 + (blade - .5) * .6, 0., .9));
  vec3 low = b.rgb * mix(.45 + 1.1 * crumb, .35 + 1.3 * crack, c.y) * (1. + (few.r - .5) * .5) * (1. - .16 * smoothstep(-.3, -.02, a.w - .5 + wave) * (1. - sand));
  /* ripples of the wind in sand: a whole number of them in each square */
  float ripple = 6.28318 * dot(vPart, floor(uSide * vec2(2.3, 1.1))) + few.r * 16. + gWide.r * 30., calm = 1. - smoothstep(.6, 2.4, fwidth(ripple));
  ripple = sin(ripple) * calm * sand;
  vec3 drawn = mix(low * (1. + ripple * .1), top, on), mean = mix(b.rgb, a.rgb, a.w);
  float far = smoothstep(45., 230., away + wave * 30.), here = 1. - smoothstep(120., 300., away);
  vec3 goal = mix(mix(mean, seen, max(b.w, sand)), seen, far);
  float drawnHere = here, blue = c.y, most = .62; vec3 tint = drawn / max(mean, .01);
#ifdef SHARP_GROUND
  /* At the feet one point of the sharp picture is as wide as a step. There it only gives the colour, and blades and crumbs are drawn into it. */
  goal = mix(goal, photo.rgb, photo.a * mix(.6, 1., smoothstep(4., 40., away))); grain = mix(grain, 1., photo.a);
  drawnHere *= 1. - photo.a * smoothstep(12., 60., away);
  /* What is drawn gives mostly light and dark, and never more blue than the picture has: brown crumbs on a grey yard were purple. */
  tint = mix(tint, vec3(dot(drawn, vec3(.2126, .7152, .0722)) / max(dot(mean, vec3(.2126, .7152, .0722)), .01)), photo.a * .7); blue *= 1. - photo.a; most = mix(most, goal.b / max(goal.g, .01), photo.a);
#endif
  diffuseColor.rgb = goal * mix(vec3(grain), tint * mix(1., grain, .6), drawnHere);
  /* earth beside green must not turn purple */
  diffuseColor.b = mix(min(diffuseColor.b, most * diffuseColor.g), diffuseColor.b, blue);
  gHigh = mix((mix(crumb * .022 + crack * c.y * .22, .01 + blade * .007 * c.x, on) + ripple * .012) * here, gHigh, gWhite);
  /* water stands only where it is really flat */
  gPool = uWet * smoothstep(.0, .06, (gWide.r - .5) * .55 + (few.r - .5) * .85 - .24 + .1 * uWet) * smoothstep(.9965, .9993, vUp.y) * (1. - .7 * on) * (1. - sand) * (1. - smoothstep(60., 200., away)) * (1. - gWhite);
  gHigh *= 1. - gPool; diffuseColor.rgb *= 1. - .55 * gPool;
}`

/** Where snow lies. Its patches come from the wide noise, which near, middle and far land have in common; close by they only get a finer edge, and tips of grass and stones look out.
 *  Under trees there is less of it. Woods without a cover, far away, are known by their dark colour. Water of far land is only part of the picture: it stays open.
 *  It is decided before the blades and crumbs are drawn, which are left out where all is white. */
const SNOW = (soft: boolean, close: boolean) => /* glsl */ `
if (uSnow < ${NONE}) {
  float lumps = .5 + (gWide.r - .5) * .8 + (gBig.r - .5) * .9 + (gBig.b - .5) * .5, wood = max(what.z, smoothstep(.075, .035, dot(seen, vec3(.2126, .7152, .0722))) * .8), deep = snowDeep(snowHigh(vViewPosition)), closed = clamp(deep * .2, 0., 1.);
  gTone = 1. + (gBig.r - .5) * .09 + (gWide.r - .5) * .08;
  ${close ? `float fade = 1. - smoothstep(60., 200., away); lumps += ((few.r - .5) * .7 + (fine.r - .5) * .3 + (fine.g - .45) * .55) * fade; gTone += (few.r - .5) * .07 * fade; gHigh = (few.r * .1 * (1. - smoothstep(8., 40., away)) + fine.r * .03 * (1. - smoothstep(3., 12., away)) + .012) * fade; /* wide drifts lie under all of it, or their height would jump at the edge of each patch */ gDrift = (gWide.r * 1.1 + few.r * .07 * (1. - smoothstep(8., 40., away))) * fade * clamp(deep * .5 + .5, 0., 1.);` : ''}
  gWhite = ${soft ? '' : 'is == 8 ? 0. : '}snowOn(deep, dot(normalize(vNormal), snowUp()), lumps + wood * .25 * (1. - closed), 1. - wood * (.2 + .55 * smoothstep(.62, .4, gWide.b * .5 + gBig.b * .5)) * (1. - .8 * closed)${close ? ' * (1. - .65 * fade)' : ''});
}`

/** Colour of all land: the picture with grain, and close by what is drawn. */
export const FRAGMENT_COLOUR = (soft: boolean, close: boolean) => /* glsl */ `
float away = length(vViewPosition);
gBig = chance(uMany.x, vec2(1., 0.)); gWide = chance(uMany.y, vec2(2., 1.));
vec2 rim = min(vPart, 1. - vPart) * uSide, stray = (vec2(gWide.r, gBig.r * .5 + gWide.a * .5) - .5) * smoothstep(1., 26., min(rim.x, rim.y));
${close ? 'vec4 few = chance(uMany.z, vec2(1., -2.)), fine = chance(uMany.w, vec2(3., 2.));' : ''}
vec3 seen = uHas.x > .5 ? sunny(${soft ? 'pictureAt(' : 'texture2D(uPicture, '}vPart + stray * 15. / uSide)${soft ? '' : '.rgb'}) : uPlain;
int is = uHas.y > .5 ? kindAt(ivec2(floor(vPart * vec2(textureSize(uCover, 0)) + stray * 1.5${close ? ' + (vec2(few.r, fine.r) - .5) * vec2(1.3, .8) * smoothstep(1., 26., min(rim.x, rim.y))' : ''}))) : 0;
vec4 what = uHas.y > .5 ? uKindC[is] : vec4(0.);
/* from above: strokes like bushes and tufts, fields with a tone of their own, crowns of trees */
float grain = 1. + (gBig.r - .5) * .25 + (gWide.r - .5) * .5 + (gWide.g - .5) * .3 + (gBig.g - .5) * .3;
grain *= mix(1., (.5 + gWide.b) * (1. + (gBig.b - .5) * 1.5), what.z * .8);
if (what.w > 0.) grain *= 1. + what.w * smoothstep(110., 380., away) * smoothstep(.36, .56, gWide.r * .3 + gBig.r * .7) * plots(gBig.r > .5 ? vec2(2., 1.) : vec2(3., -1.));
diffuseColor.rgb = seen * grain;
#ifdef SHARP_GROUND
vec4 photo = sharpAt(); diffuseColor.rgb = mix(diffuseColor.rgb, photo.rgb, photo.a);
#endif
${SNOW(soft, close)}
${close ? CLOSE : ''}
diffuseColor.rgb *= (1. - .42 * uWet) * mix(vec3(1.), vec3(.6, .72, 1.), uNight);
if (uSnow < ${NONE}) { diffuseColor.rgb = mix(snowFaded(diffuseColor.rgb, snowDeep(snowHigh(vViewPosition))), snowWhite(gTone), gWhite); gHigh += gDrift; }`


/** Small bumps in the light, from the difference between neighbouring points on the screen. */
export const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float whole = dot(sx, r1);
vec3 lean = (dFdx(gHigh) * r1 + dFdy(gHigh) * r2) / (abs(whole) < 1e-12 ? 1e-12 : whole);
/* never steeper than a stone: else the rim of each blade becomes a black line */
normal = normalize(normal - lean * min(1., .75 / max(length(lean), 1e-4)));`

/** The making, puddles and haze: on the finished light, before it becomes a colour of the screen. */
export const FRAGMENT_END = (close: boolean, making: boolean) => /* glsl */ `
${close ? `if (gPool > .001) {
  vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), to = normalize(vViewPosition), sunAt = normalize((viewMatrix * vec4(uSun, 0.)).xyz);
  float flatly = pow(1. - clamp(dot(up, to), 0., 1.), 4.);
  outgoingLight = mix(outgoingLight, uHaze * .9, gPool * (.16 + .8 * flatly)) + gPool * pow(max(dot(reflect(-to, up), sunAt), 0.), 500.) * (1. - uNight) * 2.;
}` : ''}
if (gWhite > 0.) {
  outgoingLight = snowLight(outgoingLight, reflectedLight.indirectDiffuse, gWhite);
  ${close ? `/* single flakes that catch the sun, other ones with every step */
  if (away < 18.) { float one = dice(floor(vPart * uSide * 55.)); outgoingLight += reflectedLight.directDiffuse * gWhite * (1. - smoothstep(4., 18., away)) * step(.955, one) * smoothstep(.95, 1., sin(one * 9000. + dot(normalize(vViewPosition), vec3(37., 53., 41.)))) * .7; }` : ''}
}
${making ? 'outgoingLight = making(outgoingLight);' : ''}
outgoingLight = mix(outgoingLight, uHaze, smoothstep(uHazeFrom, uHazeTo, away));
#include <opaque_fragment>`

export const MAKING = /* glsl */ `
/* thin lines, always about one point of the screen wide, that go away before they become a grey area */
vec2 lines(vec2 p, vec2 wide, float thick) { return (1. - smoothstep(vec2(thick - .5), vec2(thick + .8), abs(fract(p - .5) - .5) / wide)) * (1. - smoothstep(.14, .42, wide)); }
float level(float h) { float w = max(fwidth(h), 1e-5); return (1. - smoothstep(.3, 1.5, abs(fract(h - .5) - .5) / w)) * (1. - smoothstep(.2, .5, w)); }
vec3 making(vec3 land) {
  float d = distance(vWorld.xz, uFrom), many = floor(uSide / 50. + .5);
  vec3 glow = vec3(.42, .72, 1.);
  /* the plain, dark blue, and the relief on it in a stronger light than the sun gives */
  vec3 n = normalize(vec3(vUp.x * 5., vUp.y, vUp.z * 5.)); float lit = clamp(dot(n, normalize(vec3(uSun.x, .55, uSun.z))), 0., 1.);
  vec3 blue = mix(vec3(.004, .012, .032), vec3(.02, .062, .13), lit * lit) + glow * .035 * exp(-d / 260.);
  /* a: the grid. Each line runs out by itself, some faster than others */
  vec2 p5 = vPart * many, p1 = p5 * 5., w5 = max(fwidth(p5), 1e-6), id5 = floor(p5 + .5), id1 = floor(p1 + .5);
  vec2 late5 = vec2(dice(id5.xx + 3.), dice(id5.yy + 19.)) * 170., late1 = 60. + vec2(dice(id1.xx + 7.), dice(id1.yy + 31.)) * 260.;
  vec2 past5 = uMadeGrid - late5 - d, past1 = uMadeGrid - late1 - d;
  vec2 l5 = lines(p5, w5, .75) * smoothstep(0., 12., past5) * (.34 + 1.9 * exp(-max(past5, 0.) / 60.)), l1 = lines(p1, w5 * 5., .5) * smoothstep(0., 12., past1) * (.085 + .5 * exp(-max(past1, 0.) / 45.));
  float shimmer = .72 + .28 * sin(d * .021 - uTime * 2.2) + .25 * (gBig.r - .5);
  /* points of light where the lines cross */
  vec2 cross5 = fract(p5 - .5) - .5; float star = dice(id5 + 11.), size = max(.034, 1.7 * max(w5.x, w5.y));
  float point = exp(-dot(cross5, cross5) / (size * size)) * smoothstep(0., 40., uMadeGrid - 170. * star - d) * (.25 + 1.5 * smoothstep(.72, 1., star) * (.6 + .4 * sin(uTime * 2.6 + star * 90.)));
  float light = max(l5.x, l5.y) + max(l1.x, l1.y) * .9 + point * .9;
  /* b: the heights. Lines of equal height glow while the land rises */
  float risen = uMadeHeights - d, fresh = smoothstep(20., 140., risen) * (.16 + .84 * exp(-max(risen - 160., 0.) / 260.));
  float contour = (level(vWorld.y / 2.) * .35 + level(vWorld.y / 10.) * .9) * fresh;
  blue += glow * .06 * exp(-abs(risen - 60.) / 70.);
  /* c: the picture flows over it like water: into the valleys first, with fingers and a bright rim */
  float finger = ((gBig.r - .5) * 330. + (gWide.r - .5) * 90.) * smoothstep(0., 420., uMadePicture) + clamp((uBase - vWorld.y) * 1.3, -130., 170.) * smoothstep(60., 500., uMadePicture);
  float over = uMadePicture - 70. - d + finger, wet = smoothstep(0., 22., over);
  float rim = exp(-abs(over - 4.) / 7.) * 1.1 + exp(-max(-over, 0.) / 45.) * .16 * (1. - wet) + exp(-max(over, 0.) / 60.) * .28 * wet;
  rim *= smoothstep(5., 60., uMadePicture);
  float still = 1. - smoothstep(20., 330., over);
  vec3 all = mix(blue, land * (1. + .55 * exp(-max(over, 0.) / 110.)), wet) + glow * (light * shimmer + contour) * still * mix(1., .55, wet) + vec3(.62, .9, 1.) * rim;
  /* beyond the first lines there is still mist: it opens with them */
  float mist = smoothstep(-210., 30., d - uMadeGrid + (gBig.r - .5) * 170. * smoothstep(100., 600., uMadeGrid));
  return mix(all, uHaze, sqrt(mist)) + glow * .3 * mist * (1. - mist);
}`

export const softPicture = (soft: boolean): string => (soft ? SOFT_PICTURE : '')

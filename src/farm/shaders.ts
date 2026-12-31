/** The words for the graphics card: earth, water, rice and the things of the farm. Each is a Lambert material of three.js that is changed only where it differs, so light, shadows and haze are those of all other land. */
import { CustomBlending, DoubleSide, MeshDepthMaterial, MeshLambertMaterial, OneFactor, ZeroFactor, type IUniform, type Material, type Texture } from 'three'
import type { Look } from '../world/parts'

export type Uniforms = Record<string, IUniform>
/** Millimetres that the earth of the field goes up and down: where it is low, water stands first. */
export const BUMPS = 0.034

const HEAD = /* glsl */ `
uniform float uTime, uNight, uWet, uFront, uHazeFrom, uHazeTo; uniform vec3 uHaze, uSun; uniform vec2 uWind;
float dice(vec2 p) { p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float soft(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y); }
/** Work runs over the field from one end to the other: 0 as it was, 1 as it is now. */
float worked(float along, float stray) { return smoothstep(0., 1., (uFront * 1.16 - along - stray * .05) / .1); }
/** The same slow gusts as over all other plants, with a shorter wave that one sees run over rice. */
float gust(vec2 at) { vec2 to = uWind / max(length(uWind), .1); float a = uTime * .9 - dot(at, to) * .045, b = uTime * 1.7 - dot(at, to) * .42 + soft(at * .11) * 5.; return .6 + .26 * sin(a) + .14 * sin(a * 2.7 + at.x * .06 - at.y * .05) + .2 * sin(b) * (.6 + .4 * sin(a * .7 + at.y * .08)); }
/** The earth of the field, 0 low .. 1 high, with the marks of the plough where it was just worked. */
float bumps(vec2 p, float tilled) { return (soft(p * .37) * .42 + soft(p * 1.45 + 7.) * .36 + soft(p * 5.3) * (.12 + .1 * tilled)) * (1. + .7 * tilled); }`
const HAZE = /* glsl */ `#include <opaque_fragment>
gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - .25 * uNight), uHaze, smoothstep(uHazeFrom, uHazeTo, length(vViewPosition)));`
/** The sky as it is seen in water and on wet mud. */
const SKY = /* glsl */ `
vec3 skyIn(vec3 eye, vec3 up, out float shine) { vec3 r = reflect(-eye, up); r.y = abs(r.y); float s = max(dot(r, uSun), 0.); shine = (pow(s, 420.) * 5. + pow(s, 40.) * .1) * (1. - .85 * uNight) * smoothstep(-.02, .08, uSun.y); return uHaze * mix(vec3(1.), vec3(.42, .60, .86), smoothstep(.02, .7, r.y)); }`

interface Words { head?: string; normal?: string; place?: string; inside?: string; colour?: string; bend?: string; light?: string; end?: string }
function dress(m: MeshLambertMaterial | MeshDepthMaterial, name: string, look: Look, own: Uniforms, w: Words): void {
  const all: Uniforms = { uTime: look.time, uNight: look.night, uWet: look.wet, uHaze: look.haze, uHazeFrom: look.hazeFrom, uHazeTo: look.hazeTo, uSun: look.sun, uWind: look.wind, ...own }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, all)
    const put = (code: string, by: Record<string, string | undefined>) => Object.entries(by).reduce((c, [k, v]) => (v ? c.replace(`#include <${k}>`, v) : c), code)
    s.vertexShader = put(s.vertexShader, { common: `#include <common>\n${HEAD}\n${w.head ?? ''}`, beginnormal_vertex: w.normal, begin_vertex: w.place })
    s.fragmentShader = put(s.fragmentShader, { common: `#include <common>\n${HEAD}\n${SKY}\n${w.inside ?? ''}`, map_fragment: w.colour, normal_fragment_begin: w.bend, lights_lambert_pars_fragment: w.light, opaque_fragment: m instanceof MeshLambertMaterial ? `${w.end ?? ''}\n${HAZE}` : undefined })
  }
  m.customProgramCacheKey = () => `farm ${name}`
}

/** Earth of the field, its walls, and the yard. aIs: 1 inside the field .. 0 on top of the wall; 1 on the yard; how far along the field; and for the yard the places from its middle. */
export function soilMaterial(look: Look, own: Uniforms): Material {
  const m = new MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  dress(m, 'soil', look, own, {
    head: 'attribute vec3 aIs; attribute vec2 aYard; varying vec3 vIs; varying vec2 vAt, vYard;',
    place: '#include <begin_vertex>\nvIs = aIs; vAt = position.xz; vYard = aYard;',
    inside: /* glsl */ `
varying vec3 vIs; varying vec2 vAt, vYard; uniform vec4 uSoilA, uSoilB, uYard; uniform vec3 uCanopyA, uCanopyB; uniform float uLevel, uTurn; float gGloss = 0., gSheet = 0.; vec3 gUp;
/** Distance to the crack between two dry clods. */
float cracks(vec2 p) { vec2 i = floor(p), f = p - i; float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), c = i + o; float d = length(o + .15 + .7 * vec2(dice(c), dice(c + 71.)) - f); if (d < a) { b = a; a = d; } else b = min(b, d); } return b - a; }`,
    colour: /* glsl */ `
vec2 p = vAt; float away = length(vViewPosition), near_ = 1. - smoothstep(12., 45., away), n1 = soft(p * .23), n2 = soft(p * 1.7 + 3.), n3 = soft(p * 9.), n4 = soft(p * 31.);
float c_ = cos(uTurn), s_ = sin(uTurn); vec2 q = vec2(p.x * c_ + p.y * s_, p.y * c_ - p.x * s_);
float f = worked(vIs.z, soft(p * .8) - .5); vec4 soil = mix(uSoilA, uSoilB, f); vec3 canopy = mix(uCanopyA, uCanopyB, f);
float high = bumps(p, soil.y), pool = smoothstep(.012, -.012, high * ${BUMPS} - uLevel), wet = clamp(max(max(soil.x, uWet * .7), pool), 0., 1.), field = smoothstep(.35, .95, vIs.x), yard = vIs.y;
/* dry: pale clods with cracks; wet: dark mud */
vec3 dry = mix(vec3(.275, .205, .132), vec3(.195, .142, .09), n1 * .6 + n2 * .4) * (.72 + .4 * n3 + .22 * n4 * near_);
if (near_ > .01 && wet < .6) dry *= 1. - .6 * (1. - smoothstep(.02, .16, cracks(p * 4.3 + vec2(n2, n3) * .8))) * smoothstep(.25, .6, soft(p * .7 + 9.)) * near_ * (1. - wet * 1.6) * (1. - soil.y);
vec3 mud = mix(vec3(.098, .070, .043), vec3(.064, .047, .031), n2) * (.72 + .5 * n3 + .16 * n4 * near_);
/* the lines of the plough */
float line = sin(q.y * 11. + soft(p * .9) * 2.6) * .5 + .5; mud *= 1. - .34 * soil.y * line * (1. - smoothstep(18., 70., away)); dry *= 1. - .3 * soil.y * line * (1. - smoothstep(18., 70., away));
vec3 col = mix(dry, mud, smoothstep(0., .8, wet));
/* on fallow earth grass comes up here and there */
float tuft = smoothstep(.42, .72, n1 * .55 + n2 * .3 + n3 * .22) * soil.w; col = mix(col, mix(vec3(.17, .20, .055), vec3(.24, .22, .085), n3) * (.7 + .5 * n4), tuft * .8);
/* between the plants it is dark, and from far away one sees only plants */
float thick = canopy.r + canopy.g > 0. ? soil.z : 0.; col = mix(col, canopy * mix(.2, 1., smoothstep(10., 90., away)) * (.8 + .4 * n2), thick);
/* the wall: mud at its foot, grass on top */
float top = 1. - smoothstep(.0, .55, vIs.x); vec3 wall = mix(mix(vec3(.17, .115, .068), vec3(.10, .072, .044), wet) * (.7 + .5 * n3), mix(vec3(.105, .15, .038), vec3(.20, .19, .07), smoothstep(.3, .8, n2 * .6 + n3 * .4)) * (.5 + .4 * n3 + .5 * soft(p * vec2(47., 39.)) * near_ + .3 * n4 * near_), smoothstep(.2, .75, top + (n3 - .5) * .5));
col = mix(wall, col, field);
if (yard > .5) {
  /* a floor of beaten earth, and on it the rice in raked lines; when it rains a sheet lies over it */
  vec2 y = vYard; float r = max(abs(y.x), abs(y.y)) + (soft(y * 1.3) - .5) * .5, edge = smoothstep(4.05, 3.5, r);
  vec3 floor_ = mix(vec3(.30, .245, .165), vec3(.235, .19, .125), n2) * (.8 + .22 * n3 + .2 * n4 * near_ + .1 * soft(y * 2.4)) * (1. - .45 * max(uWet, uYard.w)); col = mix(mix(vec3(.17, .165, .07), vec3(.2, .15, .09), n2) * (.7 + .5 * n3), floor_, edge);
  float lies = smoothstep(.0, .14, uYard.x * 3.15 - max(abs(y.x), abs(y.y)) - (soft(y * 2.1) - .5) * .35) * step(.03, uYard.x), rake = sin(y.x * 17. + sin(y.y * 1.3) * .8) * .5 + .5, grain_ = dice(floor(p * 160.));
  vec3 rice = mix(vec3(.50, .355, .125), vec3(.60, .44, .17), n2) * (.74 + .3 * rake) * mix(1., .72 + .5 * grain_, near_) * (1. - .3 * uYard.y); col = mix(col, rice, lies);
  float sheet = smoothstep(.0, .06, uYard.z * 7. - (y.y + 3.5)) * step(max(abs(y.x), abs(y.y)), 3.45) * step(.01, uYard.z); col = mix(col, vec3(.045, .10, .155) * (.78 + .5 * soft(y * vec2(1.2, 3.))) * (1. + .3 * smoothstep(.96, .98, fract(y.x * .5))), sheet); gSheet = sheet; gGloss = sheet * .35;
}
diffuseColor.rgb = col; gGloss = max(gGloss, field * smoothstep(.45, 1., wet) * (1. - thick) * .8) * (1. - yard * (1. - step(.01, uYard.z)));`,
    bend: /* glsl */ `
float e = .05; vec2 lean = vec2(bumps(p + vec2(e, 0.), soil.y) - high, bumps(p + vec2(0., e), soil.y) - high) / e * (.05 + .035 * soil.y) + (yard > .5 ? (vec2(c_, s_) * cos(vYard.x * 17. + sin(vYard.y * 1.3) * .8) * .22 * step(.03, uYard.x) * (1. - gSheet) + vec2(soft(p * 2.1 + .2) - soft(p * 2.1), soft(p * 1.7 + 4.) - .5) * .5 * gSheet) * near_ : vec2(0.));
vec3 up_ = normalize((vec4(normalize(vNormal), 0.) * viewMatrix).xyz); gUp = normalize(up_ - vec3(lean.x, 0., lean.y) * mix(.6, 1., field) * near_);
vec3 normal = normalize((viewMatrix * vec4(gUp, 0.)).xyz), nonPerturbedNormal = normal;`,
    end: /* glsl */ `{ vec3 eye = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz); float shine, k = .03 + .97 * pow(1. - clamp(dot(eye, gUp), 0., 1.), 5.); vec3 sky = skyIn(eye, gUp, shine); outgoingLight = mix(outgoingLight, sky, k * gGloss * .75) + vec3(1., .94, .82) * shine * gGloss * .25; }`,
  })
  return m
}

/** The sheet of water. It lies as high as the water of the season, and the low places fill first. aRuns: 1 in the channel at the gate, where it runs. */
export function waterMaterial(look: Look, own: Uniforms): Material {
  const m = new MeshLambertMaterial({ transparent: true, depthWrite: false })
  dress(m, 'water', look, own, {
    head: 'attribute vec3 aRuns; varying vec3 vRuns; varying vec2 vAt; uniform float uLevel;',
    place: '#include <begin_vertex>\nvRuns = aRuns; vAt = position.xz; transformed.y += aRuns.x > .5 ? .02 : uLevel;',
    inside: /* glsl */ `
varying vec3 vRuns; varying vec2 vAt; uniform float uLevel, uFlow, uRain; uniform vec4 uSoilA, uSoilB; uniform vec2 uGateAt, uGateIn; vec3 gUp; float gThin, gHide;
vec2 slope(vec2 p) { float e = .3, a = soft(p); return vec2(a - soft(p + vec2(e, 0.)), a - soft(p + vec2(0., e))) / e; }
/** Rings of drops. */
vec2 drops(vec2 p) { vec2 i = floor(p), f = p - i - .5 + (vec2(dice(i), dice(i + 9.)) - .5) * .5; float t = fract(uTime * 1.3 + dice(i + 31.)), d = length(f), w = (1. - t) * smoothstep(.05, .0, abs(d - t * .42)); return f / max(d, .01) * w * step(dice(i + floor(uTime * 1.3 + dice(i + 31.))), .75); }`,
    colour: /* glsl */ `
vec2 p = vAt; float away = length(vViewPosition), near_ = 1. - smoothstep(20., 90., away), f = worked(vRuns.y, soft(p * .8) - .5); vec4 soil = mix(uSoilA, uSoilB, f);
float runs = step(.5, vRuns.x), depth = runs > .5 ? .05 * step(.02, abs(uFlow)) + .02 : uLevel - bumps(p, soil.y) * ${BUMPS}; gThin = smoothstep(.0, .016, depth); if (gThin < .01) discard;
float windy = min(length(uWind), 9.) / 9., g = distance(p, uGateAt), jet = exp(-g * .3) * abs(uFlow) + runs * abs(uFlow); vec2 w = uWind * uTime * .09, run = uGateIn * uTime * 1.6 * sign(uFlow);
vec2 s = slope(p * .5 + w * .5) * .008 + (slope(p * 2.3 - w * 1.3) * .014 + slope(p.yx * 6.1 + w * 2.) * .012 * near_) * (.3 + windy) + slope(p * 5. - run * 3.) * .11 * jet + (near_ > .01 && uRain > .01 ? drops(p * 5.) * .2 * near_ * min(1., uRain * .6) : vec2(0.));
gUp = normalize(vec3(s.x, 1., s.y)); gHide = soil.z;
diffuseColor.rgb = mix(vec3(.165, .128, .062), vec3(.105, .088, .043), smoothstep(.0, .09, depth)) * (.85 + .3 * soft(p * .6)) * (1. - .45 * gHide); diffuseColor.a = gThin * mix(.38, .86, smoothstep(.0, .1, depth));`,
    bend: 'vec3 normal = normalize((viewMatrix * vec4(gUp, 0.)).xyz), nonPerturbedNormal = normal;',
    end: /* glsl */ `{ vec3 eye = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz); float shine, k = .035 + .965 * pow(1. - clamp(dot(eye, gUp), 0., 1.), 5.), sees = 1. - .72 * gHide; vec3 sky = skyIn(eye, gUp, shine);
  outgoingLight = mix(outgoingLight, sky, k * sees) + vec3(1., .94, .82) * shine * sees; diffuseColor.a = max(diffuseColor.a, gThin * k * sees); }`,
  })
  return m
}

/** Rice in all its ages, the weeds in it, and the grass on the walls, in one go. aBlade: where it leans, how far along it, its number. aHill: place, and rank with a number of its own. aMore: 1 grass; how far along the field; two numbers. */
export function riceMaterial(look: Look, own: Uniforms, each: number): Material {
  // Soft edges by the samples of a pixel, and the canvas itself stays opaque, as with the other plants.
  const m = new MeshLambertMaterial({ side: DoubleSide, alphaToCoverage: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor })
  dress(m, 'rice', look, own, {
    head: /* glsl */ `
attribute vec4 aBlade, aHill, aMore; varying vec3 vTint, vGrain; varying vec4 vSheet; uniform vec4 uFormA, uFormB, uHueA, uHueB, uFeet; uniform vec3 uLowA, uLowB, uTipA, uTipB, uEye; uniform float uReach; uniform vec2 uStorm;
vec3 lean_;`,
    normal: /* glsl */ `
float own = fract(aHill.w), a_ = own * 6.2832 * 7., c_ = cos(a_), s_ = sin(a_); mat2 turn = mat2(c_, s_, -s_, c_); vec2 dir = turn * aBlade.xy; vec3 objectNormal = normalize(vec3(dir.x * .4, 1., dir.y * .4));`,
    place: /* glsl */ `
vec2 at = aHill.xz; float rank = floor(aHill.w), away = distance(uEye, aHill.xyz), q = max(1.6, ${each}. * min(1., pow(uReach / max(away, .1), 1.3))), stand = clamp((q - rank) / max(1., q * .18), 0., 1.), wide = pow(${each}. / q, .46);
bool grass = aMore.x > .5; float f = worked(aMore.y, soft(at * .8) - .5); vec4 form = mix(uFormA, uFormB, f), hue = mix(uHueA, uHueB, f); vec3 low = mix(uLowA, uLowB, f), tip = mix(uTipA, uTipB, f);
float patch_ = soft(at * .16 + 11.), t = aBlade.z, isHead = step(.5, position.y) * step(position.y, 1.5), sheet = step(1.5, position.y), high = form.x * (.84 + .3 * aMore.z) * (.93 + .14 * patch_), thick = form.w, heads = form.z, spread = form.y;
if (!grass) stand *= step(aMore.w, hue.w);
/* where it is ill it stays small and turns brown */
float ill = clamp(hue.z * 1.9 - soft(at * .33 + 5.) * .9, 0., 1.); high *= 1. - .35 * ill; low = mix(low, vec3(.16, .11, .05), ill * .7); tip = mix(tip, vec3(.42, .31, .12), ill * .8);
/* weeds stand in groups, a little higher, broader and bluer */
bool weed = !grass && fract(aMore.w * 17.3 + own) < clamp(hue.y * 1.25 - soft(at * .5 + 21.) * .55, 0., .8); if (weed) { high = max(high * 1.06, .12) + .1 * hue.y; thick *= 1.7; heads = 0.; spread *= 1.5; low = vec3(.05, .11, .035); tip = vec3(.13, .27, .075); }
if (grass) { high = (.07 + .15 * aMore.z * aMore.z + .05 * patch_); thick = .0055; heads = 0.; spread = 1.1; low = vec3(.10, .13, .035); tip = mix(vec3(.17, .29, .06), vec3(.33, .31, .10), aMore.w * .7 + patch_ * .25); hue.x = 0.; }
high *= stand; float own2 = fract(own * 57.3 + aBlade.w * 7.7), h = isHead * heads;
/* a leaf bends outwards; an ear goes up and hangs over */
float out_ = high * mix((.16 + .38 * own2) * spread * t * t, (.10 + .14 * own2) * t + .34 * t * t * t * t, h), up = high * mix(t * (1. - .16 * spread * t * t * (own2 + .4)), t * 1.2 - .5 * t * t * t * t * (.75 + .5 * own2), h);
float w = thick * wide * mix(1. - t * t * .9, mix(.5, 1.45, smoothstep(.55, .8, t)) * (1. - .55 * smoothstep(.86, 1., t)), h);
/* a hill that stands for many has its leaves spread over the place of all of them */
vec2 foot = turn * (vec2(cos(aBlade.w * 40.), sin(aBlade.w * 40.)) * (.03 + .2 * (sqrt(${each}. / q) - 1.) * (.35 + .65 * fract(own * 31.7 + aBlade.w * 5.3))) * (grass ? .4 : 1.)); vec3 transformed = vec3(foot.x + dir.x * out_ - dir.y * position.x * w, up, foot.y + dir.y * out_ + dir.x * position.x * w);
vSheet = vec4(0.); if (sheet > .5) { float half_ = .05 + high * .24 * spread + .13 * (sqrt(${each}. / q) - 1.); up = high * t * 1.02; out_ = high * .16 * t * (own2 - .5); transformed = vec3(foot.x * .6 + dir.y * out_ + dir.x * position.x * half_, up, foot.y * .6 - dir.x * out_ + dir.y * position.x * half_); vSheet = vec4(position.x, t, thick * wide / half_, 1.1 + floor(own2 * 90.) + heads * .4); }
/* a storm lays it down in patches, all in one direction, and it lies in waves */
float lies = smoothstep(.0, .3, hue.x * 1.35 - soft(at * .21 + 3.) * .8 + .5 * f * (1. - f) * 4. * step(.001, abs(uFormA.x - uFormB.x)) * step(uFormB.x, uFormA.x)); if (grass) lies = 0.; vec2 fall = normalize(uStorm + (vec2(soft(at * .3), soft(at * .3 + 40.)) - .5) * 1.1);
transformed.xz += fall * up * .95 * lies; transformed.y = mix(transformed.y, transformed.y * (.16 + .16 * own2) + .04 * t, lies);
/* wind, and whoever walks through */
float gu = gust(at), stiff = 1. - .85 * lies; vec2 blow = uWind * gu * .062 * t * t * high * stiff * (thick > .008 ? .7 : 1.) + vec2(sin(uTime * 3.1 + at.x * 2.3 + own * 5. + t), cos(uTime * 2.7 + at.y * 2.1)) * .011 * min(length(uWind), 8.) * t * t * high * stiff;
blow *= min(1., high * .85 / max(length(blow), .001)); transformed.xz += blow; transformed.y -= dot(blow, blow) / max(high, .06) * .42;
vec2 off = at - uFeet.xz; float feet = (1. - smoothstep(.16, .7, length(off))) * uFeet.w; transformed.xz += normalize(off + 1e-3) * feet * t * high * .7; transformed.y *= 1. - .55 * feet;
transformed += aHill.xyz; if (high < .012) transformed = vec3(0., -1e4, 0.);
float dark = mix(1., mix(mix(.34, .8, smoothstep(15., 80., away)), 1.06, pow(t, .8)), clamp(high * 2.2, 0., 1.)); vTint = mix(low, tip, smoothstep(.05, .85, t)) * dark * (.86 + .28 * aMore.z) * mix(vec3(1.07, .98, .85), vec3(.93, 1.02, 1.05), patch_);
vTint = mix(vTint, vec3(.60, .425, .125) * (.75 + .5 * own2) * mix(.45, 1., t), h * smoothstep(.42, .62, t)); vTint *= 1. + (gu - .6) * .62 * t * step(.2, high) * stiff; vGrain = vec3(h * smoothstep(.55, .7, t), t * high * 90., position.x);`,
    inside: 'varying vec3 vTint, vGrain; varying vec4 vSheet;',
    colour: /* glsl */ `
if (vSheet.w > .5) {
  /* leaves drawn on a sheet: each starts at the foot, bends to its side and ends in a point; some carry an ear */
  float seed = floor(vSheet.w), heads = (fract(vSheet.w) - .1) * 2.5, seen = 0., px = fwidth(vSheet.x) * .7, t = vSheet.y, ear = 0.;
  for (int i = 0; i < 6; i++) { float a = fract(sin(seed * 7.13 + float(i) * 12.99) * 437.58), b = fract(a * 57.31), top = .62 + .38 * b, k = t / top; if (k > 1.) continue; float x = (float(i) + .5) / 3. - 1., mid = x * .42 + (a - .5) * .3 + (x * .5 + (b - .5) * .7) * k * k, w = vSheet.z * (1. - k * k * .85), e = step(.45, b) * heads * smoothstep(.66, .74, k); w *= 1. + e * .9; float c = smoothstep(w + px, w - px, abs(vSheet.x - mid)) * min(1., w / px * 1.2); if (c > seen) { seen = c; ear = e; } }
  if (seen < .12) discard; diffuseColor.a = seen; diffuseColor.rgb = mix(vTint * .86, vec3(.52, .37, .115) * (.7 + .4 * t), ear);
} else diffuseColor.rgb = vTint; if (vGrain.x > .3) { float k = sin(vGrain.y * 2.2 + sign(vGrain.z) * 1.6) * .5 + .5; diffuseColor.rgb *= mix(1., .68 + .55 * k, 1. - smoothstep(3., 14., length(vViewPosition))); }`,
    bend: 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;',
    light: /* glsl */ `#include <lights_lambert_pars_fragment>
#undef RE_Direct
/* leaves let the light through: no hard dark side, and a glow against the sun */
void RE_Direct_Rice(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 eye, const in vec3 c, const in LambertMaterial m, inout ReflectedLight r) { float d = saturate((dot(n, l.direction) + .38) / 1.38), through = .6 * pow(saturate(dot(-eye, l.direction)), 4.); r.directDiffuse += l.color * (d + through * vec3(1.15, 1.1, .45)) * BRDF_Lambert(m.diffuseColor); }
#define RE_Direct RE_Direct_Rice`,
  })
  return m
}

const PART = /* glsl */ `
attribute vec4 aPart; uniform float uGate, uSacks, uTurn, uGo; uniform vec2 uGoTo;
/** aPart: the middle of the thing, and which it is: 0 stays, 1 the board of the gate, from 2 on the sacks one after another. */
vec3 partAt(vec3 p) { if (aPart.w > 1.5) { float k = aPart.w - 2., s = smoothstep(0., 1., uSacks - k), go = smoothstep((19. - k) * .022, .55 + (19. - k) * .022, uGo); p = aPart.xyz + (p - aPart.xyz) * s * (1. - smoothstep(.8, 1., go)); p.y += (1. - s) * .35 * step(.001, s) + sin(go * 3.1416) * .8; p.xz += uGoTo * go; if (s <= 0.) p = vec3(0., -1e4, 0.); } else if (aPart.w > .5) p.y += uGate * .34; return p; }`
/** Wood, stone and sacks. The writing on the board is the only picture; all else takes a white corner of it. */
export function thingsMaterial(look: Look, own: Uniforms, map: Texture): Material {
  const m = new MeshLambertMaterial({ map, vertexColors: true })
  dress(m, 'things', look, own, { head: `${PART} varying vec3 vSpot; varying float vCloth;`, place: 'vec3 transformed = partAt(position); vSpot = position; vCloth = step(1.5, aPart.w);', inside: 'varying vec3 vSpot; varying float vCloth;', colour: /* glsl */ `#include <map_fragment>\nif (vCloth > .5) { vec2 k = vec2(vSpot.x + vSpot.z, vSpot.y * 1.4 + vSpot.x * .3) * 210.; diffuseColor.rgb *= 1. - .3 * (.5 + .5 * sin(k.x)) * (.5 + .5 * sin(k.y)) * (1. - smoothstep(1.5, 5., length(vViewPosition))); }\ndiffuseColor.rgb *= (.8 + .28 * soft(vSpot.xz * 9. + vSpot.y * 21.) + .16 * soft(vec2(vSpot.x + vSpot.z, vSpot.y * 3.) * 40.)) * (1. - .35 * uWet);` })
  return m
}
export function thingsShadow(look: Look, own: Uniforms): MeshDepthMaterial { const m = new MeshDepthMaterial(); dress(m, 'things shadow', look, own, { head: PART, place: 'vec3 transformed = partAt(position);' }); return m }

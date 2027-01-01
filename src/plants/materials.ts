/** How plants look. All of them take the light, the shadows and the haze of the scene; the shaders of three.js are only changed where plants differ. */
import { CustomBlending, DoubleSide, MeshDepthMaterial, MeshLambertMaterial, OneFactor, ZeroFactor, type IUniform, type Material, type Texture, type Vector3, type Vector4 } from 'three'
import { NONE, SNOW_LIES, SNOW_LOOK } from '../ground/snow'
import type { Look } from '../world/parts'
import { leafPicture } from './leaves'
import { formsOf, type Kind } from './shapes'
import { AMOUNTS } from '../visit/device'

/** What one square has for itself. */
export interface Own {
  /** The camera in metres of the square. */
  uEye: { value: Vector3 }
  uBorn: { value: number }
  /** Metres up to which plants are drawn with all leaves, and with fewer leaves. Beyond that stand their pictures. */
  uFine: { value: number }
  uNear: { value: number }
  /** Far away, plants that look smaller than this (their half size by their distance) are left out. */
  uSmall: { value: number }
}
/** Soft edges by the samples of a pixel. The canvas itself must stay opaque, or the page behind it would shine through at the edges of the leaves. */
const SOFT = { alphaToCoverage: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const
type Uniforms = Record<string, IUniform>
const shared = (look: Look): Uniforms => ({ uTime: look.time, uBare: look.bare, uWind: look.wind, uFrom: look.from, uMade: look.made.plants, uNight: look.night, uSnow: look.snow, uHaze: look.haze, uHazeFrom: look.hazeFrom, uHazeTo: look.hazeTo })

/** Where the farm is, no wild plant is drawn. */
const BARE = /* glsl */`
uniform vec4 uBare[3];
bool within(vec4 r, vec2 half_, vec2 at, float more) { vec2 d = at - r.xy; return half_.x > 0. && abs(dot(d, r.zw)) < half_.x + more && abs(dot(d, vec2(-r.w, r.z))) < half_.y + more; }
bool bare(vec2 at, float more) { return within(uBare[0], uBare[2].xy, at, more) || within(uBare[1], uBare[2].zw, at, more); }
`
const HEAD = BARE + /* glsl */`
uniform float uTime, uMade, uBorn, uFine, uNear; uniform vec2 uWind, uFrom; uniform vec3 uEye;
/** A plant comes out of the ground: a wave runs out from the place, and it grows a little too far and settles. */
float rise(vec2 at, float own) {
  if (bare(at, 2.5)) return 0.;
  float t = min(clamp((uMade - distance(at, uFrom)) / 40. - own * .5, 0., 1.), clamp(uBorn * 1.6 - own * .6, 0., 1.)), b = t - 1.;
  return t <= 0. ? 0. : 1. + 2.1 * b * b * b + 1.1 * b * b;
}
/** One wind for all: slow gusts run over the land with it. */
float gust(vec2 at) { vec2 to = uWind / max(length(uWind), .1); float a = uTime * .9 - dot(at, to) * .045; return .62 + .3 * sin(a) + .16 * sin(a * 2.7 + at.x * .06 - at.y * .05); }
`
const FRAGMENT = BARE + /* glsl */`
uniform vec3 uHaze; uniform float uHazeFrom, uHazeTo, uNight; float gThin = 1.;
${SNOW_LIES}
${SNOW_LOOK}
/** Two forms of the same plant change into each other point by point: each point of the screen shows exactly one of them. */
float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 437.585); }
`
const HAZE = /* glsl */`if (gWhite > 0.) outgoingLight = snowLight(outgoingLight, reflectedLight.indirectDiffuse, gWhite);
  #include <opaque_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - .25 * uNight), uHaze, smoothstep(uHazeFrom, uHazeTo, length(vViewPosition)));`
/** Leaves that fell are taken away only after the sharp edge of the picture was cut: so what is left covers a share of the samples of a pixel, and one sees through the crown. */
const FALLEN = /* glsl */`#include <alphatest_fragment>
  diffuseColor.a *= gThin; if (gThin < .03) discard;`
/** Leaves let light through, so they have no hard dark side, and glow a little against the sun. */
const LIGHT = /* glsl */`#include <lights_lambert_pars_fragment>
#undef RE_Direct
void RE_Direct_Leaf(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 eye, const in vec3 c, const in LambertMaterial m, inout ReflectedLight r) {
  float soft = .38 * leafy, d = saturate((dot(n, l.direction) + soft) / (1. + soft)), through = leafy * .55 * pow(saturate(dot(-eye, l.direction)), 4.);
  r.directDiffuse += l.color * (d + through * vec3(1.15, 1.1, .45)) * BRDF_Lambert(m.diffuseColor);
}
#define RE_Direct RE_Direct_Leaf`
const NORMAL = (from: string) => /* glsl */`vec3 normal = normalize(${from}); vec3 nonPerturbedNormal = normal;`
const change = (code: string, by: Record<string, string>) => Object.entries(by).reduce((s, [a, b]) => s.replace(`#include <${a}>`, b), code)

const PLANT = /* glsl */`
attribute vec4 aPlace, aMore, aTone;
varying vec3 vTint; varying float vLeaf; varying vec2 vCut;
mat2 turned() { float a = aMore.x * 6.2832, c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
${HEAD}`
const PLANT_AT = /* glsl */`
  float own = fract(aMore.x * 7.31 + aMore.y * 3.77 + aMore.z * 5.13), grown = rise((modelMatrix * vec4(aPlace.xyz, 1.)).xz, own), away = distance(uEye, aPlace.xyz);
  float f1 = smoothstep(uFine - 7., uFine, away), f2 = smoothstep(uNear - 12., uNear, away);
  #if DETAIL == 2
    vCut = vec2(0., 1. - f1);
  #elif DETAIL == 1
    vCut = vec2(1. - f1, 1. - f2);
  #else
    vCut = vec2(1. - f2, 1. - smoothstep(uFar - 90., uFar, away));
  #endif
  #ifdef CASTS
    vCut = vec2(0., 1.);
  #endif
  vec3 transformed = position * aPlace.w;
  #ifdef ROWS
    transformed.xz = turned() * transformed.xz; transformed.y *= max(grown, 0.); transformed.y += position.x * (aMore.w - .5) * 1.4;
  #else
    transformed.xz *= mix(.86, 1.16, aMore.w); transformed.xz += transformed.y * (vec2(fract(own * 13.7), fract(own * 29.3)) - .5) * .08;
    transformed *= grown; transformed.xz = turned() * transformed.xz;
  #endif
  float power = min(length(uWind), 14.), beat = dot(position, vec3(1.3, .8, 1.7)) + own * 6.28, high = max(transformed.y, 0.);
  #ifndef ROWS
    transformed.xz += uWind * gust(aPlace.xz) * .008 * high * high / (7. + high);
  #endif
  transformed += aTone.a * power * .011 * vec3(sin(uTime * (1.9 + own) + beat), .8 * sin(uTime * 2.9 + beat * 1.6), cos(uTime * 2.3 + beat));
  transformed += aPlace.xyz;
  if (vCut.x >= vCut.y || grown <= 0.) transformed = vec3(0., -1e4, 0.);
  vLeaf = step(.01, aTone.a);
  vTint = aTone.rgb * 2. * mix(vec3(1.), mix(vec3(.84, 1., .95), vec3(1.2, 1.03, .8), aMore.y) * mix(.76, 1.2, aMore.z), vLeaf);`
/** Far away the holes between the leaves would eat the leaves up: small sizes of the picture count for more. */
const LEAVES = /* glsl */`
  { float g = grain(); if (g < vCut.x || g >= vCut.y) discard; }
  vec4 seen = texture2D(map, vMapUv); vec2 px = vMapUv * 1024.; float level = max(0., .5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
  seen.a = min(1., seen.a * (1. + level * .3)); diffuseColor *= seen; diffuseColor.rgb *= vTint;
  if (uSnow < ${NONE}) {
    float deep = snowDeep(snowHigh(vViewPosition)), lies = smoothstep(-1., 1., deep), up_ = dot(normalize(vNormal), snowUp()), light = smoothstep(.02, .16, seen.g);
    /* where on the picture this leaf is: needles carry the most and stay; leaves of the two middle rows fall, what is brown there are the twigs and stays; palms, bananas and tea keep theirs */
    vec2 cell = floor(vMapUv * 4.); bool needle = cell.y == 2. && cell.x == 0.;
    if (vLeaf > .5 && !needle && (cell.y == 1. || cell.y == 2.)) {
      /* from a few metres on the twigs of the picture are too fine: then short strokes stay, about two points of the screen wide, and many leaves behind each other make the crown dense in its middle */
      float twig = smoothstep(-.003, .006, seen.r - seen.g) * step(seen.r, seen.g * 2.4), size = exp2(9.6 - ceil(level)), stroke = step(dice(floor(vMapUv * size * vec2(1., .22))), .2);
      gThin = mix(1., level < .5 ? twig : max(twig * (1. - smoothstep(1., 2., level)), stroke), step(dice(floor(vMapUv * 64.) + 7.), lies * 1.02)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.17, .115, .055), vec3(.085, .066, .05), lies) * (.4 + 1.1 * light), smoothstep(-1.2, -.1, deep)); gWhite = .3 * lies * smoothstep(.3, .9, up_ + (light - .5) * .8);
    } else if (needle) gWhite = lies * .95 * smoothstep(.3, .62, up_ * .42 + (.5 - abs(fract(vMapUv.y * 4.) - .5)) * .8 + (light - .5) * .3 - .06 + .02 * clamp(deep, 0., 6.)); /* along the middle of the branch, green at its edges */
    else gWhite = lies * smoothstep(.3, .95, up_ + (light - .5) * .9) * (vLeaf > .5 ? .65 : .5) * smoothstep(.12, .5, vTint.g);
    diffuseColor.rgb = mix(diffuseColor.rgb, snowWhite(.8 + .25 * light), gWhite);
  }`

/** `detail` 2: all leaves, 1: fewer, 0: only the body of a row of tea. `rows`: tea, which follows the slope. */
export function plantMaterial(look: Look, own: Own, detail: 0 | 1 | 2, rows = false): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ map: leafPicture(), side: DoubleSide, alphaTest: 0.4, ...SOFT }), extra: Uniforms = { ...shared(look), ...own, uFar: { value: 400 } }
  m.defines = { DETAIL: detail, ...(rows ? { ROWS: 1 } : {}) }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, extra)
    s.vertexShader = change(s.vertexShader, { common: `#include <common>\nuniform float uFar;\n${PLANT}`, beginnormal_vertex: 'vec3 objectNormal = normal; objectNormal.xz = turned() * objectNormal.xz;', begin_vertex: PLANT_AT })
    s.fragmentShader = change(s.fragmentShader, { common: `#include <common>\nvarying vec3 vTint; varying float vLeaf; varying vec2 vCut;\n#define leafy vLeaf\n${FRAGMENT}`, map_fragment: LEAVES, alphatest_fragment: FALLEN, normal_fragment_begin: NORMAL('vNormal'), lights_lambert_pars_fragment: LIGHT, opaque_fragment: HAZE })
  }
  m.customProgramCacheKey = () => `plant ${detail} ${rows}`
  return m
}
/** The shadow of a plant. */
export function plantShadow(look: Look, own: Own, detail: 0 | 1 | 2, rows = false): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ map: leafPicture(), side: DoubleSide, alphaTest: 0.5 }), extra: Uniforms = { ...shared(look), ...own, uFar: { value: 400 } }
  m.defines = { DETAIL: detail, CASTS: 1, ...(rows ? { ROWS: 1 } : {}) }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, extra)
    // where snow lies the leaves have fallen, and most of the light goes through
    s.vertexShader = change(s.vertexShader, { common: `#include <common>\nuniform float uFar; varying float vFallen;\n${PLANT}\n${SNOW_LIES}`, begin_vertex: `${PLANT_AT}
      vFallen = 0.; if (uSnow < ${NONE} && uv.y > .25 && uv.y < .75 && (uv.y < .5 || uv.x > .25)) vFallen = vLeaf * smoothstep(-1., 1., snowDeep(aPlace.y));` })
    s.fragmentShader = change(s.fragmentShader, { common: '#include <common>\nvarying float vFallen;', map_fragment: `#include <map_fragment>
      if (vFallen > 0. && fract(sin(dot(floor(vMapUv * 128.), vec2(12.9898, 78.233))) * 437.585) < vFallen * .78) discard;` })
  }
  m.customProgramCacheKey = () => `plant shadow ${detail} ${rows}`
  return m
}

/** Views from the side, from half above and from above are in the picture of the far plants. */
export const VIEWS = 3
export const VIEW_STEP = 0.72
/** What plants do in the snow, as the far picture knows them, by the number of their form. 1: needles, 2: they lose their leaves, 0: they keep them. */
const inSnow = (many: number): string => {
  const is = (kinds: Kind[]) => kinds.flatMap(formsOf).filter((f) => f < many).map((f) => `abs(aForm - ${f}.) < .5`).join(' || ') || 'false'
  return `(${is(['fir'])}) ? 1. : (${is(['broad', 'slim', 'bush', 'hedge', 'leafy', 'birch', 'acacia'])}) ? 2. : 0.`
}
/** Far away a plant is one small picture that always turns to the camera, also upwards, for the flight. `forms`: middle and half size of each form, for a plant of size 1. */
export function farMaterial(look: Look, own: Own, picture: Texture, across: number, forms: Vector4[]): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ alphaTest: 0.36, ...SOFT }), extra: Uniforms = { ...shared(look), ...own, uForms: { value: forms }, uPicture: { value: picture } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, extra)
    s.vertexShader = change(s.vertexShader, {
      common: `#include <common>\nattribute vec4 aPlace, aMore; attribute float aForm; uniform float uSmall; uniform vec4 uForms[${forms.length}];\nvarying vec3 vTint, vRight, vUp, vTo, vAt; varying vec2 vCut; varying vec4 vUvs; varying float vMix;\n${HEAD}`,
      begin_vertex: /* glsl */`
        float own = fract(aMore.x * 7.31 + aMore.y * 3.77 + aMore.z * 5.13), grown = rise((modelMatrix * vec4(aPlace.xyz, 1.)).xz, own), away = distance(uEye, aPlace.xyz);
        vec4 form = uForms[int(aForm + .5)]; float size = aPlace.w * grown;
        vec3 middle = aPlace.xyz + vec3(0., form.x * size, 0.), to = uEye - middle; to = normalize(to + vec3(1e-3, 0., 1e-3)); vec3 right = normalize(vec3(to.z, 0., -to.x)), up = cross(to, right);
        float mirror = own > .5 ? 1. : -1., view = clamp(asin(clamp(to.y, 0., 1.)) / ${VIEW_STEP}, 0., ${VIEWS - 1}.), first = min(floor(view), ${VIEWS - 2}.); vMix = view - first;
        vec2 q = position.xy, cell = q * .47 + .5; cell.x = (cell.x - .5) * mirror + .5; float at = form.z + first;
        vUvs = vec4(mod(at, ${across}.) + cell.x, floor(at / ${across}.) + cell.y, mod(at + 1., ${across}.) + cell.x, floor((at + 1.) / ${across}.) + cell.y) / ${across}.;
        vCut = vec2(1. - smoothstep(uNear - 12., uNear, away), smoothstep(uSmall, uSmall * 1.35, form.y * size / away)); vAt = vec3(q, ${inSnow(forms.length)}); vRight = right; vUp = up; vTo = to;
        vTint = mix(vec3(.84, 1., .95), vec3(1.2, 1.03, .8), aMore.y) * mix(.76, 1.2, aMore.z);
        vec3 transformed = middle + (right * q.x * mix(.86, 1.16, aMore.w) + up * q.y) * form.y * size;
        if (vCut.x >= vCut.y || grown <= 0.) transformed = vec3(0., -1e4, 0.);`,
    })
    s.fragmentShader = change(s.fragmentShader, {
      common: `#include <common>\nvarying vec3 vTint, vRight, vUp, vTo, vAt; varying vec2 vCut; varying vec4 vUvs; varying float vMix; uniform sampler2D uPicture;\n#define leafy 1.\n${FRAGMENT}`,
      map_fragment: /* glsl */`
        { float g = grain(); if (g < vCut.x || g >= vCut.y) discard; }
        vec4 seen = mix(texture2D(uPicture, vUvs.xy), texture2D(uPicture, vUvs.zw), vMix); vec2 px = vUvs.xy * ${AMOUNTS.plants}.; float level = max(0., .5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
        vec3 leaf = seen.rgb / max(seen.a, .05); diffuseColor.rgb *= leaf * leaf * vTint * .86; diffuseColor.a = min(1., seen.a * (1. + level * .22));
        if (uSnow < ${NONE}) {
          float deep = snowDeep(snowHigh(vViewPosition)), lies = smoothstep(-1., 1., deep), up_ = vUp.y * vAt.y + vTo.y * sqrt(max(.06, 1. - dot(vAt.xy, vAt.xy))), light = smoothstep(.15, .42, leaf.g);
          if (vAt.z > 1.5) { gThin = floor(mix(1., (.3 + .6 * light) * (1.1 - .6 * dot(vAt.xy, vAt.xy)), lies) * 4. + .5) * .25; /* whole samples of a pixel: else the graphics card shows a pattern of dots */ diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.16, .108, .05), vec3(.08, .062, .047), lies) * (.4 + .9 * light), smoothstep(-1.2, -.1, deep)); gWhite = .13 * lies * smoothstep(.1, .9, up_); }
          else gWhite = lies * (vAt.z > .5 ? .85 * smoothstep(-.3, .6, up_ * .35 + (light - .3) * .6 + .12) : .55 * smoothstep(-.1, .8, up_ + (light - .5) * .8));
          diffuseColor.rgb = mix(diffuseColor.rgb, snowWhite(.8 + .25 * light), gWhite);
        }`,
      alphatest_fragment: FALLEN,
      normal_fragment_begin: NORMAL('mat3(viewMatrix) * (vRight * vAt.x + vUp * vAt.y + vTo * sqrt(max(.06, 1. - dot(vAt.xy, vAt.xy))) + vec3(0., .3, 0.))'),
      lights_lambert_pars_fragment: LIGHT, opaque_fragment: HAZE,
    })
  }
  m.customProgramCacheKey = () => `far plants ${forms.length}`
  return m
}

/** The plots of rice as one carpet: from about 45 m on it is as high as the plants, nearer than that the blades of grass.ts stand on it. */
export function fieldMaterial(look: Look, own: Own): Material {
  const m = new MeshLambertMaterial({ side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), extra: Uniforms = { ...shared(look), ...own, uSun: look.sun }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, extra)
    s.vertexShader = change(s.vertexShader, {
      common: `#include <common>\nattribute vec4 aField; attribute vec4 aLift;\nvarying vec4 vField; varying vec2 vOver; varying vec3 vSpot; varying float vCut, vHigh;\n${HEAD}`,
      begin_vertex: /* glsl */`
        vec2 spot = (modelMatrix * vec4(position, 1.)).xz; float away = distance(uEye, position), wave = clamp((uMade - distance(spot, uFrom)) / 40., 0., 1.);
        vField = aField; vOver = spot; vSpot = position; vHigh = aLift.x; vCut = min(min(wave, uBorn), 1. - smoothstep(400., 480., away));
        vec3 transformed = position + vec3(0., aLift.x * 2. * smoothstep(30., 58., away) * wave * (.92 + .1 * gust(position.xz)), 0.);`,
    })
    s.fragmentShader = change(s.fragmentShader, {
      common: `#include <common>\nvarying vec4 vField; varying vec2 vOver; varying vec3 vSpot; varying float vCut, vHigh; uniform vec3 uSun; uniform float uTime;\n#define leafy .6\n${FRAGMENT}`,
      map_fragment: /* glsl */`
        if (grain() >= vCut || bare(vOver, 0.)) discard;
        float fine = 1. - smoothstep(.1, .7, length(fwidth(vSpot.xz))), rough = sin(vSpot.x * 7.1 + sin(vSpot.z * 3.)) * sin(vSpot.z * 6.7 + sin(vSpot.x * 2.3)), wide = sin(vSpot.x * .31 + 1.3) * sin(vSpot.z * .27) + .5 * sin(vSpot.x * .83 + vSpot.z * .6);
        diffuseColor.rgb = vField.rgb * (1. + .16 * rough * fine + .07 * wide);
        // between single plants one looks down into their shade, from further away only onto their tips
        diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.4, .36, .34), vec3(1.), smoothstep(6., 52., length(vViewPosition))), step(.2, vHigh) * (1. - .7 * vField.a));
        // still water shows the sky, more so the flatter one looks at it
        vec3 eye = normalize(vViewPosition); float flat_ = 1. - saturate(dot(eye, normalize(vNormal))), mirror = vField.a * (.25 + .7 * flat_ * flat_ * flat_);
        diffuseColor.rgb *= 1. - .7 * mirror;
        if (uSnow < ${NONE}) {
          float deep = snowDeep(snowHigh(vViewPosition)); gWhite = snowOn(deep, 1., .5 + .25 * wide + .2 * rough * fine, 1. - .85 * vField.a);
          diffuseColor.rgb = mix(snowFaded(diffuseColor.rgb, deep), snowWhite(1. + .05 * wide), gWhite); mirror *= 1. - gWhite;
        }`,
      opaque_fragment: /* glsl */`outgoingLight += uHaze * mirror * .82;\n${HAZE}`,
    })
  }
  m.customProgramCacheKey = () => 'rice fields'
  return m
}

export interface GrassOwn {
  /** Where the person stands, and how much they press the grass down. */
  uFeet: { value: number[] }
  /** How far zero has moved, so that the wind goes on without a jump. */
  uMoved: { value: number[] }
}
/** Blades around the person. `reach`: metres from where and up to where they stand. At the far end they sink into the ground, so nobody sees where they end. */
export function grassMaterial(look: Look, own: GrassOwn, reach: { value: number[] }): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ side: DoubleSide }); own.uFeet.value[3] ??= 0
  const extra: Uniforms = { ...shared(look), ...own, uBorn: { value: 1 }, uFine: { value: 0 }, uNear: { value: 0 }, uEye: { value: [0, 0, 0] }, uReach: reach }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, extra)
    s.vertexShader = change(s.vertexShader, {
      common: `#include <common>\nattribute vec4 aBlade, aSpot, aLeaf; uniform vec4 uFeet; uniform vec2 uMoved, uReach; varying vec3 vTint; varying float vLeaf;\n${HEAD}\n${SNOW_LIES}`,
      beginnormal_vertex: 'vec3 objectNormal = normalize(vec3(aBlade.x * .35, 1., aBlade.y * .35));',
      begin_vertex: /* glsl */`
        vec2 spot = aSpot.xz + uMoved; float own = fract(sin(dot(aSpot.xz + uMoved, vec2(12.9898, 78.233))) * 437.585), away = distance(aSpot.xz, uFeet.xz);
        float a = own * 6.2832, c = cos(a), s = sin(a); mat2 turn = mat2(c, s, -s, c);
        // the edge is ragged: every tuft has its own distance at which it goes
        float rim = uReach.y * (.72 + .28 * own), stand = (1. - smoothstep(rim * .8, rim, away)) * (uReach.x > 0. ? smoothstep(uReach.x - 1.5, uReach.x + 1.5, away + own * 1.5) : 1.) * clamp((uMade - distance(aSpot.xz, uFrom)) / 25., 0., 1.);
        if (bare(aSpot.xz, .1)) stand = 0.;
        float high = aSpot.w * stand, t = aBlade.z; vec2 lean = turn * aBlade.xy * (.22 + .3 * own) * t * t * high;
        vec2 blow = uWind * gust(spot) * .055 * aLeaf.a * t * t * high + vec2(sin(uTime * 3.1 + spot.x * 2.3 + own * 5.), cos(uTime * 2.7 + spot.y * 2.1)) * .012 * min(length(uWind), 8.) * t * t * high;
        vec2 off = aSpot.xz - uFeet.xz; float feet = (1. - smoothstep(.18, .72, length(off))) * uFeet.w * step(abs(aSpot.y - uFeet.y), 1.2);
        vec3 transformed = vec3(aSpot.xyz); vec2 foot = turn * position.xz * (away > 12. ? 1. + away * .012 : 1.);
        transformed.xz += foot + lean + blow + normalize(off + 1e-3) * feet * t * high * .8; transformed.y += position.y * high * (1. - .72 * feet) - dot(blow, blow) / max(high, .05) * .3;
        if (high < .01) transformed = vec3(0., -1e4, 0.);
        vLeaf = 1.; vTint = aLeaf.rgb * .75 * mix(.42, 1.18, t) * (.88 + .24 * aBlade.w);`,
      // Snow covers it tuft by tuft, the last ones only look out a little. After everything else, so that without snow not even the rounding of a blade changes.
      project_vertex: /* glsl */`#include <project_vertex>
        if (uSnow < ${NONE}) {
          float deep = snowDeep(aSpot.y), gone = smoothstep(-1., .8, deep + (own - .5) * .9); vTint = snowFaded(vTint, deep) * (1. + .5 * clamp(deep + 1., 0., 1.) * t);
          gl_Position = gone > .97 ? vec4(2., 2., 2., 1.) : mix(gl_Position, projectionMatrix * modelViewMatrix * vec4(aSpot.x + foot.x, aSpot.y, aSpot.z + foot.y, 1.), gone);
        }`,
    })
    s.fragmentShader = change(s.fragmentShader, { common: `#include <common>\nvarying vec3 vTint; varying float vLeaf;\n#define leafy vLeaf\n${FRAGMENT}`, map_fragment: 'diffuseColor.rgb *= vTint;', normal_fragment_begin: NORMAL('vNormal'), lights_lambert_pars_fragment: LIGHT, opaque_fragment: HAZE })
  }
  m.customProgramCacheKey = () => 'grass'
  return m
}

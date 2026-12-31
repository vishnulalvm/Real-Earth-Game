/** Draws water: quiet ripples that move by themselves, the sky in it at a flat angle, the sun on it, and a shore that fades out where it gets shallow. */
import { DataTexture, LinearFilter, MeshLambertMaterial, RedFormat } from 'three'
import type { Drawn, Look } from '../world/parts'
import { blockOf, dress, shapeOf, type Fields, type Words } from './shade'
import { LEAST, MOST, THIN, WIDE, type WaterData } from './water.build'

const FIELDS: Fields = [['position', 'shorts', 0, 3], ['aAcross', 'shorts', 3, 1], ['normal', 'bytes', 0, 3], ['aKind', 'bytes', 3, 1]]
const WORDS: Words = {
  head: /* glsl */ `attribute float aAcross, aKind; varying float vAcross; flat varying float vKind; varying vec2 vAt, vIn; uniform vec4 uMap;`,
  place: /* glsl */ `
vAcross = aAcross / 1000.; vKind = floor(aKind + .5); vAt = (modelMatrix * vec4(position, 1.)).xz; vIn = position.xz * uMap.z + uMap.xy;
/* it fills from below */
if (uMade < 5e5) transformed.y -= (1. - smoothstep(0., 1., front(vAt))) * 1.6 / uMap.z;`,
  after: /* glsl */ `mvPosition.xyz *= 1. - min(.0006, .0002 + length(mvPosition.xyz) * .00002); gl_Position = projectionMatrix * mvPosition;`,
  inside: /* glsl */ `
varying float vAcross; flat varying float vKind; varying vec2 vAt, vIn; uniform sampler2D uDepth; uniform vec4 uMap; vec3 gUp; float gThin = 1.;
vec2 slope(vec2 p) { float e = .35, a = soft(p); return vec2(a - soft(p + vec2(e, 0.)), a - soft(p + vec2(0., e))) / e; }`,
  colour: /* glsl */ `
float line = step(7.5, vKind), kind = vKind - 8. * line, away = length(vViewPosition), depth = 1.;
if (line < .5) { depth = texture2D(uDepth, (vIn / uMap.w * (float(textureSize(uDepth, 0).x) - 1.) + .5) / float(textureSize(uDepth, 0).x)).r * ${MOST - LEAST}. + ${LEAST}.; } else depth = (1. - abs(vAcross)) * 1.4 + .1 * soft(vAt * 1.7) - .05;
bool field = kind > 4.5; if (field) depth = max(depth, .12);
float calm = kind > .5 && kind < 1.5 || field ? .55 : 1., here = 1. - smoothstep(60., 700., away);
vec2 wind_ = vec2(uTime * .35, uTime * .22), s = slope(vAt * .32 + wind_ * .5) * .05 + (slope(vAt * 1.3 - wind_ * 1.4) * .055 + slope(vAt.yx * 3.4 + wind_ * 2.2) * .04) * here; if (kind > 1.5 && kind < 2.5) s += slope(vAt * .08 + wind_ * .3) * .09;
gUp = normalize(vec3(s.x * calm, 1., s.y * calm));
/* brown-green rivers, darker ponds, blue sea; paler over the ground near the shore */
vec3 deep = kind < .5 ? vec3(.040, .062, .046) : kind < 1.5 ? vec3(.030, .052, .040) : kind < 2.5 ? vec3(.012, .060, .085) : vec3(.055, .062, .042), low = field ? vec3(.10, .095, .05) : kind > 1.5 && kind < 2.5 ? vec3(.10, .20, .19) : vec3(.12, .115, .075);
diffuseColor.rgb = mix(low, deep, smoothstep(.0, 1.7, depth)) * (.9 + .2 * soft(vAt * .05));
gThin = smoothstep(.0, field ? .1 : .28, depth); diffuseColor.a = gThin * mix(.72, .97, smoothstep(.1, 1.1, depth)) * uBorn;
float glint = 0.; if (uMade < 5e5) { float t = front(vAt); diffuseColor.a *= smoothstep(0., .4, t); glint = smoothstep(0., .3, t) * (1. - smoothstep(.4, 1., t)); }
if (diffuseColor.a < .01) discard;`,
  glow: `totalEmissiveRadiance += vec3(.6, .85, 1.) * glint * .5;`,
  end: /* glsl */ `{
  vec3 to = normalize(cameraPosition - vec3(vAt.x, cameraPosition.y - 1., vAt.y)), eye = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz); float f = .03 + .97 * pow(1. - clamp(dot(eye, gUp), 0., 1.), 5.);
  vec3 r = reflect(-eye, gUp); r.y = abs(r.y); vec3 sky = uHaze * mix(vec3(1.), vec3(.42, .60, .86), smoothstep(.02, .7, r.y));
  float shine = pow(max(dot(r, uSun), 0.), 420.) * 5. + pow(max(dot(r, uSun), 0.), 40.) * .12;
  outgoingLight = mix(outgoingLight, sky, f) + vec3(1., .94, .82) * shine * (1. - .85 * uNight) * smoothstep(-.02, .08, uSun.y); diffuseColor.a = max(diffuseColor.a, gThin * f * uBorn * step(.02, diffuseColor.a));
}`,
}

export function drawWater(data: WaterData, look: Look): Drawn {
  const born = { value: 1 }, free: (() => void)[] = [], none = new DataTexture(new Uint8Array([255]), 1, 1, RedFormat), map = data.depth ? new DataTexture(data.depth as Uint8Array<ArrayBuffer>, data.n, data.n, RedFormat) : none
  map.minFilter = map.magFilter = LinearFilter; map.unpackAlignment = 1; map.needsUpdate = true
  const blocks = data.parts.map((p) => {
    if (!p) return null
    const material = new MeshLambertMaterial({ transparent: true }), shape = shapeOf(p, WIDE, THIN, FIELDS)
    dress(material, 'water', look, 'water', born, { uDepth: { value: map }, uMap: { value: [p.at[0], p.at[2], p.scale, data.side] } }, WORDS)
    free.push(() => { shape.main.dispose(); material.dispose() }); return blockOf(p, shape, material, (m) => { m.receiveShadow = true; m.renderOrder = -1 }).block
  })
  return { blocks, born, dispose: () => { map.dispose(); none.dispose(); for (const f of free) f() } }
}

/**
 * Snow that lies, for every material of the land: ground, roads, roofs and plants ask the same words, so nobody sees where one goes over into the other.
 * It is one uniform and no program of its own: when it begins to snow nothing has to be translated. Whoever uses it asks first `if (uSnow < NONE)`, so without snow it costs next to nothing.
 */
import { NO_SNOW } from '../world/parts'

/** Metres below the snow line where there is none any more, and above it where all is white. */
export const SNOW_RANGE = 150
/** What stands behind `uSnow <`: from there on up there is no snow anywhere. */
export const NONE = (NO_SNOW * 0.9).toFixed(1)

/** How much lies there. For both shaders. */
export const SNOW_LIES = /* glsl */ `
uniform float uSnow;
/* -1 and less: nothing, 0: half and half, 1 and more: everything, and the higher the deeper */
float snowDeep(float high) { return (high - uSnow) / ${SNOW_RANGE.toFixed(1)}; }
/* 0..1. up: 1 level, 0 upright. lumps: chance around .5, it breaks the edge up into patches. holds: 1 open ground, 0 nothing stays there. Deep snow also holds where it is a bit steeper. */
float snowOn(float deep, float up, float lumps, float holds) {
  float n = clamp(lumps, 0., 1.), edge = .6 - .08 * clamp(deep * .12, 0., 1.);
  return smoothstep(n - .14, n + .14, .5 + .65 * deep) * smoothstep(edge - .14, edge + .14, up + (n - .5) * .3) * holds;
}
/* what looks out of the snow, or lies just below it, has the brown and grey green of winter, whatever the time of the satellite picture */
vec3 snowFaded(vec3 c, float deep) { return mix(c, dot(c, vec3(.2126, .7152, .0722)) * vec3(1.2, .98, .66), .72 * clamp(deep + 1.1, 0., 1.)); }`

/** How it looks. Only for the fragment shader, after uNight. gWhite: how much of this point is snow. */
export const SNOW_LOOK = /* glsl */ `
float gWhite = 0.;
/* What is up, and the height above the sea of this point, from what each shader has anyway. Handing the height over from the corners instead cost a millisecond, also without snow: there are a million of them. */
vec3 snowUp() { return (viewMatrix * vec4(0., 1., 0., 0.)).xyz; }
float snowHigh(vec3 toEye) { return cameraPosition.y - dot(toEye, snowUp()); }
vec3 snowWhite(float tone) { return vec3(.71, .735, .77) * tone * mix(vec3(1.), vec3(.6, .72, 1.), uNight); }
/* where only the sky shines on it, it is blue, and not green like the meadow that shines back in the light of the scene */
vec3 snowLight(vec3 all, vec3 sky, float white) { return all + white * .75 * (dot(sky, vec3(.2126, .7152, .0722)) * vec3(.8, .98, 1.24) - sky); }`

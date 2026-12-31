/** Pieces of shader code that the parts of the Earth share, so that ground, tiles and clouds stand in the same light. */

/** Noise on the sphere. Whole numbers are mixed instead of sines, so every graphics card gives the same clouds. */
export const NOISE = /* glsl */`
uvec3 mixed(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 slope(ivec3 c){ return vec3(mixed(uvec3(c + 40000))) * (2. / 4294967295.) - 1.; }
/** x: the value, about -0.6 to 0.6. yzw: how it rises. */
vec4 noised(vec3 x){
  vec3 f = floor(x), w = x - f; ivec3 i = ivec3(f);
  vec3 u = w * w * w * (w * (w * 6. - 15.) + 10.), du = 30. * w * w * (w * (w - 2.) + 1.);
  vec3 ga = slope(i), gb = slope(i + ivec3(1,0,0)), gc = slope(i + ivec3(0,1,0)), gd = slope(i + ivec3(1,1,0)), ge = slope(i + ivec3(0,0,1)), gf = slope(i + ivec3(1,0,1)), gg = slope(i + ivec3(0,1,1)), gh = slope(i + ivec3(1,1,1));
  float a = dot(ga, w), b = dot(gb, w - vec3(1,0,0)), c = dot(gc, w - vec3(0,1,0)), d = dot(gd, w - vec3(1,1,0)), e = dot(ge, w - vec3(0,0,1)), f1 = dot(gf, w - vec3(1,0,1)), g = dot(gg, w - vec3(0,1,1)), h = dot(gh, w - vec3(1,1,1));
  return vec4(a + u.x*(b-a) + u.y*(c-a) + u.z*(e-a) + u.x*u.y*(a-b-c+d) + u.y*u.z*(a-c-e+g) + u.z*u.x*(a-b-e+f1) + u.x*u.y*u.z*(-a+b+c-d+e-f1-g+h),
    ga + u.x*(gb-ga) + u.y*(gc-ga) + u.z*(ge-ga) + u.x*u.y*(ga-gb-gc+gd) + u.y*u.z*(ga-gc-ge+gg) + u.z*u.x*(ga-gb-ge+gf) + u.x*u.y*u.z*(-ga+gb+gc-gd+ge-gf-gg+gh)
    + du * (vec3(b-a, c-a, e-a) + u.yzx*vec3(a-b-c+d, a-c-e+g, a-b-e+f1) + u.zxy*vec3(a-b-e+f1, a-b-c+d, a-c-e+g) + u.yzx*u.zxy*(-a+b+c-d+e-f1-g+h)));
}
float noise(vec3 x){ return noised(x).x; }
float layers(vec3 p, int n){ float sum = 0., part = .5; for (int i = 0; i < n; i++) { sum += part * noised(p).x; p = p * 2.03 + 17.3; part *= .53; } return sum; }`

/** The ray through each point of the screen, for round things that are reckoned instead of built: so their edge is smooth at any size. */
export const RAY_VERTEX = /* glsl */`
uniform mat4 uUnproject; uniform mat3 uFacing; varying vec3 vRay;
void main(){ vec4 p = uUnproject * vec4(position.xy, 1., 1.); vRay = uFacing * (p.xyz / p.w); gl_Position = vec4(position.xy, 0., 1.); }`

export const LIGHT = /* glsl */`
precision highp float; precision highp samplerCube;
uniform vec3 uSun; uniform float uOpen, uCloudy, uNear, uMoon; uniform samplerCube uClouds; uniform mat3 uDrift;
#define TURN 6.28318531
float cloudAt(vec3 n){ return texture(uClouds, uDrift * n).r; }
/** Sunlight where the sun stands s = sine of its height: soft over the edge of the day, and a little warm there. */
vec3 sunlight(float s){
  vec3 warm = mix(vec3(1., .60, .38), vec3(1.), smoothstep(-.05, .22, s));
  return warm * (smoothstep(-.09, .2, s) * .34 + pow(clamp(s, 0., 1.), .8) * .86);
}
float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
/** The ground as one sees it: day, sea with the mirrored sun, shadow of the clouds, lights at night. All linear. */
vec3 litGround(vec3 day, vec3 night, float water, vec3 n, vec3 eye){
  float s = dot(n, uSun); vec3 side = uSun - n * s, light = sunlight(s);
  float shade = cloudAt(normalize(n + side * min(.0035 / max(s, .12), .016))) * uCloudy;
  vec3 c = day * light * (1. - .55 * shade);
  float m = max(dot(n, normalize(uSun + eye)), 0.);
  c += water * vec3(1., .96, .88) * (pow(m, 420.) * .20 + pow(m, 60.) * .055) * (1. - .8 * uNear) * light * (1. - .8 * shade);
  float dark = smoothstep(.06, -.13, s);
  // The picture of the lights is coarse: near the ground it would be large yellow squares. There the moon shines on the sharp tiles instead.
  return c + night * dark * (1. - uMoon) + day * vec3(.42, .62, 1.) * mix(.022, .30, uMoon) * (1. - .4 * shade) * dark;
}
/** The colours of the large picture: a little lighter and softer than NASA's raw ones, the sea a clear deep blue. */
vec3 softDay(vec3 c, out float water){
  float most = max(c.r, c.g * .95); water = smoothstep(1.15, 1.7, (c.b + .0004) / (most + .0008)) * (1. - smoothstep(.25, .5, c.g));
  vec3 land = pow(c, vec3(.83)) * 1.14; land = mix(vec3(lum(land)), land, .90 * (1. - .75 * smoothstep(.45, .75, c.g)));
  vec3 sea = c * vec3(.62, .84, .74) + vec3(.0008, .0035, .010);
  return mix(land, sea, water);
}
/** The height in which the air gets much thinner. About 3 times the real one: else the blue edge would be thinner than one point of the screen. */
const float HIGH = .0040;
const vec3 BLUE = vec3(.040, .098, .235);
/** Light that the air sends to the eye. air: how much of it lies on the way, 1 = straight down. Blue is lost first on a long way, so the edge of the day is warm. */
vec3 airLight(float air, float s, vec3 d){
  vec3 left = exp(-BLUE * .5 / (max(s, 0.) + .10)) * smoothstep(-.16, .16, s);
  return (1. - exp(-BLUE * air * .34)) * left * (.74 + .5 * pow(max(dot(d, uSun), 0.), 3.));
}
/** Something on the Earth, seen through the air. d: from the eye to it. */
vec3 throughAir(vec3 c, vec3 n, vec3 d){
  float m = max(-dot(n, d), 0.), air = 2. / (m + sqrt(m * m + 8. * HIGH / 3.14159));
  // From close by there is less air in between.
  return c * exp(-BLUE * air * .26) + airLight(air, dot(n, uSun), d) * (1. - .8 * uNear);
}
vec3 townLights(vec3 c){ float l = max(c.r - .006, 0.) * smoothstep(.0, .045, c.r - c.b * .84); return vec3(1., .66, .33) * l * .85 + vec3(1., .86, .66) * l * l * .55; }
vec2 onMap(vec3 n){ return vec2(atan(-n.z, n.x) / TURN + .5, .5 - asin(clamp(n.y, -1., 1.)) / (TURN * .5)); }
/** How the place on the map changes from point to point. Reckoned from the direction, so that there is no seam where the map begins again. */
vec2 mapSlope(vec3 n, vec3 d){ float r = max(dot(n.xz, n.xz), 1e-6); return vec2((n.z * d.x - n.x * d.z) / r / TURN, -d.y / max(sqrt(r), 1e-3) / (TURN * .5)); }`

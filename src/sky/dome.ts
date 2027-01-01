/** The picture of the sky behind everything: air, sun, moon, stars and clouds, in one shader. */
import { BackSide, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, Matrix3, Mesh, RGBAFormat, ShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4, type Texture } from 'three'
import { HIGH, WIDE } from './air'
import { SHADE_GLSL, type Shade } from './shade'

const uniformsFor = (air: DataTexture, haze: { value: Color }) => ({
  uAir: { value: air }, uHaze: haze, uSun: { value: new Vector3(0, 1, 0) }, uMoon: { value: new Vector3(0, -1, 0) }, uStars: { value: new Matrix3() },
  /** How bright the sun's disc is, how much of the stars is seen, and how bright the moon. */
  uDisc: { value: new Color() }, uStarry: { value: 0 }, uMoonlit: { value: 0 },
  /** The light on the thin high clouds, from the sun or moon and from the sky. */
  uLit: { value: new Color() }, uSoft: { value: new Color() },
  /** Two paintings of the heaped clouds, where the camera was among the clouds in each, and how far the second one has come in. */
  uHeapA: { value: null as Texture | null }, uHeapB: { value: null as Texture | null }, uWasA: { value: new Vector4() }, uWasB: { value: new Vector4() }, uTurn: { value: 0 },
  /** Where the camera is over the land; height of the clouds' undersides and how thick they are; how far one sees. */
  uEye: { value: new Vector3() }, uLayer: { value: new Vector2(900, 700) }, uSight: { value: 30_000 }, uHigh: { value: 0.4 }, /** 0 single threads of high cloud .. 1 they close into one milky sheet. */ uVeil: { value: 0 }, uThere: { value: 1 },
  uFlash: { value: 0 }, uFlashAt: { value: new Vector3(0, 0, 1) }, uTime: { value: 0 },
})
export interface Dome { mesh: Mesh; uniforms: ReturnType<typeof uniformsFor>; /** Puts a new table of the air into the picture. */ air: (table: Float32Array) => void; dispose: () => void }

const FRAGMENT = /* glsl */ `varying vec3 vDir;
uniform sampler2D uAir; uniform vec3 uHaze, uSun, uMoon, uDisc, uLit, uSoft, uEye, uFlashAt; uniform sampler2D uHeapA, uHeapB; uniform vec4 uWasA, uWasB; uniform float uTurn; uniform mat3 uStars; uniform vec2 uLayer;
uniform float uStarry, uMoonlit, uSight, uHigh, uVeil, uThere, uFlash, uTime; ${SHADE_GLSL}
vec3 airAt(vec3 d){
  float side = acos(clamp(dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), -1., 1.)) * .3183099, h = sqrt(asin(clamp(d.y, 0., 1.)) * .6366198);
  return texture2D(uAir, (vec2(side, h) * vec2(${WIDE - 1}., ${HIGH - 1}.) + .5) / vec2(${WIDE}., ${HIGH}.)).rgb; }
float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec4 lots(vec3 p){ vec4 q = fract(vec4(p.xyzx) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
vec3 stars(vec3 d, float dot1){
  vec3 s = uStars * d, sum = vec3(0.);
  // two layers of cells: a few bright stars, many faint ones. Each cell holds at most one
  for (int k = 0; k < 2; k++) {
    float n = k == 0 ? 34. : 90.; vec3 q = s * n, c = floor(q); vec4 r = lots(c + float(k) * 57.);
    if (r.w > (k == 0 ? .11 : .1)) continue;
    vec3 at = normalize(c + .2 + .6 * r.xyz); float away = length(cross(at, s)), wide = max(k == 0 ? .0015 : .0011, dot1 * (k == 0 ? 1.5 : 1.1));
    float bright = (k == 0 ? .4 + 1.3 * r.w * r.w * 82. : .5 * (.3 + r.y)) * (.86 + .14 * sin(uTime * (2. + 3. * r.x) + r.y * 40.));
    sum += mix(vec3(1., .83, .68), vec3(.75, .86, 1.), r.z) * bright * smoothstep(wide, wide * .25, away);
  }
  // the Milky Way
  float band = dot(s, normalize(vec3(-.87, -.2, .46))), dust = textureLod(uCloudMap, s.xy * .7 + s.z * .4, 1.).r;
  return sum + vec3(.62, .7, 1.) * exp(-band * band * 22.) * smoothstep(.3, .8, dust) * .05; }
vec3 moon(vec3 d, vec3 under){
  float wide = .0085, near = dot(d, uMoon); vec3 c = under + vec3(.5, .62, .9) * uMoonlit * (pow(max(near, 0.), 900.) * .16 + pow(max(near, 0.), 60.) * .035);
  if (near < .999) return c;
  vec3 r = normalize(cross(vec3(0., 1., 0.), uMoon)), u = cross(uMoon, r); vec2 p = vec2(dot(d, r), dot(d, u)) / wide; float l = length(p); if (l > 1.1) return c;
  vec3 n = r * p.x + u * p.y - uMoon * sqrt(max(0., 1. - l * l)); float spots = textureLod(uCloudMap, p * .11 + .37, 2.).r;
  float day = smoothstep(-.08, .25, dot(n, uSun)) * mix(1., .62, smoothstep(.42, .6, spots));
  return mix(c, max(c, vec3(1., .97, .9) * day * .95 * uMoonlit + under * .6), smoothstep(1.05, .93, l)); }
/** The heaped clouds are painted beforehand, see clouds.ts. Since then they drifted on and the camera moved: so each picture is asked for the point of the clouds that is now in this direction. */
vec4 heaped(vec3 d){
  float h = max(uLayer.x - uEye.y, 60.); vec2 far = d.xz / (d.y + .011) * h; vec4 sum = vec4(0.);
  for (int i = 0; i < 2; i++) {
    vec4 was = i == 0 ? uWasA : uWasB; vec2 o = far + (uEye.xz - uCloudAt.xy) - was.xy; float t = length(vec3(o, h)); vec3 q = vec3(o.x, h - .011 * t, o.y) / t;
    vec2 uv = vec2(atan(q.z, q.x) * .15915494, pow(asin(clamp(q.y, 0., 1.)) * .6366198, .625)); sum += (i == 0 ? textureLod(uHeapA, uv, 0.) * (1. - uTurn) : textureLod(uHeapB, uv, 0.) * uTurn);
  }
  return sum; }
void main(){
  vec3 d = normalize(vDir); float dither = grain(gl_FragCoord.xy); vec3 c = uHaze;
  if (d.y > -.002) {
    vec3 air = airAt(d); c = air; float s = max(dot(d, uSun), 0.), k = 1. / (d.y + .011);
    if (uStarry > .01) c += stars(d, length(fwidth(d))) * uStarry * smoothstep(.0, .22, d.y);
    if (uMoonlit > .01) c = moon(d, c);
    // the sun's disc, and the glare around it that an eye sees
    c += uDisc * (smoothstep(.99993, .999965, s) * 3. + pow(s, 2600.) * .6 + pow(s, 260.) * .2 + pow(s, 24.) * .07);
    if (uThere > .01) {
      float far = exp(-max(uLayer.x - uEye.y, 60.) * k / uSight);
      float thin = textureLod(uCloudMap, (uEye.xz - uCloudAt.xy * .6 + d.xz * k * 7000.) / 34000., clamp(log2(k * .12), 0., 5.)).b;
      float a = smoothstep(.34 - .5 * uVeil, 1.05 - .35 * uVeil, thin) * uHigh * uThere * smoothstep(.02, .16, d.y) * sqrt(far); c = mix(c, max(c, uLit * (.85 + .5 * pow(s, 8.)) + uSoft * .6), a * .8);
      vec4 heap = heaped(d) * uThere; heap.rgb += vec3(.75, .82, 1.) * uFlash * (.25 * heap.a + 1.4 * heap.r) * exp(-3.2 * (1. - dot(d, uFlashAt))); c = c * (1. - heap.a) + mix(air * heap.a, heap.rgb, far);
      // a flash also lights the air under the clouds
      c += vec3(.6, .7, 1.) * uFlash * .22 * exp(-2.2 * (1. - dot(d, uFlashAt)));
    }
    c = mix(uHaze, c, smoothstep(-.001, .045, d.y));
  }
  gl_FragColor = vec4(c + (dither - .5) / 220. * (.25 + sqrt(max(c, 0.))), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function makeDome(shade: Shade, haze: { value: Color }): Dome {
  const half = new Uint16Array(WIDE * HIGH * 4), air = new DataTexture(half, WIDE, HIGH, RGBAFormat, HalfFloatType); air.minFilter = air.magFilter = LinearFilter
  const own = uniformsFor(air, haze), one = DataUtils.toHalfFloat(1)
  const material = new ShaderMaterial({
    // drawn after all solid things and as far away as possible: so only what is really seen of the sky costs anything
    uniforms: { ...own, ...shade }, side: BackSide, depthWrite: false, fog: false, fragmentShader: FRAGMENT,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.);
      #ifdef USE_REVERSED_DEPTH_BUFFER
      gl_Position = vec4(p.xy, 0., p.w);
      #else
      gl_Position = p.xyww;
      #endif
    }`,
  })
  const mesh = new Mesh(new SphereGeometry(1, 32, 24), material); mesh.frustumCulled = false; mesh.renderOrder = 900; mesh.name = 'sky'; mesh.matrixAutoUpdate = false
  return {
    mesh, uniforms: own,
    air: (table) => { for (let i = 0; i < WIDE * HIGH; i++) { for (let k = 0; k < 3; k++) half[i * 4 + k] = DataUtils.toHalfFloat(table[i * 3 + k]!); half[i * 4 + 3] = one } air.needsUpdate = true },
    dispose: () => { mesh.geometry.dispose(); material.dispose(); air.dispose() },
  }
}

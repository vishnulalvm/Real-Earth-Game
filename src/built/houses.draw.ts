/** Draws houses. All that is fine is in the shader: windows with frames and bars, doors, shutters of shops, rows of tiles, stains of rain. From afar it goes over into its mean, so nothing flickers. */
import { DoubleSide, MeshDepthMaterial, MeshLambertMaterial, Vector3, type Mesh } from 'three'
import type { Drawn, Look } from '../world/parts'
import { AMOUNTS } from '../visit/device'
import { STEP, THIN, WIDE, type HouseData } from './houses.build'
import { REGIONS } from './regions'
import { blockOf, colours, dress, shapeOf, type Fields, type Words } from './shade'

const FIELDS: Fields = [['position', 'shorts', 0, 3], ['aPlace', 'shorts', 0, 4], ['aHome', 'shorts', 4, 4], ['aLast', 'shorts', 8, 1], ['normal', 'bytes', 0, 3], ['aOf', 'bytes', 0, 4], ['aWall', 'bytes', 4, 4]]
/** Metres from the camera within which porches, sunshades and tanks are drawn. */
const FINE = AMOUNTS.porches

const HEAD = /* glsl */ `
attribute vec4 aPlace, aHome, aOf, aWall; attribute float aLast;
varying vec2 vWall; flat varying vec4 vIs; flat varying vec4 vHow; varying float vBase;`
/** The whole house grows by its own middle, a bit too high once, and is not there at all before. Some are a little later than others. */
const PLACE = /* glsl */ `
float seed = floor(aPlace.w / 64.), late = fract(seed * .6180), up;
{ vec2 at = (modelMatrix * vec4(aHome.x, aHome.z, aHome.y, 1.)).xz; float t = uMade > 5e5 ? 1. : clamp((uMade - late * 24. - distance(at, uFrom)) / 40., 0., 1.); t = min(t, clamp(uBorn * 1.5 - late * .5, 0., 1.)); up = t; float k = t - 1.; k = 1. + 2.3 * k * k * k + 1.3 * k * k; transformed.y = aHome.z + (transformed.y - aHome.z) * k; }
vWall = vec2(aHome.w, aLast); vIs = vec4(floor(aOf.w + .5), aWall.w, seed, mod(aPlace.w, 64.)); vHow = vec4(aWall.x * ${STEP.wide}, aWall.y * ${STEP.high}, aWall.z, 0.); vBase = transformed.y - aHome.z;`
const AFTER = `if (up <= 0.) gl_Position = vec4(2., 2., 2., 1.);`

const INSIDE = /* glsl */ `
varying vec2 vWall; flat varying vec4 vIs; flat varying vec4 vHow; varying float vBase;
uniform vec3 uWalls[16], uTiles[4], uMetal[4], uFlat, uFoot, uFrame, uWood; uniform vec4 uWays;
float gGlass = 0., gLit = 0., gShine = 0., gSky = 0., gLedge = 0.;
/* how much of a point lies within half a width: soft over one point of the screen */
float in1(float x, float half_, float w) { return clamp((half_ - abs(x)) / max(w, 1e-4) + .5, 0., 1.); }
float in2(vec2 p, vec2 half_, vec2 w) { return in1(p.x, half_.x, w.x) * in1(p.y, half_.y, w.y); }
vec3 wallColour(float seed) { return uWalls[int(mod(vIs.y, 16.))] * (.94 + .1 * fract(seed * .37)); }
vec3 wall() {
  float seed = vIs.z, wide = vHow.x, high = vHow.y, flags = floor(vIs.y / 16.); bool front_ = mod(flags, 2.) > .5, shop = mod(floor(flags / 2.), 2.) > .5, plain = flags > 3.5;
  vec2 m = vec2(vWall.x / ${STEP.bay}. * wide, vWall.y / ${STEP.metre}.), w = max(fwidth(m), vec2(1e-4)); float far = max(w.x, w.y), near = 1. - smoothstep(.03, .22, far);
  vec3 paint = wallColour(seed), c = paint;
  /* stains: dust from below, rain from above, and slow clouds of older paint */
  float cloud = soft(m * vec2(.55, .4) + seed), streak = soft(vec2(m.x * 5. + seed, m.y * .35));
  c *= .93 + .12 * cloud; c = mix(c, c * vec3(.80, .76, .70), (1. - smoothstep(.1, 1.1, m.y + cloud * .5)) * .6 + smoothstep(.62, .95, streak) * .22 * uWays.x);
  if (m.y < .0) c = mix(uFoot, paint * .62, smoothstep(-.35, -.9, m.y) * .75) * (.85 + .3 * soft(m * 3.));
  c = mix(c, uFoot, in1(m.y - .2, .2, w.y) * .55 * uWays.x);
  if (wide < .1 || m.y < -.02) return c;
  float bay = floor(vWall.x / ${STEP.bay}.), level_ = floor(m.y / high), many = vIs.w; vec2 p = vec2((fract(vWall.x / ${STEP.bay}.) - .5) * wide, m.y - level_ * high);
  if (level_ >= many) return c * .97;
  float luck = dice(vec2(bay + 3., level_ * 7. + seed)), luck2 = dice(vec2(bay * 5. + 11., level_ + seed * 1.7)); bool door = front_ && level_ < .5 && abs(bay + 1. - vHow.z) < .5;
  /* the edge of the floors between two storeys */
  float line = in1(p.y - .04, .09, w.y) * step(.5, level_); c = mix(c, paint * 1.06, line * .7); c *= 1. - .18 * in1(p.y + .1 - high * step(.5, 1. - level_) * 0., .05, w.y) * step(.5, level_);
  if (shop && front_ && level_ < .5) {
    /* shutters, some of them up, and a painted board over them */
    float top = min(2.6, high - .55), half_ = wide * .5 - .14, gate = in2(p - vec2(0., top * .5), vec2(half_, top * .5), w); bool open = luck < .55;
    float rib = .5 + .5 * cos(p.y * 62.); rib = mix(.5, rib, 1. - smoothstep(.012, .05, w.y));
    vec3 metal = mix(vec3(.30, .34, .36), mix(vec3(.05, .16, .26), vec3(.26, .10, .06), step(.5, luck2)), step(.4, luck2)) * (.72 + .4 * rib);
    vec3 room = mix(vec3(.030, .026, .022), vec3(.16, .12, .08), smoothstep(.3, 1.6, p.y) * (.35 + .65 * step(.45, dice(floor(vec2(p.x * 3.2, p.y * 2.6)) + seed)) * near));
    c = mix(c, open ? room : metal, gate); if (open) gLit += gate * .8 * smoothstep(.2, 2., p.y);
    float board = in2(p - vec2(0., top + .27), vec2(wide * .5, .22), w); vec3 sign_ = .5 + .5 * cos(6.28 * (luck2 * .9 + vec3(.02, .36, .62))); sign_ = mix(mix(vec3(dot(sign_, vec3(.33))), sign_, .55) * .34, vec3(.55), step(.7, luck));
    float letters = step(.42, soft(vec2(p.x * 9. + seed, floor(p.y * 7.) * 3.))) * in2(p - vec2(0., top + .27), vec2(wide * .36, .09), w) * near;
    if (uWays.x > .5 || luck2 > .4) c = mix(c, mix(sign_, vec3(.8, .78, .7), letters * .8), board);
    return c;
  }
  bool has = door || luck < (plain ? .25 : front_ ? .92 : uWays.z > .5 ? .8 : .66); if (!has) return c;
  bool tall = uWays.z > .5, balcony = front_ && level_ > .5 && (tall ? fract(seed * .23) < .5 : fract(seed * .31) < .35);
  vec2 half_ = door ? vec2(.52, 1.05) : tall ? vec2(min(.56, wide * .3), balcony || luck2 < .4 ? 1.02 : .84) : vec2(min(wide * .3, .5 + .28 * fract(seed * .13)), .6);
  float mid = door ? 1.05 : tall ? min(half_.y + (balcony ? .1 : .5), high * .5) : min(1.56, high * .52); if (balcony && !tall) { half_.y = 1.; mid = 1.02; }
  vec2 q = p - vec2(0., mid); float hole = in2(q, half_, w), rim = in2(q, half_ + .075, w);
  /* a shadow of the sunshade or of the reveal above, a sill below */
  c *= 1. - .3 * in2(q - vec2(.05, half_.y * .2 + .1), half_ + vec2(.12, .1), w * 2.) * (1. - rim);
  vec3 frame = door ? uFrame * .8 : uWays.y > .5 && luck2 < .0 ? vec3(.8) : uFrame;
  c = mix(c, frame, rim * (1. - hole)); gLedge = in2(q + vec2(0., half_.y + .11), vec2(half_.x + .12, .045), w); c = mix(c, paint * 1.12, gLedge);
  if (door) {
    float panel = in2(vec2(abs(q.x) - .26, abs(q.y) - .5), vec2(.17, .38), w); c = mix(c, uFrame * (.75 + .25 * soft(vec2(q.x * 30., q.y * 3.))) * mix(1., .72, panel * near), hole); return c;
  }
  /* glass: dark, with a little sky in its upper half and a curtain now and then */
  float sky = smoothstep(-.6, .8, q.y / half_.y + luck - .5); vec3 glass = mix(vec3(.018, .022, .026), vec3(.10, .13, .16), sky * .8); glass = mix(glass, vec3(.30, .27, .22), step(.72, luck2) * .55 * step(abs(q.x), half_.x));
  float bars = max(in1(q.x, .025, w.x), in1(abs(q.x) - half_.x * .5, .012, w.x) * uWays.y); bars = max(bars, tall ? in1(q.y - half_.y * .45, .02, w.y) : 0.);
  if (uWays.y > .5) bars = max(bars, .75 * (1. - smoothstep(.02, .09, w.y)) * in1(fract(q.y * 7.) - .5, .07, w.y * 7.));
  float shut = !tall && uWays.x > .5 && fract(luck * 7.) < .3 ? 1. : 0.; vec3 leaf = uFrame * (.9 + .35 * in1(fract(q.y * 12.) - .5, .3, w.y * 12.) * near);
  c = mix(c, mix(mix(glass, frame * .9, bars), leaf, shut * step(q.x, 0.) ), hole);
  gGlass = hole * (1. - bars) * (1. - shut); gLit += hole * (1. - bars * .7) * step(.42, fract(luck * 13.7 + luck2)) * (.7 + .5 * luck);
  if (tall && fract(seed * .41) < .55) { /* wooden shutters folded back at both sides */
    float leaves = in2(vec2(abs(q.x) - half_.x - .26, q.y), vec2(.2, half_.y), w); vec3 s = mix(vec3(.42, .43, .42), vec3(.16, .22, .22), step(.7, fract(seed * .7))) * (.8 + .3 * in1(fract(q.y * 14.) - .5, .3, w.y * 14.) * near); c = mix(c, s, leaves); }
  if (balcony) { float rail = in2(p - vec2(0., .52), vec2(half_.x + .3, .5), w), rod = max(in1(fract(p.x * 8.) - .5, .11, w.x * 8.), max(in1(p.y - .98, .03, w.y), in1(p.y - .06, .05, w.y))); rod = mix(rod, .35, smoothstep(.03, .12, w.x)); c = mix(c, tall ? vec3(.025) : vec3(.6, .58, .53), rail * rod); gGlass *= 1. - rail * rod; }
  return c;
}
/* like in1 for something that comes again after so many metres: from afar its mean, so that nothing flickers */
float again(float x, float half_, float every, float w) { return mix(in1(x, half_, w), min(1., 2. * half_ / every), smoothstep(.3, .8, w / every)); }
/* Towers: glass on every floor. Five ways of building them, and five tints of glass. */
vec3 tower() {
  float seed = vIs.z, wide = max(vHow.x, .1), high = vHow.y, many = vHow.z * 2.; vec2 cell = vec2(vWall.x / ${STEP.bay}., vWall.y / 128.), m = cell * vec2(wide, high), w = max(fwidth(m), vec2(1e-4));
  float bay = floor(cell.x), level_ = floor(cell.y), way = floor(fract(seed * .3819) * 5.), near = 1. - smoothstep(.12, .5, max(w.x / wide, w.y / high)); vec2 p = vec2((fract(cell.x) - .5) * wide, fract(cell.y) * high);
  vec3 paint = mix(wallColour(seed), vec3(.56, .57, .58), .25 + .4 * fract(seed * .217)), c = paint * (.95 + .08 * soft(m * vec2(.3, .12) + seed));
  if (m.y < 0.) return mix(uFoot, paint * .7, .5);
  /* the wall around the roof, and a floor for machines below it */
  if (level_ >= many) return c;
  if (level_ > many - 1.5 && way != 2.) return c * mix(.62, .55 + .3 * step(.5, fract(p.y * 4.)), near);
  bool lobby = level_ < .5, home = way == 3. && !lobby;
  float base = lobby ? .12 : way == 0. ? .95 : way == 1. ? .5 : way == 2. ? .0 : way == 3. ? .08 : .6, top = lobby ? high - .6 : way == 0. ? high - .4 : way == 1. ? high - .3 : way == 2. ? high : way == 3. ? high - .34 : high - .2;
  float every = way == 4. ? wide * .5 : wide, pier = min(lobby ? .2 : way == 1. ? .3 : way == 4. ? .2 : 0., every * .16), side_ = (.5 - abs(fract(cell.x * wide / every) - .5)) * every;
  float g = again(p.y - (base + top) * .5, (top - base) * .5, high, w.y); if (pier > 0.) g *= 1. - again(side_, pier, every, w.x);
  if (home) g *= mix(step(.5, mod(bay + floor(seed), 3.)), .67, 1. - near);
  /* glass: the lower floors show the town, the upper ones the sky; panes differ a little, some have a blind */
  float pick = floor(fract(seed * .7071) * 5.), luck = dice(vec2(bay + 3., level_ * 7. + seed)), rise = clamp(m.y / max(many * high, 1.), 0., 1.);
  vec3 tint = pick < 1. ? vec3(.095, .15, .19) : pick < 2. ? vec3(.085, .14, .135) : pick < 3. ? vec3(.15, .125, .095) : pick < 4. ? vec3(.115, .125, .135) : vec3(.055, .095, .155);
  vec3 glass = tint * (.65 + .75 * rise) * mix(1., .82 + .36 * luck, near); glass = mix(glass, vec3(.27, .26, .24), near * step(.8, dice(vec2(bay * 5. + 11., level_ + seed * 1.7))) * .45 * step(high * .5, p.y));
  if (way == 2. && !lobby) glass *= 1. - .42 * again(p.y - .35, .35, high, w.y);
  float bar = (1. - smoothstep(.05, .2, w.x)) * in1((.5 - abs(fract(cell.x * 2.) - .5)) * wide * .5, .03, w.x); if (way == 2.) bar = max(bar, (1. - smoothstep(.05, .2, w.y)) * max(in1(p.y - .7, .03, w.y), in1(min(p.y, high - p.y), .03, w.y)));
  if (home) { /* balconies: a pale edge of the floor, a rail of glass, shade below the next one */
    glass *= 1. - .4 * again(p.y - top, .5, high, w.y); glass = mix(glass, vec3(.30, .34, .35), .5 * again(p.y - .55, .48, high, w.y)); }
  c = mix(c, mix(glass, way == 2. ? vec3(.2) : paint * .5, bar), g); gGlass = g * (1. - bar); gSky = home ? .1 : .35;
  float lit = mix(step(.56, dice(vec2(floor(bay / (home ? 1. : 2.)) + seed, level_ * 3.))), .42, 1. - near); gLit += g * (1. - bar) * (lobby ? .9 : lit * (.55 + .4 * luck));
  return c;
}
vec3 tiles(vec3 base, vec2 m, vec2 size, float round_) {
  vec2 w = max(fwidth(m), vec2(1e-4)), t = m / size; float row = floor(t.y); t.x += mod(row, 2.) * .5; vec2 f = fract(t); float near = 1. - smoothstep(.12, .6, max(w.x / size.x, w.y / size.y));
  float one = dice(vec2(floor(t.x), row) + vIs.z), old = soft(m * vec2(.5, .35) + vIs.z * 3.1), moss = soft(m * vec2(1.7, .8) + vIs.z);
  vec3 c = base * mix(1., .78 + .42 * one, near); c *= mix(.8, (.60 + .46 * smoothstep(0., .3, f.y)) * mix(1., .72 + .42 * sin(f.x * 3.1416), round_), near);
  c = mix(c, c * vec3(.46, .45, .44), smoothstep(.5, .86, old) * .62); return mix(c, vec3(.11, .115, .075), smoothstep(.66, .9, moss) * .3 * round_);
}
vec3 material_() {
  float of = vIs.x, seed = vIs.z; vec2 m = vWall / 100.; vec3 paint = wallColour(seed);
  if (of < .5) return wall();
  if (of > 9.5) return tower();
  if (of < 1.5) return paint * (.98 - .12 * soft(m * 1.3 + seed));
  if (of < 2.5) return gl_FrontFacing ? tiles(uTiles[int(mod(seed, 4.))], m, vec2(.24, .31), 1.) : uWood * (.6 + .5 * step(.2, fract(m.x * 1.7)));
  if (of < 3.5) { float a = soft(m * .8 + seed), b = soft(m * 3.1 - seed); return uFlat * (.72 + .3 * a + .1 * b) * mix(vec3(1.), vec3(.55, .56, .52), smoothstep(.55, .8, soft(m * .33 + seed * 2.)) * .6); }
  if (of < 4.5) { vec2 w = max(fwidth(m), vec2(1e-4)); float rib = mix(.5, .5 + .5 * sin(m.x * 42.), 1. - smoothstep(.02, .09, w.x)), rust = smoothstep(.58, .9, soft(m * vec2(2.2, .5) + seed)); vec3 c = uMetal[int(mod(seed, 4.))] * (.7 + .4 * rib); gShine = .25; return mix(c, vec3(.20, .085, .04), rust * .5) * (gl_FrontFacing ? 1. : .45); }
  if (of < 5.5) return uWood;
  if (of < 6.5) { gShine = .3; return vec3(.018) + .012 * in1(fract(m.y * 5.) - .5, .1, .1); }
  if (of < 7.5) {
    vec3 c = tiles(uTiles[int(mod(seed, 4.))], m, vec2(.3, .22), 0.);
    if (vIs.w > 2.5 && m.y > .5 && m.y < 2.3) { vec2 w = max(fwidth(m), vec2(1e-4)), p = vec2((fract(m.x / 2.6) - .5) * 2.6, m.y - 1.4); float on = step(.3, dice(vec2(floor(m.x / 2.6), seed))); c = mix(c, vec3(.5, .49, .46), in2(p, vec2(.52, .78), w) * on); float g = in2(p, vec2(.36, .62), w) * on; c = mix(c, vec3(.03, .036, .045), g); gGlass = g; gLit = g * step(.5, dice(vec2(floor(m.x / 2.6) + 9., seed))); }
    return c;
  }
  if (of < 8.5) return vec3(.23, .062, .040) * (.85 + .3 * soft(m * 2.));
  { float s = step(.5, fract(m.x * 1.4)); vec3 c = mix(vec3(.10, .22, .30), vec3(.30, .10, .07), step(.5, fract(seed * .19))); return mix(c, vec3(.62, .60, .54), s * .7 * step(.35, fract(seed * .43))) * (gl_FrontFacing ? 1. : .5); }
}`
const WORDS: Words = {
  head: HEAD, place: PLACE, after: AFTER, inside: INSIDE,
  colour: `diffuseColor.rgb = material_(); diffuseColor.rgb *= 1. - .22 * uWet * (1. - gGlass);`,
  // On roofs, with a soft edge along the eaves, and so thin at first that the tiles look through; it slides off metal and glass sooner. Walls get none, only a trace on the ledges of the windows.
  snow: /* glsl */ `{ float of = vIs.x; vec2 m = vWall / 100.; float up_ = gl_FrontFacing ? dot(normalize(vNormal), snowUp()) : 0.;
  if (up_ > .3) {
    float lump = soft(m * .55 + vIs.z), n = .5 + (fract(vIs.z * .4142) - .5) * .4 + (lump - .5) * .5 + (soft(m * 2.7 - vIs.z) - .5) * .3 + (soft(m * 9.) - .5) * .25; bool slope = of > 1.5 && of < 2.5 || of > 6.5 && of < 7.5;
    gWhite = snowOn(deep_, up_ + .06, n, of > 5.5 && of < 6.5 ? .6 : 1.); if (of > 3.5 && of < 4.5) gWhite *= smoothstep(.75, .45, n - .1 * clamp(deep_, 0., 3.));
    gWhite *= mix(.5, 1., clamp(deep_ + .8, 0., 1.)); tone_ = .95 + .1 * lump;
    if (slope) gWhite *= smoothstep(.0, .16, m.y - .3 * n + .06 * clamp(deep_, -1., 4.));
  } else gWhite = gLedge * .8 * smoothstep(-.4, 1., deep_);
  gGlass *= 1. - gWhite; gShine *= 1. - gWhite; }`,
  glow: /* glsl */ `totalEmissiveRadiance += gLit * smoothstep(.25, .8, uNight) * mix(vec3(1., .62, .28), vec3(.85, .88, .8), step(.8, fract(vIs.z * .77))) * .9;`,
  // Glass and wet metal show the sky, more so at a flat angle.
  end: /* glsl */ `{ float s = max(gGlass * (.55 + gSky), max(gShine, uWet * .25) * .5); if (s > .01) { vec3 to = normalize(vViewPosition), up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; float f = pow(1. - clamp(abs(dot(to, normal)), 0., 1.), 3.); vec3 r = reflect(-to, normal); outgoingLight = mix(outgoingLight, uHaze * (.55 + .45 * clamp(dot(r, up) + .3, 0., 1.)), s * (.22 + gSky * .5 + (.78 - gSky * .5) * f)); } }`,
}

export function drawHouses(data: HouseData, look: Look): Drawn {
  const born = { value: 1 }, r = REGIONS[data.region], own = { uWalls: { value: colours(r.walls) }, uTiles: { value: colours(r.tiles) }, uMetal: { value: colours(r.metal) }, uFlat: { value: colours([r.flat])[0] }, uFoot: { value: colours([r.foot])[0] }, uFrame: { value: colours([r.frame])[0] }, uWood: { value: colours([r.wood])[0] }, uWays: { value: [r.shade ? 1 : 0, r.bars ? 1 : 0, r.tall ? 1 : 0, 0] } }
  const material = new MeshLambertMaterial({ side: DoubleSide, shadowSide: DoubleSide }), shade = new MeshDepthMaterial({ side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6 })
  dress(material, 'houses', look, 'houses', born, own, WORDS); dress(shade, 'houses-shade', look, 'houses', born, {}, { head: HEAD, place: PLACE, after: AFTER, inside: '', colour: '' })
  const near: { at: Vector3; far: number; mesh: Mesh }[] = [], free: (() => void)[] = [() => material.dispose(), () => shade.dispose()]
  const blocks = data.parts.map((p) => {
    if (!p) return null
    const shape = shapeOf(p, WIDE, THIN, FIELDS), { block, fine } = blockOf(p, shape, material, (m) => { m.castShadow = m.receiveShadow = true; m.customDepthMaterial = shade })
    if (fine) near.push({ at: new Vector3(p.ball[0], p.ball[1], p.ball[2]), far: FINE + p.ball[3], mesh: fine })
    free.push(() => { shape.main.dispose(); shape.fine?.dispose() }); return block
  })
  return { blocks, born, plain: null, update: (camera) => { for (const n of near) n.mesh.visible = n.at.distanceToSquared(camera) < n.far * n.far }, dispose: () => { for (const f of free) f() } }
}

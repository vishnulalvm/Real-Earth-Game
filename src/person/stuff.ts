/**
 * What the clothes, the skin and the hair are made of: one material whose fine detail is painted for each point of the screen, from where that point is on the resting figure. So eyes, seams, buttons, patterns and strands are sharp from near,
 * also on the wide net of a phone, and no picture has to be loaded. All looks share one program: a look is only numbers. The places are the ones of shape.ts.
 */
import { Color, DoubleSide, MeshStandardMaterial, Vector3, Vector4 } from 'three'
import { BEARDS, BOTTOMS, HAIR, HATS, PATTERNS, SHOES, TOPS, type Look } from './avatar'
import { ARM, ARMHOLE, EYE, FACE, HEMS, HIP_X, NECK, SEAM, SHOULDER, UPPER_ARM } from './shape'

const n = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v))
const PAINT = /* glsl */ `
varying vec3 vRest; varying vec4 vStuff;
uniform vec3 uTint[10]; uniform vec3 uSecond[2]; uniform vec4 uWear; uniform vec4 uHead; uniform vec3 uEnds; uniform vec3 uEyes;
float fine, tall, rougher, metal;
/** A line of half the width w at the distance d, as soft as the points of the screen are wide. */
float mark(float d, float w) { return clamp((w - abs(d)) / fine + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / fine + 0.15); }
float side_(float d) { return clamp(d / fine + 0.5, 0.0, 1.0); }
float chance(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cloud(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(chance(i), chance(i + vec3(1, 0, 0)), f.x), mix(chance(i + vec3(0, 1, 0)), chance(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(chance(i + vec3(0, 0, 1)), chance(i + vec3(1, 0, 1)), f.x), mix(chance(i + vec3(0, 1, 1)), chance(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
/** Stitches along a seam. */
float sewn(float d, float way) { return mark(d, 0.0007) * step(0.35, fract(way * 260.0)) * smoothstep(0.0025, 0.0008, fine); }
float patternAt(int k, vec2 c, float end) {
  float a = clamp((cos(c.x / 0.044 * 6.28318) - 0.35) * 0.007 / fine + 0.5, 0.0, 1.0), b = mark(fract(c.y / 0.066) * 0.066 - 0.0125, 0.0125);
  if (k == 1) return a; if (k == 2) return b; if (k == 3) return (a + b) * 0.5;
  if (k == 4) { float r = floor(c.y / 0.034); return side_(0.0085 - length(vec2((fract(c.x / 0.046 + mod(r, 2.0) * 0.5) - 0.5) * 0.046, (fract(c.y / 0.034) - 0.5) * 0.034))); }
  if (k == 5) return max(mark(end - 0.022, 0.022), mark(end - 0.055, 0.0045)); return 0.0;
}
/** How far it is to the hole for the neck. */
float toNeck(vec3 r, bool scoop) { float a_ = scoop ? ${n(NECK.scoop.y)} + ${n(NECK.scoop.slope)} * r.z - r.y : ${n(NECK.crew.y)} + ${n(NECK.crew.slope)} * r.z - r.y, b_ = scoop ? length(vec2(r.x, (r.z - ${n(NECK.scoop.z)}) * ${n(NECK.scoop.k)})) - ${n(NECK.scoop.r)} : length(vec2(r.x, r.z - ${n(NECK.crew.z)})) - ${n(NECK.crew.r)}, k_ = scoop ? ${n(NECK.scoop.round)} : ${n(NECK.crew.round)}, h_ = max(k_ - abs(a_ - b_), 0.0) / k_; return max(a_, b_) + h_ * h_ * k_ * 0.25; }
vec3 stuffOf(vec3 own) {
  int kind = int(vStuff.x + 0.5); float shade = vStuff.y / 255.0, second = vStuff.z / 255.0, near; vec3 r = vRest; float a = abs(r.x); fine = max(length(fwidth(r)) * 0.75, 1e-5); near = smoothstep(0.006, 0.0015, fine); tall = 0.0; rougher = 0.88; metal = 0.0;
  if (kind >= 10) { rougher = kind == 10 ? 0.5 : kind == 11 ? 0.08 : kind == 12 ? 0.92 : kind == 13 ? 0.5 : kind == 14 ? 0.16 : 0.3; metal = kind == 15 ? 0.9 : 0.0; return own; }
  vec3 c = uTint[kind], p = vec3(r.x / ${n(FACE.k)}, ${n(FACE.y)} + (r.y - ${n(FACE.y)}) / ${n(FACE.k)}, r.z / ${n(FACE.k)}); float fa = abs(p.x), turn_ = atan(r.x, r.z - 0.03);
  if (kind <= 1 && r.y > 1.5) {
    // The eye: an almond, its lids, the lashes and the brow. The lid comes down when it blinks.
    float ex = (fa - 0.0322) / ${n(EYE.wide)}, in_ = 1.0 - min(ex * ex, 1.0), mid = 1.6378 + 0.0008 * ex, top_ = mid + ${n(EYE.high)} * in_, low_ = mid - 0.0054 * in_, lid = mix(top_, low_ + 0.0006, uEyes.z); bool front = p.z < -0.05;
    if (kind == 1) {
      vec2 e_ = vec2(p.x - sign(p.x) * 0.032 - uEyes.x, p.y - 1.6382 - uEyes.y); float d = length(e_); rougher = 0.16;
      vec3 eye_ = mix(vec3(0.74, 0.70, 0.665), vec3(0.62, 0.40, 0.35), smoothstep(0.55, 1.0, abs(ex)) * 0.6); float fibre = 0.75 + 0.5 * cloud(vec3(atan(e_.y, e_.x) * 9.0, d * 500.0, 1.0)); vec3 iris = uTint[1] * fibre * mix(1.5, 0.9, smoothstep(0.0025, 0.0055, d)) + uTint[1] * 0.25;
      eye_ = mix(eye_, iris * (1.0 - 0.75 * smoothstep(0.0048, 0.0061, d)), side_(0.0061 - d)); eye_ = mix(eye_, vec3(0.006), side_(0.0027 - d)); eye_ *= 0.55 + 0.45 * smoothstep(0.0, 0.0038, lid - p.y);
      eye_ = mix(eye_, vec3(1.6), side_(0.00095 - length(e_ - vec2(-0.0021, 0.0023))) * 0.85); float shut = side_(p.y - lid); if (shut > 0.5) rougher = 0.6; return mix(eye_, mix(uTint[0] * 0.86, vec3(0.018, 0.012, 0.01), mark(p.y - lid, 0.0009)), max(shut, mark(p.y - lid, 0.0008))) * mix(shade, 1.0, 0.35);
    }
  }
  if (kind == 0) {
    rougher = 0.58; float spots = cloud(r * 420.0); c *= 0.96 + 0.08 * cloud(r * 60.0); tall += 0.00012 * spots * near;
    if (r.y > 1.5) {
      float ex = (fa - 0.0322) / ${n(EYE.wide)}, in_ = 1.0 - min(ex * ex, 1.0), mid = 1.6378 + 0.0008 * ex; bool front = p.z < -0.045; vec3 red = c * vec3(0.98, 0.74, 0.70);
      c = mix(c, red, 0.55 * smoothstep(0.03, 0.006, length(vec3(fa - 0.044, p.y - 1.603, (p.z + 0.072) * 0.6))) + 0.45 * smoothstep(0.02, 0.006, length(p - vec3(0.0, 1.607, -0.108))) + 0.5 * smoothstep(0.074, 0.084, fa));
      if (front) {
        // Around the eye it is a little darker; over it is the fold of the lid, and the lashes stand at its edge.
        float round_ = length(vec2((fa - 0.032) * 0.62, p.y - 1.6385)); c *= 1.0 - 0.16 * smoothstep(0.0135, 0.006, round_); c *= 1.0 - 0.34 * mark(p.y - mid - 0.0068 * in_ - 0.0026, 0.0007) * step(abs(ex), 0.98);
        c = mix(c, vec3(0.016, 0.011, 0.009), mark(p.y - mid - ${n(EYE.high)} * in_ - 0.0004, 0.0011) * smoothstep(1.14, 1.0, abs(ex + 0.06)) * 0.92); c = mix(c, c * vec3(0.62, 0.46, 0.42), mark(p.y - mid + 0.0056 * in_, 0.0006) * step(abs(ex), 1.0) * 0.8);
        float bx = fa - 0.0345, by_ = p.y - 1.6642 + bx * bx * 6.0 - 0.0006 * smoothstep(-0.02, 0.01, bx), thick_ = 0.0043 * smoothstep(0.0235, 0.002, abs(bx + 0.003)) + 0.0006, hairs = 0.78 + 0.22 * sin((bx * 0.8 + by_ * 1.5) * 2600.0) * near; c = mix(c, uTint[2] * 0.8, 0.9 * smoothstep(thick_ + 0.0008, thick_ - 0.0018, abs(by_)) * smoothstep(0.0235, 0.021, abs(bx)) * hairs); tall += 0.0006 * smoothstep(thick_, 0.0, abs(by_)) * step(abs(bx), 0.022);
        c *= 1.0 - 0.5 * smoothstep(0.0038, 0.0016, length(vec2(fa - 0.0062, (p.y - 1.6) * 1.3))) * step(p.z, -0.085);
        // The lips.
        float half_ = 0.0262, lx = clamp(fa / half_, 0.0, 1.0), corner = 1.0 - lx * lx, seam = 1.5702 - 0.0012 * corner + 0.0014 * lx * lx, upper_ = seam + 0.0066 * corner * (1.0 - 0.18 * smoothstep(0.006, 0.0, fa)), lower_ = seam - 0.0082 * corner, lip_ = side_(upper_ - p.y) * side_(p.y - lower_) * step(fa, half_);
        c = mix(c, uTint[0] * vec3(0.86, 0.54, 0.52) * (p.y > seam ? 0.86 : 1.0), lip_ * 0.85); rougher = mix(rougher, 0.38, lip_); c *= 1.0 - 0.62 * mark(p.y - seam, 0.0007) * smoothstep(0.0275, 0.023, fa);
      }
      int beard = int(uHead.x + 0.5), hair_ = int(uHead.y + 0.5); float grain = cloud(vec3(p.x, p.y, p.z) * 900.0), cheek = 1.594 + 0.022 * smoothstep(-0.075, -0.012, p.z) + 0.03 * smoothstep(-0.02, -0.004, p.z);
      if (beard > 0 && p.z < 0.004) { float where_ = smoothstep(0.0, 0.012, cheek - p.y) * smoothstep(1.497, 1.518, p.y) * smoothstep(0.0075, 0.0105, length(vec2(p.x * 0.42, p.y - 1.5695))); if (beard == 2) where_ = 0.0; float lips_ = smoothstep(0.0035, 0.001, abs(p.y - 1.5825 + 0.2 * max(fa - 0.016, 0.0))) * smoothstep(0.027, 0.022, fa); c = mix(c, uTint[2], max(where_, lips_) * (beard == 1 ? mix(0.34, 0.1 + 0.55 * step(0.5, grain), near) : 0.75)); }
      // The roots of the hair: the skin under it is never bare.
      if (hair_ != 9) { float z = p.z, line_ = z < -0.064 ? mix(1.716, 1.707, smoothstep(-0.1, -0.064, z)) : z < -0.047 ? mix(1.707, 1.69, smoothstep(-0.064, -0.047, z)) : z < -0.031 ? mix(1.69, 1.648, smoothstep(-0.047, -0.031, z)) : z < -0.014 ? mix(1.648, 1.634, smoothstep(-0.031, -0.014, z)) : z < 0.0 ? mix(1.634, 1.655, smoothstep(-0.014, 0.0, z)) : z < 0.03 ? mix(1.655, 1.662, smoothstep(0.0, 0.03, z)) : z < 0.046 ? mix(1.662, 1.612, smoothstep(0.03, 0.046, z)) : mix(1.612, 1.56, smoothstep(0.046, 0.08, z)); c = mix(c, uTint[2], smoothstep(-0.006, 0.004, p.y - line_ + (grain - 0.5) * 0.006) * smoothstep(0.0835, 0.078, fa) * 0.94); }
    }
  } else if (kind == 2) {
    int style = int(uHead.y + 0.5); float way = style == 2 ? r.z * 7.0 + 0.6 * sin(r.x * 40.0) : turn_, wave_ = style == 3 || style == 4 ? 0.0 : 1.0; rougher = 0.5;
    float bow = way + 0.05 * cloud(r * 45.0), s1 = cloud(vec3(bow * 26.0, r.y * 16.0, 3.0)) * 2.0 - 1.0, s2 = cloud(vec3(bow * 95.0, r.y * 30.0, 7.0)) * 2.0 - 1.0, knots = cloud(r * 210.0), lock_ = mix(knots * 2.0 - 1.0, 0.6 * s1 + 0.4 * s2 * near, wave_);
    if (r.y < 1.62 && r.z < -0.01 && int(uHead.x + 0.5) > 1 && a < 0.095) lock_ = cloud(vec3(r.x * 420.0, r.y * 90.0, r.z * 420.0)) * 2.0 - 1.0;
    c *= 1.0 + 0.34 * lock_; c += 0.014 * max(lock_, 0.0); tall += 0.0011 * lock_ * smoothstep(0.008, 0.002, fine);
  } else if (kind == 3) {
    int what = int(uWear.x + 0.5); float seam = ${n(SEAM.x)} + (r.y - ${n(SEAM.y)}) * (r.y > ${n(SEAM.y)} ? ${n(SEAM.over)} : ${n(SEAM.under)}), dx = a - ${n(SHOULDER.x)}, dy = r.y - ${n(SHOULDER.y)}, t = dx * ${n(Math.sin(ARM))} - dy * ${n(Math.cos(ARM))}, o = dx * ${n(Math.cos(ARM))} + dy * ${n(Math.sin(ARM))}; bool sleeve = r.y > ${n(SEAM.y)} ? a > seam : vStuff.w > 127.0; vec2 k = sleeve ? vec2(atan(r.z - 0.012, o) * 0.052, t) : vec2(atan(r.x, 0.01 - r.z) * 0.16, r.y); float end = sleeve ? uEnds.y - t : r.y - uEnds.x; bool front = r.z < 0.0;
    float two = max(second, patternAt(int(uWear.z + 0.5), k, end)), weave = 0.0; rougher = what == 4 ? 0.62 : 0.9;
    // Folds: where the elbow bends, at the waist, and over the hem.
    tall += 0.0016 * sin(k.y * 95.0 + cos(k.x * 46.0) * 1.6 + cloud(r * 22.0) * 4.0) * (sleeve ? smoothstep(0.1, 0.0, abs(t - ${n(UPPER_ARM)})) : smoothstep(1.2, 1.0, r.y) * 0.6); tall += 0.0012 * (cloud(vec3(r.x * 16.0 + r.y * 9.0, r.y * 13.0, r.z * 16.0)) - 0.5);
    weave = cos(k.x * 2600.0) * sin(k.y * 2600.0); weave *= smoothstep(0.0009, 0.0003, fine); tall += 0.00009 * weave; c *= 1.0 + 0.05 * weave;
    float groove = uEnds.y > 0.0 ? mark(a - seam, 0.0013) * step(1.22, r.y) : 0.0, sew = sewn(end - 0.02, k.x) + (uEnds.y > 0.0 ? sewn(a - seam + 0.006, r.y) : 0.0), ribs = 0.0, knob = 0.0, dark_ = 0.0; if (!sleeve) groove = max(groove, mark(r.z - 0.004, 0.0009) * step(0.1, a) * step(r.y, 1.26));
    if (what == 0 || what == 5 || what == 7) { float rim_ = toNeck(r, what != 0), band = mark(rim_ - 0.007, 0.008) * (sleeve ? 0.0 : 1.0); if (what == 5 && uEnds.y == 0.0) band = max(band, mark(length(vec2(a - 0.181, (r.y - 1.362) * 0.72)) - ${n(ARMHOLE)} - 0.007, 0.007) * step(1.2, r.y)); else if (sleeve && uEnds.y < 0.3) band = mark(end - 0.005, 0.006); if (what == 7) band = max(band, mark(end - 0.006, 0.008)); two = max(two, band); groove = max(groove, mark(rim_ - 0.0155, 0.0008) * (sleeve ? 0.0 : 1.0)); ribs = band * 0.5; }
    else if (what == 1 || what == 2) {
      float down_ = what == 1 ? 0.0 : 1.2, button = 1.0; if (front && !sleeve && r.y > down_) { groove = max(groove, max(mark(r.x - 0.0165, 0.0009), mark(r.x + 0.0165, 0.0007) * (what == 1 ? 0.35 : 1.0))); sew += sewn(r.x - 0.0135, r.y); if (what == 2) two = max(two, side_(0.0165 - a) * 0.9); float step_ = what == 1 ? 0.088 : 0.062, by_ = (fract((r.y - 1.412) / step_ + 0.5) - 0.5) * step_; button = length(vec2(r.x, by_)); float ring_ = side_(0.0056 - button); knob = ring_ * step(r.y, 1.44); dark_ = max(dark_, mark(button - 0.0059, 0.0006) * 0.5 + ring_ * side_(0.0009 - length(abs(vec2(r.x, by_)) - 0.0013)) * 0.8); }
      if (what == 1 && front && !sleeve) { vec2 pocket = vec2(r.x + 0.078, r.y - 1.255), q = abs(pocket) - vec2(0.036, 0.042); float edge_ = max(max(q.x, q.y), pocket.y < 0.0 ? (-pocket.y - 0.042) + abs(pocket.x) * 0.35 - 0.004 : -1.0); groove = max(groove, mark(edge_, 0.0009)); sew += sewn(edge_ + 0.003, pocket.x + pocket.y); tall += 0.0007 * side_(-edge_); }
      if (sleeve && uEnds.y > 0.3) { groove = max(groove, mark(end - 0.058, 0.001)); sew += sewn(end - 0.054, k.x) + sewn(end - 0.004, k.x); if (what == 2) two = max(two, mark(end - 0.012, 0.011)); } if (what == 2 && !sleeve) two = max(two, mark(end - 0.011, 0.009) * 0.9);
    } else if (what == 3 || what == 4) {
      float band = step(end, 0.052) * (sleeve && uEnds.y < 0.3 ? 0.0 : 1.0); ribs = band; groove = max(groove, mark(end - 0.053, 0.0014) * (sleeve && uEnds.y < 0.3 ? 0.0 : 1.0));
      if (front && !sleeve && what == 3) { vec2 q = vec2(a, r.y - 1.035); float edge_ = max(max(a - 0.142 + smoothstep(-0.02, 0.07, q.y) * 0.05, q.y - 0.072), -q.y - 0.075); groove = max(groove, mark(edge_, 0.0012) * step(0.055, end)); sew += sewn(edge_ + 0.005, a + r.y); tall += 0.0022 * side_(-edge_) * step(0.055, end); }
      if (front && !sleeve && what == 4) { float teeth = mark(r.x, 0.0042); two = max(two, mark(r.x, 0.0085)); knob = 0.0; if (teeth > 0.5) { c = vec3(0.35); two = 0.0; metal = 0.7; rougher = 0.35; tall += 0.0006 * sin(r.y * 2400.0) * near; } groove = max(groove, mark(a - 0.0095, 0.0012)); sew += sewn(a - 0.016, r.y); float slit = mark(a - 0.088 - (1.06 - r.y) * 0.28, 0.0021) * step(abs(r.y - 1.02), 0.052); two = max(two, slit); groove = max(groove, mark(a - 0.0915 - (1.06 - r.y) * 0.28, 0.0012) * step(abs(r.y - 1.02), 0.052)); }
      if (what == 4 && !sleeve) { groove = max(groove, mark(r.y - 1.335 - 0.25 * a * a * 4.0, 0.0011)); sew += sewn(r.y - 1.331 - a * a, r.x); } if (what == 4 && sleeve) { two = max(two, mark(end - 0.06, 0.004)); groove = max(groove, mark(r.z - 0.012, 0.0008) * step(0.0, -o)); }
    } else if (what == 6) two = max(two, mark(end - 0.006, 0.006));
    c = mix(c, uSecond[0], two); c = mix(c, uSecond[0], knob); tall += 0.0012 * knob; c *= 1.0 - 0.45 * groove - 0.5 * dark_; tall -= 0.0012 * groove; c = mix(c, c * 0.72 + 0.05, clamp(sew, 0.0, 1.0) * 0.5); tall += 0.0006 * ribs * cos(k.x * 1250.0) * smoothstep(0.004, 0.0012, fine); c *= 1.0 - 0.16 * ribs * (0.5 - 0.5 * cos(k.x * 1250.0)) * smoothstep(0.004, 0.0012, fine);
    if (!gl_FrontFacing) c *= 0.55;
  } else if (kind == 4) {
    int what = int(uWear.y + 0.5); bool skirt = what >= 2; vec2 k = !skirt && r.y < 0.82 ? vec2(atan(a - ${n(HIP_X)}, -r.z) * 0.07, r.y) : vec2(atan(r.x, 0.01 - r.z) * 0.16, r.y); float end = r.y - uEnds.z, two = max(second, patternAt(int(uWear.w + 0.5), k, end)), groove = 0.0, sew = 0.0; rougher = 0.9;
    float weave = sin((r.x * 1.4 + r.z * 1.4 + k.y) * 2300.0) * smoothstep(0.0009, 0.0003, fine); tall += 0.0001 * weave; c *= 1.0 + 0.07 * weave; tall += 0.0026 * (cloud(vec3(r.x * 14.0, r.y * 11.0 + r.z * 6.0, r.z * 14.0)) - 0.5);
    if (!skirt) {
      tall += 0.0017 * sin(r.y * 105.0 + sin(r.x * 50.0) + cloud(r * 20.0) * 4.0) * (smoothstep(0.09, 0.0, abs(r.y - 0.495)) + smoothstep(0.17, 0.05, r.y) * 0.9 * (what == 0 ? 1.0 : 0.0) + 0.8 * smoothstep(0.07, 0.0, abs(r.y - 0.845)) * step(r.z, 0.0));
      c *= 1.0 + 0.1 * smoothstep(0.06, 0.0, abs(a - ${n(HIP_X)})) * step(r.z, 0.0) * smoothstep(0.4, 0.62, r.y) * smoothstep(0.86, 0.7, r.y); if (a > ${n(HIP_X)}) { groove = mark(r.z - 0.004, 0.0011); sew += sewn(r.z + 0.002, r.y); } else if (r.y < 0.8) groove = mark(r.z - 0.006, 0.0009);
      sew += sewn(end - 0.024, k.x) + sewn(end - 0.027, k.x + 0.5); groove = max(groove, mark(end - 0.0285, 0.0006)); if (r.z < 0.0) { float mouth = length(vec2(a - 0.16, r.y - 0.955)) - 0.062; groove = max(groove, mark(mouth, 0.0012) * step(r.y, 0.945)); sew += sewn(mouth - 0.004, a); groove = max(groove, mark(r.x - 0.004, 0.0009) * step(0.83, r.y)); } else { vec2 q = abs(vec2(a - 0.088, r.y - 0.885)) - vec2(0.038, 0.045); float e_ = max(q.x, q.y); groove = max(groove, mark(e_, 0.0009)); sew += sewn(e_ + 0.003, a + r.y); }
      // The belt.
      float belt = mark(r.y - 0.963, 0.0155) * step(0.9, r.y); c = mix(c, vec3(0.045, 0.026, 0.016), belt); two *= 1.0 - belt; sew *= 1.0 - belt; rougher = mix(rougher, 0.5, belt); vec2 b_ = abs(vec2(r.x, r.y - 0.963)) - vec2(0.019, 0.0135); if (r.z < 0.0 && belt > 0.5) { float e_ = mark(max(b_.x, b_.y), 0.0022); c = mix(c, vec3(0.55, 0.5, 0.4), e_); metal = e_ * 0.9; rougher = mix(rougher, 0.3, e_); tall += 0.001 * e_; }
    } else {
      float a_ = atan(r.x, r.z), t = smoothstep(0.92, uEnds.z, r.y); sew += sewn(end - 0.016, k.x); if (what == 4) { float e_ = r.x - 0.045 - 0.03 * smoothstep(0.9, 0.1, r.y); if (r.z < 0.0) { groove = mark(e_, 0.0016); if (int(uWear.w + 0.5) == 5) two = max(two, max(mark(e_ + 0.012, 0.009), mark(e_ + 0.026, 0.0016))); } tall += 0.0014 * sin(a_ * 31.0 + r.y * 9.0) * t; } else { tall += 0.0018 * sin(a_ * (what == 2 ? 44.0 : 52.0) + sin(r.y * 7.0)) * (0.3 + 0.7 * t); groove = mark(r.y - 0.978, 0.0012); }
    }
    c = mix(c, uSecond[1], two); c *= 1.0 - 0.42 * groove; tall -= 0.0011 * groove; c = mix(c, uSecond[1] * 1.15, clamp(sew, 0.0, 1.0) * 0.5); if (!gl_FrontFacing) c *= 0.5;
  } else if (kind == 5) {
    int what = int(uHead.w + 0.5); float s = a - ${n(HIP_X)} - 0.005 * smoothstep(0.0, -0.15, r.z), groove = 0.0, sew = 0.0; rougher = what == 1 ? 0.55 : 0.72;
    if (what == 0) { float cap_ = side_(-r.z - 0.143 - 2.0 * s * s * 3.0); c = mix(c, uTint[6], cap_); groove = mark(r.z + 0.143 + 6.0 * s * s, 0.001); float eyes_ = abs(s) - 0.0195 - 0.05 * (r.y - 0.06); groove = max(groove, mark(eyes_, 0.0009) * step(-0.095, r.z) * step(r.z, -0.02) * step(0.035, r.y)); float mark_ = r.z + 0.03 + (r.y - 0.045) * 0.9; c = mix(c, uTint[6], (mark(mark_, 0.0055) + mark(mark_ - 0.022, 0.0035)) * step(0.02, abs(s)) * step(r.y, 0.075)); sew = sewn(r.y - 0.088, r.z * 0.9 + s); c = mix(c, uTint[6], side_(r.z - 0.045) * side_(r.y - 0.07)); c *= 0.95 + 0.1 * cloud(r * 300.0); tall += 0.0002 * sin(r.z * 1500.0) * sin(s * 1500.0) * near * (1.0 - cap_); }
    else if (what == 1) { c *= 0.82 + 0.3 * cloud(r * 55.0); groove = max(mark(r.z + 0.125 + 5.0 * s * s, 0.0012), mark(r.z - 0.028 + (r.y - 0.08) * 0.35, 0.001)) * step(r.y, 0.12); sew = sewn(r.z + 0.121 + 5.0 * s * s, s) + sewn(r.y - 0.172, r.z + s); tall += 0.0012 * sin(r.y * 210.0 + sin(s * 70.0)) * smoothstep(0.05, 0.0, abs(r.y - 0.1)); c *= 1.0 - 0.3 * smoothstep(0.02, 0.005, abs(s)) * step(r.z, -0.02) * step(0.05, r.y); }
    else { c *= 0.85 + 0.25 * cloud(r * 90.0); sew = sewn(fract(r.z * 30.0) * 0.033 - 0.016, s); }
    c *= 1.0 - 0.5 * groove; tall -= 0.0011 * groove; c = mix(c, c * 1.5 + 0.08, clamp(sew, 0.0, 1.0) * 0.6);
  } else if (kind == 6) { float groove = mark(r.y - 0.018, 0.001); c *= 1.0 - 0.35 * groove; tall -= 0.001 * groove + 0.0006 * sin(r.z * 700.0) * step(r.y, 0.014) * near; c *= r.y < 0.006 ? 0.5 : 1.0; rougher = 0.8; }
  else if (kind == 7) {
    float groove = max(mark(r.y - 1.342 - 0.8 * r.x * r.x, 0.0014), mark(r.y - 1.222, 0.0011) * step(0.25, r.z)), back_ = step(0.2, r.z); vec2 q = abs(vec2(r.x, r.y - 1.15)) - vec2(0.088, 0.075); float e_ = max(q.x, q.y), zip_ = mark(r.y - 1.205, 0.0028) * step(a, 0.088) * step(0.26, r.z), strap_ = mark(a - 0.062, 0.0095) * step(1.2, r.y) * step(r.y, 1.43) * back_; rougher = 0.82;
    c *= r.y > 1.342 + 0.8 * r.x * r.x ? 0.84 : 1.0; c *= 0.94 + 0.12 * cloud(r * 130.0); c *= 1.0 - 0.45 * strap_; tall += 0.0014 * strap_; if (strap_ > 0.5 && abs(r.y - 1.262) < 0.012) { c = vec3(0.3, 0.27, 0.22); metal = 0.7; rougher = 0.35; } groove = max(groove, mark(e_, 0.001) * step(0.25, r.z)); c = mix(c, vec3(0.16), zip_); tall += 0.0005 * zip_ * sin(r.x * 2200.0) * near; c *= 1.0 - 0.42 * groove; tall -= 0.0012 * groove; float sew = sewn(e_ + 0.004, r.x + r.y) * step(0.25, r.z) + sewn(r.y - 1.336 - 0.8 * r.x * r.x, r.x) + sewn(a - 0.0505, r.y) * strap_; c = mix(c, c * 1.6 + 0.05, clamp(sew, 0.0, 1.0) * 0.55); tall += 0.00012 * sin(r.x * 1900.0) * sin(r.y * 1900.0) * near;
  } else if (kind == 8) { c *= 0.72; c *= 1.0 + 0.16 * sin(r.y * 2300.0) * near; rougher = 0.8; }
  else if (kind == 9) {
    int what = int(uHead.z + 0.5); float t = atan(p.x, p.z - 0.014); rougher = 0.85;
    if (what == 1) { float panel = mark((fract(t / 1.0472) - 0.5) * 0.09, 0.0011) * step(1.69, p.y) * step(-0.1, p.z); c *= 1.0 - 0.35 * panel; tall -= 0.001 * panel; float b_ = length(vec2(p.x / 0.074, (p.z + 0.085) / 0.092)); if (p.z < -0.1) c = mix(c, c * 1.3 + 0.03, 0.5 * step(0.5, sin(b_ * 75.0)) * near * 0.5); c *= 1.0 + 0.05 * sin((p.x + p.y) * 2400.0) * smoothstep(0.0009, 0.0003, fine); }
    else if (what == 2) { float ring_ = length(vec2(p.x, (p.z - 0.012) * 0.93)), up_ = step(ring_, 0.1), w1 = sin((up_ > 0.5 ? p.y : ring_) * 820.0), w2 = sin(t * 170.0 + floor((up_ > 0.5 ? p.y : ring_) * 130.5) * 3.14); float w_ = w1 * w2 * smoothstep(0.005, 0.0015, fine); c *= 0.94 + 0.2 * w_ + 0.1 * (cloud(p * 90.0) - 0.5); tall += 0.0006 * w_; float band = mark(p.y - 1.7175, 0.0095) * step(ring_, 0.108); c = mix(c, vec3(0.06, 0.032, 0.02), band); }
    else if (what == 3) { float rim_ = 1.7 - 0.42 * p.z, v_ = ((p.y - rim_) * 62.0 + p.x * 20.0 * smoothstep(-0.02, -0.08, p.z) * 1.6) * 1.6, f_ = abs(sin(v_)); c *= 0.72 + 0.28 * smoothstep(0.0, 0.5, f_); tall += 0.0009 * sin(v_ * 5.0 + p.x * 30.0); }
    else if (what == 4) { float s = sin(t * 126.0) * smoothstep(0.005, 0.0015, fine); c *= 0.9 + 0.12 * s; tall += 0.0009 * s; float fold_ = mark(p.y - 1.72 + 0.2 * p.z, 0.0013); c *= 1.0 - 0.4 * fold_; rougher = 0.95; }
    else if (what == 5) { rougher = 0.22; float stripe = (mark(abs(p.x) - 0.021, 0.0035)) * step(1.72, p.y); c = mix(c, vec3(0.85), stripe * 0.9); float rim_ = mark(p.z + 0.022 + 0.35 * max(p.y - 1.67, 0.0), 0.0035) * step(p.y, 1.692); c = mix(c, vec3(0.02), rim_); }
  }
  return c * shade;
}
`
const BUMP = /* glsl */ `
{ vec3 at_ = -vViewPosition, sx = dFdx(at_), sy = dFdy(at_), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection, deep_ = smoothstep(0.02, 0.004, fine); vec2 dh = vec2(dFdx(tall), dFdy(tall)) * deep_; normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }
`
const at = (list: readonly string[], v: string) => Math.max(list.indexOf(v), 0)

export function createStuff(look: Look) {
  const u = { /** how far a skirt lies down on the legs, when one sits */ uSink: { value: 0 }, uTint: { value: Array.from({ length: 10 }, () => new Color()) }, uSecond: { value: [new Color(), new Color()] }, /** top, bottom, and their patterns */ uWear: { value: new Vector4() }, /** beard, hair, hat, shoes */ uHead: { value: new Vector4() }, /** where top, sleeve and bottom end */ uEnds: { value: new Vector3() }, /** where the eyes look, and how far they are shut */ uEyes: { value: new Vector3() } }
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: DoubleSide })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader.replace('#include <common>', 'attribute vec4 stuff; uniform float uSink;\nvarying vec3 vRest; varying vec4 vStuff;\n#include <common>').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vStuff = stuff; if (abs(stuff.x - 4.0) < 0.5) transformed.z *= 1.0 - uSink * (1.0 - smoothstep(0.5, 0.84, position.y));')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PAINT}`).replace('#include <color_fragment>', 'diffuseColor.rgb = stuffOf(vColor.rgb);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rougher;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMP}`)
  }
  material.customProgramCacheKey = () => 'person'
  function wear(l: Look, colour: string | null = null): void {
    const c = u.uTint.value; [l.skin, l.face.eyes, l.hair.color, colour ?? l.top.color, l.bottom.color, l.shoes.color, l.shoes.sole, l.bag.color, l.bag.color, l.hat.color].forEach((v, i) => c[i].set(v)); u.uSecond.value[0].set(l.top.second); u.uSecond.value[1].set(l.bottom.second)
    u.uWear.value.set(at(TOPS, l.top.kind), at(BOTTOMS, l.bottom.kind), at(PATTERNS, l.top.pattern), at(PATTERNS, l.bottom.pattern)); u.uHead.value.set(at(BEARDS, l.face.beard), at(HAIR, l.hair.style), at(HATS, l.hat.kind), at(SHOES, l.shoes.kind)); u.uEnds.value.set(HEMS.top[l.top.kind], l.top.kind === 'none' ? 0 : HEMS.sleeve[l.top.sleeves], HEMS.bottom[l.bottom.kind])
  }
  wear(look)
  return { material, wear, /** Where the eyes look, in metres on the eye, and how far they are shut, 0..1. */ eyes(x: number, y: number, shut: number) { u.uEyes.value.set(x, y, shut) }, /** 0..1: a skirt sinks onto the legs that lie in it. */ sink(k: number) { u.uSink.value = k * 0.52 }, dispose() { material.dispose() } }
}

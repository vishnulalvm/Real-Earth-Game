// Cutting something out of a photo, and looking into a 3D file. No page is needed here, so all of it can be tested alone.

/// Points of a line as [x, y] in shares of the photo. Closed, and round where the hand trembled: each corner is cut two times.
export function smooth(line, times = 2) {
  let l = line; for (let t = 0; t < times && l.length < 6000; t++) l = l.flatMap(([ax, ay], i) => { const [bx, by] = l[(i + 1) % l.length]; return [[ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]] }); return l
}
/// The box around a line: {x, y, w, h}, never outside of the photo.
export function boxOf(line) { let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const [x, y] of line) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) } x0 = Math.max(0, x0); y0 = Math.max(0, y0); return { x: x0, y: y0, w: Math.max(0, Math.min(1, x1) - x0), h: Math.max(0, Math.min(1, y1) - y0) } }
/// The box of what is solid in a picture of RGBA, in shares of it; null when nothing is clear, so that there is a background to cut away.
export function solid(rgba, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, clear = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (rgba[(y * w + x) * 4 + 3] < 32) { clear++; continue } if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  return clear < w * h * 0.05 || x1 < 0 ? null : { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h }
}

export const TRIANGLES = 600e3
/// Why a GLB cannot stand in the game, as a sentence; null when it can.
export function modelProblem(buffer) {
  const d = new DataView(buffer), no = 'This 3D file is damaged. Save it as GLB again.'
  try {
    if (d.getUint32(0, true) !== 0x46546c67 || d.getUint32(16, true) !== 0x4e4f534a) return 'This is not a GLB file. Save the thing as GLB and drop it again.'; if (d.getUint32(4, true) !== 2 || d.getUint32(8, true) > buffer.byteLength) return no
    const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, d.getUint32(12, true)))), packed = (j.extensionsRequired ?? []).filter(e => /draco|meshopt|basisu/i.test(e))
    if (packed.length) return 'This 3D file is packed in a way that cannot be read here. Save it as GLB without compression.'
    // Only what is inside of the file itself: nothing may be fetched from elsewhere.
    if ([...(j.buffers ?? []), ...(j.images ?? [])].some(o => o.uri !== undefined && !/^data:/.test(o.uri))) return 'Parts of this 3D file lie in other files. Save it as one GLB with everything in it.'
    let n = 0; for (const m of j.meshes ?? []) for (const p of m.primitives ?? []) n += (j.accessors?.[p.indices ?? p.attributes?.POSITION]?.count ?? 0) / 3; if (!n) return 'There is nothing to see in this 3D file.'
    if (n > TRIANGLES) return `This 3D file has ${(n / 1e6).toFixed(1)} million triangles. At most ${TRIANGLES / 1000} thousand are possible, else the game gets slow. Make it simpler in the program or app it comes from.`
    return null
  } catch { return no }
}

/// What people have, and how long it usually is, in metres.
export const THINGS = [['motorbike', 'Motorbike or scooter', 'My motorbike', 2], ['bicycle', 'Bicycle', 'My bicycle', 1.8], ['car', 'Car', 'My car', 4.2], ['auto', 'Auto rickshaw', 'My auto', 2.7], ['dog', 'Dog', 'My dog', 0.9], ['cow', 'Cow', 'My cow', 2.2], ['other', 'Something else', '', '']]
/// One asset as it is kept: ASSETS in contract.txt.
export function record({ name, what = null, kind, file, small = null, wide, ratio = 1, now = Date.now(), chance = Math.random() }) {
  const high = Math.min(60, Math.max(0.05, wide * ratio)); return { v: 1, id: `${now.toString(36)}-${Math.floor(chance * 1e12).toString(36)}`, name: name.trim().replace(/\s+/g, ' ').slice(0, 40), what, kind, file, small, wide, high, added: now, at: null }
}

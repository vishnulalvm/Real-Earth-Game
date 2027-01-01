// Reads one field of the GRIB2 files of the weather services, packed after CCSDS 121.0-B (data template 5.42), as ECMWF packs its open data. Nothing else of GRIB is known here.

/// The value of every bit pattern of the "second extension": two small numbers in one.
const PAIRS = []; for (let sum = 0; PAIRS.length < 512; sum++) for (let second = 0; second <= sum; second++) PAIRS.push([sum - second, second])

/// Unpacks `count` whole numbers of `bits` bits: blocks of `block` numbers, and after every `often` blocks a number is written out in full.
export function unpack(data, { bits, block, often, count }) {
  if (bits < 1 || bits > 16 || ![8, 16, 32, 64].includes(block) || often < 1) throw Error('this way of packing is not known')
  const out = new Uint16Array(count), idBits = bits > 8 ? 4 : 3, plain = (1 << idBits) - 1, most = 2 ** bits - 1, half = 2 ** (bits - 1), row = new Uint32Array(block * often)
  let at = 0, bit = 0, done = 0
  const get = n => { let v = 0; while (n > 0) { if (at >= data.length) throw Error('the field ends too early'); const free = 8 - bit, k = Math.min(free, n); v = (v << k) | ((data[at] >> (free - k)) & ((1 << k) - 1)); bit += k; n -= k; if (bit === 8) { bit = 0; at++ } } return v }
  /// How many zeros come before the next one.
  const zeros = () => { let n = 0; for (;;) { if (at >= data.length) throw Error('the field ends too early'); const rest = (data[at] << bit) & 255; if (rest) { const k = Math.clz32(rest) - 24; n += k; bit += k + 1; if (bit === 8) { bit = 0; at++ } return n } n += 8 - bit; bit = 0; at++ } }
  while (done < count) {
    const need = Math.min(row.length, count - done); let n = 0
    while (n < need) {
      const first = n === 0 ? 1 : 0, id = get(idBits)
      if (id === plain) for (let i = 0; i < block; i++) row[n++] = get(bits)
      else if (id > 0) {
        const k = id - 1, from = n + first; if (first) row[n] = get(bits)
        for (let i = from; i < n + block; i++) row[i] = zeros() << k
        if (k) for (let i = from; i < n + block; i++) row[i] |= get(k)
        n += block
      } else {
        const pairs = get(1), end = n + block; if (first) row[n++] = get(bits)
        if (pairs) while (n < end) { const two = PAIRS[zeros()]; if (!two) throw Error('the field is broken'); if (((end - n) & 1) === 0) row[n++] = two[0]; row[n++] = two[1] }
        // whole blocks of zeros. Five means: up to the end of this stretch of 64
        else { const b = (end - block) / block; let many = zeros() + 1; if (many === 5) many = Math.min(often - b, 64 - (b % 64)); else if (many > 5) many--; const to = Math.min(row.length, (b + many) * block); row.fill(0, n, to); n = to }
      }
    }
    // each number is the step from the one before, folded so that small steps are small numbers
    let v = row[0]; out[done] = v
    for (let i = 1; i < need; i++) { const d = row[i], up = (d + 1) >> 1, room = v >= half ? most - v : v; v = up <= room ? v + (d & 1 ? -up : up) : v >= half ? most - d : d; out[done + i] = v }
    done += need
  }
  return out
}

/// A field on a grid of latitudes and longitudes: {nx, ny, west, north, step, at, hours, values}. The values are whole numbers; `scale` makes real ones of them.
export function readField(file) {
  if (file.toString('latin1', 0, 4) !== 'GRIB' || file[7] !== 2 || Number(file.readBigUInt64BE(8)) !== file.length) throw Error('this is not one whole GRIB2 field')
  const part = {}; for (let o = 16; file.toString('latin1', o, o + 4) !== '7777';) { const long = file.readUInt32BE(o); if (long < 5 || o + long > file.length - 4) throw Error('the field is broken'); part[file[o + 4]] = file.subarray(o, o + long); o += long }
  const [, when, , grid, product, how, mask, data] = [0, 1, 2, 3, 4, 5, 6, 7].map(k => part[k]), signed = (b, o, n) => { const v = b.readUIntBE(o, n), top = 2 ** (8 * n - 1); return v >= top ? top - v : v }
  if (!when || !grid || !product || !how || !mask || !data || grid.readUInt16BE(12) !== 0 || how.readUInt16BE(9) !== 42 || mask[5] !== 255 || grid[71] !== 0 || !(how[21] & 8)) throw Error('this kind of field is not known')
  const nx = grid.readUInt32BE(30), ny = grid.readUInt32BE(34), count = how.readUInt32BE(5); if (nx * ny !== count || count > 4e6) throw Error('the field has a wrong size')
  return {
    nx, ny, north: signed(grid, 46, 4) / 1e6, west: signed(grid, 50, 4) / 1e6, step: grid.readUInt32BE(63) / 1e6, kind: `${file[6]}.${product[9]}.${product[10]}`,
    at: Date.UTC(when.readUInt16BE(12), when[14] - 1, when[15], when[16], when[17]), hours: product.readUInt32BE(18), low: how.readFloatBE(11), scale: 2 ** signed(how, 15, 2) / 10 ** signed(how, 17, 2),
    values: unpack(data.subarray(5), { bits: how[19], block: how[22], often: how.readUInt16BE(23), count }),
  }
}

// Reads tables: CSV with commas, semicolons or tabs, whatever the order of the columns.
import { no } from './limits.mjs'

export function text(b) {
  if (b[0] === 0xff && b[1] === 0xfe || b[0] === 0xfe && b[1] === 0xff) throw no('Save the file as UTF-8 text.')
  if (b.subarray(0, 4000).includes(0)) throw no('This is not a text file, and not one of the forms that can be read here.')
  return b.toString('utf8').replace(/^\ufeff/, '')
}
/// A number, or NaN. Never 0 for an empty place.
export const pick = v => v === undefined || v === '' ? NaN : +v

export function columns(b) {
  const t = text(b); let at = 0
  const line = () => { while (at < t.length) { let e = t.indexOf('\n', at); if (e < 0) e = t.length; const l = t.slice(at, e).trim(); at = e + 1; if (l.length > 2000) throw no('A line of this file is too long for a table.'); if (l && l[0] !== '#') return l } return null }
  const first = line() ?? '', by = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0]
  // With semicolons, a comma is the point of a number.
  const cut = l => l.split(by).map(v => { v = v.trim().replace(/^"(.*)"$/, '$1').trim(); return by === ',' || !/^[-+]?\d+,\d+$/.test(v) ? v : v.replace(',', '.') })
  const names = cut(first).map(n => n.toLowerCase())
  return { names, find: (...say) => names.findIndex(n => say.includes(n.replace(/\s*[([].*$/, '').trim().replaceAll(' ', '_'))), *rows() { let l; while ((l = line())) yield cut(l) } }
}

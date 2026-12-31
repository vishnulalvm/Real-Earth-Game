// Who asks, and how often. No visitor may use up what all of them share.
/// The address of a visitor. A home with the new long addresses owns many of them, so only its first half counts. TRUST_PROXY is for a server behind another one: that one writes the true address at the end of its header.
export function visitor(req, trust = process.env.TRUST_PROXY === '1') {
  const a = (trust && req?.headers?.['x-forwarded-for']?.split(',').at(-1).trim() || req?.socket?.remoteAddress || 'nobody').replace(/^::ffff:(?=\d+\.)/, '')
  if (!a.includes(':')) return a
  const [front, back] = a.split('::'), left = front.split(':').filter(Boolean), right = back?.split(':').filter(Boolean) ?? []
  return [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right].slice(0, 4).join(':')
}
/// A gate for each visitor: true while there were fewer than `most` in the last `ms`.
export function gate(most, { ms = 60e3, now = Date.now } = {}) {
  const seen = new Map()
  return req => {
    const who = visitor(req), t = now(), times = seen.get(who) ?? []; while (times.length && times[0] <= t - ms) times.shift()
    if (seen.size > 5000) for (const [w, l] of seen) if (!(l.at(-1) > t - ms)) seen.delete(w)
    seen.set(who, times); if (times.length >= most) return false; times.push(t); return true
  }
}

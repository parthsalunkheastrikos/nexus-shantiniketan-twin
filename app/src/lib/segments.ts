import type { P } from '../data/types'
import { sub, unit } from './geo'

interface Line { dir: P; off: number; spans: [number, number][] }

/**
 * A set of wall lines. Neighbouring rooms each draw the wall they share; adding both here leaves one wall.
 * Openings are cut with subtract(). Lines closer than `tol` and nearly parallel count as the same wall.
 */
export class SegmentSet {
  private lines: Line[] = []
  constructor(private tol = 0.3) {}

  private locate(a: P, b: P) {
    let dir = unit(sub(b, a))
    if (dir[0] < -1e-6 || (Math.abs(dir[0]) <= 1e-6 && dir[1] < 0)) dir = [-dir[0], -dir[1]]
    const off = (dir[0] * (a[1] + b[1]) - dir[1] * (a[0] + b[0])) / 2
    const near = this.lines.filter((l) => Math.abs(l.dir[0] * dir[1] - l.dir[1] * dir[0]) < 0.035 && Math.abs(this.offsetAt(l, a, b)) < this.tol)
    return { dir, off, near }
  }
  private offsetAt(l: Line, a: P, b: P) {
    return l.dir[0] * ((a[1] + b[1]) / 2) - l.dir[1] * ((a[0] + b[0]) / 2) - l.off
  }
  private span(l: Line, a: P, b: P): [number, number] {
    const s = a[0] * l.dir[0] + a[1] * l.dir[1], t = b[0] * l.dir[0] + b[1] * l.dir[1]
    return s < t ? [s, t] : [t, s]
  }
  add(a: P, b: P) {
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05) return
    const { dir, off, near } = this.locate(a, b)
    let line = near[0]
    if (!line) this.lines.push((line = { dir, off, spans: [] }))
    const all = [...line.spans, this.span(line, a, b)].sort((p, q) => p[0] - q[0])
    const out: [number, number][] = []
    for (const s of all) {
      const last = out[out.length - 1]
      if (last && s[0] <= last[1] + 0.12) last[1] = Math.max(last[1], s[1])
      else out.push([s[0], s[1]])
    }
    line.spans = out
  }
  subtract(a: P, b: P) {
    for (const line of this.locate(a, b).near) {
      const [s, t] = this.span(line, a, b)
      line.spans = line.spans.flatMap(([p, q]): [number, number][] => {
        if (t <= p || s >= q) return [[p, q]]
        const r: [number, number][] = []
        if (s - p > 0.08) r.push([p, s])
        if (q - t > 0.08) r.push([t, q])
        return r
      })
    }
  }
  list(): [P, P][] {
    return this.lines.flatMap((l) => l.spans.map(([s, t]): [P, P] => {
      const n: P = [-l.dir[1] * l.off, l.dir[0] * l.off]
      return [[l.dir[0] * s + n[0], l.dir[1] * s + n[1]], [l.dir[0] * t + n[0], l.dir[1] * t + n[1]]]
    }))
  }
}

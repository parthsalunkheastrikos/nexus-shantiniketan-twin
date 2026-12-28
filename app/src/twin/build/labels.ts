import type { P } from '../../data/types'
import { bbox, distToEdge, gridIn, inPoly } from '../../lib/geo'

export interface LabelFit { at: P; /** radians, counter-clockwise */ angle: number; height: number; lines: string[] }

/** The best two-line split of a name, or null for a single word. */
export function splitName(text: string, aspect: (s: string) => number): string[] | null {
  const words = text.split(' ')
  let best: string[] | null = null, score = Infinity
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(aspect(pair[0]), aspect(pair[1]))
    if (w < score) { score = w; best = pair }
  }
  return best
}

/** Largest flat text that fits inside a unit. Tries one and two lines, along and across the plan. */
export function fitLabel(poly: P[], text: string, aspect: (s: string) => number, max = 2.6, columns: P[] = [], rooms: P[][] = []): LabelFit | null {
  const two = splitName(text, aspect)
  const layouts = two ? [[text], two] : [[text]]
  const posts = columns.filter((c) => inPoly(c, poly))
  const b = bbox(poly), step = Math.max(0.35, Math.min(b.w, b.h) / 11)
  const centres = gridIn(poly, step).filter((p) => !rooms.some((r) => inPoly(p, r))).map((p) => ({ p, d: distToEdge(p, poly) })).sort((x, y) => y.d - x.d).slice(0, 90)
  // Text that reads left to right wins unless turning it gains a clear 15 %.
  const weight = (angle: number) => (angle === 0 ? 1 : 0.87)
  let found: LabelFit | null = null
  for (const lines of layouts) for (const angle of [0, Math.PI / 2]) {
    const w = Math.max(...lines.map(aspect)), h = lines.length * 1.12 // plus a margin below, so walls do not cover the ends
    for (const { p } of centres) {
      let lo: number = found ? (found.height * weight(found.angle) * 1.02) / weight(angle) : 0.12, hi = max
      if (lo >= max || !fits(poly, posts, rooms, p, angle, w * lo, h * lo)) continue
      for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (fits(poly, posts, rooms, p, angle, w * mid, h * mid)) lo = mid; else hi = mid }
      found = { at: p, angle, height: lo, lines }
    }
  }
  return found && { ...found, height: found.height * 0.92 }
}

function fits(poly: P[], posts: P[], rooms: P[][], c: P, angle: number, w: number, h: number) {
  const cos = Math.cos(angle), sin = Math.sin(angle)
  for (const p of posts) {
    const x = p[0] - c[0], y = p[1] - c[1]
    if (Math.abs(x * cos + y * sin) < w / 2 + 0.6 && Math.abs(y * cos - x * sin) < h / 2 + 0.6) return false
  }
  for (const x of [-0.5, -0.38, -0.25, -0.12, 0, 0.12, 0.25, 0.38, 0.5]) for (const y of [-0.5, 0, 0.5]) {
    const u = x * (w + 0.9), v = y * (h + 0.75)
    const e = c[0] + u * cos - v * sin, n = c[1] + u * sin + v * cos
    // The model is mostly seen from the south, where a wall hides the strip of floor right behind it.
    if (!inPoly([e, n], poly) || !inPoly([e, n - 0.7], poly) || rooms.some((r) => inPoly([e, n], r))) return false
  }
  return true
}

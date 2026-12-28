import { clamp, dist, left, lerp, sub, unit } from '../lib/geo'
import type { P } from './types'

/** Ground and drives around the car park entry. Same formulas as blender/exterior/siteplan.py: change both together. */
const interp = (xs: number[], ys: number[]) => (x: number) => {
  if (x <= xs[0]) return ys[0]
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1])
  return ys[ys.length - 1]
}
const smooth = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k) }
const faceLine = (e: number) => -41.86 - 0.2 * e
const zFace = interp([-140, -95, -68, -50, -17, 17, 25, 50, 62, 90, 140], [-5.2, -4.8, -4.2, -3.6, -0.02, -0.02, -0.7, -2.0, -2.3, -2.8, -3.2])
const zRoad = interp([-230, -90, -40, 10, 60, 230], [-6.0, -5.0, -3.4, -2.1, -2.5, -3.8])
export function groundHeight([e, n]: P) {
  const south = zFace(e) + (zRoad(e) - zFace(e)) * smooth((faceLine(e) - n - 8.5) / 6.6)
  return south + (-5.4 - south) * (e > 0 ? smooth((n + 48) / 62) : smooth((n + 30) / 50))
}

export interface Track { pts: P[]; at: number[]; len: number }
export const track = (pts: P[]): Track => { const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + dist(pts[i - 1], pts[i])); return { pts, at, len: at[at.length - 1] } }
/** Rounds the corners of a polyline (Chaikin). */
export function round(pts: P[], times = 3): P[] {
  let out = pts
  for (let k = 0; k < times; k++) out = [out[0], ...out.slice(0, -1).flatMap((p, i) => [lerp(p, out[i + 1], 0.25), lerp(p, out[i + 1], 0.75)]), out[out.length - 1]]
  return out
}
export function along(t: Track, s: number): { at: P; dir: P } {
  const k = clamp(s, 0, t.len)
  let i = 1
  while (i < t.at.length - 1 && t.at[i] < k) i++
  return { at: lerp(t.pts[i - 1], t.pts[i], (k - t.at[i - 1]) / Math.max(0.01, t.at[i] - t.at[i - 1])), dir: unit(sub(t.pts[i], t.pts[i - 1])) }
}
/** A lane beside a track, with its own arc length, so that cars keep their distance on the inside of a bend too. */
export function lane(t: Track, side: number): Track {
  const out: P[] = []
  for (let s = 0; s <= t.len; s += 1.2) { const a = along(t, Math.max(0, s - 1.2)), b = along(t, Math.min(t.len, s + 1.2)), p = along(t, s).at, n = left(unit(sub(b.at, a.at))); out.push([p[0] + n[0] * side, p[1] + n[1] * side]) }
  // on the inside of a tight bend the offset can fold back on itself: drop the points that step backwards
  return track(out.filter((p, i) => i === 0 || dist(p, out[i - 1]) > 0.5))
}
/** Centre line of the main road, and a lane beside it. Positive is the kerb side of the mall. */
const road = (e: number, side: number): P => [e, -80.5 - 0.25 * e + side * 1.031]
const span = (from: number, to: number, side: number): P[] => Array.from({ length: 24 }, (_, i) => road(from + ((to - from) * i) / 23, side))

const GATE: P[] = [[-61, -57], [-58.6, -51.5], [-61, -45], [-68, -40], [-78, -37.4], [-87, -34.6], [-91.6, -27], [-91.8, -17], [-91, -8], [-89, -2], [-84.5, 0.4]]
/** Off the main road, through the south-west gate and up the west drive to Entry 2. */
export const DRIVE = track(round(GATE))
/** The kerb lane of the main road up to the gate. A queue that leaves the drive stands here. */
export const KERB = track(round([...span(-230, -74, 7), [-66, -57.6], [-61, -57]], 2))
/** Sent elsewhere: on along the west road, then right to Entry 1 and the decks. Never through the queue. */
export const TO_DECKS = track(round([...span(-230, -158, 7), [-146, -40], [-138, -23], [-126, -9], [-110, 1.5], [-101, 14], [-95, 24.5], [-88, 26], [-77, 24.4]]))
export const TO_RAMP = track([...KERB.pts, ...DRIVE.pts.slice(1)])
/** Passing traffic on the main road, both ways. Scenery: these cars are not counted by any system. */
export const PASSING = [track(span(-232, 232, 3)), track(span(232, -232, -3)), track(span(232, -232, -7))]
/** Length of the entry lane in cars. The rule says 24 fit; the next one stands on the main road. */
export const LANE_CARS = 24
export const SIGN_SPOTS: Record<string, { at: P; turn: number }> = { 'SIGN-P-BASE': { at: [-101, -30], turn: -0.75 }, 'SIGN-P-DECK': { at: [-74, -52.5], turn: -0.35 } }

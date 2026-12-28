import type { P, Unit } from '../../data/types'
import { FASCIA_COLORS, SIGN_COLORS } from '../../data/brands'
import { add, dist, edges, inPoly, left, lerp, mul, sub, unit } from '../../lib/geo'
import { type LevelContext, objOf, SHOP } from './context'
import { CUT, MeshBuilder } from './meshBuilder'
import { C } from './palette'

export interface SignSpec {
  obj: number; unitId: string; at: P; dir: P; y: number
  maxW: number; maxH: number; color: string; kannada: boolean
}

export function buildShopfronts(ctx: LevelContext, m: MeshBuilder, glass: MeshBuilder): SignSpec[] {
  const signs: SignSpec[] = []
  if (ctx.level.id === 'RF') return signs
  for (const u of ctx.units) {
    if (u.id === 'UG-TOASTINA') continue // an open event floor today, see data/overrides.ts
    if (u.kiosk) kiosk(u, m, signs)
    else for (const [a, b] of mergeRuns(u.frontage)) if (dist(a, b) > 1.2) front(u, a, b, m, glass, signs)
  }
  return signs
}

/** Consecutive collinear frontage pieces are one shopfront. */
export function mergeRuns(runs: [P, P][]): [P, P][] {
  const out: [P, P][] = []
  for (const [a, b] of runs) {
    const last = out[out.length - 1]
    if (last && dist(last[1], a) < 0.1) {
      const d = unit(sub(last[1], last[0])), e = unit(sub(b, a))
      if (d[0] * e[0] + d[1] * e[1] > 0.995) { last[1] = b; continue }
    }
    out.push([a, b])
  }
  return out
}

/** Orients a frontage so that the outside is on the right-hand side of a->b. */
export function orient(u: Unit, a: P, b: P) {
  const d = unit(sub(b, a)), out = mul(left(d), -1)
  return inPoly(add(lerp(a, b, 0.5), mul(out, 0.4)), u.polygon)
    ? { a: b, b: a, d: mul(d, -1), out: mul(out, -1) }
    : { a, b, d, out }
}

function front(u: Unit, p0: P, p1: P, m: MeshBuilder, glass: MeshBuilder, signs: SignSpec[]) {
  const { a, b, d, out } = orient(u, p0, p1), obj = objOf(u.id), cut = CUT.sink, len = dist(a, b)
  const hall = u.id === 'TF-006', fascia = FASCIA_COLORS[u.name] ?? C.blackStone
  const inn = mul(out, -0.12), p = add(a, inn), q = add(b, inn), pier = u.anchor && !hall ? 0.7 : 0.4
  for (const c of [add(p, mul(d, pier / 2)), add(q, mul(d, -pier / 2))]) m.box(c, d, pier, 0.34, 0, SHOP.top, { color: C.blackStone, rough: 0.35, obj, cut })
  // Bulkhead with a cove light under it; the sign letters sit on its face.
  const f0 = add(p, mul(d, pier)), f1 = add(q, mul(d, -pier))
  m.bar(f0, f1, 0.34, SHOP.glass, SHOP.top, { color: fascia, rough: 0.55, obj, cut }, { bottom: true, ends: false })
  m.bar(f0, f1, 0.1, SHOP.glass - 0.05, SHOP.glass, { color: C.cove, glow: 0.9, obj, cut }, { bottom: true, top: false, ends: false })
  const clear = len - 2 * pier
  if (!hall) glazing(u, p, d, out, pier, clear, m, glass)
  const count = Math.max(1, Math.min(3, Math.floor(len / 26) + 1))
  for (let i = 0; i < count; i++) signs.push({
    obj, unitId: u.id, at: add(lerp(a, b, (i + 0.5) / count), mul(out, 0.075)), dir: d, y: (SHOP.glass + SHOP.top) / 2,
    maxW: Math.min((clear / count) * 0.88, u.anchor ? 12 : 7.5), maxH: u.anchor ? 0.85 : 0.72, color: SIGN_COLORS[u.name] ?? '#ffffff', kannada: true,
  })
}

/** Glass either side of an open doorway in the middle, with a window plinth behind it. */
function glazing(u: Unit, p: P, d: P, out: P, pier: number, clear: number, m: MeshBuilder, glass: MeshBuilder) {
  const obj = objOf(u.id), cut = CUT.sink
  const door = Math.min(clear, u.anchor ? Math.min(9, clear * 0.6) : Math.max(1.9, clear * 0.34)), side = (clear - door) / 2
  if (side < 0.5) return
  const frame = { color: C.darkSteel, metal: 0.4, rough: 0.4, obj, cut }
  for (const s0 of [pier, pier + side + door]) {
    const g0 = add(p, mul(d, s0)), g1 = add(p, mul(d, s0 + side)), n = Math.max(1, Math.round(side / 2.1))
    glass.bar(g0, g1, 0.03, 0.1, SHOP.glass, { color: C.glass, obj, cut }, { top: false, ends: false })
    m.bar(g0, g1, 0.14, 0, 0.12, frame)
    for (let i = 0; i <= n; i++) m.box(lerp(g0, g1, i / n), d, 0.05, 0.08, 0.1, SHOP.glass, frame)
    if (side > 1.4) m.bar(add(g0, mul(out, -0.75)), add(g1, mul(out, -0.75)), 0.7, 0, 0.35, { color: C.white, obj })
  }
}

/** Counter ring with a lit header on two posts. */
function kiosk(u: Unit, m: MeshBuilder, signs: SignSpec[]) {
  const obj = objOf(u.id), ring = edges(u.polygon), big = u.areaSqft > 400
  const c: P = u.polygon.reduce((s, p) => add(s, mul(p, 1 / u.polygon.length)), [0, 0] as P)
  const long = ring.reduce((x, e) => (dist(...e) > dist(...x) ? e : x))
  const d = unit(sub(long[1], long[0])), w = dist(...long), depth = Math.min(...ring.map(([p, q]) => dist(p, q)))
  ring.forEach(([a, b], i) => {
    if (big && i % 2) return
    m.bar(lerp(a, c, 0.06), lerp(b, c, 0.06), Math.min(0.55, depth * 0.3), 0.05, 1.05, { color: '#efe6da', top: '#4b4347', rough: 0.5, obj })
  })
  m.box(c, d, w * (big ? 0.3 : 0.45), depth * 0.22, 0.05, big ? 2.1 : 1.8, { color: C.wood, obj })
  const y0 = big ? 2.75 : 2.2, y1 = y0 + (big ? 0.75 : 0.5), hd = Math.min(0.5, depth * 0.4)
  for (const k of [-0.42, 0.42]) m.box(add(c, mul(d, w * k)), d, 0.08, 0.08, 0, y0, { color: C.darkSteel, obj })
  m.box(c, d, w * 0.92, hd, y0, y1, { color: FASCIA_COLORS[u.name] ?? C.blackStone, rough: 0.5, obj }, true)
  for (const k of [1, -1]) signs.push({
    obj, unitId: u.id, at: add(c, mul(left(d), k * (hd / 2 + 0.03))), dir: mul(d, -k), y: (y0 + y1) / 2,
    maxW: w * 0.84, maxH: (y1 - y0) * 0.72, color: SIGN_COLORS[u.name] ?? '#ffffff', kannada: false,
  })
}

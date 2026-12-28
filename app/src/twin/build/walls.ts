import type { Area, P } from '../../data/types'
import { add, dist, edges, inPoly, left, lerp, mul, sub, unit } from '../../lib/geo'
import { type Escalator, type LevelContext, ESCALATORS, objOf } from './context'
import { balustradeRuns } from './floors'
import { CUT, MeshBuilder, type V3 } from './meshBuilder'
import { C } from './palette'

const PUBLIC = new Set<Area['kind']>(['passage', 'bridge', 'lobby', 'seating'])
const v3 = (p: P, y: number): V3 => [p[0], y, -p[1]]

export function buildWalls(ctx: LevelContext, m: MeshBuilder, glass: MeshBuilder) {
  const h = (ctx.level.height || 3.4) - 0.6
  const roof = ctx.level.id === 'RF'
  const wall = { color: C.plaster, top: C.cutLine, cut: CUT.lower, foot: 0.16 }
  for (const [a, b] of ctx.partitions) m.bar(a, b, 0.18, 0, h, wall)
  for (const [a, b] of ctx.exterior) m.bar(a, b, 0.4, 0, roof ? 1.2 : h, { ...wall, color: '#e6e0d8', top: roof ? C.white : C.cutLine })
  for (const { a, b, parapet } of ctx.open) {
    if (parapet) m.bar(a, b, 0.2, 0, 1.1, { color: C.white, foot: 0.1 })
    else curtainWall(a, b, h, m, glass)
  }
  if (!roof) for (const c of ctx.level.columns) {
    const atrium = Math.abs(Math.abs(c[0]) - 8.45) < 0.8 && c[1] > -30 && c[1] < 31
    m.box(c, [1, 0], 0.9, 0.9, 0, h, { color: atrium ? C.black : '#e2dcd3', top: C.cutLine, rough: atrium ? 0.25 : 0.8, cut: CUT.lower, foot: 0.1 })
  }
  for (const [a, b] of balustradeRuns(ctx)) rail(a, b, 0.12, 0.12, m, glass)
  buildDoors(ctx, m)
}

function curtainWall(a: P, b: P, h: number, m: MeshBuilder, glass: MeshBuilder) {
  const n = Math.max(1, Math.round(dist(a, b) / 1.6)), steel = { color: C.darkSteel, metal: 0.5, rough: 0.4, cut: CUT.lower }
  for (let i = 0; i <= n; i++) m.box(lerp(a, b, i / n), [1, 0], 0.09, 0.09, 0, h, steel)
  m.bar(a, b, 0.09, 2.5, 2.6, steel)
  glass.bar(a, b, 0.03, 0.05, h, { color: C.glass, cut: CUT.lower }, { top: false, ends: false })
}

/** Glass panels between flat steel posts with a metal rail, 1.1 m high. */
export function rail(a: P, b: P, ya: number, yb: number, m: MeshBuilder, glass: MeshBuilder) {
  const len = dist(a, b), n = Math.max(1, Math.round(len / 1.45)), d = unit(sub(b, a))
  const steel = { color: C.steel, metal: 0.8, rough: 0.35 }
  for (let i = 0; i <= n; i++) {
    const y = ya + ((yb - ya) * i) / n
    m.box(lerp(a, b, i / n), d, 0.05, 0.05, y - 0.1, y + 0.95, steel)
  }
  const w = mul(left(d), 0.03), y0 = ya + 0.95, y1 = yb + 0.95
  const p = sub(a, w), q = sub(b, w), r = add(b, w), s = add(a, w)
  m.quad(v3(p, y0), v3(q, y1), v3(q, y1 + 0.06), v3(p, y0 + 0.06), steel)
  m.quad(v3(r, y1), v3(s, y0), v3(s, y0 + 0.06), v3(r, y1 + 0.06), steel)
  m.quad(v3(p, y0 + 0.06), v3(q, y1 + 0.06), v3(r, y1 + 0.06), v3(s, y0 + 0.06), steel)
  glass.quad(v3(a, ya), v3(b, yb), v3(b, yb + 0.92), v3(a, ya + 0.92), { color: C.glass })
}

/** Doors where a closed room touches a public floor: steel for lifts, painted leaves for the rest. */
function buildDoors(ctx: LevelContext, m: MeshBuilder) {
  const signs: Partial<Record<Area['kind'], string>> = { liftCore: '#ffcf7a', stair: '#7fd6a2', toilet: '#8cc4e8', service: '#cfc7cd' }
  for (const area of ctx.areas) {
    const sign = signs[area.kind]
    if (!sign || area.id.endsWith('RAMP-CORE')) continue
    const lift = area.kind === 'liftCore', obj = objOf(area.id)
    const best = publicEdge(ctx, area)
    if (!best) continue
    const { a, b, out } = best, d = unit(sub(b, a)), n = lift ? Math.max(1, Math.floor(dist(a, b) / 2.6)) : 1
    for (let i = 0; i < n; i++) {
      const c = add(lerp(a, b, (i + 0.5) / n), mul(out, 0.1))
      m.box(c, d, lift ? 1.5 : 1.1, 0.1, 0, 2.3, { color: lift ? C.blackStone : '#efe9e1', obj, rough: 0.5 })
      m.box(add(c, mul(out, 0.04)), d, lift ? 1.2 : 0.92, 0.08, 0.02, 2.15, { color: lift ? C.steel : C.door, metal: lift ? 0.8 : 0, rough: 0.35, obj })
      if (lift) m.box(add(c, mul(out, 0.07)), d, 0.02, 0.06, 0.02, 2.15, { color: C.black, obj })
      m.box(add(c, mul(out, 0.08)), d, 0.5, 0.05, 2.36, 2.6, { color: sign, glow: 0.8, obj })
    }
  }
}

/** The longest edge of a room that opens on public space, with its outward direction. */
export function publicEdge(ctx: LevelContext, area: Area) {
  let best: { a: P; b: P; out: P } | undefined
  for (const [a, b] of edges(area.polygon)) {
    const out = mul(left(unit(sub(b, a))), -1)
    const touches = [0.25, 0.5, 0.75].some((t) => {
      const p = add(lerp(a, b, t), mul(out, 0.7))
      return ctx.areas.some((x) => PUBLIC.has(x.kind) && inPoly(p, x.polygon)) && !ctx.inUnit(p)
    })
    if (touches && dist(a, b) > 1.1 && (!best || dist(a, b) > dist(best.a, best.b))) best = { a, b, out }
  }
  return best
}

/** Stairs as real flights; escalator trusses, side glass and handrails. Moving steps are instanced elsewhere. */
export function buildStairs(ctx: LevelContext, m: MeshBuilder, glass: MeshBuilder) {
  for (const area of ctx.areas) if (area.kind === 'stair') stair(ctx, area, m)
  for (const e of ESCALATORS) if (e.from.id === ctx.level.id) escalator(e, m, glass)
}

function stair(ctx: LevelContext, area: Area, m: MeshBuilder) {
  const obj = objOf(area.id), raised = /raised seating/.test(area.label ?? '')
  const top = raised ? 1.65 : ctx.level.height * 0.5
  if (!top) return
  const long = edges(area.polygon).reduce((x, e) => (dist(...e) > dist(...x) ? e : x))
  const [a, b] = long, len = dist(a, b), d = unit(sub(b, a)), n = left(d)
  const w = Math.max(...area.polygon.map((p) => { const r = sub(p, a); return Math.abs(r[0] * n[0] + r[1] * n[1]) }))
  const steps = Math.round(top / 0.18), run = (len - (raised ? 0 : 1.6)) / steps, lane = raised ? w : Math.max(0.9, (w - 0.3) / 2)
  for (let i = 0; i < steps; i++) {
    const s = { color: i % 2 ? '#bcb2b4' : '#a79ca1', obj, cut: raised ? CUT.keep : CUT.lower }
    m.box(add(add(a, mul(d, run * (i + 0.5))), mul(n, lane / 2 + 0.05)), d, run, lane - 0.1, 0, (i + 1) * (top / steps), s)
    if (raised || w <= 2.4) continue
    const y = top + i * (top / steps)
    m.box(add(add(b, mul(d, -run * (i + 0.5) - 1.6)), mul(n, w - lane / 2 - 0.05)), d, run, lane - 0.1, Math.max(0, y - 0.3), y + top / steps, s)
  }
}

function escalator(e: Escalator, m: MeshBuilder, glass: MeshBuilder) {
  const obj = objOf(e.area.id), side = left(e.dir), hw = e.width / 2
  // 1.1 m of level tread at each landing, then the incline.
  const lo = add(e.low, mul(e.dir, 1.1)), hi = add(e.high, mul(e.dir, -1.1))
  const path: [P, number][] = [[e.low, e.y0], [lo, e.y0], [hi, e.y1], [e.high, e.y1]]
  const skirt = { color: '#d9d6d2', obj, rough: 0.5 }, rubber = { color: C.rubber, obj, rough: 0.6 }
  for (const k of [-1, 1]) {
    const off = mul(side, k * (hw - 0.06))
    for (let i = 0; i < 3; i++) {
      const [p, yp] = path[i], [q, yq] = path[i + 1], drop = i === 1 ? 0.75 : 0.35
      const a = add(p, off), b = add(q, off), o = mul(side, k * 0.1), a2 = add(a, o), b2 = add(b, o)
      const panel = (r: P, s: P, flip: boolean) => flip
        ? m.quad(v3(s, yq - drop), v3(r, yp - drop), v3(r, yp + 0.22), v3(s, yq + 0.22), skirt)
        : m.quad(v3(r, yp - drop), v3(s, yq - drop), v3(s, yq + 0.22), v3(r, yp + 0.22), skirt)
      panel(a, b, k > 0); panel(a2, b2, k < 0)
      const [t0, t1] = k > 0 ? [a, a2] : [a2, a], [u0, u1] = k > 0 ? [b, b2] : [b2, b]
      m.quad(v3(t0, yp + 0.22), v3(t1, yp + 0.22), v3(u1, yq + 0.22), v3(u0, yq + 0.22), { ...skirt, color: '#bdb9b5' })
      m.quad(v3(t0, yp + 0.22), v3(u0, yq + 0.22), v3(u1, yq + 0.22), v3(t1, yp + 0.22), { ...skirt, color: '#bdb9b5' })
      glass.quad(v3(a, yp + 0.22), v3(b, yq + 0.22), v3(b, yq + 0.92), v3(a, yp + 0.92), { color: C.glass, obj })
      const w = mul(side, 0.05), a0 = sub(a, w), a1 = add(a, w), b0 = sub(b, w), b1 = add(b, w)
      m.quad(v3(a0, yp + 1), v3(b0, yq + 1), v3(b1, yq + 1), v3(a1, yp + 1), rubber)
      m.quad(v3(a1, yp + 1), v3(b1, yq + 1), v3(b0, yq + 1), v3(a0, yp + 1), rubber)
      m.quad(v3(a0, yp + 0.92), v3(b0, yq + 0.92), v3(b0, yq + 1), v3(a0, yp + 1), rubber)
      m.quad(v3(b1, yq + 0.92), v3(a1, yp + 0.92), v3(a1, yp + 1), v3(b1, yq + 1), rubber)
    }
  }
  const l = mul(side, -hw - 0.04), r = mul(side, hw + 0.04), under = { color: '#c9c5c0', obj }
  m.quad(v3(add(lo, l), e.y0 - 0.75), v3(add(hi, l), e.y1 - 0.75), v3(add(hi, r), e.y1 - 0.75), v3(add(lo, r), e.y0 - 0.75), under)
  m.quad(v3(add(lo, r), e.y0 - 0.75), v3(add(hi, r), e.y1 - 0.75), v3(add(hi, l), e.y1 - 0.75), v3(add(lo, l), e.y0 - 0.75), under)
  for (const [p, q, y] of [[e.low, lo, e.y0], [hi, e.high, e.y1]] as [P, P, number][]) {
    m.bar(p, q, e.width - 0.2, y - 0.3, y + 0.05, { color: '#9b989a', metal: 0.6, rough: 0.4, obj })
  }
}

import type { P } from '../../data/types'
import { RAISED_AREAS } from '../../data/overrides'
import { add, dist, edges, left, lerp, mul, sub, unit } from '../../lib/geo'
import { type LevelContext, ESCALATORS, objOf, RAMP } from './context'
import { MeshBuilder } from './meshBuilder'
import { AREA_FLOOR, C, CATEGORY, FIN } from './palette'

const DRAW_ORDER = ['parking', 'outdoor', 'passage', 'bridge', 'lobby', 'service', 'seating', 'office', 'toilet', 'stair', 'liftCore', 'auditorium', 'garden', 'pool']
export const circle = (c: P, r: number, n = 48): P[] =>
  Array.from({ length: n }, (_, i) => [c[0] + Math.cos((i / n) * Math.PI * 2) * r, c[1] + Math.sin((i / n) * Math.PI * 2) * r])

/** Floors never glow, so the floor shader reads the "glow" slot as a pattern number / 16. */
const floorStyle = (color: string, fin: number, obj = 0, rough = 0.8) => ({ color, rough, glow: fin / 16, obj })

export function buildFloor(ctx: LevelContext) {
  const m = new MeshBuilder()
  const { level } = ctx
  const roof = level.id === 'RF'
  const inset = (poly: P[]): P[] => {
    const c = poly.reduce((s, p) => add(s, mul(p, 1 / poly.length)), [0, 0] as P)
    return poly.map((p) => add(p, mul(unit(sub(c, p)), 0.02)))
  }
  // Structural slab: everything not covered by a finish below shows this.
  const holes = [...level.voids.map(inset), ...(roof ? [] : [circle(RAMP.centre, RAMP.outer - 0.15)])]
  m.poly(level.outline, holes, -0.05, floorStyle(roof ? '#dedad3' : '#d2cdc6', FIN.plain))
  for (const kind of DRAW_ORDER) for (const a of ctx.areas) {
    if (a.kind !== kind || a.id.endsWith('RAMP-CORE')) continue
    let { color, fin } = AREA_FLOOR[a.kind]
    if (a.id === 'UG-P5') { color = '#6b6768'; fin = FIN.polished } // near-black granite event floor, visual-spec 6
    if (a.id === 'TF-SEAT-W') { color = '#d8cdbd'; fin = FIN.chequer }
    if (a.id === 'TF-CINE-FOYER') { color = '#e6dfd6'; fin = FIN.marble }
    if (/^(FF-BR-S|TF-P|TF-SEAT-E|UG-BR-N)/.test(a.id)) { color = '#b59a86'; fin = FIN.plank }
    if (/^Roof over/.test(a.label ?? '')) color = '#e9e6e0'
    const y = (RAISED_AREAS[a.id] ?? 0) + DRAW_ORDER.indexOf(kind) * 0.002
    const rough = fin === FIN.polished || fin === FIN.marble ? 0.35 : fin === FIN.water ? 0.1 : 0.82
    m.poly(a.polygon, [], y, floorStyle(color, fin, objOf(a.id), rough))
  }
  for (const u of ctx.units) {
    if (u.kiosk) continue
    const turf = u.id === 'RF-SHOP-TERRACE'
    const color = turf ? '#9db47a' : /Cinepolis/.test(u.name) ? '#cdc0c8' : u.status === 'operational' ? CATEGORY[u.category].floor : '#d8d4d2'
    const fin = turf ? FIN.turf : u.category === 'food' ? FIN.plank : FIN.plain
    m.poly(u.polygon, [], /Cinepolis/.test(u.name) ? 0.004 : 0.034, floorStyle(color, fin, objOf(u.id)))
  }
  for (const u of ctx.units) if (u.kiosk) m.poly(u.polygon, [], 0.045, u.id === 'UG-TOASTINA' ? floorStyle('#cbb9ab', FIN.plank, objOf(u.id)) : floorStyle(CATEGORY[u.category].floor, FIN.plank, objOf(u.id)))
  return m
}

/** Slab edges, atrium fascias, the raised food court and the ramp drum. */
export function buildSlab(ctx: LevelContext, m: MeshBuilder) {
  const { level } = ctx
  const roof = level.id === 'RF'
  for (const [a, b] of edges(level.outline)) m.face(a, b, -0.55, 0, { color: C.concrete })
  for (const v of level.voids) for (const [a, b] of edges(v)) {
    const out = mul(left(unit(sub(b, a))), -1)
    const area = ctx.inArea(add(lerp(a, b, 0.5), mul(out, 0.6)))
    // Side galleries carry deep pale panels; the central bridge is timber on every floor (visual-spec 6).
    const bridge = area?.kind === 'bridge' && /BR-C$/.test(area.id)
    m.face(b, a, roof ? -1.2 : -1.45, 0.12, { color: bridge ? C.timber : C.concrete, rough: 0.75 })
    m.bar(add(a, mul(out, 0.09)), add(b, mul(out, 0.09)), 0.18, 0, 0.12, { color: C.concreteDark })
  }
  for (const a of ctx.areas) {
    const h = RAISED_AREAS[a.id]
    if (h) for (const [p, q] of edges(a.polygon)) m.face(p, q, 0, h, { color: C.concrete, obj: objOf(a.id) })
  }
  if (!roof) buildRamp(ctx, m)
}

function buildRamp({ level }: LevelContext, m: MeshBuilder) {
  const n = 40, c = RAMP.centre, start = 0.95 // radians: the deck joins the drum on its north-east side
  const at = (i: number, r: number): P => [c[0] + Math.cos(start + (i / n) * Math.PI * 2) * r, c[1] + Math.sin(start + (i / n) * Math.PI * 2) * r]
  const obj = objOf(`${level.id}-RAMP`)
  if (level.id === '4F') { m.poly(circle(c, RAMP.outer), [], 0, { color: C.deck, obj }); return }
  const rise = level.height
  for (let i = 0; i < n; i++) {
    const y0 = (i / n) * rise, y1 = ((i + 1) / n) * rise, s = { color: C.deck, obj, rough: 0.9 }
    const a = at(i, RAMP.inner), b = at(i, RAMP.outer), d = at(i + 1, RAMP.inner), e = at(i + 1, RAMP.outer)
    m.quad([a[0], y0, -a[1]], [b[0], y0, -b[1]], [e[0], y1, -e[1]], [d[0], y1, -d[1]], s)
    m.quad([d[0], y1 - 0.3, -d[1]], [e[0], y1 - 0.3, -e[1]], [b[0], y0 - 0.3, -b[1]], [a[0], y0 - 0.3, -a[1]], s)
    // direction of travel, painted on the ramp
    if (i % 5 === 2) { const w = at(i, 8.6), z = at(i, 7.2), t = at(i + 1.6, 7.9), y = y0 + 0.03, y2 = ((i + 1.6) / n) * rise + 0.03; m.quad([z[0], y, -z[1]], [w[0], y, -w[1]], [t[0], y2, -t[1]], [t[0], y2, -t[1]], { color: '#fbf9f5', obj }) }
    for (const [r, flip] of [[RAMP.outer, false], [RAMP.inner, true]] as const) {
      const p = at(i, r), q = at(i + 1, r)
      const [u, v, yu, yv] = flip ? [q, p, y1, y0] : [p, q, y0, y1]
      m.quad([u[0], yu - 0.3, -u[1]], [v[0], yv - 0.3, -v[1]], [v[0], yv + 0.9, -v[1]], [u[0], yu + 0.9, -u[1]], { color: C.white, obj })
      m.quad([v[0], yv - 0.3, -v[1]], [u[0], yu - 0.3, -u[1]], [u[0], yu + 0.9, -u[1]], [v[0], yv + 0.9, -v[1]], { color: C.concrete, obj })
    }
  }
}

/** Underside of the slab above. Only shown when walking or looking up the atrium. */
export function buildCeiling(ctx: LevelContext, above: LevelContext | undefined) {
  const m = new MeshBuilder()
  if (!above) return m
  const holes = [...above.level.voids, circle(RAMP.centre, RAMP.outer)]
  m.poly(above.level.outline, holes, ctx.level.height - 0.6, { color: '#f4f1ec', rough: 0.95 }, false)
  return m
}

/** Points where balustrades must open: an escalator arrives or leaves here. */
export function landings(levelId: string): { at: P; half: number }[] {
  return ESCALATORS.flatMap((e) => {
    const half = e.width / 2 + 0.25, out: { at: P; half: number }[] = []
    if (e.from.id === levelId && e.y0 === 0) out.push({ at: e.low, half })
    if ((e.to?.id === levelId && e.y1 === e.from.height) || (e.from.id === levelId && e.y1 === 0)) out.push({ at: e.high, half })
    return out
  })
}

export function balustradeRuns(ctx: LevelContext): [P, P][] {
  const gaps = landings(ctx.level.id), runs: [P, P][] = []
  for (const v of ctx.level.voids) for (const [a, b] of edges(v)) {
    const d = unit(sub(b, a)), out = mul(left(d), -1), len = dist(a, b)
    const mid = add(lerp(a, b, 0.5), mul(out, 0.5)), shop = ctx.inUnit(mid)
    if (len < 0.3 || (shop && !shop.kiosk) || !ctx.inArea(mid)) continue
    let spans: [number, number][] = [[0, len]]
    for (const g of gaps) {
      const r = sub(g.at, a), t = r[0] * d[0] + r[1] * d[1], off = Math.abs(r[0] * d[1] - r[1] * d[0])
      if (off > 1.3 || t < -0.5 || t > len + 0.5) continue
      spans = spans.flatMap(([p, q]): [number, number][] => [[p, Math.min(q, t - g.half)], [Math.max(p, t + g.half), q]])
        .filter(([x, y]) => y - x > 0.25)
    }
    const shift = mul(out, 0.09)
    for (const [p, q] of spans) runs.push([add(add(a, mul(d, p)), shift), add(add(a, mul(d, q)), shift)])
  }
  return runs
}

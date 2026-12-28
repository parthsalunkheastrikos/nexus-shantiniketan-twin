import type { Area, P, Unit } from '../../data/types'
import { add, dist, distToEdge, edges, gridIn, hash, inPoly, left, lerp, mul, rotate, sub, unit } from '../../lib/geo'
import { type LevelContext, objOf } from './context'
import type { LabelFit } from './labels'
import { CUT, MeshBuilder } from './meshBuilder'
import { C } from './palette'

const TINTS: Record<Unit['category'], string[]> = {
  fashion: ['#b98f86', '#8f7f8c', '#d8c6b6', '#7f8c94'], beauty: ['#d3a3b5', '#f3ece8', '#b98ba0'], jewellery: ['#c8a95a', '#f0e8d8', '#5d5257'],
  electronics: ['#8ea2b0', '#e8edf0', '#5c6670'], food: ['#b48a68', '#8a6a52', '#d9b38c'], anchor: ['#b9a795', '#9d9198', '#d6cabb', '#8b9a9c'],
  entertainment: ['#6aa49b', '#d98b5f', '#7e6fa0', '#e0b43a'], home: ['#9aac84', '#c9b79f', '#7d8a72'], services: ['#a79fae', '#d9d2dc'], kids: ['#e0a53a', '#6fa8c9', '#d8736a'],
}

/** Shop furniture as plain massing. It gives scale and life; it is not a survey of the real layouts. */
export function buildFixtures(ctx: LevelContext, m: MeshBuilder, labels: Map<string, LabelFit>, aspect: (s: string) => number) {
  if (ctx.level.id === 'RF') return
  const free = (p: P, r: number) => ctx.level.columns.every((c) => Math.abs(c[0] - p[0]) > r + 0.45 || Math.abs(c[1] - p[1]) > r + 0.45)
  for (const u of ctx.units) {
    if (u.kiosk || u.status === 'vacant' || /Cinepolis/.test(u.name)) continue
    const lab = labels.get(u.id)
    // Keep the name painted on the floor readable.
    const clear = (p: P) => {
      if (!lab) return true
      const q = rotate(sub(p, lab.at), -lab.angle), w = Math.max(...lab.lines.map(aspect)) * lab.height
      return Math.abs(q[0]) > w / 2 + 0.7 || Math.abs(q[1]) > (lab.lines.length * lab.height * 1.15) / 2 + 0.6
    }
    if (u.id === 'TF-006' || (u.category === 'food' && ctx.level.id !== 'TF' && !u.name.startsWith('Maduloka'))) tables(u.polygon, objOf(u.id), m, (p) => clear(p) && free(p, 0.8), 2.7)
    else shop(u, m, (p) => clear(p) && free(p, 0.9))
  }
  for (const a of ctx.areas) {
    if (a.kind === 'seating' && a.id !== 'TF-SEAT-HALL') tables(a.polygon, objOf(a.id), m, (p) => !ctx.inUnit(p) && !ctx.isVoid(p) && free(p, 0.8), 2.5, a.id === 'TF-SEAT-W' ? 1.65 : 0)
    if (a.kind === 'auditorium' && ctx.level.id === 'TF') auditorium(a, m)
    if (a.kind === 'garden') planting(a, m)
  }
  if (ctx.level.id === 'LG') incube(ctx, m)
}

function shop(u: Unit, m: MeshBuilder, ok: (p: P) => boolean) {
  const obj = objOf(u.id), tint = TINTS[u.category], big = u.areaSqft > 4000
  const main = (u.frontage.length ? u.frontage : edges(u.polygon)).reduce((x, e) => (dist(...e) > dist(...x) ? e : x))
  const d = unit(sub(main[1], main[0])), n = left(d)
  const h = u.category === 'jewellery' ? 1.05 : u.category === 'electronics' ? 0.95 : u.name.startsWith('SPAR') ? 1.7 : 1.35
  const pitch = big ? 3.1 : 2.3, len = big ? 2.1 : 1.25, wid = u.category === 'electronics' ? 0.9 : 0.55
  for (const [a, b] of edges(u.polygon)) { // wall shelving
    if (!u.frontage.length || dist(a, b) < 2 || u.frontage.some(([p, q]) => dist(lerp(a, b, 0.5), lerp(p, q, 0.5)) < 0.6)) continue
    const e = unit(sub(b, a)), inn = mul(left(e), 0.36)
    m.bar(add(add(a, mul(e, 0.45)), inn), add(add(b, mul(e, -0.45)), inn), 0.38, 0.03, 2.05, { color: '#d8cec8', top: '#c9beb9', obj, cut: CUT.lower })
  }
  const rot = Math.atan2(d[1], d[0]), local = u.polygon.map((p) => rotate(p, -rot))
  gridIn(local, pitch).forEach((g, i) => {
    const p = rotate(g, rot), r = hash(p[0], p[1])
    if (r < 0.12 || distToEdge(p, u.polygon) < (big ? 1.7 : 1.35) || !ok(p)) return
    m.box(p, r > 0.86 ? n : d, len, wid, 0.03, h * (0.82 + 0.3 * hash(i, p[0])), { color: tint[Math.floor(r * 97) % tint.length], obj, foot: 0.2 })
  })
}

function tables(poly: P[], obj: number, m: MeshBuilder, ok: (p: P) => boolean, pitch: number, y = 0) {
  for (const p of gridIn(poly, pitch)) {
    if (distToEdge(p, poly) < 0.9 || !ok(p) || hash(p[0], p[1]) < 0.1) continue
    m.box(p, [1, 0], 0.85, 0.85, y + 0.7, y + 0.76, { color: '#efe7dc', obj })
    m.box(p, [1, 0], 0.09, 0.09, y + 0.02, y + 0.7, { color: C.darkSteel, obj })
    for (const [dx, dy] of [[0.72, 0], [-0.72, 0], [0, 0.72], [0, -0.72]] as P[]) {
      if (hash(p[0] + dx, p[1] + dy) < 0.12) continue
      m.box([p[0] + dx, p[1] + dy], [1, 0], 0.4, 0.4, y + 0.02, y + 0.46, { color: hash(p[1], dx) > 0.5 ? '#8a6a52' : '#5b4e55', obj })
    }
  }
}

/** Raked seat rows and a screen. */
function auditorium(a: Area, m: MeshBuilder) {
  const long = edges(a.polygon).reduce((x, e) => (dist(...e) > dist(...x) ? e : x)), d = unit(sub(long[1], long[0])), n = left(d), obj = objOf(a.id)
  const rot = Math.atan2(d[1], d[0]), local = a.polygon.map((p) => rotate(p, -rot))
  const xs = local.map((p) => p[0]), ys = local.map((p) => p[1])
  const x0 = Math.min(...xs) + 3.4, x1 = Math.max(...xs) - 0.8, y0 = Math.min(...ys) + 1.1, y1 = Math.max(...ys) - 1.1
  for (let i = 0; i < Math.floor((x1 - x0) / 1.05); i++) {
    const c = rotate([x0 + i * 1.05, (y0 + y1) / 2], rot)
    if (inPoly(c, a.polygon)) m.box(c, n, y1 - y0, 0.62, 0.02, 0.45 + i * 0.13, { color: '#7a3f55', top: '#96566d', obj })
  }
  m.box(rotate([x0 - 2.7, (y0 + y1) / 2], rot), n, (y1 - y0) * 0.86, 0.1, 0.5, 3.3, { color: '#f7f5f2', glow: 0.25, obj })
}

function planting(a: Area, m: MeshBuilder) {
  for (const p of gridIn(a.polygon, a.id === 'TF-PLANTER' ? 0.8 : 2.4)) {
    const r = hash(p[0], p[1])
    if (r > 0.25) m.cylinder(p, 0.25 + r * 0.45, 0.02, 0.4 + r * 0.9, { color: r > 0.6 ? C.leaf : C.green, obj: objOf(a.id) }, 6, 0.08)
  }
}

/** The Incube: twelve granite tiers from the lower ground stage up to the upper ground floor, with lime seats. */
function incube(ctx: LevelContext, m: MeshBuilder) {
  const obj = objOf('LG-INCUBE'), x0 = -8.1, x1 = 7.9, top = 15.4, foot = 29.6, n = 12, depth = (foot - top) / n, rise = ctx.level.height / n
  for (let i = 0; i < n; i++) {
    const y = foot - (i + 0.5) * depth, h = (i + 1) * rise
    m.box([(x0 + x1) / 2, y], [1, 0], x1 - x0, depth, 0, h, { color: i % 2 ? '#6d6869' : '#57525a', top: i % 3 === 1 ? '#a5a09b' : '#75706f', obj })
    for (const k of [-6.9, 6.7]) m.box([k, y + depth / 4], [1, 0], 1.5, depth / 2, h, h + rise / 2, { color: '#8f8a88', obj })
    for (let s = 0; s < 4; s++) {
      const e = -4.6 + s * 3.1 + (i % 2 ? 0.7 : -0.5)
      if (i > 0 && i < n - 1 && hash(i, s, 7) > 0.35) m.box([e, y - 0.1], [1, 0], 1.05, 0.62, h, h + 0.45, { color: C.lime, obj, rough: 0.6 })
    }
  }
  for (const k of [x0 - 0.35, x1 + 0.35]) m.bar([k, top], [k, foot], 0.5, 0, 4, { color: C.concrete, obj })
}

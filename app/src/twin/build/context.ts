import { AREAS, idxOf, LEVELS, levelIndex, UNITS } from '../../data/mall'
import type { Area, Level, P, Unit } from '../../data/types'
import { add, bearingDir, dist, edges, inPoly, interior, left, lerp, mul, sub, unit } from '../../lib/geo'
import { SegmentSet } from '../../lib/segments'

export const RAMP = { centre: [-77.19, -9.85] as P, outer: 10.5, inner: 5.4 } // mall.json meta.notes
export const SHOP = { glass: 2.9, top: 3.95 }

const CLOSED = new Set<Area['kind']>(['service', 'toilet', 'stair', 'liftCore', 'office', 'auditorium'])
const WALKABLE = new Set<Area['kind']>(['passage', 'bridge', 'lobby', 'seating', 'outdoor', 'garden'])

export interface Escalator { area: Area; low: P; high: P; dir: P; width: number; /** heights of the two landings above the floor of `from` */ y0: number; y1: number; from: Level; to: Level | undefined }

/** An escalator polygon plus its bearing gives the two landings. Bearing is the direction of travel up. */
export function escalatorOf(area: Area): Escalator {
  const c: P = mul(area.polygon.reduce((s, p) => add(s, p), [0, 0] as P), 1 / area.polygon.length)
  const dir = bearingDir(area.bearing ?? 0)
  const along = area.polygon.map((p) => sub(p, c)).map((p) => p[0] * dir[0] + p[1] * dir[1])
  const across = area.polygon.map((p) => sub(p, c)).map((p) => Math.abs(p[0] * dir[1] - p[1] * dir[0]))
  const half = Math.max(...along)
  const from = LEVELS[levelIndex(area.level)]
  const basement = /basement to LG/i.test(area.label ?? '')
  const flat = /beside the entrance ramp/i.test(area.label ?? '')
  return {
    area, dir, width: Math.max(...across) * 2, from,
    low: add(c, mul(dir, -half)), high: add(c, mul(dir, half)),
    y0: basement ? -3.9 : 0, y1: flat ? 1.2 : basement ? 0 : from.height,
    to: basement || flat ? from : LEVELS[levelIndex(area.level) + 1],
  }
}
export const ESCALATORS = AREAS.filter((a) => a.kind === 'escalator').map(escalatorOf)

export interface LevelContext {
  level: Level; units: Unit[]; areas: Area[]
  voids: P[][]
  /** interior partitions after shopfront openings are cut */ partitions: [P, P][]
  exterior: [P, P][]
  /** outline stretches without a wall: glazing, or a parapet on the car park */ open: { a: P; b: P; parapet: boolean }[]
  inUnit: (p: P) => Unit | undefined
  inArea: (p: P, kinds?: Set<Area['kind']>) => Area | undefined
  isVoid: (p: P) => boolean
  walkable: (p: P) => boolean
}

const cache = new Map<string, LevelContext>()

export function levelContext(level: Level): LevelContext {
  const hit = cache.get(level.id)
  if (hit) return hit
  const units = UNITS.filter((u) => u.level === level.id), areas = AREAS.filter((a) => a.level === level.id)
  const voids = level.voids
  const isVoid = (p: P) => voids.some((v) => inPoly(p, v))
  const inUnit = (p: P) => units.find((u) => u.kiosk && inPoly(p, u.polygon)) ?? units.find((u) => inPoly(p, u.polygon))
  const inArea = (p: P, kinds?: Set<Area['kind']>) => areas.find((a) => (!kinds || kinds.has(a.kind)) && inPoly(p, a.polygon))

  const set = new SegmentSet(0.3)
  const roof = level.id === 'RF'
  for (const u of units) if (!u.kiosk && !roof) for (const [a, b] of edges(u.polygon)) set.add(a, b)
  for (const a of areas) if (CLOSED.has(a.kind) && a.id !== `${level.id}-RAMP-CORE` && !(roof && /^Roof over/.test(a.label ?? ''))) for (const [p, q] of edges(a.polygon)) set.add(p, q)
  for (const u of units) for (const [a, b] of u.frontage) set.subtract(a, b)
  const outer = new SegmentSet(0.5)
  for (const line of level.walls) for (let i = 1; i < line.length; i++) { outer.add(line[i - 1], line[i]); set.subtract(line[i - 1], line[i]) }

  const gaps = new SegmentSet(0.5)
  for (const [a, b] of edges(level.outline)) gaps.add(a, b)
  for (const line of level.walls) for (let i = 1; i < line.length; i++) gaps.subtract(line[i - 1], line[i])
  const deck = new Set<Area['kind']>(['parking', 'ramp'])
  const open = gaps.list().filter(([a, b]) => dist(a, b) > 0.4).map(([a, b]) => {
    const m = lerp(a, b, 0.5), n = left(unit(sub(b, a)))
    const near = [1.2, -1.2].some((k) => inArea(add(m, mul(n, k)), deck)) || dist(m, RAMP.centre) < RAMP.outer + 1.5
    return { a, b, parapet: near || roof }
  })
  const ctx: LevelContext = {
    level, units, areas, voids, partitions: set.list(), exterior: outer.list(), open, inUnit, inArea, isVoid,
    walkable: (p) => inPoly(p, level.outline) && !isVoid(p) && !!inArea(p, WALKABLE) && !inUnit(p),
  }
  cache.set(level.id, ctx)
  return ctx
}

export const objOf = (id: string) => idxOf(id)
export { interior }

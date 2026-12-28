// Reads meaning out of the digitised mall: free floor space, climate/crowd zones, entrances.
// Pure and deterministic. Zone boundaries are OUR assumption (thirds of each floor plus the food
// court and the multiplex); the real AHU zoning is not known.
import { clipEast, dist, distToEdge, gridIn, inPoly, interior, mean, nearest, round2 } from '../lib/geo.mjs'

/** @typedef {import('../lib/geo.mjs').P} P */
/**
 * @typedef {{ id: string, name: string, level: string, kind: 'retail'|'foodCourt'|'cinema',
 *   polygon: P[], centre: P, areaSqm: number, cells: P[] }} Zone
 * @typedef {{ id: string, name: string, side: 'S'|'W'|'N'|'E', level: string, at: P, zone: string }} Entrance
 */

export const LEVEL_ORDER = ['LG', 'UG', 'FF', 'SF', 'TF', '4F', 'RF']
const CELL = 2 // metres, grid used to measure zones
const OUTSIDE = new Set(['parking', 'ramp', 'outdoor'])

/** Geometry queries for one level. */
function levelIndex(mall, level) {
  const units = mall.units.filter((u) => u.level === level.id)
  const areas = mall.areas.filter((a) => a.level === level.id)
  const voids = [...level.voids, ...areas.filter((a) => a.kind === 'atriumVoid').map((a) => a.polygon)]
  const inside = (p) => inPoly(p, level.outline) && !voids.some((v) => inPoly(p, v))
  const inUnit = (p) => units.some((u) => inPoly(p, u.polygon))
  const free = (p) => inside(p) && !inUnit(p)
  // Common-area points, kept half a metre clear of walls so nothing lands on a boundary.
  const grid = gridIn(level.outline, 1.5).filter(
    (p) => free(p) && distToEdge(p, level.outline) > 0.5 && units.every((u) => distToEdge(p, u.polygon) > 0.3),
  )
  if (!grid.length) throw new Error(`Level ${level.id} has no common-area space`)
  return { level, units, areas, inside, inUnit, free, grid }
}

export function buildSite(mall) {
  const levels = new Map(mall.levels.map((l) => [l.id, levelIndex(mall, l)]))
  const present = LEVEL_ORDER.filter((id) => levels.has(id))
  const retail = present.filter((id) => id !== 'RF')

  /** The requested level, or the closest one that exists. */
  const levelNear = (id, from = present) => {
    const want = LEVEL_ORDER.indexOf(id)
    return from.reduce((b, l) => (Math.abs(LEVEL_ORDER.indexOf(l) - want) < Math.abs(LEVEL_ORDER.indexOf(b) - want) ? l : b))
  }

  const special = [findFoodCourt(mall, retail, levelNear, levels), ...findCinema(mall, retail)]
  const zones = retail.flatMap((id) => zonesOf(levels.get(id), special))
  const zoneById = new Map(zones.map((z) => [z.id, z]))

  /** Zone containing a point, else the nearest zone on that level (null on the terrace). */
  const zoneAt = (level, p) => {
    const here = zones.filter((z) => z.level === level)
    const hit = here.find((z) => z.kind !== 'retail' && inPoly(p, z.polygon)) ?? here.find((z) => inPoly(p, z.polygon))
    return hit ?? here.reduce((b, z) => (!b || dist(z.centre, p) < dist(b.centre, p) ? z : b), null)
  }
  const foodCourt = zones.find((z) => z.kind === 'foodCourt')
  const entrances = findEntrances(levels, levelNear, retail, zoneAt)
  return { mall, levels, present, retail, levelNear, zones, zoneById, zoneAt, foodCourt, entrances }
}

const largest = (items) => items.reduce((b, x) => (!b || gridIn(x.polygon, 1).length > gridIn(b.polygon, 1).length ? x : b), null)

function findFoodCourt(mall, retail, levelNear, levels) {
  const named = [...mall.areas, ...mall.units].filter((x) => retail.includes(x.level) && /food\s*court|pixels/i.test(x.label ?? x.name ?? ''))
  const tf = levelNear('TF', retail)
  const pick = largest(named) ?? largest(mall.areas.filter((a) => a.kind === 'seating' && a.level === tf))
  if (pick) return { id: `${pick.level}-FC`, name: 'Food court', kind: 'foodCourt', level: pick.level, polygon: pick.polygon }
  // Last resort: the west part of the third floor, where the published plan shows it.
  const { outline } = levels.get(tf).level
  const e = outline.map((p) => p[0])
  const lo = Math.min(...e)
  const width = Math.max(...e) - lo
  return { id: `${tf}-FC`, name: 'Food court', kind: 'foodCourt', level: tf, polygon: clipEast(outline, lo + width * 0.2, lo + width * 0.42) }
}

/** One multiplex zone per floor it occupies. */
function findCinema(mall, retail) {
  const units = mall.units.filter((u) => /cin[eé]polis|multiplex/i.test(u.name))
  const hits = units.length ? units : mall.areas.filter((a) => a.kind === 'auditorium')
  const floors = retail.filter((id) => hits.some((x) => x.level === id))
  return floors.map((id) => {
    const { polygon } = largest(hits.filter((x) => x.level === id))
    const name = floors.length > 1 ? `Multiplex, ${mall.levels.find((l) => l.id === id).name.toLowerCase()}` : 'Multiplex'
    return { id: `${id}-CX`, name, kind: 'cinema', level: id, polygon }
  })
}

function zonesOf(idx, special) {
  const { level, areas, inside } = idx
  const outside = areas.filter((a) => OUTSIDE.has(a.kind))
  const cells = gridIn(level.outline, CELL).filter((p) => inside(p) && !outside.some((a) => inPoly(p, a.polygon)))
  const mine = special.filter((s) => s.level === level.id)
  const zones = mine.map((s) => ({ ...s, cells: cells.filter((p) => inPoly(p, s.polygon)) }))
  const rest = cells.filter((p) => !mine.some((s) => inPoly(p, s.polygon)))
  const minE = Math.min(...cells.map((p) => p[0])) - CELL / 2
  const third = (Math.max(...cells.map((p) => p[0])) + CELL / 2 - minE) / 3
  for (const [i, [key, label]] of [['W', 'west'], ['C', 'centre'], ['E', 'east']].entries()) {
    const lo = minE + i * third
    zones.push({
      id: `${level.id}-${key}`, name: `${level.name} ${label}`, kind: 'retail', level: level.id,
      polygon: clipEast(level.outline, lo, lo + third),
      cells: rest.filter((p) => p[0] >= lo && p[0] < lo + third),
    })
  }
  return zones
    .filter((z) => z.cells.length * CELL * CELL >= 120) // slivers left beside the food court or cinema
    .map((z) => ({ ...z, polygon: z.polygon.map(round2), centre: round2(nearest(z.cells, mean(z.cells))), areaSqm: z.cells.length * CELL * CELL }))
}

const SIDES = /** @type {const} */ ([
  ['S', 'South entrance', 'UG', /south/i, [0, -1]],
  ['W', 'West entrance', 'LG', /west/i, [-1, 0]],
  ['N', 'North entrance', 'UG', /north/i, [0, 1]],
  ['E', 'East entrance', 'UG', /east|sheraton/i, [1, 0]],
])

function findEntrances(levels, levelNear, retail, zoneAt) {
  return SIDES.map(([side, name, wanted, pattern, dir]) => {
    const first = levelNear(wanted, retail)
    // Ground-level floors, the expected one first; a labelled entrance beats a plain lobby on that side.
    const labelled = [first, ...retail.slice(0, 2).filter((id) => id !== first)].flatMap((id) => levels.get(id).areas)
      .filter((a) => ['lobby', 'outdoor'].includes(a.kind) && pattern.test(a.label ?? ''))
    const isEntrance = (a) => /entrance|entry/i.test(a.label)
    const lobby = labelled.find((a) => a.kind === 'lobby' && isEntrance(a)) ?? labelled.find(isEntrance) ?? labelled.find((a) => a.kind === 'lobby')
    const level = lobby?.level ?? first
    const idx = levels.get(level)
    let at = lobby && nearest(idx.grid, interior(lobby.polygon))
    if (!at) {
      // No labelled lobby: walk to the outermost common-area point on that side, close to the middle.
      const built = idx.grid.filter((p) => !idx.areas.some((a) => OUTSIDE.has(a.kind) && inPoly(p, a.polygon)))
      const c = mean(built)
      const score = (p) => (p[0] - c[0]) * dir[0] + (p[1] - c[1]) * dir[1] - 0.6 * Math.abs((p[0] - c[0]) * dir[1] + (p[1] - c[1]) * dir[0])
      at = built.reduce((b, p) => (score(p) > score(b) ? p : b))
    }
    return { id: `GATE-${side}`, name, side, level, at: round2(at), zone: zoneAt(level, at).id }
  })
}

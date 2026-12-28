// Heatmap grids. People counts exist per zone; inside a zone they are spread over the floor by an assumed
// attraction (entrances, escalators, shopfronts). The grid always adds up to the zone counts.
import { bbox, dist, inPoly } from '../lib/geo.mjs'
import { round } from '../lib/rng.mjs'

const CELL = 4 // metres
/** @type {WeakMap<object, Map<string, object>>} grids depend only on the building, so they are built once */
const cache = new WeakMap()

function buildGrid(site, assets, level) {
  const idx = site.levels.get(level)
  const { minE, minN, maxE, maxN } = bbox(idx.level.outline)
  const cols = Math.ceil((maxE - minE) / CELL)
  const rows = Math.ceil((maxN - minN) / CELL)
  const magnets = [...assets.filter((a) => a.level === level && a.type === 'escalator'), ...site.entrances.filter((g) => g.level === level)].map((a) => a.at)
  const fronts = idx.units.flatMap((u) => u.frontage.map(([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]))
  const pull = (p, points, reach) => points.reduce((s, m) => s + Math.exp(-((dist(p, m) / reach) ** 2)), 0)
  const zones = site.zones.filter((z) => z.level === level).map((z) => {
    const weights = new Map()
    let total = 0
    for (const p of z.cells) {
      const i = Math.floor((p[1] - minN) / CELL) * cols + Math.floor((p[0] - minE) / CELL)
      const unit = idx.units.find((u) => inPoly(p, u.polygon))
      const weight = unit && z.kind === 'retail' ? (unit.status === 'operational' ? 0.35 : 0) : 1 + 1.6 * pull(p, magnets, 9) + 0.7 * pull(p, fronts, 6)
      weights.set(i, (weights.get(i) ?? 0) + weight)
      total += weight
    }
    return { id: z.id, weights, total }
  })
  return { origin: [minE, minN], cols, rows, zones }
}

/**
 * @param {object} w world @param {string} level @param {(zoneId: string) => number} peopleIn
 * @returns {{ level: string, cell: number, origin: [number, number], cols: number, rows: number, values: (number|null)[], max: number }}
 *   Row-major from the south-west corner; null = not public floor.
 */
export function heatmap(w, level, peopleIn) {
  if (!cache.has(w.site)) cache.set(w.site, new Map())
  const grids = cache.get(w.site)
  if (!grids.has(level)) grids.set(level, buildGrid(w.site, w.assets, level))
  const { origin, cols, rows, zones } = grids.get(level)
  const raw = new Array(cols * rows).fill(null)
  for (const z of zones) {
    const people = peopleIn(z.id)
    for (const [i, weight] of z.weights) raw[i] = (raw[i] ?? 0) + (people * weight) / (z.total || 1)
  }
  const values = raw.map((v) => (v === null ? null : round(v, 2)))
  return { level, cell: CELL, origin, cols, rows, values, max: values.reduce((m, v) => Math.max(m, v ?? 0), 0) }
}

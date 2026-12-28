// 517 cameras on 9 NVRs. Both totals are the client's; the split per NVR and every position are assumed.
import { dist, inPoly, round2, spread } from '../lib/geo.mjs'

export const CHANNELS = 64 // per recorder

/** NVR plan. Counts add up to 517 and no recorder exceeds 64 channels. */
export const NVRS = [
  { id: 'NVR-1', name: 'Lower ground mall', count: 58, level: 'LG', area: 'mall' },
  { id: 'NVR-2', name: 'Upper ground mall and entrances', count: 64, level: 'UG', area: 'mall' },
  { id: 'NVR-3', name: 'First floor mall', count: 58, level: 'FF', area: 'mall' },
  { id: 'NVR-4', name: 'Second floor mall', count: 56, level: 'SF', area: 'mall' },
  { id: 'NVR-5', name: 'Third floor and food court', count: 64, level: 'TF', area: 'mall' },
  { id: 'NVR-6', name: 'Fourth floor and terrace', count: 43, level: '4F', area: 'mall' },
  { id: 'NVR-7', name: 'Basement parking', count: 64, level: 'LG', area: 'basement' },
  { id: 'NVR-8', name: 'Multi-level car park and ramps', count: 58, level: 'LG', area: 'carpark' },
  { id: 'NVR-9', name: 'Back of house and plant', count: 52, level: 'LG', area: 'service' },
]

const MOUNT = 3.2 // metres above the finished floor
export const BASEMENT_DROP = { B1: 3.9, B2: 7.5 } // assumed depth below the LG floor

/** Bearing (degrees clockwise from north) with the longest clear run, so cameras look along passages. */
function lookDirection(idx, [e, n]) {
  let best = 0
  let bestRun = -1
  for (let deg = 0; deg < 360; deg += 30) {
    const rad = (deg * Math.PI) / 180
    let run = 0
    while (run < 40 && idx.free([e + Math.sin(rad) * (run + 1), n + Math.cos(rad) * (run + 1)])) run++
    if (run > bestRun) [best, bestRun] = [deg, run]
  }
  return best
}

const inKinds = (idx, kinds) => {
  // The open middle of the helical ramp is drawn as 'service' but has no floor.
  const areas = idx.areas.filter((a) => kinds.includes(a.kind) && !/open core/i.test(a.label ?? ''))
  return idx.grid.filter((p) => areas.some((a) => inPoly(p, a.polygon)))
}

/** Free points of one kind of space, or all common-area points when too little of it is drawn. */
function pool(site, levels, kinds, n) {
  const list = (pick) => levels.map((level) => ({ level, points: pick(site.levels.get(level)) })).filter((l) => l.points.length)
  const hits = list((idx) => inKinds(idx, kinds))
  return hits.reduce((s, l) => s + l.points.length, 0) >= 1.5 * n ? hits : list((idx) => idx.grid)
}

/** Split n over the levels in proportion to their candidate points; the counts always add up to n. */
function placeAcross(site, levels, kinds, n) {
  const lists = pool(site, levels, kinds, n).toSorted((a, b) => a.points.length - b.points.length)
  const total = lists.reduce((s, l) => s + l.points.length, 0)
  let left = n
  return lists.flatMap((l, i) => {
    const k = i === lists.length - 1 ? left : Math.floor((n * l.points.length) / total)
    left -= k
    return spread(l.points, k).map((at) => ({ level: l.level, at }))
  })
}

/** Mall floors: entrances and vertical transport first, then even coverage of the passages. */
function mallSpots(site, level, n, keyAssets) {
  const idx = site.levels.get(level)
  const grid = idx.grid.filter((p) => !idx.areas.some((a) => ['parking', 'ramp', 'service'].includes(a.kind) && inPoly(p, a.polygon)))
  const spots = []
  const gates = site.entrances.filter((g) => g.level === level)
  const near = (at, k, view) => {
    const used = spots.map((s) => s.at)
    const close = grid.filter((p) => dist(p, at) < 9 && used.every((u) => dist(u, p) > 0.1))
    for (const p of spread(close, Math.min(k, close.length), used)) spots.push({ level, at: p, view })
  }
  for (const g of gates) near(g.at, 3, 'entrance')
  for (const a of keyAssets.filter((x) => x.level === level)) if (spots.length < n / 2) near(a.at, 1, a.type)
  const rest = spread(grid.filter((p) => spots.every((s) => dist(s.at, p) > 0.1)), n - spots.length, spots.map((s) => s.at))
  return [...spots, ...rest.map((at) => ({ level, at, view: 'passage' }))]
}

function spotsFor(site, nvr, keyAssets) {
  if (nvr.area === 'mall') {
    const level = site.levelNear(nvr.level)
    if (nvr.level !== '4F' || !site.present.includes('RF')) return mallSpots(site, level, nvr.count, keyAssets)
    return [...mallSpots(site, level, nvr.count - 9, keyAssets), ...mallSpots(site, 'RF', 9, [])]
  }
  if (nvr.area === 'service') return placeAcross(site, site.present, ['service', 'stair', 'office'], nvr.count).map((s) => ({ ...s, view: 'backOfHouse' }))
  if (nvr.area === 'carpark') return placeAcross(site, site.retail, ['parking', 'ramp'], nvr.count).map((s) => ({ ...s, view: 'parking' }))
  // The basements are not digitised: positions are drawn under the lower-ground common areas.
  const level = site.levelNear('LG')
  return spread(site.levels.get(level).grid, nvr.count).map((at, i) => ({ level, at, view: 'parking', basement: i % 2 ? 'B2' : 'B1' }))
}

const VIEW_LABEL = { entrance: 'Entrance', escalator: 'Escalator', lift: 'Lift lobby', passage: 'Passage', parking: 'Parking', backOfHouse: 'Back of house' }

/** @param {ReturnType<import('../model/site.mjs').buildSite>} site @param {object[]} keyAssets lifts and escalators */
export function seedCameras(site, keyAssets) {
  let serial = 0
  /** @type {Map<string, import('../lib/geo.mjs').P[]>} one position per camera across recorders */
  const used = new Map()
  return NVRS.flatMap((nvr) =>
    spotsFor(site, nvr, keyAssets).map((spot, i) => {
      const { level, view, basement } = spot
      const idx = site.levels.get(level)
      const taken = used.get(level) ?? []
      used.set(level, taken)
      // Two recorders may cover the same area: move to the closest unused point.
      const free = (p) => taken.every((t) => dist(t, p) > 0.4)
      const at = basement || free(spot.at) ? spot.at
        : idx.grid.filter(free).reduce((b, p) => (dist(p, spot.at) < dist(b, spot.at) ? p : b))
      if (!basement) taken.push(at)
      const floor = idx.level.floor - (basement ? BASEMENT_DROP[basement] : 0)
      const zone = site.zoneAt(level, at)
      const id = `CAM-${String(++serial).padStart(3, '0')}`
      return {
        id, type: 'camera', level, at: round2(at), h: Math.round((floor + (basement ? 2.6 : MOUNT)) * 100) / 100,
        heading: lookDirection(idx, at),
        label: `${VIEW_LABEL[view]} ${id.slice(4)}`,
        zone: view === 'parking' ? 'PARKING' : zone?.id ?? 'RF',
        meta: { nvr: nvr.id, channel: i + 1, view, ...(basement && { basement }), positionAssumed: true },
      }
    }),
  )
}

// Lifts, escalators, washrooms, HVAC plant, meters, parking, gates, lanes and signage.
// Client numbers: 12 lifts, 18 escalators, 1,385 car and 1,000 two-wheeler bays. Everything else is assumed.
import { dist, gridIn, inPoly, interior, mean, nearest, round2, spread } from '../lib/geo.mjs'
import { BASEMENT_DROP, NVRS } from './cameras.mjs'

/** Car and two-wheeler bays per zone. Totals are published; the split is assumed. */
export const PARKING = [
  { id: 'PK-B2', name: 'Basement 2', level: 'LG', cars: 450, twoWheelers: 0, basement: 'B2', gate: 'GATE-P-BASE' },
  { id: 'PK-B1', name: 'Basement 1', level: 'LG', cars: 380, twoWheelers: 350, basement: 'B1', gate: 'GATE-P-BASE' },
  { id: 'PK-M0', name: 'Car park deck 0', level: 'LG', cars: 100, twoWheelers: 250, gate: 'GATE-P-DECK' },
  { id: 'PK-M1', name: 'Car park deck 1', level: 'UG', cars: 100, twoWheelers: 200, gate: 'GATE-P-DECK' },
  { id: 'PK-M2', name: 'Car park deck 2', level: 'FF', cars: 100, twoWheelers: 0, gate: 'GATE-P-DECK' },
  { id: 'PK-M3', name: 'Car park deck 3', level: 'SF', cars: 100, twoWheelers: 0, gate: 'GATE-P-DECK' },
  { id: 'PK-M4', name: 'Car park deck 4', level: 'TF', cars: 100, twoWheelers: 0, gate: 'GATE-P-DECK' },
  { id: 'PK-OPEN', name: 'Open parking', level: 'UG', cars: 55, twoWheelers: 200, gate: 'GATE-P-DECK' },
]

/** Lanes per entrance: enough for a Sunday peak plus one spare. */
export const LANES = { S: 5, W: 4, N: 3, E: 3 }
export const METER_SYSTEMS = ['chillers', 'heatRejection', 'ahus', 'lighting', 'verticalTransport', 'parking', 'other']

const areasOf = (site, kind) => site.present.flatMap((id) => site.levels.get(id).areas.filter((a) => a.kind === kind))

/**
 * Place n machines in the drawn shafts. `drawn` says how many the plan shows in each; when those numbers
 * do not add up to n, the machines are dealt round-robin instead.
 */
function deal(site, areas, drawn, n, fallbackLevel) {
  if (!areas.length) return spread(site.levels.get(fallbackLevel).grid, n).map((at) => ({ level: fallbackLevel, at, area: null }))
  const agrees = drawn.reduce((a, b) => a + b, 0) === n
  const counts = areas.map((_, i) => (agrees ? drawn[i] : Math.floor(n / areas.length) + (i < n % areas.length ? 1 : 0)))
  return areas.flatMap((area, i) => {
    if (!counts[i]) return []
    const idx = site.levels.get(area.level)
    const own = gridIn(area.polygon, 0.5).filter((p) => inPoly(p, idx.level.outline))
    const points = own.length >= counts[i] ? own : idx.grid
    const at = counts[i] === 1 ? [nearest(points, mean(area.polygon))] : spread(points, counts[i], [mean(area.polygon)])
    return at.map((p) => ({ level: area.level, at: p, area }))
  })
}

/** Lift shafts repeat on every plan: one entry per stack, at its lowest level, with the levels it appears on. */
function shafts(site) {
  const out = []
  for (const area of areasOf(site, 'liftCore')) {
    const known = out.find((s) => dist(mean(s.area.polygon), mean(area.polygon)) < 2.5)
    if (known) known.serves.push(area.level)
    else out.push({ area, serves: [area.level] })
  }
  return out
}

export function seedTransport(site) {
  const make = (type, prefix, label, spots, meta) => spots.map((spot, i) => ({
    id: `${prefix}-${String(i + 1).padStart(2, '0')}`, type, level: spot.level, at: round2(spot.at), h: site.levels.get(spot.level).level.floor,
    ...(Number.isFinite(spot.area?.bearing) && { heading: spot.area.bearing }),
    label: `${label} ${i + 1}`, zone: site.zoneAt(spot.level, spot.at)?.id, meta: { areaId: spot.area?.id ?? null, ...meta(spot, i) },
  }))
  const stacks = shafts(site)
  // The plan writes the number of cars into the label: "Main passenger lifts (3)".
  const cars = stacks.map(({ area }) => Number(area.label?.match(/\((\d)\)/)?.[1] ?? 1))
  // Escalators inside a store belong to the tenant and are not among the published 18.
  const escalators = areasOf(site, 'escalator').filter((a) => !/internal/i.test(a.label ?? ''))
  return [
    ...make('lift', 'LIFT', 'Lift', deal(site, stacks.map((s) => s.area), cars, 12, site.levelNear('LG')), ({ area }) => ({
      use: /service/i.test(area?.label ?? '') ? 'service' : 'passenger', serves: stacks.find((s) => s.area === area)?.serves ?? site.retail,
    })),
    ...make('escalator', 'ESC', 'Escalator', deal(site, escalators, escalators.map(() => 1), 18, site.levelNear('UG')), (_, i) => ({ direction: i % 2 ? 'down' : 'up', directionAssumed: true })),
  ]
}

// Rooms that carry the kind 'service' but are not plant space.
export const NOT_PLANT = /ramp|h&m|first aid|security|kitchen|wash|garbage|waste|shaft|passage|corridor/i

function washroomLabel(area, taken) {
  const side = area.label?.match(/\b(west|east|north|south)\b/i)?.[1].toLowerCase()
  const base = [/staff/i.test(area.label ?? '') ? 'Staff washroom' : 'Washroom', area.level, side].filter(Boolean).join(' ')
  const same = taken.filter((l) => l === base || l.startsWith(`${base} (`)).length
  return same ? `${base} (${same + 1})` : base
}

export function seedPlant(site) {
  const out = []
  /** @param {Partial<{level: string, at: [number, number], lift: number, zone: string, heading: number}>} where */
  const add = (id, type, label, where, meta = {}) => out.push({
    id, type, level: where.level, at: round2(where.at), h: Math.round((site.levels.get(where.level).level.floor + (where.lift ?? 0)) * 100) / 100,
    label, zone: where.zone ?? site.zoneAt(where.level, where.at)?.id, meta,
  })
  /** n spread points in the given kinds of space, or in the common areas when too little of it is drawn. */
  const row = (level, kinds, n) => {
    const idx = site.levels.get(level)
    const within = (areas) => idx.grid.filter((p) => areas.some((a) => inPoly(p, a.polygon)))
    const drawn = idx.areas.filter((a) => kinds.includes(a.kind))
    const used = out.filter((a) => a.level === level).map((a) => a.at)
    const best = [within(drawn.filter((a) => !NOT_PLANT.test(a.label ?? ''))), within(drawn), idx.grid]
      .map((points) => points.filter((p) => used.every((u) => dist(u, p) > 1))).find((points) => points.length >= n)
    return spread(best, n, used).map((at) => ({ level, at }))
  }

  const washroomLabels = []
  areasOf(site, 'toilet').forEach((a, i) => {
    const label = washroomLabel(a, washroomLabels)
    washroomLabels.push(label)
    add(`WC-${String(i + 1).padStart(2, '0')}`, 'washroom', label, { level: a.level, at: interior(a.polygon) }, { areaId: a.id, staff: label.startsWith('Staff') })
  })

  const assumed = { assumed: true }
  const low = site.levelNear('LG')
  const roof = site.levelNear('RF')
  const plant = row(low, ['service'], 4 + 6 + 2 + 1 + METER_SYSTEMS.length)
  const next = () => plant.shift()
  for (let i = 1; i <= 4; i++) add(`CH-${i}`, 'chiller', `Chiller ${i}`, next(), { ...assumed, standby: i === 4 })
  for (let i = 1; i <= 6; i++) add(`PUMP-${i}`, 'pump', i <= 3 ? `Chilled water pump ${i}` : `Condenser pump ${i - 3}`, next(), assumed)
  for (let i = 1; i <= 2; i++) add(`DG-${i}`, 'dg', `Diesel generator ${i}`, next(), assumed)
  add('MTR-MAIN', 'meter', 'Main incomer meter', next(), { ...assumed, covers: 'common services' })
  for (const s of METER_SYSTEMS) add(`MTR-SYS-${s}`, 'meter', `Sub-meter: ${s}`, next(), { ...assumed, system: s })
  row(roof, ['service'], 4).forEach((w, i) => add(`CT-${i + 1}`, 'coolingTower', `Cooling tower ${i + 1}`, w, assumed))

  for (const level of site.retail) {
    const zones = site.zones.filter((z) => z.level === level)
    const { grid } = site.levels.get(level)
    add(`MTR-LVL-${level}`, 'meter', `Sub-meter: level ${level}`, row(level, ['service'], 1)[0], { ...assumed, meterLevel: level })
    for (const z of zones) {
      const near = grid.toSorted((a, b) => dist(a, z.centre) - dist(b, z.centre)).slice(0, 40)
      const count = z.kind === 'retail' ? 1 : 2
      spread(near, count + 1).forEach((at, i) => {
        if (i < count) add(`AHU-${z.id}-${i + 1}`, 'ahu', `AHU ${z.name} ${i + 1}`, { level, at, zone: z.id, lift: 3.4 }, { ...assumed, serves: z.id })
        else add(`SEN-${z.id}`, 'sensor', `Climate sensor ${z.name}`, { level, at, zone: z.id, lift: 1.8 }, { ...assumed, measures: ['tempC', 'co2'] })
      })
    }
  }
  for (const n of NVRS) {
    const [spot] = row(site.levelNear(n.level), ['service'], 1)
    add(n.id, 'nvr', `${n.id} ${n.name}`, { ...spot, lift: 1 }, { cameras: n.count, positionAssumed: true })
  }
  return out
}

/** One boom barrier per vehicle entry, at the gate itself. @param {object[]} access result of seedAccess */
export function seedBarriers(access) {
  const entries = ['Entry 1', 'Entry 2', 'Entry 3']
  const order = ['GATE-P-DECK', 'GATE-P-BASE', 'GATE-P-TW']
  return order.map((id, i) => {
    const gate = access.find((a) => a.id === id)
    return { id: `BAR-${id.slice(5)}`, type: 'barrier', level: gate.level, at: gate.at, h: gate.h, label: `Boom barrier ${entries[i]}`, zone: 'PARKING', meta: { gate: id, entry: entries[i], assumed: true } }
  })
}

export function seedAccess(site) {
  const out = []
  const floor = (level) => site.levels.get(level).level.floor
  const deck = (wanted) => {
    const level = site.levelNear(wanted, site.retail)
    const idx = site.levels.get(level)
    const parks = idx.areas.filter((a) => a.kind === 'parking')
    const points = idx.grid.filter((p) => parks.some((a) => inPoly(p, a.polygon)))
    // Without a drawn car park use the west edge, where the published plan shows it.
    return { level, points: points.length ? points : idx.grid.toSorted((a, b) => a[0] - b[0]).slice(0, 60) }
  }
  for (const { id, name, level: wanted, ...meta } of PARKING) {
    const { level, points } = deck(wanted)
    // Decks and basements are stacked, so each sits at the centre of its floor; open parking stands apart.
    const centre = nearest(points, mean(points))
    const at = id === 'PK-OPEN' ? spread(points, 1, [centre])[0] : centre
    const drop = meta.basement ? BASEMENT_DROP[meta.basement] : 0
    out.push({ id, type: 'parkingZone', level, at: round2(at), h: Math.round((floor(level) - drop) * 100) / 100, label: name, zone: 'PARKING', meta: { ...meta, splitAssumed: true } })
  }
  const { level, points } = deck('LG')
  const west = points.toSorted((a, b) => a[1] - b[1])
  const vehicleGates = [['GATE-P-BASE', 'Basement entry', 2], ['GATE-P-DECK', 'Car park entry', 2], ['GATE-P-TW', 'Two-wheeler entry', 1]]
  vehicleGates.forEach(([id, label, lanes], i) => {
    const at = west[Math.floor((i * (west.length - 1)) / 2)]
    out.push({ id, type: 'gate', level, at: round2(at), h: floor(level), label, zone: 'PARKING', meta: { kind: 'vehicle', lanes, anpr: true, assumed: true } })
  })
  for (const g of site.entrances) {
    const { grid } = site.levels.get(g.level)
    const base = { level: g.level, h: floor(g.level), zone: g.zone }
    out.push({ ...base, id: g.id, type: 'gate', at: g.at, label: g.name, meta: { kind: 'pedestrian', side: g.side } })
    const near = grid.toSorted((a, b) => dist(a, g.at) - dist(b, g.at)).slice(1, 60)
    spread(near.slice(0, 24), LANES[g.side]).forEach((at, i) =>
      out.push({ ...base, id: `LANE-${g.side}${i + 1}`, type: 'securityLane', at: round2(at), label: `${g.name} lane ${i + 1}`, meta: { gate: g.id, lane: i + 1, assumed: true } }))
    out.push({ ...base, id: `SIGN-${g.side}`, type: 'signage', at: round2(near.at(-1)), h: base.h + 2.6, label: `Screen ${g.name}`, meta: { audience: 'visitors', assumed: true } })
  }
  vehicleGates.slice(0, 2).forEach(([id, label]) => {
    const gate = out.find((a) => a.id === id)
    const at = nearest(points.filter((p) => dist(p, gate.at) > 2), gate.at)
    out.push({ id: `SIGN-${id.slice(5)}`, type: 'signage', level, at: round2(at), h: floor(level) + 2.6, label: `Screen ${label}`, zone: 'PARKING', meta: { audience: 'drivers', gate: id, assumed: true } })
  })
  return out
}

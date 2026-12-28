// Fire panels, fan coil units, UPS, lighting circuits, water tanks and the sewage treatment plant.
// ASSUMED: the report names these systems, but no equipment list exists yet. Counts, places and sizes are ours.
import { dist, inPoly, round2 } from '../lib/geo.mjs'
import { NOT_PLANT } from './plant.mjs'

export const UPS_UNITS = [['UPS-1', 'UPS camera recorders'], ['UPS-2', 'UPS control room'], ['UPS-3', 'UPS parking gates and signs']]
/** Tank id, name, size in kL. */
export const TANKS = [['TANK-FIRE', 'Fire water tank', 300], ['TANK-DOM', 'Domestic water tank', 200], ['TANK-FLUSH', 'Flushing water tank', 150], ['TANK-CT', 'Cooling tower make-up tank', 100]]

/** @param {ReturnType<import('../model/site.mjs').buildSite>} site @param {object[]} existing assets already placed */
export function seedServices(site, existing) {
  const out = []
  const taken = (level) => [...existing, ...out].filter((a) => a.level === level).map((a) => a.at)
  /** The free point nearest to a target, in plant space when asked for and drawn. */
  const spot = (level, target, plant) => {
    const { grid, areas } = site.levels.get(level)
    const used = taken(level)
    const free = grid.filter((p) => used.every((u) => dist(u, p) > 1))
    const rooms = areas.filter((a) => a.kind === 'service' && !NOT_PLANT.test(a.label ?? ''))
    const inside = plant ? free.filter((p) => rooms.some((a) => inPoly(p, a.polygon))) : []
    const list = inside.length ? inside : free.length ? free : grid
    return list.reduce((b, p) => (dist(p, target) < dist(b, target) ? p : b))
  }
  const add = (id, type, label, level, target, { lift = 0, plant = false, zone, ...meta }) => {
    const at = round2(spot(level, target, plant))
    const h = Math.round((site.levels.get(level).level.floor + lift) * 100) / 100
    out.push({ id, type, level, at, h, label, zone: zone ?? site.zoneAt(level, at)?.id, meta: { ...meta, assumed: true } })
  }

  const low = site.levelNear('LG')
  const plantRoom = existing.find((a) => a.id === 'CH-1').at
  add('FIRE-MAIN', 'firePanel', 'Main fire panel', low, plantRoom, { lift: 1.4, plant: true, monitorOnly: true, detectors: 60, covers: 'plant and basements' })
  for (const [id, label] of UPS_UNITS) add(id, 'ups', label, low, plantRoom, { plant: true, ratedKva: 20 })
  for (const [id, label, sizeKl] of TANKS) add(id, 'tank', label, low, plantRoom, { plant: true, sizeKl })
  add('STP-1', 'stp', 'Sewage treatment plant', low, plantRoom, { plant: true, ratedKlh: 20 })

  for (const level of site.retail) {
    const zones = site.zones.filter((z) => z.level === level)
    add(`FIRE-${level}`, 'firePanel', `Fire panel ${level}`, level, zones[0].centre, { lift: 1.4, plant: true, monitorOnly: true, detectors: Math.round(zones.reduce((s, z) => s + z.areaSqm, 0) / 60), covers: level })
    for (const z of zones) {
      add(`LGT-${z.id}`, 'lightingCircuit', `Lighting ${z.name}`, level, z.centre, { lift: 3.6, zone: z.id, serves: z.id })
      if (z.kind === 'retail') add(`FCU-${z.id}`, 'fcu', `Fan coil unit ${z.name}`, level, z.centre, { lift: 3.4, zone: z.id, serves: z.id })
    }
  }
  return out
}

// Cooling plant and electricity for the common services. Tenant supplies are not included.
//
// ASSUMPTIONS: four equal chillers (one standby), COP 5.4 at best load, 6 W/m2 of common lighting that dims
// with footfall, 5.5 kW per escalator, 9 kW per busy lift.
import { clamp, lag } from '../lib/rng.mjs'
import { dayStart, hourOf } from '../lib/time.mjs'
import { outdoorTemp } from './climate.mjs'
import { METER_SYSTEMS } from '../seed/plant.mjs'

export const KW_PER_TR = 3.517
const VENTILATION = 1.12 // extra cooling for fresh air

/** Efficiency a healthy chiller should reach at this load and weather. */
export const expectedCop = (loadShare, outC) => 5.4 * (1 - 0.45 * (loadShare - 0.75) ** 2) * (1 - 0.008 * (outC - 24))

/** Common lighting is on from 9:00 to 23:00. */
export const lightsOn = (t) => hourOf(t) >= 9 && hourOf(t) < 23
/** Share of full light: dims with an emptier zone, a night level after hours. @param {number} load people / comfort capacity */
export const lightingLevel = (t, load) => (lightsOn(t) ? 0.75 + 0.25 * Math.min(1, load) : 0.12)

export function createEnergy(site, assets, people, climate) {
  const design = [...climate.zones.values()].reduce((s, z) => s + z.capacityKw, 0) * VENTILATION
  const ofType = (type) => assets.filter((a) => a.type === type).map((a) => a.id)
  const state = {
    chillers: ofType('chiller').map((id, i) => ({
      id, priority: i, running: false, loadPct: 0, kw: 0, cop: 0, expected: 0, capacityKw: design / 3,
      /** 1 = clean; a fouled condenser drifts towards `healthTarget`. */ health: 1, healthTarget: 1,
    })),
    towers: ofType('coolingTower').map((id) => ({ id, running: false, kw: 0 })),
    pumps: ofType('pump').map((id) => ({ id, running: false, kw: 0 })),
    escalators: ofType('escalator').map((id) => ({ id, stopped: false, running: false })),
    lifts: ofType('lift').map((id) => ({ id, tripsPerHour: 0 })),
    systems: new Map(METER_SYSTEMS.map((s) => [s, { kw: 0, kwhToday: 0, kwh: 0 }])),
    levels: new Map(site.retail.map((l) => [l, { kw: 0, kwhToday: 0, kwh: 0 }])),
    totalKw: 0, kwhToday: 0, coolingKw: 0, stages: 0, day: 0,
    /** Load shedding during a power failure. */ shed: false,
    /** Approved lighting setting per floor, 1 = what the schedule gives. */ dim: new Map(),
    /** Approved quiet-hours setting: `{ levels, from, to, factor }`. */ quiet: null,
    lightFactor: (level, t) => (state.dim.get(level) ?? 1) * (state.shed ? 0.6 : 1)
      * (state.quiet?.levels.includes(level) && hourOf(t) >= state.quiet.from && hourOf(t) < state.quiet.to ? state.quiet.factor : 1),
  }

  function runChillers(t, dt) {
    const load = [...climate.zones.values()].reduce((s, z) => s + z.coolingKw, 0) * VENTILATION
    const each = state.chillers[0].capacityKw * 0.88
    // Start one more when needed; stop one only when the rest have clear room.
    if (load > state.stages * each) state.stages = Math.min(4, Math.ceil(load / each))
    else if (load < (state.stages - 1) * each * 0.9) state.stages = Math.ceil(load / (each * 0.9))
    const order = state.chillers.toSorted((a, b) => a.priority - b.priority)
    const out = outdoorTemp(t)
    const on = state.shed ? Math.min(2, state.stages) : state.stages
    order.forEach((c, i) => {
      c.health = lag(c.health, c.healthTarget, dt, 1800)
      c.running = i < on
      const share = c.running ? Math.min(1.05, load / on / c.capacityKw) : 0
      c.loadPct = lag(c.loadPct, share * 100, dt, 240)
      if (!c.running && c.loadPct < 0.5) c.loadPct = 0
      c.expected = c.running ? expectedCop(share, out) : 0
      c.cop = c.expected * c.health
      c.kw = c.running ? (share * c.capacityKw) / c.cop : 0
    })
    state.coolingKw = load
    const spread = (list, count, kwEach) => list.forEach((x, i) => {
      x.running = i < count
      x.kw = x.running ? kwEach : 0
    })
    spread(state.towers, state.stages, (load / Math.max(1, state.stages)) * 0.012)
    spread(state.pumps.slice(0, 3), Math.min(3, state.stages), (load / Math.max(1, state.stages)) * 0.018)
    spread(state.pumps.slice(3), Math.min(3, state.stages), (load / Math.max(1, state.stages)) * 0.015)
  }

  const total = (list) => list.reduce((s, x) => s + x.kw, 0)

  function meter(t, dt, parkedCars) {
    const h = hourOf(t)
    const lit = lightsOn(t)
    const running = h >= 9.75 && h < 23
    state.escalators.forEach((e, i) => (e.running = running && !e.stopped && !(state.shed && i % 2)))
    const busy = clamp(people.state.inside / 9000, 0, 1)
    state.lifts.forEach((l, i) => (l.tripsPerHour = Math.round(8 + busy * (70 + 5 * (i % 4))) * (running ? 1 : 0)))

    const byLevel = new Map(site.retail.map((l) => [l, { lighting: 0, fans: 0, cooling: 0 }]))
    for (const [id, z] of climate.zones) {
      const zone = people.state.zones.get(id)
      const row = byLevel.get(z.level)
      row.lighting += z.areaSqm * 0.006 * lightingLevel(t, zone.people / zone.capacity) * state.lightFactor(z.level, t)
      row.fans += total(z.ahus.map((a) => ({ kw: a.fanKw })))
      row.cooling += z.coolingKw
    }
    const rows = [...byLevel.values()]
    const kw = {
      chillers: total(state.chillers),
      heatRejection: total(state.towers) + total(state.pumps),
      ahus: rows.reduce((s, r) => s + r.fans, 0),
      lighting: rows.reduce((s, r) => s + r.lighting, 0),
      verticalTransport: state.escalators.filter((e) => e.running).length * 5.5 + (running ? 12 * (2 + 7 * busy) : 6),
      parking: 18 + (parkedCars / 1385) * 60,
      other: lit ? 45 : 22, // CCTV, fire, controls, sewage plant
    }
    const plant = kw.chillers + kw.heatRejection
    const cooling = rows.reduce((s, r) => s + r.cooling, 0)
    const shared = (kw.verticalTransport + kw.parking + kw.other) / rows.length
    const add = (m, value) => {
      m.kw = value
      m.kwhToday += (value * dt) / 3600
      m.kwh += (value * dt) / 3600
    }
    // Each floor carries its own lights and fans, plant in proportion to cooling, and an equal share of the rest.
    for (const [l, r] of byLevel) add(state.levels.get(l), r.lighting + r.fans + shared + (cooling ? (plant * r.cooling) / cooling : plant / rows.length))
    for (const s of METER_SYSTEMS) add(state.systems.get(s), kw[s])
    state.totalKw = Object.values(kw).reduce((a, b) => a + b, 0)
    state.kwhToday += (state.totalKw * dt) / 3600
  }

  return {
    state,
    step(t, dt, parkedCars) {
      if (dayStart(t) !== state.day) {
        state.day = dayStart(t)
        state.kwhToday = 0
        for (const m of [...state.systems.values(), ...state.levels.values()]) m.kwhToday = 0
      }
      runChillers(t, dt)
      meter(t, dt, parkedCars)
    },
  }
}

/** Percent more power per unit of cooling than a healthy chiller at the same load. */
export const chillerExcessPct = (c) => (c.running ? (c.expected / c.cop - 1) * 100 : 0)

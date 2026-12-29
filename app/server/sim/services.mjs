// State of the assumed building services. They follow the rest of the model: lighting circuits share the lighting
// meter, tanks and sewage follow washroom visits and cooling, fan coils follow their zone.
//
// ASSUMPTIONS: 8 L of flushing and 3 L of domestic water per visit, 80% of it reaches the sewage plant within two
// hours, 1.6 L of cooling-tower water per kWh of cooling, tanks refill between 45% and 92%.
// Fire panels are watched only: nothing in this demo can reset, silence or test them.
import { clamp, lag, smoothNoise, stream } from '../lib/rng.mjs'
import { HOUR } from '../lib/time.mjs'
import { hvacOn } from './climate.mjs'
import { lightingLevel, lightsOn } from './energy.mjs'

const REFILL = { from: 45, to: 92, klPerHour: 30 }

export function createServices(assets, { people, climate, energy, washrooms }, seed) {
  const rng = stream(seed, 'services')
  const of = (type, build) => assets.filter((a) => a.type === type).map((a) => ({ id: a.id, ...build(a) }))
  const state = {
    panels: of('firePanel', (a) => ({ detectors: a.meta.detectors, faulty: 0, faultUntil: 0 })),
    fcus: of('fcu', (a) => ({ zone: a.meta.serves, fan: 0, tempC: 24, running: false, noise: smoothNoise(rng, 0.25, 2400) })),
    ups: of('ups', (a) => ({ base: { 'UPS-1': 58, 'UPS-2': 41, 'UPS-3': 33 }[a.id], loadPct: 0, noise: smoothNoise(rng, 2, 3600) })),
    circuits: of('lightingCircuit', (a) => ({ zone: a.meta.serves, level: 0, kw: 0, on: false })),
    tanks: of('tank', (a) => ({ sizeKl: a.meta.sizeKl, levelPct: a.id === 'TANK-FIRE' ? 98 : 80, filling: false })),
    stp: of('stp', () => ({ flowKlh: 0, treatedToday: 0 }))[0],
  }
  const tank = (id) => state.tanks.find((t) => t.id === id)
  let visitsBefore = 0

  function draw(id, kl, dt, inflowKlh = null) {
    const t = tank(id)
    // The flushing tank is fed by the sewage plant; it takes town water only when that is not enough.
    if (t.levelPct < REFILL.from) t.filling = true
    if (t.levelPct >= REFILL.to) t.filling = false
    const inflow = (((inflowKlh ?? 0) + (t.filling ? REFILL.klPerHour : 0)) * dt) / 3600
    t.levelPct = clamp(t.levelPct + ((inflow - kl) / t.sizeKl) * 100, 0, 100)
  }

  return {
    state,
    step(t, dt) {
      const visits = [...washrooms.rooms.values()].reduce((s, r) => s + r.usesToday, 0)
      const used = visits >= visitsBefore ? visits - visitsBefore : visits
      const newDay = visits < visitsBefore
      visitsBefore = visits

      if (newDay) state.stp.treatedToday = 0
      const sewageKlh = (used * 0.011 * 0.8 * 3600) / dt
      state.stp.flowKlh = lag(state.stp.flowKlh, sewageKlh, dt, 7200)
      state.stp.treatedToday += (state.stp.flowKlh * dt) / 3600
      draw('TANK-FLUSH', used * 0.008, dt, state.stp.flowKlh * 0.7)
      draw('TANK-DOM', used * 0.003 + (people.state.inside * 0.0004 * dt) / 3600, dt)
      draw('TANK-CT', (energy.state.coolingKw * 0.0016 * dt) / 3600, dt)

      for (const c of state.circuits) {
        const load = people.state.zones.get(c.zone)
        c.on = lightsOn(t)
        c.level = lightingLevel(t, load.people / load.capacity) * energy.state.lightFactor(climate.zones.get(c.zone).level, t)
        c.kw = climate.zones.get(c.zone).areaSqm * 0.006 * c.level
      }
      for (const f of state.fcus) {
        const z = climate.zones.get(f.zone)
        f.running = hvacOn(t, z.kind)
        f.fan = lag(f.fan, f.running ? clamp(0.3 + 0.7 * z.ahus[0].command, 0, 1) : 0, dt, 180)
        f.tempC = z.tempC + f.noise.step(dt)
      }
      for (const u of state.ups) u.loadPct = u.base + u.noise.step(dt)
      for (const p of state.panels) {
        if (p.faulty && t >= p.faultUntil) p.faulty = 0
        // About one detector fault a week over all panels.
        else if (!p.faulty && rng.next() < (dt / 3600) * (1 / 1200)) Object.assign(p, { faulty: 1, faultUntil: t + (1 + 3 * rng.next()) * HOUR })
      }
    },
  }
}

/** Minutes a UPS would last at its load; 18 minutes at half load. */
export const runtimeMin = (u) => Math.round(18 * (50 / u.loadPct) ** 1.2)

/** @returns {Record<string, Record<string, number|string|boolean>>} */
export function serviceReadings({ state }) {
  const out = {}
  for (const p of state.panels) out[p.id] = { status: p.faulty ? 'fault' : 'normal', alarm: false, detectorsOk: p.detectors - p.faulty, detectors: p.detectors, monitorOnly: true }
  for (const f of state.fcus) out[f.id] = { status: f.running ? 'running' : 'off', fanPct: Math.round(f.fan * 100), tempC: Math.round(f.tempC * 2) / 2 }
  for (const u of state.ups) out[u.id] = { status: 'online', loadPct: Math.round(u.loadPct), batteryPct: 100, runtimeMin: runtimeMin(u) }
  for (const c of state.circuits) out[c.id] = { status: !c.on ? 'night' : c.level < 0.995 ? 'dimmed' : 'on', levelPct: Math.round(c.level * 100), kw: Math.round(c.kw * 10) / 10 }
  for (const t of state.tanks) out[t.id] = { status: t.levelPct < 25 ? 'low' : t.filling ? 'filling' : 'ok', levelPct: Math.round(t.levelPct), volumeKl: Math.round((t.levelPct * t.sizeKl) / 100) }
  out[state.stp.id] = { status: state.stp.flowKlh > 0.2 ? 'running' : 'idle', flowKlh: Math.round(state.stp.flowKlh * 10) / 10, treatedTodayKl: Math.round(state.stp.treatedToday) }
  return out
}

/** @returns {[string, Record<string, number>][]} */
export const serviceRows = ({ state }) => [
  ...state.circuits.map((c) => [c.id, { kw: c.kw, levelPct: c.level * 100 }]), ...state.tanks.map((t) => [t.id, { levelPct: t.levelPct }]),
  ...state.ups.map((u) => [u.id, { loadPct: u.loadPct }]), [state.stp.id, { flowKlh: state.stp.flowKlh }],
]

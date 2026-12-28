// Zone temperature and CO2, and the air handlers that hold them.
//
// ASSUMPTIONS (there is no BMS today): 24 C setpoint 09:30-22:15, 0.115 kW of heat per person, 30 W/m2 of
// lighting and equipment, December outdoor air of 16-27 C, plant sized 20% above the design day.
import { clamp, lag, smoothNoise, stream } from '../lib/rng.mjs'
import { hourOf } from '../lib/time.mjs'

export const SETPOINT = 24
const SUPPLY = 14
const PERSON_KW = 0.115
const FLOOR_KW = 0.03
const SHELL_KW_PER_K = 0.0005
const CO2_PER_PERSON = 5.2e-6 // m3/s
const FRESH_AIR = 0.0085 // m3/s per person at design
const OUTDOOR_CO2 = 420

/** The multiplex keeps its cooling until the last show ends (00:30). @param {number} t @param {string} kind zone kind */
export function hvacOn(t, kind) {
  const h = hourOf(t)
  return (h >= 9.5 && h < 22.25) || (kind === 'cinema' && (h >= 22 || h < 0.5))
}
export const outdoorTemp = (t) => 21.5 + 5.5 * Math.cos(((hourOf(t) - 15) / 24) * 2 * Math.PI)

export function createClimate(site, assets, people, seed) {
  const rng = stream(seed, 'climate')
  const zones = new Map(site.zones.map((z) => {
    const design = people.state.zones.get(z.id).capacity
    const capacityKw = (design * PERSON_KW + z.areaSqm * (FLOOR_KW + SHELL_KW_PER_K * 5)) * 1.2
    const ahus = assets.filter((a) => a.type === 'ahu' && a.meta.serves === z.id).map((a) => ({
      id: a.id, damper: 0.1, command: 0.1, fanKw: 0, ratedKw: (capacityKw * 0.045) / (z.kind === 'retail' ? 1 : 2),
      /** Damper position forced by a fault (null = follows the command). */ stuckAt: null,
    }))
    return [z.id, {
      level: z.level, kind: z.kind, design, capacityKw, areaSqm: z.areaSqm, ahus, tempC: 23, co2: OUTDOOR_CO2, coolingKw: 0, loadKw: 0,
      heat: smoothNoise(rng, capacityKw * 0.025, 1800),
    }]
  }))

  function stepAhus(z, on, dt) {
    const drop = Math.max(0, z.tempC - SUPPLY) / 10
    const wanted = z.loadKw / (z.capacityKw * drop || 1) + 0.35 * (z.tempC - SETPOINT)
    const command = on ? clamp(wanted, 0.15, 1) : 0.1
    for (const a of z.ahus) {
      a.command = command
      a.damper = lag(a.damper, a.stuckAt ?? command, dt, 120)
      a.fanKw = a.ratedKw * (on ? 0.25 + 0.75 * a.damper ** 2 : 0.05)
    }
    const airflow = z.ahus.reduce((s, a) => s + a.damper, 0) / z.ahus.length
    z.coolingKw = on ? z.capacityKw * airflow * drop : 0
    return airflow
  }

  return {
    zones,
    step(t, dt) {
      const out = outdoorTemp(t)
      for (const [id, z] of zones) {
        const on = hvacOn(t, z.kind)
        const count = people.state.zones.get(id).people
        const lights = on ? FLOOR_KW : FLOOR_KW * 0.1
        z.loadKw = Math.max(0, count * PERSON_KW + z.areaSqm * (lights + SHELL_KW_PER_K * (out - z.tempC)) + (on ? z.heat.step(dt) : 0))
        const airflow = stepAhus(z, on, dt)
        // Heat capacity chosen so full cooling settles a zone in roughly 25 minutes.
        z.tempC += ((z.loadKw - z.coolingKw) * dt) / (z.capacityKw * 150)
        if (!on) z.tempC = lag(z.tempC, out, dt, 9 * 3600)
        const fresh = FRESH_AIR * z.design * (0.25 + 0.75 * airflow)
        const settled = OUTDOOR_CO2 + (count * CO2_PER_PERSON * 1e6) / fresh
        z.co2 = lag(z.co2, settled, dt, (z.areaSqm * 4) / fresh)
      }
    },
  }
}

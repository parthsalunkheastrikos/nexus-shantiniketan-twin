// Turns simulator state into flat readings: `liveReadings` for the API and stream, `historyRows` for the store.
// Keys are asset ids, zone ids, or 'mall'.
import { round } from '../lib/rng.mjs'
import { iso, isOpen } from '../lib/time.mjs'
import { CHANNELS } from '../seed/cameras.mjs'
import { hvacOn, outdoorTemp } from './climate.mjs'
import { chillerExcessPct } from './energy.mjs'
import { dgReading } from './power.mjs'
import { carsOnRoad, overstayed } from './parking.mjs'
import { gateLanes, gateWaitSec, queueIn10 } from './people.mjs'
import { serviceReadings, serviceRows } from './services.mjs'
import { washroomStatus } from './washrooms.mjs'

const pct = (v) => Math.round(v * 100)

/** @returns {Record<string, Record<string, number|string|boolean>>} */
export function liveReadings(w) {
  const { people, climate, energy, parking, washrooms, vision } = w
  const out = {}
  const { cars, twoWheelers } = parking.totals()
  out.mall = {
    open: isOpen(w.t), people: Math.round(people.state.inside), entriesToday: Math.round(people.state.entriesToday),
    kw: Math.round(energy.state.totalKw), kwhToday: Math.round(energy.state.kwhToday), outdoorC: round(outdoorTemp(w.t), 1),
    carsUsed: cars, carsFree: 1385 - cars, twUsed: twoWheelers, twFree: 1000 - twoWheelers,
    camerasOk: vision.cameras.length - vision.faults.size,
    openIncidents: [...w.engine.incidents.values()].filter((i) => ['open', 'in-progress', 'recovering'].includes(i.status)).length,
  }
  for (const [id, z] of climate.zones) {
    const s = people.state.zones.get(id)
    out[id] = { people: Math.round(s.people), loadPct: pct(s.people / s.capacity), dwellMin: Math.round(s.dwellMin), tempC: round(z.tempC, 1), co2: Math.round(z.co2 / 5) * 5 }
    for (const a of z.ahus) out[a.id] = { status: hvacOn(w.t, z.kind) ? 'running' : 'night', damperPct: pct(a.damper), commandPct: pct(a.command), kw: round(a.fanKw, 1) }
  }
  for (const [id, g] of people.state.gates) {
    out[id] = {
      status: g.cordoned ? 'cordoned' : gateLanes(g) ? 'open' : 'closed', perMin: round(g.perMin, 1), queue: Math.round(g.queue),
      waitSec: Math.round(gateWaitSec(g)), queueIn10: Math.round(queueIn10(g)), lanesOpen: gateLanes(g), entriesToday: Math.round(g.entriesToday),
    }
    g.lanes.forEach((lane, i) => (out[lane] = { status: i < gateLanes(g) ? 'open' : 'closed' }))
  }
  for (const [id, z] of parking.state.zones) {
    out[id] = { carsUsed: parking.used(z, 'car'), carsFree: z.free.car.length, twUsed: parking.used(z, 'twoWheeler'), twFree: z.free.twoWheeler.length }
  }
  for (const [id, g] of parking.state.gates) {
    const working = g.barrier.status === 'working'
    out[id] = { status: working ? 'open' : 'slow', perMin: round(g.perMin, 1), queue: Math.round(g.queue), passPerMin: round(g.passPerMin, 1), onRoad: carsOnRoad(g), exitQueue: g.exit.waiting.length, exitPerMin: round(g.exit.perMin, 1) }
    out[g.barrier.id] = { status: g.barrier.status, liftedByHand: !working }
  }
  for (const c of energy.state.chillers) {
    out[c.id] = { status: c.running ? 'running' : 'off', loadPct: Math.round(c.loadPct), kw: Math.round(c.kw), cop: round(c.cop, 2), excessPct: Math.round(chillerExcessPct(c)) }
  }
  for (const m of [...energy.state.towers, ...energy.state.pumps]) out[m.id] = { status: m.running ? 'running' : 'off', kw: round(m.kw, 1) }
  for (const e of energy.state.escalators) out[e.id] = { status: e.stopped ? 'stopped' : e.running ? 'running' : 'off' }
  for (const l of energy.state.lifts) out[l.id] = { status: l.tripsPerHour ? 'running' : 'night', tripsPerHour: Math.round(l.tripsPerHour / 5) * 5 }
  out['MTR-MAIN'] = { kw: out.mall.kw, kwhToday: out.mall.kwhToday }
  for (const [prefix, meters] of [['MTR-SYS-', energy.state.systems], ['MTR-LVL-', energy.state.levels]]) {
    for (const [key, m] of meters) out[prefix + key] = { kw: Math.round(m.kw), kwhToday: Math.round(m.kwhToday) }
  }
  for (const s of w.power.state.sets) out[s.id] = dgReading(s)
  out['MTR-MAIN'].source = w.power.state.source
  out.mall.power = w.power.state.source
  for (const [id, r] of washrooms.rooms) {
    out[id] = {
      status: washroomStatus(r, w.t, w.rules), usesToday: Math.round(r.usesToday), usesSinceClean: Math.round(r.usesSinceClean),
      odour: Math.round(r.odour), soapPct: Math.round(r.soapPct), tissuePct: Math.round(r.tissuePct), exhaustFan: r.fanFailed ? 'stopped' : 'running',
    }
  }
  Object.assign(out, serviceReadings(w.services))
  for (const [id, s] of w.signs) out[id] = s
  const down = new Map()
  for (const [id, f] of vision.faults) {
    out[id] = { health: f.health }
    const { nvr } = vision.byId.get(id).meta
    down.set(nvr, (down.get(nvr) ?? 0) + 1)
  }
  for (const a of w.assets) if (a.type === 'nvr') out[a.id] = { status: 'recording', camerasOk: a.meta.cameras - (down.get(a.id) ?? 0), cameras: a.meta.cameras, channels: CHANNELS, spare: CHANNELS - a.meta.cameras }
  return out
}

/** Read a running total and start it again from zero. */
function take(object, key) {
  const value = object[key]
  object[key] = 0
  return value
}

/** One 15-minute record for every series. @returns {[string, Record<string, number>][]} */
export function historyRows(w) {
  const { people, climate, energy, parking, washrooms } = w
  const { cars, twoWheelers } = parking.totals()
  const rows = [['mall', {
    people: people.state.inside, entries: take(people.state, 'entries'), kw: energy.state.totalKw,
    kwh: [...energy.state.systems.values()].reduce((s, m) => s + m.kwh, 0), outdoorC: outdoorTemp(w.t), carsUsed: cars, twUsed: twoWheelers, carsIn: take(parking.state, 'carsIn'),
    overstays: overstayed(parking.state, w.t, w.rules.value('parking-overstay-hours')).length,
  }]]
  for (const [id, z] of climate.zones) {
    const s = people.state.zones.get(id)
    rows.push([id, { people: s.people, dwellMin: s.dwellMin, tempC: z.tempC, co2: z.co2 }])
    for (const a of z.ahus) rows.push([a.id, { damperPct: a.damper * 100, commandPct: a.command * 100, kw: a.fanKw }])
  }
  for (const [id, g] of people.state.gates) rows.push([id, { entries: take(g, 'entries'), queue: g.queue, waitSec: gateWaitSec(g), lanesOpen: gateLanes(g) }])
  for (const [id, z] of parking.state.zones) rows.push([id, { carsUsed: parking.used(z, 'car'), twUsed: parking.used(z, 'twoWheeler') }])
  for (const [id, g] of parking.state.gates) rows.push([id, { queue: g.queue, exitQueue: g.exit.waiting.length, carsIn: take(g, 'passed') }])
  for (const c of energy.state.chillers) rows.push([c.id, { kw: c.kw, loadPct: c.loadPct, cop: c.cop, excessPct: chillerExcessPct(c) }])
  for (const [prefix, meters] of [['MTR-SYS-', energy.state.systems], ['MTR-LVL-', energy.state.levels]]) {
    for (const [key, m] of meters) rows.push([prefix + key, { kw: m.kw, kwh: take(m, 'kwh') }])
  }
  for (const [id, r] of washrooms.rooms) rows.push([id, { uses: take(r, 'uses'), odour: r.odour }])
  rows.push(...serviceRows(w.services))
  return rows
}

/** Fields that changed between two flat readings. A camera missing from `next` is healthy again. */
export function diffReadings(prev, next) {
  const changes = {}
  for (const [id, fields] of Object.entries(next)) {
    for (const [key, value] of Object.entries(fields)) if (prev[id]?.[key] !== value) (changes[id] ??= {})[key] = value
  }
  for (const id of Object.keys(prev)) if (!next[id]) changes[id] = { health: 'ok' }
  return changes
}

/** `time` is epoch ms; `iso` is the same moment as IST text. */
export const clockView = (w) => ({ time: w.t, iso: iso(w.t), speed: w.speed, paused: w.paused, open: isOpen(w.t) })

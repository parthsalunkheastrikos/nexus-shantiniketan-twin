// Individual vehicles with number plates, entry gates with boom barriers, and bays.
//
// ASSUMPTIONS: one car per 10 visitors and one two-wheeler per 11, a median stay near two hours,
// 5.5 cars a minute per entry lane. Plates use the series "KA 00", which no transport office issues.
import { PARKING_STORY } from '../config/story.mjs'
import { clamp, lag, stream } from '../lib/rng.mjs'
import { dayStart, HOUR, hourOf, isOpen, MIN, weekday } from '../lib/time.mjs'

const CARS_PER_VISITOR = 0.1
const TW_PER_VISITOR = 0.09
const BASE_SHARE = 0.6 // drivers who choose the basement gate without guidance
const DIVERTED = 0.8 // of those, how many follow a sign that sends them to the car park decks
const LANE_PER_MIN = { car: 5.5, twoWheeler: 12 }
const GIVE_UP = 80 // cars waiting at one gate; drivers who see a longer queue drive on
const LOG_SIZE = 600
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
// ASSUMED: how cars are read and how long an exit lane takes with each.
const FASTAG_SHARE = 0.85
const TAG_MISMATCH = 0.004 // the tag belongs to another plate
const EXIT_MISSED = 0.003 // the barrier opens but the plate is not read
const LEFT_OVERNIGHT = 0.001 // visitors who do not fetch their vehicle the same day
const EXIT_PER_MIN = { fastag: 3.5, cash: 1, twoWheeler: 8 }

/** @typedef {{ plate: string, kind: 'car'|'twoWheeler', zoneId: string, bay: string, gateId: string, enteredAt: number, exitAt: number, tag: 'read'|'none'|'mismatch', leaving?: boolean, whitelistId?: string, passId?: string, validationId?: string }} Vehicle */

export const normalisePlate = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '')

/** Visitor vehicles inside for `hours` or more, longest first. Registered and pass vehicles are left out. */
export const overstayed = (state, t, hours) => [...state.parked.values()].filter((v) => !v.whitelistId && !(state.passes.get(normalisePlate(v.plate))?.until > t) && t - v.enteredAt >= hours * HOUR).sort((a, b) => a.enteredAt - b.enteredAt)

export function createParking(assets, seed, rules) {
  const rng = stream(seed, 'parking')
  // Reads and pass cars have their own stream, so that they leave the traffic itself as it was.
  const reader = stream(seed, 'fastag')
  const zones = new Map(assets.filter((a) => a.type === 'parkingZone').map((a) => {
    const bays = (n, prefix) => Array.from({ length: n }, (_, i) => `${a.id.slice(3)}-${prefix}${String(n - i).padStart(3, '0')}`)
    return [a.id, {
      id: a.id, name: a.label, level: a.level, at: a.at, gateId: a.meta.gate,
      cars: a.meta.cars, twoWheelers: a.meta.twoWheelers, free: { car: bays(a.meta.cars, 'C'), twoWheeler: bays(a.meta.twoWheelers, 'T') },
    }]
  }))
  const gates = new Map(assets.filter((a) => a.type === 'gate' && a.meta.kind === 'vehicle').map((a) => [a.id, {
    id: a.id, lanes: a.meta.lanes, perMin: 0, waiting: 0, queue: 0, credit: 0, passed: 0, /** vehicles let in per minute, from ANPR */ passPerMin: 0,
    /** The boom barrier. While it is in fault an attendant lifts it by hand, one car at a time. */
    /** Cars waiting to get out, first come first out. */ exit: { waiting: [], perMin: 0, credit: 0 },
    barrier: { id: assets.find((b) => b.type === 'barrier' && b.meta.gate === a.id).id, status: 'working', since: null },
  }]))
  /** @type {Map<string, Vehicle>} keyed by normalised plate */
  const parked = new Map()
  const log = []
  const state = {
    zones, gates, parked, log, redirect: false, exitNotRead: [], /** completed visits of today, minutes */ stays: [], passes: new Map(), turnedAway: 0, exitsToday: 0, entriesToday: 0, day: 0, whitelist: new Map(), whitelistSerial: 0,
    /** set by scenarios: cars a minute that want to enter at the story gate (0 = follow the footfall) */ wave: 0,
    /** the entry sign names one level on a fixed schedule */ guide: false, guideOffDay: 0, carsIn: 0,
  }

  function newPlate(random = rng) {
    const letter = () => LETTERS[random.int(LETTERS.length)]
    const plate = `KA 00 ${letter()}${letter()} ${String(1000 + random.int(9000))}`
    return parked.has(normalisePlate(plate)) ? newPlate(random) : plate
  }

  const used = (z, kind) => (kind === 'car' ? z.cars : z.twoWheelers) - z.free[kind].length
  const record = (t, dir, v) => {
    log.push({ at: t, dir, plate: v.plate, kind: v.kind, gateId: v.gateId, zoneId: v.zoneId, whitelisted: !!v.whitelistId, pass: !!v.passId, validated: !!v.validationId, tag: v.tag })
    if (log.length > LOG_SIZE) log.shift()
  }

  /** Drivers prefer zones with more free bays, unless the sign names a level that still counts as free. */
  function chooseZone(gateId, kind, random) {
    const named = state.guide && kind === 'car' && gateId === PARKING_STORY.gateId ? zones.get(PARKING_STORY.full.zoneId) : null
    if (named && used(named, 'car') < Math.floor((named.cars * rules.value('parking-level-full')) / 100)) return named
    const open = [...zones.values()].filter((z) => z.free[kind].length)
    const own = open.filter((z) => z !== named && (z.gateId === gateId || kind === 'twoWheeler'))
    const list = own.length ? own : open
    let r = random.next() * list.reduce((s, z) => s + z.free[kind].length, 0)
    return list.find((z) => (r -= z.free[kind].length) < 0) ?? list.at(-1)
  }

  /** What the lane reads of a car: its FASTag as well as its plate. Two-wheelers have no tag. */
  function readTag(kind) {
    if (kind !== 'car' || reader.next() >= FASTAG_SHARE) return 'none'
    return reader.next() < TAG_MISMATCH / FASTAG_SHARE ? 'mismatch' : 'read'
  }

  function park(t, gateId, kind, plate, exitAt = null, holder = {}, random = rng) {
    plate ??= newPlate(random)
    const z = chooseZone(gateId, kind, random)
    if (!z) return void state.turnedAway++
    const stay = 118 * Math.exp(0.45 * random.gauss()) * MIN
    const lastCall = dayStart(t) + (22 + random.next() * 1.4) * HOUR
    const v = { plate, kind, zoneId: z.id, bay: z.free[kind].pop(), gateId, enteredAt: t, exitAt: exitAt ?? Math.max(t + 10 * MIN, Math.min(t + stay, lastCall)), tag: readTag(kind), ...holder }
    if (exitAt === null && reader.next() < LEFT_OVERNIGHT) v.exitAt = dayStart(t) + (34 + 6 * reader.next()) * HOUR
    parked.set(normalisePlate(plate), v)
    state.entriesToday++
    if (kind === 'car') state.carsIn++
    record(t, 'in', v)
  }

  /** The vehicle is out: free its bay. Now and then the exit camera misses the plate, and the visit stays open. */
  function depart(t, v) {
    const key = normalisePlate(v.plate)
    if (parked.get(key) !== v) return
    parked.delete(key)
    zones.get(v.zoneId).free[v.kind].push(v.bay)
    state.exitsToday++
    if (reader.next() < EXIT_MISSED) {
      state.exitNotRead.push({ plate: v.plate, kind: v.kind, zoneId: v.zoneId, gateId: v.gateId, enteredAt: v.enteredAt, leftAt: t })
      if (state.exitNotRead.length > 30) state.exitNotRead.shift()
      return
    }
    state.stays.push((t - v.enteredAt) / MIN)
    record(t, 'out', v)
  }

  /** Those who are due join the exit queue of their gate. */
  function leave(t) {
    for (const v of parked.values()) {
      if (v.leaving || v.exitAt > t) continue
      v.leaving = true
      gates.get(v.gateId).exit.waiting.push(v)
    }
  }

  /** A lane lets one vehicle out at a time; cash takes longer than a tag. */
  function runExit(g, t, dt) {
    const e = g.exit
    e.credit += (g.lanes * dt) / 60
    let out = 0
    while (e.waiting.length) {
      const v = e.waiting[0]
      const cost = 1 / (v.kind === 'twoWheeler' ? EXIT_PER_MIN.twoWheeler : v.tag === 'read' ? EXIT_PER_MIN.fastag : EXIT_PER_MIN.cash)
      if (e.credit < cost) break
      e.credit -= cost
      e.waiting.shift()
      depart(t, v)
      out++
    }
    if (!e.waiting.length) e.credit = 0
    e.perMin = lag(e.perMin, (out / dt) * 60, dt, 60)
  }

  /** Whitelisted staff and monthly pass cars arrive in the morning and leave in the evening. */
  function holders(t, list, leaveHour, holder, random) {
    const h = hourOf(t)
    for (const w of list.values()) {
      if (w.commutes && h >= w.arriveHour && h < 12 && w.lastDay !== dayStart(t) && !(w.until <= t)) {
        w.lastDay = dayStart(t)
        park(t, 'GATE-P-DECK', 'car', w.plate, dayStart(t) + (leaveHour + w.arriveHour - 9) * HOUR, holder(w), random)
      }
    }
  }

  function runGate(g, wanting, t, dt, kind) {
    const arrivals = Math.min(wanting, Math.max(0, GIVE_UP - g.waiting))
    const working = g.barrier.status === 'working'
    g.perMin = lag(g.perMin, (arrivals / dt) * 60, dt, 90)
    const perMin = gatePerMin(g, kind)
    g.waiting += arrivals
    const pass = Math.min(g.waiting, (perMin * dt) / 60)
    g.waiting -= pass
    g.passed += pass
    g.passPerMin = lag(g.passPerMin, (pass / dt) * 60, dt, 60)
    // Random bunching adds a few cars at a working gate; behind a dead barrier the queue is simply the cars waiting.
    const load = working ? Math.min(0.9, g.perMin / perMin) : 0
    g.queue = lag(g.queue, g.waiting + (load * load) / (1 - load), dt, 45)
    for (g.credit += pass; g.credit >= 1; g.credit--) park(t, g.id, kind)
  }

  return {
    state,
    used,
    newPlate,
    totals: () => [...zones.values()].reduce((s, z) => ({
      cars: s.cars + used(z, 'car'), twoWheelers: s.twoWheelers + used(z, 'twoWheeler'),
    }), { cars: 0, twoWheelers: 0 }),
    /** @param {'working'|'fault'} status */
    setBarrier: (gateId, status, t) => Object.assign(gates.get(gateId).barrier, { status, since: t }),
    /** @param {number} visitors people arriving at the mall in this step */
    step(t, dt, visitors) {
      if (dayStart(t) !== state.day) {
        state.day = dayStart(t)
        state.entriesToday = 0
        state.exitsToday = 0
        state.turnedAway = 0
        state.stays = []
      }
      state.guide = weekday(t) === PARKING_STORY.signWeekday && hourOf(t) >= PARKING_STORY.signFromHour && state.guideOffDay !== dayStart(t)
      leave(t)
      for (const g of gates.values()) runExit(g, t, dt)
      holders(t, state.whitelist, 22.2, (w) => ({ whitelistId: w.id }), rng)
      holders(t, state.passes, 18.5, (w) => ({ passId: w.id }), reader)
      const base = [...zones.values()].filter((z) => z.gateId === 'GATE-P-BASE')
      const room = base.reduce((s, z) => s + z.free.car.length, 0) / base.reduce((s, z) => s + z.cars, 0)
      const cars = visitors * CARS_PER_VISITOR
      const usual = cars * BASE_SHARE * clamp(room * 5, 0.2, 1)
      const wanted = state.wave && isOpen(t) ? (state.wave * dt) / 60 : usual
      const diverted = state.redirect ? wanted * DIVERTED : 0
      runGate(gates.get('GATE-P-BASE'), wanted - diverted, t, dt, 'car')
      runGate(gates.get('GATE-P-DECK'), cars - usual + diverted, t, dt, 'car')
      runGate(gates.get('GATE-P-TW'), visitors * TW_PER_VISITOR, t, dt, 'twoWheeler')
    },
  }
}

/** Vehicles a minute the gate can let in; the state of its barrier decides. */
export const gatePerMin = (g, kind = 'car') => (g.barrier.status === 'working' ? g.lanes * LANE_PER_MIN[kind] : PARKING_STORY.handLiftPerMin)
/** Cars that no longer fit in the entry lane. */
export const carsOnRoad = (g) => (g.id === PARKING_STORY.gateId ? Math.max(0, Math.round(g.queue) - PARKING_STORY.laneHolds) : 0)
export const DIVERTED_SHARE = DIVERTED

// Footfall: arrivals -> security lanes -> people inside -> people per zone.
//
// ASSUMPTIONS. Published: 27.3 lakh visitors in Q1 FY27, i.e. about 30,000 a day.
// Ours: the weekday/weekend split, the hourly curves, a 105 minute mean visit, the entrance shares,
// 13 people per minute per security lane, and the attraction of each zone.
import { clamp, lag, smoothNoise, stream } from '../lib/rng.mjs'
import { CLOSE_HOUR, dayStart, hourOf, isWeekend, OPEN_HOUR, weekday } from '../lib/time.mjs'

/** Visitors per day, Sunday first. The week averages 29,900. */
export const DAILY = [40000, 25000, 25000, 25000, 25000, 29000, 40000]
// Relative arrival rate at 10:00, 11:00 ... 22:00.
const WEEKDAY = [0.35, 0.6, 0.95, 1.1, 0.95, 0.8, 0.9, 1.1, 1.35, 1.5, 1.2, 0.55, 0]
const WEEKEND = [0.4, 0.75, 1.05, 1.2, 1.15, 1.15, 1.3, 1.5, 1.55, 1.4, 1.0, 0.45, 0]
const VISIT_SEC = 105 * 60
const LEAVE_SEC = 22 * 60 // after closing
const SPLIT = { S: 0.42, W: 0.28, N: 0.14, E: 0.16 }
const LANE_PER_MIN = 13
const LEVEL_PULL = { LG: 1, UG: 1.5, FF: 1.1, SF: 0.9, TF: 0.9, '4F': 0.6 }
const DWELL_MIN = { retail: 14, foodCourt: 38, cinema: 150 }
export const PEAK_INSIDE = 9000 // design figure for zone capacity

const sum = (list) => list.reduce((a, b) => a + b, 0)
const areaUnder = (curve) => sum(curve) - (curve[0] + curve.at(-1)) / 2
const bump = (h, at, width) => Math.exp(-(((h - at) / width) ** 2) / 2)

/** Expected arrivals per minute at a simulated time, without noise. */
export function expectedPerMin(t) {
  const h = hourOf(t) - OPEN_HOUR
  if (h < 0 || h >= CLOSE_HOUR - OPEN_HOUR) return 0
  const curve = isWeekend(t) ? WEEKEND : WEEKDAY
  const i = Math.floor(h)
  const w = curve[i] + (curve[i + 1] - curve[i]) * (h - i)
  return (DAILY[weekday(t)] * w) / areaUnder(curve) / 60
}

const foodPull = (h) => 0.45 + bump(h, 13.5, 0.9) + 0.35 * bump(h, 17, 0.8) + 1.1 * bump(h, 20.2, 1)
const cinemaPull = (h) => 0.5 + 0.5 * (bump(h, 14.5, 1) + bump(h, 18.5, 1.2) + bump(h, 21.7, 1))

function zoneShares(zones, retailTotal, h) {
  const late = h >= CLOSE_HOUR || h < 6
  const cinemaArea = sum(zones.filter((z) => z.kind === 'cinema').map((z) => z.areaSqm))
  const raw = zones.map((z) => {
    if (z.kind === 'foodCourt') return 0.11 * foodPull(h) * (late ? 0.35 : 1)
    if (z.kind === 'cinema') return (0.12 * cinemaPull(h) * z.areaSqm) / cinemaArea
    return ((z.areaSqm * LEVEL_PULL[z.level]) / retailTotal) * (late ? 0.35 : 1)
  })
  const total = sum(raw)
  return raw.map((r) => r / total)
}

export function createPeople(site, assets, seed) {
  const rng = stream(seed, 'people')
  const retailTotal = sum(site.zones.filter((z) => z.kind === 'retail').map((z) => z.areaSqm * LEVEL_PULL[z.level]))
  const peakShare = site.zones.map(() => 0)
  for (let h = OPEN_HOUR; h < CLOSE_HOUR; h += 0.25) zoneShares(site.zones, retailTotal, h).forEach((s, i) => (peakShare[i] = Math.max(peakShare[i], s)))

  const state = {
    inside: 0, entriesToday: 0, day: 0, entries: 0,
    zones: new Map(site.zones.map((z, i) => [z.id, {
      people: 0, capacity: Math.round(PEAK_INSIDE * peakShare[i]), dwellMin: DWELL_MIN[z.kind], noise: smoothNoise(rng, 0.05, 1200),
      /** set by scenarios: extra pull of this zone */ surge: 1,
    }])),
    gates: new Map(site.entrances.map((g) => [g.id, {
      side: g.side, zone: g.zone, perMin: 0, expected: 0, waiting: 0, queue: 0, entriesToday: 0, entries: 0,
      lanes: assets.filter((a) => a.meta?.gate === g.id && a.type === 'securityLane').map((a) => a.id),
      /** set by scenarios: a group lifts arrivals to this rate */ surgeTo: 0, surgeUntil: Infinity, extraLanes: 0, cordoned: false,
      rosterLanes: 0, noise: smoothNoise(rng, 0.1, 600),
    }])),
  }
  const flow = smoothNoise(rng, 0.07, 2400)

  function gateArrivals(t, dt) {
    const rate = Math.max(0, expectedPerMin(t) * (1 + flow.step(dt)))
    // Four in five visitors walk round from a cordoned entrance to the open ones.
    const shut = sum([...state.gates.values()].filter((g) => g.cordoned).map((g) => SPLIT[g.side]))
    for (const g of state.gates.values()) {
      if (t >= g.surgeUntil) Object.assign(g, { surgeTo: 0, surgeUntil: Infinity })
      const own = SPLIT[g.side] * (g.cordoned ? 0.2 : 1 + (0.8 * shut) / (1 - shut))
      const usual = rate * own * clamp(1 + g.noise.step(dt), 0.5, 1.5)
      const target = rate > 0 ? Math.max(usual, g.surgeTo) : usual
      g.expected = rate * SPLIT[g.side]
      g.perMin = lag(g.perMin, target, dt, 60)
      if (rate === 0 && g.perMin < 0.05) g.perMin = 0
    }
  }

  function runLanes(t, dt) {
    let admitted = 0
    for (const g of state.gates.values()) {
      // The duty roster is planned from the expected curve; it never uses the last lane.
      const planned = Math.ceil((expectedPerMin(t + 600e3) * SPLIT[g.side] * 1.2) / LANE_PER_MIN)
      // While a surge incident runs, extra lanes are the operator's decision, so the roster holds still.
      if (expectedPerMin(t) === 0) g.rosterLanes = 0
      else if (!g.surgeTo || !g.rosterLanes) g.rosterLanes = clamp(planned, 1, g.lanes.length - 1)
      const open = gateLanes(g)
      const perMin = open * LANE_PER_MIN
      g.waiting += (g.perMin * dt) / 60
      const pass = open ? Math.min(g.waiting, (perMin * dt) / 60) : g.waiting
      g.waiting -= pass
      const load = open ? Math.min(0.92, g.perMin / perMin) : 0
      g.queue = lag(g.queue, g.waiting + (load * load) / (1 - load), dt, 45)
      g.entriesToday += pass
      g.entries += pass
      admitted += pass
    }
    return admitted
  }

  return {
    state,
    step(t, dt) {
      if (dayStart(t) !== state.day) {
        state.day = dayStart(t)
        state.entriesToday = 0
        for (const g of state.gates.values()) g.entriesToday = 0
      }
      const h = hourOf(t)
      // t is the end of the step; its visitors arrived since the start of it.
      gateArrivals(t - dt * 1000, dt)
      const admitted = runLanes(t - dt * 1000, dt)
      const closed = h >= CLOSE_HOUR || h < OPEN_HOUR
      state.inside = (state.inside + admitted) * Math.exp(-dt / (closed ? LEAVE_SEC : VISIT_SEC))
      state.entriesToday += admitted
      state.entries += admitted

      const shares = zoneShares(site.zones, retailTotal, h)
      let total = 0
      site.zones.forEach((z, i) => {
        const s = state.zones.get(z.id)
        s.people = lag(s.people, state.inside * shares[i] * s.surge * (1 + s.noise.step(dt)), dt, 480)
        s.dwellMin = lag(s.dwellMin, DWELL_MIN[z.kind] * (0.85 + 0.35 * Math.min(1.3, s.people / s.capacity)) * (1 + s.noise.value), dt, 900)
        total += s.people
      })
      // Zones always add up to the people inside.
      if (total > 0) for (const s of state.zones.values()) s.people *= state.inside / total
    },
  }
}

export const gateLanes = (g) => (g.rosterLanes ? Math.min(g.lanes.length, g.rosterLanes + g.extraLanes) : 0)
export const gateCapacity = (g) => gateLanes(g) * LANE_PER_MIN
/** Mean wait in seconds for someone joining now. */
export const gateWaitSec = (g) => (gateLanes(g) ? (g.queue / gateCapacity(g)) * 60 : 0)
/** Queue length in ten minutes if arrivals and open lanes stay as they are. */
export const queueIn10 = (g) => (gateLanes(g) ? Math.max(0, g.queue + (g.perMin - gateCapacity(g)) * 10) : 0)

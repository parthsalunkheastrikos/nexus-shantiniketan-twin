// 15-minute history, written by the same model that runs live, and an hourly summary that reaches further back.
import { round } from '../lib/rng.mjs'
import { HOUR, QUARTER } from '../lib/time.mjs'

const KEEP_DAYS = 14

/** Channels that are totals over the 15 minutes before the timestamp; all others are readings at that moment. */
export const SUM_CHANNELS = new Set(['entries', 'kwh', 'uses', 'carsIn'])

export const UNITS = {
  people: 'people', entries: 'people', dwellMin: 'min', tempC: '°C', co2: 'ppm', damperPct: '%', commandPct: '%', kw: 'kW', kwh: 'kWh',
  cop: 'kW/kW', loadPct: '%', carsUsed: 'cars', twUsed: 'two-wheelers', queue: 'in queue', waitSec: 's', lanesOpen: 'lanes',
  uses: 'visits', odour: 'index 0-100', outdoorC: '°C', excessPct: '%', carsIn: 'cars', exitQueue: 'in queue', overstays: 'cars', levelPct: '%', flowKlh: 'kL/h',
}

/** @typedef {{ t: number, avg: number, max: number, sum: number }} Hour `t` is the end of the hour */

/** Group 15-minute samples into clock hours. @param {{ t: number, v: number }[]} samples @returns {Hour[]} */
function hourly(samples) {
  /** @type {Hour[]} */
  const out = []
  let n = 0
  for (const { t, v } of samples) {
    const end = Math.ceil((t + HOUR / 2) / HOUR) * HOUR - HOUR / 2 // IST hours end on the UTC half hour
    let last = out.at(-1)
    if (last?.t !== end) {
      last = { t: end, avg: 0, max: -Infinity, sum: 0 }
      out.push(last)
      n = 0
    }
    last.sum += v
    last.avg = last.sum / ++n
    last.max = Math.max(last.max, v)
  }
  return out
}

/** @param {{ keepDays?: number, older?: (id: string, channel: string) => Hour[] }} [options] `older` returns hours before this store begins */
export function createHistory({ keepDays = KEEP_DAYS, older = () => [] } = {}) {
  const keep = keepDays * 96
  /** Timestamps shared by all series. @type {number[]} */
  const times = []
  /** @type {Map<string, Map<string, number[]>>} entity -> channel -> values */
  const store = new Map()

  const series = (id, channel, from = -Infinity, to = Infinity) => {
    const list = store.get(id)?.get(channel)
    if (!list) return []
    const out = []
    for (let i = 0; i < times.length; i++) if (times[i] > from && times[i] <= to) out.push({ t: times[i], v: list[i] })
    return out
  }

  return {
    times, series,
    /** @param {number} t @param {Iterable<[string, Record<string, number>]>} rows */
    record(t, rows) {
      times.push(t)
      const trim = times.length > keep
      if (trim) times.shift()
      for (const [id, values] of rows) {
        const channels = store.get(id) ?? store.set(id, new Map()).get(id)
        for (const [channel, value] of Object.entries(values)) {
          const list = channels.get(channel) ?? channels.set(channel, []).get(channel)
          list.push(round(value, 2))
          if (trim) list.shift()
        }
      }
    },
    /** Hourly summary over the older archive and this store. @returns {Hour[]} hours ending in from < t <= to */
    summary(id, channel, from = -Infinity, to = Infinity) {
      const recent = hourly(series(id, channel))
      const start = recent[0]?.t ?? Infinity
      return [...older(id, channel).filter((h) => h.t < start), ...recent].filter((h) => h.t > from && h.t <= to)
    },
    channels: (id) => [...(store.get(id)?.keys() ?? [])],
    catalogue: () => Object.fromEntries([...store].map(([id, c]) => [id, [...c.keys()]])),
    range: () => ({ from: times[0] - QUARTER, to: times.at(-1), stepMin: 15 }),
  }
}

/** Total of a 15-minute sum channel. */
export const total = (samples) => samples.reduce((s, x) => s + x.v, 0)
export const average = (samples) => (samples.length ? total(samples) / samples.length : 0)
export const peak = (samples) => samples.reduce((b, x) => (!b || x.v > b.v ? x : b), null)

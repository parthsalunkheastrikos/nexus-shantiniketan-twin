// Camera health and the video-analytics event log. No real video is analysed: events come from the
// simulated state (crowding) or from a low random background rate (loitering, door held open).
import { dist } from '../lib/geo.mjs'
import { stream } from '../lib/rng.mjs'
import { DAY, HOUR, isOpen } from '../lib/time.mjs'

export const EVENT_TYPES = ['crowding', 'loitering', 'unattended-object', 'intrusion', 'slip-fall', 'door-held', 'camera-offline', 'camera-tampered', 'camera-restored', 'queue-spill']
const KEEP = 8 * DAY

/** @typedef {{ id: string, type: string, at: number, cameraId: string, nvr: string, level: string, zone: string, confidence: number, note: string, incidentId?: string }} VisionEvent */

export function createVision(site, assets, people, seed, rules) {
  const rng = stream(seed, 'vision')
  const cameras = assets.filter((a) => a.type === 'camera')
  const byId = new Map(cameras.map((c) => [c.id, c]))
  /** Only cameras that are not healthy: id -> { health, since, until } */
  const faults = new Map()
  /** @type {VisionEvent[]} */
  const events = []
  const crowded = new Set()
  /** Zones a running crowding incident reports itself. */
  const quiet = new Set()
  let serial = 0

  const log = (t, type, cameraId, note, confidence = 1, incidentId) => {
    const c = byId.get(cameraId)
    const e = { id: `EV-${String(++serial).padStart(5, '0')}`, type, at: t, cameraId, nvr: c.meta.nvr, level: c.level, zone: c.zone, confidence, note, ...(incidentId && { incidentId }) }
    events.push(e)
    return e
  }

  /** Healthy mall cameras closest to a point, nearest first. */
  const near = (level, at, n = 4) => cameras
    .filter((c) => c.level === level && !c.meta.basement && !faults.has(c.id))
    .map((c) => ({ id: c.id, d: dist(c.at, at) }))
    .sort((a, b) => a.d - b.d).slice(0, n).map((c) => c.id)

  /** Like `near`, but cameras that look towards the point come first, so that an alert shows what it is about. */
  const watching = (level, at, n = 4) => cameras
    .filter((c) => c.level === level && !c.meta.basement && !faults.has(c.id))
    .map((c) => {
      const d = dist(c.at, at), h = ((c.heading ?? 0) * Math.PI) / 180
      const towards = ((at[0] - c.at[0]) * Math.sin(h) + (at[1] - c.at[1]) * Math.cos(h)) / Math.max(0.1, d)
      return { id: c.id, score: d + (towards > 0.75 && d > 3 ? 0 : 60) }
    })
    .sort((a, b) => a.score - b.score).slice(0, n).map((c) => c.id)

  const fail = (t, id, health, until = Infinity, incidentId) => {
    faults.set(id, { health, since: t, until })
    log(t, health === 'tampered' ? 'camera-tampered' : 'camera-offline', id, health === 'tampered' ? 'View blocked or moved' : 'No video signal', 1, incidentId)
  }
  const restore = (t, id) => {
    if (faults.delete(id)) log(t, 'camera-restored', id, 'Video signal back')
  }

  /** When a camera gave no usable picture, from the event log. An open outage lasts until now. @returns {{ from: number, to: number }[]} */
  const outages = (id) => {
    const out = []
    let since = null
    for (const e of events) {
      if (e.cameraId !== id) continue
      if (e.type === 'camera-offline' || e.type === 'camera-tampered') since ??= e.at
      else if (e.type === 'camera-restored' && since !== null) {
        out.push({ from: since, to: e.at })
        since = null
      }
    }
    return since === null ? out : [...out, { from: since, to: Infinity }]
  }

  const chance = (perHour, dt) => rng.next() < (perHour * dt) / 3600

  return {
    cameras, byId, faults, events, quiet, log, near, watching, fail, restore, outages,
    step(t, dt) {
      for (const [id, f] of faults) if (t >= f.until) restore(t, id)
      if (chance(0.07, dt)) {
        const c = rng.pick(cameras)
        if (!faults.has(c.id)) fail(t, c.id, 'offline', t + (0.5 + rng.next() * 5) * HOUR)
      }
      if (isOpen(t) && chance(0.5, dt)) {
        const gate = rng.pick(site.entrances)
        log(t, 'loitering', near(gate.level, gate.at, 1)[0], `Person near ${gate.name.toLowerCase()} for over ${5 + rng.int(8)} minutes`, 0.7 + rng.int(25) / 100)
      }
      if (chance(0.12, dt)) {
        const c = rng.pick(cameras.filter((x) => x.meta.view === 'backOfHouse'))
        log(t, 'door-held', c.id, `Service door open for over ${1 + rng.int(4)} minutes`, 0.75 + rng.int(20) / 100)
      }
      for (const z of site.zones) {
        const s = people.state.zones.get(z.id)
        const load = s.people / s.capacity
        const limit = rules.value('crowd-zone-density') / 100
        if (load > limit && !crowded.has(z.id) && !quiet.has(z.id)) {
          crowded.add(z.id)
          log(t, 'crowding', near(z.level, z.centre, 1)[0], `${Math.round(s.people)} people in ${z.name}, ${Math.round(load * 100)}% of the comfort limit`, 0.92)
        } else if (load < limit - 0.13) crowded.delete(z.id)
      }
      while (events.length && events[0].at < t - KEEP) events.shift()
    },
  }
}

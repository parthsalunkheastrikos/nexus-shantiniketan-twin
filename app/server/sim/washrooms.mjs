// Washroom use, odour and consumables, with use-based cleaning.
//
// ASSUMPTIONS: 22 visits an hour per 100 people on the floor, cleaning after 180 uses or 2.5 hours,
// odour index 0-100 (alert at 60) that builds with use and clears with ventilation.
import { clamp, smoothNoise, stream } from '../lib/rng.mjs'
import { dayStart, isOpen, MIN } from '../lib/time.mjs'

const CLEANING_MIN = 9

export function createWashrooms(assets, people, site, seed, rules) {
  const rng = stream(seed, 'washrooms')
  const list = assets.filter((a) => a.type === 'washroom')
  // Visitors use the public rooms; a staff room sees about 3% of the floor's visits.
  const share = (a) => (a.meta.staff ? 0.03 : 1 / list.filter((b) => b.level === a.level && !b.meta.staff).length)
  const rooms = new Map(list.map((a) => [a.id, {
    id: a.id, level: a.level, share: share(a),
    usesToday: 0, uses: 0, usesSinceClean: 0, odour: 8, soapPct: 100, tissuePct: 100, cleanedAt: 0, cleaningUntil: 0,
    noise: smoothNoise(rng, 0.15, 1500),
    /** set by scenarios */ missed: false, fanFailed: false, surge: 1,
  }]))
  let day = 0

  const clean = (w, t) => {
    w.cleaningUntil = t + CLEANING_MIN * MIN
    w.cleanedAt = t
    w.usesSinceClean = 0
    if (w.soapPct < 50) w.soapPct = 100
    if (w.tissuePct < 50) w.tissuePct = 100
  }

  return {
    rooms,
    clean,
    step(t, dt) {
      if (dayStart(t) !== day) {
        day = dayStart(t)
        for (const w of rooms.values()) w.usesToday = 0
      }
      for (const w of rooms.values()) {
        const onFloor = site.zones.reduce((s, z) => s + (z.level === w.level ? people.state.zones.get(z.id).people : 0), 0)
        const uses = (onFloor * 0.22 * w.share * w.surge * (1 + w.noise.step(dt)) * dt) / 3600
        w.usesToday += uses
        w.uses += uses
        w.usesSinceClean += uses
        w.soapPct = clamp(w.soapPct - uses * 0.09, 0, 100)
        w.tissuePct = clamp(w.tissuePct - uses * 0.13, 0, 100)
        const clearing = t < w.cleaningUntil ? 400 : w.fanFailed ? 14000 : 7000
        w.odour = clamp(w.odour + uses * (w.fanFailed ? 0.34 : 0.2) - ((w.odour - 5) * dt) / clearing, 0, 100)
        const due = w.usesSinceClean >= rules.value('washroom-visits') || (isOpen(t) && t - w.cleanedAt > 150 * MIN)
        if (due && !w.missed && t >= w.cleaningUntil) clean(w, t)
      }
    },
  }
}

/** @param {{ value: (id: string) => number }} rules @returns {'cleaning'|'attention'|'due'|'ok'} */
export function washroomStatus(w, t, rules) {
  if (t < w.cleaningUntil) return 'cleaning'
  if (w.odour >= rules.value('washroom-odour') || w.soapPct < 15 || w.tissuePct < 15) return 'attention'
  return w.usesSinceClean >= rules.value('washroom-visits') * 0.85 ? 'due' : 'ok'
}

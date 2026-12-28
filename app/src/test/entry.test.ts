import { describe, expect, it } from 'vitest'
import { along, DRIVE, KERB, lane, LANE_CARS, TO_DECKS } from '../data/site'
import { dist } from '../lib/geo'

describe('car park entry', () => {
  const lanes = [lane(DRIVE, 1.55), lane(DRIVE, -1.55)], gap = (len: number) => Math.min(6.6, (len - 8) / (LANE_CARS / 2))
  const cars = lanes.flatMap((t, k) => Array.from({ length: LANE_CARS / 2 }, (_, i) => ({ k, ...along(t, t.len - 2.4 - i * gap(t.len) - k * 1.1) })))
  it('holds 24 cars between the barrier and the road without touching', () => {
    for (const t of lanes) expect(gap(t.len)).toBeGreaterThan(5)
    cars.forEach((a, i) => cars.slice(i + 1).forEach((b) => expect(dist(a.at, b.at)).toBeGreaterThan(a.k === b.k ? 4.6 : 2.4)))
  })
  it('turns without jumps', () => { for (const t of [...lanes, KERB, TO_DECKS]) for (let s = 1; s < t.len; s++) { const a = along(t, s - 1).dir, b = along(t, s).dir; expect(a[0] * b[0] + a[1] * b[1]).toBeGreaterThan(0.75) } })
  it('sends redirected cars nowhere near the queue', () => { for (let s = 0; s < TO_DECKS.len; s += 2) { const p = along(TO_DECKS, s).at; for (const c of cars) expect(dist(p, c.at)).toBeGreaterThan(4) } })
})

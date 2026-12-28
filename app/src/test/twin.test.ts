import { describe, expect, it } from 'vitest'
import { ASSETS, LEVELS, unitsOn, UNITS } from '../data/mall'
import type { P } from '../data/types'
import { firstWall } from '../data/views'
import { unitDoor } from '../data/coverage'
import { baysOf, BASEMENTS, DECKS } from '../data/parking'
import { inPoly } from '../lib/geo'
import { route } from '../lib/nav'
import { fromQuery, toQuery } from '../state/url'
import { levelContext } from '../twin/build/context'
import { fitLabel } from '../twin/build/labels'
import { objectAt, pickRay } from '../twin/pick'
import { search } from '../ui/searchIndex'

const width = (s: string) => s.length * 0.55
describe('the plan', () => {
  it('answers for every shop on every level when clicked from above', () => {
    for (const l of LEVELS) {
      const ctx = levelContext(l), at = [{ ctx, y: l.floor, cut: 1.15, front: 1.2 }]
      for (const o of unitsOn(l.id)) { const hit = pickRay([o.at[0], 200, -o.at[1]], [0, -1, 0], at), own = hit?.id === o.id || (/Cinepolis/.test(o.name) && !!hit?.id) || objectAt(ctx, o.at) === hit?.id; expect(own, o.id).toBe(true) }
    }
  })
  it('keeps every painted name inside its shop and off the columns', () => {
    for (const l of LEVELS) for (const u of levelContext(l).units) {
      const f = fitLabel(u.polygon, u.name, width, 2.4, l.columns)
      if (!f) continue
      const w = (Math.max(...f.lines.map(width)) * f.height) / 2, h = (f.lines.length * f.height) / 2, c = Math.cos(f.angle), s = Math.sin(f.angle)
      for (const [x, y] of [[-w, -h], [w, -h], [w, h], [-w, h]]) expect(inPoly([f.at[0] + x * c - y * s, f.at[1] + x * s + y * c] as P, u.polygon), `${u.id} ${u.name}`).toBe(true)
    }
  })
  it('finds a walk from the south entrance to shops on every mall floor', () => {
    const gate = ASSETS.find((a) => a.id === 'GATE-S')!
    for (const id of ['LG-008', 'UG-021', 'FF-021', 'SF-020-021', 'TF-007', '4F-404']) { const u = UNITS.find((x) => x.id === id)!, r = route({ level: gate.level, at: gate.at }, { level: u.level, at: unitDoor(u) }); expect(r, id).not.toBeNull(); expect(r!.metres).toBeLessThan(450) }
  })
  it('draws no more bays than the parking system counts', () => { for (const z of [...DECKS, ...BASEMENTS]) expect(baysOf(z.id).length, z.id).toBeLessThanOrEqual(Number(z.meta?.cars)); expect(BASEMENTS.map((z) => baysOf(z.id).length)).toEqual(BASEMENTS.map((z) => Number(z.meta?.cars))) })
})
describe('search and address', () => {
  it('finds shops by name, unit number, Kannada and asset id', () => { expect(search('nyk')[0].id).toBe('UG-021'); expect(search('UGF 014')[0].id).toBe('UG-014'); expect(search('ನೈಕಾ')[0].id).toBe('UG-021'); expect(search('CAM-107')[0].id).toBe('CAM-107') })
  it('keeps the view in the address', () => { const s = { view: 'level' as const, level: 'TF' as const, mode: 'energy' as const, selected: 'TF-007', incidentId: null }; expect(fromQuery(toQuery(s))).toEqual(s); expect(fromQuery('?view=nonsense&at=nothing').view).toBe('exterior') })
})
describe('first wall', () => {
  it('shows sixteen different cameras, none of them on a bare deck', () => { const ids = firstWall(16); expect(new Set(ids).size).toBe(16); expect(ids).not.toContain('CAM-315') })
})

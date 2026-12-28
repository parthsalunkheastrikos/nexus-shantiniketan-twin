import { describe, expect, it } from 'vitest'
import type { P } from '../data/types'
import { Navigator } from '../twin/nav/navigator'
import { bound, eyeOf, fromEye, type Limits, nearOutline, type Pose, zoomAbout } from '../twin/nav/pose'
import { baseFor, tiltFor } from '../twin/nav/tilt'
import { MAX_ZOOM, readWheel } from '../twin/nav/wheel'

const w = (deltaY: number, o: Partial<{ deltaX: number; deltaMode: number; ctrlKey: boolean }> = {}) => readWheel({ deltaX: 0, deltaY, deltaMode: 0, ctrlKey: false, ...o })
const factor = (log: number) => Math.exp(log)
const box: P[] = [[-50, -40], [50, -40], [50, 40], [-50, 40]]
const limits: Limits = { outline: box, margin: 10, minD: 6, maxD: 400, minEl: 0.2, maxEl: 1.56, clear: 4.2 }
const start: Pose = { x: 0, y: 4.5, z: 0, d: 200, az: 0, el: 1 }

describe('wheel', () => {
  it('changes the distance by 12 to 15 % per mouse notch, both ways', () => {
    for (const y of [100, 120]) { expect(factor(w(y).zoom) - 1).toBeGreaterThan(0.12); expect(factor(w(y).zoom) - 1).toBeLessThan(0.165) }
    expect(w(-100).zoom).toBeCloseTo(-w(100).zoom)
  })
  it('treats a line-mode notch like a pixel-mode notch', () => expect(w(3, { deltaMode: 1 }).zoom).toBeCloseTo(w(99).zoom))
  it('needs one or two trackpad swipes from a whole floor to one store', () => {
    const swipe = [2, 6, 14, 26, 38, 46, 48, 44, 38, 32, 26, 22, 18, 14, 11, 9, 7, 5, 4, 3, 2, 1].reduce((s, d) => s + w(-d * 2).zoom, 0)
    const need = Math.log(22 / 210)
    expect(swipe * 2).toBeLessThan(need * 0.95); expect(swipe).toBeGreaterThan(need * 1.2)
  })
  it('clamps a single event so that nothing jumps', () => { expect(w(5000).zoom).toBe(MAX_ZOOM); expect(w(-900, { ctrlKey: true }).zoom).toBe(-MAX_ZOOM) })
  it('zooms by distance on a pinch and never turns', () => { const p = w(-6, { ctrlKey: true, deltaX: 9 }); expect(p.zoom).toBeLessThan(-0.03); expect(p.turn).toBe(0) })
  it('turns only on a clearly sideways swipe', () => { expect(w(4, { deltaX: 30 }).turn).toBeGreaterThan(0); expect(w(20, { deltaX: 22 }).turn).toBe(0) })
})

describe('pose', () => {
  it('goes to eye and back', () => { const p = fromEye(eyeOf(start), [0, 4.5, 0], 4.5); expect(p.d).toBeCloseTo(200); expect(p.el).toBeCloseTo(1); expect(p.x).toBeCloseTo(0) })
  it('puts the target on the floor plane whatever it looked at', () => { const p = fromEye([10, 60, 80], [10, 20, 40], 0); expect(p.y).toBe(0); expect(eyeOf(p)[1]).toBeCloseTo(60); expect(eyeOf(p)[2]).toBeCloseTo(80) })
  it('keeps the point under the pointer in place while zooming', () => {
    const at = { x: 30, z: -12 }, q = zoomAbout(start, 0.5, at), a = eyeOf(start), b = eyeOf(q)
    // eye, before and after, lie on one line through the point
    expect((b[0] - at.x) / (a[0] - at.x)).toBeCloseTo(0.5); expect((b[1] - 4.5) / (a[1] - 4.5)).toBeCloseTo(0.5); expect((b[2] - at.z) / (a[2] - at.z)).toBeCloseTo(0.5)
  })
  it('holds the target within the outline plus the margin', () => { expect(nearOutline([200, 0], box, 10)).toEqual([60, 0]); expect(nearOutline([55, 0], box, 10)).toEqual([55, 0]); expect(nearOutline([0, 0], box, 10)).toEqual([0, 0]) })
  it('keeps the camera above the walls however close it gets', () => {
    for (const d of [1, 5, 8, 20, 90]) for (const el of [0.01, 0.3, 1.2]) { const p = bound({ ...start, d, el }, limits); expect(eyeOf(p)[1] - p.y).toBeGreaterThanOrEqual(4.19); expect(p.d).toBeGreaterThanOrEqual(6) }
  })
})

describe('navigator', () => {
  const make = () => { const n = new Navigator(); n.setLimits(limits); n.flyTo(start, false); return n }
  const run = (n: Navigator, s: number) => { for (let t = 0; t < s; t += 1 / 60) n.step(1 / 60) }
  it('stops exactly where the hand stopped: no drift', () => { const n = make(); n.move(12, 0, true); const x = n.now.x; run(n, 1); expect(n.now.x).toBe(x) })
  it('lets any input cancel a flight', () => { const n = make(); n.flyTo({ ...start, x: 40, d: 30 }, true); run(n, 0.15); let touched = 0; n.onTouch = () => { touched++ }; n.zoom(0.05, null); expect(n.flying).toBe(false); expect(touched).toBe(1); run(n, 2); expect(n.now.x).toBeLessThan(30) })
  it('arrives where a flight was sent, however the user moved before', () => { const n = make(); n.zoom(-1, { x: 20, z: 5 }); n.turn(2, 0.2); run(n, 0.3); n.flyTo(start, true); run(n, 4); for (const k of ['x', 'z', 'd', 'el'] as const) expect(n.now[k]).toBeCloseTo(start[k], 1) })
  it('reports what the far limit refused, for the step to the whole mall', () => { const n = make(); expect(n.zoom(0.1, null)).toBeCloseTo(0); for (let i = 0; i < 20; i++) n.zoom(0.15, null); expect(n.goal.d).toBe(400); expect(n.zoom(0.15, null)).toBeCloseTo(0.15) })
  it('moves right on the screen when asked to, at any turn', () => { const n = make(); n.turn(Math.PI / 2, 0); n.slide(0.1, 0); expect(n.goal.z).toBeLessThan(-10); expect(Math.abs(n.goal.x)).toBeLessThan(0.01) })
})

describe('tilt', () => {
  const deg = 180 / Math.PI
  it('stays a plan view from far away and ends near 20 degrees', () => { expect(tiltFor(180, 1) * deg).toBeCloseTo(57.3, 0); expect(tiltFor(45, 1)).toBeCloseTo(1); expect(tiltFor(7, 1) * deg).toBeCloseTo(20) })
  it('only ever flattens on the way in', () => { for (let d = 60; d > 6; d -= 2) expect(tiltFor(d - 2, 1)).toBeLessThanOrEqual(tiltFor(d, 1) + 1e-9) })
  it('starts from the tilt a flight ended with', () => { const base = baseFor({ d: 28, el: 0.55 }, 1); expect(tiltFor(28, base)).toBeCloseTo(0.61, 0) })
  it('gives way to a tilt set by hand', () => { const n = new Navigator(); n.flyTo(start, false, 1); n.turn(0.2, 0); expect(n.base).toBe(1); n.turn(0, 0.1); expect(n.base).toBeNull() })
})

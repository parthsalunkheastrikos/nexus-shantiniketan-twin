import type { Asset, Level, P } from '../../data/types'
import { idxOf } from '../../data/mall'
import { add, bearingDir, mul } from '../../lib/geo'
import { MeshBuilder, type Style } from './meshBuilder'

/** Simple, correctly scaled bodies for equipment. y values are above the level floor. */
export function buildGear(level: Level, assets: Asset[]) {
  const m = new MeshBuilder(), cones = new MeshBuilder()
  for (const a of assets) {
    const obj = idxOf(a.id), y = a.h - level.floor, d = bearingDir(a.heading ?? 0), p = a.at
    const body = (color: string, more: Partial<Style> = {}): Style => ({ color, obj, rough: 0.55, ...more })
    switch (a.type) {
      case 'camera': {
        if (a.meta?.basement) break
        const tip = add(p, mul(d, 0.36))
        m.box(p, d, 0.12, 0.12, y, y + 0.5, body('#efece8')); m.box(add(p, mul(d, 0.12)), d, 0.62, 0.26, y - 0.2, y + 0.06, body('#fbfaf8'), true); m.box(tip, d, 0.16, 0.2, y - 0.17, y + 0.03, body('#17151a'), true)
        cone(cones, p, a.heading ?? 0, obj)
        break
      }
      case 'ahu': case 'fcu':
        m.box(p, [1, 0], a.type === 'ahu' ? 3 : 1.4, a.type === 'ahu' ? 1.5 : 0.8, y, y + (a.type === 'ahu' ? 1.1 : 0.4), body('#c9d3d8'), true)
        m.box(add(p, [a.type === 'ahu' ? 2 : 0.9, 0]), [1, 0], 1, 0.7, y + 0.15, y + 0.75, body('#9fb2bb'), true)
        for (const e of [-1.2, 1.2]) if (a.type === 'ahu') m.box(add(p, [e, 0]), [1, 0], 0.05, 0.05, 0, y, body('#8b9499'))
        break
      case 'chiller':
        m.box(p, [0, 1], 4.4, 1.7, y + 0.1, y + 0.4, body('#6d747a')); m.box(add(p, [0.35, 0]), [0, 1], 4, 0.8, y + 0.4, y + 1.25, body('#7fa3b8')); m.box(add(p, [-0.4, 0]), [0, 1], 4, 0.8, y + 0.4, y + 1.6, body('#a9c3d1')); m.box(p, [0, 1], 1.3, 1, y + 1.6, y + 2.2, body('#4f6b7a'))
        break
      case 'coolingTower': m.box(p, [1, 0], 3.4, 3.4, y, y + 2.6, body('#d6dcdd')); m.cylinder(p, 1.35, y + 2.6, y + 3.2, body('#8e989c'), 16); break
      case 'pump': m.box(p, [1, 0], 1.5, 0.7, y, y + 0.25, body('#6d747a')); m.box(add(p, [0.3, 0]), [1, 0], 0.8, 0.5, y + 0.25, y + 0.8, body('#3f7f6f')); m.cylinder(add(p, [-0.42, 0]), 0.3, y + 0.25, y + 0.95, body('#8fb5a9'), 10); break
      case 'dg': m.box(p, [1, 0], 5, 1.9, y, y + 2.3, body('#d9a83c')); m.box(add(p, [-1.8, 0]), [1, 0], 0.9, 1.5, y + 2.3, y + 2.6, body('#4a4a4c')); break
      case 'nvr': case 'ups': case 'firePanel':
        m.box(p, [1, 0], 0.7, a.type === 'firePanel' ? 0.25 : 0.8, a.type === 'firePanel' ? 1.1 : 0, a.type === 'firePanel' ? 1.9 : 2, body(a.type === 'firePanel' ? '#a8322c' : '#2b272c')); m.box(add(p, [0, a.type === 'firePanel' ? -0.14 : -0.41]), [1, 0], 0.5, 0.03, 1.4, 1.7, body('#8fd0b0', { glow: 0.7 }))
        break
      case 'meter': case 'lightingCircuit': m.box(p, [1, 0], 0.6, 0.25, 1.1, 1.9, body('#e8e5e0')); m.box(add(p, [0, -0.14]), [1, 0], 0.34, 0.03, 1.5, 1.7, body('#7fc6a8', { glow: 0.7 })); break
      case 'sensor': m.box(p, [1, 0], 0.1, 0.1, 0, 1.7, body('#c7c2bd')); m.box(p, [1, 0], 0.3, 0.3, 1.6, 1.95, body('#fbfaf8')); break
      case 'waterTank': case 'stp': m.cylinder(p, 1.4, y, y + 2.4, body(a.type === 'stp' ? '#8ba08a' : '#a9c7d1'), 16); break
      case 'securityLane': {
        for (const k of [-0.55, 0.55]) m.box(add(p, [k, 0]), [0, 1], 0.55, 0.14, 0, 2.15, body('#d8d5d1'))
        m.box(p, [1, 0], 1.24, 0.55, 2.15, 2.4, body('#5a5560'), true); m.box(add(p, [0, -0.29]), [1, 0], 0.5, 0.03, 2.2, 2.34, body('#ffffff', { glow: 0.8 }))
        break
      }
      case 'signage': signage(m, a, body); break
      case 'gate': if (a.meta?.kind === 'vehicle') { m.box(p, [1, 0], 1.2, 1.2, 0, 2.3, body('#f2efe9')); m.box(p, [1, 0], 1.6, 1.6, 2.3, 2.45, body('#7a1f7d')) } break
    }
  }
  return { gear: m, cones }
}
function signage(m: MeshBuilder, a: Asset, body: (c: string, s?: Partial<Style>) => Style) {
  const drivers = a.meta?.audience === 'drivers', w = drivers ? 3.4 : 1.1, top = drivers ? 4 : 2.1, low = drivers ? 2.7 : 0.55
  for (const k of drivers ? [-1.4, 1.4] : [0]) m.box(add(a.at, [k, 0]), [1, 0], 0.14, 0.14, 0, top, body('#4a454d'))
  m.box(a.at, [1, 0], w, 0.18, low, top, body('#1d1a1f'), true)
  for (const k of [-1, 1]) m.box(add(a.at, [0, k * 0.1]), [1, 0], w - 0.12, 0.02, low + 0.06, top - 0.06, body('#8d6ea0', { glow: 0.8 }))
}
/** View wedge on the floor: direction and rough reach of a camera. */
function cone(m: MeshBuilder, p: P, heading: number, obj: number) {
  const reach = 11, half = 36, n = 8
  for (let i = 0; i < n; i++) {
    const a = heading - half + (i / n) * half * 2, b = heading - half + ((i + 1) / n) * half * 2
    const q = add(p, mul(bearingDir(a), reach)), r = add(p, mul(bearingDir(b), reach)), s = { color: '#8d2f90', obj, glow: 0.7 }
    m.quad([q[0], 0.16, -q[1]], [p[0], 0.16, -p[1]], [p[0], 0.16, -p[1]], [r[0], 0.16, -r[1]], s, [1, 0, 0, 1], undefined, [[1, 0], [0, 0], [0, 0], [1, 0]])
  }
}

import type { BufferGeometry } from 'three'
import { LEVELS, levelById } from '../../data/mall'
import type { P } from '../../data/types'
import { add, dist, distToEdge, edges, hash, inPoly, left, lerp, mul, sub, unit } from '../../lib/geo'
import { SignAtlas } from '../materials/atlas'
import { RAMP } from './context'
import { MeshBuilder, type Style } from './meshBuilder'
import { C } from './palette'

/** Facade and site as massing, standing in until exterior.glb and site.glb exist. Bands and colours: visual-spec 2 and 3. */
const PANEL = { blue: '#95a0aa', taupe: '#777175', louvre: '#20272a', wrap: '#5a0a5c', leaf: '#e4572e', fin: '#b4babd', canopy: '#33363a' }
export const EXTERIOR_WORDS = { latin: ['nexus', 'SHANTINIKETAN', 'nexus SHANTINIKETAN', 'Welcome'], kannada: ['ನೆಕ್ಸಸ್ ಶಾಂತಿನಿಕೇತನ'] }
export const GROUND = { north: -5.45, south: -2.9 }
/** Line of the south facade: n as a function of e. */
const southFace = (e: number) => -36.1 - (e + 26.5) * 0.217

export interface ExteriorGeometry { shell: BufferGeometry; glass: BufferGeometry; signs: BufferGeometry; site: BufferGeometry; trees: P[] }

export function buildExterior(atlas: SignAtlas): ExteriorGeometry {
  const m = new MeshBuilder(), glass = new MeshBuilder(), signs = new MeshBuilder()
  const base = levelById.get('UG')!.outline
  const deck = (p: P) => p[0] < -44.6 && p[1] > -1.5, drum = (p: P) => dist(p, RAMP.centre) < RAMP.outer + 0.8
  for (const [a, b] of edges(base)) {
    const mid = lerp(a, b, 0.5), out = mul(left(unit(sub(b, a))), -1)
    if (dist(a, b) < 0.5 || drum(mid)) continue
    if (deck(mid) && Math.abs(out[0]) + Math.abs(out[1]) > 0 && mid[0] < -52) carparkFace(a, b, out, m)
    else if (!deck(mid) || mid[1] > 47) facade(a, b, out, m, glass, signs, atlas)
  }
  rampDrum(m)
  southEntrance(m, glass, signs, atlas)
  for (const [c, dir, w] of [[[61.5, 0], [0, 1], 7], [[0, 52], [1, 0], 16]] as [P, P, number][]) {
    const y = c[1] > 40 ? -5.4 : 0
    m.box(c, dir, w, 8.5, y + 3.9, y + 4.2, { color: PANEL.canopy, rough: 0.5 }, true)
    for (const k of [-1, 1]) m.box(add(c, add(mul(dir, (k * w) / 2.3), mul(left(dir), dir[0] ? 3.4 : -3.4))), dir, 0.3, 0.3, y, y + 3.9, { color: PANEL.canopy })
  }
  skylight(m)
  roofPlant(m)
  const site = new MeshBuilder()
  const trees = buildSite(site, base)
  return { shell: m.build(), glass: glass.build(), signs: signs.build(true), site: site.build(), trees }
}

/** One wall, floor by floor: long panels that shift sideways between bands, louvre strips in the gaps, purple wraps on two bands. */
function facade(a: P, b: P, out: P, m: MeshBuilder, glass: MeshBuilder, signs: MeshBuilder, atlas: SignAtlas) {
  const len = dist(a, b), d = unit(sub(b, a)), north = out[1] > 0.7, south = out[1] < -0.5 && len > 12
  for (const level of LEVELS) {
    if (level.id === 'RF') continue
    if (level.id === 'LG' && !north) { m.face(a, b, level.floor - 0.1, 0, { color: '#8a858a' }); continue }
    const y0 = level.floor, y1 = level.floor + level.height + (level.id === '4F' ? 1.3 : 0)
    const ground = level.id === (north ? 'LG' : 'UG')
    m.face(add(a, mul(out, 0.02)), add(b, mul(out, 0.02)), y0, y1, { color: '#4a464b' })
    if (ground) { baseGlazing(a, b, out, y0, y1, m, glass); continue }
    let x = 0, i = 0
    while (x < len - 0.05) {
      const r = hash(a[0] + x, level.floor, i), w = Math.min(len - x, len < 9 ? len : 6 + r * 11)
      const p = add(a, mul(d, x + 0.06)), q = add(a, mul(d, x + w - 0.06)), depth = 0.3 + 0.32 * hash(x, level.floor)
      const top = level.id === '4F', wrapBand = top || level.id === (north ? 'UG' : 'FF')
      const kind = wrapBand ? (r < 0.66 ? 'wrap' : r < 0.8 ? 'louvre' : 'blue') : r < 0.2 ? 'louvre' : r < 0.62 ? 'blue' : 'taupe'
      if (kind === 'louvre') for (let k = 0; k < (w - 0.3) / 0.55; k++) m.box(add(p, add(mul(d, 0.3 + k * 0.55), mul(out, 0.18))), d, 0.12, 0.3, y0 + 0.05, y1 - 0.05, { color: PANEL.louvre, rough: 0.6 })
      else {
        const s: Style = { color: PANEL[kind], rough: kind === 'wrap' ? 0.55 : 0.8, glow: kind === 'wrap' ? 0.35 : 0 }
        m.bar(add(p, mul(out, depth / 2)), add(q, mul(out, depth / 2)), depth, y0 + 0.08, y1 - 0.08, s, { bottom: true })
        if (kind === 'wrap') leaves(p, d, out, w, depth, y0, y1, m)
        if (kind === 'wrap' && w > 9 && (top || r > 0.4)) logo(add(lerp(p, q, 0.5), mul(out, depth + 0.05)), d, (y0 + y1) / 2, Math.min(w * 0.72, 13), signs, atlas, r > 0.55)
      }
      x += w; i++
    }
    // brand discs, neutral on purpose: no third-party logos
    if (level.id === 'SF' && (south || out[0] > 0.8)) for (let k = 4; k < len - 4; k += 3.4) {
      const c = add(add(a, mul(d, k)), mul(out, 0.72))
      disc(c, out, (y0 + y1) / 2, 0.95, m)
    }
  }
  m.bar(add(a, mul(out, 0.2)), add(b, mul(out, 0.2)), 0.7, 25.85, 26.1, { color: C.white })
}
function leaves(p: P, d: P, out: P, w: number, depth: number, y0: number, y1: number, m: MeshBuilder) {
  for (let k = 0; k < w / 4; k++) {
    const r = hash(p[0] + k, y0), c = add(add(p, mul(d, 1 + r * (w - 2))), mul(out, depth + 0.03)), y = y0 + 0.8 + hash(k, p[1]) * (y1 - y0 - 1.6), s = 0.35 + r * 0.5
    const v = (x: number, z: number): [number, number, number] => [c[0] + d[0] * x, y + z, -(c[1] + d[1] * x)]
    m.quad(v(0, -s), v(s * 0.6, 0), v(0, s), v(-s * 0.6, 0), { color: r > 0.5 ? '#e4572e' : '#d9356b', glow: 0.3 })
  }
}
function logo(c: P, d: P, y: number, w: number, m: MeshBuilder, atlas: SignAtlas, kannada: boolean) {
  const g = atlas.get(kannada ? EXTERIOR_WORDS.kannada[0] : 'nexus')
  if (!g) return
  const line = (text: NonNullable<typeof g>, width: number, yy: number) => {
    const h = width / text.aspect, a = add(c, mul(d, -width / 2)), b = add(c, mul(d, width / 2))
    m.quad([a[0], yy - h / 2, -a[1]], [b[0], yy - h / 2, -b[1]], [b[0], yy + h / 2, -b[1]], [a[0], yy + h / 2, -a[1]], { color: '#ffffff', glow: 0.9 }, text.uv)
  }
  if (kannada) { line(g, w, y); return }
  line(g, w * 0.7, y + 0.55)
  const sub2 = atlas.get('SHANTINIKETAN')
  if (sub2) line(sub2, w * 0.7, y - 1.1)
}
function disc(c: P, out: P, y: number, r: number, m: MeshBuilder) {
  const d = left(out), n = 18, at = (i: number): [number, number, number] => { const t = (i / n) * Math.PI * 2; return [c[0] - d[0] * Math.cos(t) * r, y + Math.sin(t) * r, -(c[1] - d[1] * Math.cos(t) * r)] }
  for (let i = 0; i < n; i += 2) m.quad([c[0], y, -c[1]], at(i), at(i + 1), at(i + 2), { color: '#f3f1ee', glow: 0.25 })
}
function baseGlazing(a: P, b: P, out: P, y0: number, y1: number, m: MeshBuilder, glass: MeshBuilder) {
  const len = dist(a, b), n = Math.max(1, Math.round(len / 4.2)), o = mul(out, 0.35)
  m.bar(add(a, o), add(b, o), 0.5, y1 - 1.1, y1 - 0.1, { color: PANEL.taupe })
  for (let i = 0; i <= n; i++) m.box(add(lerp(a, b, i / n), o), unit(sub(b, a)), 0.5, 0.5, y0, y1 - 1.1, { color: '#3b383c' })
  m.face(add(a, mul(out, 0.1)), add(b, mul(out, 0.1)), y0 + 0.2, y1 - 1.1, { color: '#e9c48f', glow: 0.45, rough: 0.5 })
  glass.face(add(a, mul(out, 0.3)), add(b, mul(out, 0.3)), y0, y1 - 1.1, { color: '#8fa6b0', rough: 0.1 })
}
function carparkFace(a: P, b: P, out: P, m: MeshBuilder) {
  const len = dist(a, b), d = unit(sub(b, a))
  for (const l of LEVELS) if (l.id !== 'RF') {
    m.bar(add(a, mul(out, 0.1)), add(b, mul(out, 0.1)), 0.3, l.floor - 0.5, l.floor + 0.95, { color: '#dcdedd' })
    m.face(add(a, mul(out, -0.6)), add(b, mul(out, -0.6)), l.floor + 0.95, l.floor + Math.min(l.height, 4.5) - 0.5, { color: '#3a383c' })
  }
  for (let x = 0.4; x < len; x += 0.85) m.box(add(add(a, mul(d, x)), mul(out, 0.5)), d, 0.1, 0.42, -5.4, 23.2, { color: PANEL.fin })
}
function rampDrum(m: MeshBuilder) {
  const c = RAMP.centre, r = RAMP.outer + 0.5
  for (let i = 0; i < 76; i++) {
    const t = (i / 76) * Math.PI * 2, o: P = [Math.cos(t), Math.sin(t)]
    if (o[0] > 0.45 && o[1] > -0.2) continue // open side towards the decks
    m.box(add(c, mul(o, r)), left(o), 0.12, 0.45, GROUND.north + 0.4, 23.4, { color: PANEL.fin })
  }
  for (const l of LEVELS) if (l.id !== 'RF') m.cylinder(c, r - 0.35, l.floor - 0.35, l.floor + 0.5, { color: '#e4e5e4' }, 40)
  m.cylinder(c, r - 0.1, 23.2, 23.9, { color: '#d5d7d6' }, 40)
}

function southEntrance(m: MeshBuilder, glass: MeshBuilder, signs: MeshBuilder, atlas: SignAtlas) {
  const d = unit([1, -0.217]), out: P = [d[1], -d[0]], mid: P = [0, southFace(0) + 0.6]
  // portal, two storeys of clear glass with a warm lobby behind
  const a = add(mid, mul(d, -8.6)), b = add(mid, mul(d, 8.6))
  m.face(add(a, mul(out, 0.75)), add(b, mul(out, 0.75)), 0, 8.4, { color: '#f3cf97', glow: 0.55 })
  glass.face(add(a, mul(out, 1.1)), add(b, mul(out, 1.1)), 0, 8.4, { color: '#9fb4bc', rough: 0.08 })
  for (let i = 0; i <= 8; i++) m.box(add(lerp(a, b, i / 8), mul(out, 1.1)), d, 0.12, 0.2, 0, 8.4, { color: PANEL.canopy })
  m.bar(add(a, mul(out, 0.9)), add(b, mul(out, 0.9)), 0.5, 13.6, 17.2, { color: '#8d1a20', glow: 0.12 })
  // canopy on thirteen deep fins, light lines under nine of them
  m.box(add(mid, mul(out, 4.7)), d, 18, 7.4, 8.9, 9.05, { color: '#aab4b8', rough: 0.2 })
  for (let i = 0; i < 13; i++) {
    const p = add(mid, mul(d, -8.7 + i * 1.45))
    m.bar(add(p, mul(out, 0.9)), add(p, mul(out, 8.6)), 0.16, 8.2, 8.9, { color: PANEL.canopy, rough: 0.45 }, { bottom: true })
    if (i > 1 && i < 11) m.bar(add(p, mul(out, 1.2)), add(p, mul(out, 8.3)), 0.07, 8.13, 8.2, { color: '#ffffff', glow: 1 }, { bottom: true })
  }
  const word = atlas.get('nexus SHANTINIKETAN')
  if (word) {
    const w = 9, h = w / word.aspect, c = add(mid, mul(out, 8.75)), p = add(c, mul(d, -w / 2)), q = add(c, mul(d, w / 2))
    signs.quad([p[0], 8.55 - h / 2, -p[1]], [q[0], 8.55 - h / 2, -q[1]], [q[0], 8.55 + h / 2, -q[1]], [p[0], 8.55 + h / 2, -p[1]], { color: '#ffffff', glow: 1 }, word.uv)
  }
  // granite stair in two flights with a landing, planted side walls
  const steps = 18, rise = -GROUND.south / steps
  for (let i = 0; i < steps; i++) {
    const o0 = 11 + i * 0.42 + (i >= 9 ? 2.2 : 0), tread = i === 8 ? 2.62 : 0.42
    m.box(add(mid, mul(out, o0 + tread / 2)), d, 30, tread, GROUND.south - 0.2, -(i + 1) * rise + rise, { color: i % 2 ? '#8b8781' : '#99968f' })
  }
  for (const k of [-1, 1]) {
    m.bar(add(mid, add(mul(d, k * 15.6), mul(out, 10.5))), add(mid, add(mul(d, k * 15.6), mul(out, 21))), 1.1, GROUND.south, 0.35, { color: '#e6e3de' })
    for (let i = 0; i < 9; i++) m.cylinder(add(mid, add(mul(d, k * 15.6), mul(out, 11 + i * 1.15))), 0.62, 0.3, 1.25, { color: i % 2 ? '#4f7238' : '#64864a' }, 7, 0.3)
  }
}

/** Long low roof light over the atrium: shallow pitch, dark lattice trusses, thin glazing bars (visual-spec 5). */
function skylight(m: MeshBuilder) {
  const x0 = -8.6, x1 = 8.4, y0 = -23.6, y1 = 26, eave = 26.2, ridge = 27.1
  for (const [p, q] of edges([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])) m.bar(p, q, 0.5, 24.4, eave, { color: '#cfc7ba' })
  const steel: Style = { color: '#3b3a3d', rough: 0.5 }
  for (let y = y0 + 1.35; y < y1; y += 2.7) {
    m.bar([x0, y], [0, y], 0.14, eave - 0.55, eave - 0.42, steel, { bottom: true }); m.bar([0, y], [x1, y], 0.14, eave - 0.55, eave - 0.42, steel, { bottom: true })
    m.bar([x0, y], [x1, y], 0.12, eave + 0.05, eave + 0.18, steel, { bottom: true })
    for (let x = x0 + 0.7; x < x1; x += 1.4) m.box([x, y], [1, 0], 0.07, 0.07, eave - 0.5, eave + 0.1, steel)
  }
  m.bar([0, y0], [0, y1], 0.4, ridge - 0.12, ridge + 0.08, steel, { bottom: true })
  for (const [xa, xb] of [[x0, 0], [0, x1]]) {
    const ya = xa === 0 ? ridge : eave, yb = xb === 0 ? ridge : eave
    m.quad([xa, ya - 0.05, -y0], [xb, yb - 0.05, -y0], [xb, yb - 0.05, -y1], [xa, ya - 0.05, -y1], { color: '#dfe5e6', rough: 0.35, glow: 0.12 })
    for (let k = 1; k < 8; k++) {
      const x = xa + ((xb - xa) * k) / 8, y = ya + ((yb - ya) * k) / 8
      m.bar([x, y0], [x, y1], 0.05, y - 0.03, y + 0.05, steel, { bottom: true })
    }
  }
}

/** Blue ducts, tanks and stair heads: the roof people see from the towers next door. */
function roofPlant(m: MeshBuilder) {
  const y = 24.6, duct: Style = { color: '#2f7fb5', rough: 0.5 }
  for (const [a, b] of [[[14, 30], [40, 30]], [[40, 30], [40, 8]], [[14, -8], [34, -8]], [[34, -8], [34, -26]], [[-34, 22], [-14, 22]]] as [P, P][]) m.bar(a, b, 0.9, y + 0.5, y + 1.3, duct, { bottom: true })
  for (const [e, n, w, d, h] of [[22, 20, 6, 3, 2.2], [30, 20, 6, 3, 2.2], [22, -18, 6, 3, 2.2], [44, -2, 5, 5, 2.6], [46, 38, 6, 6, 4], [20, 38, 5, 3, 2], [-24, 34, 6, 3, 2]]) m.box([e, n], [1, 0], w, d, y, y + h, { color: '#e3e1dd', top: '#c9ccce' })
  for (const [e, n] of [[-36, 34], [-32, 34], [44, -36], [40, -36]] as P[]) m.cylinder([e, n], 1.5, y + 0.4, y + 3, { color: '#e9eaea' }, 14)
}

/** Ground, roads, neighbours and tree positions. North is a storey lower than the south plaza. */
function buildSite(m: MeshBuilder, building: P[]): P[] {
  const s = 230, road = -78
  const grass: Style = { color: '#a4ab8b' }, paving: Style = { color: '#cbc6be' }, tar: Style = { color: '#76757a' }, line: Style = { color: '#e9e6df' }
  // Both planes run on under the building: nothing below the shell is visible from outside.
  const south: P[] = [[-s, -s], [s, -s], [s, southFace(56.8)], [56.8, southFace(56.8)], [40, southFace(40) + 6], [-26.5, southFace(-26.5) + 6], [-60, -24], [-70, -21], [-s, -21]]
  m.poly(south, [], GROUND.south, grass)
  m.poly([[-s, -90], [s, -90], [s, s], [-s, s]], [], GROUND.north, grass)
  m.bar([-70, -21], [-s, -21], 0.5, GROUND.north, GROUND.south + 0.4, paving); m.bar([48, southFace(48)], [s, southFace(56.8)], 0.5, GROUND.north, GROUND.south + 0.4, paving)
  m.poly(building, [], 24.35, { color: '#e3e0da' }) // closes the roof where the top floor steps back
  // terraces at the east entrance, level with the upper ground floor
  m.prism([[56.6, -17], [69, -17], [69, 14], [56.6, 14]], GROUND.north, -0.02, paving)
  // south podium in front of the entrance and the shopfronts
  m.prism([[-40, -34.5], [-26.5, southFace(-26.5)], [56.8, southFace(56.8)], [56.8, southFace(56.8) - 11.5], [-40, southFace(-40) - 11]], GROUND.south - 0.3, -0.02, paving)
  const strip = (a: P, b: P, w: number, y: number, st: Style) => m.bar(a, b, w, y - 0.2, y, st)
  // ITPL Main Road with a planted median, drop-off lane and the ring road
  for (const k of [-7.2, 7.2]) strip([-s, road + 40 + k], [s, road - 60 + k], 11, GROUND.south + 0.06, tar)
  strip([-s, road + 40], [s, road - 60], 3, GROUND.south + 0.24, { color: '#7f9a5b' })
  for (let i = -44; i < 44; i++) for (const k of [-7.2, 7.2]) { const c = lerp([-s, road + 40 + k], [s, road - 60 + k], (i + 44.5) / 88); m.box(c, unit([2 * s, -100]), 2.4, 0.14, GROUND.south, GROUND.south + 0.09, line) }
  strip([-95, 58], [66, 58], 7, GROUND.north + 0.06, tar); strip([72, 60], [72, southFace(56.8) + 1], 7, GROUND.north + 0.06, tar)
  strip([-93, 60], [-104, -20], 7, GROUND.north + 0.06, tar)
  // muted neighbours: Tower C, the hotel and offices, for orientation only
  const blocks: [number, number, number, number, number, string][] = [[112, 12, 34, 22, 62, '#c9c4bd'], [118, -48, 26, 40, 44, '#cfcac3'], [30, 104, 60, 22, 30, '#d4cfc8'], [-60, 108, 40, 26, 40, '#cbc6c0'], [-150, 60, 36, 50, 34, '#d2cdc6'], [128, 80, 40, 34, 26, '#d4cfc8']]
  for (const [e, n, w, d, h, color] of blocks) {
    const y = n < -48 ? GROUND.south : GROUND.north
    m.box([e, n], [1, 0], w, d, y, y + h, { color, foot: 0.12 })
    for (let k = 1; k < h / 4; k++) m.box([e, n], [1, 0], w + 0.2, d + 0.2, y + k * 4 - 1.7, y + k * 4, { color: '#a9adb1' })
  }
  const trees: P[] = []
  const inBlock = (p: P) => blocks.some(([e, n, w, d]) => Math.abs(p[0] - e) < w / 2 + 4 && Math.abs(p[1] - n) < d / 2 + 4)
  const roadAt = (p: P) => road + 40 - ((p[0] + s) / (2 * s)) * 100
  for (let e = -200; e < 200; e += 8.5) for (let n = -175; n < 175; n += 8.5) {
    const r = hash(e, n), p: P = [e + (r - 0.5) * 7, n + (hash(n, e) - 0.5) * 7]
    if (inPoly(p, building) || distToEdge(p, building) < 9.5 || inBlock(p) || r < 0.24) continue
    if (Math.abs(p[1] - roadAt(p)) < 15.5 || Math.abs(p[1] - 58) < 6 || Math.abs(p[0] - 72) < 6 || (p[0] > -28 && p[0] < 30 && p[1] < -36 && p[1] > -72) || (p[0] < -84 && p[0] > -110 && p[1] < 62 && p[1] > -24 && r < 0.75)) continue
    if (Math.hypot(...p) > 185) continue
    trees.push(p)
  }
  return trees
}
export const groundAt = (p: P) => (p[1] < southFace(p[0]) || (p[1] < -21 && p[0] < -67) ? GROUND.south : GROUND.north)

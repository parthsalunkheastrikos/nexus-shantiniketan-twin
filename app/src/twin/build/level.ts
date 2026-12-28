import { type BufferGeometry, CanvasTexture, LinearFilter, RedFormat } from 'three'
import { NAME_KN } from '../../data/kannada'
import { LEVELS, UNITS } from '../../data/mall'
import { SIGN_NAMES } from '../../data/overrides'
import type { Level, P } from '../../data/types'
import { bbox } from '../../lib/geo'
import type { SignAnchor } from '../detail'
import { SignAtlas } from '../materials/atlas'
import { levelUniforms } from '../materials/materials'
import { type LevelContext, levelContext, objOf } from './context'
import { buildFixtures } from './fixtures'
import { buildCeiling, buildFloor, buildSlab } from './floors'
import { fitLabel, type LabelFit, splitName } from './labels'
import { CUT, MeshBuilder, type V3 } from './meshBuilder'
import { buildShopfronts, type SignSpec } from './shopfronts'
import { buildStairs, buildWalls } from './walls'

export interface LevelGeometry { floor: BufferGeometry; solid: BufferGeometry; glass: BufferGeometry; signs: BufferGeometry; names: BufferGeometry; ceiling: BufferGeometry | null; labels: Map<string, LabelFit> }

export const signName = (id: string, name: string) => SIGN_NAMES[id] ?? name
/** Rooms that carry a name on the floor even though they are not shops. */
const AREA_TEXT: [RegExp, string][] = [
  [/-AUDI-(\d+)$/, 'Audi $1'], [/-WC-(W|E)$|LG-WC$/, 'Washrooms'], [/LG-INCUBE$/, 'Incube'], [/-LIFT-(W|E|NW)$/, 'Lifts'], [/RF-GARDEN$/, 'Garden'],
  [/RF-POOL$/, 'Pool'], [/-DECK$/, 'Car park'], [/TF-SEAT-W$/, 'Raised seating'], [/LG-LOB-N$/, 'North entrance'], [/UG-LOB-S$/, 'South entrance'], [/LG-LOB-WEST$/, 'West entrance'],
]
export function areaText(id: string) {
  for (const [re, text] of AREA_TEXT) { const m = re.exec(id); if (m) return text.replace('$1', m[1] ?? '') }
  return null
}

export function atlasWords() {
  const latin = UNITS.flatMap((u) => { const n = signName(u.id, u.name), two = splitName(n, (s) => s.length); return two ? [n, ...two] : [n] })
  const rooms = LEVELS.flatMap((l) => levelContext(l).areas.map((a) => areaText(a.id)).filter((t) => t !== null)).flatMap((t) => [t, ...(splitName(t, (s) => s.length) ?? [])])
  return { latin: [...latin, ...rooms], kannada: Object.values(NAME_KN) }
}

export function buildLevel(level: Level, atlas: SignAtlas): LevelGeometry {
  const ctx = levelContext(level), above = LEVELS[LEVELS.indexOf(level) + 1]
  const solid = new MeshBuilder(), glass = new MeshBuilder(), signs = new MeshBuilder(), names = new MeshBuilder()
  const labels = new Map<string, LabelFit>()
  for (const u of ctx.units) {
    const fit = fitLabel(u.polygon, signName(u.id, u.name), (s) => atlas.aspect(s) * SignAtlas.BOX, u.anchor ? 3.6 : 2.4, level.columns, /Cinepolis/.test(u.name) ? ctx.areas.filter((a) => a.kind === 'auditorium').map((a) => a.polygon) : [])
    if (fit) labels.set(u.id, fit)
  }
  buildSlab(ctx, solid)
  buildWalls(ctx, solid, glass)
  buildStairs(ctx, solid, glass)
  const specs = buildShopfronts(ctx, solid, glass)
  buildFixtures(ctx, solid, labels, (s) => atlas.aspect(s) * SignAtlas.BOX)
  for (const s of specs) shopSign(s, signs, atlas)
  for (const u of ctx.units) {
    const fit = labels.get(u.id)
    // Kiosk names would lie under their counters: those get a label on the screen instead (ui/MapLabels).
    if (fit && (!u.kiosk || u.id === 'UG-TOASTINA')) floorText(fit, objOf(u.id), 0.06, '#3a1f3c', names, atlas)
  }
  for (const a of ctx.areas) {
    const text = areaText(a.id), fit = text && fitLabel(a.polygon, text, (s) => atlas.aspect(s) * SignAtlas.BOX, a.kind === 'parking' ? 4 : 1.7, level.columns)
    if (fit) floorText(fit, objOf(a.id), a.id === 'TF-SEAT-W' ? 1.7 : a.id === 'LG-INCUBE' ? -1 : 0.05, a.kind === 'auditorium' ? '#f4e6ec' : '#6f5f70', names, atlas)
  }
  paintContact(ctx)
  const ceiling = buildCeiling(ctx, above && levelContext(above))
  return { floor: buildFloor(ctx).build(), solid: solid.build(), glass: glass.build(), signs: signs.build(true), names: names.build(true), ceiling: ceiling.empty ? null : ceiling.build(), labels }
}

/** Shop signs for the Blender shopfronts, placed on the clean fascias listed in the model manifest. */
export function buildDetailSigns(level: Level, anchors: Record<string, SignAnchor[]>, atlas: SignAtlas) {
  const m = new MeshBuilder()
  for (const [id, list] of Object.entries(anchors)) for (const a of list) {
    const u = UNITS.find((x) => x.id === id), r = (a.heading * Math.PI) / 180, d: P = [Math.cos(r), Math.sin(r)]
    if (!u || id === 'UG-TOASTINA') continue
    shopSign({ obj: objOf(id), unitId: id, at: [a.at[0] + d[1] * 0.03, a.at[1] - d[0] * 0.03], dir: d, y: a.h - level.floor, maxW: a.w, maxH: a.size * (u.kiosk ? 1 : 1.1), color: '#ffffff', kannada: !u.kiosk }, m, atlas, CUT.lower)
  }
  return m.build(true)
}

function shopSign(s: SignSpec, m: MeshBuilder, atlas: SignAtlas, cut: number = s.kannada ? CUT.sink : CUT.keep) {
  const u = UNITS.find((x) => x.id === s.unitId)!
  const name = signName(u.id, u.name), kn = s.kannada ? NAME_KN[u.name] : undefined
  const main = atlas.get(name), second = kn ? atlas.get(kn) : undefined
  if (!main) return
  const share = second ? 0.62 : 1
  let h = s.maxH * share * SignAtlas.BOX
  h = Math.min(h, s.maxW / main.aspect)
  const style = { color: s.color, glow: 1, obj: s.obj, cut }
  const plate = (g: NonNullable<typeof main>, height: number, y: number) => {
    const w = height * g.aspect, a: P = [s.at[0] - (s.dir[0] * w) / 2, s.at[1] - (s.dir[1] * w) / 2], b: P = [a[0] + s.dir[0] * w, a[1] + s.dir[1] * w]
    m.quad([a[0], y - height / 2, -a[1]], [b[0], y - height / 2, -b[1]], [b[0], y + height / 2, -b[1]], [a[0], y + height / 2, -a[1]], style, g.uv)
  }
  if (!second) { plate(main, h, s.y); return }
  const h2 = Math.min(h * 0.56, s.maxW / second.aspect)
  const gap = 0.02, total = h * 0.78 + h2 * 0.8 + gap
  plate(main, h, s.y + total / 2 - (h * 0.78) / 2)
  plate(second, h2, s.y - total / 2 + (h2 * 0.8) / 2)
}

/** Names lie flat on the floor of the model. They belong to the geometry, so walls hide them correctly. */
function floorText(f: LabelFit, obj: number, y: number, color: string, m: MeshBuilder, atlas: SignAtlas) {
  if (y < 0) return
  const u: P = [Math.cos(f.angle), Math.sin(f.angle)], v: P = [-u[1], u[0]]
  f.lines.forEach((line, i) => {
    const g = atlas.get(line)
    if (!g) return
    const h = f.height * SignAtlas.BOX, w = h * g.aspect, off = ((f.lines.length - 1) / 2 - i) * f.height * 1.12
    const c: P = [f.at[0] + v[0] * off, f.at[1] + v[1] * off]
    const at = (x: number, z: number): V3 => { const p = [c[0] + u[0] * x + v[0] * z, c[1] + u[1] * x + v[1] * z]; return [p[0], y, -p[1]] }
    m.quad(at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2), { color, rough: 0.9, obj, glow: 0 }, g.uv)
  })
}

/** Soft contact shade along walls, drawn once per level. Much cheaper than screen-space AO on an integrated GPU. */
function paintContact(ctx: LevelContext) {
  if (typeof document === 'undefined') return
  const b = bbox(ctx.level.outline), pad = 3, k = 7
  const w = Math.ceil((b.w + pad * 2) * k), h = Math.ceil((b.h + pad * 2) * k)
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const c = canvas.getContext('2d')!
  const pt = (p: P): [number, number] => [(p[0] - b.x0 + pad) * k, h - (p[1] - b.y0 + pad) * k]
  c.fillStyle = '#fff'
  c.fillRect(0, 0, w, h)
  const lines = [...ctx.partitions, ...ctx.exterior]
  for (const [width, blur, alpha] of [[1.5, 1.1, 0.42], [0.7, 0.35, 0.4]]) {
    c.filter = `blur(${blur * k}px)`
    c.strokeStyle = `rgba(0,0,0,${alpha})`
    c.lineWidth = width * k
    c.lineCap = 'round'
    c.beginPath()
    for (const [p, q] of lines) { c.moveTo(...pt(p)); c.lineTo(...pt(q)) }
    c.stroke()
    c.fillStyle = `rgba(0,0,0,${alpha})`
    for (const col of ctx.level.columns) { const [x, y] = pt(col); c.fillRect(x - 0.75 * k, y - 0.75 * k, 1.5 * k, 1.5 * k) }
  }
  const t = new CanvasTexture(canvas)
  t.format = RedFormat
  t.minFilter = t.magFilter = LinearFilter
  t.generateMipmaps = false
  const u = levelUniforms(ctx.level.id)
  u.uAo.value = t
  u.uAoRect.value.set(b.x0 - pad, b.y0 - pad, k / w, k / h)
}

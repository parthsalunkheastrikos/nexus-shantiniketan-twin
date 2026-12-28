import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three'
import type { P } from '../../data/types'
import { ccw, left, sub, unit } from '../../lib/geo'

export type V3 = [number, number, number]
/** What the section view does to a vertex: nothing, sink it into the floor (shopfronts), or lower it to the cut (walls). */
export const CUT = { keep: 0, sink: 0.3, lower: 0.6 } as const

export interface Style {
  color: string
  /** colour of upward faces, for the dark cut line of an architectural model */ top?: string
  rough?: number; metal?: number; glow?: number; cut?: number; obj?: number
  /** darkens the foot of vertical faces */ foot?: number
}
const cache = new Map<string, V3>()
function linear(hex: string): V3 {
  let c = cache.get(hex)
  if (!c) { const k = new Color(hex); cache.set(hex, (c = [k.r, k.g, k.b])) }
  return c
}

/** Collects quads and polygons into one indexed geometry. Points are [e, n]; y is metres above the level floor. */
export class MeshBuilder {
  private pos: number[] = []
  private nor: number[] = []
  private col: number[] = []
  private obj: number[] = []
  private surf: number[] = []
  private uvs: number[] = []
  private idx: number[] = []
  get vertices() { return this.pos.length / 3 }
  get empty() { return this.idx.length === 0 }

  private vert(p: V3, n: V3, s: Style, c: V3, uv: [number, number]) {
    this.pos.push(...p); this.nor.push(...n); this.col.push(...c)
    this.obj.push(s.obj ?? 0)
    this.surf.push(s.rough ?? 0.85, s.metal ?? 0, s.glow ?? 0, s.cut ?? 0)
    this.uvs.push(...uv)
    return this.pos.length / 3 - 1
  }
  /** Four corners counter-clockwise seen from the front, in three.js space. */
  quad(a: V3, b: V3, c: V3, d: V3, s: Style, uv: [number, number, number, number] = [0, 0, 1, 1], colors?: [V3, V3, V3, V3], uvs?: [number, number][]) {
    const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v: V3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const l = Math.hypot(...n) || 1
    n[0] /= l; n[1] /= l; n[2] /= l
    const base = linear(n[1] > 0.9 && s.top ? s.top : s.color)
    const [c0, c1, c2, c3] = colors ?? [base, base, base, base]
    const [t0, t1, t2, t3] = uvs ?? ([[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]] as [number, number][])
    const i = this.vert(a, n, s, c0, t0)
    this.vert(b, n, s, c1, t1); this.vert(c, n, s, c2, t2); this.vert(d, n, s, c3, t3)
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  /** Vertical face from a to b, visible from the right-hand side of a->b. */
  face(a: P, b: P, y0: number, y1: number, s: Style, uv?: [number, number, number, number]) {
    const base = linear(s.color), f = s.foot ? (base.map((v) => v * (1 - s.foot!)) as V3) : base
    this.quad([a[0], y0, -a[1]], [b[0], y0, -b[1]], [b[0], y1, -b[1]], [a[0], y1, -a[1]], s, uv, [f, f, base, base])
  }
  /** Box standing on a centre line from a to b. */
  bar(a: P, b: P, width: number, y0: number, y1: number, s: Style, faces: { top?: boolean; bottom?: boolean; ends?: boolean } = {}) {
    const n = left(unit(sub(b, a))), h = width / 2
    const a1: P = [a[0] - n[0] * h, a[1] - n[1] * h], a2: P = [a[0] + n[0] * h, a[1] + n[1] * h]
    const b1: P = [b[0] - n[0] * h, b[1] - n[1] * h], b2: P = [b[0] + n[0] * h, b[1] + n[1] * h]
    this.face(a1, b1, y0, y1, s); this.face(b2, a2, y0, y1, s)
    if (faces.ends !== false) { this.face(b1, b2, y0, y1, s); this.face(a2, a1, y0, y1, s) }
    if (faces.top !== false) this.quad([a1[0], y1, -a1[1]], [b1[0], y1, -b1[1]], [b2[0], y1, -b2[1]], [a2[0], y1, -a2[1]], s)
    if (faces.bottom) this.quad([a2[0], y0, -a2[1]], [b2[0], y0, -b2[1]], [b1[0], y0, -b1[1]], [a1[0], y0, -a1[1]], s)
  }
  /** Box by centre, direction, length and width. */
  box(c: P, dir: P, len: number, width: number, y0: number, y1: number, s: Style, bottom = false) {
    const h = len / 2
    this.bar([c[0] - dir[0] * h, c[1] - dir[1] * h], [c[0] + dir[0] * h, c[1] + dir[1] * h], width, y0, y1, s, { bottom })
  }
  /** Flat polygon with holes, facing up or down. */
  poly(outline: P[], holes: P[][], y: number, s: Style, up = true) {
    const ring = ccw(outline).map((p) => new Vector2(...p))
    const inner = holes.map((h) => [...ccw(h)].reverse().map((p) => new Vector2(...p)))
    const tris = ShapeUtils.triangulateShape(ring, inner)
    const c = linear(up && s.top ? s.top : s.color), base = this.vertices
    for (const p of [ring, ...inner].flat()) this.vert([p.x, y, -p.y], [0, up ? 1 : -1, 0], s, c, [p.x, p.y])
    for (const [i, j, k] of tris) this.idx.push(base + i, base + (up ? j : k), base + (up ? k : j))
  }
  prism(outline: P[], y0: number, y1: number, s: Style, bottom = false) {
    const ring = ccw(outline)
    ring.forEach((p, i) => this.face(p, ring[(i + 1) % ring.length], y0, y1, s))
    this.poly(ring, [], y1, s)
    if (bottom) this.poly(ring, [], y0, s, false)
  }
  cylinder(c: P, r: number, y0: number, y1: number, s: Style, sides = 12, r1 = r) {
    const at = (i: number, q: number): P => [c[0] + Math.cos((i / sides) * Math.PI * 2) * q, c[1] + Math.sin((i / sides) * Math.PI * 2) * q]
    for (let i = 0; i < sides; i++) {
      const a = at(i, r), b = at(i + 1, r), a1 = at(i, r1), b1 = at(i + 1, r1)
      this.quad([a[0], y0, -a[1]], [b[0], y0, -b[1]], [b1[0], y1, -b1[1]], [a1[0], y1, -a1[1]], s)
    }
    if (r1 > 0.01) this.poly(Array.from({ length: sides }, (_, i) => at(i, r1)), [], y1, s)
  }
  build(withUv = false) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Int8Array(this.nor.map((v) => Math.round(v * 127))), 3, true))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3))
    g.setAttribute('aObj', new BufferAttribute(new Uint16Array(this.obj), 1))
    g.setAttribute('aSurf', new BufferAttribute(new Uint8Array(this.surf.map((v) => Math.round(Math.min(1, v) * 255))), 4, true))
    if (withUv) g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

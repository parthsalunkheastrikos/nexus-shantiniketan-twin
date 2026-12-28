import { BufferAttribute, BufferGeometry, type Mesh, type Object3D } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshBuilder, type V3 } from './meshBuilder'

/** Small hatchback, 3.9 m, about 120 triangles. The body takes the instance colour. Nose points along +x. */
export function carGeometry() {
  const m = new MeshBuilder(), paint = { color: '#ffffff', rough: 0.35 }, glass = { color: '#2c3138', rough: 0.15 }
  const loop = (y0: number, y1: number, a: number[], b: number[], hw0: number, hw1: number, s: typeof paint) => {
    const c = (x: number, y: number, z: number): V3 => [x, y, z]
    const lo = [c(a[0], y0, hw0), c(a[1], y0, hw0), c(a[1], y0, -hw0), c(a[0], y0, -hw0)], hi = [c(b[0], y1, hw1), c(b[1], y1, hw1), c(b[1], y1, -hw1), c(b[0], y1, -hw1)]
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; m.quad(lo[i], lo[j], hi[j], hi[i], s) }
    m.quad(hi[0], hi[1], hi[2], hi[3], s)
  }
  loop(0.28, 0.72, [-1.95, 1.95], [-1.93, 1.88], 0.84, 0.86, paint)
  loop(0.72, 0.9, [-1.93, 1.88], [-1.85, 1.0], 0.86, 0.8, paint)
  loop(0.9, 1.38, [-1.82, 0.95], [-1.45, 0.28], 0.77, 0.62, glass)
  loop(1.38, 1.46, [-1.48, 0.3], [-1.38, 0.2], 0.63, 0.58, paint)
  for (const x of [-1.2, 1.2]) for (const z of [-0.79, 0.79]) wheel(m, x, z)
  m.quad([1.955, 0.5, 0.78], [1.955, 0.5, 0.45], [1.955, 0.66, 0.45], [1.955, 0.66, 0.78], { color: '#fff7dc', glow: 0.8 }); m.quad([1.955, 0.5, -0.45], [1.955, 0.5, -0.78], [1.955, 0.66, -0.78], [1.955, 0.66, -0.45], { color: '#fff7dc', glow: 0.8 })
  m.quad([-1.955, 0.5, -0.8], [-1.955, 0.5, -0.45], [-1.955, 0.68, -0.45], [-1.955, 0.68, -0.8], { color: '#c42b2b', glow: 0.8 }); m.quad([-1.955, 0.5, 0.45], [-1.955, 0.5, 0.8], [-1.955, 0.68, 0.8], [-1.955, 0.68, 0.45], { color: '#c42b2b', glow: 0.8 })
  return m.build()
}
function wheel(m: MeshBuilder, x: number, z: number) {
  const n = 10, r = 0.31, s = { color: '#1b1a1d', rough: 0.9 }, o = Math.sign(z), at = (i: number, k: number): V3 => [x + Math.cos((i / n) * 6.283) * r, 0.31 + Math.sin((i / n) * 6.283) * r, z + k * 0.09]
  for (let i = 0; i < n; i++) {
    m.quad(at(i, 1), at(i, -1), at(i + 1, -1), at(i + 1, 1), s)
    if (i % 2 === 0) { const c: V3 = [x, 0.31, z + o * 0.09]; if (o > 0) m.quad(c, at(i, 1), at(i + 1, 1), at(i + 2, 1), s); else m.quad(c, at(i + 2, -1), at(i + 1, -1), at(i, -1), s) }
  }
}

/** Turns a car model (nose towards -z) into the form the instanced cars use: one geometry, nose along +x. */
export function carFromModel(root: Object3D) {
  root.updateMatrixWorld(true)
  const list: BufferGeometry[] = []
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    const from = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, n = from.attributes.position.count, g = new BufferGeometry(), col = from.attributes.color
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tint = new Float32Array(n * 3).fill(1)
    for (let i = 0; i < n; i++) { pos.set([from.attributes.position.getX(i), from.attributes.position.getY(i), from.attributes.position.getZ(i)], i * 3); nor.set([from.attributes.normal.getX(i), from.attributes.normal.getY(i), from.attributes.normal.getZ(i)], i * 3); if (col) tint.set([col.getX(i), col.getY(i), col.getZ(i)], i * 3) }
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('color', new BufferAttribute(tint, 3)); g.setAttribute('aSurf', new BufferAttribute(new Float32Array(n * 4), 4))
    g.applyMatrix4(mesh.matrixWorld)
    list.push(g)
  })
  const all = mergeGeometries(list)
  all.rotateY(-Math.PI / 2)
  return all
}

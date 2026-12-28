import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, type InstancedMesh, type Material, Matrix4, type Mesh, type MeshStandardMaterial, type Object3D, type Texture, Vector3,
} from 'three'
import { patchDetail } from './materials/detailMaterial'

export interface DetailPart { geometry: BufferGeometry; material: MeshStandardMaterial; ceiling: boolean; glass: boolean; /** facade state this part belongs to, when the file has more than one */ state: string | null }

const textures = new Map<string, Texture>()
/** Every file brings its own copy of the shared materials. Keep one texture per name. */
function shareTextures(m: MeshStandardMaterial) {
  for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'] as const) {
    const t = m[slot]
    if (!t) continue
    const key = `${m.name}:${slot}`, have = textures.get(key)
    if (have && have !== t) { t.dispose(); m[slot] = have } else { t.anisotropy = 4; textures.set(key, t) }
  }
}

/** Trees between the main road and the car park entry. They step aside while parking is the subject, so that the queue can be seen. */
export const ENTRY_TREES = 'entry-trees'
const spot = new Vector3()
const inEntryView = (o: Object3D) => { spot.setFromMatrixPosition(o.matrixWorld); return spot.x < -36 && spot.x > -230 && spot.z > -75 && spot.z < 175 }

const v = new Vector3(), local = new Matrix4()
/** Bakes transforms and joins everything that shares a material. Object ids survive as a vertex attribute. */
export function mergeScene(root: Object3D, key: string, floor: number, idOf: (name: string) => number, only?: (name: string, y: number) => boolean): DetailPart[] {
  root.updateMatrixWorld(true)
  const groups = new Map<string, { material: Material; ceiling: boolean; state: string | null; meshes: { mesh: Mesh; obj: number; at: Matrix4 }[] }>()
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    let named: Object3D | null = mesh
    while (named && !/^(level|unit|area|ext|site|room|car|asset|inst)_/.test(named.name)) named = named.parent
    let state: string | null = null
    for (let p: Object3D | null = mesh; p; p = p.parent) if (/^ext_(state_|wraps_)/.test(p.name)) state = p.name
    if (/^site_.*(tree|palm|shrub|leaf|foliage)/i.test(named?.name ?? '') && inEntryView(mesh)) state = ENTRY_TREES
    const name = named?.name ?? mesh.name, ceiling = /ceiling/.test(name), mat = mesh.material as Material, g = `${ceiling ? 'c' : 'o'}:${state ?? ''}:${mat.name}`
    const hit = groups.get(g) ?? { material: mat, ceiling, state, meshes: [] }
    // Repeated furniture arrives as instances. Each copy may stand on another floor.
    const copies = (mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh).count : 1
    for (let k = 0; k < copies; k++) {
      const at = new Matrix4().copy(mesh.matrixWorld)
      if ((mesh as InstancedMesh).isInstancedMesh) { (mesh as InstancedMesh).getMatrixAt(k, local); at.multiply(local) }
      if (!only || only(name, at.elements[13])) hit.meshes.push({ mesh, obj: idOf(name), at })
    }
    if (hit.meshes.length) groups.set(g, hit)
  })
  const out: DetailPart[] = []
  for (const { material, ceiling, state, meshes } of groups.values()) {
    const count = meshes.reduce((s, m) => s + m.mesh.geometry.attributes.position.count, 0)
    const pos = new Float32Array(count * 3), nor = new Int8Array(count * 3), uv = new Float32Array(count * 2), col = new Float32Array(count * 3).fill(1), lm = new Float32Array(count * 2), obj = new Uint16Array(count), idx: number[] = []
    let at = 0
    for (const { mesh, obj: id, at: world } of meshes) {
      const a = mesh.geometry.attributes, n = a.position.count, flip = world.determinant() < 0
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(a.position, i).applyMatrix4(world); pos.set([v.x, v.y - floor, v.z], (at + i) * 3)
        if (a.normal) { v.fromBufferAttribute(a.normal, i).transformDirection(world); nor.set([v.x * 127, v.y * 127, v.z * 127], (at + i) * 3) }
        if (a.uv) uv.set([a.uv.getX(i), a.uv.getY(i)], (at + i) * 2)
        if (a.uv1) lm.set([a.uv1.getX(i), a.uv1.getY(i)], (at + i) * 2)
        if (a.color) col.set([a.color.getX(i), a.color.getY(i), a.color.getZ(i)], (at + i) * 3)
        obj[at + i] = id
      }
      const index = mesh.geometry.index
      for (let i = 0; i < (index ? index.count : n); i += 3) { const t = [0, 1, 2].map((k) => at + (index ? index.getX(i + k) : i + k)); idx.push(t[0], flip ? t[2] : t[1], flip ? t[1] : t[2]) }
      at += n
    }
    const lightmapped = meshes.every((x) => x.mesh.geometry.attributes.uv1), geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(pos, 3)); geometry.setAttribute('normal', new BufferAttribute(nor, 3, true)); geometry.setAttribute('uv', new BufferAttribute(uv, 2)); geometry.setAttribute('color', new BufferAttribute(col, 3)); geometry.setAttribute('aLm', new BufferAttribute(lm, 2)); geometry.setAttribute('aObj', new BufferAttribute(obj, 1))
    geometry.setIndex(idx)
    const m = (material as MeshStandardMaterial).clone()
    m.name = material.name
    m.vertexColors = true
    shareTextures(m)
    // A deck is also the ceiling of the deck below it.
    const floorOnly = meshes.some((x) => /_floor$/.test(x.mesh.name) || /_floor$/.test(x.mesh.parent?.name ?? ''))
    const glass = m.transparent || /glass/.test(m.name)
    if (glass) { m.transparent = true; m.depthWrite = false; m.opacity = key === 'EXT' ? Math.min(m.opacity, 0.45) : Math.min(m.opacity, 0.28) } else m.side = m.alphaTest > 0 ? m.side : floorOnly ? DoubleSide : FrontSide
    if (/^(light_|em_|screen)/.test(m.name) && m.emissive.equals(new Color(0))) m.emissive.copy(m.color)
    patchDetail(m, key, lightmapped)
    out.push({ geometry, material: m, ceiling, glass, state })
  }
  return out
}

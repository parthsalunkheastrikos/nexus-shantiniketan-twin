import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Box3, type BufferGeometry, type Group, InstancedMesh, type Material, Matrix4, type Mesh, type Object3D, Quaternion, Vector3 } from 'three'
import { levelById } from '../../data/mall'
import type { LevelId, P } from '../../data/types'
import { useTwin } from '../../state/store'
import { exists, gltf, useDetail } from '../detail'
import { detailNow, eye, pose, wake } from '../rig'
import { MAX_NEAR, nearby } from '../nearby'
import { BLOSSOM } from '../walk'

interface Model { geometry: BufferGeometry; material: Material; /** size as delivered, transform baked */ size: Vector3 }
/** One mesh, stood on the ground at its centre and scaled so that `axis` measures `metres`. */
async function loadModel(name: string, axis: 'x' | 'y', metres: number): Promise<Model | null> {
  const url = `/models/props/${name}.glb`
  if (!(await exists(url))) return null
  const { scene } = await gltf.loadAsync(url)
  scene.updateMatrixWorld(true)
  let mesh: Mesh | null = null
  scene.traverse((o: Object3D) => { if ((o as Mesh).isMesh) mesh = o as Mesh })
  if (!mesh) return null
  const m = mesh as Mesh, box = new Box3().setFromObject(m), size = box.getSize(new Vector3()), k = metres / size[axis], c = box.getCenter(new Vector3())
  // Kept as delivered (quantised): the scale goes into the matrix each copy is placed with.
  m.geometry.userData.base = new Matrix4().makeScale(k, k, k).multiply(new Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)).multiply(m.matrixWorld)
  return { geometry: m.geometry, material: m.material as Material, size: size.multiplyScalar(k) }
}
const UP = new Vector3(0, 1, 0), M = new Matrix4(), Q = new Quaternion(), ONE = new Vector3(1, 1, 1), V = new Vector3()
const at = (g: BufferGeometry, x: number, y: number, n: number, turn: number) => M.compose(V.set(x, y, -n), Q.setFromAxisAngle(UP, turn), ONE).multiply(g.userData.base as Matrix4)

/** Planters along the head of the seating steps and beside the entrances. */
const PLANTERS: { level: LevelId; at: P; turn: number }[] = [
  ...[-6.2, -3.1, 3.1, 6.2].map((e) => ({ level: 'UG' as const, at: [e, 9.6] as P, turn: 0 })),
  { level: 'UG', at: [-7, -31.5], turn: Math.PI / 2 }, { level: 'UG', at: [7, -31.5], turn: Math.PI / 2 }, { level: 'LG', at: [-7, 37.6], turn: Math.PI / 2 }, { level: 'LG', at: [7, 37.6], turn: Math.PI / 2 }, { level: 'UG', at: [47.6, 2.9], turn: 0 },
]

export function Props() {
  const [models, set] = useState<{ tree: Model | null; planter: Model | null; pair: Model | null } | null>(null), ready = useDetail((s) => !!s.files.UG)
  useEffect(() => {
    if (!ready) return
    let on = true
    void Promise.all([loadModel('blossom_bench', 'y', 5), loadModel('tropical_planter', 'x', 2.1), loadModel('shoppers', 'y', 1.75)]).then(([tree, planter, pair]) => { if (on) { nearby.ready = !!pair; set({ tree, planter, pair }); wake(800) } }, (e: unknown) => console.info('Props could not be read.', e))
    return () => { on = false }
  }, [ready])
  if (!models) return null
  return <>{models.tree && <Row model={models.tree} level="UG" spots={[{ at: BLOSSOM.at, turn: 0.4 }]} always />}{models.planter && (['UG', 'LG'] as const).map((l) => <Row key={l} model={models.planter!} level={l} spots={PLANTERS.filter((p) => p.level === l)} />)}{models.pair && <NearPairs model={models.pair} />}</>
}
function Row({ model, level, spots, always = false }: { model: Model; level: LevelId; spots: { at: P; turn: number }[]; always?: boolean }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => { spots.forEach((s, i) => ref.current?.setMatrixAt(i, at(model.geometry, s.at[0], 0.05, s.at[1], s.turn))); if (ref.current) ref.current.instanceMatrix.needsUpdate = true }, [spots, model])
  useFrame(() => {
    const m = ref.current, p = pose[level], s = useTwin.getState()
    if (!m) return
    m.visible = p.fade > 0.7 && s.view !== 'exterior' && (always || s.view === 'walk' || (detailNow(level) && eye.distance < 60))
    m.position.y = levelById.get(level)!.floor + p.lift
  })
  return <instancedMesh ref={ref} args={[model.geometry, model.material, spots.length]} castShadow={always} frustumCulled={false} />
}
/** The detailed couple stands in for a few of the simple shoppers close to the walker. */
function NearPairs({ model }: { model: Model }) {
  const ref = useRef<Group>(null), mesh = useMemo(() => { const m = new InstancedMesh(model.geometry, model.material, MAX_NEAR); m.frustumCulled = false; m.count = 0; return m }, [model])
  useEffect(() => () => { mesh.dispose() }, [mesh])
  useFrame(() => {
    const on = useTwin.getState().view === 'walk'
    mesh.visible = on
    if (!on) return
    mesh.count = nearby.list.length
    nearby.list.forEach((p, i) => mesh.setMatrixAt(i, at(model.geometry, p.x, p.y, p.n, p.turn)))
    mesh.instanceMatrix.needsUpdate = true
  })
  return <group ref={ref}><primitive object={mesh} /></group>
}

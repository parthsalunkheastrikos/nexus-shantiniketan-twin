import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, type Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShadowMaterial, Vector3 } from 'three'
import type { P } from '../../data/types'
import { hash } from '../../lib/geo'
import { groundAt, type ExteriorGeometry } from '../build/exterior'
import { MeshBuilder } from '../build/meshBuilder'
import { type DetailFile, useDetail } from '../detail'
import { ENTRY_TREES } from '../merge'
import { levelMaterials } from '../materials/materials'
import { useLive } from '../../server/liveStore'
import { useTwin } from '../../state/store'
import { shell } from '../rig'
import { overlays } from '../tiles'
import { DetailMeshes } from './DetailLevel'

export function Exterior({ geo }: { geo: ExteriorGeometry }) {
  const group = useRef<Group>(null), paper = useRef<Mesh>(null)
  const shellFile = useDetail((s) => s.files.exterior), siteFile = useDetail((s) => s.files.site), wraps = useTwin((s) => s.wraps2023)
  const incidentId = useTwin((s) => s.incidentId), mode = useTwin((s) => s.mode)
  const parking = useLive((s) => mode === 'parking' || s.incidents.some((i) => i.id === incidentId && i.category === 'parking'))
  const m = levelMaterials('EXT')
  const floor = useMemo(() => { const g = new PlaneGeometry(420, 420); g.rotateX(-Math.PI / 2); return g }, [])
  const shade = useMemo(() => new ShadowMaterial({ opacity: 0.13, color: '#3a1f3c' }), [])
  useEffect(() => () => { floor.dispose(); shade.dispose() }, [floor, shade])
  useFrame(() => {
    if (group.current) group.current.visible = shell.fade > 0.01
    if (paper.current) paper.current.visible = shell.fade < 0.5 && useTwin.getState().view !== 'exploded'
  })
  return (
    <>
      <group ref={(g) => { group.current = g; if (g) overlays.add(g) }} name="exterior">
        {shellFile ? <DetailMeshes file={facade(shellFile, wraps)} /> : <><mesh geometry={geo.shell} material={m.solid} castShadow receiveShadow /><mesh geometry={geo.signs} material={m.sign} renderOrder={2} /><mesh geometry={geo.glass} material={m.glass} renderOrder={3} /></>}
        {siteFile ? <DetailMeshes file={site(siteFile, parking)} /> : <><mesh geometry={geo.site} material={m.solid} receiveShadow castShadow /><Trees at={geo.trees} /></>}
      </group>
      <mesh ref={paper} geometry={floor} material={shade} position-y={-5.75} receiveShadow />
    </>
  )
}

/** The file may hold today's facade and the 2023 purple wraps. One of them shows at a time. */
const facade = (f: DetailFile, wraps: boolean): DetailFile => (f.parts.some((p) => p.state) ? { parts: f.parts.filter((p) => !p.state || /wraps/.test(p.state) === wraps) } : f)

const site = (f: DetailFile, open: boolean): DetailFile => (open ? { parts: f.parts.filter((p) => p.state !== ENTRY_TREES) } : f)

/** One low crown shape, instanced. */
function Trees({ at }: { at: P[] }) {
  const ref = useRef<InstancedMesh>(null)
  const { geometry, material } = useMemo(() => {
    const b = new MeshBuilder()
    b.cylinder([0, 0], 0.22, 0, 3, { color: '#7a6a5c' }, 5, 0.14)
    b.cylinder([0, 0], 1.5, 2.2, 3.6, { color: '#dfe6d2' }, 7, 2.7); b.cylinder([0, 0], 2.7, 3.6, 5.2, { color: '#eef2e4' }, 7, 2.3); b.cylinder([0, 0], 2.3, 5.2, 6.7, { color: '#ffffff' }, 7, 0.5)
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
    return { geometry: b.build(), material }
  }, [])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), c = new Color()
    at.forEach((p, i) => {
      const r = hash(p[0], p[1]), s = 0.8 + r * 0.75
      q.setFromAxisAngle(up, r * 20)
      m.compose(new Vector3(p[0], groundAt(p), -p[1]), q, new Vector3(s, s * (0.85 + hash(p[1], 3) * 0.5), s))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c.setHSL(0.25 + r * 0.06, 0.3, 0.27 + hash(i, 2) * 0.12))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [at])
  return <instancedMesh ref={ref} args={[geometry, material, at.length]} castShadow frustumCulled={false} />
}

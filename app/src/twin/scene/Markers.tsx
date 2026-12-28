import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, type Group, type Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { levelById } from '../../data/mall'
import { useLive } from '../../server/liveStore'
import type { Marker } from '../../server/types'
import { MeshBuilder } from '../build/meshBuilder'
import { reducedMotion } from '../motion'
import { pose, wake } from '../rig'
import { useTwin } from '../../state/store'
import { found } from '../tiles'

/** What the cameras found: a bag, a person on the floor, someone where nobody should be. Removed when the incident is dealt with. */
export function Markers() {
  const list = useLive((s) => s.markers), ready = useTwin((s) => s.ready)
  return ready ? <>{list.map((m) => <Thing key={m.id} marker={m} />)}</> : null
}
function shape(type: Marker['type']) {
  const m = new MeshBuilder()
  if (type === 'bag') {
    const c = { color: '#27405e' }
    m.box([0, 0], [1, 0], 0.62, 0.34, 0, 0.72, c); m.box([0, -0.2], [1, 0], 0.44, 0.12, 0.1, 0.42, { color: '#1c2f47' }); m.box([0, 0], [1, 0], 0.2, 0.06, 0.72, 0.86, { color: '#16181c' })
  } else {
    const down = type === 'person-down', cloth = { color: down ? '#c46a4a' : '#23252b' }, legs = { color: down ? '#4b4a5a' : '#17181c' }
    if (down) { m.box([0.05, 0], [1, 0], 0.62, 0.42, 0.02, 0.26, cloth); m.box([0.75, 0.1], [1, 0.12], 0.86, 0.16, 0.02, 0.17, legs); m.box([0.72, -0.12], [1, -0.25], 0.84, 0.16, 0.02, 0.17, legs); m.box([-0.1, 0.38], [0.3, 1], 0.5, 0.1, 0.02, 0.12, cloth); m.cylinder([-0.42, 0], 0.12, 0.03, 0.26, { color: '#b98563' }, 9, 0.1) }
    else { for (const k of [-0.09, 0.09]) m.cylinder([0, k], 0.07, 0, 0.84, legs, 7, 0.09); m.cylinder([0, 0], 0.16, 0.82, 1.32, cloth, 9, 0.2); m.cylinder([0, 0], 0.2, 1.32, 1.46, cloth, 9, 0.07); m.cylinder([0, 0], 0.11, 1.5, 1.74, cloth, 8, 0.07) }
  }
  return m.build()
}
function Thing({ marker: k }: { marker: Marker }) {
  const group = useRef<Group>(null), ring = useRef<Mesh>(null), t = useRef(0)
  const { geometry, body, halo } = useMemo(() => ({ geometry: shape(k.type), body: new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), halo: new MeshBasicMaterial({ color: '#d92c22', transparent: true, side: DoubleSide, depthWrite: false, toneMapped: false }) }), [k.type])
  useEffect(() => { if (group.current) found.set(k.id, { object: group.current, level: k.level }); return () => { found.delete(k.id) } }, [k.id, k.level])
  useEffect(() => { wake(1500); return () => { geometry.dispose(); body.dispose(); halo.dispose() } }, [geometry, body, halo])
  useFrame((_, dt) => {
    const p = pose[k.level]
    if (!group.current || !ring.current) return
    group.current.visible = p.fade > 0.6
    group.current.position.y = levelById.get(k.level)!.floor + p.lift + 0.06
    t.current = reducedMotion() ? 0.35 : (t.current + dt * 0.7) % 1
    const s = 1 + t.current * 2.2
    ring.current.scale.set(s, s, 1)
    halo.opacity = 0.85 * (1 - t.current)
    if (group.current.visible) wake(60)
  })
  return (
    <group ref={group} position-x={k.at[0]} position-z={-k.at[1]}>
      <mesh geometry={geometry} material={body} castShadow />
      <mesh ref={ring} material={halo} rotation-x={-Math.PI / 2} position-y={0.05} renderOrder={6}><ringGeometry args={[0.95, 1.12, 40]} /></mesh>
    </group>
  )
}

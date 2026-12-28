import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, type Group, type InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import { levelById } from '../../data/mall'
import { BASEMENT_PLATE, basementY, BASEMENTS, type Bay, baysOf, DECKS } from '../../data/parking'
import type { Asset } from '../../data/types'
import { hash } from '../../lib/geo'
import { live } from '../../server/live'
import { useTwin } from '../../state/store'
import { carGeometry } from '../build/car'
import { MeshBuilder } from '../build/meshBuilder'
import { levelUniforms, shared } from '../materials/materials'
import { pose, shell } from '../rig'
import { useRooms } from '../rooms'
import { walker } from '../walkControl'
import { onFloor } from '../tiles'

export const PAINTS = ['#f2f1ee', '#f2f1ee', '#c9ccd0', '#8f969c', '#3b3e44', '#1f2125', '#8c2f2f', '#2f4a72', '#b9a58a', '#5a6f5f']
const M = new Matrix4(), Q = new Quaternion(), UP = new Vector3(0, 1, 0), P = new Vector3(), ONE = new Vector3(1, 1, 1), ZERO = new Vector3(0, 0, 0)
export function placeCar(mesh: InstancedMesh, i: number, x: number, y: number, n: number, dir: [number, number], show = true) {
  mesh.setMatrixAt(i, M.compose(P.set(x, y, -n), Q.setFromAxisAngle(UP, Math.atan2(dir[1], dir[0])), show ? ONE : ZERO))
}
export function carMaterial(level?: string) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1 })
  m.onBeforeCompile = (s) => {
    s.uniforms.uFade = levelUniforms(level ?? 'EXT').uFade; s.uniforms.uGlow = shared.uGlow
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSurf; varying float vLamp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = aSurf.z;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade, uGlow; varying float vLamp;').replace('#include <color_fragment>', `${level ? 'if (uFade < 0.6) discard;' : ''}\nvec3 lampColor = vColor.rgb;\n#include <color_fragment>`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += lampColor * vLamp * uGlow;')
  }
  m.customProgramCacheKey = () => `car-${level ? 1 : 0}`
  return m
}

/** Parked cars: as many as the parking system reports, bay by bay. */
export function ParkedCars() {
  const ready = useTwin((s) => s.ready)
  return ready ? <>{DECKS.map((z) => <Deck key={z.id} zone={z} />)}<Basements /></> : null
}
/** Bays as drawn on the plan once the car park model is there; until then a plain layout of our own. */
function useBays(zone: Asset) {
  const drawn = useRooms((s) => (zone.meta?.basement ? undefined : s.bays[zone.level])), bays = useMemo<Bay[]>(() => (drawn ? shuffled(drawn) : baysOf(zone.id)), [zone, drawn])
  const own = useMemo(() => carGeometry(), []), models = useRooms((s) => s.cars), material = useMemo(() => carMaterial(zone.meta?.basement ? undefined : zone.level), [zone])
  useEffect(() => () => { own.dispose() }, [own])
  useEffect(() => () => { material.dispose() }, [material])
  return { bays, geometry: models?.a ?? own, second: models?.b ?? own, material, drawn: !!drawn }
}
const shuffled = (list: Bay[]) => [...list].sort((a, b) => hash(...a.at) - hash(...b.at))
/** Share of the zone that is taken, applied to the bays that are drawn: the plan shows fewer than the counted total. */
const taken = (zone: Asset, bays: Bay[]) => Math.round((usedIn(zone.id) / Math.max(1, Number(zone.meta?.cars))) * bays.length)
/** `odd` picks which of the two car shapes this mesh draws; together they fill every bay once. */
function fill(mesh: InstancedMesh, bays: Bay[], used: number, shown: { n: number }, odd: 0 | 1) {
  if (shown.n === used) return
  const c = new Color()
  bays.forEach((b, i) => {
    placeCar(mesh, i, b.at[0], 0.02, b.at[1], b.dir, i < used && i % 2 === odd)
    if (shown.n < 0) mesh.setColorAt(i, c.set(PAINTS[Math.floor(hash(b.at[0], b.at[1], 3) * PAINTS.length)]))
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  shown.n = used
}
const usedIn = (id: string) => { const v = live.readings[id]?.carsUsed; return typeof v === 'number' ? v : 0 }

function Deck({ zone }: { zone: Asset }) {
  const a = useRef<InstancedMesh>(null), b = useRef<InstancedMesh>(null), shown = useRef([{ n: -1 }, { n: -1 }]), { bays, geometry, second, material, drawn } = useBays(zone), lines = useMemo(() => (drawn ? null : bayLines(bays)), [bays, drawn]), group = useRef<Group>(null)
  useEffect(() => { shown.current = [{ n: -1 }, { n: -1 }]; return () => lines?.dispose() }, [lines, bays, geometry])
  useFrame(() => {
    const p = pose[zone.level], g = group.current
    if (!g || !a.current || !b.current) return
    // On foot no other deck can be seen, and this one only from its own floor.
    g.visible = p.fade > 0.6 && (useTwin.getState().view !== 'walk' || walker.level === zone.level)
    g.position.y = levelById.get(zone.level)!.floor + p.lift
    const n = taken(zone, bays)
    fill(a.current, bays, n, shown.current[0], 0); fill(b.current, bays, n, shown.current[1], 1)
  })
  return (
    <group ref={(g) => { group.current = g; if (g) onFloor.set(zone.level, g) }}>
      {lines && <mesh geometry={lines}><meshBasicMaterial color="#fbf9f5" /></mesh>}
      <instancedMesh key={`a${bays.length}`} ref={a} args={[geometry, material, bays.length]} castShadow frustumCulled={false} /><instancedMesh key={`b${bays.length}`} ref={b} args={[second, material, bays.length]} castShadow frustumCulled={false} />
    </group>
  )
}
function bayLines(bays: Bay[]) {
  const m = new MeshBuilder()
  // arrows down the aisles, one for every sixth bay
  bays.forEach((b, i) => {
    if (i % 6) return
    const c: [number, number] = [b.at[0] + b.dir[0] * 5.4, b.at[1] + b.dir[1] * 5.4], d: [number, number] = [-b.dir[1], b.dir[0]], v = (x: number, z: number): [number, number, number] => [c[0] + d[0] * x + b.dir[0] * z, 0.025, -(c[1] + d[1] * x + b.dir[1] * z)]
    m.quad(v(-1, -0.12), v(0.2, -0.12), v(0.2, 0.12), v(-1, 0.12), { color: '#ffffff' }); m.quad(v(0.2, -0.45), v(1.1, 0), v(1.1, 0), v(0.2, 0.45), { color: '#ffffff' })
  })
  for (const b of bays) for (const k of [-1.27, 1.27]) m.box([b.at[0] - b.dir[1] * k, b.at[1] + b.dir[0] * k], b.dir, 4.6, 0.1, 0.02, 0.03, { color: '#ffffff' })
  return m.build()
}

/** Two schematic plates under the lower ground floor. They only appear where parking is the subject. */
function Basements() {
  return <>{[...BASEMENTS].reverse().map((z, i) => <Plate key={z.id} zone={z} index={i} />)}</>
}
function Plate({ zone, index }: { zone: Asset; index: number }) {
  const group = useRef<Group>(null), a = useRef<InstancedMesh>(null), b = useRef<InstancedMesh>(null), shown = useRef([{ n: -1 }, { n: -1 }]), { bays, geometry, second, material } = useBays(zone)
  const slab = useMemo(() => {
    const m = new MeshBuilder(), b = BASEMENT_PLATE
    m.prism([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], -0.5, 0, { color: '#c9c4c6' })
    for (const y of [b.y0, b.y1]) m.bar([b.x0, y], [b.x1, y], 0.3, 0, 1.1, { color: '#e0b43a' })
    return { slab: m.build(), lines: bayLines(bays) }
  }, [bays])
  useEffect(() => () => { slab.slab.dispose(); slab.lines.dispose() }, [slab])
  useEffect(() => { shown.current = [{ n: -1 }, { n: -1 }] }, [geometry])
  useFrame(() => {
    const s = useTwin.getState(), g = group.current
    if (!g || !a.current || !b.current) return
    const on = shell.fade < 0.05 && ((s.view === 'exploded' && s.mode === 'parking') || s.selected === zone.id)
    g.visible = on
    if (!on) return
    g.position.y = basementY(index, s.view === 'exploded')
    const n = taken(zone, bays)
    fill(a.current, bays, n, shown.current[0], 0); fill(b.current, bays, n, shown.current[1], 1)
  })
  return (
    <group ref={group} visible={false}>
      <mesh geometry={slab.slab} receiveShadow><meshStandardMaterial vertexColors roughness={0.9} /></mesh>
      <mesh geometry={slab.lines}><meshBasicMaterial color="#fbf9f5" /></mesh>
      <instancedMesh ref={a} args={[geometry, material, bays.length]} frustumCulled={false} /><instancedMesh ref={b} args={[second, material, bays.length]} frustumCulled={false} />
    </group>
  )
}

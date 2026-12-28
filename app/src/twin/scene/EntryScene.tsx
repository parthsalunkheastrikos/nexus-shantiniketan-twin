import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, Color, DoubleSide, type Group, type InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, type Mesh, SRGBColorSpace } from 'three'
import { along, DRIVE, groundHeight, KERB, lane, LANE_CARS, PASSING, SIGN_SPOTS, TO_DECKS, TO_RAMP, type Track } from '../../data/site'
import { hash } from '../../lib/geo'
import { live } from '../../server/live'
import { useReading } from '../../server/liveStore'
import { useTwin } from '../../state/store'
import { carGeometry } from '../build/car'
import { MeshBuilder } from '../build/meshBuilder'
import { reducedMotion } from '../motion'
import { shell, wake } from '../rig'
import { useRooms } from '../rooms'
import { carMaterial, PAINTS, placeCar } from './Cars'

const n0 = (v: unknown) => (typeof v === 'number' ? v : 0)
const QUEUE = 60, MOVING = 67

/** The car park entry as the parking system reports it: queue, barrier, signs, and where cars drive. */
export function EntryScene() {
  const ready = useTwin((s) => s.ready), group = useRef<Group>(null)
  useFrame(() => { if (group.current) group.current.visible = shell.fade > 0.5 })
  return ready ? <group ref={group}><Paving /><QueueCars /><Traffic /><Barrier />{Object.keys(SIGN_SPOTS).map((id) => <Sign key={id} id={id} />)}</group> : null
}

function useCars(n: number) {
  const ref = useRef<InstancedMesh>(null), own = useMemo(() => carGeometry(), []), models = useRooms((s) => s.cars), geometry = models?.a ?? own, material = useMemo(() => carMaterial(), [])
  useEffect(() => {
    const c = new Color()
    for (let i = 0; i < n; i++) ref.current?.setColorAt(i, c.set(PAINTS[Math.floor(hash(i, n) * PAINTS.length)]))
  }, [geometry, n])
  useEffect(() => () => { own.dispose(); material.dispose() }, [own, material])
  return { ref, args: [geometry, material, n] as [typeof geometry, typeof material, number] }
}
const put = (mesh: InstancedMesh, i: number, t: Track, s: number, show = true) => {
  const p = along(t, s)
  placeCar(mesh, i, p.at[0], groundHeight(p.at) + 0.07, p.at[1], p.dir, show)
}
/** Two lanes on the drive. Each has its own length, so the gap between bumpers is the same on both. */
const LANES = [lane(DRIVE, 1.55), lane(DRIVE, -1.55)], PER_LANE = LANE_CARS / 2
/** Bumper to bumper distance that fits the counted number of cars between the barrier and the road. */
const spacing = (t: Track) => Math.min(6.6, (t.len - 8) / PER_LANE)

/** Waiting cars stand in two lanes up to the main road; the rest stand on the road itself. */
function QueueCars() {
  const { ref, args } = useCars(QUEUE), eased = useRef(0), creep = useRef(0)
  useFrame((_, dt) => {
    const mesh = ref.current, g = live.readings['GATE-P-BASE']
    if (!mesh) return
    const want = Math.min(QUEUE, n0(g?.queue)), step = Math.min(dt, 0.1)
    eased.current += (want - eased.current) * (1 - Math.exp(-step * 2))
    if (Math.abs(want - eased.current) > 0.05) wake(200)
    // The line shuffles forward as cars are let in.
    if (!reducedMotion() && !live.clock?.paused) creep.current = (creep.current + (Math.min(12, n0(g?.passPerMin) * Math.min(4, live.clock?.speed ?? 1)) / 60 / 2) * step) % 1
    const n = Math.round(eased.current), nudge = Math.sin(creep.current * Math.PI) * 0.7
    for (let i = 0; i < QUEUE; i++) {
      if (i < LANE_CARS) { const t = LANES[i % 2]; put(mesh, i, t, t.len - 2.4 - Math.floor(i / 2) * spacing(t) - (i % 2) * 1.1 + nudge, i < n) }
      else put(mesh, i, KERB, KERB.len - 5 - (i - LANE_CARS) * 6.8 + nudge, i < n)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={args} castShadow frustumCulled={false} />
}

/** Cars on the move. Spacing on the two entry routes follows the arrivals per minute; the main road is plain scenery. */
function Traffic() {
  const { ref, args } = useCars(MOVING), t = useRef(0)
  useFrame((_, dt) => {
    const mesh = ref.current
    if (!mesh) return
    if (!reducedMotion() && !live.clock?.paused) t.current += Math.min(dt, 0.1)
    let k = 0
    const flow = (track: Track, headway: number, speed: number, most: number, end: number, start = 0) => {
      const n = headway ? Math.min(most, Math.max(1, Math.floor(track.len / headway))) : 0
      for (let i = 0; i < most; i++, k++) { const s = headway ? (t.current * speed + i * headway + start) % (Math.max(1, n) * headway) : 0; put(mesh, k, track, s, i < n && s > 3 && s < end - 3) }
    }
    const rate = (id: string) => n0(live.readings[id]?.perMin), gap = (perMin: number) => (perMin > 0.2 ? Math.max(16, (60 / perMin) * 7) : 0)
    const queue = n0(live.readings['GATE-P-BASE']?.queue)
    flow(TO_DECKS, gap(rate('GATE-P-DECK')), 7, 14, TO_DECKS.len)
    // With a queue standing, arriving cars stop at its tail: from there on they are part of the queue.
    const tail = queue > 2 ? KERB.len - 8 - Math.max(0, queue - LANE_CARS + 1) * 6.8 : TO_RAMP.len
    flow(TO_RAMP, gap(rate('GATE-P-BASE')), 7, 14, queue > 2 && queue < LANE_CARS ? KERB.len + 6 : tail)
    PASSING.forEach((p, i) => flow(p, 36 + i * 9, 11 - i, 13, p.len, i * 17))
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={args} castShadow frustumCulled={false} />
}

/** Smooth paving under the lanes, laid over the coarse edges of the ground model. */
function Paving() {
  const { geometry, material } = useMemo(() => {
    const m = new MeshBuilder()
    for (const [t, w, from] of [[DRIVE, 4.3, 0], [lane(TO_DECKS, 0), 3.4, 88]] as [Track, number, number][]) {
      const L = lane(t, w), R = lane(t, -w), n = 90, v = (k: Track, f: number): [number, number, number] => { const p = along(k, (from / t.len + (1 - from / t.len) * f) * k.len).at; return [p[0], groundHeight(p) + 0.05, -p[1]] }
      for (let i = 0; i < n; i++) m.quad(v(R, i / n), v(R, (i + 1) / n), v(L, (i + 1) / n), v(L, i / n), { color: '#8b8886' })
    }
    return { geometry: m.build(), material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: DoubleSide }) }
  }, [])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  return <mesh geometry={geometry} material={material} receiveShadow />
}

/** Boom at Entry 2: opens for cars, and flashes red with its arm stuck when it stops responding. */
function Barrier() {
  const arm = useRef<Group>(null), ring = useRef<Mesh>(null), lamp = useRef<MeshBasicMaterial>(null), t = useRef(0), end = along(DRIVE, DRIVE.len), y = groundHeight(end.at)
  useFrame((_, dt) => {
    const r = live.readings['BAR-P-BASE'], fault = r?.status === 'fault'
    t.current += dt
    const lift = fault ? 0.18 : 0.15 + 1.1 * Math.max(0, Math.sin(t.current * 0.7)), blink = reducedMotion() ? 1 : Math.sin(t.current * 9) > 0 ? 1 : 0.15
    if (arm.current) arm.current.rotation.x += (lift - arm.current.rotation.x) * Math.min(1, dt * 5)
    if (ring.current) { ring.current.visible = fault; const k = 1 + (reducedMotion() ? 0.4 : (t.current * 0.8) % 1) * 1.6; ring.current.scale.set(k, k, k); (ring.current.material as MeshBasicMaterial).opacity = Math.max(0, 0.8 - (k - 1) * 0.5) }
    if (lamp.current) lamp.current.color.set(fault ? '#ff2a1f' : '#2fae62').multiplyScalar(fault ? 0.3 + blink * 1.2 : 1)
    if (fault) wake(100)
  })
  const turn = Math.atan2(end.dir[1], end.dir[0])
  return (
    <group position={[end.at[0], y, -end.at[1]]} rotation-y={turn}>
      <mesh position={[0, 0.55, 3.1]} castShadow><boxGeometry args={[0.45, 1.1, 0.45]} /><meshStandardMaterial color="#e8a21f" roughness={0.5} /></mesh>
      <mesh position={[0, 1.35, 3.1]}><sphereGeometry args={[0.24, 14, 10]} /><meshBasicMaterial ref={lamp} toneMapped={false} /></mesh>
      <group ref={arm} position={[0, 1, 3]}><mesh position={[0, 0, -3]} castShadow><boxGeometry args={[0.12, 0.14, 6]} /><meshStandardMaterial color="#f4f1ec" /></mesh>{[0, 1, 2, 3].map((i) => <mesh key={i} position={[0, 0, -0.9 - i * 1.4]}><boxGeometry args={[0.13, 0.15, 0.6]} /><meshStandardMaterial color="#c42b2b" /></mesh>)}</group>
      <mesh ref={ring} position-y={0.12} rotation-x={-Math.PI / 2} visible={false}><ringGeometry args={[2.6, 3.1, 40]} /><meshBasicMaterial color="#e02a20" transparent side={DoubleSide} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  )
}

/** Sign for drivers with the message that is live right now. */
function Sign({ id }: { id: string }) {
  const r = useReading(id), message = typeof r?.message === 'string' ? r.message : '', alert = r?.level && r.level !== 'normal'
  const spot = SIGN_SPOTS[id], y = groundHeight(spot.at)
  const { canvas, texture, material } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024; canvas.height = 256
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8
    return { canvas, texture, material: new MeshStandardMaterial({ color: '#111', emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: 1.1, roughness: 0.6 }) }
  }, [])
  useEffect(() => () => { texture.dispose(); material.dispose() }, [texture, material])
  useEffect(() => {
    const g = canvas.getContext('2d')!
    g.fillStyle = '#0c0a0e'; g.fillRect(0, 0, 1024, 256)
    g.fillStyle = alert ? '#ffb52e' : '#7fe08f'; g.textAlign = 'center'; g.textBaseline = 'middle'
    const words = message.split(' '), lines: string[] = ['']
    g.font = '600 92px "Anek Latin Variable"'
    for (const w of words) { const next = `${lines[lines.length - 1]} ${w}`.trim(); if (g.measureText(next).width > 960 && lines.length < 2) lines.push(w); else lines[lines.length - 1] = next }
    const size = Math.min(92, ...lines.map((l) => (92 * 960) / Math.max(960, g.measureText(l).width)))
    g.font = `600 ${size}px "Anek Latin Variable"`
    lines.forEach((l, i) => g.fillText(l, 512, 136 + (i - (lines.length - 1) / 2) * size * 1.05))
    texture.needsUpdate = true
    wake(400)
  }, [message, alert, canvas, texture])
  return (
    <group position={[spot.at[0], y, -spot.at[1]]} rotation-y={spot.turn}>
      {[-3, 3].map((x) => <mesh key={x} position={[x, 2.1, -0.1]} castShadow><boxGeometry args={[0.2, 4.2, 0.2]} /><meshStandardMaterial color="#3b3a3f" /></mesh>)}
      <mesh position={[0, 4.4, -0.08]} castShadow><boxGeometry args={[8.4, 2.4, 0.22]} /><meshStandardMaterial color="#1b191e" /></mesh>
      <mesh position={[0, 4.4, 0.05]} material={material}><planeGeometry args={[8, 2]} /></mesh>
    </group>
  )
}

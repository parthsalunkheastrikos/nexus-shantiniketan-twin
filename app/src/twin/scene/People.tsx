import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, DynamicDrawUsage, type InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LEVELS, unitsOn } from '../../data/mall'
import type { Level, LevelId, P } from '../../data/types'
import { unitDoor } from '../../data/coverage'
import { dist, gridIn, hash, inPoly, lerp } from '../../lib/geo'
import { route, walkableCells } from '../../lib/nav'
import { live } from '../../server/live'
import type { Zone } from '../../server/types'
import { useZones, zoneAt } from '../../server/zones'
import { useTwin } from '../../state/store'
import { MeshBuilder } from '../build/meshBuilder'
import { levelUniforms } from '../materials/materials'
import { reducedMotion } from '../motion'
import { MAX_NEAR, nearby } from '../nearby'
import { walker as me } from '../walkControl'
import { pose } from '../rig'

const CAP = 1800
/** Outside the crowd layer one figure stands for three counted people, so that names stay readable. The legend says so. */
export const PER_FIGURE = 1 / 3
/** Model-railway figure, 1.7 m, about 200 triangles, softly shaded. Clothes take the instance colour. */
function figure() {
  const m = new MeshBuilder(), cloth = { color: '#ffffff' }, legs = { color: '#6d6a72' }, skin = { color: '#b98563' }, hair = { color: '#2c2426' }
  for (const k of [-1, 1]) {
    m.cylinder([0.05 * k, 0.085 * k], 0.055, 0, 0.45, legs, 6, 0.065); m.cylinder([0.05 * k, 0.085 * k], 0.065, 0.45, 0.84, legs, 6, 0.09)
    m.cylinder([0.03 * k, 0.215 * k], 0.042, 0.82, 1.38, cloth, 5, 0.052)
  }
  m.cylinder([0, 0], 0.155, 0.8, 1.05, cloth, 9, 0.14); m.cylinder([0, 0], 0.14, 1.05, 1.32, cloth, 9, 0.185); m.cylinder([0, 0], 0.185, 1.32, 1.45, cloth, 9, 0.07)
  m.cylinder([0, 0], 0.05, 1.44, 1.52, skin, 6, 0.05); m.cylinder([0, 0], 0.07, 1.5, 1.58, skin, 8, 0.1); m.cylinder([0, 0], 0.1, 1.58, 1.66, skin, 8, 0.098)
  m.cylinder([-0.01, 0], 0.108, 1.62, 1.7, hair, 8, 0.095); m.cylinder([-0.01, 0], 0.095, 1.7, 1.76, hair, 8, 0.02)
  const flat = m.build()
  for (const a of ['normal', 'aObj', 'aSurf']) flat.deleteAttribute(a)
  const smooth = mergeVertices(flat, 1e-3)
  smooth.computeVertexNormals()
  flat.dispose()
  return smooth
}
const CLOTHES = ['#8e5a66', '#5a7c90', '#cda55c', '#efe9df', '#5b5a68', '#6f8f76', '#bb7c62', '#806c92', '#b9c4cc', '#46506a', '#cf9aa9', '#e8dcc2']

interface Walk { pts: P[]; at: number[]; len: number; zone: string }
interface Crowd { walks: Map<string, Walk[]>; spots: Map<string, P[]>; zones: string[] }

/** Where people of each zone can be: corridors between shop doors, and places to stand inside shops. */
function plan(level: LevelId, zones: Zone[], labels: P[]): Crowd {
  const walks = new Map<string, Walk[]>(), spots = new Map<string, P[]>(), here = zones.filter((z) => z.level === level)
  const put = <T,>(m: Map<string, T[]>, k: string | undefined, v: T) => { if (k) m.set(k, [...(m.get(k) ?? []), v]) }
  const doors = unitsOn(level).filter((o) => o.unit.frontage.length).map((o) => unitDoor(o.unit))
  const cells = walkableCells(level).filter((_, i) => i % 9 === 0)
  const ends = [...doors, ...cells.filter((_, i) => i % 14 === 0)]
  for (let i = 0; i < Math.min(70, ends.length); i++) {
    const a = ends[Math.floor(hash(i, 1) * ends.length)], b = ends[Math.floor(hash(i, 2) * ends.length)]
    if (dist(a, b) < 9 || dist(a, b) > 62) continue
    const r = route({ level, at: a }, { level, at: b })
    if (!r || r.stops.some((s) => s.level !== level) || r.stops.length < 2) continue
    const pts = r.stops.map((s) => s.at), at = [0]
    for (let k = 1; k < pts.length; k++) at.push(at[k - 1] + dist(pts[k - 1], pts[k]))
    const mid = pts[Math.floor(pts.length / 2)]
    put(walks, zoneAt(here, level, mid)?.id, { pts, at, len: at[at.length - 1], zone: '' })
  }
  for (const o of unitsOn(level)) {
    if (o.unit.status === 'vacant' && !/event floor/i.test(o.unit.name)) continue
    for (const p of gridIn(o.unit.polygon, 1.15)) if (hash(p[0], p[1]) > 0.45 && o.unit.id !== '4F-003' && labels.every((q) => dist(p, q) > 0.85)) put(spots, zoneAt(here, level, p)?.id, [p[0] + hash(p[1], 5) * 0.7 - 0.35, p[1] + hash(p[0], 6) * 0.7 - 0.35] as P)
  }
  for (const c of cells) put(spots, zoneAt(here, level, c)?.id, c)
  for (const [k, list] of spots) spots.set(k, list.map((p) => ({ p, r: hash(p[0], p[1], 9) })).sort((a, b) => a.r - b.r).map((x) => x.p))
  return { walks, spots, zones: here.map((z) => z.id) }
}

/** One figure per counted person on the floor in view; a sample on the floors below. No counts, no people. */
export function People({ labels }: { labels: Partial<Record<LevelId, P[]>> }) {
  const zones = useZones((s) => s.zones), ready = useTwin((s) => s.ready)
  return ready && zones.length ? <>{LEVELS.filter((l) => l.id !== 'RF').map((l) => <LevelPeople key={l.id} level={l} zones={zones} labels={labels[l.id] ?? NONE} />)}</> : null
}
function LevelPeople({ level, zones, labels }: { level: Level; zones: Zone[]; labels: P[] }) {
  const ref = useRef<InstancedMesh>(null), crowd = useRef<Crowd | null>(null), time = useRef(0)
  const { geometry, material } = useMemo(() => {
    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
    material.onBeforeCompile = (s) => { s.uniforms.uFade = levelUniforms(level.id).uFade; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFade;').replace('#include <color_fragment>', '#include <color_fragment>\nif (uFade < 0.7) discard;') }
    return { geometry: figure(), material }
  }, [level])
  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    const c = new Color()
    for (let i = 0; i < CAP; i++) mesh.setColorAt(i, c.set(CLOTHES[Math.floor(hash(i, 4) * CLOTHES.length)]))
    mesh.count = 0
    return () => { geometry.dispose(); material.dispose() }
  }, [geometry, material])
  useEffect(() => { crowd.current = null }, [zones])

  useFrame((_, dt) => {
    const mesh = ref.current, p = pose[level.id], s = useTwin.getState()
    if (!mesh) return
    const current = s.level === level.id && s.view !== 'exploded', on = p.fade > 0.7 && s.view !== 'exterior' && s.mode !== 'energy' && s.mode !== 'parking' && s.mode !== 'washrooms'
    mesh.visible = on
    if (!on) return
    // Building the walks takes a moment, so floors prepare one at a time, the visible one first.
    crowd.current ??= current || busy === null ? prepare(level.id, zones, labels) : null
    const c = crowd.current
    if (!c) { mesh.count = 0; return }
    if (!reducedMotion() && !live.clock?.paused) time.current += Math.min(dt, 0.1)
    const share = (s.mode === 'crowd' && current ? 1 : current ? PER_FIGURE : PER_FIGURE * 0.5) * (s.quality === 'low' ? 0.4 : 1), floor = level.floor + p.lift
    const walk = s.view === 'walk' && me.level === level.id && nearby.ready
    if (walk) nearby.list.length = 0
    let n = 0
    for (const z of c.zones) {
      const people = live.readings[z]?.people
      if (typeof people !== 'number') continue
      const want = Math.min(CAP - n, Math.round(people * share)), walks = c.walks.get(z) ?? [], spots = c.spots.get(z) ?? []
      const walkers = walks.length ? Math.min(walks.length * 6, Math.round(want * 0.45)) : 0
      for (let i = 0; i < want; i++) {
        if (i < walkers) walker(mesh, n, walks[i % walks.length], i, time.current, floor)
        else { const q = spots[i - walkers]; if (!q) break; still(mesh, n, q, i, time.current, floor + raised(level.id, q)) }
        // About one in three people within 13 m is handed to the detailed model and leaves the simple crowd.
        if (walk && nearby.list.length < MAX_NEAR && hash(i, 21) < 0.34) {
          mesh.getMatrixAt(n, NEAR)
          const x = NEAR.elements[12], north = -NEAR.elements[14], d = Math.hypot(x - me.at[0], north - me.at[1])
          if (d < 13 && d > 1.4) { nearby.list.push({ x, y: NEAR.elements[13], n: north, turn: Math.atan2(-NEAR.elements[2], NEAR.elements[0]) + Math.PI / 2 }); continue }
        }
        n++
      }
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, CAP]} frustumCulled={false} castShadow={false} />
}
const NONE: P[] = []
let busy: LevelId | null = null
function prepare(level: LevelId, zones: Zone[], labels: P[]) { busy = level; const c = plan(level, zones, labels); setTimeout(() => { busy = null }, 250); return c }
const seat = LEVELS.length ? (id: LevelId, p: P) => id === 'TF' && inPoly(p, SEAT) : () => false
const SEAT: P[] = [[-50.9, -23.2], [-25.5, -23.2], [-25.5, -7], [-50.9, -7]]
const raised = (id: LevelId, p: P) => (seat(id, p) ? 1.65 : 0)

const NEAR = new Matrix4()
const M = new Matrix4(), Q = new Quaternion(), UP = new Vector3(0, 1, 0), POS = new Vector3(), SCALE = new Vector3()
function put(mesh: InstancedMesh, n: number, x: number, y: number, north: number, turn: number, size: number) {
  M.compose(POS.set(x, y, -north), Q.setFromAxisAngle(UP, turn), SCALE.set(size, size, size))
  mesh.setMatrixAt(n, M)
}
function walker(mesh: InstancedMesh, n: number, w: Walk, i: number, t: number, y: number) {
  const speed = 0.75 + hash(i, 11) * 0.6, s = (t * speed + hash(i, 12) * w.len * 2) % (w.len * 2), back = s > w.len, d = back ? w.len * 2 - s : s
  let k = 1
  while (k < w.at.length - 1 && w.at[k] < d) k++
  const a = w.pts[k - 1], b = w.pts[k], f = (d - w.at[k - 1]) / Math.max(0.01, w.at[k] - w.at[k - 1]), p = lerp(a, b, f)
  const dir = Math.atan2(b[1] - a[1], b[0] - a[0]) + (back ? Math.PI : 0), side = (hash(i, 13) - 0.5) * 1.6
  put(mesh, n, p[0] - Math.sin(dir) * side, y + Math.abs(Math.sin(t * speed * 4 + i)) * 0.03, p[1] + Math.cos(dir) * side, dir, 0.92 + hash(i, 14) * 0.16)
}
function still(mesh: InstancedMesh, n: number, p: P, i: number, t: number, y: number) {
  const turn = hash(p[0], p[1]) * 6.28 + Math.sin(t * 0.25 + i) * 0.35
  put(mesh, n, p[0], y, p[1], turn, 0.92 + hash(i, 15) * 0.16)
}

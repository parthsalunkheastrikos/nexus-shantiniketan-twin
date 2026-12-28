import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { NeutralToneMapping, PCFShadowMap } from 'three'
import { LEVELS } from '../data/mall'
import { useTwin } from '../state/store'
import { CameraRig, FOV } from './scene/CameraRig'
import { BuildingMotion, LevelMeshes } from './scene/Building'
import { EscalatorSteps } from './scene/EscalatorSteps'
import { Props } from './scene/Props'
import { RoomLoader } from './scene/Rooms'
import { Markers } from './scene/Markers'
import { EntryScene } from './scene/EntryScene'
import { ParkedCars } from './scene/Cars'
import { TileRenderer } from './scene/TileRenderer'
import { Gear } from './scene/Gear'
import { People } from './scene/People'
import { LabelProjector } from './scene/LabelProjector'
import { Walk } from './scene/Walk'
import { Exterior } from './scene/Exterior'
import { Lighting } from './scene/Lighting'
import { Outlines } from './scene/Outline'
import { Route } from './scene/Route'
import { Picker } from './scene/Picker'
import { type TwinGeometry, useGeometry } from './scene/useGeometry'
import { isAwake } from './rig'
import { stats } from './stats'
import type { LevelId, P } from '../data/types'

/** Remembers the last result: geometry is built once, but the canvas renders again on quality changes. */
function memo<A extends object, R>(fn: (a: A) => R) { let k: A | null = null, r: R; return (a: A) => { if (a !== k) { k = a; r = fn(a) } return r } }

const DPR = { high: 1.75, medium: 1.25, low: 1 } as const

export function TwinCanvas() {
  const geo = useGeometry(), quality = useTwin((s) => s.quality)
  return (
    <Canvas frameloop="never" dpr={Math.min(DPR[quality], window.devicePixelRatio)} shadows={{ type: PCFShadowMap }}
      camera={{ fov: FOV, near: 1, far: 900, position: [90, 80, 160] }} tabIndex={0} aria-label="3D model of the mall. Choose a level on the left or search with Ctrl K."
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping, toneMappingExposure: 1 }}>
      <Loop />
      <BuildingMotion />
      <CameraRig />
      <Lighting />
      {LEVELS.map((l) => geo.levels[l.id] && geo.atlas && <LevelMeshes key={l.id} level={l} geo={geo.levels[l.id]!} atlas={geo.atlas} />)}
      {geo.exterior && <><Exterior geo={geo.exterior} /><EscalatorSteps /><Outlines /><Route /><Walk /><LabelProjector /><Gear /><ParkedCars /><EntryScene /><Markers /><RoomLoader /><Props /><TileRenderer /><People labels={labelSpots(geo)} /><Picker /></>}
    </Canvas>
  )
}

/** Points along the names painted on the floor, so that nobody stands on them. */
const labelSpots = memo((geo: TwinGeometry): Partial<Record<LevelId, P[]>> => Object.fromEntries(LEVELS.map((l) => [l.id, [...(geo.levels[l.id]?.labels.values() ?? [])].flatMap((f) => {
  const len = Math.max(...f.lines.map((t) => t.length)) * 0.5 * f.height, out: P[] = [], c = Math.cos(f.angle), s = Math.sin(f.angle), rows = f.lines.length
  for (let x = -len / 2; x <= len / 2; x += 0.9) for (let y = -(rows - 1) / 2; y <= (rows - 1) / 2; y++) out.push([f.at[0] + c * x - s * y * f.height, f.at[1] + s * x + c * y * f.height])
  return out
})])))

/**
 * Full rate while something moves, 30 Hz while only shoppers and escalators do, nothing when the tab is hidden.
 * Also measures frame time and steps the quality down (or once up) so that the laptop on the table stays smooth.
 */
function Loop() {
  const advance = useThree((s) => s.advance), gl = useThree((s) => s.gl)
  const slow = useRef(0), fast = useRef(0)
  useEffect(() => {
    let id = 0, last = 0
    const tick = (now: number) => {
      id = requestAnimationFrame(tick)
      if (document.hidden) return
      const awake = isAwake()
      if (!awake && now - last < 32) return
      stats.sample(now - last, awake)
      last = now
      advance(now / 1000)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [advance])
  useFrame(() => {
    stats.calls = gl.info.render.calls; stats.triangles = gl.info.render.triangles
    const s = useTwin.getState()
    if (!s.autoQuality || !s.ready || !stats.full) return
    const ms = stats.median()
    if (ms > 24) { slow.current++; fast.current = 0 } else { slow.current = 0; if (ms < 9) fast.current++ }
    if (slow.current > 90 && s.quality !== 'low') { useTwin.setState({ quality: s.quality === 'high' ? 'medium' : 'low' }); slow.current = 0; stats.reset() }
    if (fast.current > 400 && s.quality === 'medium') { useTwin.setState({ quality: 'high' }); fast.current = 0; stats.reset() }
  })
  return null
}

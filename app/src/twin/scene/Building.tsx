import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { Group } from 'three'
import { LEVELS } from '../../data/mall'
import { distToEdge, inPoly } from '../../lib/geo'
import { walker } from '../walkControl'
import type { Level } from '../../data/types'
import { useTwin } from '../../state/store'
import { buildDetailSigns, type LevelGeometry } from '../build/level'
import { useDetail } from '../detail'
import type { SignAtlas } from '../materials/atlas'
import { cutDepth, levelMaterials, shared } from '../materials/materials'
import { baked } from '../materials/baked'
import { stepState } from '../materials/stateTexture'
import { reducedMotion } from '../motion'
import { pose, stepRig, detailNow, wake } from '../rig'
import { levelParts } from '../tiles'
import { DetailMeshes } from './DetailLevel'
import { RoomsOn } from './Rooms'

const atriumNear = { value: true }
/** One floor: the plan model for overviews, the Blender model for walking and close looks when its file is there. */
export function LevelMeshes({ level, geo, atlas }: { level: Level; geo: LevelGeometry; atlas: SignAtlas }) {
  const group = useRef<Group>(null), plan = useRef<Group>(null), rich = useRef<Group>(null), names = useRef<Group>(null), lid = useRef<Group>(null)
  const file = useDetail((s) => s.files[level.id]), anchors = useDetail((s) => s.signs[level.id])
  const signs = useMemo(() => (file && anchors ? buildDetailSigns(level, anchors, atlas) : null), [file, anchors, level, atlas])
  useEffect(() => () => { signs?.dispose() }, [signs])
  useEffect(() => {
    if (!group.current || !plan.current) return
    levelParts.set(level.id, { group: group.current, plan: plan.current, rich: rich.current, names: names.current, lid: lid.current })
  }, [file, level])
  const m = levelMaterials(level.id), walking = () => useTwin.getState().view === 'walk'
  useFrame(() => {
    const g = group.current, p = pose[level.id]
    if (!g || !plan.current) return
    const detail = !!file && detailNow(level.id)
    g.visible = p.shown && (!walking() || level.id === walker.level || atriumNear.value)
    g.position.y = level.floor + p.lift
    plan.current.visible = !detail
    if (rich.current) rich.current.visible = detail
    if (names.current) names.current.visible = !walking() && shared.uNames.value > 0.02
    if (lid.current) lid.current.visible = walking()
  })
  return (
    <group ref={group} name={`level_${level.id}`} position-y={level.floor}>
      <group ref={plan}>
        <mesh geometry={geo.floor} material={m.floor} receiveShadow />
        <mesh geometry={geo.solid} material={m.solid} customDepthMaterial={cutDepth} castShadow receiveShadow />
        <mesh geometry={geo.signs} material={m.sign} renderOrder={2} />
        <mesh geometry={geo.glass} material={m.glass} renderOrder={3} />
        {geo.ceiling && <group ref={lid} visible={false}><mesh geometry={geo.ceiling} material={m.ceiling} /></group>}
      </group>
      <group ref={names}><mesh geometry={geo.names} material={m.name} renderOrder={2} /></group>
      <RoomsOn level={level.id} />
      {file && <group ref={rich} visible={false}><DetailMeshes file={file} showCeiling={walking} />{signs && <mesh geometry={signs} material={m.sign} renderOrder={2} />}</group>}
    </group>
  )
}

/** Moves levels, wall cut and object colours. Everything here writes uniforms and matrices, never React state. */
export function BuildingMotion() {
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => { gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true }, [gl])
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.06)
    const walks = useTwin.getState().view === 'walk'
    // Away from the atrium no other floor can be seen, so none is drawn.
    // The openings of the floors above count as well: from the event floor the view goes all the way up.
    atriumNear.value = walks && LEVELS.some((l) => l.voids.some((v) => inPoly(walker.at, v) || distToEdge(walker.at, v) < 15))
    baked.uBaked.value = useTwin.getState().view === 'walk' ? 1 : 0
    if (stepRig(step, reducedMotion())) { gl.shadowMap.needsUpdate = true; wake(200) }
    if (stepState(step, reducedMotion())) wake(120)
  }, -2)
  return null
}

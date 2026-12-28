import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BoxGeometry, InstancedBufferAttribute, type InstancedMesh, MeshStandardMaterial } from 'three'
import { assetForArea, LEVELS } from '../../data/mall'
import type { LevelId } from '../../data/types'
import { live } from '../../server/live'
import { ESCALATORS, type Escalator } from '../build/context'
import { levelUniforms } from '../materials/materials'
import { pose } from '../rig'

const RISE = 0.21, SPEED = 0.45 // metres per second along the step band

/** Steps move in the vertex shader; the CPU only advances one phase per escalator, so a stopped one really stops. */
export function EscalatorSteps() {
  return <>{LEVELS.map((l) => { const e = ESCALATORS.filter((x) => x.from.id === l.id); return e.length ? <Steps key={l.id} level={l.id} list={e} /> : null })}</>
}
function Steps({ level, list }: { level: LevelId; list: Escalator[] }) {
  const ref = useRef<InstancedMesh>(null), phases = useRef(list.map(() => 0))
  const { geometry, material, count, phase, owner, floor } = useMemo(() => {
    const low: number[] = [], span: number[] = [], misc: number[] = [], owner: number[] = []
    list.forEach((e, k) => {
      const run = Math.hypot(e.high[0] - e.low[0], e.high[1] - e.low[1]), n = Math.max(8, Math.round(Math.max((e.y1 - e.y0) / RISE, run / 0.42)))
      for (let i = 0; i < n; i++) {
        low.push(e.low[0], e.y0, -e.low[1]); span.push(e.high[0] - e.low[0], e.y1 - e.y0, -(e.high[1] - e.low[1])); misc.push(i / n, e.width - 0.24, run); owner.push(k)
      }
    })
    const geometry = new BoxGeometry(1, 0.2, 0.4), count = owner.length
    geometry.setAttribute('aLow', new InstancedBufferAttribute(new Float32Array(low), 3)); geometry.setAttribute('aSpan', new InstancedBufferAttribute(new Float32Array(span), 3)); geometry.setAttribute('aMisc', new InstancedBufferAttribute(new Float32Array(misc), 3))
    const phase = new InstancedBufferAttribute(new Float32Array(count), 1)
    geometry.setAttribute('aPhase', phase)
    const material = new MeshStandardMaterial({ color: '#55525a', roughness: 0.55, metalness: 0.4 })
    material.onBeforeCompile = (s) => {
      s.uniforms.uFade = levelUniforms(level).uFade
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aLow, aSpan, aMisc; attribute float aPhase; varying float vEdge, vTop;`)
        .replace('#include <beginnormal_vertex>', `
        vec3 dirH = normalize(vec3(aSpan.x, 0.0, aSpan.z)); vec3 sideH = vec3(-dirH.z, 0.0, dirH.x);
        mat3 basis = mat3(sideH, vec3(0.0, 1.0, 0.0), dirH); vec3 objectNormal = basis * normal;`)
        .replace('#include <begin_vertex>', `
        float t = fract(aMisc.x + aPhase); float flatT = 1.1 / aMisc.z;
        float rise = clamp((t - flatT) / (1.0 - 2.0 * flatT), 0.0, 1.0);
        vec3 transformed = aLow + vec3(aSpan.x * t, aSpan.y * rise - 0.02, aSpan.z * t) + basis * (position * vec3(aMisc.y, 1.0, 1.0));
        vEdge = position.z * sign(aSpan.y + 0.001); vTop = normal.y;`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge, vTop; uniform float uFade;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (uFade < 0.6) discard; float band = 1.0 - smoothstep(0.02, 0.12, fwidth(vEdge)); if (vTop > 0.5 && abs(vEdge) > 0.17) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.7, 0.48, 0.08), band);')
    }
    return { geometry, material, count, phase, owner, floor: list[0].from.floor }
  }, [level, list])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame((_, dt) => {
    const mesh = ref.current
    if (!mesh) return
    mesh.visible = pose[level].fade > 0.6
    mesh.position.y = floor + pose[level].lift
    if (!mesh.visible) return
    list.forEach((e, k) => {
      const id = assetForArea.get(e.area.id), r = id ? live.readings[id] : undefined
      const run = Math.hypot(e.high[0] - e.low[0], e.high[1] - e.low[1])
      if (r?.status === 'running') phases.current[k] = (phases.current[k] + (Math.min(dt, 0.1) * SPEED) / run) % 1
    })
    const a = phase.array as Float32Array
    for (let i = 0; i < a.length; i++) a[i] = phases.current[owner[i]]
    phase.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

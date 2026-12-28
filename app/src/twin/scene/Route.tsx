import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide, type Group, type Mesh, ShaderMaterial, Color, Vector3 } from 'three'
import { levelById } from '../../data/mall'
import type { LevelId, P } from '../../data/types'
import { dist, left, mul, sub, unit } from '../../lib/geo'
import { useTwin } from '../../state/store'
import { pose } from '../rig'
import { reducedMotion } from '../motion'

const material = new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
  uniforms: { uTime: { value: 0 }, uColor: { value: new Color('#7a1f7d') }, uHot: { value: new Color('#f2a93b') } },
  vertexShader: 'attribute float aS; attribute float aSide; varying float vS, vSide; void main(){ vS = aS; vSide = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying float vS, vSide; uniform float uTime; uniform vec3 uColor, uHot;
    void main(){ float edge = smoothstep(1.0, 0.75, abs(vSide)); float f = fract((vS - abs(vSide) * 0.6) / 3.0 - uTime * 0.6);
    float arrow = smoothstep(0.0, 0.08, f) * smoothstep(0.42, 0.34, f); vec3 c = mix(uColor, uHot, arrow); gl_FragColor = vec4(c, edge * 0.92);
    #include <colorspace_fragment>
    }`,
})

/** Walking route as a ribbon on the floor, one piece per level so that it follows levels that lift away. */
export function Route() {
  const path = useTwin((s) => s.focus?.path)
  const pieces = useMemo(() => {
    const out: { level: LevelId; pts: P[]; start: number }[] = []
    let s = 0
    path?.forEach((p, i) => {
      const last = out[out.length - 1], prev = path[i - 1]
      if (prev && prev.level === p.level) s += dist(prev.at, p.at)
      if (last && last.level === p.level) last.pts.push(p.at); else out.push({ level: p.level, pts: [p.at], start: s })
    })
    return out.filter((p) => p.pts.length > 1)
  }, [path])
  const climbs = useMemo(() => (path ?? []).flatMap((p, i, all) => (i && all[i - 1].level !== p.level ? [{ from: all[i - 1], to: p }] : [])), [path])
  useFrame((_, dt) => { if (pieces.length && !reducedMotion()) material.uniforms.uTime.value += dt })
  // Seen from outside the stack, the line must show through the floors above it.
  const exploded = useTwin((s) => s.view === 'exploded')
  material.depthTest = !exploded
  return <>{pieces.map((p, i) => <Ribbon key={`${i}-${exploded}`} {...p} wide={exploded} />)}{climbs.map((c, i) => <Climb key={i} {...c} />)}</>
}
/** Where the route changes floor: a post between the two levels, which follows them while they move apart. */
function Climb({ from, to }: { from: { level: LevelId; at: P }; to: { level: LevelId; at: P } }) {
  const ref = useRef<Mesh>(null), y = (l: LevelId) => levelById.get(l)!.floor + pose[l].lift + 0.3
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const a = V1.set(from.at[0], y(from.level), -from.at[1]), b = V2.set(to.at[0], y(to.level), -to.at[1])
    m.visible = useTwin.getState().view === 'exploded'
    m.position.copy(a).add(b).multiplyScalar(0.5)
    m.scale.set(1, a.distanceTo(b), 1)
    m.quaternion.setFromUnitVectors(UP, b.sub(a).normalize())
  })
  return <mesh ref={ref} renderOrder={6} frustumCulled={false}><cylinderGeometry args={[0.55, 0.55, 1, 8]} /><meshBasicMaterial color="#7a1f7d" depthTest={false} transparent opacity={0.75} toneMapped={false} /></mesh>
}
const V1 = new Vector3(), V2 = new Vector3(), UP = new Vector3(0, 1, 0)

function Ribbon({ level, pts, start, wide }: { level: LevelId; pts: P[]; start: number; wide: boolean }) {
  const ref = useRef<Group>(null)
  const geometry = useMemo(() => {
    const pos: number[] = [], s: number[] = [], side: number[] = [], idx: number[] = [], w = wide ? 1.15 : 0.55
    let run = start
    for (let i = 0; i < pts.length - 1; i++) {
      const d = unit(sub(pts[i + 1], pts[i])), n = mul(left(d), w), len = dist(pts[i], pts[i + 1]), k = pos.length / 3
      for (const [p, r] of [[pts[i], run], [pts[i + 1], run + len]] as [P, number][]) for (const q of [-1, 1]) { pos.push(p[0] + n[0] * q, 0.25, -(p[1] + n[1] * q)); s.push(r); side.push(q) }
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
      run += len
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aS', new BufferAttribute(new Float32Array(s), 1)); g.setAttribute('aSide', new BufferAttribute(new Float32Array(side), 1))
    g.setIndex(idx)
    return g
  }, [pts, start, wide])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame(() => { if (ref.current) { ref.current.position.y = levelById.get(level)!.floor + pose[level].lift; const s = useTwin.getState(); ref.current.visible = pose[level].fade > 0.6 && (s.view !== 'level' || s.level === level) } })
  return <group ref={ref}><mesh geometry={geometry} material={material} renderOrder={6} frustumCulled={false} /></group>
}

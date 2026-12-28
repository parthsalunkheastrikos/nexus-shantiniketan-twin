import { Environment, Lightformer } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BackSide, Color, type DirectionalLight, type HemisphereLight, Mesh, ShaderMaterial, SphereGeometry } from 'three'
import { useTwin } from '../../state/store'
import { shared } from '../materials/materials'
import { shell, wake } from '../rig'
import { sunAt } from '../sun'
import { dayTime } from '../clock'

const sky = new ShaderMaterial({
  side: BackSide, depthWrite: false, depthTest: false, toneMapped: false,
  uniforms: { uTop: { value: new Color() }, uLow: { value: new Color() }, uSun: { value: [0, 1, 0] }, uGlowCol: { value: new Color() }, uPaperMix: { value: 0 }, uPaper: { value: new Color('#f3efe8') } },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
  fragmentShader: `varying vec3 vDir; uniform vec3 uTop, uLow, uSun, uGlowCol, uPaper; uniform float uPaperMix;
    void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);
    vec3 c = mix(uLow, uTop, pow(h, 0.55)); float s = max(dot(d, normalize(uSun)), 0.0);
    c += uGlowCol * (pow(s, 6.0) * 0.25 + pow(s, 220.0) * 0.8);
    c = mix(c, uPaper, uPaperMix); gl_FragColor = vec4(c, 1.0); 
    #include <colorspace_fragment>
    }`,
})
const NIGHT = { top: new Color('#26335f'), low: new Color('#6d6488') }, DUSK = { top: new Color('#5f79ab'), low: new Color('#f0b384') }, DAY = { top: new Color('#6fa6dc'), low: new Color('#e3edf3') }

export function Lighting() {
  const sun = useRef<DirectionalLight>(null), hemi = useRef<HemisphereLight>(null)
  const { scene, gl } = useThree()
  const quality = useTwin((s) => s.quality)
  const dome = useMemo(() => { const m = new Mesh(new SphereGeometry(1, 24, 16), sky); m.frustumCulled = false; m.renderOrder = -10; return m }, [])
  const last = useRef({ hour: -1, inside: -1 })
  useFrame(() => {
    const hour = dayTime(), inside = 1 - shell.fade, l = last.current
    if (Math.abs(hour - l.hour) < 0.02 && Math.abs(inside - l.inside) < 0.002) return
    const jump = Math.abs(hour - l.hour) >= 0.02
    l.hour = hour; l.inside = inside
    const s = sunAt(hour), day = s.day, dusk = s.dusk
    const u = sky.uniforms
    u.uTop.value.copy(NIGHT.top).lerp(DUSK.top, Math.min(1, dusk + day)).lerp(DAY.top, day)
    u.uLow.value.copy(NIGHT.low).lerp(DUSK.low, Math.min(1, dusk + day)).lerp(DAY.low, day)
    u.uSun.value = s.dir
    u.uGlowCol.value.set('#ffcf95').multiplyScalar(Math.min(1, dusk + day * 0.7))
    u.uPaperMix.value = inside
    // Inside, the model sits on paper under steady studio light: names must stay readable at night too.
    const walk = useTwin.getState().view === 'walk'
    if (sun.current) {
      const d = inside > 0.5 ? [0.42, 0.86, 0.5] : s.dir
      sun.current.position.set(d[0] * 220, d[1] * 220, d[2] * 220)
      sun.current.intensity = walk ? 0.25 : inside > 0.5 ? 1.85 : 0.95 * (1 - day) + 2.7 * day + 0.6 * dusk * (1 - day)
      sun.current.color.set(inside > 0.5 ? '#fff6ea' : day < 0.05 ? '#b9c8f2' : dusk > 0.3 && day < 0.7 ? '#ffc793' : '#fff4e2')
    }
    if (hemi.current) hemi.current.intensity = walk ? 1.5 : inside > 0.5 ? 0.55 : 0.75 - 0.07 * day
    scene.environmentIntensity = walk ? 0.75 : inside > 0.5 ? 0.56 : 0.5 + 0.16 * day
    shared.uGlow.value = inside > 0.5 ? 0.75 : 0.08 + 1.5 * (1 - day)
    if (jump || inside === 0 || inside === 1) { gl.shadowMap.needsUpdate = true; wake(100) }
  })
  const map = quality === 'high' ? 4096 : 2048
  return (
    <>
      <primitive object={dome} />
      <hemisphereLight ref={hemi} args={['#ffffff', '#cdbfae', 0.5]} />
      <directionalLight key={map} ref={sun} castShadow={quality !== 'low'} shadow-mapSize={[map, map]} shadow-bias={-0.0004} shadow-normalBias={0.12} shadow-radius={3}
        shadow-camera-left={-125} shadow-camera-right={125} shadow-camera-top={120} shadow-camera-bottom={-110} shadow-camera-near={20} shadow-camera-far={460} />
      <Environment frames={1} resolution={128}>
        <color attach="background" args={['#cfd4d8']} />
        <Lightformer form="rect" intensity={2.2} position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[16, 16, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.6} position={[-10, 3, 6]} rotation-y={Math.PI / 2} scale={[10, 6, 1]} color="#fff0dc" />
        <Lightformer form="rect" intensity={1.1} position={[10, 3, -4]} rotation-y={-Math.PI / 2} scale={[10, 6, 1]} color="#dfe9f5" />
        <Lightformer form="rect" intensity={0.5} position={[0, -8, 0]} rotation-x={-Math.PI / 2} scale={[20, 20, 1]} color="#d8cbbb" />
      </Environment>
    </>
  )
}

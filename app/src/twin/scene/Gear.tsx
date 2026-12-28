import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, type Group, LinearFilter, type Points, RedFormat, ShaderMaterial, Color } from 'three'
import { assetObjects, LEVELS } from '../../data/mall'
import type { Level } from '../../data/types'
import { useTwin } from '../../state/store'
import { assetHeight, pinned, shownAssets } from '../assetPick'
import { ICON_COLS, ICON_ROWS, iconCanvas, iconIndex } from '../build/assetIcons'
import { buildGear } from '../build/gear'
import { cutDepth, levelMaterials, shared } from '../materials/materials'
import { pose } from '../rig'
import { overlays } from '../tiles'

const pins = new ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  uniforms: { uState: shared.uState, uIcons: { value: null }, uPx: { value: 1 }, uFade: { value: 1 }, uInk: { value: new Color('#43184a') }, uSheet: { value: new Color('#fdfbf7') } },
  vertexShader: `attribute float aObj; attribute vec2 aPin; uniform sampler2D uState; uniform float uPx; varying vec4 vTint; varying float vIcon, vSize;
    void main(){ vTint = texelFetch(uState, ivec2(int(aObj + 0.5), 0), 0); vec4 f = texelFetch(uState, ivec2(int(aObj + 0.5), 1), 0);
    vIcon = aPin.x; vSize = aPin.y * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = vSize;
    if (f.b > 0.5 || f.a > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
  fragmentShader: `varying vec4 vTint; varying float vIcon, vSize; uniform sampler2D uIcons; uniform vec3 uInk, uSheet; uniform float uFade;
    void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p), aa = 2.5 / vSize; float a = 1.0 - smoothstep(1.0 - aa, 1.0, d); if (a * uFade < 0.02) discard;
    vec3 fill = mix(uInk, vTint.rgb, vTint.a); vec3 c = mix(fill, uSheet, smoothstep(1.0 - 5.0 / vSize - aa, 1.0 - 5.0 / vSize, d));
    if (vSize > 16.0) { vec2 g = vec2(mod(vIcon, ${ICON_COLS}.0), floor(vIcon / ${ICON_COLS}.0)); vec2 q = clamp(gl_PointCoord * 1.3 - 0.15, 0.0, 1.0); float i = texture2D(uIcons, vec2((g.x + q.x) / ${ICON_COLS}.0, 1.0 - (g.y + q.y) / ${ICON_ROWS}.0)).r; c = mix(c, uSheet, smoothstep(0.3, 0.75, i)); }
    gl_FragColor = vec4(c, a * uFade);
    #include <colorspace_fragment>
    }`,
})

/** Field of view of one camera at a time: 517 wedges at once say nothing. The own-light flag switches a wedge on. */
const wedge = new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
  uniforms: { uState: shared.uState, uCol: { value: new Color('#8d2f90') } },
  vertexShader: 'attribute float aObj; uniform sampler2D uState; varying vec2 vP; varying float vOn; void main(){ vec4 f = texelFetch(uState, ivec2(int(aObj + 0.5), 1), 0); vOn = f.b > 0.5 ? 0.0 : f.g; vP = uv; gl_Position = vOn < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 uCol; varying vec2 vP; varying float vOn; void main(){ gl_FragColor = vec4(uCol, vOn * mix(0.55, 0.12, vP.x));
    #include <colorspace_fragment>
    }`,
})

export function Gear() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const t = new CanvasTexture(iconCanvas())
    t.format = RedFormat; t.minFilter = t.magFilter = LinearFilter; t.generateMipmaps = false
    pins.uniforms.uIcons.value = t
    return () => t.dispose()
  }, [])
  useFrame(() => { pins.uniforms.uPx.value = gl.getPixelRatio() })
  return <>{LEVELS.map((l) => <LevelGear key={l.id} level={l} />)}</>
}

function LevelGear({ level }: { level: Level }) {
  const group = useRef<Group>(null), dots = useRef<Points>(null)
  const { gear, cones, points, list } = useMemo(() => {
    const list = assetObjects.filter((o) => o.level === level.id), built = buildGear(level, list.map((o) => o.asset))
    const pos: number[] = [], obj: number[] = [], pin: number[] = []
    for (const o of list) { pos.push(o.at[0], assetHeight(o.asset) - level.floor + (o.asset.type === 'camera' ? 0.2 : 1.2), -o.at[1]); obj.push(o.idx); pin.push(iconIndex(o.asset.type), o.asset.type === 'camera' ? 11 : 26) }
    const points = new BufferGeometry()
    points.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); points.setAttribute('aObj', new BufferAttribute(new Float32Array(obj), 1)); points.setAttribute('aPin', new BufferAttribute(new Float32Array(pin), 2))
    return { gear: built.gear.empty ? null : built.gear.build(), cones: built.cones.empty ? null : built.cones.build(true), points, list }
  }, [level])
  useEffect(() => () => { gear?.dispose(); cones?.dispose(); points.dispose() }, [gear, cones, points])
  const m = levelMaterials(level.id)
  useFrame(() => {
    const g = group.current, p = pose[level.id], s = useTwin.getState()
    if (!g) return
    const any = list.some((o) => shownAssets.has(o.id))
    g.visible = any && p.fade > 0.3 && s.view !== 'exterior'
    g.position.y = level.floor + p.lift
    // Pins belong to the floor being looked at; other floors would only add noise.
    if (dots.current) dots.current.visible = s.view !== 'walk' && (s.view === 'exploded' || s.level === level.id) && list.some((o) => pinned.has(o.id))
  })
  return (
    <group ref={group} name={`gear_${level.id}`}>
      {gear && <mesh geometry={gear} material={m.solid} customDepthMaterial={cutDepth} />}
      {cones && <mesh ref={(p) => { if (p) overlays.add(p) }} geometry={cones} material={wedge} renderOrder={5} />}
      <points ref={(p) => { dots.current = p as Points | null; if (p) overlays.add(p) }} geometry={points} material={pins} renderOrder={8} frustumCulled={false} />
    </group>
  )
}

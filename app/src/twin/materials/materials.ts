import {
  Color, DataTexture, FrontSide, DoubleSide, LinearFilter, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, RGFormat,
  UnsignedByteType, Vector4, type IUniform, type Material, type Texture, type WebGLProgramParametersWithUniforms,
} from 'three'
import type { LevelId } from '../../data/types'
import { stateTexture } from './stateTexture'
import { FLOOR_AFTER, FLOOR_COLOR, FLOOR_PARS, FRAG_FADE, FRAG_PARS, FRAG_TINT, VERT_CUT, VERT_HIDE, VERT_PARS } from './shaders'

/** Uniforms shared by the whole building. Written by the render loop, never by React. */
export const shared = {
  uState: { value: stateTexture } as IUniform<Texture>,
  uCut: { value: 2.3 },
  uSink: { value: 0 },
  /** strength of the names painted on the floors */ uNames: { value: 1 },
  /** object index of the selection, or -1 */ uSel: { value: -1 },
  /** strength of signs, coves and screens */ uGlow: { value: 1 },
  uPaper: { value: new Color('#efeae3') },
  uTime: { value: 0 },
}

const blank = new DataTexture(new Uint8Array([0, 0]), 1, 1, RGFormat, UnsignedByteType)
blank.needsUpdate = true
const white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
white.needsUpdate = true

export interface LevelUniforms {
  uFade: IUniform<number>; uAo: IUniform<Texture>; uAoRect: IUniform<Vector4>
  uHeat: IUniform<Texture>; uHeatRect: IUniform<Vector4>; uHeatMix: IUniform<number>
}
const perLevel = new Map<string, LevelUniforms>()
export function levelUniforms(id: string): LevelUniforms {
  let u = perLevel.get(id)
  if (!u) perLevel.set(id, (u = {
    uFade: { value: 1 }, uAo: { value: white }, uAoRect: { value: new Vector4(0, 0, 1, 1) },
    uHeat: { value: blank }, uHeatRect: { value: new Vector4(0, 0, 1, 1) }, uHeatMix: { value: 0 },
  }))
  return u
}

export function setHeat(id: LevelId, cols: number, rows: number, origin: [number, number], cell: number, values: (number | null)[], max: number) {
  const data = new Uint8Array(cols * rows * 2)
  values.forEach((v, i) => { data[i * 2] = v === null ? 0 : Math.min(255, (v / Math.max(max, 1e-6)) * 255); data[i * 2 + 1] = v === null ? 0 : 255 })
  const t = new DataTexture(data, cols, rows, RGFormat, UnsignedByteType)
  t.minFilter = t.magFilter = LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  const u = levelUniforms(id)
  if (u.uHeat.value !== blank) u.uHeat.value.dispose()
  u.uHeat.value = t
  u.uHeatRect.value.set(origin[0], origin[1], 1 / (cols * cell), 1 / (rows * cell))
}

type Patch = (s: WebGLProgramParametersWithUniforms) => void
function inject(m: Material, key: string, patch: Patch) {
  m.onBeforeCompile = patch
  m.customProgramCacheKey = () => key
}

function patchStandard(m: MeshStandardMaterial, id: string, floor: boolean, sign?: { value: Texture }, names = false) {
  const u = levelUniforms(id)
  inject(m, `twin-${floor ? 'floor' : names ? 'name' : sign ? 'sign' : 'solid'}`, (s) => {
    Object.assign(s.uniforms, shared, u, sign ? { uAtlas: sign } : {})
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}${sign ? 'attribute vec2 uv2s; varying vec2 vUvS;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_CUT}${sign ? 'vUvS = uv;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_HIDE}`)
      .replace('attribute vec2 uv2s; ', '')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}${floor ? FLOOR_PARS : ''}${sign ? 'uniform sampler2D uAtlas; varying vec2 vUvS; uniform float uNames;' : ''}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FRAG_FADE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${floor ? FLOOR_COLOR : ''}${sign ? `diffuseColor.a *= smoothstep(0.25, 0.7, texture2D(uAtlas, vUvS).r)${names ? ' * uNames' : ''}; if (diffuseColor.a < 0.03) discard; diffuseColor.rgb = mix(diffuseColor.rgb, uPaper, vFlags.r * 0.45);` : FRAG_TINT}${floor ? FLOOR_AFTER : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', floor
        ? 'totalEmissiveRadiance += vTint.rgb * vFlags.g * 0.5;'
        : 'totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * uGlow * (1.0 - vFlags.r * 0.7) + vTint.rgb * vFlags.g * 0.6;')
  })
  return m
}

export interface LevelMaterials { floor: MeshStandardMaterial; solid: MeshStandardMaterial; glass: MeshStandardMaterial; sign: MeshStandardMaterial; name: MeshStandardMaterial; ceiling: MeshStandardMaterial }
const materials = new Map<string, LevelMaterials>()
export const atlasUniform = { value: white as Texture }

export function levelMaterials(id: string): LevelMaterials {
  let m = materials.get(id)
  if (m) return m
  m = {
    floor: patchStandard(new MeshStandardMaterial({ vertexColors: true, side: FrontSide }), id, true),
    solid: patchStandard(new MeshStandardMaterial({ vertexColors: true }), id, false),
    ceiling: patchStandard(new MeshStandardMaterial({ vertexColors: true }), id, false),
    glass: patchStandard(new MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide }), id, false),
    sign: patchStandard(new MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), id, false, atlasUniform),
    name: patchStandard(new MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), id, false, atlasUniform, true),
  }
  materials.set(id, m)
  return m
}

/** Shadows must follow the wall cut as well. */
export const cutDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
inject(cutDepth, 'twin-depth', (s) => {
  Object.assign(s.uniforms, shared)
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_CUT}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_HIDE}`)
})

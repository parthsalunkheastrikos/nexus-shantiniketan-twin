import { DataTexture, type IUniform, LinearFilter, type Texture } from 'three'

export interface BakedUniforms { uLm: IUniform<Texture>; /** 0 until the map of this level is there */ uLmScale: IUniform<number> }
const map = new Map<string, BakedUniforms>()
export function bakedUniforms(id: string): BakedUniforms {
  let u = map.get(id)
  if (!u) {
    const t = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true
    map.set(id, (u = { uLm: { value: t }, uLmScale: { value: 0 } }))
  }
  return u
}
/** 1 while the building is seen from inside with its ceilings on: only then is the baked light true. */
export const baked = { uBaked: { value: 0 } }

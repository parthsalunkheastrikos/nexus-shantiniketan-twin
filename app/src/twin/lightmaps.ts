import { SRGBColorSpace, TextureLoader } from 'three'
import type { LevelId } from '../data/types'
import { useTwin } from '../state/store'
import { exists } from './detail'
import { bakedUniforms } from './materials/baked'
import { wake } from './rig'

let started = false
/**
 * Baked light for the Blender floors: 2 MB to fetch and about 110 MB on the graphics card for all seven.
 * So it is fetched when someone first starts to walk, one floor after another, and not at all on low quality.
 */
export async function loadLightmaps(first: LevelId) {
  if (started || useTwin.getState().quality === 'low') return
  started = true
  if (!(await exists('/lightmaps/lightmaps.json'))) return
  const list = (await (await fetch('/lightmaps/lightmaps.json')).json()) as Record<LevelId, { file: string; scale: number }>
  const loader = new TextureLoader(), ids = Object.keys(list) as LevelId[]
  for (const id of [first, ...ids.filter((x) => x !== first)]) {
    try {
      const t = await loader.loadAsync(`/${list[id].file}`)
      t.flipY = false; t.colorSpace = SRGBColorSpace; t.generateMipmaps = false
      const u = bakedUniforms(id)
      u.uLm.value.dispose(); u.uLm.value = t; u.uLmScale.value = list[id].scale
      wake(300)
    } catch { /* this floor keeps the ordinary light */ }
  }
}
export function bindLightmaps() {
  const check = () => { const s = useTwin.getState(); if (s.view === 'walk') void loadLightmaps(s.level) }
  check()
  return useTwin.subscribe((s, p) => { if (s.view !== p.view) check() })
}

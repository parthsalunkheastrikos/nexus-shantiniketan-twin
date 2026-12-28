import { useEffect, useState } from 'react'
import { LEVELS } from '../../data/mall'
import type { LevelId } from '../../data/types'
import { useTwin } from '../../state/store'
import { buildExterior, EXTERIOR_WORDS, type ExteriorGeometry } from '../build/exterior'
import { atlasWords, buildLevel, type LevelGeometry } from '../build/level'
import { loadFonts, SignAtlas } from '../materials/atlas'
import { atlasUniform } from '../materials/materials'
import { loadDetails } from '../detail'
import { wake } from '../rig'

export interface TwinGeometry { levels: Partial<Record<LevelId, LevelGeometry>>; exterior: ExteriorGeometry | null; atlas: SignAtlas | null }
export const progress = { done: 0, total: LEVELS.length + 1 }

const breathe = () => new Promise((r) => setTimeout(r, 0))

/** Builds the mall from mall.json, one level per task so that the loading screen stays alive. */
export function useGeometry(): TwinGeometry {
  const [geo, setGeo] = useState<TwinGeometry>({ levels: {}, exterior: null, atlas: null })
  useEffect(() => {
    let live = true
    void (async () => {
      await loadFonts()
      const words = atlasWords()
      const atlas = new SignAtlas([...words.latin, ...EXTERIOR_WORDS.latin], [...words.kannada, ...EXTERIOR_WORDS.kannada])
      atlasUniform.value = atlas.texture
      await breathe()
      if (!live) return
      const exterior = buildExterior(atlas), levels: TwinGeometry['levels'] = {}
      for (const l of LEVELS) {
        if (!live) return
        levels[l.id] = buildLevel(l, atlas)
        progress.done++
        await breathe()
      }
      if (!live) return
      setGeo({ levels, exterior, atlas })
      useTwin.setState({ ready: true })
      wake(3000)
      void loadDetails(useTwin.getState().level)
    })()
    return () => { live = false }
  }, [])
  return geo
}

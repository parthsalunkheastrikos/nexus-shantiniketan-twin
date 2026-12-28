import { create } from 'zustand'
import { LEVEL_IDS } from '../data/mall'
import type { LevelId } from '../data/types'
import { api } from '../server/client'
import { useLive } from '../server/liveStore'
import type { Heatmap } from '../server/types'
import { useTwin } from '../state/store'
import { levelUniforms, setHeat } from './materials/materials'
import { wake } from './rig'

/** Top of the colour scale, in people per 4 x 4 m cell. Shared by all floors shown, so colours compare. */
export const useHeat = create<{ top: number }>()(() => ({ top: 0 }))
const last = new Map<LevelId, Heatmap>()

/** Fetches heatmaps while the crowd layer is on, and fades the paint in and out. */
export function bindHeat() {
  let timer = 0, stopped = false
  const wanted = (): LevelId[] => { const s = useTwin.getState(); return s.mode !== 'crowd' || s.view === 'exterior' ? [] : s.view === 'exploded' ? LEVEL_IDS.filter((l) => l !== 'RF') : s.level === 'RF' ? [] : [s.level] }
  const load = async () => {
    clearTimeout(timer)
    const ids = wanted()
    if (ids.length && useLive.getState().link === 'live') {
      try {
        const maps = await Promise.all(ids.map((l) => api.heatmap(l)))
        if (stopped) return
        const values = maps.flatMap((m) => m.values.filter((v): v is number => v !== null && v > 0.2)).sort((a, b) => a - b)
        const top = Math.max(4, Math.ceil(values[Math.floor(values.length * 0.97)] ?? 4))
        for (const m of maps) { last.set(m.level, m); setHeat(m.level, m.cols, m.rows, m.origin, m.cell, m.values, top) }
        useHeat.setState({ top })
      } catch { /* the status line already says that the simulator is away; the next round retries */ }
    }
    for (const l of LEVEL_IDS) levelUniforms(l).uHeatMix.value = ids.includes(l) && last.has(l) ? 1 : 0
    wake(300)
    if (!stopped && ids.length) timer = window.setTimeout(load, 5000)
  }
  const off = useTwin.subscribe((s, p) => { if (s.mode !== p.mode || s.level !== p.level || s.view !== p.view) void load() })
  const offLive = useLive.subscribe((s, p) => { if (s.link !== p.link) void load() })
  void load()
  return () => { stopped = true; clearTimeout(timer); off(); offLive() }
}

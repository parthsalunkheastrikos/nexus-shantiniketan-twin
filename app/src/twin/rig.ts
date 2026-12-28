import { LEVELS, levelIndex } from '../data/mall'
import type { LevelId } from '../data/types'
import { useTwin, type TwinState } from '../state/store'
import { levelContext, SHOP } from './build/context'
import { levelUniforms, shared } from './materials/materials'
import type { PickLevel } from './pick'

/** Where every level is right now. Mutated by the frame loop only. */
export interface LevelPose { id: LevelId; lift: number; fade: number; shown: boolean }
export const pose: Record<LevelId, LevelPose> = Object.fromEntries(LEVELS.map((l) => [l.id, { id: l.id, lift: 0, fade: 0, shown: false }])) as Record<LevelId, LevelPose>
/** `modelled`: the Blender exterior is loaded and brings its own roof. */
export const shell = { fade: 1, modelled: false }
export const cut = { value: 2.3, sink: 0 }
/** Written by the camera rig: how far away the model is looked at from. */
export const eye = { distance: 100 }
export const EXPLODE_GAP = 15
const FULL = 5.4, SINK = 2.75
/** From far away walls are a low plan relief; close up they rise and the shopfronts come out of the floor. */
const nearness = () => { const t = Math.min(1, Math.max(0, (100 - eye.distance) / 45)); return t * t * (3 - 2 * t) }

let awakeUntil = 0
/** Ask for frames for a while. The loop sleeps when nobody asks. */
export function wake(ms = 400) { awakeUntil = Math.max(awakeUntil, performance.now() + ms) }
export const isAwake = () => performance.now() < awakeUntil
useTwin.subscribe(() => wake(1600))

export function targetPose(s: Pick<TwinState, 'view' | 'level'> & { mode?: TwinState['mode'] }, id: LevelId) {
  const i = levelIndex(id), sel = levelIndex(s.level)
  if (s.view === 'exterior') return { lift: 0, fade: id === 'RF' && !shell.modelled ? 1 : 0 }
  // Comparing parking levels: the two floors without bays only stand in the way.
  if (s.view === 'exploded') return { lift: (i - 3) * EXPLODE_GAP, fade: s.mode === 'parking' && i > 4 ? 0 : 1 }
  if (s.view === 'walk') return { lift: 0, fade: 1 }
  return i <= sel ? { lift: 0, fade: 1 } : { lift: 16 + (i - sel) * 5, fade: 0 }
}

const ease = (from: number, to: number, dt: number, rate: number) => (Math.abs(to - from) < 0.002 ? to : from + (to - from) * (1 - Math.exp(-dt * rate)))

/** Advances the building towards its target. Returns true while it is still moving. */
export function stepRig(dt: number, instant: boolean) {
  const s = useTwin.getState(), d = instant ? 10 : dt
  let moving = false
  for (const l of LEVELS) {
    const p = pose[l.id], t = targetPose(s, l.id)
    const lift = ease(p.lift, t.lift, d, 4.2), fade = ease(p.fade, t.fade, d, t.fade ? 5 : 7)
    moving ||= lift !== p.lift || fade !== p.fade
    p.lift = lift; p.fade = fade; p.shown = fade > 0.01
    levelUniforms(l.id).uFade.value = fade
  }
  const out = s.view === 'exterior' ? 1 : 0, sf = ease(shell.fade, out, d, 5)
  const whole = s.view === 'walk' || s.view === 'exterior', n = s.view === 'exploded' ? 0 : nearness()
  const c = ease(cut.value, whole ? FULL : 1.15 + 1.25 * n, d, 5), sink = ease(cut.sink, whole ? 0 : SINK * (1 - n), d, 5)
  moving ||= sf !== shell.fade || c !== cut.value || sink !== cut.sink
  shell.fade = sf
  levelUniforms('EXT').uFade.value = sf
  cut.value = c
  cut.sink = sink
  shared.uCut.value = c > 5.3 ? 99 : c
  shared.uSink.value = sink
  // Close up, the fascia signs take over from the names on the floor.
  shared.uNames.value = s.view === 'level' ? Math.min(1, Math.max(0, (eye.distance - 62) / 22)) : 1
  return moving
}

export const floorY = (id: LevelId) => LEVELS[levelIndex(id)].floor + pose[id].lift
export function pickLevels(): PickLevel[] {
  return LEVELS.filter((l) => pose[l.id].fade > 0.6).map((l) => ({ ctx: levelContext(l), y: floorY(l.id), cut: Math.min(cut.value > 5.3 ? 99 : cut.value, (l.height || 3.4) - 0.6), front: SHOP.top - cut.sink }))
}
/** Floor heights at rest for the current view, for planning a flight before the levels have arrived. */
export const restY = (s: Pick<TwinState, 'view' | 'level'>, id: LevelId) => LEVELS[levelIndex(id)].floor + targetPose(s, id).lift

/** Whether a floor shows its Blender model right now. The overview keeps the plan model: it is clearer from above and cheaper. */
export const detailOverride = { always: typeof location !== 'undefined' && new URLSearchParams(location.search).has('detail') }
export function detailNow(id: LevelId) {
  const s = useTwin.getState()
  if (detailOverride.always) return s.view !== 'exploded'
  return s.view === 'walk' || (s.view === 'level' && s.level === id && eye.distance < 60)
}

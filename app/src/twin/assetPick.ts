import { type Camera, Vector3 } from 'three'
import { assetObjects } from '../data/mall'
import type { Asset } from '../data/types'
import { useTwin } from '../state/store'
import { type PickLevel, visible, type Vec3 } from './pick'
import { pose } from './rig'

/** Ids drawn right now, and the part of them that also carries a pin. Written by the painter. */
export const shownAssets = new Set<string>()
export const pinned = new Set<string>()
export const assetHeight = (a: Asset) => a.h + (['camera', 'signage', 'ahu', 'fcu'].includes(a.type) ? 0 : 1)

const v = new Vector3()
/** Small things need a forgiving target: the closest pin under the pointer wins, or the closest visible body when walking. */
export function assetNear(x: number, y: number, camera: Camera, size: { width: number; height: number }, levels: PickLevel[]): string | null {
  const s = useTwin.getState(), near: { id: string; d: number; at: Vec3 }[] = [], walk = s.view === 'walk'
  if (s.view === 'exterior') return null
  for (const o of assetObjects) {
    if (!shownAssets.has(o.id) || (!walk && !pinned.has(o.id)) || pose[o.level].fade < 0.6 || (s.view === 'level' && s.level !== o.level)) continue
    const lift = walk ? 0 : o.asset.type === 'camera' ? 0.2 : 1.2, at: Vec3 = [o.at[0], assetHeight(o.asset) + pose[o.level].lift + lift, -o.at[1]]
    v.set(...at).project(camera)
    if (v.z > 1) continue
    const d = Math.hypot((v.x * 0.5 + 0.5) * size.width - x, (0.5 - v.y * 0.5) * size.height - y)
    if (d < (walk ? 30 : o.asset.type === 'camera' ? 9 : 14)) near.push({ id: o.id, d, at })
  }
  near.sort((a, b) => a.d - b.d)
  if (!walk) return near[0]?.id ?? null
  const eye = camera.getWorldPosition(new Vector3()).toArray() as Vec3
  return near.find((n) => visible(eye, n.at, levels, 1.2))?.id ?? null
}

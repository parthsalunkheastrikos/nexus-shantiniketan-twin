import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import { Vector3 } from 'three'
import { levelById } from '../../data/mall'
import { useTwin } from '../../state/store'
import { insets } from '../insets'
import type { MapLabel } from '../mapLabels'
import { visible, type Vec3 } from '../pick'
import { pickLevels, pose } from '../rig'

export const labelNodes = new Map<string, { el: HTMLElement; label: MapLabel; hidden?: boolean }>()
const v = new Vector3(), eye = new Vector3()

/** Places the DOM labels. A label is dropped when a more important one, a panel or a wall is in its way. */
export function LabelProjector() {
  const { camera, size } = useThree(), tick = useRef(0)
  useFrame(() => {
    if (!labelNodes.size) return
    const check = tick.current++ % 6 === 0, levels = check ? pickLevels() : [], taken: [number, number, number, number][] = []
    camera.getWorldPosition(eye)
    const view = useTwin.getState().view, exterior = view === 'exterior', from = eye.toArray() as Vec3
    for (const node of [...labelNodes.values()].sort((a, b) => a.label.rank - b.label.rank)) {
      const { label: l, el } = node, p = pose[l.level], y = levelById.get(l.level)!.floor + p.lift + l.y
      const at: Vec3 = [l.at[0], y, -l.at[1]]
      v.set(...at).project(camera)
      const w = el.offsetWidth, h = el.offsetHeight, x = (v.x * 0.5 + 0.5) * size.width, top = (0.5 - v.y * 0.5) * size.height - h - 4
      const x0 = l.right ? x + 14 : x - w / 2, box: [number, number, number, number] = [x0, l.right ? top + h / 2 : top, x0 + w, (l.right ? top + h / 2 : top) + h]
      if (check) node.hidden = view === 'level' && l.rank > 1 && !visible(from, at, levels, 3)
      const ok = v.z < 1 && (exterior || p.fade > 0.6) && !node.hidden && box[0] > insets.left && box[2] < size.width - Math.max(8, insets.right) && box[1] > insets.top && box[3] < size.height - 8
        && taken.every((t) => box[2] + 4 < t[0] || box[0] - 4 > t[2] || box[3] + 3 < t[1] || box[1] - 3 > t[3])
      if (ok) taken.push(box)
      el.style.opacity = ok ? '1' : '0'
      el.style.pointerEvents = ok ? 'auto' : 'none'
      if (ok || el.style.transform === '') el.style.transform = `translate(${Math.round(box[0])}px, ${Math.round(box[1])}px)`
    }
  })
  return null
}

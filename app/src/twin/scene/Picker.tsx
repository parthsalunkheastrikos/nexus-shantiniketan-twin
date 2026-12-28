import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { Raycaster, Vector2 } from 'three'
import { assetForArea, objectById } from '../../data/mall'
import { goLevel, select, setHovered, useTwin } from '../../state/store'
import { assetNear } from '../assetPick'
import { dragMoves, hitShell } from '../nav/context'
import { gesture } from '../nav/input'
import { pickRay, type Vec3 } from '../pick'
import { pickLevels, wake } from '../rig'
import { walker, walkTo } from '../walkControl'

const DRAG = 5
const FLOOR = new Set(['passage', 'bridge', 'lobby', 'outdoor', 'ramp', 'parking'])
/** Pointer position for the hover card, in CSS pixels. */
export const pointer = { x: 0, y: 0 }

/** Hover and click for everything in the building. */
export function Picker() {
  const { gl, camera, size } = useThree()
  useEffect(() => {
    const el = gl.domElement, ray = new Raycaster(), v = new Vector2()
    let down: { x: number; y: number } | null = null, queued = 0
    const cast = (e: PointerEvent | MouseEvent) => {
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
      camera.updateMatrixWorld()
      ray.setFromCamera(v.set((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1), camera)
      return { x, y, o: ray.ray.origin.toArray() as Vec3, d: ray.ray.direction.toArray() as Vec3 }
    }
    const hitAt = (e: MouseEvent) => { const c = cast(e); return pickRay(c.o, c.d, pickLevels()) }
    const assetHit = (e: MouseEvent) => { const c = cast(e); return assetNear(c.x, c.y, camera, size, pickLevels()) }
    const shellAt = (e: MouseEvent) => { const c = cast(e); return hitShell(c.o, c.d)?.level }
    const resolve = (e: PointerEvent | MouseEvent): string | null => {
      const asset = assetHit(e)
      if (asset) return asset
      const hit = hitAt(e), id = hit?.id ? (assetForArea.get(hit.id) ?? hit.id) : null, area = id ? objectById.get(id) : undefined
      // Open floor is for moving about: it does not answer to hover or click.
      return area?.kind === 'area' && FLOOR.has(area.area.kind) ? null : id
    }
    const hover = (e: PointerEvent) => {
      pointer.x = e.clientX; pointer.y = e.clientY
      if (queued || e.buttons || gesture.dragging || useTwin.getState().view === 'exterior') return
      queued = requestAnimationFrame(() => {
        queued = 0
        const id = resolve(e)
        el.style.cursor = id ? 'pointer' : dragMoves() ? 'grab' : ''
        setHovered(id)
      })
    }
    const press = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY } }
    const release = (e: PointerEvent) => {
      const click = down && e.button === 0 && !gesture.dragging && Math.hypot(e.clientX - down.x, e.clientY - down.y) < DRAG
      down = null
      if (!click) return
      wake()
      const s = useTwin.getState()
      if (s.view === 'exterior') { const f = shellAt(e); if (f) goLevel(f); return }
      if (s.view === 'walk') {
        const h = hitAt(e)
        // The floor is for walking; counters, shopfronts and walls answer with their panel.
        if (h && h.floor && h.level === walker.level && !assetHit(e)) { walkTo(walker.level, walker.at, [h.point[0], -h.point[2]]); return }
      }
      const id = resolve(e)
      if (id) select(id, s.view !== 'walk')
      else if (s.selected) useTwin.setState({ selected: null, focus: null })
    }
    const leave = () => { setHovered(null) }
    el.addEventListener('pointermove', hover); el.addEventListener('pointerdown', press); el.addEventListener('pointerup', release); el.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(queued)
      el.removeEventListener('pointermove', hover); el.removeEventListener('pointerdown', press); el.removeEventListener('pointerup', release); el.removeEventListener('pointerleave', leave)
    }
  }, [gl, camera, size])
  return null
}

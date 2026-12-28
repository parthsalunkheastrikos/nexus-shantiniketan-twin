import { useEffect, useRef } from 'react'
import { NAME_KN } from '../data/kannada'
import { levelById, objectById } from '../data/mall'
import { useTwin } from '../state/store'
import { CATEGORY } from '../twin/build/palette'
import { pointer } from '../twin/scene/Picker'

/** Name tag that follows the pointer. Moved by hand so that hovering never re-renders the page. */
export function HoverCard() {
  const id = useTwin((s) => s.hovered), ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!id) return
    const place = () => {
      const el = ref.current
      if (!el) return
      const w = el.offsetWidth, x = Math.min(pointer.x + 16, innerWidth - w - 8), y = pointer.y > innerHeight - 110 ? pointer.y - 78 : pointer.y + 18
      el.style.transform = `translate(${x}px, ${y}px)`
    }
    place()
    addEventListener('pointermove', place)
    return () => removeEventListener('pointermove', place)
  }, [id])
  const o = id ? objectById.get(id) : undefined
  if (!o) return null
  const kn = o.kind === 'unit' ? NAME_KN[o.unit.name] : undefined
  const line = o.kind === 'unit' ? [o.unit.unitNo, CATEGORY[o.unit.category].label, o.unit.status === 'operational' ? null : STATUS[o.unit.status]].filter(Boolean).join(' · ') : o.id
  return (
    <div ref={ref} className="pointer-events-none fixed top-0 left-0 z-30 max-w-72 rounded-sm bg-ink px-3 py-2 text-on-brand">
      <p className="leading-tight font-semibold">{o.name}{kn && <span lang="kn" className="ml-2 font-normal opacity-85">{kn}</span>}</p>
      <p className="text-fine opacity-85">{line}<span> · {levelById.get(o.level)!.name}</span></p>
    </div>
  )
}
export const STATUS: Record<string, string> = { operational: 'Open', vacant: 'Vacant', fitout: 'Fit-out', handover: 'Handover', termination: 'Leaving (per plan)' }

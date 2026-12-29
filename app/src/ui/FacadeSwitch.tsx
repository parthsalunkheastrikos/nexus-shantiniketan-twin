import { useDetail } from '../twin/detail'
import { useTwin } from '../state/store'

/** Today's facade or the purple wraps of 2022-23. Shown when the exterior model brings both. */
export function FacadeSwitch() {
  const view = useTwin((s) => s.view), wraps = useTwin((s) => s.wraps2023), tour = useTwin((s) => s.tour), parts = useDetail((s) => s.files.exterior?.parts)
  const both = parts?.some((p) => /state/.test(p.state ?? '')) && parts.some((p) => /wraps/.test(p.state ?? ''))
  if (!both || view !== 'exterior' || tour) return null
  return (
    <div role="group" aria-label="Facade" className="panel absolute top-16 left-1/2 z-10 flex -translate-x-1/2 max-sm:hidden items-center gap-1 p-1">
      <span className="px-2 text-ink-2">Facade</span>
      {([[false, '2026'], [true, '2022-23']] as const).map(([v, label]) => <button key={label} aria-pressed={wraps === v} onClick={() => useTwin.setState({ wraps2023: v })} className={`num rounded-sm px-3 py-2 font-medium transition-colors ${wraps === v ? 'bg-brand text-on-brand' : 'hover:bg-brand-wash'}`}>{label}</button>)}
    </div>
  )
}

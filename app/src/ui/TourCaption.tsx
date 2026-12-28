import { useTwin } from '../state/store'
import { STOPS } from '../twin/tour'

export function TourCaption() {
  const tour = useTwin((s) => s.tour), i = useTwin((s) => s.tourStop), stop = tour ? STOPS[i] : undefined
  if (!stop) return null
  return (
    <div role="status" className="panel absolute bottom-28 left-1/2 z-10 w-[min(34rem,90vw)] -translate-x-1/2 px-5 py-3">
      <div className="flex items-baseline justify-between gap-4"><p className="text-title font-semibold">{stop.title}</p><button onClick={() => useTwin.setState({ tour: false })} className="rounded-sm px-2 py-1 text-brand underline underline-offset-2">Stop the tour</button></div>
      <p className="text-lead text-ink-2">{stop.text}</p>
      <ol className="mt-2 flex gap-1" aria-label={`Stop ${i + 1} of ${STOPS.length}`}>{STOPS.map((s, k) => <li key={s.title} className={`h-1 flex-1 rounded-sm ${k <= i ? 'bg-brand' : 'bg-rule'}`} />)}</ol>
    </div>
  )
}

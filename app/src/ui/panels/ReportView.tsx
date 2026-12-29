import { num } from '../../lib/format'
import type { Report } from '../../server/types'
import { openIncident } from './LayerPanels'

const TOTALS: Record<string, [string, string?]> = {
  entries: ['Visitors'], peakInside: ['Most inside at once'], peakCars: ['Most cars parked'], kwh: ['Energy', 'kWh'], peakKw: ['Highest load', 'kW'],
  incidents: ['Incidents'], incidentsClosed: ['Closed'], washroomVisits: ['Washroom visits'], videoAlerts: ['Video alerts'],
}
/** Daily or weekly report, ready to print from the browser. */
export function ReportView({ report: r }: { report: Report }) {
  return (
    <article className="rounded-sm bg-paper p-3">
      <h3 className="font-semibold">{r.title}{r.partial && <span className="ml-1 font-normal text-ink-2">(so far)</span>}</h3>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5">{Object.entries(r.totals).map(([k, v]) => { const [label, unit] = TOTALS[k] ?? [k]; return <div key={k} className="flex justify-between gap-2"><dt className="text-fine text-ink-2">{label}</dt><dd className="num font-medium">{num(v)}{unit && <span className="ml-1 text-fine font-normal text-ink-2">{unit}</span>}</dd></div> })}</dl>
      {r.sections.map((s) => <section key={s.title} className="mt-2 border-t border-rule pt-2"><h4 className="font-medium">{s.title}</h4><p className="whitespace-pre-line">{s.text}</p></section>)}
      {r.incidentIds.length > 0 && <p className="mt-2 border-t border-rule pt-2">Incidents: {r.incidentIds.map((id) => <button key={id} onClick={() => openIncident(id)} className="num mr-2 text-brand underline underline-offset-2">{id}</button>)}</p>}
    </article>
  )
}

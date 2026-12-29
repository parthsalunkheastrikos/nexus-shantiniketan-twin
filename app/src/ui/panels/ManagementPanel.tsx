import { useState } from 'react'
import { num } from '../../lib/format'
import { api } from '../../server/client'
import type { Kpi, Report } from '../../server/types'
import { setPanel } from '../../state/store'
import { Badge, Button, PanelHead, Section, useAction } from '../bits'
import { useFetch } from '../useFetch'
import { ReportView } from './ReportView'

/** What management asks for: a handful of figures against the week before, the reports, and the expected effect. */
export function ManagementPanel() {
  const { data: k } = useFetch(api.kpis, 'kpis', 60000), { data: impact } = useFetch(api.impact, 'impact'), [report, setReport] = useState<Report | null>(null), a = useAction()
  return (
    <>
      <PanelHead over="Last 7 days against the week before" title="Management" onClose={() => setPanel('none')} />
      {!k && <p className="px-4 pb-4 text-ink-2">Waiting for simulator.</p>}
      <ul className="px-4 pb-2">{k?.kpis.map((x) => <KpiRow key={x.key} kpi={x} />)}</ul>
      <Section title="Advice">
        <a href="/advice" className="font-medium text-brand underline underline-offset-2">What to do, why and by when</a>
      </Section>
      <Section title="Reports">
        <div className="grid grid-cols-2 gap-1.5">
          <Button disabled={a.busy} onClick={() => void a.run(async () => setReport((await api.dailyReport()).report))}>Today</Button>
          <Button disabled={a.busy} onClick={() => void a.run(async () => setReport((await api.weeklyReport()).report))}>This week</Button>
        </div>{a.note}
        {report && <div className="mt-3"><ReportView report={report} /></div>}
      </Section>
      {impact && (
        <Section title="What S!aP may change">
          <p className="rounded-sm bg-attention-wash px-2 py-1 text-attention-ink">{impact.label}</p>
          <ul>{impact.levers.map((l) => <li key={l.key} className="border-b border-rule py-1.5 last:border-0"><p className="flex justify-between gap-3"><span className="font-medium">{l.lever}</span><b className="num whitespace-nowrap">{l.lowPct} to {l.highPct}%</b></p><p className="text-fine text-ink-2">{l.of}. {l.how}</p></li>)}</ul>
          <p className="mt-2 text-fine text-ink-2">Not measured, and not related to the simulated figures above.</p>
        </Section>
      )}
    </>
  )
}

function KpiRow({ kpi: k }: { kpi: Kpi }) {
  const good = k.changePct !== null && Math.abs(k.changePct) >= 0.5 ? (k.changePct > 0) === (k.better === 'up') : null, days = k.byDay ?? [], top = Math.max(1, ...days.map((d) => d.value))
  return (
    <li className="border-t border-rule py-2.5" title={k.method}>
      <div className="flex items-end justify-between gap-3">
        <div><p className="text-ink-2">{k.label}</p><p className="num text-title leading-tight font-semibold">{k.value === null ? 'No data' : num(k.value, k.value < 100 ? 1 : 0)}<span className="ml-1 text-fine font-normal text-ink-2">{k.unit}</span></p></div>
        {days.length > 1 && <svg viewBox={`0 0 ${days.length * 9} 28`} className="h-7 shrink-0" role="img" aria-label={`${k.label} per day`}>{days.map((d, i) => <rect key={d.date} x={i * 9} width={7} y={28 - (d.value / top) * 28} height={(d.value / top) * 28} className="fill-brand"><title>{`${d.date}: ${num(d.value)}`}</title></rect>)}</svg>}
      </div>
      <p className="flex flex-wrap items-baseline gap-x-2 text-fine text-ink-2">
        {k.changePct !== null ? <Badge tone={good === null ? 'plain' : good ? 'ok' : 'critical'}>{k.changePct > 0 ? '+' : ''}{num(k.changePct, 1)}%</Badge> : <span>No earlier week stored</span>}
        {k.key === 'energy' && !!k.perVisitorKwh && <span className="num">{num(k.perVisitorKwh, 2)} kWh per visitor</span>}
        {k.key === 'ticketSla' && k.created !== undefined && <span className="num">{k.created} raised, {k.late ?? 0} late</span>}
        {k.key === 'tenantSatisfaction' && <span>A service index, not a survey</span>}
      </p>
      {k.parts && <ul className="mt-1 text-fine">{k.parts.map((p) => <li key={p.key} className="flex justify-between gap-4 text-ink-2"><span>{p.label}</span><span className="num">{p.value === null ? 'no data' : num(p.value)}</span></li>)}</ul>}
    </li>
  )
}

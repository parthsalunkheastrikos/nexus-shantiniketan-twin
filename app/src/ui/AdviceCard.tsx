import type { ReactNode } from 'react'
import { clockText, dayText, num } from '../lib/format'
import { Badge } from './bits'

export interface CardView {
  title: string; readings: { label: string; value: number | string; unit?: string }[]; effect: string; who: string; dueAt: string | null
  status: 'proposed' | 'approved' | 'done'; urgency?: 'high' | 'medium' | 'low'; outcome?: { worked: boolean | null; text: string }
}

/** One piece of advice: what to do, the readings behind it, the expected effect, who, by when, and what came of it. */
export function AdviceCard({ card: c, task, children }: { card: CardView; task?: string; children?: ReactNode }) {
  return (
    <article className="flex flex-col rounded-md bg-sheet p-4 shadow-panel">
      <p className="flex flex-wrap items-center gap-2 text-fine text-ink-2">
        {c.urgency === 'high' && <Badge tone="attention">Urgent</Badge>}
        <span>{c.who}{c.dueAt && <>, by <span className="num">{dayText(c.dueAt)} {clockText(c.dueAt)}</span></>}</span>
      </p>
      <h3 className="mt-1.5 text-lead leading-snug font-semibold">{c.title}</h3>
      <dl className="mt-2">{c.readings.map((r) => <div key={r.label} className="flex justify-between gap-3 border-t border-rule py-1"><dt className="text-ink-2">{r.label}</dt><dd className="num min-w-0 text-right">{typeof r.value === 'number' ? num(r.value, 1) : r.value} {r.unit}</dd></div>)}</dl>
      <p className="mt-2 rounded-sm bg-brand-wash p-2.5">{c.effect}</p>
      <div className="mt-auto pt-3">
        {c.status === 'approved' && <p className="flex flex-wrap items-center gap-2"><Badge tone="brand">Approved</Badge><span className="text-ink-2">{task}</span></p>}
        {c.status === 'done' && <p className="flex flex-wrap items-center gap-2"><Badge tone={c.outcome?.worked === true ? 'ok' : c.outcome?.worked === false ? 'critical' : 'plain'}>{c.outcome?.worked === true ? 'It worked' : c.outcome?.worked === false ? 'It did not work' : 'Done, not checked yet'}</Badge><span>{c.outcome?.text}</span></p>}
        {children}
      </div>
    </article>
  )
}

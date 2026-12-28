import { useEffect, useState } from 'react'
import { clockText, countdown, dayText, num, roleName } from '../../lib/format'
import { api } from '../../server/client'
import { useLive } from '../../server/liveStore'
import type { Evidence, Incident, LoopStep, Step } from '../../server/types'
import { goView, setMode, setPanel, useTwin } from '../../state/store'
import { showIncident } from '../../twin/director'
import { Badge, Button, field, PanelHead, useAction } from '../bits'
import { CameraTile } from '../CameraTile'
import { HistoryChart } from '../HistoryChart'
import { row } from './LayerPanels'

const KEYS = ['what', 'when', 'how', 'tackle', 'prevent'] as const
type Key = (typeof KEYS)[number]
const NAMES: Record<Key, string> = { what: 'What', when: 'When', how: 'How', tackle: 'Tackle', prevent: 'Prevent' }
const STATUS: Record<Incident['status'], string> = { developing: 'Developing', open: 'Open', 'in-progress': 'Being handled', recovering: 'Recovering', closed: 'Closed', rejected: 'Rejected' }
const Module = ({ name }: { name?: string }) => (name ? <span className="text-fine whitespace-nowrap text-ink-3">{name}</span> : null)

export function IncidentPanel() {
  const id = useTwin((s) => s.incidentId), incident = useLive((s) => s.incidents).find((i) => i.id === id), now = useLive((s) => s.clock?.time ?? 0)
  const [picked, setPicked] = useState<Key | null>(null)
  useEffect(() => { setPicked(null) }, [id])
  const close = () => { useTwin.setState({ incidentId: null, focus: null }); setPanel('none') }
  if (!incident) return <PanelHead over="Incident" title="Waiting for the simulator" onClose={close} />
  // Until someone picks a step, the panel follows the incident.
  const auto: Key = incident.status === 'developing' ? 'when' : incident.status === 'closed' ? 'prevent' : incident.status === 'open' ? 'what' : 'tackle'
  const tab = picked ?? auto, step = incident.loop?.find((l) => l.key === tab)
  const due = incident.sla.resolveDueAt ? Date.parse(incident.sla.resolveDueAt) - now : null, done = incident.status === 'closed' || incident.status === 'rejected'
  return (
    <>
      <PanelHead over={`${incident.useCase.replace(/^UC\d+ /, '')}, ${incident.id}`} title={incident.title} onClose={close}>
        <p className="mt-1 flex flex-wrap items-baseline gap-1.5">
          <Badge tone={incident.severity === 'critical' || incident.severity === 'high' ? 'critical' : 'attention'}><span className="capitalize">{incident.severity}</span></Badge>
          <Badge tone={done ? 'ok' : 'brand'}>{STATUS[incident.status]}</Badge>
          {!done && due !== null && <span className={`num text-fine ${due < 0 ? 'text-critical' : 'text-ink-2'}`}>SLA {countdown(due)}{due >= 0 ? ' left' : ''}</span>}
          {incident.autoplay && !done && <Badge>Simulated staff</Badge>}
        </p>
      </PanelHead>
      <div role="tablist" aria-label="Five steps" className="flex border-y border-rule px-2">
        {KEYS.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} disabled={!incident.loop && k !== 'when'} onClick={() => { setPicked(k); showIncident(incident, k) }}
            className={`relative flex-1 px-1 py-2 font-medium disabled:text-ink-3 ${tab === k ? 'text-brand after:absolute after:inset-x-1 after:bottom-0 after:h-[3px] after:bg-brand' : 'text-ink-2 hover:text-ink'}`}>{NAMES[k]}</button>
        ))}
      </div>
      <div role="tabpanel" className="px-4 py-3">
        {step && <Lead step={step} />}
        {!incident.loop && <p className="mb-2">Something is changing at {incident.location?.label ?? 'the mall'}. No alert has fired yet.</p>}
        {tab === 'what' && <What incident={incident} />}
        {tab === 'when' && <When incident={incident} />}
        {tab === 'how' && <How incident={incident} />}
        {tab === 'tackle' && <Tackle incident={incident} />}
        {tab === 'prevent' && <PreventTab incident={incident} />}
      </div>
    </>
  )
}
const Lead = ({ step }: { step: LoopStep }) => <div className="mb-3"><p className="text-lead leading-snug">{step.text}</p><p className="mt-1 flex flex-wrap gap-x-3">{step.modules.map((m) => <Module key={m} name={m} />)}</p></div>

function What({ incident: i }: { incident: Incident }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-1.5">{i.cameraIds.slice(0, 3).map((c, k) => <div key={c} className={k === 0 ? 'col-span-2' : ''}><CameraTile id={c} small /></div>)}</div>
      {i.rule && (
        <div className="mt-3 rounded-sm bg-well px-3 py-2">
          <p className="font-medium">Why did this fire?</p><p>{i.rule.logic}</p>
          {i.rule.value !== null && <p className="num text-ink-2">Measured {num(i.rule.value, 1)}, threshold {num(i.rule.threshold, 1)} {i.rule.unit}</p>}
          <button className="mt-1 text-brand underline underline-offset-2" onClick={() => setPanel('rules')}>Open the rule</button>
        </div>
      )}
    </>
  )
}
function When({ incident: i }: { incident: Incident }) {
  const beats = i.beats?.length ? i.beats.map((b) => ({ at: b.at, clock: b.clock, text: b.text })) : i.timeline.map((t) => ({ at: t.at, clock: clockText(t.at), text: t.text }))
  return (
    <ol className="relative ml-1 border-l-2 border-rule pl-4">
      {beats.map((b, k) => <li key={b.at + b.text} className="relative pb-2.5"><i className={`absolute top-1.5 -left-[1.36rem] size-2.5 rounded-full ${k === beats.length - 1 ? 'bg-attention' : 'bg-brand'}`} /><span className="num mr-2 font-semibold">{b.clock}</span>{b.text}</li>)}
    </ol>
  )
}
/** The chain across systems. Each reading can be opened as a chart; parking shows the full and the free level in the twin. */
function How({ incident: i }: { incident: Incident }) {
  const [open, setOpen] = useState<string | null>(null), rows = i.evidence.filter((e) => e.phase === 'detected')
  const key = (e: Evidence) => `${e.id}-${e.channel}-${e.label}`
  return (
    <>
      <ul>{rows.map((e) => (
        <li key={key(e)} className="border-b border-rule py-1.5 last:border-0">
          <button disabled={!e.id || !e.channel} aria-expanded={open === key(e)} onClick={() => setOpen(open === key(e) ? null : key(e))} className="grid w-full grid-cols-[1fr_auto] gap-x-3 text-left enabled:hover:text-brand">
            <span>{e.label}</span><b className="num text-right font-semibold">{typeof e.value === 'number' ? num(e.value, 1) : e.value}{e.unit && <span className="ml-1 font-normal text-ink-2">{e.unit}</span>}</b>
            <span className="text-fine text-ink-3">{e.system}</span><span className="text-right"><Module name={e.module} /></span>
          </button>
          {open === key(e) && e.id && e.channel && <div className="pt-2"><HistoryChart id={e.id} channel={e.channel} label="24 h" /></div>}
        </li>
      ))}</ul>
      {i.category === 'parking' && <Button className="mt-2 w-full" onClick={() => { setMode('parking'); goView('exploded') }}>Compare the parking levels</Button>}
    </>
  )
}

function Tackle({ incident: i }: { incident: Incident }) {
  return <ol>{i.steps.map((s, k) => <StepRow key={s.id} step={s} n={k + 1} incident={i} />)}</ol>
}
/** The server reopens the step before a rejected approval. The refusal itself lives in the timeline: find it for this step. */
function rejection(i: Incident, s: Step) {
  if (s.kind !== 'approval' || s.status === 'approved') return null
  const head = `Rejected: ${s.title}`, hit = [...i.timeline].reverse().find((t) => t.text.startsWith(head))
  return hit ? { ...hit, why: hit.text.slice(head.length).replace(/^ \(|\)$/g, '') } : null
}
function StepRow({ step: s, n, incident }: { step: Step; n: number; incident: Incident }) {
  const no = rejection(incident, s), [asking, setAsking] = useState(false), [why, setWhy] = useState('')
  const open = incident.openStepId === s.id && s.status === 'pending', a = useAction(), approval = s.kind === 'approval'
  const act = (action: 'complete' | 'approve' | 'reject') => void a.run(() => api.act(incident.id, { action, role: s.role, stepId: s.id, ...(action === 'reject' && why.trim() && { note: why.trim() }) }))
  const refused = s.status === 'rejected' || (!!no && !open)
  const mark = refused ? '✕' : s.status === 'pending' ? String(n) : s.status === 'rejected' ? '✕' : s.status === 'skipped' ? '–' : '✓'
  return (
    <li className={`grid grid-cols-[1.75rem_1fr] gap-x-2 border-b border-rule py-2 last:border-0 ${s.status === 'pending' && !open ? 'text-ink-2' : ''}`}>
      <span className={`num grid size-6 place-items-center rounded-full text-fine font-semibold ${s.status === 'done' || s.status === 'approved' ? 'bg-ok text-on-brand' : refused ? 'bg-critical text-on-brand' : open ? 'bg-attention text-ink' : 'bg-well'}`}>{mark}</span>
      <div>
        <p className={open ? 'font-semibold' : ''}>{s.title}</p>
        <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-fine text-ink-2">
          <span>{roleName(s.role)}{s.doneAt && `, ${clockText(s.doneAt)}`}{s.auto && ' (simulated staff)'}</span><Module name={s.module} />
        </p>
        {approval && s.status === 'approved' && <p className="mt-1"><Badge tone="ok">Approved by {roleName(s.doneBy ?? s.role).toLowerCase()}</Badge></p>}
        {no && (
          <div className="mt-1.5 rounded-sm bg-critical-wash p-2">
            <p className="font-semibold text-critical">Rejected by {no.actor.toLowerCase()}, {clockText(no.at)}</p>
            {no.why && <p>Reason: {no.why}</p>}
            <p className="text-ink-2">{incident.status === 'rejected' ? 'The request ends here. Nothing was shared.' : open ? 'The check was done again. Decide once more.' : `Nothing was changed. Step ${n - 1} is open again: check it once more, then ask for approval.`}</p>
          </div>
        )}
        {open && (approval ? (
          <div className="mt-2 rounded-sm bg-attention-wash p-2">
            <p className="mb-2 text-attention-ink">S!aP changes nothing until this is approved.</p>
            {asking ? (
              <form onSubmit={(e) => { e.preventDefault(); act('reject'); setAsking(false) }}>
                <input autoFocus aria-label="Reason" placeholder="Reason (goes into the log)" maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} className={`${field} mb-1.5`} />
                <div className="flex gap-1.5"><Button type="submit" kind="stop" disabled={a.busy}>Reject</Button><Button onClick={() => setAsking(false)}>Back</Button></div>
              </form>
            ) : <div className="flex gap-1.5"><Button kind="main" disabled={a.busy} onClick={() => act('approve')}>Approve</Button><Button kind="stop" disabled={a.busy} onClick={() => setAsking(true)}>Reject</Button></div>}
          </div>
        ) : <Button kind="main" className="mt-2" disabled={a.busy} onClick={() => act('complete')}>Mark as done</Button>)}
        {a.note}
      </div>
    </li>
  )
}

function PreventTab({ incident: i }: { incident: Incident }) {
  const p = i.prevent, [asked, setAsked] = useState(false)
  if (!p) return <p className="text-ink-2">S!a looks for a pattern as soon as the alert fires.</p>
  return (
    <>
      <p className="text-fine text-ink-2">Searched {p.searched.days} days of stored incidents. {p.needed} alike make a pattern.</p>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Occurrences">{p.occurrences.map((o) => <li key={o.id} className={`num rounded-sm px-2 py-1 leading-tight ${o.current ? 'bg-brand text-on-brand' : 'bg-well'}`}>{dayText(o.at)}<span className="block text-fine opacity-85">{clockText(o.at)}{o.current ? ', now' : ''}</span></li>)}</ul>
      {p.commonFactors.length > 0 && <dl className="mt-3">{p.commonFactors.map((f) => <div key={f.key} className="flex items-baseline justify-between gap-3 border-b border-rule py-1 last:border-0"><dt className="text-ink-2">{f.label}</dt><dd className="text-right">{f.value}<span className="num ml-2 text-fine text-ink-3">{f.matches} of {f.of}</span></dd></div>)}</dl>}
      {p.advice && (
        <div className="mt-3 rounded-sm bg-brand-wash p-3">
          <p className="font-semibold text-brand">S!a advises</p><p>{p.advice.action}</p><p className="mt-1 text-fine text-ink-2">{p.advice.effect}</p>
          {asked ? <p role="status" className="mt-2 font-medium">Noted for the {roleName(p.advice.role).toLowerCase()}. In this demo the plan is not scheduled automatically.</p> : <Button kind="main" className="mt-2" onClick={() => setAsked(true)}>Approve this advice</Button>}
        </div>
      )}
      {i.comparison && (
        <section className="mt-4">
          <h3 className="font-semibold">Today and with S!aP</h3><p className="text-fine text-ink-2">{i.comparison.label}.</p>
          <table className="mt-1 w-full text-fine"><thead><tr className="text-left text-ink-2"><th className="py-1 font-normal">Step</th><th className="font-normal">Today</th><th className="font-normal">With S!aP</th></tr></thead><tbody>
            {i.comparison.rows.map((r) => <tr key={r.question} className="border-t border-rule align-top"><td className="py-1 pr-2">{r.question}</td><td className="num pr-2 text-ink-2">{r.today.minutes !== null ? `${num(r.today.minutes)} min` : r.today.text}</td><td className="num font-medium">{r.withSiap.minutes !== null ? `${num(r.withSiap.minutes)} min` : r.withSiap.text}</td></tr>)}
            <tr className="border-t-2 border-ink"><td className="py-1 font-semibold">Total</td><td className="num">{num(i.comparison.totalMinutes.today)} min</td><td className="num font-semibold">{num(i.comparison.totalMinutes.withSiap)} min</td></tr>
          </tbody></table>
        </section>
      )}
      {i.status === 'closed' && <button className={`${row} mt-2 text-brand`} onClick={() => { useTwin.setState({ incidentId: null, focus: null }); setPanel('stories') }}>Play another story</button>}
    </>
  )
}

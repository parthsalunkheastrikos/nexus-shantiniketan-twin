import { useState } from 'react'
import { goodViews } from '../../data/views'
import { clockText, dayText, num } from '../../lib/format'
import { api } from '../../server/client'
import type { AttributeSearch, EventType, Look } from '../../server/types'
import { goView, select, showPoint, useTwin } from '../../state/store'
import { Badge, Button, field, Section, useAction } from '../bits'
import { CameraTile } from '../CameraTile'
import { useFetch } from '../useFetch'
import { Head, openIncident, row, Waiting } from './LayerPanels'
import { SecurityWatch } from './SecurityPanel'

const EVENT: Record<EventType, string> = {
  crowding: 'Crowding', loitering: 'Loitering', 'unattended-object': 'Unattended object', intrusion: 'Intrusion', 'slip-fall': 'Slip or fall', 'door-held': 'Door held open',
  'camera-offline': 'Camera offline', 'camera-tampered': 'View blocked', 'camera-restored': 'Camera restored', 'queue-spill': 'Queue on the road',
}

export function VideoPanel() {
  const { data: cap, error } = useFetch(api.nvrs, 'nvrs', 15000), level = useTwin((s) => s.level)
  // The clearest views of this floor: the pictures an operator would keep up.
  const wall = goodViews(level).filter((_, i) => i % 3 === 0).slice(0, 4)
  return (
    <>
      <Head title="Security" line="AI watches the cameras. People decide." />
      <SecurityWatch />
      <div className="px-4 pb-3"><Button kind="main" className="w-full py-2" onClick={() => useTwin.setState({ wall: true })}>Open the video wall</Button></div>
      {!cap && !error && <Waiting />}
      {cap && (
        <Section title={`${num(cap.totals.used)} of ${num(cap.totals.channels)} channels used`} aside={`${cap.totals.spare} spare`}>
          <ul className="grid grid-cols-9 gap-1" aria-label="Channels used per recorder">{cap.nvrs.map((n) => (
            <li key={n.id}><button onClick={() => select(n.id)} title={`${n.name}: ${n.used} of ${n.channels} used, ${n.spare} spare`} className="group flex w-full flex-col items-center gap-0.5">
              <span className="relative block h-14 w-full rounded-sm bg-well"><i className={`absolute inset-x-0 bottom-0 rounded-sm ${n.health === 'ok' ? 'bg-brand group-hover:bg-brand-deep' : 'bg-critical'}`} style={{ height: `${n.usedPct}%` }} /></span>
              <span className="num text-fine text-ink-2">{n.spare}</span>
            </button></li>
          ))}</ul>
          <p className="mt-1 text-fine text-ink-2">Spare channels per recorder. {num(cap.totals.camerasOk)} cameras are healthy. The split per recorder is assumed.</p>
        </Section>
      )}
      <LookSearch />
      <Section title="Pictures from this floor"><div className="grid grid-cols-2 gap-1.5">{wall.map((c) => <CameraTile key={c.id} id={c.id} small />)}</div></Section>
      <Events />
    </>
  )
}

const LOOKS: [Look, string][] = [['upper', 'Top'], ['lower', 'Trousers or skirt'], ['bag', 'Bag'], ['hat', 'Hat']]
/** Finds a walk by clothing. No faces, no names: the server does not store any. */
function LookSearch() {
  const { data: options, error } = useFetch(api.lookOptions, 'looks'), a = useAction()
  const [q, setQ] = useState<Partial<Record<Look, string>> | null>(null), [found, setFound] = useState<AttributeSearch | null>(null), [pick, setPick] = useState(0)
  if (error || !options) return null
  const value = q ?? options.example, list = (k: Look) => { const v = options[k]; return Array.isArray(v) ? v.map(String) : [] }
  const show = (r: AttributeSearch, i: number) => {
    const w = r.walks[i]
    if (!w) return
    setPick(i)
    if (w.levels.length > 1) goView('exploded'); else showPoint(w.sightings[0].level, w.sightings[Math.floor(w.sightings.length / 2)].position, 70)
    useTwin.setState({ focus: { ids: w.sightings.map((s) => s.cameraId), path: w.sightings.map((s) => ({ level: s.level, at: s.position })) } })
  }
  const run = () => a.run(async () => { const r = await api.findLook(value); setFound(r); show(r, 0) })
  return (
    <Section title="Find someone by clothing">
      <form className="grid grid-cols-2 gap-2" onSubmit={(e) => { e.preventDefault(); void run() }}>
        {LOOKS.map(([k, label]) => <label key={k} className="text-fine text-ink-2">{label}<select className={field} value={value[k] ?? ''} onChange={(e) => setQ({ ...value, [k]: e.target.value || undefined })}><option value="">any</option>{list(k).map((x) => <option key={x}>{x}</option>)}</select></label>)}
        <Button type="submit" kind="main" className="col-span-2" disabled={a.busy || !Object.values(value).some(Boolean)}>Search 517 cameras</Button>
      </form>{a.note}
      {found && (found.total ? (
        <>
          <p className="mt-2">{found.total === 1 ? 'One walk fits.' : `${found.total} walks fit.`} The path is drawn in the twin.</p>
          <ul className="-mx-2 mt-1">{found.walks.map((w, i) => <li key={w.id}><button className={`${row} ${i === pick ? 'bg-brand-wash' : ''}`} onClick={() => show(found, i)}><span className="num font-medium">{clockText(w.from)} to {clockText(w.to)}</span><span className="text-fine text-ink-2">{w.sightings.length} cameras, {w.levels.join(', ')}</span><span className="num ml-auto text-fine text-ink-2">{num(w.confidence * 100)}%</span></button></li>)}</ul>
          {found.walks[pick] && <ol className="mt-1 border-l-2 border-brand pl-3 text-fine">{found.walks[pick].sightings.slice(0, 8).map((s) => <li key={s.id}><button className="hover:underline" onClick={() => select(s.cameraId)}><span className="num">{clockText(s.at)}</span> {s.cameraId}, {s.label}</button></li>)}</ol>}
        </>
      ) : <p className="mt-2 text-ink-2">Nobody seen like that in the last two hours. Loosen one field.</p>)}
      {found && <p className="mt-2 text-fine text-ink-2">{found.note}</p>}
    </Section>
  )
}

function Events() {
  const [type, setType] = useState<EventType | ''>(''), { data } = useFetch(() => api.cameraEvents({ type: type || undefined, limit: 12 }), `ev-${type}`, 12000)
  return (
    <Section title="What the cameras noticed" aside={data ? `${num(data.total)} in 24 h` : undefined}>
      <label><span className="sr-only">Kind of event</span><select className={field} value={type} onChange={(e) => setType(e.target.value as EventType | '')}><option value="">All kinds</option>{Object.entries(EVENT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <ul className="-mx-2 mt-1">{data?.events.map((e) => (
        <li key={e.id}><button className={`${row} flex-wrap`} onClick={() => (e.incidentId ? openIncident(e.incidentId) : select(e.cameraId))}>
          <span className="num text-fine text-ink-2">{dayText(e.at).split(',')[0]} {clockText(e.at)}</span><span className="font-medium">{EVENT[e.type] ?? e.type}</span><span className="num ml-auto text-fine text-ink-2">{e.cameraId}</span><span className="w-full text-fine text-ink-2">{e.note}</span>
        </button></li>
      ))}</ul>
      {data && !data.events.length && <p className="text-ink-2">Nothing of this kind today.</p>}
      {data && <p className="mt-1"><Badge>Searched {data.searched.cameras} cameras on {data.searched.nvrs} recorders</Badge></p>}
    </Section>
  )
}

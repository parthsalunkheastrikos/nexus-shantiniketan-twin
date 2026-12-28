import { useState } from 'react'
import { levelById } from '../../data/mall'
import type { LevelId } from '../../data/types'
import { clockText, num } from '../../lib/format'
import { api } from '../../server/client'
import { useLive } from '../../server/liveStore'
import type { Building, Generator, Plant } from '../../server/types'
import { type BuildingTab, select, useTwin } from '../../state/store'
import { Badge, Button, Figure, Gauge, Section, useAction } from '../bits'
import { useFetch } from '../useFetch'
import { EnergyPanel, Head, openIncident, row, Waiting } from './LayerPanels'
import { playScenario } from './StoriesPanel'

const TABS: [BuildingTab, string][] = [['power', 'Power and DG'], ['lighting', 'Lighting'], ['plant', 'Air, water, lifts'], ['energy', 'Energy']]
const SOURCE = { grid: ['Utility supply', 'ok'], dg: ['On diesel generators', 'attention'], ups: ['On UPS only', 'critical'] } as const
const DG = { standby: ['Standby', 'ok'], running: ['Running', 'attention'], cooling: ['Cooling down', 'brand'], failed: ['Did not start', 'critical'] } as const

/** Every building system in one place: power, lighting, air, water, lifts, fire and energy. */
export function BuildingPanel() {
  const tab = useTwin((s) => s.buildingTab)
  const { data, again } = useFetch(api.building, 'building', 3000)
  const show = (t: BuildingTab) => useTwin.setState({ buildingTab: t, energyView: t === 'lighting' ? 'follows' : 'air' })
  return (
    <>
      <Head title="Building" line="One software layer over plant that has no BMS today" />
      <div role="group" aria-label="Building systems" className="mx-4 mb-3 flex rounded-sm bg-well">
        {TABS.map(([k, label]) => <button key={k} aria-pressed={tab === k} onClick={() => show(k)} className={`flex-1 rounded-sm px-1 py-1.5 text-fine font-medium ${tab === k ? 'bg-brand text-on-brand' : 'hover:text-brand'}`}>{label}</button>)}
      </div>
      {tab === 'energy' ? <EnergyPanel embedded /> : !data ? <Waiting /> : tab === 'power' ? <Power data={data} /> : tab === 'lighting' ? <Lighting data={data} again={again} /> : <Rest data={data} />}
    </>
  )
}

function Power({ data: { power, ups, log } }: { data: Building }) {
  const a = useAction(), incident = useLive((s) => s.incidents).find((i) => i.scenarioId === 'power-failure' && i.status !== 'closed' && !i.archived)
  const [label, tone] = SOURCE[power.source]
  return (
    <>
      <div className="px-4 pb-3"><Badge tone={tone}>{label}</Badge>{power.shed && <> <Badge tone="attention">Load shedding on</Badge></>}
        <div className="mt-2 grid grid-cols-2 gap-3"><Figure value={num(power.loadKw)} unit="kW" label="common services load" /><Figure value={`${power.generators.filter((g) => g.status === 'running').length} of ${power.generators.length}`} label="generators running" /></div>
      </div>
      <Section title="Diesel generators" aside="capacity assumed">
        <ul className="space-y-2.5">{power.generators.map((g: Generator) => (
          <li key={g.id}>
            <button className="flex w-full items-baseline justify-between gap-2 text-left hover:text-brand" onClick={() => select(g.id)}><span className="font-medium">{g.id.replace('DG-', 'Generator ')}</span><Badge tone={DG[g.status][1]}>{DG[g.status][0]}</Badge></button>
            <p className="num flex justify-between text-fine text-ink-2"><span>Load {num(g.kw)} of {num(g.ratingKw)} kW</span><span>{g.loadPct}%</span></p>
            <Gauge label={`${g.id} load`} pct={g.loadPct} tone={g.loadPct > 90 ? 'critical' : g.loadPct > 75 ? 'attention' : 'brand'} />
            <p className="num mt-1 flex justify-between text-fine text-ink-2"><span>Diesel {g.fuelPct}%</span><span>about {num(g.hoursLeft, 1)} h at load</span></p>
            <Gauge label={`${g.id} diesel`} pct={g.fuelPct} tone={g.fuelPct < 25 ? 'critical' : 'brand'} />
          </li>
        ))}</ul>
        <Button kind="main" className="mt-3 w-full" disabled={a.busy} onClick={() => void a.run(async () => { if (incident) openIncident(incident.id); else await playScenario({ id: 'power-failure' }) })}>{incident ? 'Open the power incident' : 'Test: utility power failure'}</Button>
        {a.note}
      </Section>
      <Section title="UPS" aside="load, minutes left">
        <ul className="-mx-2">{ups.map((u: Plant) => <li key={u.id}><button className={row} onClick={() => select(u.id)}><span>{u.label}</span><span className="num ml-auto text-ink-2">{u.loadPct}%, {u.runtimeMin} min</span></button></li>)}</ul>
      </Section>
      {!!log.length && <Section title="Control log"><ul>{log.map((l) => <li key={l.at + l.text} className="border-b border-rule py-1 text-fine last:border-0"><span className="num font-semibold">{clockText(Date.parse(l.at))}</span> {l.text}. <span className="text-ink-2">{l.by}</span></li>)}</ul></Section>}
    </>
  )
}

/** A change is proposed first and sent only after someone approves it. */
function Lighting({ data: { lighting, log }, again }: { data: Building; again: () => void }) {
  const [ask, setAsk] = useState<{ level: LevelId | 'all'; percent: number } | null>(null), a = useAction()
  const total = lighting.reduce((s, l) => s + l.kw, 0)
  const name = (l: LevelId | 'all') => (l === 'all' ? 'all floors' : levelById.get(l)!.name)
  const send = () => void a.run(async () => { await api.setLighting({ ...ask!, role: 'facility-manager' }); setAsk(null); again() })
  return (
    <>
      <div className="grid grid-cols-2 gap-3 px-4 pb-3"><Figure value={num(total)} unit="kW" label="common lighting now" /><Figure value={num(lighting.reduce((s, l) => s + l.circuits, 0))} label="lighting circuits" /></div>
      <div className="flex gap-1.5 px-4 pb-3"><Button className="flex-1" onClick={() => setAsk({ level: 'all', percent: 70 })}>Dim all floors to 70%</Button><Button className="flex-1" onClick={() => setAsk({ level: 'all', percent: 100 })}>Back to schedule</Button></div>
      {ask && (
        <div role="alertdialog" aria-label="Approve lighting change" className="mx-4 mb-3 rounded-sm bg-attention-wash p-2">
          <p className="text-attention-ink">Set common lighting on {name(ask.level)} to {ask.percent}%? Nothing changes until it is approved.</p>
          <div className="mt-2 flex gap-1.5"><Button kind="main" disabled={a.busy} onClick={send}>Approve as facility manager</Button><Button onClick={() => setAsk(null)}>Cancel</Button></div>
          {a.note}
        </div>
      )}
      <Section title="By floor" aside="light level, kW">
        <ul>{[...lighting].reverse().map((l) => (
          <li key={l.level} className="border-b border-rule py-1.5 last:border-0">
            <p className="flex items-baseline gap-2"><span>{name(l.level)}</span><span className="num ml-auto">{l.levelPct}%</span><span className="num w-12 text-right text-ink-2">{l.kw}</span>
              <button className="rounded-sm bg-well px-2 py-0.5 text-fine hover:bg-brand hover:text-on-brand" onClick={() => setAsk({ level: l.level, percent: l.set < 100 ? 100 : 70 })}>{l.set < 100 ? 'Restore' : 'Dim'}</button></p>
            <Gauge label={`${name(l.level)} light level`} pct={l.levelPct} />
          </li>
        ))}</ul>
      </Section>
      {!!log.length && <Section title="Control log"><ul>{log.map((l) => <li key={l.at + l.text} className="border-b border-rule py-1 text-fine last:border-0"><span className="num font-semibold">{clockText(Date.parse(l.at))}</span> {l.text}. <span className="text-ink-2">{l.by}</span></li>)}</ul></Section>}
    </>
  )
}

function Rest({ data: d }: { data: Building }) {
  const running = (list: Plant[]) => list.filter((x) => x.status === 'running').length
  const faults = d.firePanels.filter((p) => p.status !== 'normal').length
  const lines: [string, string, Plant[]][] = [
    ['Chillers', `${running(d.chillers)} of ${d.chillers.length} running`, d.chillers],
    ['Cooling towers', `${running(d.towers)} of ${d.towers.length} running`, d.towers],
    ['Pumps', `${running(d.pumps)} of ${d.pumps.length} running`, d.pumps],
    ['Air handling units', `${running(d.ahus)} of ${d.ahus.length} running`, d.ahus],
    ['Lifts', `${running(d.lifts)} of ${d.lifts.length} in service`, d.lifts],
    ['Escalators', `${running(d.escalators)} of ${d.escalators.length} running`, d.escalators],
    ['Fire panels, watched only', faults ? `${faults} with a detector fault` : `${d.firePanels.length} normal`, d.firePanels],
  ]
  return (
    <>
      <Section title="Water" aside="tank levels, assumed">
        <ul className="space-y-1.5">{d.tanks.map((t) => <li key={t.id}><button className="w-full text-left hover:text-brand" onClick={() => select(t.id)}><span className="flex justify-between"><span>{t.label}</span><span className="num">{t.levelPct}%</span></span><Gauge label={t.label} pct={Number(t.levelPct)} tone={Number(t.levelPct) < 25 ? 'critical' : 'brand'} /></button></li>)}
          {d.stp.map((s) => <li key={s.id}><button className={`${row} -mx-2`} onClick={() => select(s.id)}><span>{s.label}</span><span className="num ml-auto text-ink-2">{s.flowKlh} kL an hour</span></button></li>)}</ul>
      </Section>
      <Section title="Plant">
        <ul className="-mx-2">{lines.map(([label, text, list]) => <li key={label}><button className={row} disabled={!list.length} onClick={() => select(list[0].id)}><span>{label}</span><span className="num ml-auto text-fine text-ink-2">{text}</span></button></li>)}</ul>
      </Section>
    </>
  )
}

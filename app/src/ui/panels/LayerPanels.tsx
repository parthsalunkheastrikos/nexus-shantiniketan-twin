import { useState } from 'react'
import { levelById, UNITS } from '../../data/mall'
import { clockText, num, roleName } from '../../lib/format'
import { api } from '../../server/client'
import { isActive, useLive } from '../../server/liveStore'
import { useZones } from '../../server/zones'
import { goLevel, goView, select, setMode, setPanel, useTwin } from '../../state/store'
import { useHeat } from '../../twin/heat'
import { lightTone, tempTone } from '../../twin/layers'
import { Badge, Button, Figure, Gauge, Section } from '../bits'
import { FollowVisitors } from './FollowVisitors'
import { Rounds } from './Rounds'
import { useFetch } from '../useFetch'

export const n0 = (v: unknown) => (typeof v === 'number' ? v : 0)
export const openIncident = (id: string) => { useTwin.setState({ incidentId: id, selected: null }); setPanel('incident') }
export const Head = ({ title, line }: { title: string; line: string }) => (
  <header className="px-4 pt-3.5 pb-3"><h2 className="text-title font-semibold">{title}</h2><p className="text-ink-2">{line}</p></header>
)
export const Waiting = () => <p className="px-4 pb-4 text-ink-2">Waiting for simulator. The building still works: pick a floor or a shop.</p>
const Swatch = ({ items }: { items: [string, string][] }) => (
  <ul className="flex flex-wrap gap-x-3 gap-y-1 text-fine text-ink-2">{items.map(([c, t]) => <li key={t} className="flex items-center gap-1.5"><i className="size-3 rounded-sm" style={{ background: c }} />{t}</li>)}</ul>
)
export const row = 'flex w-full items-baseline gap-2 rounded-sm px-2 py-1 text-left hover:bg-brand-wash'

export function CommandPanel() {
  const l = useLive(), m = l.readings.mall, active = l.incidents.filter(isActive), tickets = l.tickets.filter((t) => t.status !== 'closed')
  if (!m) return <><Head title="Command centre" line="One view over security, parking, building and tenants" /><Waiting /></>
  const late = tickets.filter((t) => t.breached).length
  return (
    <>
      <Head title="Command centre" line={m.open ? 'The mall is open' : 'The mall is closed'} />
      <div className="grid grid-cols-3 gap-x-3 gap-y-4 px-4 pb-4">
        <Figure value={num(n0(m.people))} label="people inside" />
        <Figure value={num(n0(m.entriesToday))} label="came in today" />
        <Figure value={num(n0(m.carsFree))} label="car bays free" tone={n0(m.carsFree) < 100 ? 'attention' : undefined} />
        <Figure value={num(n0(m.kw))} unit="kW" label="common services" />
        <Figure value={num(n0(m.camerasOk))} label="of 517 cameras up" tone={n0(m.camerasOk) < 517 ? 'attention' : undefined} />
        <Figure value={num(tickets.length)} label={late ? `tickets, ${late} late` : 'open tickets'} tone={late ? 'critical' : undefined} />
      </div>
      <Section title="Needs attention" aside={num(active.length)}>
        {active.length ? (
          <ul className="-mx-2">{active.map((i) => (
            <li key={i.id}><button className={row} onClick={() => openIncident(i.id)}><Badge tone={i.severity === 'critical' || i.severity === 'high' ? 'critical' : 'attention'}>{i.severity}</Badge><span className="font-medium">{i.title}</span></button></li>
          ))}</ul>
        ) : <p className="text-ink-2">Nothing open. Play a demo story to see how the mall reacts.</p>}
        <Button className="mt-2 w-full" onClick={() => setPanel('stories')}>Play a demo story</Button>
        <div className="mt-1.5 flex gap-1.5">
          <Button className="flex-1" onClick={() => setMode('video')}>Security: {num(active.filter((i) => i.category === 'security' || i.category === 'safety' || i.category === 'crowd').length)} open</Button>
          <Button className="flex-1" onClick={() => { setMode('energy'); useTwin.setState({ buildingTab: 'power' }) }}>Power: {m.power === 'dg' ? 'diesel' : m.power === 'ups' ? 'UPS' : 'grid'}</Button>
        </div>
        <a href="/staff" className="mt-1.5 block rounded-sm bg-well px-3 py-1.5 text-center font-medium hover:bg-brand-wash">Staff phone view</a>
      </Section>
      <Rounds />
      <Section title="Open tickets">
        {tickets.length ? <ul className="space-y-1.5">{tickets.slice(0, 6).map((t) => (
          <li key={t.id} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0"><span className="block truncate">{t.title}</span><span className="text-fine text-ink-2">{t.location.label}, {t.assignee ?? roleName(t.role)}</span></span>
            <span className={`num text-fine whitespace-nowrap ${t.breached ? 'text-critical' : 'text-ink-2'}`}>due {clockText(t.dueAt)}</span>
          </li>
        ))}</ul> : <p className="text-ink-2">None.</p>}
      </Section>
    </>
  )
}

const SYSTEMS: Record<string, string> = { chillers: 'Chillers', heatRejection: 'Cooling towers', ahus: 'Air handling', lighting: 'Lighting', verticalTransport: 'Lifts and escalators', parking: 'Parking', other: 'Other' }
export function EnergyPanel({ embedded = false }: { embedded?: boolean }) {
  const view = useTwin((s) => s.energyView)
  const { data: e } = useFetch(api.energy, 'energy', 15000), top = Math.max(1, ...(e?.systems.map((s) => s.kw) ?? []))
  return (
    <>
      {!embedded && <Head title="Energy" line="A software layer over plant that has no BMS today" />}
      {!e ? <Waiting /> : <>
        <div className="grid grid-cols-3 gap-3 px-4 pb-3"><Figure value={num(e.kw)} unit="kW" label="now" /><Figure value={num(e.kwh)} unit="kWh" label="today" /><Figure value={num(e.coolingTr)} unit="TR" label="cooling" /></div>
        <FollowVisitors />
        <Section title="Floor colours">{view !== 'air' ? <Swatch items={[[lightTone(50), '50% or less'], [lightTone(75), '75%'], [lightTone(90), '90%'], [lightTone(100), 'full light']]} /> : <Swatch items={[[tempTone(22), 'below 23 °C'], [tempTone(24), 'at setpoint'], [tempTone(24.6), 'above 24.4'], [tempTone(25.2), 'above 25'], [tempTone(27), 'above 26']]} />}</Section>
        <Section title="By system" aside="kW now">
          <ul className="space-y-1.5">{e.systems.map((s) => <li key={s.key}><div className="flex justify-between"><span>{SYSTEMS[s.key] ?? s.key}</span><span className="num">{num(s.kw)}</span></div><Gauge pct={(s.kw / top) * 100} label={SYSTEMS[s.key] ?? s.key} /></li>)}</ul>
          <p className="mt-2 text-fine text-ink-2">{e.scope}</p>
        </Section>
        <Section title="By floor" aside="kW now, kWh today">
          <ul className="-mx-2">{[...e.levels].reverse().map((v) => <li key={v.key}><button className={`${row} flex-wrap`} onClick={() => goLevel(v.key)}><span>{levelById.get(v.key)!.name}</span><span className="num ml-auto">{num(v.kw)}<span className="ml-2 text-ink-2">{num(v.kwh)}</span></span><span className="w-full"><Gauge pct={(v.kw / Math.max(1, ...e.levels.map((x) => x.kw))) * 100} label={levelById.get(v.key)!.name} /></span></button></li>)}</ul>
        </Section>
        <Section title="Today by hour"><HourBars rows={e.byHour.map((h) => [h.hour, h.kwh])} unit="kWh" label="Energy per hour" /></Section>
        <Section title="Chillers" aside="equipment assumed">
          <ul className="-mx-2">{e.chillers.map((c) => (
            <li key={c.id}><button className={row} onClick={() => select(c.id)}><span className="font-medium">{c.id}</span><span className="num text-fine text-ink-2">{c.status === 'off' ? 'standby' : `${num(c.loadPct)}% load, COP ${num(c.cop, 1)}`}</span>{c.excessPct >= 5 && <span className="ml-auto"><Badge tone="critical">{num(c.excessPct)}% waste</Badge></span>}</button></li>
          ))}</ul>
        </Section>
      </>}
    </>
  )
}
/** Bars per clock hour. */
export function HourBars({ rows, unit, label }: { rows: [number, number][]; unit: string; label: string }) {
  const [at, setAt] = useState<number | null>(null)
  if (!rows.length) return null
  const hi = Math.max(1, ...rows.map((r) => r[1])), i = Math.min(at ?? rows.length - 1, rows.length - 1), W = 320, H = 80, w = W / rows.length
  return (
    <figure>
      <figcaption className="num flex justify-between text-fine text-ink-2"><span>{label}</span><span>{num(rows[i][1])} {unit}, {String(rows[i][0]).padStart(2, '0')}:00</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H + 14}`} className="mt-1 w-full" role="img" aria-label={label} onPointerLeave={() => setAt(null)}>
        {rows.map(([h, v], k) => (
          <g key={h} onPointerEnter={() => setAt(k)}>
            <rect x={k * w} width={w} y={0} height={H} fill="transparent" />
            <rect x={k * w + w * 0.12} width={w * 0.76} y={H - (v / hi) * H} height={(v / hi) * H} className={k === i ? 'fill-attention' : 'fill-brand'} />
            {h % 3 === 0 && <text x={k * w + w / 2} y={H + 12} textAnchor="middle" className="fill-ink-2 text-[11px]">{h}</text>}
          </g>
        ))}
      </svg>
    </figure>
  )
}

const WC_TONE = { ok: 'ok', due: 'attention', cleaning: 'brand', attention: 'critical' } as const
const WC_WORD = { ok: 'Clean', due: 'Clean soon', cleaning: 'Being cleaned', attention: 'Needs a visit' } as const
const WC_ORDER = { attention: 0, due: 1, cleaning: 2, ok: 3 } as const
export function WashroomPanel() {
  const { data } = useFetch(api.washrooms, 'wc', 8000)
  return (
    <>
      <Head title="Washrooms" line="Cleaning follows use, not the clock" />
      {!data ? <Waiting /> : (
        <Section title={`${data.washrooms.length} washrooms`} aside={`visits since cleaning, limit ${data.limits.visitsBeforeCleaning}`}>
          <ul className="-mx-2">{[...data.washrooms].sort((a, b) => WC_ORDER[a.status] - WC_ORDER[b.status] || b.usesSinceClean - a.usesSinceClean).map((w) => (
            <li key={w.id}>
              <button className={`${row} flex-wrap`} onClick={() => select(w.id)}>
                <span className="font-medium">{w.label}</span><span className="ml-auto"><Badge tone={WC_TONE[w.status]}>{WC_WORD[w.status]}</Badge></span>
                <span className="grid w-full grid-cols-[1fr_auto] items-center gap-2">
                  <Gauge label="Visits since cleaning" pct={(w.usesSinceClean / data.limits.visitsBeforeCleaning) * 100} tone={w.usesSinceClean > data.limits.visitsBeforeCleaning * 0.85 ? 'attention' : 'brand'} />
                  <span className="num text-fine text-ink-2">{w.usesSinceClean}, odour {num(w.odour)}</span>
                </span>
              </button>
            </li>
          ))}</ul>
        </Section>
      )}
    </>
  )
}

export function CrowdPanel() {
  const top = useHeat((s) => s.top), readings = useLive((s) => s.readings), { zones, entrances } = useZones()
  if (!zones.length) return <><Head title="Crowd" line="Where people are and where queues build" /><Waiting /></>
  const busy = zones.map((z) => ({ z, r: readings[z.id] })).filter((x) => x.r).sort((a, b) => n0(b.r!.loadPct) - n0(a.r!.loadPct))
  return (
    <>
      <Head title="Crowd" line="Where people are and where queues build" />
      <div className="px-4 pb-3">
        <div className="heat-scale h-3 rounded-sm" />
        <p className="num mt-1 flex justify-between text-fine text-ink-2"><span>few</span><span>{top ? `${top} or more people per 16 m²` : 'loading'}</span></p>
        <p className="mt-1 text-fine text-ink-2">On this layer one figure is one counted person. Elsewhere one figure stands for three.</p>
      </div>
      <Section title="Entrances" aside="waiting now, and in 10 min">
        <ul className="-mx-2">{entrances.map((g) => { const r = readings[g.id]; return r && (
          <li key={g.id}><button className={row} onClick={() => select(g.id)}><span className="font-medium">{g.name}</span><span className="num text-fine text-ink-2">{num(n0(r.perMin))} a min, {n0(r.lanesOpen)} lanes</span><span className={`num ml-auto font-semibold ${n0(r.queueIn10) >= 20 ? 'text-critical' : ''}`}>{num(n0(r.queue))}, {num(n0(r.queueIn10))}</span></button></li>
        ) })}</ul>
      </Section>
      <Section title="Fullest zones" aside="share of comfort capacity">
        <ul className="space-y-1.5">{busy.slice(0, 6).map(({ z, r }) => <li key={z.id}><div className="flex justify-between gap-2"><span>{z.name}</span><span className="num">{num(n0(r!.people))}, {num(n0(r!.loadPct))}%</span></div><Gauge label={z.name} pct={n0(r!.loadPct)} tone={n0(r!.loadPct) > 90 ? 'critical' : n0(r!.loadPct) > 75 ? 'attention' : 'brand'} /></li>)}</ul>
        <Button className="mt-3 w-full" onClick={() => goView('exploded')}>Show all floors at once</Button>
      </Section>
    </>
  )
}

export function TenantsPanel() {
  const tickets = useLive((s) => s.tickets).filter((t) => t.unitId && t.status !== 'closed'), incidents = useLive((s) => s.incidents).filter((i) => i.category === 'tenant' && isActive(i))
  const trading = UNITS.filter((u) => u.status === 'operational').length, leaving = UNITS.filter((u) => u.status === 'termination'), other = UNITS.filter((u) => !['operational', 'termination'].includes(u.status))
  const requests = [
    ...incidents.map((i) => ({ id: i.id, title: i.title, state: i.status.replace('-', ' '), go: () => openIncident(i.id) })),
    ...tickets.map((t) => ({ id: t.id, title: t.title, state: `due ${clockText(t.dueAt)}`, go: () => select(t.unitId!) })),
  ]
  return (
    <>
      <Head title="Tenants" line="Shops, their requests and their tickets" />
      <div className="grid grid-cols-3 gap-3 px-4 pb-3"><Figure value={trading} label="units trading" /><Figure value={leaving.length} label="leaving per plan" /><Figure value={other.length} label="vacant or fit-out" /></div>
      <Section title="Requests from tenants">
        {requests.length ? <ul className="-mx-2">{requests.slice(0, 8).map((x) => <li key={x.id}><button className={row} onClick={x.go}><span className="min-w-0 truncate">{x.title}</span><span className="ml-auto text-fine whitespace-nowrap text-ink-2">{x.state}</span></button></li>)}</ul> : <p className="text-ink-2">No open requests.</p>}
        <a href="/tenant" className="mt-2 block rounded-sm bg-brand px-3 py-1.5 text-center font-medium text-on-brand hover:bg-brand-deep">Open the tenant portal</a>
      </Section>
      <Section title="Not trading on the plan"><ul className="-mx-2">{[...leaving, ...other].map((u) => <li key={u.id}><button className={row} onClick={() => select(u.id)}><span>{u.name}</span><span className="ml-auto text-fine text-ink-2">{u.unitNo}</span></button></li>)}</ul></Section>
      <Section title="Colours"><Swatch items={[['#e8932a', 'open ticket'], ['#c78f7d', 'leaving per plan'], ['#b3abb0', 'vacant, fit-out or handover']]} /></Section>
    </>
  )
}

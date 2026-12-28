import { useMemo, useState } from 'react'
import { camerasFor, unitDoor } from '../../data/coverage'
import { NAME_KN } from '../../data/kannada'
import { levelById, PLAN_LABEL } from '../../data/mall'
import type { Unit } from '../../data/types'
import { clockText, num, sqm } from '../../lib/format'
import { useLive, useReading } from '../../server/liveStore'
import { useZones, zoneAt } from '../../server/zones'
import { select, setPanel, useTwin } from '../../state/store'
import { CATEGORY } from '../../twin/build/palette'
import { Badge, Button, Facts, Figure, PanelHead, Section } from '../bits'
import { HistoryChart } from '../HistoryChart'
import { STATUS } from '../HoverCard'
import { FootageForm, MaintenanceForm, RouteForm } from './UnitActions'

type Doing = 'footage' | 'maintenance' | 'route' | null

export function UnitPanel({ unit: u }: { unit: Unit }) {
  const [doing, setDoing] = useState<Doing>(null)
  const zones = useZones((s) => s.zones), door = useMemo(() => unitDoor(u), [u])
  const zone = zoneAt(zones, u.level, door), z = useReading(zone?.id), open = u.status === 'operational'
  const cams = useMemo(() => camerasFor(u.level, door), [u, door])
  const tickets = useLive((s) => s.tickets).filter((t) => t.unitId === u.id && t.status !== 'closed')
  const incidents = useLive((s) => s.incidents).filter((i) => i.location?.unitId === u.id).slice(-3).reverse()
  const readings = useLive((s) => s.readings), live = useLive((s) => s.link === 'live')
  const facts: [string, React.ReactNode][] = [
    ['Category', CATEGORY[u.category].label + (u.anchor ? ' (anchor)' : u.kiosk ? ' (kiosk)' : '')],
    ['Area', u.areaSqft ? sqm(u.areaSqft) : 'Not printed'],
    ['Status', <Badge key="s" tone={open ? 'ok' : 'attention'}>{STATUS[u.status]}</Badge>],
    ['Source', u.source === 'plan-feb24' ? PLAN_LABEL : 'Public listing newer than the plan'],
  ]
  const act = (d: Doing) => setDoing((x) => (x === d ? null : d))
  return (
    <>
      <PanelHead over={`${u.unitNo || 'No unit number on the plan'}, ${levelById.get(u.level)!.name}`} title={u.name} kn={NAME_KN[u.name]} onClose={() => useTwin.setState({ selected: null, focus: null })} />
      <div className="px-4 pb-3"><Facts rows={facts} />{u.note && <p className="mt-2 text-fine text-ink-2">{u.note}</p>}</div>
      <div className="grid grid-cols-3 gap-1.5 px-4 pb-3">
        <Button kind={doing === 'route' ? 'main' : 'quiet'} aria-expanded={doing === 'route'} onClick={() => act('route')}>Route</Button>
        <Button kind={doing === 'footage' ? 'main' : 'quiet'} aria-expanded={doing === 'footage'} disabled={!open || !live} onClick={() => act('footage')}>Footage</Button>
        <Button kind={doing === 'maintenance' ? 'main' : 'quiet'} aria-expanded={doing === 'maintenance'} disabled={!open || !live} onClick={() => act('maintenance')}>Repair</Button>
      </div>
      {doing === 'route' && <RouteForm unit={u} />}
      {doing === 'footage' && <FootageForm unit={u} />}
      {doing === 'maintenance' && <MaintenanceForm unit={u} />}
      <Section title="Around the shop now" aside={zone?.name}>
        {z ? <>
          <div className="grid grid-cols-3 gap-3">
            <Figure value={num(Number(z.people))} label="people in zone" />
            <Figure value={num(Number(z.dwellMin))} unit="min" label="typical stay" />
            <Figure value={num(Number(z.tempC), 1)} unit="°C" label="air" tone={Number(z.tempC) > 25.5 ? 'attention' : undefined} />
          </div>
          <div className="mt-3"><HistoryChart id={zone!.id} channel="people" label="People in this zone, 24 h" /></div>
          <p className="mt-2 text-fine text-ink-2">Floor power {num(Number(readings[`MTR-LVL-${u.level}`]?.kw ?? 0))} kW. The shop's own supply is not metered.</p>
        </> : <p className="text-ink-2">Waiting for simulator.</p>}
      </Section>
      <Section title="Cameras that see it" aside="positions assumed">
        {cams.length ? <ul className="-mx-2">{cams.map((c) => {
          const health = readings[c.id]?.health
          return <li key={c.id}><button onClick={() => select(c.id)} className="flex w-full items-baseline gap-2 rounded-sm px-2 py-1 text-left hover:bg-brand-wash"><span className="num font-medium">{c.id}</span><span className="text-fine text-ink-2">{c.label}, {String(c.meta?.nvr)}</span>{health && health !== 'ok' && <span className="ml-auto"><Badge tone="critical">{String(health)}</Badge></span>}</button></li>
        })}</ul> : <p className="text-ink-2">No camera within 24 m faces this door.</p>}
      </Section>
      <Section title="Open tickets" aside={live ? num(tickets.length) : undefined}>
        {tickets.length ? <ul className="space-y-1">{tickets.map((t) => <li key={t.id} className="flex items-baseline justify-between gap-2"><span>{t.title}</span><span className="num text-fine whitespace-nowrap text-ink-2">due {clockText(t.dueAt)}</span></li>)}</ul> : <p className="text-ink-2">{live ? 'None.' : 'Waiting for simulator.'}</p>}
        {incidents.map((i) => <button key={i.id} onClick={() => { useTwin.setState({ incidentId: i.id }); setPanel('incident') }} className="mt-1 block text-left text-brand underline underline-offset-2">{i.id}: {i.title}</button>)}
      </Section>
    </>
  )
}

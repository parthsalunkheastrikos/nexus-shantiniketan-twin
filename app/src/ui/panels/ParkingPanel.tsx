import { useState } from 'react'
import { clockText, num } from '../../lib/format'
import { api } from '../../server/client'
import { useLive } from '../../server/liveStore'
import { goView, select, setMode, useTwin } from '../../state/store'
import { Badge, Button, field, Figure, Gauge, Section, useAction } from '../bits'
import { useFetch } from '../useFetch'
import { Head, row, Waiting } from './LayerPanels'

export function ParkingPanel() {
  const { data: p } = useFetch(api.parking, 'parking', 3000), { data: reads } = useFetch(() => api.anpr({ limit: 6 }), 'anpr', 6000), view = useTwin((s) => s.view)
  if (!p) return <><Head title="Parking" line="Bays, entries and signs, run by 360 Info Solutions" /><Waiting /></>
  return (
    <>
      <Head title="Parking" line="Bays, entries and signs, run by 360 Info Solutions" />
      <div className="grid grid-cols-3 gap-3 px-4 pb-3">
        <Figure value={num(p.totals.carsFree)} label={`of ${num(p.totals.cars)} car bays free`} /><Figure value={num(p.totals.twFree)} label={`of ${num(p.totals.twoWheelers)} two-wheeler`} /><Figure value={num(p.totals.entriesToday)} label="entries today" />
      </div>
      {view !== 'exploded' && <div className="px-4 pb-3"><Button className="w-full" onClick={() => goView('exploded')}>Show every parking level</Button></div>}
      <Section title="Levels" aside="split assumed">
        <ul className="-mx-2">{p.zones.map((z) => {
          const pct = z.usedPct ?? (z.carsUsed / Math.max(1, z.cars)) * 100
          return <li key={z.id}><button className={`${row} flex-wrap`} onClick={() => select(z.id)}><span className="font-medium">{z.name}</span><span className="num ml-auto text-fine text-ink-2">{num(z.carsFree)} free of {z.cars}</span><span className="w-full"><Gauge label={z.name} pct={pct} tone={pct >= 95 ? 'critical' : pct >= 85 ? 'attention' : 'brand'} /></span></button></li>
        })}</ul>
      </Section>
      <Section title="Entries" aside="cars waiting">
        <ul className="-mx-2">{p.gates.map((g) => {
          const b = p.barriers?.find((x) => x.id === g.id.replace('GATE', 'BAR'))
          return <li key={g.id}><button className={row} onClick={() => select(g.id)}><span className="font-medium">{b?.entry ? `${b.entry}, ` : ''}{b?.entry ? g.label.toLowerCase() : g.label}</span>{b?.status === 'fault' && <Badge tone="critical">Barrier fault</Badge>}<span className={`num ml-auto ${g.queue >= 10 ? 'font-semibold text-critical' : 'text-ink-2'}`}>{num(g.queue)}</span></button></li>
        })}</ul>
        <h4 className="mt-2 mb-1 flex items-baseline justify-between text-fine text-ink-2">Signs for drivers{p.redirect && <Badge tone="attention">Redirecting</Badge>}</h4>
        <ul className="space-y-1">{p.signs.map((s) => <li key={s.id} className="num rounded-sm bg-ink px-2 py-1 text-center font-medium text-attention">{s.message}</li>)}</ul>
      </Section>
      <FindCar />
      <Section title="Number plates read">
        <table className="num w-full text-fine"><tbody>{reads?.reads.map((r) => <tr key={r.at + r.plate}><td className="py-0.5 text-ink-2">{clockText(r.at)}</td><td>{r.plate}</td><td className="text-ink-2">{r.dir}</td><td className="text-right">{r.whitelisted ? 'on the list' : r.validated ? 'validated' : r.kind === 'car' ? 'visitor' : 'two-wheeler'}</td></tr>)}</tbody></table>
      </Section>
    </>
  )
}
function FindCar() {
  const [plate, setPlate] = useState('KA 00 NX 1001'), a = useAction(), on = useLive((s) => s.link === 'live')
  const go = () => a.run(async () => {
    const { vehicle: v } = await api.findCar(plate.trim().toUpperCase())
    setMode('parking'); select(v.zoneId)
    useTwin.setState({ focus: { ids: [v.zoneId], label: `${v.plate}: ${v.zoneName}, bay ${v.bay}` } })
  })
  return (
    <Section title="Find my car">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void go() }}>
        <label className="min-w-0 flex-1"><span className="sr-only">Number plate</span><input value={plate} onChange={(e) => setPlate(e.target.value)} className={`${field} num uppercase`} /></label>
        <Button type="submit" kind="main" disabled={a.busy || !on}>Find</Button>
      </form>{a.note}
    </Section>
  )
}

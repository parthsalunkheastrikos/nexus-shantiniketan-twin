import { useState } from 'react'
import { clockText, num } from '../../lib/format'
import { api } from '../../server/client'
import { useLive } from '../../server/liveStore'
import { goView, select, setMode, useTwin } from '../../state/store'
import { Badge, Button, field, Figure, Gauge, Section, useAction } from '../bits'
import { useFetch } from '../useFetch'
import { Head, row, Waiting } from './LayerPanels'

export function ParkingPanel() {
  const { data: p } = useFetch(api.parking, 'parking', 3000), { data: reads } = useFetch(() => api.anpr({ limit: 12 }), 'anpr', 6000), view = useTwin((s) => s.view)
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
      <Section title="Entries and exits" aside="waiting in / out">
        <ul className="-mx-2">{p.gates.map((g) => {
          const b = p.barriers?.find((x) => x.id === g.id.replace('GATE', 'BAR'))
          return <li key={g.id}><button className={row} onClick={() => select(g.id)}><span className="font-medium">{b?.entry ? `${b.entry}, ` : ''}{b?.entry ? g.label.toLowerCase() : g.label}</span>{b?.status === 'fault' && <Badge tone="critical">Barrier fault</Badge>}<span className={`num ml-auto ${g.queue >= 10 ? 'font-semibold text-critical' : 'text-ink-2'}`}>{num(g.queue)}</span><span className={`num w-10 text-right ${g.exitQueue >= 10 ? 'font-semibold text-critical' : 'text-ink-2'}`}>{num(g.exitQueue)}</span></button></li>
        })}</ul>
        <h4 className="mt-2 mb-1 flex items-baseline justify-between text-fine text-ink-2">Signs for drivers{p.redirect && <Badge tone="attention">Redirecting</Badge>}</h4>
        <ul className="space-y-1">{p.signs.map((s) => <li key={s.id} className="num rounded-sm bg-ink px-2 py-1 text-center font-medium text-attention">{s.message}</li>)}</ul>
      </Section>
      <Stays />
      <FindCar />
      <Section title="FASTag and number plates read" aside="simulated">
        <table className="num w-full text-fine"><tbody>{reads?.reads.map((r) => <tr key={r.at + r.plate}><td className="py-0.5 text-ink-2">{clockText(r.at)}</td><td>{r.plate}</td><td className="text-ink-2">{r.dir}</td><td className={r.tag === 'mismatch' ? 'font-semibold text-critical' : 'text-ink-2'}>{r.tag === 'read' ? 'FASTag' : r.tag === 'mismatch' ? 'tag ≠ plate' : 'plate only'}</td><td className="text-right">{r.whitelisted ? 'on the list' : r.pass ? 'monthly pass' : r.validated ? 'validated' : r.kind === 'car' ? 'visitor' : 'two-wheeler'}</td></tr>)}</tbody></table>
      </Section>
    </>
  )
}
function FindCar() {
  const [plate, setPlate] = useState('KA 00 NX 1001'), a = useAction(), on = useLive((s) => s.link === 'live')
  const go = () => a.run(async () => {
    const { vehicle: v } = await api.findCar(plate.trim().toUpperCase())
    setMode('parking'); select(v.zoneId)
    useTwin.setState({ focus: { ids: [v.zoneId], label: `${v.plate}: ${v.zoneName}, ${v.levelName}` } })
  })
  return (
    <Section title="Find my car">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void go() }}>
        <label className="min-w-0 flex-1"><span className="sr-only">Number plate</span><input value={plate} onChange={(e) => setPlate(e.target.value)} className={`${field} num uppercase`} /></label>
        <Button type="submit" kind="main" disabled={a.busy || !on}>Find</Button>
      </form>{a.note}
      <p className="mt-1.5 text-fine text-ink-2">Level and zone only: gate reads cannot know the bay. <a href="/findcar" className="text-brand underline underline-offset-2">Phone page for customers</a></p>
    </Section>
  )
}

const hours = (minutes: number) => `${Math.floor(minutes / 60)} h ${minutes % 60} min`
/** Time parked, passes and today's traffic, and whose data each of them is. */
function Stays() {
  const { data: s } = useFetch(api.stays, 'stays', 5000)
  if (!s) return null
  const { overstays: o, report: r, passes, sources } = s, soon = passes.passes.filter((p) => p.status !== 'active')
  return (
    <>
      <Section title={o.afterClosing ? 'Still inside after closing' : `Over ${o.limitHours} hours`} aside={`${o.count} ${o.count === 1 ? 'vehicle' : 'vehicles'}`}>
        {o.afterClosing && <p className="mb-1 text-attention-ink">For security. Entry picture: simulated, not stored.</p>}
        {!o.count && <p className="text-ink-2">None.</p>}
        <ul>{o.list.slice(0, 5).map((v) => <li key={v.plate} className="flex items-baseline gap-2 border-b border-rule py-1 last:border-0">
          {o.afterClosing && <EntryPicture plate={v.plate} />}<span><b className="num font-semibold">{v.plate}</b><span className="block text-fine text-ink-2">{v.zoneName}, in at {clockText(v.enteredAt)}</span></span><span className="num ml-auto whitespace-nowrap">{hours(v.minutes)}</span></li>)}</ul>
        {s.exitNotRead.length > 0 && <details className="mt-1.5"><summary className="cursor-pointer text-ink-2">Exit not read: {s.exitNotRead.length}, not counted as overstays</summary><ul className="num text-fine">{s.exitNotRead.map((v) => <li key={v.plate + v.leftAt}>{v.plate}, in {clockText(v.enteredAt)}, barrier opened {clockText(v.leftAt)}</li>)}</ul></details>}
      </Section>
      <Section title="Monthly passes" aside={`notice ${passes.noticeDays} days`}>
        {!soon.length && <p className="text-ink-2">None expiring.</p>}
        <ul className="num text-fine">{soon.map((p) => <li key={p.id} className="flex justify-between gap-2 py-0.5"><span>{p.plate}</span><Badge tone={p.status === 'expired' ? 'critical' : 'attention'}>{p.status === 'expired' ? `Ended ${-p.daysLeft} ${p.daysLeft === -1 ? 'day' : 'days'} ago` : `Ends in ${p.daysLeft} ${p.daysLeft === 1 ? 'day' : 'days'}`}</Badge></li>)}</ul>
        <p className="mt-1 text-fine text-ink-2">{passes.passes.length} passes. Renewal stays with the parking operator.</p>
      </Section>
      <Section title="Traffic and stay today">
        <p>{num(r.entries)} came in, {num(r.left)} left{r.averageStayMin !== null && <>, average stay {hours(r.averageStayMin)}</>}.</p>
        <ul className="num text-fine">{r.stays.map((x) => <li key={x.label} className="flex justify-between gap-2"><span className="text-ink-2">{x.label}</span><span>{num(x.visits)}</span></li>)}</ul>
      </Section>
      <Section title="Whose data">
        <p className="font-medium">From the 360 Info Solutions / Park+ system (simulated feed)</p><ul className="list-disc pl-4 text-fine text-ink-2">{sources.fromOperator.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="mt-2 font-medium">What S!aP adds</p><ul className="list-disc pl-4 text-fine text-ink-2">{sources.added.map((x) => <li key={x}>{x}</li>)}</ul>
      </Section>
    </>
  )
}
/** There is no camera picture to show: a drawn stand-in that says so. */
const EntryPicture = ({ plate }: { plate: string }) => (
  <svg viewBox="0 0 48 32" className="h-8 w-12 shrink-0 self-center rounded-sm bg-ink" role="img" aria-label={`Simulated entry picture of ${plate}`}>
    <path d="M10 18l4-8h20l4 8v6H10z" className="fill-ink-3" /><rect x="17" y="19" width="14" height="4" className="fill-sheet" /><text x="24" y="7" textAnchor="middle" fontSize="6" className="fill-sheet">SIM</text>
  </svg>
)

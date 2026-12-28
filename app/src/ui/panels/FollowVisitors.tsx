import { useState } from 'react'
import { num } from '../../lib/format'
import { api } from '../../server/client'
import { useLive } from '../../server/liveStore'
import { useZones } from '../../server/zones'
import { goView, useTwin } from '../../state/store'
import { Button, Figure, Section } from '../bits'
import { Chart } from '../Chart'
import { useFetch } from '../useFetch'
import { n0, row } from './LayerPanels'

const OPEN = 10, CLOSE = 22
const hourOf = (t: number) => ((((t / 3.6e6 + 5.5) % 24) + 24) % 24)
const VIEWS = [['air', 'Air'], ['follows', 'Follows visitors'], ['fixed', 'Fixed schedule']] as const

/** Lighting of the whole mall today, as it ran and as it would have run at full level through the opening hours. */
async function today(zones: string[]) {
  let real = 0, fixed = 0
  await Promise.all(zones.map(async (z) => {
    const [kw, level] = await Promise.all([api.history({ id: `LGT-${z}`, channel: 'kw' }), api.history({ id: `LGT-${z}`, channel: 'levelPct' })])
    kw.points.forEach(([t, v], i) => { const l = level.points[i]?.[1] ?? 0; real += v / 4; fixed += (hourOf(t) >= OPEN && hourOf(t) < CLOSE && l > 0 ? (v / l) * 100 : v) / 4 })
  }))
  return { real, fixed }
}

/** The same building twice: lights and air by the clock, or by the people who are there. The switch repaints the twin. */
export function FollowVisitors() {
  const zones = useZones((s) => s.zones), r = useLive((s) => s.readings), quarter = useLive((s) => (s.clock ? Math.floor(s.clock.time / 9e5) : 0)), view = useTwin((s) => s.energyView), [pick, setPick] = useState('TF-FC')
  const list = zones.map((z) => ({ z, light: r[`LGT-${z.id}`], air: r[`AHU-${z.id}-1`], here: r[z.id] })).filter((x) => x.light)
  const { data: day } = useFetch(() => today(list.map((x) => x.z.id)), `light-${quarter}-${list.length}`), { data: h } = useFetch(() => api.history({ id: `LGT-${pick}`, channel: 'levelPct' }), `lvl-${pick}-${quarter}`)
  if (!list.length) return null
  const kw = list.reduce((s, x) => s + n0(x.light!.kw), 0), full = list.reduce((s, x) => s + (n0(x.light!.levelPct) ? (n0(x.light!.kw) / n0(x.light!.levelPct)) * 100 : 0), 0), name = zones.find((z) => z.id === pick)?.name ?? pick
  return (
    <Section title="Light and air follow visitors">
      <div role="group" aria-label="What the floors show" className="flex rounded-sm bg-well">{VIEWS.map(([k, label]) => <button key={k} aria-pressed={view === k} onClick={() => useTwin.setState({ energyView: k })} className={`flex-1 rounded-sm px-1.5 py-1.5 text-fine font-medium ${view === k ? 'bg-brand text-on-brand' : 'hover:text-brand'}`}>{label}</button>)}</div>
      <div className="mt-3 grid grid-cols-2 gap-3"><Figure value={num(kw)} unit="kW" label="lighting now, follows visitors" /><Figure value={num(full)} unit="kW" label="now, on a fixed schedule" /></div>
      {day && day.fixed > 0 && <p className="mt-3">Last 24 hours: <b className="num">{num(day.real)} kWh</b> against <b className="num">{num(day.fixed)} kWh</b> with every light at full level from {OPEN}:00 to {CLOSE}:00.</p>}
      <p className="mt-1 text-fine text-ink-2">Worked out from the simulation, zone by zone. It shows the principle; it is not a measured saving.</p>
      {h && h.points.length > 1 && <div className="mt-3"><Chart label={`Light level, ${name}`} unit="%" series={[{ name: 'Follows visitors', points: h.points }, { name: 'Fixed schedule', points: h.points.map(([t, v]) => [t, hourOf(t) >= OPEN && hourOf(t) < CLOSE ? 100 : v]) }]} /></div>}
      <ul className="-mx-2 mt-2">{[...list].sort((a, b) => n0(a.light!.levelPct) - n0(b.light!.levelPct)).slice(0, 8).map(({ z, light, air, here }) => (
        <li key={z.id}><button onClick={() => setPick(z.id)} aria-pressed={pick === z.id} className={`${row} ${pick === z.id ? 'bg-brand-wash' : ''}`}><span className="font-medium">{z.name}</span><span className="num ml-auto text-fine text-ink-2">{num(n0(here?.loadPct))}% full, light {num(n0(light!.levelPct))}%{air ? `, air ${num(n0(air.commandPct))}%` : ''}</span></button></li>
      ))}</ul>
      <p className="text-fine text-ink-2">The eight zones with the lowest light level. On a fixed schedule each would stand at 100%.</p>
      <Button className="mt-2 w-full" onClick={() => goView('exploded')}>Compare all floors</Button>
    </Section>
  )
}

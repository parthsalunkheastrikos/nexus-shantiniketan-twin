import { levelById, PLAN_LABEL } from '../../data/mall'
import type { Area } from '../../data/types'
import { num } from '../../lib/format'
import { interior, polyArea } from '../../lib/geo'
import { camerasFor } from '../../data/coverage'
import { useReading } from '../../server/liveStore'
import { useZones, zoneAt } from '../../server/zones'
import { select, useTwin } from '../../state/store'
import { Facts, PanelHead, Section } from '../bits'
import { row, n0 } from './LayerPanels'

const KIND: Record<Area['kind'], string> = {
  passage: 'Mall passage', bridge: 'Bridge', atriumVoid: 'Atrium', steps: 'Stepped seating', toilet: 'Washroom', service: 'Service room', liftCore: 'Lift', stair: 'Stair', escalator: 'Escalator', lobby: 'Lobby',
  parking: 'Car park', ramp: 'Ramp', outdoor: 'Outdoor area', seating: 'Seating', auditorium: 'Cinema hall', pool: 'Pool', garden: 'Garden', office: 'Office',
}
export function AreaPanel({ area: a }: { area: Area }) {
  const at = interior(a.polygon), zone = zoneAt(useZones((s) => s.zones), a.level, at), z = useReading(zone?.id), cams = camerasFor(a.level, at, 5)
  const internal = a.kind === 'escalator' && /internal/.test(a.label ?? '')
  return (
    <>
      <PanelHead over={`${KIND[a.kind]}, ${levelById.get(a.level)!.name}`} title={a.label?.replace(/ \((judged|direction judged)[^)]*\)/, '') ?? KIND[a.kind]} onClose={() => useTwin.setState({ selected: null, focus: null })} />
      <div className="px-4 pb-4"><Facts rows={[['Size', `${num(polyArea(a.polygon))} m²`], ['Id', a.id], ['Source', PLAN_LABEL], ...(z ? [['Zone', `${zone!.name}, ${num(n0(z.people))} people, ${num(n0(z.tempC), 1)} °C`] as [string, string]] : [])]} />
        {internal && <p className="mt-2 text-fine text-ink-2">This one belongs to the shop, so it is not one of the mall's 18.</p>}</div>
      <Section title="Cameras nearby" aside="positions assumed">{cams.length ? <ul className="-mx-2">{cams.map((c) => <li key={c.id}><button className={row} onClick={() => select(c.id)}><span className="num font-medium">{c.id}</span><span className="text-fine text-ink-2">{c.label}</span></button></li>)}</ul> : <p className="text-ink-2">None within 24 m.</p>}</Section>
    </>
  )
}

import { useState } from 'react'
import { areaForAsset, levelById, objectById } from '../../data/mall'
import type { Asset, AssetType } from '../../data/types'
import { num } from '../../lib/format'
import { api } from '../../server/client'
import { isActive, useLive, useReading } from '../../server/liveStore'
import type { Reading } from '../../server/types'
import { select, useTwin } from '../../state/store'
import { useRooms } from '../../twin/rooms'
import { assetTone } from '../../twin/layers'
import { Badge, Button, Facts, Gauge, PanelHead, Section, useAction } from '../bits'
import { CameraTile } from '../CameraTile'
import { HistoryChart } from '../HistoryChart'
import { typeName } from '../searchIndex'
import { n0, openIncident } from './LayerPanels'

const WORD: Record<string, string> = {
  ok: 'Good', running: 'Running', night: 'Night mode', off: 'Off', standby: 'Standby', stopped: 'Stopped by staff', open: 'Open', closed: 'Closed', slow: 'Slow', cordoned: 'Cordoned off',
  fault: 'Fault', working: 'Working', due: 'Clean soon', cleaning: 'Being cleaned', attention: 'Needs a visit', recording: 'Recording', offline: 'Offline', tampered: 'View blocked',
}
/** The stored channel worth drawing for each kind of equipment. */
const TREND: Partial<Record<AssetType, [string, string]>> = {
  ahu: ['damperPct', 'Damper position, 24 h'], chiller: ['kw', 'Power, 24 h'], coolingTower: ['kw', 'Power, 24 h'], pump: ['kw', 'Power, 24 h'], meter: ['kwh', 'Energy per quarter hour, 24 h'],
  washroom: ['uses', 'Visits per quarter hour, 24 h'], parkingZone: ['carsUsed', 'Cars parked, 24 h'], gate: ['queue', 'Queue, 24 h'],
}
type Rows = [string, React.ReactNode][]

function rows(a: Asset, r: Reading | undefined, zone: Reading | undefined): Rows {
  const m = a.meta ?? {}
  const v = (k: string, unit = '', d = 0) => (r && typeof r[k] === 'number' ? `${num(r[k], d)}${unit && ` ${unit}`}` : 'No reading')
  switch (a.type) {
    case 'camera': return [['Recorder', `${m.nvr}, channel ${m.channel}`], ['Looks at', m.view === 'backOfHouse' ? 'Back of house' : String(m.view)], ['Direction', `${a.heading ?? 0}° from north`], ['Zone', a.zone ?? 'Terrace']]
    case 'nvr': return [['Cameras', `${v('camerasOk')} of ${v('cameras')} good`], ['Channels', `64, ${64 - n0(r?.cameras ?? m.cameras)} spare`]]
    case 'ahu': return [['Command', v('commandPct', '%')], ['Damper', v('damperPct', '%')], ['Power', v('kw', 'kW', 1)], ['Serves', String(m.serves ?? a.zone)], ['Air there', zone ? `${num(n0(zone.tempC), 1)} °C, CO2 ${num(n0(zone.co2))} ppm` : 'No reading']]
    case 'chiller': return [['Load', v('loadPct', '%')], ['Power', v('kw', 'kW')], ['Efficiency', n0(r?.cop) ? `COP ${num(n0(r?.cop), 2)}` : 'Not running'], ['Above normal', v('excessPct', '%')], ['Duty', m.standby ? 'Standby machine' : 'Lead']]
    case 'lift': return [['Use', m.use === 'service' ? 'Service lift' : 'Passenger lift'], ['Trips', v('tripsPerHour', 'an hour')], ['Serves', Array.isArray(m.serves) ? m.serves.join(', ') : 'All floors']]
    case 'escalator': return [['Direction', m.direction === 'down' ? 'Down' : 'Up']]
    case 'washroom': return [['Visits today', v('usesToday')], ['Since cleaning', v('usesSinceClean')], ['Odour index', `${v('odour')} of 100`], ['Soap', v('soapPct', '%')], ['Tissue', v('tissuePct', '%')], ['Exhaust fan', r?.exhaustFan === 'stopped' ? 'Stopped' : 'Running']]
    case 'parkingZone': return [['Cars', `${v('carsUsed')} of ${num(n0(m.cars))}`], ['Free', v('carsFree')], ...(n0(m.twoWheelers) ? [['Two-wheelers', `${v('twUsed')} of ${num(n0(m.twoWheelers))}`]] as Rows : [])]
    case 'gate': return m.kind === 'vehicle'
      ? [['Arriving', v('perMin', 'a min', 1)], ['Let in', v('passPerMin', 'a min', 1)], ['Waiting', v('queue', 'cars')], ['On main road', v('onRoad', 'cars')], ['Lanes', String(m.lanes)]]
      : [['Arriving', v('perMin', 'a min')], ['Waiting', v('queue', 'people')], ['Wait', v('waitSec', 's')], ['In 10 min', v('queueIn10', 'people')], ['Lanes open', v('lanesOpen')], ['Came in today', v('entriesToday')]]
    case 'signage': return [['Shows', r ? String(r.message) : 'No reading'], ['For', String(m.audience)]]
    case 'sensor': return zone ? [['Air', `${num(n0(zone.tempC), 1)} °C`], ['CO2', `${num(n0(zone.co2))} ppm`]] : []
    default: return Object.entries(r ?? {}).filter(([k]) => k !== 'status').slice(0, 8).map(([k, x]): [string, string] => [label(k), typeof x === 'number' ? num(x, 1) : typeof x === 'boolean' ? (x ? 'Yes' : 'No') : x])
  }
}
const label = (k: string) => k.replace(/Pct$/, ' %').replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`).replace(/^./, (c) => c.toUpperCase())

export function AssetPanel({ asset: a }: { asset: Asset }) {
  const m = a.meta ?? {}, r = useReading(a.id), zone = useReading(typeof m.serves === 'string' ? m.serves : a.zone), live = useLive((s) => s.link === 'live')
  const incident = useLive((s) => s.incidents).find((i) => isActive(i) && (i.location?.assetId === a.id || i.cameraIds.includes(a.id)))
  const area = objectById.get(areaForAsset.get(a.id) ?? ''), tone = assetTone(a.id, a.type, r) ?? 'ok', trend = TREND[a.type]
  const drawn = useRooms((s) => s.bays[a.level]?.length)
  const status = String(r?.status ?? r?.health ?? (a.type === 'camera' && live ? 'ok' : ''))
  const assumed = m.assumed ? 'Assumed equipment' : m.positionAssumed ? 'Position assumed' : m.directionAssumed ? 'Direction assumed' : m.splitAssumed ? 'Bay split assumed' : null
  return (
    <>
      <PanelHead over={`${typeName(a.type)}, ${m.basement ? `Basement ${String(m.basement).slice(1)}` : levelById.get(a.level)!.name}`} title={a.label} onClose={() => useTwin.setState({ selected: null, focus: null })}>
        <p className="mt-1 flex flex-wrap items-baseline gap-1.5">
          <span className="num text-ink-2">{a.id}</span>
          {status && <Badge tone={tone === 'critical' || tone === 'attention' || tone === 'ok' ? tone : 'plain'}>{WORD[status] ?? status}</Badge>}
          {assumed && <Badge>{assumed}</Badge>}
        </p>
      </PanelHead>
      {a.type === 'camera' && <div className="px-4 pb-3"><CameraTile id={a.id} /></div>}
      <div className="px-4 pb-4">
        <Facts rows={rows(a, r, zone)} />
        {a.type === 'parkingZone' && r && <div className="mt-2"><Gauge label="Bays used" pct={(n0(r.carsUsed) / Math.max(1, n0(m.cars))) * 100} tone={n0(r.carsFree) < 20 ? 'critical' : 'brand'} /></div>}
        {area?.kind === 'area' && area.area.label && <p className="mt-2 text-fine text-ink-2">On the plan: {area.area.label}</p>}
        {a.type === 'parkingZone' && !m.basement && drawn && <p className="mt-2 text-fine text-ink-2">The plan draws {drawn} bays on this deck. The count above assumes {num(n0(m.cars))}, so the twin fills the same share.</p>}
        {!!m.basement && <p className="mt-2 text-fine text-ink-2">The basements are not on the published plans. The bays shown are a schematic with the right count.</p>}
      </div>
      {incident && <Section title="Open incident"><button className="text-left text-brand underline underline-offset-2" onClick={() => openIncident(incident.id)}>{incident.title}</button></Section>}
      {trend && live && <Section title="Trend"><HistoryChart id={a.id} channel={trend[0]} label={trend[1]} /></Section>}
      {a.type === 'washroom' && live && <Feedback id={a.id} />}
      {a.type === 'gate' && m.kind === 'pedestrian' && <Section title="Security lanes"><Lanes gate={a.id} /></Section>}
    </>
  )
}
function Lanes({ gate }: { gate: string }) {
  const readings = useLive((s) => s.readings), side = gate.slice(-1)
  return <ul className="flex flex-wrap gap-1.5">{Object.entries(readings).filter(([k]) => k.startsWith(`LANE-${side}`)).map(([k, r]) => <li key={k}><button onClick={() => select(k)}><Badge tone={r.status === 'open' ? 'ok' : 'plain'}>{k.slice(5)} {String(r.status)}</Badge></button></li>)}</ul>
}
/** What a visitor sees after scanning the code by the door. */
function Feedback({ id }: { id: string }) {
  const [done, setDone] = useState<string | null>(null), a = useAction()
  const send = (rating: 1 | 2 | 5, issue?: string) => void a.run(async () => {
    const r = await api.washroomFeedback(id, { rating, issue })
    setDone(r.ticket ? `Ticket ${r.ticket.id} went to ${r.ticket.assignee ?? 'housekeeping'}.` : 'Thanks, noted.')
  })
  return (
    <Section title="Visitor feedback by QR code">
      {done ? <p role="status">{done}</p> : <div className="grid grid-cols-3 gap-1.5"><Button disabled={a.busy} onClick={() => send(5)}>Clean</Button><Button disabled={a.busy} onClick={() => send(2, 'No tissue')}>No tissue</Button><Button disabled={a.busy} onClick={() => send(1, 'Bad smell')}>Bad smell</Button></div>}
      {a.note}
      <a href={`/feedback?id=${id}`} target="_blank" rel="noreferrer" className="mt-2 inline-block text-brand underline underline-offset-2">Open the visitor's phone page</a>
    </Section>
  )
}

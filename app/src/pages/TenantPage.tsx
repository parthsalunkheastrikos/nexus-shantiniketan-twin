import { useMemo, useState } from 'react'
import { NAME_KN } from '../data/kannada'
import { levelById, UNITS } from '../data/mall'
import type { Unit } from '../data/types'
import { clockText, countdown, dayText, num, roleName } from '../lib/format'
import { api } from '../server/client'
import { useLive } from '../server/liveStore'
import type { FootageRequest, MaintenanceCategory, Tenant, Ticket } from '../server/types'
import { Badge, Button, field, Figure, useAction } from '../ui/bits'
import { ForYourShop } from './ForYourShop'
import { HourBars } from '../ui/panels/LayerPanels'
import { REPAIRS } from '../ui/panels/UnitActions'
import { useFetch } from '../ui/useFetch'
import { Frame } from './frame'

const TABS = [['shop', 'For your shop'], ['visitors', 'Visitors'], ['footage', 'CCTV footage'], ['repairs', 'Repairs'], ['parking', 'Parking']] as const
type Tab = (typeof TABS)[number][0]
const SHOPS = UNITS.filter((u) => u.status === 'operational' && u.level !== 'RF' && u.id !== 'UG-TOASTINA').sort((a, b) => a.name.localeCompare(b.name))

/** Self-service for shops: their visitors, footage requests, repairs and parking. A shop sees only its own data. */
export default function TenantPage() {
  const q = new URLSearchParams(location.search), [id, setId] = useState(SHOPS.find((u) => u.id === q.get('unit'))?.id ?? 'UG-012'), [tab, setTab] = useState<Tab>(TABS.find(([t]) => t === q.get('tab'))?.[0] ?? 'shop')
  const unit = SHOPS.find((u) => u.id === id)!, { data, error, again } = useFetch(() => api.tenant(id), `tenant-${id}`, 6000)
  const go = (u: string, t: Tab) => { setId(u); setTab(t); history.replaceState(null, '', `?unit=${u}&tab=${t}`) }
  return (
    <Frame title="Tenant portal" wide right={<a href={`/?at=${id}`} className="hidden font-medium text-brand underline underline-offset-2 sm:block">See the shop in the twin</a>}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-ink-2">{unit.unitNo}, {levelById.get(unit.level)!.name}</p><h1 className="text-hero font-bold">{unit.name}</h1>{NAME_KN[unit.name] && <p lang="kn" className="text-lead text-ink-2">{NAME_KN[unit.name]}</p>}</div>
        <label className="w-full sm:w-64"><span className="text-fine text-ink-2">Demo: act as another shop</span><select value={id} onChange={(e) => go(e.target.value, tab)} className={field}>{SHOPS.map((u) => <option key={u.id} value={u.id}>{u.name}, {u.unitNo || u.id}</option>)}</select></label>
      </div>
      <nav aria-label="Sections" className="mt-5 flex overflow-x-auto border-b border-rule">{TABS.map(([t, label]) => <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => go(id, t)} className={`relative min-h-11 px-4 font-medium whitespace-nowrap ${tab === t ? 'text-brand after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-brand' : 'text-ink-2'}`}>{label}</button>)}</nav>
      {error && <p role="alert" className="mt-4 text-critical">{error}</p>}
      <div className="py-6">
        {tab === 'shop' && <ForYourShop key={id} unit={unit} />}
        {tab === 'visitors' && <Visitors key={id} unit={unit} />}
        {tab === 'footage' && <Footage key={id} unit={unit} data={data} onChange={again} />}
        {tab === 'repairs' && <Repairs key={id} unit={unit} data={data} onChange={again} />}
        {tab === 'parking' && <Parking key={id} unit={unit} data={data} onChange={again} />}
      </div>
    </Frame>
  )
}

function Visitors({ unit }: { unit: Unit }) {
  const { data: d, error } = useFetch(() => api.insights(unit.id), `ins-${unit.id}`, 30000)
  if (error) return <p className="text-ink-2">{error}</p>
  if (!d) return <p className="text-ink-2">Loading your figures.</p>
  const top = Math.max(1, ...d.byDay.map((x) => x.passersBy)), was = d.previous?.captureRatePct, now = d.totals.captureRatePct
  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <section>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4"><Figure value={num(d.totals.visitors)} label="came in, 7 days" /><Figure value={num(d.totals.passersBy)} label="walked past" /><Figure value={now === null ? 'No data' : num(now, 1)} unit="%" label={was != null && now !== null ? `came in, ${num(was, 1)}% the week before` : 'of passers-by came in'} /><Figure value={num(d.totals.dwellMin)} unit="min" label="typical stay" /></div>
        <h2 className="mt-7 font-semibold">Each day</h2><p className="text-fine text-ink-2">Pale: walked past. Dark: came in.</p>
        <ul className="mt-2 space-y-1.5">{d.byDay.map((x) => <li key={x.date} className="grid grid-cols-[3.5rem_1fr_8.5rem] items-center gap-3"><span>{x.weekday.slice(0, 3)}</span><span className="relative block h-5 bg-well"><i className="absolute inset-y-0 left-0 bg-[oklch(0.82_0.05_326)]" style={{ width: `${(x.passersBy / top) * 100}%` }} /><i className="absolute inset-y-0 left-0 bg-brand" style={{ width: `${(x.visitors / top) * 100}%` }} /></span><span className="num text-right text-fine">{num(x.visitors)} of {num(x.passersBy)}{x.partial ? ' so far' : ''}</span></li>)}</ul>
      </section>
      <section>
        <h2 className="font-semibold">Right now</h2><p>{num(d.now.inStore)} people in the shop, {num(d.now.visitorsLast15Min)} came in during the last 15 minutes.</p>
        <h2 className="mt-5 font-semibold">Through the day</h2><HourBars rows={d.byHour.map((h) => [h.hour, h.visitors])} unit="visitors" label="Average per hour" />
        <p className="mt-4 rounded-sm bg-brand-wash p-3">{d.advice}</p>
        {d.peers && <p className="mt-3 text-ink-2">Similar shops: {num(d.peers.captureRatePct, 1)}% of passers-by come in ({d.peers.stores} shops, {d.peers.basis}).</p>}
        <p className="mt-3 text-fine text-ink-2">Modelled from the head count of {d.zone}. Your sales are never asked for.</p>
      </section>
    </div>
  )
}

const FR: Record<FootageRequest['status'], [string, 'plain' | 'brand' | 'ok' | 'critical' | 'attention']> = { 'awaiting-review': ['With the CCTV operator', 'brand'], 'awaiting-approval': ['Waiting for security', 'attention'], approved: ['Approved', 'ok'], rejected: ['Not approved', 'critical'], shared: ['Ready to view', 'ok'], revoked: ['Link withdrawn', 'plain'] }
const local = (ms: number) => new Date(ms + 5.5 * 3.6e6).toISOString().slice(0, 16)
const Two = ({ form, list }: { form: React.ReactNode; list: React.ReactNode }) => <div className="grid gap-8 lg:grid-cols-[20rem_1fr]"><section>{form}</section><section>{list}</section></div>

function Footage({ unit, data, onChange }: { unit: Unit; data: Tenant | null; onChange: () => void }) {
  const now = useLive((s) => s.clock?.time ?? 0), a = useAction(), [f, setF] = useState({ from: '', to: '', reason: '' }), [view, setView] = useState<string | null>(null)
  const from = f.from || (now ? local(now - 90 * 6e4) : ''), to = f.to || (now ? local(now - 60 * 6e4) : '')
  const open = (token: string) => void a.run(async () => { const { share: s } = await api.share(token); setView(`${s.clips.length} clips, watermark ${s.watermark}. ${s.note}`); onChange() })
  return <Two form={
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void a.run(async () => { await api.requestFootage(unit.id, { from, to, reason: f.reason }); setF({ from: '', to: '', reason: '' }); onChange() }) }}>
      <h2 className="text-lead font-semibold">Ask for footage</h2>
      <label className="block text-ink-2">From<input type="datetime-local" required value={from} onChange={(e) => setF({ ...f, from: e.target.value })} className={field} /></label>
      <label className="block text-ink-2">To<input type="datetime-local" required value={to} onChange={(e) => setF({ ...f, to: e.target.value })} className={field} /></label>
      <label className="block text-ink-2">What happened<textarea required minLength={5} maxLength={300} rows={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={field} /></label>
      <Button type="submit" kind="main" disabled={a.busy || !now} className="min-h-11 w-full">Send request</Button>{a.note}
      <p className="text-fine text-ink-2">S!aP searches all 9 recorders at once. The security lead approves before anything is shared.</p>
    </form>
  } list={<>
    <h2 className="text-lead font-semibold">Your requests</h2>{view && <p role="status" className="my-2 rounded-sm bg-ok-wash p-3">{view}</p>}
    {!data?.footageRequests.length && <p className="text-ink-2">None yet.</p>}
    {data?.footageRequests.map((r) => (
      <article key={r.id} className="border-t border-rule py-4">
        <p className="flex flex-wrap items-baseline justify-between gap-2"><span><b className="num font-semibold">{r.id}</b> {dayText(r.from)}, {clockText(r.from)} to {clockText(r.to)}</span><Badge tone={FR[r.status][1]}>{FR[r.status][0]}</Badge></p>
        <p>{r.reason}</p><p className="num text-ink-2">{r.clips.length} clips from {new Set(r.clips.map((c) => c.nvr)).size} recorders</p>
        {r.status === 'shared' && r.share && <Button kind="main" className="mt-2" disabled={a.busy} onClick={() => open(r.share!.token)}>Open the secure link</Button>}
        {r.share && <p className="num mt-1 text-fine text-ink-2">Link ends {dayText(r.share.expiresAt)}, {clockText(r.share.expiresAt)}. Opened {r.share.views} times.</p>}
        <details className="mt-2"><summary className="cursor-pointer text-ink-2">Audit trail, {r.audit.length} entries</summary><ol className="mt-1 text-fine">{r.audit.map((x, i) => <li key={i} className="py-0.5"><span className="num text-ink-2">{clockText(x.at)}</span> {x.actor}: {x.detail}</li>)}</ol></details>
      </article>
    ))}
  </>} />
}

function Repairs({ unit, data, onChange }: { unit: Unit; data: Tenant | null; onChange: () => void }) {
  const a = useAction(), [category, setCategory] = useState<MaintenanceCategory>('hvac'), [title, setTitle] = useState('')
  return <Two form={
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void a.run(async () => { await api.addTicket(unit.id, { category, title }); setTitle(''); onChange() }) }}>
      <h2 className="text-lead font-semibold">Report a problem</h2>
      <label className="block text-ink-2">Trade<select value={category} onChange={(e) => setCategory(e.target.value as MaintenanceCategory)} className={field}>{REPAIRS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="block text-ink-2">What is wrong<input required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The shop is too warm" className={field} /></label>
      <Button type="submit" kind="main" disabled={a.busy} className="min-h-11 w-full">Send</Button>{a.note}
    </form>
  } list={<><h2 className="text-lead font-semibold">Your tickets</h2>{!data?.tickets.length && <p className="text-ink-2">None open.</p>}{data?.tickets.map((t) => <TicketRow key={t.id} ticket={t} />)}</>} />
}
function TicketRow({ ticket: t }: { ticket: Ticket }) {
  const now = useLive((s) => s.clock?.time ?? 0), left = Date.parse(t.dueAt) - now
  return (
    <article className="border-t border-rule py-4">
      <p className="flex flex-wrap items-baseline justify-between gap-2"><b className="font-semibold">{t.title}</b>{t.status === 'closed' ? <Badge tone="ok">Done {t.closedAt && clockText(t.closedAt)}</Badge> : <span className={`num ${left < 0 ? 'text-critical' : 'text-ink-2'}`}>{countdown(left)}{left >= 0 ? ' left' : ''}</span>}</p>
      <p className="text-ink-2">{t.id}, {t.priority}, {roleName(t.role)}{t.status === 'in-progress' ? ', being worked on' : ''}</p>
      {t.finding && <div className="mt-2 rounded-sm bg-attention-wash p-3"><p className="font-medium">What the building data shows</p><p>{t.finding.text}</p></div>}
      {t.evidence && <dl className="mt-2 grid gap-x-6 sm:grid-cols-2">{t.evidence.map((e) => <div key={e.label} className="flex justify-between gap-3 border-b border-rule py-1"><dt className="text-ink-2">{e.label}</dt><dd className="num">{typeof e.value === 'number' ? num(e.value, 1) : e.value} {e.unit}</dd></div>)}</dl>}
      <ol className="mt-2 text-fine text-ink-2">{t.log.map((l, i) => <li key={i}><span className="num">{clockText(l.at)}</span> {l.text}</li>)}</ol>
    </article>
  )
}

function Parking({ unit, data, onChange }: { unit: Unit; data: Tenant | null; onChange: () => void }) {
  const a = useAction(), b = useAction(), [plate, setPlate] = useState(''), [name, setName] = useState(''), [bill, setBill] = useState({ plate: '', billNo: '', amount: '' })
  const { data: v, again } = useFetch(() => api.validations(unit.id), `val-${unit.id}`, 10000), { data: reads } = useFetch(() => api.anpr({ limit: 20, dir: 'in' }), 'anpr-in', 20000)
  const sample = useMemo(() => reads?.reads.find((r) => r.kind === 'car' && !r.whitelisted && !r.validated)?.plate, [reads])
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section>
        <h2 className="text-lead font-semibold">Staff and delivery vehicles</h2><p className="text-ink-2">Plates on this list open the barrier.</p>
        <form className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2" onSubmit={(e) => { e.preventDefault(); void a.run(async () => { await api.addVehicle(unit.id, { plate: plate.toUpperCase(), label: name || undefined, kind: 'car', benefit: 'free' }); setPlate(''); setName(''); onChange() }) }}>
          <input required aria-label="Number plate" placeholder="KA 00 TT 4321" value={plate} onChange={(e) => setPlate(e.target.value)} className={`${field} num uppercase`} /><input aria-label="Vehicle" placeholder="Delivery van" value={name} onChange={(e) => setName(e.target.value)} className={field} /><Button type="submit" kind="main" disabled={a.busy}>Add</Button>
        </form>{a.note}
        <ul className="mt-3">{data?.vehicles.map((x) => <li key={x.id} className="flex items-baseline justify-between gap-3 border-t border-rule py-2"><span><b className="num font-semibold">{x.plate}</b> {x.label}</span><span className="flex items-baseline gap-2">{x.parkedNow && <Badge tone="ok">Parked now</Badge>}<Button disabled={a.busy} onClick={() => void a.run(async () => { await api.removeVehicle(unit.id, x.id); onChange() })}>Remove</Button></span></li>)}{data && !data.vehicles.length && <li className="text-ink-2">No vehicles yet.</li>}</ul>
      </section>
      <section>
        <h2 className="text-lead font-semibold">Validate a customer's parking</h2><p className="text-ink-2">Bills from ₹{v ? num(v.minimumBill) : '500'} give free parking time.</p>
        <form className="mt-3 grid grid-cols-2 gap-2" onSubmit={(e) => { e.preventDefault(); void b.run(async () => { await api.validate(unit.id, { plate: bill.plate.toUpperCase(), billNo: bill.billNo, amount: Number(bill.amount) }); setBill({ plate: '', billNo: '', amount: '' }); again() }) }}>
          <input required aria-label="Customer number plate" placeholder="Number plate" value={bill.plate} onChange={(e) => setBill({ ...bill, plate: e.target.value })} className={`${field} num col-span-2 uppercase`} />
          <input required aria-label="Bill number" placeholder="Bill number" value={bill.billNo} onChange={(e) => setBill({ ...bill, billNo: e.target.value })} className={field} /><input required type="number" min={1} aria-label="Bill amount in rupees" placeholder="Amount in ₹" value={bill.amount} onChange={(e) => setBill({ ...bill, amount: e.target.value })} className={`${field} num`} />
          <Button type="submit" kind="main" disabled={b.busy} className="col-span-2 min-h-11">Validate</Button>
        </form>{b.note}
        {sample && !bill.plate && <p className="mt-1 text-fine text-ink-2">Parked now, for the demo: <button className="num text-brand underline" onClick={() => setBill({ ...bill, plate: sample })}>{sample}</button></p>}
        <ul className="mt-3">{v?.validations.map((x) => <li key={x.id} className="border-t border-rule py-2"><b className="num font-semibold">{x.plate}</b> <span className="num">₹{num(x.amount)}, free until {clockText(x.freeUntil)}</span><span className="block text-fine text-ink-2">Bill {x.billNo}, {x.zoneName}</span></li>)}</ul>
      </section>
    </div>
  )
}

import type { Unit } from '../data/types'
import { clockText, dayText, num } from '../lib/format'
import { api } from '../server/client'
import type { Shop, ShopAdvice } from '../server/types'
import { AdviceCard } from '../ui/AdviceCard'
import { Button, Figure, useAction } from '../ui/bits'
import { useFetch } from '../ui/useFetch'

const signed = (v: number) => `${v > 0 ? '+' : ''}${num(v, 1)}`
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`

/** What this shop should do, from its own figures. Other shops show only as an average. */
export function ForYourShop({ unit }: { unit: Unit }) {
  const { data: s, error, again } = useFetch(() => api.shop(unit.id), `shop-${unit.id}`, 10000)
  if (error) return <p className="text-ink-2">{error}</p>
  if (!s) return <p className="text-ink-2">Working out what to tell you.</p>
  const { compare: c, requests: r, validation: v } = s
  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <section>
        <h2 className="text-lead font-semibold">What to do</h2>
        <div className="mt-2 space-y-4">{s.cards.map((card) => <Card key={card.id} unit={unit.id} card={card} onChange={again} />)}</div>
      </section>
      <div className="space-y-6">
        <section>
          <h2 className="font-semibold">Is it you, or the mall?</h2>
          <div className="mt-2 grid grid-cols-3 gap-3"><Figure value={signed(c.youPct)} unit="%" label="your visitors, week on week" /><Figure value={signed(c.mallPct)} unit="%" label="the whole mall" />{c.category && <Figure value={signed(c.category.changePct)} unit="%" label={`average of ${c.category.stores} shops like yours`} />}</div>
          <p className="mt-2 text-ink-2">{verdict(s)}</p>
        </section>
        <section>
          <h2 className="font-semibold">Your next seven days</h2><p className="text-fine text-ink-2">What each weekday usually brings.</p>
          <table className="num mt-1 w-full"><thead className="text-left text-fine text-ink-2"><tr><th className="font-normal">Day</th><th className="text-right font-normal">Visitors</th><th className="text-right font-normal">Busiest hour</th></tr></thead>
            <tbody>{s.week.map((d) => <tr key={d.date} className="border-t border-rule"><td className="py-1">{d.weekday}</td><td className="text-right">{num(d.visitors)}</td><td className="text-right">{hh(d.busiestHour)}, {num(d.atBusiest)}</td></tr>)}</tbody></table>
        </section>
        <section>
          <h2 className="font-semibold">Your requests</h2>
          <p>{r.total ? `${r.onTime} done in time, ${r.late} late, ${r.open} still open.` : 'None on record.'}</p>
          <h2 className="mt-4 font-semibold">Parking validation</h2>
          <p>Your customers used it {num(v.week)} {v.week === 1 ? 'time' : 'times'} in the last 7 days, {num(v.today)} today.</p>
        </section>
        <p className="text-fine text-ink-2">Visitor figures are simulated and modelled from head counts. Your sales are never asked for, and no other shop is shown.</p>
      </div>
    </div>
  )
}

function verdict({ compare: c }: Shop) {
  const gap = c.youPct - (c.category?.changePct ?? c.mallPct)
  const than = c.category ? 'shops like yours' : 'the mall'
  return Math.abs(gap) < 1 ? `You moved with ${than}: the change is not about your shop.` : gap > 0 ? `You did better than ${than}.` : `You fell behind ${than}: look at what changed in your shop.`
}

function Card({ unit, card: c, onChange }: { unit: string; card: ShopAdvice; onChange: () => void }) {
  const a = useAction()
  const act = (action: 'approve' | 'done') => void a.run(async () => { await api.shopAct(unit, c.id, action); onChange() })
  return (
    <AdviceCard card={c} task={c.ticketId ? `${c.ticketId} is with the facility team.` : `On your list, by ${dayText(c.dueAt)} ${clockText(c.dueAt)}.`}>
      {c.status === 'proposed' && <Button kind="main" className="min-h-11 w-full" disabled={a.busy} onClick={() => act('approve')}>{c.id === 'comfort' ? 'Approve and send the request' : 'Approve'}</Button>}
      {c.status === 'approved' && !c.ticketId && <Button className="mt-2 min-h-11 w-full" disabled={a.busy} onClick={() => act('done')}>Mark as done</Button>}
      {a.note}
    </AdviceCard>
  )
}

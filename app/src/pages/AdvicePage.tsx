import { roleName } from '../lib/format'
import { api } from '../server/client'
import type { Advice } from '../server/types'
import { AdviceCard } from '../ui/AdviceCard'
import { Button, useAction } from '../ui/bits'
import { useFetch } from '../ui/useFetch'
import { Frame } from './frame'

const AREAS: [Advice['area'], string][] = [
  ['security', 'Security'], ['lighting', 'Lighting'], ['power', 'Power and plant'], ['dg', 'Diesel generators'], ['parking', 'Parking'], ['comfort', 'Comfort'],
  ['washrooms', 'Washrooms'], ['crowd', 'Queues and crowds'], ['tenants', 'Tenants'], ['footfall', 'Footfall'],
]

/** What management should do next, security first. Approving a card creates the task. */
export default function AdvicePage() {
  const { data, error, again } = useFetch(api.advice, 'advice', 8000)
  const cards = data?.advice ?? [], open = cards.filter((c) => c.status === 'proposed').length
  return (
    <Frame title="What to do" wide right={<a href="/" className="hidden font-medium text-brand underline underline-offset-2 sm:block">Back to the twin</a>}>
      <h1 className="text-title font-semibold">{data ? (cards.length ? `${open} ${open === 1 ? 'thing' : 'things'} to decide` : 'Nothing to decide right now') : 'Loading advice'}</h1>
      <p className="max-w-prose text-ink-2">Worked out from the stored readings by rules you can change in the twin. Effects are estimates, and all readings are simulated. Approving a card creates a task on the <a href="/staff" className="text-brand underline">staff list</a>.</p>
      {error && <p role="alert" className="mt-4 text-critical">{error}</p>}
      {AREAS.map(([area, label]) => {
        const list = cards.filter((c) => c.area === area)
        return list.length > 0 && (
          <section key={area} className="mt-6">
            <h2 className="mb-2 font-semibold">{label}</h2>
            <div className="grid gap-4 md:grid-cols-2">{list.map((c) => <Card key={c.id} card={c} onApproved={again} />)}</div>
          </section>
        )
      })}
    </Frame>
  )
}

function Card({ card: c, onApproved }: { card: Advice; onApproved: () => void }) {
  const a = useAction()
  return (
    <AdviceCard card={c} task={`Task ${c.ticketId} is with the ${roleName(c.role).toLowerCase()}.`}>
      {c.status === 'proposed' && <Button kind="main" className="min-h-11 w-full" disabled={a.busy} onClick={() => void a.run(async () => { await api.approveAdvice(c.id, 'mall-manager'); onApproved() })}>Approve as mall manager</Button>}
      {a.note}
    </AdviceCard>
  )
}

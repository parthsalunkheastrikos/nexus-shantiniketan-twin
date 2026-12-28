import { useState } from 'react'
import { ASSETS, levelById } from '../data/mall'
import { clockText } from '../lib/format'
import { api } from '../server/client'
import type { Ticket } from '../server/types'
import { Button, field, useAction } from '../ui/bits'
import { Frame } from './frame'

const ROOMS = ASSETS.filter((a) => a.type === 'washroom')
const PROBLEMS = ['No tissue', 'No soap', 'Wet floor', 'Bad smell', 'Something is broken']

/** What opens on a visitor's phone after scanning the code at a washroom door. No sign-in, no personal data. */
export default function VisitorPage() {
  const id = new URLSearchParams(location.search).get('id') ?? 'WC-03', room = ROOMS.find((r) => r.id === id) ?? ROOMS[0]
  const side = /\b(west|east)\b/i.exec(room.label)?.[1].toLowerCase()
  const [picked, setPicked] = useState<string[]>([]), [note, setNote] = useState(''), [done, setDone] = useState<{ ticket: Ticket | null } | null>(null), a = useAction()
  const send = (rating: 1 | 2 | 5) => void a.run(async () => setDone(await api.washroomFeedback(room.id, { rating, issue: rating === 5 ? undefined : [...picked, note.trim()].filter(Boolean).join(', ').slice(0, 200) || 'Not clean' })))
  return (
    <Frame title="Washroom feedback">
      <p className="text-ink-2">{levelById.get(room.level)!.name}{side ? `, ${side} side` : ''}</p>
      <h1 className="text-title font-semibold">{done ? 'Thank you' : 'How is this washroom?'}</h1>
      {done ? (
        <div role="status" className="mt-4">
          {done.ticket ? <><p className="text-lead">{done.ticket.assignee ?? 'Housekeeping'} is on the way.</p><p className="mt-1 text-ink-2">Due by {clockText(done.ticket.dueAt)}. Reference {done.ticket.id}.</p></> : <p className="text-lead">Good to hear. The team will see it.</p>}
          <Button className="mt-5 w-full py-3" onClick={() => { setDone(null); setPicked([]); setNote('') }}>Send another</Button>
        </div>
      ) : (
        <>
          <Button kind="main" disabled={a.busy} onClick={() => send(5)} className="mt-5 w-full py-4 text-lead">Clean, all good</Button>
          <h2 className="mt-7 font-semibold">Something wrong?</h2>
          <div className="mt-2 grid grid-cols-2 gap-2">{PROBLEMS.map((x) => { const on = picked.includes(x); return <button key={x} aria-pressed={on} onClick={() => setPicked(on ? picked.filter((y) => y !== x) : [...picked, x])} className={`min-h-12 rounded-sm px-3 text-left font-medium ${on ? 'bg-brand text-on-brand' : 'bg-sheet hover:bg-brand-wash'}`}>{x}</button> })}</div>
          <label className="mt-3 block"><span className="text-ink-2">Anything else</span><input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} className={`${field} mt-1 py-2.5`} /></label>
          <Button disabled={a.busy || (!picked.length && !note.trim())} kind="main" onClick={() => send(picked.length > 1 ? 1 : 2)} className="mt-3 w-full py-3">Tell housekeeping</Button>{a.note}
          <p className="mt-4 text-fine text-ink-2">No name, no number, no photo is asked for or stored.</p>
        </>
      )}
    </Frame>
  )
}

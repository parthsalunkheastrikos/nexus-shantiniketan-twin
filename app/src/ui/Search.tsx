import { useEffect, useRef, useState } from 'react'
import { api, ApiFailure } from '../server/client'
import type { FoundVehicle } from '../server/types'
import { clockText } from '../lib/format'
import { select, setMode, useTwin } from '../state/store'
import { SearchIcon } from './icons'
import { looksLikePlate, search } from './searchIndex'

export function Search() {
  const open = useTwin((s) => s.searchOpen)
  return open ? <Dialog /> : null
}
const close = () => useTwin.setState({ searchOpen: false })

function Dialog() {
  const ref = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState(''), [at, setAt] = useState(0)
  const [car, setCar] = useState<{ found?: FoundVehicle; note?: string }>({})
  const hits = search(text), plate = looksLikePlate(text)
  useEffect(() => { ref.current?.showModal() }, [])
  useEffect(() => {
    setAt(0); setCar({})
    if (!looksLikePlate(text)) return
    let live = true
    const t = setTimeout(() => {
      api.findCar(text.trim().toUpperCase()).then((r) => { if (live) setCar({ found: r.vehicle }) }, (e: unknown) => { if (live) setCar({ note: e instanceof ApiFailure ? e.message : 'Search failed' }) })
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [text])
  const pick = (id: string) => { close(); select(id) }
  const pickCar = (v: FoundVehicle) => { close(); setMode('parking'); select(v.zoneId); useTwin.setState({ focus: { ids: [v.zoneId], label: `${v.plate} is in ${v.zoneName}, ${v.levelName}` } }) }
  const submit = () => { if (car.found) pickCar(car.found); else if (hits[at]) pick(hits[at].id) }
  return (
    <dialog ref={ref} onClose={close} onClick={(e) => { if (e.target === ref.current) close() }} aria-label="Search the mall"
      className="panel mx-auto mt-[12vh] w-[min(38rem,92vw)] p-0 text-ink backdrop:bg-ink/25">
      <form onSubmit={(e) => { e.preventDefault(); submit() }}>
        <label className="flex items-center gap-3 border-b border-rule px-4 text-ink-2">
          <SearchIcon /><span className="sr-only">Search</span>
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Store, unit number, camera, asset or number plate" role="combobox" aria-expanded aria-controls="search-hits" aria-activedescendant={hits[at] ? `hit-${at}` : undefined}
            onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(hits.length - 1, i + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)) } }}
            className="h-14 w-full bg-transparent text-lead text-ink outline-none placeholder:text-ink-3" />
        </label>
      </form>
      {plate && <div className="border-b border-rule p-2">
        {car.found ? <button onClick={() => pickCar(car.found!)} className="w-full rounded-sm bg-brand-wash px-3 py-2 text-left"><b className="num font-semibold">{car.found.plate}</b><span className="ml-2">{car.found.zoneName}, {car.found.levelName}, in since {clockText(car.found.enteredAt)}</span></button>
          : <p className="px-3 py-2 text-ink-2">{car.note ?? 'Asking the parking system'}</p>}
      </div>}
      <ul id="search-hits" role="listbox" className="p-2">
        {hits.map((h, i) => (
          <li key={h.id} id={`hit-${i}`} role="option" aria-selected={i === at}>
            <button tabIndex={-1} onClick={() => pick(h.id)} onPointerMove={() => setAt(i)} className={`flex w-full items-baseline gap-3 rounded-sm px-3 py-2 text-left ${i === at ? 'bg-brand text-on-brand' : ''}`}>
              <span className="font-medium">{h.title}</span>{h.kn && <span lang="kn" className="text-fine opacity-80">{h.kn}</span>}<span className="ml-auto text-right text-fine opacity-80">{h.detail}</span>
            </button>
          </li>
        ))}
        {!hits.length && !plate && <li className="px-3 py-4 text-ink-2">Nothing matches "{text}". Try a store name, a unit number such as UGF 014, or a camera id such as CAM-107.</li>}
      </ul>
    </dialog>
  )
}

import { useState } from 'react'
import { clockText } from '../lib/format'
import { api } from '../server/client'
import { useLive } from '../server/liveStore'
import type { FoundVehicle } from '../server/types'
import { Button, field, useAction } from '../ui/bits'
import { Frame } from './frame'

/** For a customer's phone: the level and zone where the car was let in. */
export default function FindCarPage() {
  const [plate, setPlate] = useState(''), [car, setCar] = useState<FoundVehicle | null>(null), a = useAction(), on = useLive((s) => s.link === 'live')
  const find = () => a.run(async () => { setCar(null); setCar((await api.findCar(plate.trim().toUpperCase())).vehicle) })
  return (
    <Frame title="Find my car">
      <h1 className="text-title font-semibold">Find my car</h1>
      <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void find() }}>
        <label className="block text-ink-2">Number plate<input required value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="KA 00 NX 1001" autoCapitalize="characters" className={`${field} num mt-1 py-2.5 text-lead uppercase`} /></label>
        <Button type="submit" kind="main" className="min-h-12 w-full" disabled={a.busy || !on}>Find</Button>
      </form>
      {a.note}
      {car && (
        <section role="status" className="mt-5 rounded-md bg-sheet p-4 shadow-panel">
          <p className="num text-ink-2">{car.plate}</p>
          <p className="mt-1 text-figure font-bold">{car.levelName}</p>
          <p className="text-title font-semibold">{car.zoneName}</p>
          <p className="mt-2">In since {clockText(car.enteredAt)}, {Math.floor(car.minutesParked / 60)} h {car.minutesParked % 60} min ago.</p>
          <p className="mt-2 rounded-sm bg-attention-wash p-3 text-attention-ink">{car.note}</p>
        </section>
      )}
      <p className="mt-5 text-fine text-ink-2">For the demo, try KA 00 NX 1001.</p>
    </Frame>
  )
}

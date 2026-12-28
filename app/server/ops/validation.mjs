// Customer parking validation linked to a purchase: a store validates the plate of a parked customer against a bill.
// The free time is assumed; the tariff belongs to 360 Info Solutions and is not part of this demo.
import { conflict, notFound } from '../lib/errors.mjs'
import { dayStart, iso } from '../lib/time.mjs'
import { normalisePlate } from '../sim/parking.mjs'

const FREE_MINUTES = 120

export function createValidation(world) {
  const items = []
  return {
    items,
    /** @param {{ unitId: string, plate: string, billNo: string, amount: number }} input */
    validate({ unitId, plate, billNo, amount }) {
      const vehicle = world.parking.state.parked.get(normalisePlate(plate))
      if (!vehicle) throw notFound(`${plate} is not parked here now`)
      const needed = world.rules.value('tenant-validation-spend')
      if (amount < needed) throw conflict(`The bill must be ₹${needed} or more`, { needed, amount })
      if (vehicle.whitelistId) throw conflict(`${plate} already parks free as a registered vehicle`)
      if (vehicle.validationId) throw conflict('This visit is already validated')
      if (items.some((v) => v.unitId === unitId && v.billNo.toLowerCase() === billNo.toLowerCase())) throw conflict(`Bill ${billNo} was already used`)
      const item = { id: `PV-${String(items.length + 1).padStart(4, '0')}`, unitId, plate: vehicle.plate, billNo, amount, validatedAt: world.t, enteredAt: vehicle.enteredAt, zoneId: vehicle.zoneId, freeMinutes: FREE_MINUTES }
      items.push(item)
      vehicle.validationId = item.id
      return item
    },
    /** A store only ever sees its own. */
    of(unitId) {
      const own = items.filter((v) => v.unitId === unitId)
      const today = own.filter((v) => v.validatedAt >= dayStart(world.t))
      return { total: own.length, today: today.length, billsToday: today.reduce((s, v) => s + v.amount, 0), list: own.toReversed() }
    },
  }
}

export const validationView = (world, v) => ({
  id: v.id, unitId: v.unitId, plate: v.plate, billNo: v.billNo, amount: v.amount, benefit: { freeMinutes: v.freeMinutes, assumed: true }, validatedAt: iso(v.validatedAt), enteredAt: iso(v.enteredAt),
  zoneId: v.zoneId, zoneName: world.assetById.get(v.zoneId).label, freeUntil: iso(v.enteredAt + v.freeMinutes * 60e3), simulated: true,
})

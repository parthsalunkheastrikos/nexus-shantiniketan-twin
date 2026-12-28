// WebSocket stream: one full snapshot on connect, then small deltas about once a second.
import { WebSocket, WebSocketServer } from 'ws'
import { HOUR } from '../lib/time.mjs'
import { roundView } from '../ops/rounds.mjs'
import { ticketView } from '../ops/tickets.mjs'
import { incidentView } from '../scenarios/engine.mjs'
import { clockView, diffReadings, liveReadings } from '../sim/readings.mjs'

const MAX_BACKLOG = 1 << 20 // bytes; a client this far behind gets a fresh snapshot instead

/** @param {{ w: object }} ctx */
export function createStream(ctx) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  let seq = 0
  let published = liveReadings(ctx.w)
  let markers = [...ctx.w.markers.values()]
  let markerKey = JSON.stringify(markers)
  const stale = new WeakSet()

  const snapshot = () => ({
    type: 'snapshot', seq, clock: clockView(ctx.w), readings: published, markers,
    incidents: [...ctx.w.engine.incidents.values()].map(incidentView), tickets: [...ctx.w.tickets.items.values()].map((t) => ticketView(t, ctx.w.t)),
    rounds: [...ctx.w.rounds.items.values()].filter((r) => r.endedAt === null || r.endedAt > ctx.w.t - 12 * HOUR).map(roundView), simulated: true,
  })
  const drain = (changed, view) => {
    const list = [...changed].map(view)
    changed.clear()
    return list
  }
  function broadcast(message) {
    const text = JSON.stringify(message)
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue
      if (client.bufferedAmount > MAX_BACKLOG) stale.add(client)
      else if (stale.delete(client)) client.send(JSON.stringify(snapshot()))
      else client.send(text)
    }
  }

  wss.on('connection', (client) => {
    client.on('error', () => client.terminate())
    client.send(JSON.stringify(snapshot()))
  })

  return {
    wss, snapshot,
    /** Latest published readings, so REST and stream always agree. */
    readings: () => published,
    /** Send what changed since the last call. Empty parts are left out. */
    publish() {
      const next = liveReadings(ctx.w)
      const changes = diffReadings(published, next)
      published = next
      const nextMarkers = [...ctx.w.markers.values()]
      const key = JSON.stringify(nextMarkers)
      const moved = key !== markerKey
      markers = nextMarkers
      markerKey = key
      const incidents = drain(ctx.w.engine.changed, (id) => incidentView(ctx.w.engine.get(id)))
      const tickets = drain(ctx.w.tickets.changed, (id) => ticketView(ctx.w.tickets.get(id), ctx.w.t))
      const rounds = drain(ctx.w.rounds.changed, (id) => roundView(ctx.w.rounds.get(id)))
      broadcast({
        type: 'delta', seq: ++seq, clock: clockView(ctx.w), ...(Object.keys(changes).length && { changes }), ...(moved && { markers }),
        ...(incidents.length && { incidents }), ...(tickets.length && { tickets }), ...(rounds.length && { rounds }),
      })
    },
    /** After a reset everything is new. */
    restart() {
      published = liveReadings(ctx.w)
      markers = [...ctx.w.markers.values()]
      markerKey = JSON.stringify(markers)
      seq++
      broadcast(snapshot())
    },
  }
}

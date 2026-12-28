import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { WebSocket } from 'ws'
import { mall } from '../fixtures/world.mjs'
import { createApp, localOrigin } from '../http/app.mjs'

const dist = mkdtempSync(join(tmpdir(), 'nexus-dist-'))
writeFileSync(join(dist, 'index.html'), '<title>twin</title>')
const { server, ctx } = createApp({ mall, source: 'fixture', dist })
let base

before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  base = `127.0.0.1:${server.address().port}`
})
after(() => {
  for (const c of ctx.stream.wss.clients) c.terminate()
  server.close()
  rmSync(dist, { recursive: true })
})

async function call(method, path, body, headers = {}) {
  const res = await fetch(`http://${base}${path}`, {
    method, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
  const text = await res.text()
  return { status: res.status, body: text.startsWith('{') ? JSON.parse(text) : text }
}
const get = (path) => call('GET', path)
const post = (path, body = {}, headers) => call('POST', path, body, headers)

test('invalid input gets a 400 and a reason', async () => {
  const cases = [
    ['/api/sim', { speed: 5 }], ['/api/sim', { paused: 'yes' }], ['/api/sim', { fast: true }], ['/api/sim', []], ['/api/sim', '{bad json'],
    ['/api/sim/jump', {}], ['/api/sim/jump', { minutes: -5 }], ['/api/sim/jump', { to: 'soon' }], ['/api/sim/jump', { to: '2026-13-45' }], ['/api/sim/reset', { seed: 1.5 }],
    ['/api/scenarios/slip-fall/trigger', { fastForward: 1 }], ['/api/assistant', { question: '' }], ['/api/assistant', { question: 'x'.repeat(301) }],
    ['/api/incidents/INC-0001/actions', { action: 'explode', role: 'guard' }], ['/api/incidents/INC-0001/actions', { action: 'approve', role: 'tenant' }],
    ['/api/tenant/UG-012/vehicles', { plate: 'HELLO' }], ['/api/tenant/UG-012/tickets', { category: 'magic', title: 'Help me' }],
    ['/api/tenant/UG-012/footage-requests', { from: '2026-12-19T10:00', to: '2026-12-19T15:00', reason: 'Too long a window' }],
    ['/api/tenant/UG-012/footage-requests', { from: '2026-12-25T10:00', to: '2026-12-25T11:00', reason: 'In the future' }],
    ['/api/washrooms/WC-01/feedback', { rating: 9 }],
  ]
  for (const [path, body] of cases) {
    const r = await post(path, body)
    assert.equal(r.status, 400, `${path} ${JSON.stringify(body)}`)
    assert.ok(r.body.error.message)
  }
  for (const path of ['/api/history?id=mall&channel=nope', '/api/history?id=mall&id=x&channel=kw', '/api/cameras?nvr=NVR-99', '/api/crowd/heatmap?level=B9', '/api/crowd/heatmap?level=UG&at=2020-01-01', '/api/cameras/events?limit=0', '/api/parking/find?plate=123', '/api/parking/find', '/api/tickets?status=lost', '/api/assets?colour=red']) {
    assert.equal((await get(path)).status, 400, path)
  }
})

test('unknown things get a 404', async () => {
  for (const path of ['/api/nope', '/api/assets/X', '/api/incidents/INC-9999', '/api/tickets/TKT-9999', '/api/tenant/ZZ-1', '/api/share/abc', '/api/history?id=ghost&channel=kw', '/api/parking/find?plate=KA00ZZ0000', '/api/reports/daily?date=2026-01-01', '/assets/missing.js']) {
    assert.equal((await get(path)).status, 404, path)
  }
  assert.equal((await post('/api/scenarios/meteor/trigger')).status, 404)
  assert.equal((await get('/api/tenant/TF-KT3')).status, 409, 'vacant unit')
})

test('only local origins may change state', async () => {
  for (const origin of ['http://evil.example', 'null', 'http://localhost.evil.example', 'http://127.0.0.1.evil.example', 'file://localhost']) {
    assert.equal((await post('/api/sim', { speed: 60 }, { origin })).status, 403, origin)
  }
  assert.equal(ctx.w.speed, 1)
  assert.equal((await post('/api/sim', { speed: 10 }, { origin: 'http://localhost:5180' })).status, 200)
  assert.equal(ctx.w.speed, 10)
  assert.equal(localOrigin('http://127.0.0.1:4180'), true)
  assert.equal(localOrigin(undefined), true)
})

test('stream refuses foreign origins and other paths', async () => {
  const status = (path, origin) => new Promise((done) => {
    const ws = new WebSocket(`ws://${base}${path}`, { origin })
    ws.on('unexpected-response', (req, res) => done(res.statusCode))
    ws.on('open', () => done('open') ?? ws.close())
    ws.on('error', () => {})
  })
  assert.equal(await status('/ws', 'http://evil.example'), 403)
  assert.equal(await status('/other', 'http://localhost:5180'), 404)
  assert.equal(await status('/ws', 'http://localhost:5180'), 'open')
})

test('stream sends a snapshot, then ordered deltas with changed incidents', async () => {
  const ws = new WebSocket(`ws://${base}/ws`, { origin: 'http://localhost:5180' })
  const seen = []
  const until = (n) => new Promise((done) => {
    const check = () => (seen.length >= n ? done() : setTimeout(check, 5))
    check()
  })
  ws.on('message', (m) => seen.push(JSON.parse(m)))
  await until(1)
  assert.equal(seen[0].type, 'snapshot')
  assert.ok(seen[0].readings.mall.people > 0)
  const { body } = await post('/api/scenarios/unattended-bag/trigger')
  await until(2)
  assert.equal(seen[1].type, 'delta')
  assert.equal(seen[1].seq, seen[0].seq + 1)
  assert.equal(seen[1].incidents[0].id, body.incident.id)
  assert.equal(seen[1].markers[0].type, 'bag')
  await post('/api/sim/reset')
  await until(3)
  assert.equal(seen[2].type, 'snapshot')
  assert.equal(seen[2].markers.length, 0)
  ws.close()
})

test('tenant flow: request, approval, share, audit, revoke', async () => {
  const made = await post('/api/tenant/UG-012/footage-requests', { from: '2026-12-18T19:00', to: '2026-12-18T19:30', reason: 'Bag left at table 4' })
  assert.equal(made.status, 201)
  const { incidentId, request } = made.body
  const act = (action, role) => post(`/api/incidents/${incidentId}/actions`, { action, role })
  assert.equal((await act('complete', 'cctv-operator')).status, 200)
  assert.equal((await act('approve', 'guard')).status, 403)
  assert.equal((await act('approve', 'security-lead')).status, 200)
  assert.equal((await act('complete', 'cctv-operator')).status, 200)
  const { share } = (await get(`/api/footage-requests/${request.id}`)).body.request
  assert.equal((await get(share.url)).status, 200)
  assert.equal((await post(`/api/footage-requests/${request.id}/revoke`, { role: 'tenant' })).status, 403)
  assert.equal((await post(`/api/footage-requests/${request.id}/revoke`, { role: 'security-lead' })).status, 200)
  assert.equal((await get(share.url)).status, 410)
  // Another tenant does not see it.
  assert.equal((await get('/api/tenant/UG-027')).body.footageRequests.length, 0)
  assert.equal((await get('/api/tenant/UG-012')).body.footageRequests.length, 1)
})

test('whitelist: add, duplicate, other tenant, remove', async () => {
  const add = () => post('/api/tenant/UG-012/vehicles', { plate: 'ka-00-tt-4321', label: 'Delivery van' })
  const made = await add()
  assert.equal(made.status, 201)
  assert.equal(made.body.vehicle.plate, 'KA 00 TT 4321')
  assert.equal((await add()).status, 409)
  const path = `vehicles/${made.body.vehicle.id}`
  assert.equal((await call('DELETE', `/api/tenant/UG-027/${path}`)).status, 404)
  assert.equal((await call('DELETE', `/api/tenant/UG-012/${path}`)).status, 204)
})

test('tickets: washroom feedback goes to the nearest housekeeper and closing it cleans the room', async () => {
  const { body } = await post('/api/washrooms/WC-01/feedback', { rating: 1, issue: 'No soap' })
  assert.match(body.ticket.assignee, /^Housekeeping \d$/)
  assert.equal((await post(`/api/tickets/${body.ticket.id}/actions`, { action: 'complete', role: 'plumber' })).status, 403)
  assert.equal((await post(`/api/tickets/${body.ticket.id}/actions`, { action: 'complete', role: 'housekeeping' })).status, 200)
  assert.equal(ctx.w.washrooms.rooms.get('WC-01').cleanedAt, ctx.w.t)
  assert.equal((await post(`/api/tickets/${body.ticket.id}/actions`, { action: 'complete', role: 'housekeeping' })).status, 409)
  assert.equal((await post('/api/washrooms/WC-01/feedback', { rating: 5 })).body.ticket, null)
  const inc = (await get('/api/incidents')).body.incidents[0]
  assert.equal((await post(`/api/tickets/${inc.ticketId}/actions`, { action: 'start', role: 'mall-manager' })).status, 409)
})

test('the built app is served with a fallback for client routes', async () => {
  assert.match((await get('/')).body, /twin/)
  assert.match((await get('/level/UG')).body, /twin/)
})

test('a deployed frontend listed in the allowed origins can call, change and stream', async () => {
  const site = 'https://twin.example:8443'
  const { server: hosted, ctx: hostedCtx } = createApp({ mall, source: 'fixture', dist, origins: `${site}/, https://other.example` })
  await new Promise((done) => hosted.listen(0, '127.0.0.1', done))
  const host = `127.0.0.1:${hosted.address().port}`
  const send = (method, path, origin, body) => fetch(`http://${host}${path}`, { method, headers: { origin, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) })
  const stream = (origin) => new Promise((done) => {
    const ws = new WebSocket(`ws://${host}/ws`, { origin })
    ws.on('unexpected-response', (req, res) => done(res.statusCode))
    ws.on('open', () => done('open') ?? ws.close())
    ws.on('error', () => {})
  })
  try {
    const read = await send('GET', '/api/kpis', site)
    assert.equal(read.headers.get('access-control-allow-origin'), site)
    assert.match(read.headers.get('vary') ?? '', /Origin/)
    const preflight = await send('OPTIONS', '/api/rules/x', site)
    assert.equal(preflight.status, 204)
    assert.match(preflight.headers.get('access-control-allow-methods'), /PUT.*DELETE|DELETE.*PUT/)
    assert.match(preflight.headers.get('access-control-allow-headers'), /content-type/i)
    const change = await send('POST', '/api/sim', site, { speed: 10 })
    assert.equal(change.status, 200)
    assert.equal(change.headers.get('access-control-allow-origin'), site)
    assert.equal(await stream(site), 'open')
    // Anything not listed stays shut, including the same host over plain http.
    for (const origin of ['http://evil.example', 'http://twin.example:8443', 'https://twin.example']) {
      assert.equal((await send('POST', '/api/sim', origin, { speed: 60 })).status, 403, origin)
      assert.equal((await send('OPTIONS', '/api/sim', origin)).status, 403, origin)
      assert.equal((await send('GET', '/api/kpis', origin)).headers.get('access-control-allow-origin'), null, origin)
      assert.equal(await stream(origin), 403, origin)
    }
  } finally {
    for (const c of hostedCtx.stream.wss.clients) c.terminate()
    hosted.close()
  }
})

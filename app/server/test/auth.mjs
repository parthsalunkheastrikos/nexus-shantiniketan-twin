import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { WebSocket } from 'ws'
import { mall } from '../fixtures/world.mjs'
import { createApp } from '../http/app.mjs'

const account = { username: 'demo', password: 'fixture-only-password' }
const site = 'https://twin.example:8443'
const { server, ctx } = createApp({ mall, source: 'fixture', dist: 'no-such-folder', origins: site, account })
let base

before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  base = `127.0.0.1:${server.address().port}`
})
after(() => {
  for (const c of ctx.stream.wss.clients) c.terminate()
  server.close()
})

const send = (path, { method = 'GET', body, ...headers } = {}) => fetch(`http://${base}${path}`, {
  method, headers: { origin: site, ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body),
})
const login = (body, headers) => send('/api/auth/login', { method: 'POST', body, ...headers })
const stream = (cookie) => new Promise((done) => {
  const ws = new WebSocket(`ws://${base}/ws`, { origin: site, headers: cookie ? { cookie } : {} })
  ws.on('unexpected-response', (req, res) => done(res.statusCode))
  ws.on('open', () => done('open') ?? ws.close())
  ws.on('error', () => {})
})

test('nothing is served or changed until you sign in', async () => {
  assert.deepEqual(await (await send('/api/auth/session')).json(), { required: true, signedIn: false })
  assert.equal((await send('/api/kpis')).status, 401)
  assert.equal((await send('/api/sim', { method: 'POST', body: { speed: 60 } })).status, 401)
  assert.equal((await send('/api/kpis', { cookie: 'nexus_session=made-up' })).status, 401)
  assert.equal(ctx.w.speed, 1)
  assert.equal(await stream(), 401)
  assert.equal((await login({ username: 'demo', password: 'nope' })).status, 401)
})

test('the right password gives a session that signing out ends', async () => {
  const ok = await login(account, { 'x-forwarded-proto': 'https' })
  assert.equal(ok.status, 204)
  assert.equal(ok.headers.get('access-control-allow-credentials'), 'true')
  const set = ok.headers.get('set-cookie')
  for (const flag of ['HttpOnly', 'SameSite=Lax', 'Secure']) assert.ok(set.includes(flag), flag)
  const cookie = set.split(';')[0]
  assert.equal((await send('/api/kpis', { cookie })).status, 200)
  assert.equal(await stream(cookie), 'open')
  assert.equal((await send('/api/auth/logout', { method: 'POST', cookie })).status, 204)
  assert.equal((await send('/api/kpis', { cookie })).status, 401)
})

test('guessing is stopped', async () => {
  const from = { 'x-real-ip': '203.0.113.9' }
  for (let i = 0; i < 10; i++) assert.equal((await login({ username: 'demo', password: `guess ${i}` }, from)).status, 401)
  assert.equal((await login(account, from)).status, 429)
  assert.equal((await login(account)).status, 204, 'other visitors are not locked out')
})

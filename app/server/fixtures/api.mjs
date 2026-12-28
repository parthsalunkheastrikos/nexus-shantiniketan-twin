// Test support: the real app on a free port, with small helpers to call it.
import { after, before } from 'node:test'
import { createApp } from '../http/app.mjs'
import { mall } from './world.mjs'

/** Starts before the first test of the calling file and stops after the last one. */
export function startApi() {
  const { server, ctx } = createApp({ mall, source: 'fixture', dist: 'no-such-folder' })
  // Slow synchronous tests block this process past Node's 5 s idle limit; a reused connection would then be reset.
  server.keepAliveTimeout = 120_000
  before(() => new Promise((done) => server.listen(0, '127.0.0.1', done)))
  after(() => {
    for (const c of ctx.stream.wss.clients) c.terminate()
    server.close()
  })
  const call = async (method, path, body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null }
  }
  return { ctx, call, get: (path) => call('GET', path), post: (path, body = {}) => call('POST', path, body), put: (path, body = {}) => call('PUT', path, body) }
}

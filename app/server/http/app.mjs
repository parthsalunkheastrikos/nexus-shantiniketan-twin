// Express app and HTTP server. Only this machine and ALLOWED_ORIGINS may change state or open the stream.
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { seedAssets } from '../../../data/assets.seed.mjs'
import { ApiError } from '../lib/errors.mjs'
import { buildSite } from '../model/site.mjs'
import { clockView } from '../sim/readings.mjs'
import { createWorld, DEFAULT_SEED } from '../sim/world.mjs'
import { adviceRoutes } from './advice.mjs'
import { createAuth } from './auth.mjs'
import { buildingRoutes } from './building.mjs'
import { coreRoutes } from './core.mjs'
import { insightRoutes } from './insight.mjs'
import { managementRoutes } from './management.mjs'
import { operationsRoutes } from './operations.mjs'
import { rulesRoutes } from './rules.mjs'
import { staffRoutes } from './staff.mjs'
import { createStream } from './stream.mjs'
import { tenantInsightRoutes } from './tenant.mjs'
import { videoRoutes } from './video.mjs'

const DIST = fileURLToPath(new URL('../../dist', import.meta.url))
const LOCAL = new Set(['localhost', '127.0.0.1'])

/** True when there is no Origin (not a browser) or it is this machine. */
export function localOrigin(origin) {
  if (origin === undefined) return true
  return URL.canParse(origin) && /^https?:$/.test(new URL(origin).protocol) && LOCAL.has(new URL(origin).hostname)
}

/** A comma-separated list of web origins, such as the deployed frontend. */
const originList = (text) => new Set(text.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean))

/**
 * @typedef {{ w: object, source: string, stream: ReturnType<typeof createStream>, clock: () => object, reset: (seed: number) => void }} Context
 * @param {{ mall: object, source: string, seed?: number, dist?: string, origins?: string, account?: { username?: string, password?: string } }} options
 */
export function createApp({ mall, source, seed = DEFAULT_SEED, dist = DIST, origins = process.env.ALLOWED_ORIGINS ?? '', account = { username: process.env.AUTH_USERNAME, password: process.env.AUTH_PASSWORD } }) {
  const auth = createAuth(account)
  const listed = originList(origins)
  const allowed = (origin) => localOrigin(origin) || listed.has(origin)
  const site = buildSite(mall)
  const assets = seedAssets(mall, site)
  /** @type {Context} */
  const ctx = {
    w: createWorld({ mall, site, assets, seed }), source, stream: null,
    clock: () => clockView(ctx.w),
    reset(next) {
      ctx.w = createWorld({ mall, site, assets, seed: next })
      ctx.stream.restart()
    },
  }
  ctx.stream = createStream(ctx)

  const app = express()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    const { origin } = req.headers
    if (listed.size) res.vary('Origin')
    if (listed.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      if (req.method === 'OPTIONS') {
        res.set({ 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' })
        return void res.status(204).end()
      }
    }
    if (!['GET', 'HEAD'].includes(req.method) && !allowed(origin)) throw new ApiError(403, 'forbidden_origin', 'Changes are not accepted from this origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    next()
  })
  const api = express.Router()
  api.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  api.use(express.json({ limit: '32kb' }))
  auth.routes(api)
  coreRoutes(api, ctx)
  operationsRoutes(api, ctx)
  insightRoutes(api, ctx)
  videoRoutes(api, ctx)
  buildingRoutes(api, ctx)
  rulesRoutes(api, ctx)
  staffRoutes(api, ctx)
  tenantInsightRoutes(api, ctx)
  managementRoutes(api, ctx)
  adviceRoutes(api, ctx)
  api.use((req) => {
    throw new ApiError(404, 'not_found', `No endpoint ${req.method} ${req.originalUrl}`)
  })
  app.use('/api', api)

  if (existsSync(join(dist, 'index.html'))) {
    app.use(express.static(dist))
    // Client-side routes get the page; a missing file (it has an extension) stays a 404.
    app.get('/{*path}', (req, res, next) => (/\.\w+$/.test(req.path) ? next() : res.sendFile('index.html', { root: dist })))
  }
  app.use((req, res) => void res.status(404).json({ error: { code: 'not_found', message: 'Not found' } }))
  app.use(onError)

  const server = createServer(app)
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    const refuse = (line) => socket.end(`HTTP/1.1 ${line}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
    if (req.url.split('?')[0] !== '/ws') return refuse('404 Not Found')
    if (!allowed(req.headers.origin)) return refuse('403 Forbidden')
    if (!auth.signedIn(req)) return refuse('401 Unauthorized')
    ctx.stream.wss.handleUpgrade(req, socket, head, (client) => ctx.stream.wss.emit('connection', client, req))
  })
  return { app, server, ctx }
}

// Express recognises an error handler by its four parameters.
// eslint-disable-next-line no-unused-vars
function onError(err, req, res, next) {
  const status = err.status ?? 500
  if (status >= 500) console.error(err)
  const code = err instanceof ApiError ? err.code : status >= 500 ? 'internal' : 'bad_request'
  const message = err instanceof ApiError ? err.message : status >= 500 ? 'Internal error' : 'The request body or address could not be read'
  res.status(status).json({ error: { code, message, ...(err instanceof ApiError && err.details && { details: err.details }) } })
}

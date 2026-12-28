// Starts the simulator, REST API and stream on 127.0.0.1:4180. Usage: node server/index.mjs
// Another port: set the environment variable PORT.
import { createApp } from './http/app.mjs'
import { loadMall } from './mall/load.mjs'

const HOST = '127.0.0.1'
const PORT = Number(process.env.PORT ?? 4180)
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error(`PORT must be a number from 1 to 65535, not ${process.env.PORT}`)
const TICK_MS = 1000
// A deployed backend (one with ALLOWED_ORIGINS) must never run open.
if (process.env.ALLOWED_ORIGINS && (process.env.AUTH_PASSWORD ?? '').length < 8) throw new Error('Set AUTH_PASSWORD (8 characters or more): a deployed backend requires sign-in')

const { mall, source } = loadMall()
const { server, ctx } = createApp({ mall, source })

let last = performance.now()
const timer = setInterval(() => {
  const now = performance.now()
  // After the laptop sleeps, continue from where the clock stopped instead of racing to catch up.
  ctx.w.tick(Math.min(5, (now - last) / 1000))
  last = now
  ctx.stream.publish()
}, TICK_MS)

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. Is the server running in another window?` : err)
  process.exit(1)
})
server.listen(PORT, HOST, () => console.log(`Nexus Shantiniketan simulator (${source}): http://${HOST}:${PORT}`))

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    clearInterval(timer)
    for (const client of ctx.stream.wss.clients) client.terminate()
    server.close(() => process.exit(0))
  })
}

// Sign-in for a deployed demo: one shared account from the environment and a session cookie. No database,
// so a restart signs everyone out. Without AUTH_PASSWORD (local demo) nothing is asked.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { ApiError, badRequest } from '../lib/errors.mjs'
import { body } from './validate.mjs'

const COOKIE = 'nexus_session'
const SESSION_S = 12 * 3600
const WINDOW_MS = 5 * 60_000
const MAX_FAILURES = 10

const digest = (text) => createHash('sha256').update(text).digest()
const same = (a, b) => timingSafeEqual(digest(a), digest(b))

/** @param {{ username?: string, password?: string }} account */
export function createAuth({ username = 'admin', password = '' } = {}) {
  const required = password !== ''
  const sessions = new Map() // token -> expiry in ms
  const failures = new Map() // address -> { count, until }

  const token = (req) => (req.headers.cookie ?? '').split(';').map((c) => c.trim().split('=')).find(([name]) => name === COOKIE)?.[1]
  const signedIn = (req) => !required || (sessions.get(token(req)) ?? 0) > Date.now()
  // nginx says whether the visitor came over https; plain http is only the local demo.
  const cookie = (req, value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`

  /** Sign-in endpoints first, then the guard for every route registered after this call. */
  function routes(api) {
    api.get('/auth/session', (req, res) => void res.json({ required, signedIn: signedIn(req) }))
    api.post('/auth/login', (req, res) => {
      const { username: name, password: secret } = body(req, ['username', 'password'])
      if (typeof name !== 'string' || typeof secret !== 'string' || name.length > 100 || secret.length > 200) throw badRequest('Send a username and a password')
      const address = req.headers['x-real-ip'] ?? req.socket.remoteAddress
      const now = Date.now()
      const past = failures.get(address)
      const count = past && past.until > now ? past.count : 0
      if (count >= MAX_FAILURES) throw new ApiError(429, 'too_many_attempts', 'Too many wrong passwords. Try again in a few minutes.')
      // Both are always compared, so the time taken does not say which one was wrong.
      if (required && !(same(name, username) & same(secret, password))) {
        failures.set(address, { count: count + 1, until: now + WINDOW_MS })
        throw new ApiError(401, 'wrong_password', 'Wrong username or password')
      }
      failures.delete(address)
      for (const [old, until] of sessions) if (until <= now) sessions.delete(old)
      const next = randomBytes(32).toString('base64url')
      sessions.set(next, now + SESSION_S * 1000)
      res.setHeader('Set-Cookie', cookie(req, next, SESSION_S))
      res.status(204).end()
    })
    api.post('/auth/logout', (req, res) => {
      sessions.delete(token(req))
      res.setHeader('Set-Cookie', cookie(req, '', 0))
      res.status(204).end()
    })
    api.use((req, res, next) => {
      if (!signedIn(req)) throw new ApiError(401, 'signed_out', 'Sign in to continue')
      next()
    })
  }
  return { signedIn, routes }
}

// Input checks at the HTTP boundary. Every helper returns the clean value or throws a 400.
import { badRequest } from '../lib/errors.mjs'

/** A JSON object body containing only known fields. */
export function body(req, fields) {
  const b = req.body
  if (b === null || typeof b !== 'object' || Array.isArray(b)) throw badRequest('Send a JSON object with content-type application/json')
  const unknown = Object.keys(b).filter((k) => !fields.includes(k))
  if (unknown.length) throw badRequest(`Unknown field: ${unknown.join(', ')}`, { allowed: fields })
  return b
}

/** Query string with only known, single-valued parameters. */
export function query(req, names) {
  for (const [k, v] of Object.entries(req.query)) {
    if (!names.includes(k)) throw badRequest(`Unknown query parameter: ${k}`, { allowed: names })
    if (typeof v !== 'string') throw badRequest(`${k} must appear once`)
  }
  return req.query
}

export function text(value, name, { max = 300, min = 1, optional = false } = {}) {
  if (value === undefined && optional) return undefined
  if (typeof value !== 'string') throw badRequest(`${name} must be text`)
  const clean = value.trim()
  if (clean.length < min || clean.length > max) throw badRequest(`${name} must have ${min} to ${max} characters`)
  return clean
}

export function oneOf(value, name, list, { optional = false } = {}) {
  if (value === undefined && optional) return undefined
  if (!list.includes(value)) throw badRequest(`${name} must be one of: ${list.join(', ')}`)
  return value
}

export function bool(value, name, fallback) {
  if (value === undefined) return fallback
  if (typeof value !== 'boolean') throw badRequest(`${name} must be true or false`)
  return value
}

/** Whole number, from JSON or a query string. */
export function int(value, name, min, max, fallback) {
  if (value === undefined && fallback !== undefined) return fallback
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (!Number.isInteger(n) || n < min || n > max) throw badRequest(`${name} must be a whole number from ${min} to ${max}`)
  return n
}

const STAMP = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/

/** ISO date or time as epoch ms. Without an offset it is read as IST. */
export function time(value, name, fallback) {
  if (value === undefined && fallback !== undefined) return fallback
  if (typeof value !== 'string' || !STAMP.test(value)) throw badRequest(`${name} must be an ISO time such as 2026-12-19T13:30 (IST when no offset is given; write + as %2B in URLs)`)
  const full = value.length === 10 ? `${value}T00:00+05:30` : /(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}+05:30`
  const ms = Date.parse(full)
  if (Number.isNaN(ms)) throw badRequest(`${name} is not a real date`)
  return ms
}

/** Fictional demo plates and ordinary Indian formats, e.g. "KA 00 AB 1234". */
export function plate(value) {
  const clean = text(value, 'plate', { max: 16 }).toUpperCase().replace(/[\s-]/g, '')
  const m = clean.match(/^([A-Z]{2})(\d{2})([A-Z]{1,3})(\d{4})$/)
  if (!m) throw badRequest('plate must look like KA 00 AB 1234')
  return m.slice(1).join(' ')
}

// Loads data/mall.json (or the fixture while it does not exist) and refuses anything off-contract.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { LEVEL_ORDER } from '../model/site.mjs'

const MALL = fileURLToPath(new URL('../../../data/mall.json', import.meta.url))
export const FIXTURE = fileURLToPath(new URL('../fixtures/mall.fixture.json', import.meta.url))

const CATEGORIES = ['fashion', 'beauty', 'jewellery', 'electronics', 'food', 'anchor', 'entertainment', 'home', 'services', 'kids']
const STATUSES = ['operational', 'vacant', 'fitout', 'handover', 'termination']
const SOURCES = ['plan-feb24', 'later-source']
const KINDS = ['passage', 'bridge', 'atriumVoid', 'steps', 'toilet', 'service', 'liftCore', 'stair', 'escalator', 'lobby', 'parking',
  'ramp', 'outdoor', 'seating', 'auditorium', 'pool', 'garden', 'office']

const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
const isLine = (l, min) => Array.isArray(l) && l.length >= min && l.every(isPoint)

/** Every way the document breaks the contract, as readable lines. @returns {string[]} */
export function mallErrors(mall) {
  const errors = []
  const check = (ok, where, what) => ok || errors.push(`${where}: ${what}`)
  if (mall === null || typeof mall !== 'object') return ['mall: not an object']
  for (const key of ['levels', 'units', 'areas']) check(Array.isArray(mall[key]), key, 'must be an array')
  check(mall.meta?.units === 'm' && typeof mall.meta?.name === 'string', 'meta', "needs name and units 'm'")
  if (errors.length) return errors

  const ids = new Set()
  const unique = (id, where) => {
    check(typeof id === 'string' && id !== '', where, 'id must be a non-empty string')
    check(!ids.has(id), where, `duplicate id ${id}`)
    ids.add(id)
  }
  mall.levels.forEach((l, i) => {
    const at = `levels[${i}] ${l.id}`
    unique(l.id, at)
    check(LEVEL_ORDER.includes(l.id), at, 'unknown level id')
    check(typeof l.name === 'string', at, 'name missing')
    check(Number.isFinite(l.floor) && Number.isFinite(l.height), at, 'floor and height must be numbers')
    check(isLine(l.outline, 3), at, 'outline must be a polygon')
    check(Array.isArray(l.voids) && l.voids.every((v) => isLine(v, 3)), at, 'voids must be polygons')
  })
  check(mall.levels.some((l) => l.id !== 'RF'), 'levels', 'at least one trading level is required')
  const levels = new Set(mall.levels.map((l) => l.id))
  mall.units.forEach((u, i) => {
    const at = `units[${i}] ${u.id}`
    unique(u.id, at)
    check(levels.has(u.level), at, `unknown level ${u.level}`)
    check(typeof u.unitNo === 'string' && typeof u.name === 'string', at, 'unitNo and name must be strings')
    check(isLine(u.polygon, 3), at, 'polygon must have 3 or more points')
    check(CATEGORIES.includes(u.category), at, `unknown category ${u.category}`)
    check(STATUSES.includes(u.status), at, `unknown status ${u.status}`)
    check(SOURCES.includes(u.source), at, `unknown source ${u.source}`)
    check(Number.isFinite(u.areaSqft), at, 'areaSqft must be a number')
    check(typeof u.kiosk === 'boolean' && typeof u.anchor === 'boolean', at, 'kiosk and anchor must be booleans')
    check(Array.isArray(u.frontage) && u.frontage.every((f) => isLine(f, 2)), at, 'frontage must be point pairs')
  })
  mall.areas.forEach((a, i) => {
    const at = `areas[${i}] ${a.id}`
    unique(a.id, at)
    check(levels.has(a.level), at, `unknown level ${a.level}`)
    check(KINDS.includes(a.kind), at, `unknown kind ${a.kind}`)
    check(isLine(a.polygon, 3), at, 'polygon must have 3 or more points')
  })
  check(mall.areas.some((a) => a.kind === 'toilet'), 'areas', 'at least one toilet area is required (washrooms are seeded from them)')
  return errors
}

/** @param {string} [path] explicit file; default is data/mall.json when present, else the fixture */
export function loadMall(path = existsSync(MALL) ? MALL : FIXTURE) {
  let mall
  try {
    mall = JSON.parse(readFileSync(path, 'utf8'))
  } catch (cause) {
    throw new Error(`Cannot read ${path}: ${cause.message}`, { cause })
  }
  const errors = mallErrors(mall)
  if (errors.length) {
    const more = errors.length > 20 ? `\n  ... and ${errors.length - 20} more` : ''
    throw new Error(`${path} breaks the mall.json contract (${errors.length} problems):\n  ${errors.slice(0, 20).join('\n  ')}${more}`)
  }
  return { mall, source: path === FIXTURE ? 'fixture' : 'mall.json' }
}

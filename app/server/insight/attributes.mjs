// One search over all recorders by clothing and attributes. No faces, no names, no identities: the index holds
// SIMULATED walks past neighbouring cameras, and a search returns the sightings whose clothing fits.
//
// ASSUMPTIONS: 400 indexed walks a day, one metre a second, the share of each colour, up to six minutes per stop.
import { dist } from '../lib/geo.mjs'
import { stream } from '../lib/rng.mjs'
import { DAY, dateKey, dayStart, HOUR, iso, MIN, OPEN_HOUR, CLOSE_HOUR } from '../lib/time.mjs'
import { expectedPerMin } from '../sim/people.mjs'

export const ATTRIBUTES = {
  upper: ['black', 'white', 'blue', 'red', 'green', 'yellow', 'grey', 'pink', 'orange', 'purple'],
  lower: ['blue', 'black', 'grey', 'brown', 'white', 'green'],
  bag: ['none', 'handbag', 'backpack', 'shopping-bag', 'trolley'],
  hat: ['none', 'cap', 'sun-hat'],
}
const WEIGHTS = {
  upper: [20, 18, 16, 10, 8, 6, 8, 6, 4, 4], lower: [38, 28, 12, 10, 7, 5], bag: [36, 24, 18, 18, 4], hat: [82, 14, 4],
}
const WALKS_PER_DAY = 400
const REACH = 35 // metres between neighbouring cameras on one floor
const LIFT_SEC = 75

/** @type {WeakMap<object, Map<string, { id: string, d: number }[]>>} cameras never move, so the graph is built once per mall */
const graphs = new WeakMap()

/** Which cameras a person can walk between without passing another one: close by, or joined by a lift or escalator. */
export function cameraGraph(w) {
  if (graphs.has(w.site)) return graphs.get(w.site)
  const cams = w.vision.cameras.filter((c) => c.level !== 'RF' && ['entrance', 'passage', 'escalator', 'lift'].includes(c.meta.view))
  const graph = new Map(cams.map((c) => [c.id, []]))
  const link = (a, b, d) => {
    if (a === b || graph.get(a.id).some((x) => x.id === b.id)) return
    graph.get(a.id).push({ id: b.id, d })
    graph.get(b.id).push({ id: a.id, d })
  }
  const on = (level) => cams.filter((c) => c.level === level)
  for (const c of cams) {
    const near = on(c.level).filter((x) => x !== c).map((x) => ({ x, d: dist(x.at, c.at) })).filter((o) => o.d <= REACH).sort((a, b) => a.d - b.d).slice(0, 4)
    for (const { x, d } of near) link(c, x, d)
  }
  const closest = (level, at) => on(level).reduce((b, c) => (!b || dist(c.at, at) < dist(b.at, at) ? c : b), null)
  const shafts = w.assets.filter((a) => a.type === 'lift' && a.meta.use === 'passenger').map((a) => ({ at: a.at, levels: a.meta.serves }))
  for (const { at, levels } of shafts) {
    levels.slice(1).forEach((level, i) => {
      const [a, b] = [closest(levels[i], at), closest(level, at)]
      if (a && b) link(a, b, LIFT_SEC)
    })
  }
  graphs.set(w.site, graph)
  return graph
}

const weighted = (rng, list, weights) => {
  let r = rng.next() * weights.reduce((a, b) => a + b, 0)
  return list[weights.findIndex((x) => (r -= x) < 0)] ?? list.at(-1)
}

/** All walks of one day. The same day of the same mall and seed always gives the same walks. */
function walksOf(w, day) {
  const rng = stream(w.seed, `walks:${dateKey(day)}`)
  const graph = cameraGraph(w)
  const quarters = Array.from({ length: (CLOSE_HOUR - OPEN_HOUR) * 4 }, (_, i) => day + OPEN_HOUR * HOUR + i * 15 * MIN)
  const rates = quarters.map(expectedPerMin)
  const doors = w.site.entrances.map((g) => w.vision.cameras.filter((c) => c.level === g.level && graph.has(c.id)).reduce((b, c) => (!b || dist(c.at, g.at) < dist(b.at, g.at) ? c : b), null))
  return Array.from({ length: WALKS_PER_DAY }, (_, n) => {
    const attributes = Object.fromEntries(Object.keys(ATTRIBUTES).map((k) => [k, weighted(rng, ATTRIBUTES[k], WEIGHTS[k])]))
    let t = weighted(rng, quarters, rates) + rng.next() * 15 * MIN
    let camera = weighted(rng, doors, [42, 28, 14, 16])
    const seen = new Set()
    const sightings = []
    for (let i = 5 + rng.int(9); i >= 0 && camera; i--) {
      seen.add(camera.id)
      sightings.push({ id: `SG-${dateKey(day).replaceAll('-', '')}-${n}-${sightings.length + 1}`, cameraId: camera.id, at: Math.round(t / 1000) * 1000, confidence: Math.round((0.7 + rng.next() * 0.27) * 100) / 100 })
      const next = graph.get(camera.id).filter((x) => !seen.has(x.id))
      if (!next.length) break
      const step = rng.pick(next)
      t += step.d * (0.9 + rng.next() * 0.5) * 1000 + (rng.next() < 0.4 ? rng.next() * 6 * MIN : 0)
      camera = w.vision.byId.get(step.id)
    }
    return { attributes, sightings }
  })
}

/** @type {WeakMap<object, Map<number, object[]>>} */
const days = new WeakMap()
function walksBetween(w, from, to) {
  const known = days.get(w) ?? days.set(w, new Map()).get(w)
  const out = []
  for (let d = dayStart(from); d <= to; d += DAY) {
    if (!known.has(d)) known.set(d, walksOf(w, d))
    out.push(...known.get(d))
  }
  return out
}

/** @param {object} w @param {{ upper?: string, lower?: string, bag?: string, hat?: string }} wanted @param {{ from: number, to: number, level?: string, limit: number }} scope */
export function searchAttributes(w, wanted, { from, to, level, limit }) {
  const keys = Object.keys(wanted)
  const recorded = (s) => !w.vision.outages(s.cameraId).some((o) => o.from <= s.at && o.to >= s.at)
  const walks = walksBetween(w, from, to)
    .filter((walk) => keys.every((k) => walk.attributes[k] === wanted[k]))
    .map((walk) => ({ ...walk, sightings: walk.sightings.filter((s) => s.at > from && s.at <= to && recorded(s)) }))
    .filter((walk) => walk.sightings.length && (!level || walk.sightings.some((s) => w.vision.byId.get(s.cameraId).level === level)))
    .sort((a, b) => b.sightings.length - a.sightings.length || b.sightings.at(-1).at - a.sightings.at(-1).at)
  return { total: walks.length, walks: walks.slice(0, limit).map((walk, i) => walkView(w, walk, i)) }
}

function walkView(w, { attributes, sightings }, i) {
  const list = sightings.map((s) => {
    const c = w.vision.byId.get(s.cameraId)
    return { id: s.id, cameraId: c.id, nvr: c.meta.nvr, at: iso(s.at), level: c.level, position: c.at, h: c.h, zone: c.zone, label: c.label, attributes, confidence: s.confidence, simulated: true }
  })
  const seconds = (sightings.at(-1).at - sightings[0].at) / 1000
  return {
    id: `W${i + 1}`, from: list[0].at, to: list.at(-1).at, minutes: Math.round(seconds / 6) / 10, levels: [...new Set(list.map((s) => s.level))], nvrs: [...new Set(list.map((s) => s.nvr))],
    confidence: Math.round((list.reduce((s, x) => s + x.confidence, 0) / list.length) * 100) / 100, sightings: list,
  }
}

/** Attributes of a recent long walk, so that a demo search finds something. */
export function exampleSearch(w) {
  const rich = (a) => (a.bag !== 'none' ? 2 : 0) + (a.hat !== 'none' ? 2 : 0) + (a.upper === 'red' ? 1 : 0)
  const recent = walksBetween(w, w.t - 2 * HOUR, w.t).filter((x) => x.sightings[0].at > w.t - 2 * HOUR && x.sightings.at(-1).at <= w.t && x.sightings.length >= 5)
  return recent.reduce((b, x) => (!b || rich(x.attributes) > rich(b.attributes) ? x : b), null)?.attributes ?? null
}

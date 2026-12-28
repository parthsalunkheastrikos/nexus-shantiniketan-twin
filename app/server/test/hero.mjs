// The Saturday parking story: exact beats, physics behind them, and PREVENT computed from stored history.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { doStep, makeWorld, openStep, worldFactory } from '../fixtures/world.mjs'
import { clockText, dayText, MIN, weekday } from '../lib/time.mjs'
import { loadMall } from '../mall/load.mjs'
import { incidentView } from '../scenarios/engine.mjs'
import { liveReadings } from '../sim/readings.mjs'

const BEATS = { 'barrier-fault': '18:29', 'queue-begins': '18:31', detected: '18:42', closed: '18:58' }
const clocks = (inc) => Object.fromEntries(incidentView(inc).beats.map((b) => [b.key, b.clock]))
const play = (w, until, seconds = 5) => {
  while (!until() && w.t < Date.parse('2026-12-19T20:00:00+05:30')) w.tick(seconds)
}

const { mall, source } = loadMall()
const real = source === 'mall.json' ? worldFactory(mall) : null
for (const [name, make, speed] of [['fixture', () => makeWorld(), 1], ['fixture, another seed', () => makeWorld(7), 60], ['mall.json', () => real?.(), 10]]) {
  test(`hero story on ${name}: every beat is on time at ${speed}x`, { skip: name === 'mall.json' && !real }, () => {
    const w = make()
    w.speed = speed
    const inc = w.playStory('parking-queue')
    assert.equal(dayText(w.t), 'Saturday 19 Dec')
    assert.equal(clockText(w.t), '18:29')
    assert.equal(inc.status, 'developing', 'the alert has not fired yet')
    play(w, () => inc.status === 'closed', speed === 1 ? 5 : 1)
    const seen = clocks(inc)
    for (const [key, at] of Object.entries(BEATS)) assert.equal(seen[key], at, key)
    const view = incidentView(inc)
    const value = (label) => view.evidence.find((e) => e.phase === 'detected' && e.label.includes(label)).value
    assert.equal(value('B2 occupancy'), 96)
    assert.ok(value('Free bays in the multi-level') > 50)
    assert.match(value('Sign at'), /B2: bays free/)
    assert.ok(value('Whitefield Main Road') >= 1)
    assert.ok(view.steps.every((s) => s.auto), 'the simulated operators did every step')
    assert.ok(view.steps.some((s) => s.status === 'approved'), 'the sign change went through an approval')
  })
}

test('the barrier state drives queue, ANPR rate and signs', () => {
  const w = makeWorld()
  const gate = () => liveReadings(w)['GATE-P-BASE']
  const inc = w.playStory('parking-queue')
  const before = gate().passPerMin
  play(w, () => inc.status === 'open')
  assert.equal(liveReadings(w)['BAR-P-BASE'].status, 'fault')
  assert.equal(gate().status, 'slow')
  assert.ok(gate().queue >= 25 && gate().onRoad >= 1)
  assert.ok(gate().perMin > gate().passPerMin + 1.5, 'more cars arrive than get in')
  const freeOnDecks = () => [...w.parking.state.zones.values()].filter((z) => z.gateId === 'GATE-P-DECK').reduce((s, z) => s + z.free.car.length, 0)
  const free = freeOnDecks()
  play(w, () => clockText(w.t) >= '18:57')
  assert.match(w.signs.get('SIGN-P-BASE').message, /B2 full.*decks/)
  assert.ok(freeOnDecks() < free - 20, 'the diverted cars park on the decks')
  assert.equal(liveReadings(w)['BAR-P-BASE'].status, 'working')
  assert.ok(gate().queue < 3 && before > 3)
})

test('without autoplay the queue waits for people, and a rejection stops the simulated operators', () => {
  const w = makeWorld()
  const inc = w.playStory('parking-queue', { autoplay: false })
  w.jump(w.t + 45 * MIN)
  assert.equal(inc.status, 'open')
  assert.ok(w.parking.state.gates.get('GATE-P-BASE').queue > 60)
  while (openStep(inc)) doStep(w, inc)
  assert.ok(incidentView(inc).steps.every((s) => !s.auto))

  const x = makeWorld()
  const auto = x.playStory('parking-queue')
  play(x, () => openStep(auto).id === 'S2')
  x.engine.act(auto.id, { action: 'reject', role: 'parking-supervisor', note: 'Check the decks first' })
  x.jump(x.t + 30 * MIN)
  assert.equal(openStep(auto).id, 'S1')
  assert.equal(x.parking.state.redirect, false)
})

test('the story is refused where there is none or while it runs, and moves on to the next Saturday', () => {
  const w = makeWorld()
  assert.throws(() => w.playStory('slip-fall'), { status: 400 })
  w.jump(Date.parse('2026-12-19T19:00:00+05:30'))
  w.playStory('parking-queue')
  assert.equal(dayText(w.t), 'Saturday 26 Dec')
  assert.throws(() => w.playStory('parking-queue'), { status: 409 })
})

const w = makeWorld()
const hero = w.playStory('parking-queue')
play(w, () => hero.status === 'closed')

test('PREVENT finds the three earlier Saturdays in stored history', () => {
  const { prevent } = incidentView(hero)
  assert.equal(prevent.found, true)
  const earlier = prevent.occurrences.filter((o) => !o.current)
  assert.deepEqual(earlier.map((o) => o.at.slice(0, 10)), ['2026-11-28', '2026-12-05', '2026-12-12'])
  assert.ok(earlier.every((o) => weekday(Date.parse(o.at)) === 6))
  assert.match(prevent.text, /3 earlier Saturdays/)
  // Every link leads to a stored incident with the same times.
  for (const o of earlier) {
    const stored = w.past.views.find((v) => v.id === o.id) ?? incidentView(w.engine.get(o.id))
    assert.equal(stored.startedAt, o.at)
    assert.equal(stored.scenarioId, 'parking-queue')
  }
  const keys = prevent.commonFactors.map((f) => f.key)
  for (const key of ['weekday', 'time', 'place', 'cause', 'load']) assert.ok(keys.includes(key), key)
  assert.match(prevent.advice.action, /Saturdays from 18:00.*marshals/)
  assert.match(prevent.advice.effect, /^Estimate/)
  assert.equal(prevent.advice.effectIsEstimate, true)
})

test('the evidence of a common factor is a query on the stored summary', () => {
  const load = hero.prevent.commonFactors.find((f) => f.key === 'load')
  const [row] = load.evidence
  const day = w.history.summary(row.id, row.channel, Date.parse('2026-11-28T18:00:00+05:30'), Date.parse('2026-11-28T19:00:00+05:30'))
  assert.equal(day.length, 1)
  assert.equal(row.value, Math.round(day[0].avg))
  assert.ok(row.value > row.usual * 1.1)
})

test('PREVENT says so when there is no pattern', () => {
  const x = makeWorld()
  const first = x.trigger('camera-tampered').prevent
  assert.equal(first.found, false)
  assert.equal(first.advice, null)
  assert.match(first.text, /No pattern\. This is the first/)
  const second = x.trigger('slip-fall').prevent
  assert.equal(second.found, false)
  assert.match(second.text, /No pattern yet.*twice/)
})

test('every incident has the five steps, module tags and, once closed, a before and after', () => {
  for (const i of w.engine.incidents.values()) {
    const v = incidentView(i)
    assert.deepEqual(v.loop.map((s) => s.key), ['what', 'when', 'how', 'tackle', 'prevent'])
    assert.ok(v.loop.every((s) => s.text && s.modules.length && !/undefined|NaN|null/.test(s.text)), v.id)
    assert.ok(v.evidence.every((e) => e.module) && v.steps.every((s) => s.module))
    assert.equal(v.comparison.illustrative, true)
    assert.ok(v.comparison.totalMinutes.today > v.comparison.totalMinutes.withSiap, v.id)
  }
  assert.equal(incidentView(makeWorld().trigger('slip-fall')).comparison, null)
})

test('the summary reaches back over three weeks without a gap', () => {
  const hours = w.history.summary('mall', 'entries')
  assert.ok(hours[0].t < Date.parse('2026-11-28T00:00:00+05:30'))
  for (let i = 1; i < hours.length; i++) assert.equal(hours[i].t - hours[i - 1].t, 3600e3)
  const day = (d) => w.history.summary('mall', 'entries', Date.parse(`${d}T00:00:00+05:30`), Date.parse(`${d}T00:00:00+05:30`) + 86400e3).reduce((s, h) => s + h.sum, 0)
  assert.ok(day('2026-12-05') > 1.3 * day('2026-12-02'), 'Saturdays are busier in the archive too')
})

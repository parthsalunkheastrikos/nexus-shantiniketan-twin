import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeWorld } from '../fixtures/world.mjs'
import { heatmap } from '../insight/crowd.mjs'
import { DAY, dayStart, HOUR, iso, START } from '../lib/time.mjs'
import { peak, total } from '../sim/history.mjs'
import { diffReadings, liveReadings } from '../sim/readings.mjs'

const w = makeWorld()
const FC = w.site.foodCourt.id
const values = (id, channel, from, to) => w.history.series(id, channel, from, to).map((x) => x.v)
const today = dayStart(START)

function correlation(a, b) {
  const ma = a.reduce((s, x) => s + x, 0) / a.length
  const mb = b.reduce((s, x) => s + x, 0) / b.length
  const cov = a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0)
  return cov / Math.sqrt(a.reduce((s, x) => s + (x - ma) ** 2, 0) * b.reduce((s, x) => s + (x - mb) ** 2, 0))
}

test('starts on Saturday 16:40 IST with 7 days of 15-minute history', () => {
  assert.equal(iso(w.t), '2026-12-19T16:40:00+05:30')
  assert.equal(w.history.times.length, 7 * 96)
  for (let i = 1; i < w.history.times.length; i++) assert.equal(w.history.times[i] - w.history.times[i - 1], 15 * 60e3)
})

test('same seed gives the same history and future; another seed does not', () => {
  const [a, b, c] = [makeWorld(7), makeWorld(7), makeWorld(8)]
  a.speed = 60
  for (let i = 0; i < 60; i++) a.tick(1)
  for (let i = 0; i < 720; i++) b.tick(5) // the same hour at 1x, in other tick sizes
  assert.equal(a.t, b.t)
  assert.deepEqual(liveReadings(a), liveReadings(b))
  assert.deepEqual(a.history.series(FC, 'tempC'), b.history.series(FC, 'tempC'))
  assert.notDeepEqual(a.history.series('mall', 'entries'), c.history.series('mall', 'entries'))
})

test('pause stops the clock and jumps only go forward', () => {
  const x = makeWorld()
  x.paused = true
  x.tick(60)
  assert.equal(x.t, START)
  assert.throws(() => x.jump(START - 1), /forward/)
  assert.throws(() => x.jump(START + 8 * DAY), /7 days/)
})

test('footfall matches the published scale and the weekend is busier', () => {
  const day = (back) => total(w.history.series('mall', 'entries', today - back * DAY, today - (back - 1) * DAY))
  const [fri, thu, wed, tue, mon, sun] = [1, 2, 3, 4, 5, 6].map(day)
  // 27.3 lakh a quarter is about 30,000 a day. Saturday (incomplete today) counts like Sunday here.
  const week = (fri + thu + wed + tue + mon + 2 * sun) / 7
  assert.ok(week > 27000 && week < 33000, `weekly mean ${week}`)
  assert.ok(sun > 1.3 * Math.max(fri, thu, wed, tue, mon))
})

test('nobody enters outside 10:00-22:00', () => {
  assert.equal(total(w.history.series('mall', 'entries', today - DAY + 22.5 * HOUR, today + 10 * HOUR)), 0)
  assert.ok(values('mall', 'people', today + 3 * HOUR, today + 9 * HOUR).every((v) => v < 20))
})

test('footfall drives CO2, cooling, energy, parking and washrooms', () => {
  const range = [today - 6 * DAY, today]
  const people = values('mall', 'people', ...range)
  assert.ok(correlation(people, values('mall', 'carsUsed', ...range)) > 0.85)
  assert.ok(correlation(people, values('MTR-SYS-chillers', 'kw', ...range)) > 0.75)
  assert.ok(correlation(people, values('mall', 'kw', ...range)) > 0.75)
  assert.ok(correlation(values(FC, 'people', ...range), values(FC, 'co2', ...range)) > 0.85)
  assert.ok(correlation(values(FC, 'people', ...range), values(`AHU-${FC}-1`, 'damperPct', ...range)) > 0.7)
  assert.ok(correlation(people, values('WC-01', 'uses', ...range)) > 0.8)
})

test('values stay in physical range and never teleport', () => {
  for (const z of w.site.zones) {
    const temps = values(z.id, 'tempC')
    assert.ok(temps.every((v) => v > 18 && v < 30), z.id)
    for (let i = 1; i < temps.length; i++) assert.ok(Math.abs(temps[i] - temps[i - 1]) < 2.2, `${z.id} jumped ${temps[i - 1]} -> ${temps[i]}`)
    assert.ok(values(z.id, 'co2').every((v) => v >= 400 && v < 2000), z.id)
  }
  for (const [id, channels] of Object.entries(w.history.catalogue())) for (const c of channels) assert.ok(values(id, c).every(Number.isFinite), `${id} ${c}`)
})

test('counts are consistent: zones, bays, floors and systems add up', () => {
  const live = liveReadings(w)
  const inZones = [...w.people.state.zones.values()].reduce((s, z) => s + z.people, 0)
  assert.ok(Math.abs(inZones - w.people.state.inside) < 1)
  const cars = [...w.parking.state.parked.values()].filter((v) => v.kind === 'car').length
  assert.equal(live.mall.carsUsed, cars)
  assert.equal(live.mall.carsUsed + live.mall.carsFree, 1385)
  const kwh = (prefix) => Object.keys(w.history.catalogue()).filter((id) => id.startsWith(prefix)).reduce((s, id) => s + total(w.history.series(id, 'kwh')), 0)
  const all = total(w.history.series('mall', 'kwh'))
  assert.ok(Math.abs(kwh('MTR-SYS-') - all) / all < 0.001)
  assert.ok(Math.abs(kwh('MTR-LVL-') - all) / all < 0.001)
})

test('every parked vehicle has its own bay and a fictional plate', () => {
  const parked = [...w.parking.state.parked.values()]
  assert.equal(new Set(parked.map((v) => v.bay)).size, parked.length)
  assert.ok(parked.every((v) => v.plate.startsWith('KA 00 ')))
})

test('heatmap adds up to the people on the level', () => {
  for (const level of w.site.retail) {
    const grid = heatmap(w, level, (id) => w.people.state.zones.get(id).people)
    const people = w.site.zones.filter((z) => z.level === level).reduce((s, z) => s + w.people.state.zones.get(z.id).people, 0)
    assert.equal(grid.values.length, grid.cols * grid.rows)
    assert.ok(Math.abs(grid.values.reduce((s, v) => s + (v ?? 0), 0) - people) < people * 0.01 + 5)
  }
})

test('deltas are small and rebuild the full state', () => {
  const x = makeWorld()
  let state = liveReadings(x)
  x.speed = 10
  let biggest = 0
  for (let i = 0; i < 30; i++) {
    x.tick(1)
    const next = liveReadings(x)
    const delta = diffReadings(state, next)
    biggest = Math.max(biggest, JSON.stringify(delta).length)
    for (const [id, fields] of Object.entries(delta)) state = { ...state, [id]: { ...state[id], ...fields } }
    for (const id of Object.keys(next)) assert.deepEqual(state[id], next[id])
    state = next
  }
  assert.ok(biggest < 8000, `largest delta ${biggest} bytes`)
})

test('the scripted fault is visible in Saturday history and nowhere else', () => {
  assert.ok(peak(w.history.series(FC, 'tempC', today)).v >= 26)
  assert.ok(peak(w.history.series(FC, 'tempC', today - 6 * DAY, today)).v < 25)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ask, suggestions } from '../assistant/index.mjs'
import { fmt, whole } from '../assistant/reply.mjs'
import { makeWorld } from '../fixtures/world.mjs'
import { DAY, dayStart, HOUR } from '../lib/time.mjs'
import { peak, total } from '../sim/history.mjs'

const w = makeWorld()
const FC = w.site.foodCourt.id
const today = dayStart(w.t)

test('food court question is answered from history', () => {
  const r = ask(w, 'Why was the food court warm on Saturday afternoon?')
  const window = [today + 12 * HOUR, w.t]
  const top = peak(w.history.series(FC, 'tempC', ...window))
  assert.equal(r.intent, 'why-warm')
  assert.ok(r.text.includes(`${fmt(top.v)} °C`))
  assert.ok(r.text.includes(`AHU-${FC}-2`), 'names the stuck damper')
  assert.ok(r.text.includes('crowd'), 'names the crowd')
  assert.deepEqual(r.charts[0].series[0].points, w.history.series(FC, 'tempC', ...window).map((x) => [x.t, x.v]))
  assert.ok(r.actions.some((a) => a.type === 'focusZone' && a.id === FC))
  assert.ok(r.actions.some((a) => a.type === 'openIncident' && a.id === 'INC-0010'))
})

test('a second warm spell is told apart from the first', () => {
  const x = makeWorld()
  const inc = x.trigger('food-court-warm')
  x.jump(x.t + 20 * 60e3)
  const { text, actions } = ask(x, 'Why was the food court warm on Saturday afternoon?')
  assert.match(text, /back to .* by 1[45]:.* warm again from 17:/)
  assert.ok(text.includes('INC-0010 (closed)') && text.includes(`${inc.id} (open)`))
  assert.ok(actions.some((a) => a.id === inc.id))
})

test('it does not agree with a false premise', () => {
  const r = ask(w, 'Why was the food court warm on Tuesday afternoon?')
  assert.match(r.text, /not warm by the readings/)
})

test('every suggested question is answered by its own data', () => {
  assert.ok(suggestions().length >= 13)
  for (const q of suggestions()) {
    const r = ask(w, q)
    // No tenant car of that name is guaranteed to be parked; everything else must have an answer.
    assert.notEqual(r.intent, 'fallback', q)
    assert.equal(r.answered, true, `${q} -> ${r.text}`)
    assert.ok(!/NaN|undefined|null|Infinity/.test(JSON.stringify(r)), q)
    for (const c of r.charts) for (const s of c.series) assert.ok(s.points.length > 0, `${q}: empty chart ${c.title}`)
  }
})

test('numbers match the state', () => {
  const visitors = total(w.history.series('mall', 'entries', today - DAY, today))
  assert.ok(ask(w, 'How many visitors came yesterday?').text.includes(whole(visitors)))
  const kwh = total(w.history.series('mall', 'kwh', today - DAY, today))
  assert.ok(ask(w, 'How much energy did we use yesterday?').text.includes(`${whole(kwh)} kWh`))
  assert.ok(ask(w, 'Where is free parking now?').text.includes(`${1385 - w.parking.totals().cars} of 1,385`))
  const v = [...w.parking.state.parked.values()][5]
  const car = ask(w, `where is my car ${v.plate}`).text
  assert.ok(car.includes(w.parking.state.zones.get(v.zoneId).name) && !car.includes(v.bay), 'a gate read gives the zone, not the bay')
  assert.match(ask(w, 'Where is H&M?').text, /Upper Ground/)
})

test('answers follow the live state', () => {
  const x = makeWorld()
  assert.match(ask(x, 'Which incidents are open?').text, /no incidents/)
  const inc = x.trigger('camera-tampered')
  assert.ok(ask(x, 'Which cameras are offline?').text.includes(inc.ctx.camera.id))
  assert.match(ask(x, 'Which incidents are open?').text, /Camera view blocked/)
  x.trigger('lane-queue')
  assert.match(ask(x, 'Do we need another security lane?').text, /Open one more lane/)
})

test('it says so when it cannot answer', () => {
  for (const q of ['What were the sales of H&M yesterday?', 'Will it rain tomorrow?', 'Tell me a joke', 'How many visitors will come next week?', 'What is the phone number of the manager?', 'asdf']) {
    const r = ask(w, q)
    assert.equal(r.answered, false, `${q} -> ${r.text}`)
    assert.match(r.text, /can't answer that from the data I have/)
    assert.equal(r.evidence.length, 0)
  }
  assert.match(ask(w, 'How many visitors came on 1 Dec?').text, /before that/)
  assert.match(ask(w, 'Why was the food court warm this evening?').text, /not happened yet/)
  assert.equal(ask(w, 'Where is free parking on Tuesday?').answered, false)
})

test('reports add up from history', () => {
  const daily = ask(w, 'Give me the report for yesterday').report
  assert.equal(daily.totals.entries, Math.round(total(w.history.series('mall', 'entries', today - DAY, today))))
  assert.equal(daily.partial, false)
  const weekly = ask(w, 'weekly report').report
  assert.equal(weekly.totals.incidents, 10)
  assert.equal(weekly.totals.incidentsClosed, 10)
})

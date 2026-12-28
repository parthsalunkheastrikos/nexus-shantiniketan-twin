// Why was a zone warm or stuffy? Compares the asked window with the same hours on other days and tests each
// possible cause against stored readings. Only causes the data supports are named.
import { clockText, DAY, HOUR } from '../lib/time.mjs'
import { SETPOINT } from '../sim/climate.mjs'
import { average, peak } from '../sim/history.mjs'
import { cannot, chart, fmt, focusAsset, focusZone, openIncident, row, whole } from './reply.mjs'
import { otherDays } from './window.mjs'

const WARM = SETPOINT + 1.5

/** The zone a question talks about, or null. */
export function readZone(q, w) {
  if (/food\s*court|pixels/.test(q)) return w.site.foodCourt
  if (/cinema|multiplex|cin[eé]polis|movie/.test(q)) return w.site.zones.find((z) => z.kind === 'cinema') ?? null
  const level = w.mall.levels.find((l) => q.includes(l.name.toLowerCase()) || new RegExp(`\\b${l.id.toLowerCase()}\\b`).test(q))
  if (!level) return null
  const here = w.site.zones.filter((z) => z.level === level.id && z.kind === 'retail')
  const side = [['west', 'W'], ['east', 'E'], ['centre', 'C'], ['center', 'C']].find(([word]) => q.includes(word))
  return here.find((z) => side && z.id.endsWith(`-${side[1]}`)) ?? here[0] ?? null
}

/** Damper positions while the zone was warm: a unit far below its command did not deliver its air. */
function stuckDamper(w, zone, from, to) {
  return w.climate.zones.get(zone.id).ahus
    .map((a) => ({ id: a.id, position: average(w.history.series(a.id, 'damperPct', from, to)), command: average(w.history.series(a.id, 'commandPct', from, to)) }))
    .filter((a) => a.command - a.position > 25)
    .sort((a, b) => b.command - b.position - (a.command - a.position))[0]
}

export function whyWarm(q, w, window) {
  const zone = readZone(q, w)
  if (!zone) return cannot('Tell me which area you mean, for example the food court, the multiplex, or a floor.')
  const { from, to, label } = window
  const temps = w.history.series(zone.id, 'tempC', from, to)
  if (!temps.length) return cannot(`I have no readings for ${zone.name} on ${label} yet.`)
  const top = peak(temps)
  const others = otherDays(window, w)
  const usual = average(others.map((d) => ({ v: peak(w.history.series(zone.id, 'tempC', d.from, d.to)).v })))
  const people = w.history.series(zone.id, 'people', from, to)
  const crowd = peak(people)
  const usualCrowd = average(others.map((d) => ({ v: peak(w.history.series(zone.id, 'people', d.from, d.to)).v })))
  const air = peak(w.history.series(zone.id, 'co2', from, to))
  const evidence = [
    row('Highest temperature', top.v, `°C at ${clockText(top.t)}`, zone.id, 'tempC'),
    ...(others.length ? [row(`Usual peak in these hours (${others.length} other days)`, Math.round(usual * 10) / 10, '°C', zone.id, 'tempC')] : []),
    row('Most people', Math.round(crowd.v), `people at ${clockText(crowd.t)}`, zone.id, 'people'),
    ...(others.length ? [row('Usual peak crowd in these hours', Math.round(usualCrowd), 'people', zone.id, 'people')] : []),
    row('Highest CO2', Math.round(air.v), `ppm at ${clockText(air.t)}`, zone.id, 'co2'),
  ]
  const actions = [focusZone(zone)]
  if (top.v < WARM) {
    return {
      text: `It was not warm by the readings. ${zone.name} peaked at ${fmt(top.v)} °C on ${label}, at ${clockText(top.t)}. The setpoint is ${SETPOINT} °C.`,
      evidence, actions, charts: [chart(w, `${zone.name} temperature`, [['Temperature', zone.id, 'tempC']], from, to)],
    }
  }

  // Explain the spell around the peak; a second warm spell in the window is only mentioned.
  const at = temps.indexOf(top)
  const start = temps.findLastIndex((x, i) => i < at && x.v < WARM) + 1
  const end = temps.findIndex((x, i) => i > at && x.v < WARM)
  const warmFrom = temps[start].t
  const warmTo = temps[end < 0 ? temps.length - 1 : end - 1].t
  const again = end < 0 ? undefined : temps.slice(end).find((x) => x.v >= WARM)
  const causes = []
  const damper = stuckDamper(w, zone, warmFrom - HOUR / 2, warmTo)
  if (damper) {
    causes.push(`${damper.id} did not deliver its air: the control asked for ${whole(damper.command)}% but the damper stood at ${whole(damper.position)}% on average`)
    evidence.push(row(`${damper.id} damper position`, Math.round(damper.position), '%', damper.id, 'damperPct'), row(`${damper.id} damper command`, Math.round(damper.command), '%', damper.id, 'commandPct'))
    actions.push(focusAsset(w.assetById.get(damper.id)))
  }
  if (others.length && crowd.v > usualCrowd * 1.15) causes.push(`the crowd was ${whole((crowd.v / usualCrowd - 1) * 100)}% above the average peak of the other ${others.length} days in these hours (${whole(crowd.v)} against ${whole(usualCrowd)} people)`)
  const incidents = [...w.engine.incidents.values()].filter((i) => i.location?.zone === zone.id && i.def.category === 'building' && i.detectedAt < to && (i.closedAt ?? w.t) > from)
  actions.push(...incidents.map(openIncident))
  const reason = causes.length
    ? `The data shows ${causes.length > 1 ? 'two likely causes' : 'one likely cause'}: ${causes.join('; and ')}.`
    : 'Neither the crowd nor the air handlers explain it in my data.'
  const next = end < 0 ? temps.at(-1) : temps[end]
  const after = end < 0 ? ` It was still ${fmt(next.v)} °C at ${clockText(next.t)}.`
    : ` It was back to ${fmt(next.v)} °C by ${clockText(next.t)}.${again ? ` It got warm again from ${clockText(again.t)}, with ${fmt(temps.at(-1).v)} °C at ${clockText(temps.at(-1).t)}.` : ''}`
  const stuffy = air.v >= w.rules.value('comfort-co2') ? ` CO2 also rose to ${whole(air.v)} ppm, so less fresh air came in.` : ''
  const linked = incidents.length ? ` Linked: ${incidents.map((i) => `${i.id} (${i.status})`).join(', ')}.` : ''
  return {
    text: `${zone.name} reached ${fmt(top.v)} °C at ${clockText(top.t)} on ${label}, against a ${SETPOINT} °C setpoint. ${reason}${stuffy}${after}${linked}`,
    evidence, actions,
    charts: [
      chart(w, `${zone.name} temperature`, [['Temperature', zone.id, 'tempC']], from, to, { from: warmFrom, to: warmTo, label: `Above ${WARM} °C` }),
      chart(w, 'People in the area', [['People', zone.id, 'people']], from, to),
      chart(w, 'Air handler dampers', w.climate.zones.get(zone.id).ahus.map((a) => [a.id, a.id, 'damperPct']), from, to),
    ],
  }
}

export function airQuality(q, w) {
  const ranked = w.site.zones.map((z) => ({ z, co2: w.climate.zones.get(z.id).co2, temp: w.climate.zones.get(z.id).tempC })).sort((a, b) => b.co2 - a.co2)
  const worst = ranked[0]
  const limit = w.rules.value('comfort-co2')
  const over = ranked.filter((r) => r.co2 > limit)
  return {
    text: `${over.length ? `${over.length} of ${ranked.length} zones are above ${whole(limit)} ppm CO2` : `All ${ranked.length} zones are under the ${whole(limit)} ppm CO2 limit`} right now. The highest is ${worst.z.name} at ${whole(worst.co2)} ppm and ${fmt(worst.temp)} °C.`,
    evidence: ranked.slice(0, 5).map((r) => row(r.z.name, Math.round(r.co2), `ppm, ${fmt(r.temp)} °C`, r.z.id, 'co2')),
    charts: [chart(w, 'CO2 over the last 24 hours', ranked.slice(0, 3).map((r) => [r.z.name, r.z.id, 'co2']), w.t - DAY, w.t)],
    actions: [focusZone(worst.z)],
  }
}

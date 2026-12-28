// "Does this keep happening?" answered with the pattern finder's own result.
import { clockText, dayText } from '../lib/time.mjs'
import { SCENARIOS } from '../scenarios/engine.mjs'
import { cannot, openIncident, row } from './reply.mjs'

const WORDS = [
  [/\bparking\b|\bbarrier\b|\bentry\b/, 'parking-queue'], [/\bfood\s*court\b|\bwarm\b|\bdamper\b/, 'food-court-warm'], [/\bwashrooms?\b|\btoilets?\b/, 'washroom-odour'], [/\bchillers?\b/, 'chiller-drift'],
  [/\blanes?\b|\bsecurity queue\b/, 'lane-queue'], [/\bcrowding\b|\batrium\b/, 'atrium-crowding'], [/\bloiter/, 'entrance-loitering'], [/\bbags?\b/, 'unattended-bag'], [/\bfalls?\b|\bslips?\b/, 'slip-fall'], [/\bcameras?\b/, 'camera-tampered'], [/\bfootage\b/, 'footage-request'], [/\bintru/, 'after-hours-intrusion'],
]

export function repeatPattern(q, w) {
  const id = WORDS.find(([re]) => re.test(q))?.[1]
  const latest = [...w.engine.incidents.values()].filter((i) => i.prevent && (!id || i.def.id === id)).reverse()
  if (!id) {
    const seen = new Set()
    const found = latest.filter((i) => i.prevent.found && !seen.has(i.def.id) && seen.add(i.def.id))
    if (!found.length) return { text: 'I find no repeat pattern in the stored incidents.', evidence: [] }
    return {
      text: `I find ${found.length} repeat pattern${found.length === 1 ? '' : 's'}: ${found.map((i) => `${i.def.title} (${i.prevent.count} times)`).join('; ')}. Ask about one of them for the advice.`,
      evidence: found.map((i) => row(i.def.title, i.prevent.count, `times in ${i.prevent.searched.days} days`)), actions: found.slice(0, 4).map(openIncident),
    }
  }
  const [inc] = latest
  if (!inc) return cannot(`I have no stored incident of the kind "${SCENARIOS.find((s) => s.id === id).title}".`)
  const { prevent } = inc
  return {
    text: `${inc.def.title}, ${dayText(inc.startedAt)} at ${clockText(inc.startedAt)}. ${prevent.text}${prevent.advice ? ` My advice: ${prevent.advice.action} ${prevent.advice.effect}` : ''}`,
    evidence: prevent.occurrences.map((o) => row(`${o.id}, ${dayText(Date.parse(o.at))} at ${o.at.slice(11, 16)}`, o.place)),
    actions: prevent.occurrences.slice(-4).map((o) => openIncident(o)),
  }
}

// S!a, offline: a rule-based intent matcher. There is no language model. Each intent computes its answer
// from the simulator's stored history and current state, and unknown questions get an honest refusal.
import { clockText, dayStart, dayText } from '../lib/time.mjs'
import * as advice from './advice.mjs'
import { airQuality, readZone, whyWarm } from './comfort.mjs'
import * as ops from './operations.mjs'
import { repeatPattern } from './prevention.mjs'
import { cannot } from './reply.mjs'
import { reportReply } from './reports.mjs'
import { readWindow } from './window.mjs'

export const ENGINE = {
  name: 'S!a (offline demo)', engine: 'rule-based', languageModel: false,
  note: 'Matches questions to fixed intents and computes answers from simulated data. It does not use a language model.',
}

/** First match wins, so specific intents come first. `live` intents only describe the present. */
const INTENTS = [
  { id: 'daily-report', match: /\b(daily|day|today'?s|yesterday'?s)\b.*\b(report|summary)\b|\b(report|summary|summari[sz]e)\b.*\b(today|yesterday|day)\b/, answer: reportReply('daily'), example: 'Give me the daily report' },
  { id: 'weekly-report', match: /\bweek(ly)?\b.*\b(report|summary)\b|\b(report|summary|summari[sz]e)\b.*\bweek\b/, answer: reportReply('weekly'), example: 'Give me the weekly report' },
  { id: 'prevent', match: /\b(prevent|patterns?|repeat(s|ed|ing)?|keeps? (on )?happening|happen(s|ed)? (again|before))\b/, answer: repeatPattern, example: 'Is there a repeat pattern in the parking queue?' },
  { id: 'overstay', match: /\boverstay|\blong[- ]?stay(ers?)?\b|\bpark(ed|ing)?\b.*\b(more than|over|longer than)\b.*\bhours?\b/, answer: advice.overstay, live: true, example: 'Has any car been parked for more than 4 hours?' },
  { id: 'weekend', match: /\b(before|for|ready|prepare|plan)\b.*\bweekend\b/, answer: advice.weekend, live: true, example: 'What should we do before this weekend?' },
  { id: 'store-attention', match: /\b(store|shop|tenant)s?\b.*\b(attention|need(s|ing)? (a )?(help|call)|at risk)\b/, answer: advice.stores, live: true, example: 'Which store needs attention?' },
  { id: 'losing-visitors', match: /\b(stores?|shops?|tenants?)\b.*\b(losing|lost|fewer|dropp?(ed|ing)?|falling)\b.*\b(visitors|footfall|customers)\b/, answer: advice.losing, live: true, example: 'Which tenants are losing visitors?' },
  { id: 'grow-footfall', match: /\b(increase|improve|grow|boost|raise|more|bring)\b.*\b(footfall|visitors|customers)\b/, answer: advice.footfall, live: true, example: 'How can we increase footfall?' },
  { id: 'save-energy', match: /\b(save|saving|reduce|cut|lower)\b.*\b(energy|power|electricity|kwh)\b|\b(energy|power|electricity)\b.*\bsaving/, answer: advice.energy, live: true, example: 'How can we save energy?' },
  { id: 'focus', match: /\bfocus\b|\bpriorit|\bwhat (should|do) (i|we) (need to )?do\b|\bwhat to do\b|\badvi[cs]e\b|\brecommend/, answer: advice.focus, live: true, example: 'What should I focus on today?' },
  { id: 'find-car', match: /\bfind\b.*\b(car|vehicle|bike)\b|\bwhere\b.*\b(car|vehicle|bike) \b|\bparked\b.*\b[a-z]{2}\s?\d{2}\b|\b[a-z]{2}[\s-]?\d{2}[\s-]?[a-z]{1,3}[\s-]?\d{4}\b/, answer: ops.findCar, live: true, example: 'Where is my car KA 00 NX 1001?' },
  { id: 'why-warm', match: /\b(warm|hot|heat|temperature|stuffy|uncomfortable)\b/, answer: whyWarm, example: 'Why was the food court warm on Saturday afternoon?' },
  { id: 'air-quality', match: /\bco2\b|\bair quality\b|\bfresh air\b|\bventilation\b/, answer: airQuality, live: true, example: 'How is the air quality now?' },
  { id: 'footage', match: /\b(footage|clips?)\b/, answer: ops.footageStatus, live: true, example: 'Which footage requests are waiting?' },
  { id: 'cameras', match: /\bcameras?\b|\bnvrs?\b/, answer: ops.cameras, live: true, example: 'Which cameras are offline?' },
  { id: 'washrooms', match: /\b(washrooms?|toilets?|restrooms?|odou?r|cleaning)\b/, answer: ops.washroomsNow, live: true, example: 'Which washroom should be cleaned next?' },
  { id: 'chillers', match: /\bchillers?\b|\befficien(t|cy)\b|\bcop\b|\benergy anomal/, answer: ops.chillers, live: true, example: 'Is any chiller wasting energy?' },
  { id: 'energy', match: /\b(energy|power|electricity|kwh|consumption)\b/, answer: ops.energyUse, example: 'How much energy did we use yesterday?' },
  { id: 'incidents', match: /\bincidents?\b|\bsla\b|\bwhat happened\b|\balerts?\b/, answer: ops.incidentsNow, example: 'Which incidents are open?' },
  { id: 'parking', match: /\bpark(ing)?\b|\bbays?\b/, answer: ops.parkingNow, live: true, example: 'Where is free parking now?' },
  { id: 'queues', match: /\bqueues?\b|\blanes?\b|\bwait(ing)? time\b/, answer: ops.queues, live: true, forecast: true, example: 'Do we need to open another security lane?' },
  { id: 'dwell', match: /\bdwell\b|\bstay\b.*\blong|\bhow long\b.*\bstay\b/, answer: ops.dwell, live: true, example: 'Where do people stay longest?' },
  { id: 'busiest-day', match: /\b(busiest|quietest|best) day\b|\bwhich day\b|\bweekends?\b.*\bweekdays?\b/, answer: ops.busiestDay, example: 'Which was the busiest day this week?' },
  { id: 'busiest-zone', match: /\b(busiest|crowded|fullest|crowd)\b/, answer: ops.busiestZone, live: true, example: 'Which area is the most crowded now?' },
  { id: 'footfall', match: /\bfootfall\b|\bhow many\b.*\b(people|visitors|customers)\b|\bvisitors\b/, answer: ops.footfall, example: 'How many visitors came yesterday?' },
]
const WHERE_IS = { id: 'where-is', match: /\b(where|which floor|locate|find|show)\b/, answer: ops.whereIs, live: true, example: 'Where is Lifestyle?' }

const FUTURE = /\btomorrow\b|\bnext (week|month|year|weekend)\b|\bforecast\b|\bpredict|\bwill\b/
const UNKNOWN = /\b(sales|revenue|turnover|profit|rent|salary|weather|rain|staff names?|phone|contact)\b/

/** The advice question leads: it is the one people should try first. */
export const suggestions = () => [...INTENTS, WHERE_IS].sort((a, b) => (b.id === 'focus') - (a.id === 'focus')).map((i) => i.example)

const refusal = (w, why = '') => cannot(`${why}${why ? ' ' : ''}I can't answer that from the data I have. I hold simulated readings from ${dayText(w.history.range().from)} to now (${dayText(w.t)}, ${clockText(w.t)}) on footfall, comfort, energy, parking, washrooms, queues, cameras and incidents.`)

function route(q, w) {
  if (UNKNOWN.test(q)) return { id: 'fallback', reply: refusal(w) }
  const intent = INTENTS.find((i) => i.match.test(q)) ?? (WHERE_IS.match.test(q) && ops.readUnits(q, w).length ? WHERE_IS : null)
  if (!intent) return { id: 'fallback', reply: refusal(w) }
  if (FUTURE.test(q) && !intent.forecast) return { id: 'fallback', reply: refusal(w, 'I do not forecast beyond the next ten minutes of queues.') }
  const window = readWindow(q, w)
  if (window.problem) return { id: intent.id, reply: cannot(window.problem) }
  if (intent.live && (window.day !== dayStart(w.t) || /\bago\b/.test(q))) return { id: intent.id, reply: refusal(w, 'I can only answer that question for the present moment.') }
  const zone = readZone(q, w)
  if (zone && ['footfall', 'busiest-zone'].includes(intent.id)) return { id: 'zone-people', reply: ops.zonePeople(zone, w, window) }
  return { id: intent.id, reply: intent.answer(q, w, window) }
}

/** @param {object} w world @param {string} question */
export function ask(w, question) {
  const { id, reply } = route(question.toLowerCase().trim(), w)
  return { question, intent: id, answered: true, evidence: [], charts: [], actions: [], ...reply, askedAt: w.t, simulated: true, engine: ENGINE.engine, ...(reply.answered === false && { suggestions: suggestions().slice(0, 6) }) }
}

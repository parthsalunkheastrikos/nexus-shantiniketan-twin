import { NAME_KN } from '../data/kannada'
import { assetForArea, AREAS, assetObjects, levelById, unitObjects } from '../data/mall'
import { CATEGORY } from '../twin/build/palette'

export interface Entry { id: string; title: string; detail: string; kn?: string; text: string; rank: number }
// Latin accents go, Kannada vowel signs stay: they are combining marks too, but they carry the word.
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
const TYPE: Record<string, string> = {
  camera: 'Camera', nvr: 'Recorder', ahu: 'Air handling unit', chiller: 'Chiller', coolingTower: 'Cooling tower', pump: 'Pump', dg: 'Generator', meter: 'Energy meter', lift: 'Lift',
  escalator: 'Escalator', washroom: 'Washroom', parkingZone: 'Parking', gate: 'Entrance', securityLane: 'Security lane', signage: 'Screen', sensor: 'Climate sensor',
}
export const typeName = (t: string) => TYPE[t] ?? t.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())

const entries: Entry[] = [
  ...unitObjects.map((o): Entry => ({ id: o.id, title: o.name, kn: NAME_KN[o.unit.name], detail: `${o.unit.unitNo} · ${CATEGORY[o.unit.category].label} · ${levelById.get(o.level)!.name}`, text: '', rank: o.unit.anchor ? 0 : 1 })),
  ...assetObjects.map((o): Entry => ({ id: o.id, title: o.name, detail: `${o.id} · ${typeName(o.asset.type)} · ${levelById.get(o.level)!.name}`, text: '', rank: o.asset.type === 'camera' ? 4 : 2 })),
  ...AREAS.filter((a) => a.label && ['steps', 'auditorium', 'garden', 'pool', 'lobby', 'seating'].includes(a.kind) && !assetForArea.has(a.id)).map((a): Entry => ({ id: a.id, title: a.label!, detail: levelById.get(a.level)!.name, text: '', rank: 3 })),
].map((e) => ({ ...e, text: norm(`${e.title} ${e.detail} ${e.id} ${e.kn ?? ''}`) }))

/** Prefix of the name first, then whole words, then anything that contains every typed word. */
export function search(query: string, limit = 9): Entry[] {
  const q = norm(query)
  if (!q) return entries.filter((e) => e.rank === 0).slice(0, limit)
  const words = q.split(' '), joined = q.replace(/ /g, '')
  return entries.map((e) => {
    const t = norm(e.title), all = words.every((w) => e.text.includes(w)), tight = e.text.replace(/ /g, '').includes(joined)
    if (!all && !tight) return null
    const score = t === q ? 0 : t.startsWith(q) ? 1 : t.split(' ').some((w) => w.startsWith(words[0])) ? 2 : all ? 3 : 4
    return { e, score: score * 10 + e.rank }
  }).filter((x) => x !== null).sort((a, b) => a.score - b.score || a.e.title.localeCompare(b.e.title)).slice(0, limit).map((x) => x.e)
}
/** Indian plates: two letters, one or two digits, letters, up to four digits. */
export const looksLikePlate = (s: string) => /^[a-z]{2}\s*\d{1,2}\s*[a-z]{1,3}\s*\d{3,4}$/i.test(s.trim())

import raw from '@data/mall.json'
import { seedAssets } from '@data/assets.seed.mjs'
import { inPoly, interior, polyArea } from '../lib/geo'
import type { Area, Asset, Level, LevelId, Mall, P, Unit } from './types'

const source = raw as unknown as Mall

export const LEVELS: Level[] = source.levels
export const LEVEL_IDS = LEVELS.map((l) => l.id)
export const levelById = new Map(LEVELS.map((l) => [l.id, l]))
export const levelIndex = (id: LevelId) => LEVEL_IDS.indexOf(id)

export const UNITS: Unit[] = source.units
export const AREAS: Area[] = source.areas
export const ASSETS: Asset[] = source.assets.length ? source.assets : seedAssets(source)

export type TwinObject =
  | { idx: number; id: string; kind: 'unit'; level: LevelId; at: P; name: string; unit: Unit }
  | { idx: number; id: string; kind: 'area'; level: LevelId; at: P; name: string; area: Area }
  | { idx: number; id: string; kind: 'asset'; level: LevelId; at: P; name: string; asset: Asset }

/**
 * Every clickable thing has an index. Index 0 means "nothing". Geometry carries the index per vertex, and the
 * colour and visibility of an object live in one small state texture (see twin/materials/stateTexture.ts).
 */
export const OBJECTS: TwinObject[] = []
export const objectById = new Map<string, TwinObject>()
export const unitObjects: Extract<TwinObject, { kind: 'unit' }>[] = []
export const assetObjects: Extract<TwinObject, { kind: 'asset' }>[] = []

function add(o: TwinObject) {
  OBJECTS[o.idx] = o
  objectById.set(o.id, o)
}
let next = 1
for (const unit of UNITS) {
  const o = { idx: next++, id: unit.id, kind: 'unit' as const, level: unit.level, at: interior(unit.polygon), name: unit.name, unit }
  unitObjects.push(o)
  add(o)
}
for (const area of AREAS) add({ idx: next++, id: area.id, kind: 'area', level: area.level, at: interior(area.polygon), name: area.label ?? area.id, area })
for (const asset of ASSETS) {
  const o = { idx: next++, id: asset.id, kind: 'asset' as const, level: asset.level, at: asset.at, name: asset.label, asset }
  assetObjects.push(o)
  add(o)
}
export const OBJECT_COUNT = next

export const unitsOn = (level: LevelId) => unitObjects.filter((o) => o.level === level)
export const areasOn = (level: LevelId) => AREAS.filter((a) => a.level === level)
export const idxOf = (id: string) => objectById.get(id)?.idx ?? 0

/**
 * Some things are drawn on the plan as an area and also exist as an asset (escalators, lifts, washrooms, parking decks).
 * Clicking the area should open the asset, so map one to the other.
 */
export const assetForArea = new Map<string, string>()
const PAIRS: Partial<Record<Area['kind'], Asset['type']>> = { escalator: 'escalator', liftCore: 'lift', toilet: 'washroom', parking: 'parkingZone' }
for (const area of AREAS) {
  const type = PAIRS[area.kind]
  if (!type) continue
  const hit = ASSETS.find((a) => a.type === type && !a.meta?.basement && (a.meta?.areaId === area.id || (a.level === area.level && inPoly(a.at, area.polygon))))
    ?? (type === 'lift' ? ASSETS.find((a) => a.type === 'lift' && inPoly(a.at, area.polygon)) : undefined)
  if (hit) assetForArea.set(area.id, hit.id)
}
export const areaForAsset = new Map([...assetForArea].map(([a, b]) => [b, a]))

export const unitAreaSqm = (u: Unit) => polyArea(u.polygon)
export const PLAN_LABEL = 'Feb-2024 operational plan'

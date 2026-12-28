/** [east, north] in metres. three.js mapping: x = e, y = height, z = -n. */
export type P = [number, number]
export type LevelId = 'LG' | 'UG' | 'FF' | 'SF' | 'TF' | '4F' | 'RF'
export type Category =
  | 'fashion' | 'beauty' | 'jewellery' | 'electronics' | 'food'
  | 'anchor' | 'entertainment' | 'home' | 'services' | 'kids'
export type UnitStatus = 'operational' | 'vacant' | 'fitout' | 'handover' | 'termination'
export type AreaKind =
  | 'passage' | 'bridge' | 'atriumVoid' | 'steps' | 'toilet' | 'service' | 'liftCore' | 'stair' | 'escalator'
  | 'lobby' | 'parking' | 'ramp' | 'outdoor' | 'seating' | 'auditorium' | 'pool' | 'garden' | 'office'
export type AssetType =
  | 'camera' | 'nvr' | 'ahu' | 'chiller' | 'coolingTower' | 'pump' | 'dg' | 'meter' | 'lift' | 'escalator'
  | 'washroom' | 'parkingZone' | 'gate' | 'barrier' | 'securityLane' | 'signage' | 'sensor'
  | 'firePanel' | 'fcu' | 'ups' | 'lightingCircuit' | 'waterTank' | 'stp' | (string & {})

export interface Level {
  id: LevelId; name: string; floor: number; height: number
  outline: P[]; voids: P[][]; columns: P[]; walls: P[][]
}
export interface Unit {
  id: string; unitNo: string; name: string; category: Category; level: LevelId
  polygon: P[]; areaSqft: number; frontage: [P, P][]
  kiosk: boolean; anchor: boolean; status: UnitStatus
  source: 'plan-feb24' | 'later-source'; note?: string
}
export interface Area { id: string; level: LevelId; polygon: P[]; label?: string; bearing?: number; kind: AreaKind }
export interface Asset {
  id: string; type: AssetType; level: LevelId; at: P
  /** metres above the UG floor */ h: number
  heading?: number; label: string; zone?: string; meta?: Record<string, unknown>
}
export interface Mall {
  meta: { name: string; units: 'm'; planRevision: string; notes: string[] }
  levels: Level[]; units: Unit[]; areas: Area[]; assets: Asset[]
}

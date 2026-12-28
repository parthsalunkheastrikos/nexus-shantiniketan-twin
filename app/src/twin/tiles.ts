import type { Object3D } from 'three'
import type { LevelId } from '../data/types'

export const TILE = { w: 480, h: 270 }
export interface Tile { id: string; canvas: HTMLCanvasElement; drawn: number; /** called when the first picture is there */ onFirst?: () => void }
/** Camera tiles on the page. The tile renderer serves the one that has waited longest. */
export const tiles = new Set<Tile>()

/** Scene parts that a camera view shows differently from the main view. Filled by the components that own them. */
export interface LevelParts { group: Object3D; plan: Object3D; rich: Object3D | null; names: Object3D | null; lid: Object3D | null }
export const levelParts = new Map<LevelId, LevelParts>()
/** Things standing on a floor that hide with it in the main view but belong in a camera picture. */
export const onFloor = new Map<LevelId, Object3D>()
/** Things the cameras found (bag, person), so that a camera picture shows them whatever the main view is doing. */
export const found = new Map<string, { object: Object3D; level: LevelId }>()
/** Overlays that belong to the operator, not to the building: pins, outlines, routes. */
export const overlays = new Set<Object3D>()

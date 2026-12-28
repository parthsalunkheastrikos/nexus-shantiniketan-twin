import { Box3, type BufferGeometry, Vector3 } from 'three'
import { create } from 'zustand'
import { idxOf, LEVELS } from '../data/mall'
import type { LevelId, P } from '../data/types'
import { carFromModel } from './build/car'
import { exists, gltf } from './detail'
import { type DetailPart, mergeScene } from './merge'
import { wake } from './rig'

/** Furnished rooms made in Blender, one file each. A file may reach over several floors: it is split by level on arrival. */
export const ROOM_FILES: Record<string, LevelId[]> = {
  room_carpark: ['LG', 'UG', 'FF', 'SF', 'TF', '4F'], room_anchors: ['LG', 'UG', 'FF', 'SF', 'TF'], 'room_LG-014_spar': ['LG'], 'room_TF-006_foodcourt': ['TF'], 'room_TF-CINEPOLIS': ['TF', '4F'],
  room_FOX: ['SF', 'TF', '4F'], 'room_4F-401_timezone': ['4F'], 'room_4F-404_playnlearn': ['4F'], 'room_4F-405_crossword': ['4F'],
}
export interface Room { file: string; level: LevelId; parts: DetailPart[]; /** plan box, for leaving out rooms that are far away */ min: P; max: P }
export interface PlanBay { id: string; at: P; dir: P }
export const useRooms = create<{ rooms: Room[]; bays: Partial<Record<LevelId, PlanBay[]>>; cars: { a: BufferGeometry; b: BufferGeometry } | null }>()(() => ({ rooms: [], bays: {}, cars: null }))

const ID = /(?:^|[_-])(LG|UG|FF|SF|TF|4F)(?=[-_]|$)/
/** The floor is in the name of most nodes; loose furniture belongs to the floor it stands on. */
const levelOf = (name: string, y: number): LevelId => (ID.exec(name)?.[1] as LevelId | undefined) ?? [...LEVELS].reverse().find((l) => l.floor <= y + 0.4)?.id ?? 'LG'
const objectOf = (name: string) => {
  const unit = /^unit_(.+)_dress/.exec(name), hall = /^asset_auditorium_(\d+)/.exec(name), deck = /^asset_deck_(\w+)/.exec(name)
  return unit ? idxOf(unit[1]) : hall ? idxOf(`TF-AUDI-${hall[1]}`) : deck ? idxOf(`${deck[1]}-DECK`) : 0
}
/** When a file was last asked for. Files can still be on their way from the artist, so a miss is asked again after a minute. */
const asked = new Map<string, number>(), done = new Set<string>()

export async function loadRooms(level: LevelId) {
  for (const [file, levels] of Object.entries(ROOM_FILES)) {
    if (!levels.includes(level) || done.has(file) || performance.now() - (asked.get(file) ?? -1e9) < 60000) continue
    asked.set(file, performance.now())
    const url = `/models/${file}.glb`
    if (!(await exists(url))) continue
    try { read(file, levels, (await gltf.loadAsync(url)).scene); done.add(file); wake(800) } catch (e) { console.info(`${url} could not be read, the room stays as it is.`, e) }
  }
}
function read(file: string, levels: LevelId[], scene: import('three').Object3D) {
  const bays: Partial<Record<LevelId, PlanBay[]>> = {}
  scene.updateMatrixWorld(true)
  scene.traverse((o) => { const l = /^asset_deck_(\w+)$/.exec(o.name)?.[1] as LevelId | undefined, list = o.userData.bays as [string, number, number, number][] | undefined; if (l && list) bays[l] = list.map(([id, e, n, rz]) => ({ id, at: [e, n], dir: [-Math.sin(rz), Math.cos(rz)] })) })
  const a = scene.getObjectByName('car_a'), b = scene.getObjectByName('car_b'), cars = a && b ? { a: carFromModel(a), b: carFromModel(b) } : null
  // The two cars are patterns for the app to repeat, not part of the building.
  a?.removeFromParent(); b?.removeFromParent()
  const rooms = levels.map((level): Room => {
    const parts = mergeScene(scene, level, LEVELS.find((l) => l.id === level)!.floor, objectOf, (name, y) => levelOf(name, y) === level), box = new Box3()
    for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!) }
    const lo = box.isEmpty() ? new Vector3() : box.min, hi = box.isEmpty() ? new Vector3() : box.max
    return { file, level, parts, min: [lo.x, -hi.z], max: [hi.x, -lo.z] }
  }).filter((r) => r.parts.length)
  useRooms.setState((s) => ({ rooms: [...s.rooms, ...rooms], bays: { ...s.bays, ...bays }, cars: cars ?? s.cars }))
}
/** Distance in plan from a point to a room. */
export const roomDistance = (r: Room, [e, n]: P) => Math.hypot(Math.max(r.min[0] - e, 0, e - r.max[0]), Math.max(r.min[1] - n, 0, n - r.max[1]))

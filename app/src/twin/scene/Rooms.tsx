import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { Group } from 'three'
import type { LevelId } from '../../data/types'
import { useTwin } from '../../state/store'
import { useDetail } from '../detail'
import { detailNow, eye } from '../rig'
import { loadRooms, type Room, roomDistance, useRooms } from '../rooms'
import { walker } from '../walkControl'
import { DetailMeshes } from './DetailLevel'

/** Furnished rooms of one floor. Its parent places and lifts the floor. */
export function RoomsOn({ level }: { level: LevelId }) {
  const rooms = useRooms((s) => s.rooms)
  return <>{rooms.filter((r) => r.level === level).map((r) => <RoomMesh key={r.file} room={r} />)}</>
}
function RoomMesh({ room }: { room: Room }) {
  const ref = useRef<Group>(null), deck = room.file === 'room_carpark'
  useFrame(() => {
    if (!ref.current) return
    const s = useTwin.getState()
    // Bay markings belong in every view. Furniture shows where the detailed floor shows, and on foot only within sight.
    ref.current.visible = deck ? s.view !== 'walk' || walker.level === room.level : detailNow(room.level) && (s.view !== 'walk' || (walker.level === room.level && roomDistance(room, walker.at) < 38))
  })
  return <group ref={ref}><DetailMeshes file={{ parts: room.parts }} showCeiling={() => useTwin.getState().view === 'walk'} shadows={false} /></group>
}

/** Fetches rooms when their floor is first looked at closely; the car park as soon as the floors themselves are there. */
export function RoomLoader() {
  const files = useDetail((s) => s.files), view = useTwin((s) => s.view), level = useTwin((s) => s.level), selected = useTwin((s) => s.selected), near = useRef(false)
  const first = !!files.site || !!files.UG
  useEffect(() => { if (first) void loadRooms(level) }, [first, level, view, selected])
  useFrame(() => {
    const close = view === 'walk' || (view === 'level' && eye.distance < 95)
    if (close && !near.current && first) void loadRooms(level)
    near.current = close
  })
  return null
}

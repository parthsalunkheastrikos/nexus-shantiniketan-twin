import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import type { DetailFile } from '../detail'

/** A merged Blender file. Its parent sets the position; the ceiling only shows when someone stands under it. */
export function DetailMeshes({ file, showCeiling, shadows = true }: { file: DetailFile; showCeiling?: () => boolean; shadows?: boolean }) {
  const lids = useRef<Group>(null)
  useFrame(() => { if (lids.current && showCeiling) lids.current.visible = showCeiling() })
  const mesh = (p: DetailFile['parts'][number], i: number) => (
    <mesh key={i} geometry={p.geometry} material={p.material} renderOrder={p.glass ? 3 : 0} receiveShadow={!p.glass} castShadow={shadows && !p.glass && !p.ceiling} />
  )
  return <>{file.parts.filter((p) => !p.ceiling).map(mesh)}<group ref={lids}>{file.parts.filter((p) => p.ceiling).map(mesh)}</group></>
}

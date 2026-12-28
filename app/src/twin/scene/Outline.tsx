import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, Color, DoubleSide, type Group, MeshBasicMaterial } from 'three'
import { areaForAsset, levelById, objectById } from '../../data/mall'
import type { P } from '../../data/types'
import { ccw, clamp, distToEdge, interior } from '../../lib/geo'
import { offsetPoly } from '../../lib/offset'
import { useTwin } from '../../state/store'
import { SHOP } from '../build/context'
import { circle } from '../build/floors'
import { cut, pose } from '../rig'
import { overlays } from '../tiles'

/** Bands between two offsets of a polygon, with an alpha at each edge. */
function bands(poly: P[], list: { from: number; to: number; a0: number; a1: number; y: number }[], color: Color) {
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  for (const b of list) {
    const inner = offsetPoly(poly, b.from), outer = offsetPoly(poly, b.to), n = inner.length, base = pos.length / 3
    for (const [ring, a] of [[inner, b.a0], [outer, b.a1]] as [P[], number][]) for (const p of ring) { pos.push(p[0], b.y, -p[1]); col.push(color.r, color.g, color.b, a) }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(base + i, base + n + i, base + n + j, base + i, base + n + j, base + j) }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4))
  g.setIndex(idx)
  return g
}

/** A crisp thin line with a soft glow on the floor inside and out. The line also runs along the top of the shopfront. */
function Mark({ id, color, strong }: { id: string; color: string; strong: boolean }) {
  const group = useRef<Group>(null), top = useRef<Group>(null)
  const o = objectById.get(id)
  const { floor, crown, material, base } = useMemo(() => {
    const area = o?.kind === 'asset' ? objectById.get(areaForAsset.get(o.id) ?? '') : undefined, c = new Color(color)
    const poly = ccw(o?.kind === 'unit' ? o.unit.polygon : o?.kind === 'area' ? o.area.polygon : area?.kind === 'area' ? area.area.polygon : circle(o?.at ?? [0, 0], 1.3, 28))
    const reach = clamp(distToEdge(interior(poly), poly) * 0.7, 0.3, 1.8), line = strong ? 0.1 : 0.08, f = o ? levelById.get(o.level)!.floor : 0
    const base = o?.kind === 'asset' && !area && o.asset.h < f ? o.asset.h - f : 0
    return {
      base,
      floor: bands(poly, [{ from: -reach, to: 0, a0: 0, a1: strong ? 0.32 : 0.2, y: 0.09 }, { from: line, to: line + (strong ? 1.1 : 0.5), a0: strong ? 0.28 : 0.18, a1: 0, y: 0.09 }, { from: 0, to: line, a0: 1, a1: 1, y: 0.1 }], c),
      crown: o?.kind === 'unit' && !o.unit.kiosk && strong ? bands(poly, [{ from: 0.02, to: 0.09, a0: 1, a1: 1, y: SHOP.top + 0.02 }], c) : null,
      material: new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false }),
    }
  }, [o, color, strong])
  useEffect(() => () => { floor.dispose(); crown?.dispose(); material.dispose() }, [floor, crown, material])
  useFrame(() => {
    if (!group.current || !o) return
    group.current.position.y = levelById.get(o.level)!.floor + pose[o.level].lift + base
    group.current.visible = pose[o.level].fade > 0.6
    if (top.current) top.current.visible = cut.sink < 0.2
  })
  return o ? (
    <group ref={(g) => { group.current = g; if (g) overlays.add(g) }}>
      <mesh geometry={floor} material={material} renderOrder={4} />
      {crown && <group ref={top}><mesh geometry={crown} material={material} renderOrder={7} /></group>}
    </group>
  ) : null
}

export function Outlines() {
  const selected = useTwin((s) => s.selected), hovered = useTwin((s) => s.hovered)
  return <>
    {selected && <Mark id={selected} color="#8a2a8e" strong />}
    {hovered && hovered !== selected && <Mark id={hovered} color="#d97a12" strong={false} />}
  </>
}

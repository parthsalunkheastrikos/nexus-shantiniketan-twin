import { AREAS, LEVELS, levelIndex } from '../data/mall'
import type { LevelId, P } from '../data/types'
import { ESCALATORS, levelContext } from '../twin/build/context'
import { bbox, dist, distToSegment, interior } from './geo'

/** Walkable floor of a level as a 1 m grid. */
export interface Grid { x0: number; y0: number; cols: number; rows: number; ok: Uint8Array }
const CELL = 1
const grids = new Map<LevelId, Grid>()

export function navGrid(id: LevelId): Grid {
  const hit = grids.get(id)
  if (hit) return hit
  const level = LEVELS[levelIndex(id)], ctx = levelContext(level), b = bbox(level.outline)
  const cols = Math.ceil(b.w / CELL) + 14, rows = Math.ceil(b.h / CELL) + 14
  const g: Grid = { x0: b.x0 - 1, y0: b.y0 - 12, cols, rows, ok: new Uint8Array(cols * rows) }
  const walls = [...ctx.partitions, ...ctx.exterior]
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const p = centre(g, r * cols + c)
    if (!ctx.walkable(p)) continue
    if (level.columns.some((k) => Math.abs(k[0] - p[0]) < 0.75 && Math.abs(k[1] - p[1]) < 0.75)) continue
    if (walls.some(([a, q]) => distToSegment(p, a, q) < 0.35)) continue
    if (ESCALATORS.some((e) => e.from.id === id && distToSegment(p, e.low, e.high) < e.width / 2)) continue
    g.ok[r * cols + c] = 1
  }
  grids.set(id, g)
  return g
}
const centre = (g: Grid, i: number): P => [g.x0 + ((i % g.cols) + 0.5) * CELL, g.y0 + (Math.floor(i / g.cols) + 0.5) * CELL]
export function nearestCell(g: Grid, p: P, reach = 14): number {
  let best = -1, d = Infinity
  const c = Math.floor((p[0] - g.x0) / CELL), r = Math.floor((p[1] - g.y0) / CELL)
  for (let y = Math.max(0, r - reach); y <= Math.min(g.rows - 1, r + reach); y++) for (let x = Math.max(0, c - reach); x <= Math.min(g.cols - 1, c + reach); x++) {
    const i = y * g.cols + x
    if (!g.ok[i]) continue
    const k = dist(centre(g, i), p)
    if (k < d) { d = k; best = i }
  }
  return best
}
/** All walkable cell centres of a level. */
export const walkableCells = (id: LevelId): P[] => { const g = navGrid(id), out: P[] = []; g.ok.forEach((v, i) => { if (v) out.push(centre(g, i)) }); return out }

export interface Stop { level: LevelId; at: P; /** metres above the level floor, set on escalators */ h?: number }
interface Link { a: { level: LevelId; at: P }; b: { level: LevelId; at: P }; cost: number }
let links: Link[] | null = null
function verticalLinks(): Link[] {
  if (links) return links
  links = []
  for (const e of ESCALATORS) if (e.to && e.to.id !== e.from.id && !/internal/.test(e.area.label ?? '')) links.push({ a: { level: e.from.id, at: e.low }, b: { level: e.to.id, at: e.high }, cost: 14 })
  const lobbies = AREAS.filter((a) => /-LOB-W$/.test(a.id))
  for (let i = 1; i < lobbies.length; i++) links.push({ a: { level: lobbies[i - 1].level, at: interior(lobbies[i - 1].polygon) }, b: { level: lobbies[i].level, at: interior(lobbies[i].polygon) }, cost: 45 })
  return links
}

/** Shortest walk between two points, using escalators and the main lifts between levels. */
export function route(from: Stop, to: Stop): { stops: Stop[]; metres: number } | null {
  const ids = LEVELS.map((l) => l.id), g = ids.map((id) => navGrid(id)), base: number[] = []
  let total = 0
  for (const x of g) { base.push(total); total += x.cols * x.rows }
  const node = (s: { level: LevelId; at: P }) => { const l = levelIndex(s.level), c = nearestCell(g[l], s.at); return c < 0 ? -1 : base[l] + c }
  const start = node(from), goal = node(to)
  if (start < 0 || goal < 0) return null
  const jump = new Map<number, { to: number; cost: number }[]>()
  for (const k of verticalLinks()) {
    const a = node(k.a), b = node(k.b)
    if (a < 0 || b < 0) continue
    jump.set(a, [...(jump.get(a) ?? []), { to: b, cost: k.cost }]); jump.set(b, [...(jump.get(b) ?? []), { to: a, cost: k.cost }])
  }
  const levelAt = (n: number) => { let l = g.length - 1; while (base[l] > n) l--; return l }
  const place = (n: number) => { const l = levelAt(n); return { l, at: centre(g[l], n - base[l]) } }
  const end = place(goal)
  const guess = (n: number) => { const p = place(n); return dist(p.at, end.at) * (p.l === end.l ? 1 : 0.2) + Math.abs(p.l - end.l) * 12 }
  const cost = new Float32Array(total).fill(Infinity), prev = new Int32Array(total).fill(-1), heap = new Heap()
  cost[start] = 0
  heap.push(start, 0)
  while (heap.size) {
    const n = heap.pop()
    if (n === goal) break
    const l = levelAt(n), grid = g[l], i = n - base[l], x = i % grid.cols, y = Math.floor(i / grid.cols)
    const relax = (m: number, w: number) => { const c = cost[n] + w; if (c < cost[m] - 1e-4) { cost[m] = c; prev[m] = n; heap.push(m, c + guess(m)) } }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy
      if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= grid.cols || ny >= grid.rows || !grid.ok[ny * grid.cols + nx]) continue
      if (dx && dy && (!grid.ok[y * grid.cols + nx] || !grid.ok[ny * grid.cols + x])) continue
      relax(base[l] + ny * grid.cols + nx, dx && dy ? 1.414 : 1)
    }
    for (const j of jump.get(n) ?? []) relax(j.to, j.cost)
  }
  if (cost[goal] === Infinity) return null
  const raw: Stop[] = []
  for (let n = goal; n >= 0; n = prev[n]) { const p = place(n); raw.unshift({ level: LEVELS[p.l].id, at: p.at }) }
  return { stops: smooth(raw), metres: Math.round(cost[goal]) }
}
/** Pulls the staircase of grid cells into straight legs where the floor allows it. */
function smooth(path: Stop[]): Stop[] {
  const out: Stop[] = [path[0]]
  let i = 0
  while (i < path.length - 1) {
    let j = i + 1
    for (let k = i + 2; k < path.length && path[k].level === path[i].level; k++) if (clearLine(path[i], path[k])) j = k
    out.push(path[j]); i = j
  }
  return out
}
function clearLine(a: Stop, b: Stop) {
  const g = navGrid(a.level), n = Math.ceil(dist(a.at, b.at) * 2)
  for (let i = 0; i <= n; i++) {
    const x = a.at[0] + ((b.at[0] - a.at[0]) * i) / n, y = a.at[1] + ((b.at[1] - a.at[1]) * i) / n
    if (!g.ok[Math.floor((y - g.y0) / CELL) * g.cols + Math.floor((x - g.x0) / CELL)]) return false
  }
  return true
}

class Heap {
  private n: number[] = []
  private k: number[] = []
  get size() { return this.n.length }
  push(node: number, key: number) {
    let i = this.n.length
    this.n.push(node); this.k.push(key)
    while (i > 0) { const p = (i - 1) >> 1; if (this.k[p] <= this.k[i]) break; this.swap(i, p); i = p }
  }
  pop() {
    const top = this.n[0], n = this.n.pop()!, k = this.k.pop()!
    if (this.n.length) {
      this.n[0] = n; this.k[0] = k
      for (let i = 0; ;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < this.n.length && this.k[l] < this.k[m]) m = l; if (r < this.n.length && this.k[r] < this.k[m]) m = r; if (m === i) break; this.swap(i, m); i = m }
    }
    return top
  }
  private swap(a: number, b: number) { [this.n[a], this.n[b]] = [this.n[b], this.n[a]]; [this.k[a], this.k[b]] = [this.k[b], this.k[a]] }
}

import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { create } from 'zustand'
import { idxOf, levelById, LEVELS } from '../data/mall'
import type { LevelId, P } from '../data/types'
import { type DetailPart, mergeScene } from './merge'
import { shell, wake } from './rig'

/** Optional Blender files. Anything missing or broken simply leaves the plan geometry in place. */
export interface SignAnchor { at: P; h: number; w: number; size: number; heading: number; main: boolean }
interface Manifest { levels: Partial<Record<LevelId, { anchors?: { signs?: Record<string, SignAnchor[]> } }>> }
export interface DetailFile { parts: DetailPart[] }

export const useDetail = create<{ files: Record<string, DetailFile>; signs: Partial<Record<LevelId, Record<string, SignAnchor[]>>> }>()(() => ({ files: {}, signs: {} }))

export const gltf = new GLTFLoader()
gltf.setMeshoptDecoder(MeshoptDecoder)

/** The dev server answers unknown paths with the page itself, so look at the type, not only the status. */
export async function exists(url: string) {
  try { const r = await fetch(url, { method: 'HEAD' }); return r.ok && !(r.headers.get('content-type') ?? '').includes('html') } catch { return false }
}

const started = new Set<string>()
async function loadFile(key: string, url: string, uniforms: string, floor: number, idOf: (n: string) => number) {
  if (started.has(key)) return
  started.add(key)
  if (!(await exists(url))) return
  try {
    const { scene } = await gltf.loadAsync(url)
    const parts = mergeScene(scene, uniforms, floor, idOf)
    if (key === 'exterior') shell.modelled = true
    useDetail.setState((s) => ({ files: { ...s.files, [key]: { parts } } }))
    wake(800)
  } catch (e) { console.info(`${url} could not be read, keeping the plan geometry.`, e) }
}
const unitIdx = (name: string) => { const m = /^unit_(.+?)_(shell|front)/.exec(name); return m ? idxOf(m[1]) : 0 }
export const loadLevel = (id: LevelId) => loadFile(id, `/models/level_${id}.glb`, id, levelById.get(id)!.floor, unitIdx)
export const loadExterior = () => loadFile('exterior', '/models/exterior.glb', 'EXT', 0, () => 0)
export const loadSite = () => loadFile('site', '/models/site.glb', 'EXT', 0, () => 0)

/** Sign positions first (small), then the levels one after another so that the first view is never held up. */
export async function loadDetails(first: LevelId) {
  if (await exists('/models/manifest.json')) {
    const m = (await (await fetch('/models/manifest.json')).json()) as Manifest
    useDetail.setState({ signs: Object.fromEntries(Object.entries(m.levels).map(([k, l]) => [k, l?.anchors?.signs ?? {}])) })
  }
  await loadExterior(); await loadSite()
  for (const id of [first, ...LEVELS.map((l) => l.id).filter((l) => l !== first)]) await loadLevel(id)
}

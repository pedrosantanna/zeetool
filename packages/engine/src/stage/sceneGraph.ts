// Node-safe helpers for the Stage's scene mode: no `three`, no DOM. Stage.ts owns the GPU side.
import { evaluateTimeline } from '../anim/timeline.js'
import type { Vec3 } from '../schema/common.js'
import type { MaterialReport } from '../shaders/createMaterial.js'
import type { ObjectFile } from '../schema/object.js'
import type { SceneEnvironment, SceneFile, SceneInstance, SceneTransform } from '../schema/scene.js'

export interface SceneReport {
  instances: Record<string, MaterialReport & { error: string | null }>
  warnings: string[]
}

/** Loads and parses an object file; `path` is relative to the workspace root. */
export type LoadObject = (path: string) => Promise<ObjectFile>

export interface SceneDeps {
  loadObject: LoadObject
  /** Directory URL an object file's relative references (GLB `src`, textures) resolve against. */
  objectBaseUrl(path: string): string
  /**
   * Version of the `*.model.js` modules (bump when one changes on disk): instances with a `model` mesh loaded at
   * another version are rebuilt even when their object file is unchanged. Omitted keeps the last version passed.
   */
  modelVersion?: number
}

/** Instance transform as written in the scene file (rotation in degrees). */
export type Transform = SceneTransform

export type GizmoMode = 'translate' | 'rotate' | 'scale'
export type GizmoPhase = 'start' | 'change' | 'end'
export interface GizmoEvent {
  instanceId: string
  transform: Transform
  phase: GizmoPhase
}

/** posix.normalize without node:path (this module also runs in the browser). */
function normalizePosix(path: string): string {
  if (path === '') return '.'
  const absolute = path.startsWith('/')
  const trailing = path.endsWith('/')
  const out: string[] = []
  for (const seg of path.split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg === '..') {
      if (out.length > 0 && out[out.length - 1] !== '..') out.pop()
      else if (!absolute) out.push('..')
      continue
    }
    out.push(seg)
  }
  let joined = out.join('/')
  if (absolute) joined = `/${joined}`
  if (joined === '') return absolute ? '/' : '.'
  if (trailing && !joined.endsWith('/')) joined += '/'
  return joined
}

function dirnamePosix(path: string): string {
  const i = path.lastIndexOf('/')
  if (i < 0) return '.'
  if (i === 0) return '/'
  return path.slice(0, i)
}

/** `posix.join(dirname(scenePath), rel)`: a scene-relative reference as a workspace path. */
export function resolveSceneAsset(scenePath: string, rel: string): string {
  return normalizePosix(`${dirnamePosix(scenePath)}/${rel}`)
}

/** Workspace path of an instance's object file (`instance.object` is relative to the scene file). */
export function resolveInstancePath(scenePath: string, rel: string): string {
  return resolveSceneAsset(scenePath, rel)
}

export interface InstanceDiff {
  added: string[]
  removed: string[]
  /** Object path or materials changed: needs a reload or a material apply. */
  changed: string[]
  /** Only transform or visibility changed: applied in place. */
  transformOnly: string[]
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

export function diffInstances(prev: SceneInstance[], next: SceneInstance[]): InstanceDiff {
  const before = new Map(prev.map((i) => [i.id, i]))
  const nextIds = new Set(next.map((i) => i.id))
  const out: InstanceDiff = { added: [], removed: [], changed: [], transformOnly: [] }
  for (const n of next) {
    const p = before.get(n.id)
    if (!p) out.added.push(n.id)
    else if (p.object !== n.object || !same(p.materials ?? null, n.materials ?? null)) out.changed.push(n.id)
    else if (p.visible !== n.visible || !same(p.transform, n.transform)) out.transformOnly.push(n.id)
  }
  for (const p of prev) if (!nextIds.has(p.id)) out.removed.push(p.id)
  return out
}

/** Per-instance error text for a failed object load: the schema message, else `Missing object: <path>`. */
export function instanceLoadError(err: unknown, path: string): string {
  if (err instanceof Error && err.name === 'SchemaError') return err.message
  return `Missing object: ${path}`
}

export interface AnimatedState {
  /** Effective instance transforms (file values with track overrides), by instance id. */
  instances: Map<string, SceneTransform>
  /** Effective camera when the timeline animates any camera property; null leaves the camera alone. */
  camera: { position: Vec3; target: Vec3; fov: number } | null
  lighting: { intensity: number; rotation: number }
  environmentIntensity: number
}

const v3 = (v: Vec3): Vec3 => [v[0], v[1], v[2]]
const asVec = (v: number | Vec3 | undefined, fallback: Vec3): Vec3 => (Array.isArray(v) ? v3(v) : v3(fallback))
const asNum = (v: number | Vec3 | undefined, fallback: number): number => (typeof v === 'number' ? v : fallback)

/** Scene values at time `t`: the file's static values (the rest pose) overridden by evaluated tracks. */
export function animatedState(file: SceneFile, t: number): AnimatedState {
  const values = evaluateTimeline(file.timeline, t)
  const instances = new Map<string, SceneTransform>()
  for (const inst of file.instances) {
    const base = inst.transform
    const key = `instance:${inst.id}`
    instances.set(inst.id, {
      position: asVec(values.get(`${key}.position`), base.position),
      rotation: asVec(values.get(`${key}.rotation`), base.rotation),
      scale: asVec(values.get(`${key}.scale`), base.scale),
    })
  }
  const animatesCamera = file.timeline.tracks.some((tr) => tr.target.startsWith('camera.') && tr.keys.length > 0)
  const camera = animatesCamera
    ? {
        position: asVec(values.get('camera.position'), file.camera.position),
        target: asVec(values.get('camera.target'), file.camera.target),
        fov: asNum(values.get('camera.fov'), file.camera.fov),
      }
    : null
  return {
    instances,
    camera,
    lighting: {
      intensity: asNum(values.get('lighting.intensity'), file.lighting.intensity),
      rotation: asNum(values.get('lighting.rotation'), file.lighting.rotation),
    },
    environmentIntensity: asNum(values.get('environment.intensity'), file.environment.intensity),
  }
}

const round4 = (x: number): number => {
  const r = Math.round(x * 1e4) / 1e4
  return r === 0 ? 0 : r // no -0 in files
}
const r3 = (v: Vec3): Vec3 => [round4(v[0]), round4(v[1]), round4(v[2])]

/** File transform from three values (rotation in radians), rounded to 4 decimals. */
export function toSceneTransform(position: Vec3, rotationRad: Vec3, scale: Vec3): SceneTransform {
  const deg = 180 / Math.PI
  return {
    position: r3(position),
    rotation: r3([rotationRad[0] * deg, rotationRad[1] * deg, rotationRad[2] * deg]),
    scale: r3(scale),
  }
}

export const CLICK_TOLERANCE_PX = 4

/** True when the pointer moved at most `CLICK_TOLERANCE_PX` between down and up (a click, not an orbit). */
export function isClick(down: { x: number; y: number }, up: { x: number; y: number }): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) <= CLICK_TOLERANCE_PX
}

/** Environment fields that need a new PMREM build; intensity, background and color are applied in place. */
export function environmentKey(env: SceneEnvironment): string {
  return JSON.stringify([env.kind, env.kind === 'hdri' ? (env.hdri ?? null) : null, env.kind === 'none' ? 0 : env.blur])
}

/** Stable text of an object file, used to reuse a loaded mesh when the file did not change. */
export function objectFileText(file: ObjectFile): string {
  return JSON.stringify(file)
}

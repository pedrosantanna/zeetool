import {
  upsertKey,
  removeKey,
  type Ease,
  type Keyframe,
  type SceneFile,
  type SceneTimeline,
  type Track,
  type Vec3,
} from '@zee-tool/engine'

// Pure timeline editing helpers for the timeline panel (no React, no Stage).

/** Ease new keys get (an existing key at the same time keeps its own). */
export const DEFAULT_KEY_EASE: Ease = 'ease-in-out'
/** Same tolerance `upsertKey` / `removeKey` use to treat two key times as one. */
export const KEY_EPSILON = 1e-4
export const DURATION_MIN = 0.1
export const DURATION_MAX = 600
export const FPS_OPTIONS = [24, 30, 60] as const

const round4 = (x: number): number => {
  const v = Math.round(x * 1e4) / 1e4
  return v === 0 ? 0 : v
}

export const clampTime = (t: number, duration: number): number => (t < 0 ? 0 : t > duration ? duration : t)

/** Nearest frame time at `fps`, clamped to [0, duration] and rounded to 4 decimals (the file's precision). */
export function snapToFrame(t: number, fps: number, duration: number): number {
  const snapped = Math.round(clampTime(Number.isFinite(t) ? t : 0, duration) * fps) / fps
  return round4(clampTime(snapped, duration))
}

/** Index of the frame shown at `t`. */
export const frameAt = (t: number, fps: number): number => Math.round(t * fps)

/** `mm:ss.ff` where `ff` is the frame inside the second at `fps`. */
export function formatTimecode(t: number, fps: number): string {
  const frames = Math.max(0, Math.round(t * fps))
  const seconds = Math.floor(frames / fps)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}.${pad(frames % fps)}`
}

/** `00:01.15 / 00:04.00` (clamped to the duration). */
export function formatTime(t: number, duration: number, fps: number): string {
  return `${formatTimecode(clampTime(t, duration), fps)} / ${formatTimecode(duration, fps)}`
}

/** `1.5 s`, `0.0333 s` (for the key popover). */
export const formatSeconds = (t: number): string => `${round4(t)} s`

// ---------------------------------------------------------------------------------------------
// Ruler
// ---------------------------------------------------------------------------------------------

export interface RulerTicks {
  /** Seconds labels, at least ~48 px apart. */
  labels: { t: number; label: string }[]
  /** Tick times: every frame when there is room (≥ 5 px), else a coarser frame or second step. */
  ticks: number[]
  /** Seconds between labels. */
  labelStep: number
}

const LABEL_MIN_PX = 48
const TICK_MIN_PX = 5
const SECOND_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600]

function divisors(n: number): number[] {
  const out: number[] = []
  for (let d = 1; d <= n; d++) if (n % d === 0) out.push(d)
  return out
}

/** Ruler marks for a timeline `duration` seconds long at `fps`, drawn `width` px wide. */
export function rulerTicks(duration: number, fps: number, width: number): RulerTicks {
  const pxPerSec = Math.max(1, width) / duration
  const labelSteps = duration < 1 ? [0.1, 0.25, 0.5, ...SECOND_STEPS] : SECOND_STEPS
  const labelStep = labelSteps.find((s) => s * pxPerSec >= LABEL_MIN_PX) ?? SECOND_STEPS[SECOND_STEPS.length - 1]
  const labels: RulerTicks['labels'] = []
  const labelCount = Math.floor(duration / labelStep + 1e-6)
  for (let i = 0; i <= labelCount; i++) {
    const t = round4(i * labelStep)
    labels.push({ t, label: `${Math.round(t * 100) / 100}s` })
  }

  // Tick step in frames: a divisor of fps (so ticks land on whole seconds), else whole seconds.
  const frameSteps = [...divisors(fps), ...SECOND_STEPS.map((s) => s * fps)]
  const stepFrames = frameSteps.find((k) => (k / fps) * pxPerSec >= TICK_MIN_PX) ?? frameSteps[frameSteps.length - 1]
  const ticks: number[] = []
  const lastFrame = Math.floor(duration * fps + 1e-6)
  for (let f = 0; f <= lastFrame; f += stepFrames) ticks.push(f / fps)
  return { labels, ticks, labelStep }
}

// ---------------------------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------------------------

export interface TrackRow {
  target: string
  /** Property shown in the row label: `position`, `target`, `intensity`, … */
  property: string
  track: Track
}

export interface TrackGroup {
  /** `instance:<id>`, `camera`, `lighting`, `environment` */
  key: string
  label: string
  /** Instance id for instance groups, else null. */
  instanceId: string | null
  /** An instance group whose id is not in the scene's instance list. */
  orphan: boolean
  rows: TrackRow[]
}

const PROPERTY_ORDER = ['position', 'rotation', 'scale', 'target', 'fov', 'intensity']
const GROUP_LABEL: Record<string, string> = { camera: 'Camera', lighting: 'Lighting', environment: 'Environment' }

export function parseTarget(target: string): { group: string; instanceId: string | null; property: string } {
  const inst = /^instance:([^.]+)\.(.+)$/.exec(target)
  if (inst) return { group: `instance:${inst[1]}`, instanceId: inst[1], property: inst[2] }
  const dot = target.indexOf('.')
  return { group: target.slice(0, dot), instanceId: null, property: target.slice(dot + 1) }
}

/** One group per instance (scene order), then camera, lighting and environment; rows in a fixed property order. */
export function trackGroups(file: SceneFile): TrackGroup[] {
  const groups = new Map<string, TrackGroup>()
  for (const track of file.timeline.tracks) {
    const { group, instanceId, property } = parseTarget(track.target)
    let g = groups.get(group)
    if (!g) {
      g = {
        key: group,
        label: instanceId ?? GROUP_LABEL[group] ?? group,
        instanceId,
        orphan: instanceId !== null && !file.instances.some((i) => i.id === instanceId),
        rows: [],
      }
      groups.set(group, g)
    }
    g.rows.push({ target: track.target, property, track })
  }
  const instanceOrder = new Map(file.instances.map((inst, i) => [`instance:${inst.id}`, i]))
  const rank = (g: TrackGroup): number => {
    if (g.instanceId !== null) return instanceOrder.get(g.key) ?? file.instances.length
    return file.instances.length + 1 + ['camera', 'lighting', 'environment'].indexOf(g.key)
  }
  const propRank = (p: string) => {
    const i = PROPERTY_ORDER.indexOf(p)
    return i < 0 ? PROPERTY_ORDER.length : i
  }
  const out = [...groups.values()].sort((a, b) => rank(a) - rank(b))
  for (const g of out) g.rows.sort((a, b) => propRank(a.property) - propRank(b.property))
  return out
}

// ---------------------------------------------------------------------------------------------
// Edits (each returns a new file; the input is not mutated)
// ---------------------------------------------------------------------------------------------

const withTimeline = (file: SceneFile, patch: Partial<SceneTimeline>): SceneFile => ({
  ...file,
  timeline: { ...file.timeline, ...patch },
})

const copyValue = (v: number | Vec3): number | Vec3 => (typeof v === 'number' ? v : ([v[0], v[1], v[2]] as Vec3))

/**
 * Records `value` for `target` at `t` (creating the track when missing). A key already at `t` is
 * replaced but keeps its ease; a new key gets `ease-in-out`.
 */
export function withKey(file: SceneFile, target: string, t: number, value: number | Vec3): SceneFile {
  const tracks = file.timeline.tracks
  const index = tracks.findIndex((tr) => tr.target === target)
  const existing = index >= 0 ? tracks[index] : { target, keys: [] }
  const prior = existing.keys.find((k) => Math.abs(k.t - t) <= KEY_EPSILON)
  const key: Keyframe = { t, value: copyValue(value), ease: prior?.ease ?? DEFAULT_KEY_EASE }
  const track = upsertKey(existing, key, KEY_EPSILON)
  const next = index >= 0 ? tracks.map((tr, i) => (i === index ? track : tr)) : [...tracks, track]
  return withTimeline(file, { tracks: next })
}

/** Records several targets at once (one undo step), e.g. `camera.position` + `camera.target`. */
export function withKeys(file: SceneFile, t: number, values: [target: string, value: number | Vec3][]): SceneFile {
  return values.reduce((f, [target, value]) => withKey(f, target, t, value), file)
}

/** Removes the key of `target` at `t`; a track left without keys is removed too. */
export function withoutKey(file: SceneFile, target: string, t: number): SceneFile {
  const tracks = file.timeline.tracks
    .map((tr) => (tr.target === target ? removeKey(tr, t, KEY_EPSILON) : tr))
    .filter((tr) => tr.target !== target || tr.keys.length > 0)
  return withTimeline(file, { tracks })
}

export function withKeyEase(file: SceneFile, target: string, t: number, ease: Ease): SceneFile {
  const tracks = file.timeline.tracks.map((tr) =>
    tr.target !== target
      ? tr
      : { ...tr, keys: tr.keys.map((k) => (Math.abs(k.t - t) <= KEY_EPSILON ? { ...k, ease } : k)) },
  )
  return withTimeline(file, { tracks })
}

/**
 * New duration; keys past it move to the new end. Keys that land on the same time collapse into
 * the one that was latest (the "later key wins" evaluation rule), so nothing visible changes at
 * the end except what had to. `moved` counts the keys that were past the end.
 */
export function withDuration(file: SceneFile, duration: number): { file: SceneFile; moved: number } {
  let moved = 0
  const tracks = file.timeline.tracks.map((tr) => {
    if (!tr.keys.some((k) => k.t > duration + 1e-9)) return tr
    const sorted = [...tr.keys].sort((a, b) => a.t - b.t)
    const keys: Keyframe[] = []
    for (const k of sorted) {
      const past = k.t > duration + 1e-9
      if (past) moved++
      const key = past ? { ...k, t: duration } : k
      const last = keys[keys.length - 1]
      if (last && Math.abs(last.t - key.t) <= KEY_EPSILON) keys[keys.length - 1] = key
      else keys.push(key)
    }
    return { ...tr, keys }
  })
  return { file: withTimeline(file, { duration, tracks }), moved }
}

export const withFps = (file: SceneFile, fps: SceneTimeline['fps']): SceneFile => withTimeline(file, { fps })
export const withLoop = (file: SceneFile, loop: boolean): SceneFile => withTimeline(file, { loop })
